import {scalarRequest} from './intent'
import Engine from './engine.worker?worker&inline'
import {generateAnalysis,planWithModel,type Preferences} from '../ai/ollama'
import type {Source} from '../ai/answer'
import {schema} from './plan'

export type Execution={language:'SQL'|'Python',analysis:string,verification?:string,guided:boolean}
export type Result={breakdown?:string[],exact?:boolean,approximate?:boolean,labels?:string[],grouped?:boolean,execution?:Execution,evidence?:import('./semantic').Evidence,rewritten?:boolean,check?:string,headers?:string[],output?:import("./custom").Cell[][],name:string,rows:[string,number|string,(number|null)?][],groups:number,share:boolean,sql:string,python:string}
export function verdict(result:Result){
  if(result.breakdown)return 'Metric comparisons against source rows · Semantic verification incomplete'
  if(result.approximate)return 'Numerical precision unverified · Approximate result · Semantic verification incomplete'
  const suffix=result.exact?' · Exact arithmetic via signed decimal chunks':''
  if(!result.output)return 'Checked against cleaned rows'+suffix+(result.exact?' · Shares approximate':'')+(result.exact&&result.grouped?' · Grouped result excluded from follow-up memory':'')
  if(result.evidence==='prior')return 'Verified · Checked against previous result'+suffix
  if(result.evidence==='source')return 'Verified · Checked against cleaned data'+suffix
  return 'Semantic verification incomplete · Review intent before relying on this result'
}
export type Run={diagnostics?:{reason:string,script:string,state:string}[],elapsed?:number[],execution?:Execution,matches?:{keys:string,details:string,risk:boolean}[],prior?:string[],draft?:string,check?:string,tasks:string[],logs:string[],results:Result[],status:string,sql:string,python:string,paused:boolean,done:boolean,error:string}
export const start:Run={tasks:[],logs:[],results:[],status:'Reading cleaned sheets',sql:'',python:'',paused:false,done:false,error:''}
export function analyze(sources:Source[],question:string,prefs:Preferences,signal:AbortSignal,update:(run:Run)=>void,custom=false,language:'SQL'|'Python'='SQL',context?:import('./context').Context,preferLocal=false){
  const worker=new Engine()
  const model=!prefs.infer&&prefs.enabled&&prefs.model&&prefs.scope!=='none'
  let state={...start}
  let previous:unknown
  let failure=''
  const attempted=new Set<string>()
  type Program={plan:string,sql:string,python:string,check:string}
  let queue:Program[]=[]
  function execute(){
    const script=queue.shift()!
    const canonical=(s:string)=>s.replace(/'[^']*'|"[^"]*"|\s+|\bas\s+\w+|\w+/gi,t=>
      /^['"]/.test(t)?t:/^\s/.test(t)?'':language==='Python'?t:/^as\s/i.test(t)?'':t.toLowerCase())
    const signature=JSON.stringify([state.results.length,canonical(script.sql||script.python),canonical(script.check)])
    if(attempted.has(signature)){
      if(attempts++>=2)return finish(failure||'Repeated failed program.')
      patch({diagnostics:[...state.diagnostics??[],{reason:'Repeated failed program',state:'Skipped before execution',script:(script.sql||script.python)+'\n'+script.check}]})
      log('Retrying · duplicate failed program skipped')
      schedule(()=>void generate('Repair only step '+state.results.length+'. Do not repeat the failed code. '+failure))
      return
    }
    attempted.add(signature)
    previous=script
    log(language==='SQL'?'Running read-only SQL':'Running generated Python',{execution:undefined,draft:'',sql:script.sql,python:script.python,check:script.check})
    schedule(()=>post('custom',{...script,final:!queue.length,single:!queue.length&&!state.results.length}))
  }
  async function generate(feedback=''){
    log(feedback?'Correcting generated code':'Writing '+language+' with '+prefs.model)
    try {
      // For operations on a single prior number there is no need to
      // reconstruct the original joins. Keep the value in the worker.
      const scalar=context?.rows.length===1&&context.headers.length===1&&(context.exact||typeof context.rows[0][0]==='number')
      const reuse=scalar&&scalarRequest(question)
      const prompt=reuse?question:question+(context?'\nPrevious requests (oldest first, resolve references only): '+JSON.stringify(context.questions)+'\nThe last verified table is prev. Columns by index: '+JSON.stringify(context.headers.map((h,i)=>['c'+i,h]))+'. Use original tables for fields omitted from prev.':'')
      const schemaText=reuse?'The only input is the previous verified result, a single number. '+(language==='SQL'?'Use SELECT with c0 FROM prev in both queries. There are no other tables.':'Use prev[0][0] in each script. No other inputs.')+' Its label is '+JSON.stringify(context.headers[0]):fields
      const script=await generateAnalysis(prefs,prompt,schemaText,AbortSignal.any([signal,AbortSignal.timeout(900000)]),feedback,previous,language,
        draft=>{if(!state.paused)patch({draft})})
      const batch=script?.steps??[script]
      if(!Array.isArray(batch)||!batch.length||batch.length>5||feedback&&batch.length!==1)throw Error('Expected one to five analysis steps.')
      const unpack=(code:string)=>code.trim().replace(/^\x60{3}(?:sql|sqlite|python|py)?\s*\n([\s\S]*?)\n\x60{3}$/i,'$1')
      const programs=batch.map(item=>{
        // Older local models may include both fields. Extract only the selected
        // engine below. The other program must never serve as a fallback.
        if(item?.[language==='SQL'?'python':'sql']&&!item?.[language==='SQL'?'sql':'python'])throw Error('Incorrect execution engine. Generate only '+language+'.')
        if(!['plan',language==='SQL'?'sql':'python','check'].every(k=>typeof item?.[k]==='string'&&item[k].trim()))throw Error('Incomplete model response')
        return {plan:item.plan.slice(0,240),sql:language==='SQL'?unpack(item.sql):'',python:language==='Python'?unpack(item.python):'',check:unpack(item.check)}
      })
      queue=[...programs,...queue]
      schedule(()=>{
        log('Plan ready',{tasks:[...state.results,...queue].map(r=>'name' in r?r.name:r.plan)})
        execute()
      },0)
    }catch(e){
      if(signal.aborted)return
      if((e instanceof SyntaxError||/^(Incorrect execution engine|Incomplete model response|Expected one to five)/.test((e as Error).message))&&attempts<2){
        attempts++
        log('Retrying · invalid response format')
        schedule(()=>void generate((e as Error).message.startsWith('Incorrect execution')?(e as Error).message:feedback||'Return valid JSON in the required structure with complete programs and checks.'))
        return
      }
      finish('Code generation failed. '+(e instanceof SyntaxError?'Try a larger coding model.':(e as Error).message))}
  }
  let retriedDates=false
  let candidate:unknown
  let fields='',attempts=0,waiting:(()=>void)|undefined,timer:number,timeout:number
  const patch=(change:Partial<Run>)=>{
    if(signal.aborted||state.done)return
    state={...state,...change}
    update(state)
  }
  const started=performance.now()
  const log=(status:string,change:Partial<Run>={})=>patch({...change,status,logs:[...state.logs,status],elapsed:[...state.elapsed??[],Math.round(performance.now()-started)]})
  function close(){
    waiting=undefined;worker.onmessage=null;worker.onerror=worker.onmessageerror=null
    clearTimeout(timer);clearTimeout(timeout);worker.terminate()
    signal.removeEventListener('abort',close)
  }
  function finish(error=''){
    const incomplete=state.results.some(r=>r.evidence==='incomplete')
    log(error?'Verification failed · Analysis stopped':incomplete?'Semantic verification incomplete · No follow-up result saved':'Analysis complete',{done:true,paused:false,error})
    close()
  }
  signal.addEventListener('abort',close)
  function schedule(fn:()=>void,ms=240){
    timer=window.setTimeout(()=>{
      if(signal.aborted||state.done)return
      if(state.paused)waiting=fn
      else fn()
    },ms)
  }
  function post(cmd:string,plan?:unknown){
    timeout=window.setTimeout(()=>finish('Local step exceeded 45 seconds. Try a smaller dataset.'),45000)
    try{worker.postMessage({cmd,plan})}catch{finish('Local step could not start.')}
  }
  function retry(message:string){
    if(signal.aborted||state.done)return
    if(!retriedDates&&message.startsWith('Monthly grouping')){
      retriedDates=true
      log('Retrying '+language+' with unambiguous dates normalized in memory')
      schedule(()=>post('dates'))
      return
    }
    if(attempts++ && (!model||attempts>2))return finish(message)
    if(attempts===2){
      log('Checking with the built-in planner · '+message,{results:[],tasks:[],sql:'',python:''})
      schedule(()=>post('plan'))
      return
    }
    log('Retrying · '+message,{results:[],sql:'',python:'',tasks:[]})
    schedule(()=>void plan(message))
  }
  async function plan(feedback=''){
    if(!model){
      log(feedback?'Rechecking column names':'Planning locally')
      // Normalize common shorthand on a retry without changing source data.
      post('plan',feedback?null:undefined)
      return
    }
    log('Planning with '+prefs.model)
    try {
      const response=await planWithModel(prefs,question,fields,schema,AbortSignal.any([signal,AbortSignal.timeout(300000)]),feedback,candidate)
      schedule(()=>post('plan',response),0)
    } catch(e){
      if(!signal.aborted) schedule(()=>{log('Local model unavailable or invalid · trying built-in planner');post('plan')})
    }
  }
  worker.onmessageerror=worker.onerror=()=>finish('Analysis worker failed. Reopen the local app and try again.')
  worker.onmessage=({data:d})=>{
    if(signal.aborted||state.done)return
    if(d.stage==='recovery'){
      patch({diagnostics:[...state.diagnostics??[],{reason:d.duplicate?'Duplicate SQL verification rejected. The independent check uses exact cleaned source coefficients.':'AVG × COUNT cannot establish exact precision. Checking a matched additive projection against full source coefficients.',state:'Rejected before execution',script:d.rejected}]})
      log((d.duplicate?'Duplicate SQL rejected':'AVG × COUNT rejected')+' · Deterministic additive SQL check plus independent exact source arithmetic',{check:d.check})
      return
    }
    if(d.stage==='execution'){patch({execution:d.execution});return}
    if(d.stage==='agreement'){log('Calculations agree · Checking intent');return}
    if(d.stage==='accumulator'){log('Repeated Python sum · checking with a separate accumulator',{check:d.check});return}
    if(d.stage==='alternate'||d.stage==='repaired'){
      log(d.stage==='alternate'?'Repeated SQL · checking arithmetic with a different expression on the same rows':'Corrected scalar aggregation · retrying Python',{python:d.python??state.python,check:d.check})
      return
    }
    clearTimeout(timeout)
    schedule(()=>{
      switch(d.stage){
        case 'fields':
          patch({matches:d.matches,prior:context?.questions})
          if(context)log('Continuing · '+context.questions.at(-1))
          for(const hint of d.hints)log('Possible match · '+hint)
          if(d.compiled){
            custom=false
            log('Using validated '+language+' plan')
            post('plan')
            break
          }
          fields=custom?d.layout:d.fields;candidate=d.candidate;if(custom)void generate();else void plan();break
        case 'planned':log('Plan ready',{tasks:d.tasks});schedule(()=>post('compile'));break
        case 'sql':log('Running SQL · '+(d.index+1)+' of '+state.tasks.length,{execution:undefined,sql:d.sql,python:''});schedule(()=>post('sql'),450);break
        case 'python':log('Running Python',{execution:undefined,sql:'',python:d.python});schedule(()=>post('python'),450);break
        case 'verify':log('Checking calculations');schedule(()=>post('verify'));break
        case 'result':
          log(verdict(d.result)+' · '+d.result.name,{results:[...state.results,d.result]})
          if(custom&&queue.length){
            attempts=0
            fields+='\n'+verdict(d.result)+' · step '+(state.results.length-1)+' columns: '+JSON.stringify(d.result.headers)
            schedule(execute)
          }
          else if(d.more)schedule(()=>post('compile'))
          else finish()
          break
        case 'customVerify':log('Execution successful · Comparing calculations');schedule(()=>post('crosscheck'));break
        case 'failure':
          if(custom&&previous){
            const item=previous as Program
            patch({diagnostics:[...state.diagnostics??[],{reason:d.reason,state:state.execution?'Execution attempted · rejected':'Rejected before execution',script:(item.sql||item.python)+'\n\nVerification\n'+item.check}]})
          }
          failure=d.message.slice(0,240)
          if(d.fatal)finish(d.message)
          else if(!custom)retry(d.message)
          else if(attempts++<2){
            log('Retrying · '+d.message.slice(0,240))
            // Never include runtime error text or cell values in model feedback.
            schedule(()=>void generate('Repair only step '+state.results.length+' ('+(previous as Program).plan+'). Keep its column order and return one object. '+d.reason))
          }else finish(d.message.slice(0,300))
      }
    },0)
  }
  log('Reading '+sources.length+' cleaned sheet'+(sources.length===1?'':'s'))
  timeout=window.setTimeout(()=>finish('Reading timed out.'),45000)
  try{worker.postMessage({cmd:'inspect',sources,question,language,context,custom,preferLocal})}catch{finish('Unable to read the selected sheets.')}
  return ()=>{
    patch({paused:!state.paused})
    if(!state.paused&&waiting){const fn=waiting;waiting=undefined;schedule(fn,0)}
  }
}
