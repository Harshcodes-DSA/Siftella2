// Separate loopback diagnostic. Never uses a dataset or pulls weights.
import {writeFileSync} from 'node:fs'
const model=process.argv[2]||'qwen2.5-coder:1.5b'
const api='http://127.0.0.1:11434/api/'
const tags=await (await fetch(api+'tags',{redirect:'error'})).json()
if(!tags.models.some(m=>m.name===model)||/cloud/i.test(model))throw Error('Local model required')
const observations=[]
for(const cold of [true,false]){
 const start=performance.now()
 const response=await fetch(api+'chat',{method:'POST',redirect:'error',signal:AbortSignal.timeout(120000),headers:{'Content-Type':'application/json'},body:JSON.stringify({model,messages:[{role:'user',content:'Respond with just OK'}],stream:true,options:{temperature:0,num_predict:8,num_ctx:4096},keep_alive:cold?'1m':0})})
 if(!response.ok)throw Error(String(response.status))
 let buffer='',firstMs
 for await(const chunk of response.body.pipeThrough(new TextDecoderStream())){
   buffer+=chunk
   const lines=buffer.split('\n')
   buffer=lines.pop()
   for(const line of lines.filter(Boolean)){
     const d=JSON.parse(line)
     if(d.message?.content)firstMs??=performance.now()-start
     if(d.done) observations.push({cold,model,firstMs,ms:performance.now()-start,loadMs:d.load_duration/1e6,tokens:d.eval_count,tokensPerSec:1e9*d.eval_count/d.eval_duration})
   }
 }
}
writeFileSync(process.argv[3]||'reports/load.json',JSON.stringify(observations,null,2))
