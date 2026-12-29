import {verifyRows,type Cell} from './custom'
import {numberOf} from '../cleaning/profile'
import {population,verifyPopulation} from './guidedScope'
import type {Plan,Sheet} from './plan'

// A mismatch disproves a result. Agreement never confers provenance here.
// This pass reads cleaned data directly and never runs either generated script.
export function checkReference(question:string,sheets:Sheet[],plans:Plan[],output:Cell[][]){
  const first=plans[0],sheet=sheets[first.sheet]
  const ids=verifyPopulation(question,sheets,first,population(sheet,first))
  const buckets=new Map<string|null,number[]>()
  if(first.group===-1)buckets.set(null,[])
  for(const i of ids){
    const key=first.group<0?null:sheet.rows[i][first.group]??null
    let list=buckets.get(key)
    if(!list)buckets.set(key,list=[])
    list.push(i)
    if(buckets.size>5000)throw Error('Too many groups for independent verification.')
  }
  const expected=[...buckets].map(([key,rows])=>{
    const values=plans.map(p=>{
      if(p.op==='count')return rows.length
      const nums=rows.map(i=>numberOf(sheet.rows[i][p.metric])).filter((x):x is number=>x!==null)
      if(!nums.length)return null
      const sum=nums.reduce((a,b)=>a+b,0)
      if(p.op==='sum')return sum
      if(p.op==='avg')return sum/nums.length
      return nums.reduce((a,b)=>p.op==='min'?Math.min(a,b):Math.max(a,b))
    })
    return {key,values}
  })
  try{
    if(first.group<0)return verifyRows(output,[expected[0].values])
    if(first.order==='source'){
      const index=new Map(expected.map(r=>[r.key,r.values]))
      for(const [key,...values] of output){
        if(typeof key==='number'||!index.has(key))throw Error()
        verifyRows([values],[index.get(key)!])
        index.delete(key)
      }
      if(index.size)throw Error()
    }else{
      if(expected.some(r=>r.values[0]===null))throw Error()
      expected.sort((a,b)=>(first.order==='top'?-1:1)*(a.values[0]!-b.values[0]!))
      verifyRows(output,expected.slice(0,first.limit).map(r=>[r.key,...r.values]))
    }
  }catch{throw Error(first.group<0?'Verification failed against cleaned data.':'Grouped verification failed. Check keys, values, sort and limit.')}
}

// Per-metric numerical evidence is separate from provenance of arbitrary code.
export function metricChecks(plans:Plan[],sheets:Sheet[],output:Cell[][]){
  if(output.length!==1||output[0].length!==plans.length)throw Error('Verification failed against cleaned data. Invalid result shape.')
  return plans.map((p,i)=>{
    const sheet=sheets[p.sheet],ids=population(sheet,p),value=output[0][i]
    const fail=()=>{throw Error('Verification failed against cleaned data. Check each metric.')}
    if(p.op==='count')return value===ids.length?'exact row count':fail()
    if(sheet.columns[p.metric].precisionRisk||typeof value!=='number')return 'precision unverified'
    const nums=ids.map(id=>sheet.rows[id][p.metric]?.trim()).filter((x):x is string=>!!x)
    if(!nums.length||!['sum','avg'].includes(p.op))return 'reference comparison only'
    const total=nums.reduce((s,x)=>s+BigInt(x.replace(/\.0*$/,'')||'0'),0n)
    if(p.op==='sum')return Number.isSafeInteger(value)&&BigInt(value)===total?'exact sum':fail()
    const expected=Number(total)/nums.length
    const fmt=new Intl.NumberFormat('en-US',{maximumFractionDigits:5})
    if(fmt.format(value)!==fmt.format(expected))return fail()
    return 'rounded mean matches source ratio'
  })
}
