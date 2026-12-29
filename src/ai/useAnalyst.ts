import {ggufHeader} from './integrity'
import {continuation} from '../agent/intent'
import {remember,guidedQuestion,type Context} from '../agent/context'
import {useGPU,gpuName} from './gpu'
import {useEffect,useRef,useState} from 'react'
import {defaults,type Settings} from '../cleaning/clean'
import {MiB,type Dataset} from '../imports/data'
import Analyst from './analyst.worker?worker&inline'
import {useDirect,defaultKey,directModels} from './direct'
import type {Preferences} from './ollama'
import {interpret,loadModel} from './model'
import type {Answer,Request} from './answer'

import {chat,type Scope,type Pair} from './ollama'
import {useLibrary} from './useLibrary'

import {analyze,start,type Run} from '../agent/run'

type Runtime = Awaited<ReturnType<typeof loadModel>>
type Turn = {run?:Run, question:string,model:string,conversation?:Pair[],answer?:Answer }
const builtin = 'Built-in'
function snapshot(files:Dataset[],settings:Settings) {
  return files.flatMap(f=>f.tables.map(table=>({
    file:f.name, sheet:f.tables.length>1?table.name:undefined,
    table,options:settings.get(table)??defaults(table),
  })))
}

function calculate(request:Request & {scope?:Scope},signal:AbortSignal) {
  return new Promise<Answer>((resolve,reject)=>{
    const worker = new Analyst()
    const stop = ()=>{worker.terminate();clearTimeout(timer);signal.removeEventListener('abort',cancel)}
    const cancel = ()=>{stop();reject(new Error('Calculation interrupted'))}
    const timer=setTimeout(cancel,30_000)
    signal.addEventListener('abort',cancel)
    worker.onerror = worker.onmessageerror = cancel
    worker.onmessage = e=>{stop();resolve(e.data)}
    try {worker.postMessage(request)} catch {cancel()}
  })
}

