import type {Table} from './data'
import type {PageStore} from './schema'

export const stores = new WeakMap<Table,PageStore>()
type Invoke = (command:string,args:{message:string})=>Promise<string>
const invoke=(window as Window & {__TAURI_INTERNALS__?:{invoke:Invoke}}).__TAURI_INTERNALS__?.invoke
const token=location.hostname==='127.0.0.1'?document.querySelector<HTMLMetaElement>('meta[name=local-engine]')?.content:undefined
export const hasBridge=!!(invoke||token)
export async function request(command:object) {
  const message=JSON.stringify(command)
  let result
  if (invoke) result=JSON.parse(await invoke('local_data',{message}))
  else if (token) {
    const response=await fetch(location.origin+'/data',{method:'POST',mode:'same-origin',redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',body:message,headers:{'X-Siftella':token}})
    if (!response.ok) throw new Error('Local session expired')
    result=await response.json()
  } else throw new Error('No engine')
  if(result.error) throw new Error(result.error)
  return result
}
let ready:Promise<boolean>|undefined
export function available(){
  if(!hasBridge) return Promise.resolve(false)
  // Reset leftover tables on a webview reload. Each local web tab gets its own session.
  return ready??=request({op:'reset'}).then(()=>true,()=>false)
}
export function release(key:string) {
  void request({op:'drop',key}).catch(()=>{})
}

// Close the dedicated loopback session on a normal page exit. The launcher
// also expires idle sessions if the browser is killed or the request is lost.
if(token) window.addEventListener('pagehide',event=>{
  if(!event.persisted) void fetch(location.origin+'/data',{method:'POST',mode:'same-origin',redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,
    headers:{'X-Siftella':token},body:'{"op":"close"}'}).catch(()=>{})
})
