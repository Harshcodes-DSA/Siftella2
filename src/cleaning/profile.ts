import {exactStats} from '../agent/precision'
import {identifierColumns} from '../imports/identifiers'
import type {Table,Row} from '../imports/data'
import type {Result} from './clean'

export function numberOf(value:string|null|undefined){
  const text=value?.trim()
  if(!text || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null
  return Number.isFinite(+text)?+text:null
}
export function profile(table:Table,header:boolean,result:Result){
  const rows:Row[]=[]
  for(let i=header?1:0;i<table.rows.length;i++){
    const diff=result.changes.get(i)
    if(typeof diff!=='string') rows.push(diff??table.rows[i])
  }
  return {rows,columns:describeColumns(table,header,rows)}
}

export function describeColumns(table:Table,header:boolean,rows:Row[]){
  const labels=table.keys??(header?table.rows[0]:[])
  const protectedColumns=identifierColumns(table,header)
  const columns=Array.from({length:table.columns},(_,i)=>{
    const name=labels[i]||'Column '+(i+1)
    const identifier=protectedColumns[i]
    let magnitude=0,precisionRisk=false
    let missing=0,count=0,sum=0,min=Infinity,max=-Infinity
    for(const row of rows){
      if(identifier ? !row[i] : !row[i]?.trim()){missing++;continue}
      if(identifier)continue
      const n=numberOf(row[i])
      if(n!==null){
        magnitude+=Math.abs(n)
        // Bound all partial sums, including cancellation, not just the final total.
        if(!Number.isSafeInteger(magnitude)||/\.\d*[1-9]/.test(row[i]!))precisionRisk=true
        count++;sum+=n;min=Math.min(min,n);max=Math.max(max,n)}
    }
    const numeric=!identifier && count>0 && count+missing===rows.length && !/\byear\b/i.test(name.replaceAll('_',' '))
    const limited=numeric&&!!table.limitedPrecision?.includes(i)
    let exact:ReturnType<typeof exactStats>|undefined
    if(numeric&&precisionRisk&&!limited){
      try{exact=exactStats(rows.map(row=>row[i]))}catch{/* outside the exact envelope */}
    }
    return {name,i,identifier,missing,numeric,sum,min,max,count,precisionRisk:numeric&&(precisionRisk||limited),exact,limited}
  })
  return columns
}


export function summaryValues(c:ReturnType<typeof describeColumns>[number],format:(n:number)=>string){
  if(!c.numeric)return Array(4).fill('—') as string[]
  if(c.exact)return [c.exact.sum,c.exact.average,c.exact.min,c.exact.max]
  if(c.precisionRisk)return Array(4).fill('Precision unavailable') as string[]
  return [c.sum,c.sum/c.count,c.min,c.max].map(format)
}