export function useAnalyst(files:Dataset[], settings:Settings) {
  const [turn,setTurn] = useState<Turn>()
  const [model,setModel] = useState(builtin)
  const [loading,setLoading] = useState(false)
  const [error,setError] = useState('')
  const runtime = useRef<Runtime|null>(null)
  const current = useRef<AbortController|null>(null)
  const config = useRef('')
  const toggle=useRef<()=>void>(()=>{})
  const busy = !!turn && (turn.run?!turn.run.done:!turn.answer)
  function stop(){
    current.current?.abort()
    current.current=null
    if(turn?.run)setTurn({...turn,run:{...turn.run,done:true,paused:false,status:'Stopped',logs:[...turn.run.logs,'Stopped by you']}})
  }
  const [decoding,setDecoding] = useState(false)

  const analysis=useRef<Context|undefined>(undefined)
  const history = useRef<Pair[]>([])
  const library=useLibrary(clear)
  const {prefs,configure}=library
  function clear() {
    analysis.current=undefined
    history.current=[]
    current.current?.abort()
    current.current=null
    setTurn(undefined)
  }
  useEffect(()=>{clear()},[files,settings])
  useEffect(()=>()=>{
    current.current?.abort()
    void runtime.current?.exit().catch(()=>{})
  },[])

  function invalidateEdits() {
    if(turn && config.current!==JSON.stringify(snapshot(files,settings).map(s=>s.options))) clear()
  }

  const [active,setActive]=useState('')
  const latest=useRef(configure)
  latest.current=configure
  const direct=useDirect(prefs.downloads,choose,unload,active)
  const gpu=useGPU(prefs,async()=>{
    await unload()
    latest.current({model:'',enabled:false})
  },setError)
  async function choose(file:File,entry?:typeof directModels[number]) {
    setLoading(true)
    setError('')
    try {
      if (!/\.gguf$/i.test(file.name) || file.size>(entry?.size??1024*MiB) || !await ggufHeader(file)) {
        setError('Choose a valid single GGUF file up to 1 GB.')
        return
      }
      await unload()
      runtime.current=await loadModel(file,entry?4096:1024)
      latest.current({model:''})
      setModel(entry?.name??file.name)
      if(entry){
        setActive(entry.id)
        try{localStorage.setItem(defaultKey,entry.id)}catch{}
      }
    } catch {
      setError('Couldn’t load that model. Try a smaller GGUF chat model. Built-in is still available.')
    } finally {setLoading(false)}
  }
  function unload() {
    gpu.release()
    const old=runtime.current
    runtime.current=null
    setActive('')
    try{localStorage.removeItem(defaultKey)}catch{}
    setModel(builtin)
    setError('')
    return old?.exit().catch(()=>{})
  }

  function select(name:string) {
    unload()
    configure({model:name})
  }
  async function ask(question:string,agent=false,custom=false,language:'SQL'|'Python'='SQL',preferLocal=false) {
    if(current.current || decoding || loading || gpu.task || direct.task) return
    const controller = new AbortController()
    current.current = controller
    const {signal} = controller
    const sources = snapshot(files,settings)
    config.current=JSON.stringify(sources.map(s=>s.options))
    const engine=runtime.current
    const session:Preferences=gpu.ready?{...prefs,model:gpuName,infer:async(...args)=>{
      setDecoding(true)
      try{return await gpu.infer(...args)}finally{setDecoding(false)}
    }}:active&&engine?{...prefs,model,infer:async(messages,signal,code,progress)=>{
      setDecoding(true)
      try{
        const reply=await engine.createChatCompletion(messages.map(m=>({role:m.role as 'user'|'assistant'|'system',content:m.content})),
          {nPredict:code?1024:prefs.length,abortSignal:signal,useCache:false,
            onNewToken:(_,__,text,control)=>{
              progress?.(text)
              if(code&&text.includes('{')&&text.endsWith('}')){
                try{const item=JSON.parse(text.slice(text.indexOf('{')));if(item.check||item.steps)control.abortSignal()}catch{}
              }
              if(code&&/(.{8,32})\1{5}$/.test(text))control.abortSignal()
            },
            sampling:code?{temp:0.1}:{temp:prefs.temperature}})
        signal.throwIfAborted()
        if(!reply.trim())throw Error('Empty reply. Try a shorter prompt.')
        return reply.trim()
      }finally{setDecoding(false)}
    }}:prefs
    const turn:Turn = {question,model:session.model||model}
    if(agent){
      const context=prefs.memory&&continuation(question)?analysis.current:undefined
      // Consume the previous snapshot. Failure, cancellation or an unresolved
      // chain must not leave an older answer available as "that".
      analysis.current=undefined
      const resolved=context?guidedQuestion(context.questions.at(-1)!,question):question
      history.current=[]
      setTurn({...turn,run:start})
      toggle.current=analyze(sources,resolved,session,signal,run=>{
        if(signal.aborted)return
        if(run.done&&!run.error&&run.results.length&&run.results.every(r=>!r.approximate&&r.evidence!=='incomplete'&&!(r.exact&&r.grouped)&&(!r.output||r.evidence==='source'||r.evidence==='prior'))&&prefs.memory)
          analysis.current=remember(context?.questions??[],resolved,run.results.at(-1)!)
        setTurn({...turn,run})
        if(run.done)current.current=null
      },custom,language,context,preferLocal)
      return
    }
    analysis.current=undefined
    setTurn({...turn})
    try {
      if(session.model) {
        const conversation=prefs.memory?history.current:[]
        const context=!sources.length||prefs.scope==='none'?'':(await calculate({question,sources,scope:prefs.scope},signal)).message??''
        if(signal.aborted) return
        const reply=await chat(session,question,context,conversation,AbortSignal.any([signal,AbortSignal.timeout(300000)]))
        if(!signal.aborted) {
          if(prefs.memory) history.current=[...conversation,{question,reply}].slice(-3)
          setTurn({...turn,conversation,answer:{findings:[],message:reply}})
        }
        return
      }
      let prediction
      if(runtime.current) {
        setDecoding(true)
        try {
          prediction = await interpret(runtime.current,question,signal)
          if (!prediction) turn.model='Built-in fallback'
        } catch {
          if(!signal.aborted) {
            unload()
            setError('This model stopped responding. Switched to the built-in model.')
          }
          turn.model='Built-in fallback'
        } finally { setDecoding(false) }
      }
      if(signal.aborted) return
      const answer = await calculate({question,sources,prediction},signal)
      if (!signal.aborted) setTurn({...turn,answer})
    } catch (e) {
      if (!signal.aborted) setTurn({...turn,answer:{findings:[],message:session.model?session.model+' · '+(e as Error).message:'Local calculation failed. Try a smaller file or reopen Siftella.'}})
    } finally {
      if(current.current===controller) current.current=null
    }
  }
  return {turn,ask,stop,toggle:()=>toggle.current(),clear,invalidateEdits,busy,waiting:busy||loading||decoding||!!gpu.task||!!direct.task,
    modelSettings:{...library,gpu,direct,choose,select,model:gpu.ready?gpuName:model,loading,error,custom:gpu.ready||model!==builtin,disabled:busy||decoding||loading||!!gpu.task,clear,hasTurn:!!turn}}
}
