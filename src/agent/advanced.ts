import {numberOf} from '../cleaning/profile'
import type {Sheet} from './plan'
import type {Link} from './relationships'
import {verifyRows,type Cell} from './custom'
import {groupedReference,verifyGroups} from './verification'

// Disproof only. A correct numerical reference cannot prove how arbitrary
// programs obtained it. Resolve an entire question before choosing a field.
export function checkAdvanced(question:string,sheets:Sheet[],links:Link[],output:Cell[][]){
  const q=question.trim().replace(/[?.]$/,'').replace(/^(?:what is|calculate|compute) (?:the )?/i,'')
  const ratio=/^(sum|total|average|mean) (?:of )?valid ratios of (.+?) to (.+)$/i.exec(q)
  if(ratio&&sheets.length===1){
    const sheet=sheets[0]
    const columns=ratio.slice(2).map(name=>sheet.columns.filter(c=>c.name.trim().toLowerCase()===name.toLowerCase()))
    if(columns.some(m=>m.length!==1||!m[0].numeric))return false
    const [[a],[b]]=columns
    let count=0,total=0
    for(const row of sheet.rows){
      const x=numberOf(row[a.i]),y=numberOf(row[b.i])
      if(x===null||!y)continue
      total+=x/y
      count++
    }
    if(!count)throw Error('Verification failed against cleaned data. No valid ratios.')
    try{verifyRows(output,[[/^(sum|total)$/i.test(ratio[1])?total:total/count]])}
    catch{throw Error('Verification failed against cleaned data. Check nulls and zero denominators.')}
    return true
  }
  const having=/^((sum|total|average|mean|min|max) (.+?) by (.+?)) having \2 \3\s*(>=|<=|>|<|=)\s*(-?\d+(?:\.\d+)?)$/i.exec(q)
  if(having){
    const groups=groupedReference(having[1],sheets,links)
    if(!groups)return false
    const op=having[5],n=Number(having[6])
    if(!Number.isFinite(n))return false
    for(const [key,x] of groups){
      const keep=op==='>'?x>n:op==='<'?x<n:op==='>='?x>=n:op==='<='?x<=n:x===n
      if(!keep)groups.delete(key)
    }
    verifyGroups(output,groups)
    return true
  }
  const match=/^(median|population variance|sample variance|population standard deviation|sample standard deviation|count distinct|average|mean|sum|total|minimum|maximum) (?:of )?(.+)$/i.exec(q)
  if(!match)return false
  const fields=sheets.flatMap(s=>s.columns.filter(c=>c.name.trim().toLowerCase()===match[2].toLowerCase()).map(c=>({s,c})))
  if(fields.length!==1)return false
  const [{s,c}]=fields
  const op=match[1].toLowerCase()
  const check=(n:number|null)=>{
    try{verifyRows(output,[[n]])}
    catch{throw Error('Verification failed against cleaned data. Check the statistic, input column and null handling.')}
    return true
  }
  if(op==='count distinct'){
    const values=s.rows.map(r=>c.numeric?numberOf(r[c.i]):r[c.i])
    return check(new Set(values.filter(v=>v!=null)).size)
  }
  if(!c.numeric){
    if(c.count>0&&c.count+c.missing<s.rows.length&&!c.identifier)throw Error('Verification failed against cleaned data. Resolve mixed numeric and text values before calculating.')
    return false
  }
  // Leave complete simple measures to the provenance-aware scalar verifier.
  const basic=['average','mean','sum','total','minimum','maximum'].includes(op)
  if(basic&&!c.missing)return false
  const xs=s.rows.map(r=>numberOf(r[c.i])).filter((v):v is number=>v!==null)
  if(!xs.length)return false
  if(basic){
    if(op==='minimum'||op==='maximum')return check(xs.reduce((a,b)=>op==='minimum'?Math.min(a,b):Math.max(a,b)))
    const sum=xs.reduce((a,b)=>a+b,0)
    return check(op==='average'||op==='mean'?sum/xs.length:sum)
  }
  if(op==='median'){
    xs.sort((a,b)=>a-b)
    const i=Math.floor(xs.length/2)
    return check(xs.length%2?xs[i]:xs[i-1]/2+xs[i]/2)
  }
  // Welford's recurrence avoids subtracting two large squared totals.
  let mean=0,m2=0,n=0
  for(const x of xs){
    const d=x-mean
    mean+=d/++n
    m2+=d*(x-mean)
  }
  const divisor=op.startsWith('sample')?n-1:n
  if(!divisor)return check(null)
  const variance=m2/divisor
  return check(op.endsWith('variance')?variance:Math.sqrt(variance))
}
