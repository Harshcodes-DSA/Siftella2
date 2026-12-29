import { Wllama } from '@wllama/wllama/esm/index.js'
import wasm from '@wllama/wllama/esm/single-thread/wllama.wasm?url&inline'
import { operations } from './intent'

const quiet = () => {}
async function withTimeout<T>(work:Promise<T>,ms:number) {
  let timer:number|undefined
  const limit=new Promise<never>((_,reject)=>{
    timer=window.setTimeout(()=>reject(new Error('Local model timed out')),ms)
  })
  try {return await Promise.race([work,limit])}
  finally {window.clearTimeout(timer)}
}

export async function loadModel(file:File,context=1024) {
  const engine = new Wllama({'single-thread/wllama.wasm':wasm}, {
    suppressNativeLog:true, logger:{debug:quiet,log:quiet,warn:quiet,error:quiet},
  })
  try {
    await withTimeout(engine.loadModel([file],{n_ctx:context,n_threads:1,n_batch:128,seed:42}),90_000)
    return engine
  } catch(error) {
    void engine.exit().catch(quiet)
    throw error
  }
}

// The only permissible output is a calculation name. Neither the model nor
// the prompt can supply executable instructions, query text or result values.
export async function interpret(engine:Wllama,question:string,signal:AbortSignal) {
  const labels = [...operations,'unknown']
  const output = await withTimeout(engine.createChatCompletion([
    {role:'system',content:'Choose the math operation. Answer with one word: '+labels.join(', ')+'. Use sum for totals, max for highest, min for lowest.'},
    {role:'user',content:question},
  ],{nPredict:6,useCache:false,abortSignal:signal,
    onNewToken(_token,_piece,text,control) {
      if (labels.includes(text.trim())) control.abortSignal()
    },
    sampling:{temp:0,grammar:'root ::= '+labels.map(v=>JSON.stringify(v)).join(' | ')+'\n'}}),110_000)
  return operations.find(op=>op===output.trim())
}
