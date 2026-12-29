import {authenticated,modelDestination} from './integrity'
import {useEffect,useRef,useState} from 'react'
import {sha256} from '@noble/hashes/sha256'
import {bytesToHex} from '@noble/hashes/utils'

export const directModels=[
  {id:'Qwen2.5-0.5B-Instruct',name:'Qwen 2.5 · 0.5B',category:'General',ram:4,size:397808192,hash:'6eb923e7d26e9cea28811e1a8e852009b21242fb157b26149d3b188f3a8c8653'},
  {id:'Qwen2.5-Coder-1.5B-Instruct',name:'Qwen 2.5 Coder · 1.5B',category:'Coding',ram:8,size:986048800,hash:'f530705d447660a4336c329981af164b471b60b974b1d808d57e8ec9fe23b239'},
  {id:'Qwen2.5-Coder-3B-Instruct',name:'Qwen 2.5 Coder · 3B',category:'Coding',ram:16,size:1929903360,hash:'3da3afe6cf5c674ac195803ea0dd6fee7e1c228c2105c1ce8c66890d1d4ab460'},
]
type Entry=typeof directModels[number]
const folder=async()=> (await navigator.storage.getDirectory()).getDirectoryHandle('siftella-models',{create:true})
const filename=(m:Entry)=>m.id+'-Q4_K_M.gguf'
async function fileFor(m:Entry){
  const dir=await folder()
  return (await dir.getFileHandle(filename(m))).getFile()
}
export const defaultKey='siftella.direct.v1'
export function useDirect(allowed:boolean,activate:(file:File,m:Entry)=>Promise<void>,unload:()=>void,active:string){
  const [saved,setSaved]=useState<string[]>([])
  const [error,fail]=useState('')
  const [task,setTask]=useState<{id:string,bytes:number,paused:boolean}>()
  const current=useRef<AbortController|null>(null)
  useEffect(()=>{
    let live=true
    const check=new AbortController()
    async function restore(){
      if(!navigator.storage?.getDirectory)return
      for(const m of directModels){
        try{
          const file=await fileFor(m)
          if(!live)return
          if(file.size===0)continue
          const valid=await authenticated(file,m.size,m.hash,check.signal)
          if(!live)return
          if(!valid){
            fail('Saved model integrity check failed. Download again.')
            if(localStorage.getItem(defaultKey)===m.id)localStorage.removeItem(defaultKey)
            continue
          }
          setSaved(prev=>prev.includes(m.id)?prev:[...prev,m.id])
          if(localStorage.getItem(defaultKey)===m.id)await activate(file,m)
        }catch{/* Missing or cleared browser storage. */}
      }
    }
    void restore()
    return ()=>{live=false;check.abort();current.current?.abort()}
  },[])
  function cancel(){
    current.current?.abort()
    current.current=null
    setTask(undefined)
  }
  useEffect(()=>{if(!allowed)cancel()},[allowed])
  async function use(m:Entry,signal?:AbortSignal){
    fail('')
    try{
      const file=await fileFor(m)
      if(!await authenticated(file,m.size,m.hash,signal))throw Error()
      if(!signal?.aborted)await activate(file,m)
    }
    catch{if(signal?.aborted)return
      fail('Model missing or integrity check failed. Download again.');setSaved(s=>s.filter(id=>id!==m.id))}
  }
  async function erase(m:Entry){
    try{
      await (await folder()).removeEntry(filename(m))
      if(active===m.id)unload()
      setSaved(s=>s.filter(id=>id!==m.id))
      fail('')
    }catch{fail('Unable to delete this file. Close other Siftella tabs and retry.')}
  }
  const pause=useRef(false)
  async function get(m:Entry){
    if(!allowed||current.current)return
    const controller=current.current=new AbortController()
    const {signal}=controller
    let writer:FileSystemWritableFileStream|undefined
    let bytes=0
    pause.current=false
    setTask({id:m.id,bytes,paused:false})
    fail('')
    try{
      if(!navigator.storage?.getDirectory)throw Error('Model storage needs a recent browser with private file storage enabled.')
      const dir=await folder()
      const {quota,usage}=await navigator.storage.estimate()
      if(quota&&quota-(usage??0)<m.size)throw Error('Insufficient browser storage. Free space and retry.')
      const file=await dir.getFileHandle(filename(m),{create:true})
      writer=await file.createWritable()
      const url='https://huggingface.co/bartowski/'+m.id+'-GGUF/resolve/main/'+filename(m)+'?download=true'
      const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal,cache:'no-store'})
      if(!modelDestination(response.url))throw Error('Unexpected model source.')
      if(!response.ok||!response.body)throw Error('Model host returned '+response.status+'. Retry the download.')
      const reader=response.body.getReader()
      const hash=sha256.create()
      // Batch network fragments to keep disk writes bounded on mobile.
      const block=new Uint8Array(1024*1024)
      let filled=0,last=0
      for(;;){
        while(pause.current&&!signal.aborted)await new Promise(r=>setTimeout(r,150))
        signal.throwIfAborted()
        const {done,value}=await reader.read()
        if(done)break
        bytes+=value.length
        if(bytes>m.size)throw Error('Unexpected model size.')
        hash.update(value)
        for(let offset=0;offset<value.length;){
          const count=Math.min(block.length-filled,value.length-offset)
          block.set(value.subarray(offset,offset+count),filled)
          offset+=count
          filled+=count
          if(filled===block.length){await writer.write(block);filled=0}
        }
        signal.throwIfAborted()
        if(performance.now()-last>120){setTask({id:m.id,bytes,paused:pause.current});last=performance.now()}
      }
      if(bytes!==m.size||bytesToHex(hash.digest())!==m.hash)throw Error('Model verification failed. Retry the download.')
      signal.throwIfAborted()
      if(filled)await writer.write(block.subarray(0,filled))
      signal.throwIfAborted()
      await writer.close()
      writer=undefined
      setSaved(s=>[...new Set([...s,m.id])])
      if(!signal.aborted)await use(m,signal)
    }catch(e){
      controller.abort()
      await writer?.abort().catch(()=>{})
      if(current.current===controller)fail(e instanceof TypeError?'Download blocked or interrupted. Check your connection and browser storage, or import a GGUF file.':(e as Error).message)
    }finally{if(current.current===controller)cancel()}
  }
  function toggle(){pause.current=!pause.current;setTask(t=>t&&{...t,paused:pause.current})}
  return {saved,error,task,use,erase,get,cancel,toggle,active}
}
