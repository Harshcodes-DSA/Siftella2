import { answer, type Request } from './answer'
import { clean } from '../cleaning/clean'
import { profile } from '../cleaning/profile'
import type { Scope } from './ollama'

function describe({sources,scope}:Request & {scope?:Scope}) {
  const limit=5200
  const chunks:string[]=[]
  let remaining=limit
  for(const {file,sheet,table,options} of sources) {
    const {rows,columns}=profile(table,options.header,clean(table,options))
    const summary={file,sheet,cleanedRows:rows.length,columnCount:columns.length,
      columns:columns.slice(0,30).map(({name,numeric,missing,min,max,sum,precisionRisk,exact})=>({
        name:name.slice(0,80),missing,...(numeric?precisionRisk?exact?{min:exact.min,max:exact.max,sum:exact.sum}:{precision:'unavailable'}:{min,max,sum}:{})
      })),
      sample:scope==='sample'?rows.slice(0,5).map(row=>row.slice(0,30).map(cell=>cell?.slice(0,80)??null)):undefined
    }
    const text=JSON.stringify(summary)
    chunks.push(text.slice(0,remaining))
    remaining-=text.length
    if(remaining<=0){chunks.push('[Context truncated]');break}
  }
  return {findings:[],message:chunks.join('\n')}
}
self.onmessage = ({data}:MessageEvent<Request & {scope?:Scope}>) =>
  self.postMessage(data.scope?describe(data):answer(data))
