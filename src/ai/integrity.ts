import {sha256} from '@noble/hashes/sha256'
import {bytesToHex} from '@noble/hashes/utils'

// Verify the exact File snapshot handed to the loader, including on reuse.
export async function authenticated(file:Blob,size:number,hash:string,signal?:AbortSignal){
  if(file.size!==size||!Number.isSafeInteger(size)||size<=0||!/^[a-f0-9]{64}$/.test(hash))return false
  const digest=sha256.create()
  const reader=file.stream().getReader()
  let count=0
  try{
    for(;;){
      signal?.throwIfAborted()
      const {done,value}=await reader.read()
      if(done)break
      count+=value.length
      if(count>size)return false
      digest.update(value)
    }
    return count===size&&bytesToHex(digest.digest())===hash
  }finally{await reader.cancel().catch(()=>{})}
}

export async function ggufHeader(file:Blob){
  if(file.size<24)return false
  const view=new DataView(await file.slice(0,24).arrayBuffer())
  if(view.getUint32(0,true)!==0x46554747||![2,3].includes(view.getUint32(4,true)))return false
  const tensors=view.getBigUint64(8,true),fields=view.getBigUint64(16,true)
  return tensors>0n&&fields>0n&&tensors<=1000000n&&fields<=1000000n&&
    24n+tensors*24n+fields*13n<BigInt(file.size)
}

export function modelDestination(url:string){
  const u=new URL(url)
  return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&
    (u.hostname==='raw.githubusercontent.com'||/(^|\.)(huggingface\.co|hf\.co)$/.test(u.hostname))
}

// A declared length is only a hint. Bound the decoded stream as well.
export async function boundedBytes(response:Response,limit:number){
  const reader=response.body?.getReader()
  if(!reader)throw Error('Empty response.')
  let size=0
  const chunks:Uint8Array[]=[]
  try{
    for(;;){
      const {done,value}=await reader.read()
      if(done)break
      size+=value.length
      if(size>limit)throw Error('Response exceeds the allowed size.')
      chunks.push(value)
    }
  }finally{await reader.cancel().catch(()=>{})}
  const bytes=new Uint8Array(size)
  let offset=0
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
  return bytes.buffer
}
