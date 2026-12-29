import {useEffect,useRef,useState} from 'react'
import GPUWorker from './gpu.worker?worker&inline'
import type {Preferences} from './ollama'

export const gpuName='Qwen 2.5 Coder · 7B WebGPU'
const key='siftella.webgpu.7b.v1'
function saved(){try{return localStorage.getItem(key)??''}catch{return ''}}

async function compatibility(){
  if(!isSecureContext||!navigator.gpu||!globalThis.caches)return 'WebGPU needs HTTPS or localhost and a supported browser.'
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'})
  if(!adapter||adapter.info?.isFallbackAdapter)return 'No hardware WebGPU adapter found. Enable hardware acceleration or use a CPU model.'
  if(!adapter.features.has('shader-f16'))return 'This GPU lacks the shader-f16 feature required by this model.'
  if(adapter.limits.maxStorageBufferBindingSize<1<<30||adapter.limits.maxBufferSize<1<<30||adapter.limits.maxComputeWorkgroupStorageSize<32768)return 'The GPU buffer or workgroup limits are too low for Qwen 7B.'
  return ''
}

export function useGPU(prefs:Preferences,activate:()=>Promise<void>,fail:(message:string)=>void){
  const allowed=prefs.downloads
  const worker=useRef<Worker|null>(null)
  const [cached,cache]=useState(saved)
  const [issue,warn]=useState('Checking WebGPU…')
  const [task,report]=useState<{progress:number,text:string}>()
  const [ready,setReady]=useState(false)
  const cancelPending=useRef<()=>void>(()=>{})
  function remember(value:string){
    cache(value)
    try{if(value)localStorage.setItem(key,value);else localStorage.removeItem(key)}catch{}
  }
  function release(){
    worker.current?.terminate()
    worker.current=null
    cancelPending.current()
    setReady(false)
    report(undefined)
  }
  useEffect(()=>{compatibility().then(warn).catch(()=>warn('WebGPU is unavailable in this browser.'));return ()=>worker.current?.terminate()},[])
  useEffect(()=>{if(!allowed&&!ready&&worker.current)release()},[allowed])
  function request(w:Worker,payload:object,progress?:(s:string)=>void){
    return new Promise<string>((resolve,reject)=>{
      cancelPending.current=()=>reject(new DOMException('Cancelled','AbortError'))
      w.onerror=()=>reject(Error('WebGPU worker stopped. Check GPU memory and reload the model.'))
      w.onmessage=({data})=>{
        if(data.error)reject(Error(data.error))
        else if(data.progress!==undefined)report(data)
        else if(data.draft!==undefined)progress?.(data.draft)
        else resolve(data.answer)
      }
      w.postMessage(payload)
    })
  }
  async function start(remove=false){
    if(task||(!remove&&(issue||(!allowed&&cached!=='ready'))))return
    fail('')
    if(!remove)await activate()
    release()
    report({progress:0,text:remove?'Removing cached files…':'Preparing WebGPU…'})
    try{
      const w=worker.current=new GPUWorker()
      if(remove){
        await request(w,{cmd:'delete'})
        remember('')
        release()
      }else{
        if(!cached){
          const {quota,usage}=await navigator.storage.estimate()
          if(w!==worker.current)return
          if(quota&&quota-(usage??0)<4700000000)throw Error('Free at least 4.7 GB of browser storage before downloading.')
          remember('partial')
        }
        await request(w,{cmd:'load',downloads:allowed})
        remember('ready')
        setReady(true)
      }
    }catch(e){
      if((e as Error).name!=='AbortError'){release();fail((e as Error).message)}
    }finally{report(undefined)}
  }
  const infer:NonNullable<Preferences['infer']>=async(messages,signal,code,progress)=>{
    signal.throwIfAborted()
    const w=worker.current
    if(!ready||!w)throw Error('Reload Qwen 7B in Settings.')
    const stop=()=>{if(w===worker.current)release()}
    signal.addEventListener('abort',stop,{once:true})
    try{
      const answer=await request(w,{cmd:'generate',messages,code,temperature:prefs.temperature,length:prefs.length},progress)
      signal.throwIfAborted()
      return answer
    }finally{signal.removeEventListener('abort',stop)}
  }
  return {ready,task,issue,cached,start,release,infer}
}
