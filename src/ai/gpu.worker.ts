import {boundedBytes,modelDestination} from './integrity'
import {hashes} from './gpuHashes'
import {MLCEngine,prebuiltAppConfig,type ChatCompletionMessageParam} from '@mlc-ai/web-llm'

const id='Qwen2.5-Coder-7B-Instruct-q4f16_1-MLC'
const record=prebuiltAppConfig.model_list.find(m=>m.model_id===id)!
const appConfig={model_list:[{...record,integrity:{model_lib:'sha256-7x4D3gSqe9BIbum1OR2QIbDyMNemxO+Wps2CLuvs3Sg='}}]}
let engine:MLCEngine
const fetchAsset=globalThis.fetch.bind(globalThis)
let online=false
globalThis.fetch=(input,init)=>{
  if(!online)throw Error('Model cache incomplete. Enable downloads to restore missing files.')
  const req=new Request(input,init)
  const name=assetName(req)
  return readAsset(req,name).then(async bytes=>verified(bytes,name))
}
async function readAsset(req:Request,name:string){
  for(let attempt=0;;attempt++){
    try{
      const res=await fetchAsset(req,{credentials:'omit',referrerPolicy:'no-referrer'})
      if(!res.ok)throw Error('HTTP '+res.status)
      if(!modelDestination(res.url))throw Error('Unexpected model source.')
      return await boundedBytes(res,128*1024*1024)
    }catch(error){
      if(req.signal.aborted||attempt>=2)throw Error('Download failed for '+name+'. Retry to resume.')
      await new Promise(resolve=>setTimeout(resolve,1000*2**attempt))
    }
  }
}
// WebLLM uses Cache.add on misses. Check each asset before committing it.
// This override is scoped to this dedicated model worker.
const prefix=record.model+'/resolve/main/'
function assetName(req:Request){
  const name=new URL(req.url).pathname.split('/').pop()!
  if(req.method!=='GET'||!(req.url===record.model_lib||req.url===prefix+name)||!Object.hasOwn(hashes,name))
    throw Error('Unexpected model asset.')
  return name
}
async function verified(bytes:ArrayBuffer,name:string){
  const digest=await crypto.subtle.digest('SHA-256',bytes)
  const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
  if(hex!==hashes[name])throw Error('Integrity check failed for '+name+'.')
  return new Response(bytes)
}
const match=Cache.prototype.match
Cache.prototype.match=async function(input:RequestInfo|URL,options?:CacheQueryOptions){
  const req=new Request(input)
  const name=assetName(req)
  const response=await match.call(this,req,options)
  if(!response)return
  try{
    return await verified(await boundedBytes(response,128*1024*1024),name)
  }catch{
    await this.delete(req)
    if(!online)throw Error('Model cache integrity check failed. Enable downloads and retry.')
    return undefined
  }
}
Cache.prototype.add=async function(input:RequestInfo|URL){
  const req=new Request(input)
  if(!online)throw Error('Model cache incomplete. Enable downloads to restore missing files.')
  const name=assetName(req)
  await this.put(req,await verified(await readAsset(req,name),name))
}
async function erase(){
  for(const scope of ['webllm/model','webllm/config','webllm/wasm']){
    const cache=await caches.open(scope)
    for(const req of await cache.keys()){
      if(req.url.startsWith(prefix)||req.url===record.model_lib)await cache.delete(req)
    }
  }
}
self.onmessage=async({data})=>{
  try{
    if(data.cmd==='stop'){await engine?.interruptGenerate();return}
    if(data.cmd==='delete'){
      await erase()
    }else if(data.cmd==='load'){
      online=data.downloads
      engine=new MLCEngine({appConfig,initProgressCallback:r=>self.postMessage({progress:r.progress,text:r.text})})
      await engine.reload(id)
      online=false
    }else{
      const stream=await engine.chat.completions.create({
        messages:data.messages as ChatCompletionMessageParam[],stream:true,
        temperature:data.code?0:data.temperature,max_tokens:data.code?1200:data.length,
        ...(data.code?{response_format:{type:'json_object' as const}}:{})
      })
      let answer=''
      for await(const chunk of stream){
        answer+=chunk.choices[0]?.delta.content??''
        self.postMessage({draft:answer})
      }
      if(!answer.trim())throw Error('No reply from WebGPU. Try a shorter question.')
      self.postMessage({answer})
      return
    }
    self.postMessage({answer:''})
  }catch(e){online=false;self.postMessage({error:String(e).slice(0,300)})}
}
