import {useEffect,useRef,useState} from 'react'
import {initial,key,list,pull,readPreferences,remove,type Installed,type Preferences,type Progress} from './ollama'

export function useLibrary(clear:()=>void) {
  const [prefs,setPrefs]=useState(readPreferences)
  const [models,setModels]=useState<Installed[]>([])
  const [connected,setConnected]=useState(false)
  const [issue,setIssue]=useState('')
  const [temporary,setTemporary]=useState(false)
  const [progress,setProgress]=useState<Progress>()
  const [paused,setPaused]=useState('')
  const [deleting,setDeleting]=useState('')
  const transfer=useRef<AbortController|null>(null)
  const scan=useRef<AbortController|null>(null)
  function cancel(pause=false) {
    transfer.current?.abort()
    transfer.current=null
    setPaused(pause?progress?.name??'':'')
    setProgress(undefined)
  }
  function configure(change:Partial<Preferences>,reset=false) {
    const next=reset?initial:{...prefs,...change}
    if(!next.enabled) next.model=''
    if(!next.downloads||!next.enabled) cancel()
    if(reset||['model','enabled','scope','memory'].some(k=>k in change)) clear()
    setPrefs(next)
    try {
      if(reset) localStorage.removeItem(key)
      else localStorage.setItem(key,JSON.stringify(next))
      setTemporary(false)
    } catch {setTemporary(true)}
  }
  async function refresh() {
    scan.current?.abort()
    const job=scan.current=new AbortController()
    setIssue('')
    try {
      const installed=await list(AbortSignal.any([job.signal,AbortSignal.timeout(8000)]))
      if(!job.signal.aborted) {setModels(installed);setConnected(true)}
    } catch(e) {
      if(!job.signal.aborted){setConnected(false);setIssue((e as Error).message)}
    }
  }
  useEffect(()=>{
    if(prefs.enabled) void refresh()
    else {setModels([]);setConnected(false);setIssue('')}
    return ()=>{scan.current?.abort();transfer.current?.abort()}
  },[prefs.enabled])
  async function download(name:string) {
    if(!prefs.enabled||!prefs.downloads||transfer.current) return
    const job=transfer.current=new AbortController()
    setProgress({name,status:'Starting download'})
    setPaused('')
    setIssue('')
    try {
      await pull(name,job.signal,p=>{if(!job.signal.aborted)setProgress(p)})
      if(!job.signal.aborted) await refresh()
    } catch(e){if(!job.signal.aborted)setIssue((e as Error).message)}
    finally {if(transfer.current===job) cancel()}
  }
  async function erase(name:string) {
    setDeleting(name)
    try {
      await remove(name)
      if(name===prefs.model) configure({model:''})
      await refresh()
    } catch(e){setIssue((e as Error).message)}
    finally {setDeleting('')}
  }
  return {prefs,configure,models,connected,issue,temporary,refresh,download,progress,cancel,paused,erase,deleting}
}
