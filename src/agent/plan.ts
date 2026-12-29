import {requestedScope,type Filter} from './guidedScope'
import type {Source} from '../ai/answer'
import {clean} from '../cleaning/clean'
import {profile} from '../cleaning/profile'

export const operations=['sum','avg','min','max','count'] as const
export type Op=typeof operations[number]
export type Sheet=ReturnType<typeof inspect>
export function inspect({file,sheet,table,options}:Source){
  const {columns,rows}=profile(table,options.header,clean(table,options))
  return {name:sheet?file+' · '+sheet:file,columns,rows}
}
export type Plan={predicates?:import('./intent').Predicate[],filter?:Filter,sheet:number,metric:number,group:number,month:boolean,op:Op,order:'top'|'bottom'|'source',limit:number}
export const schema={
  type:'object',additionalProperties:false,required:['steps'],properties:{steps:{type:'array',minItems:1,maxItems:8,items:{
    type:'object',additionalProperties:false,required:['sheet','metric','group','month','op','order','limit'],
    properties:{sheet:{type:'integer'},metric:{type:'integer'},group:{type:'integer'},month:{type:'boolean'},
      op:{type:'string',enum:operations},order:{type:'string',enum:['top','bottom','source']},limit:{type:'integer',minimum:1,maximum:100}}
  }}}
}
export function validate(input:unknown,sheets:Sheet[]):Plan[]{
  const steps=(input as {steps?:Plan[]})?.steps
  if(!Array.isArray(steps)||!steps.length||steps.length>8) throw Error('Choose one to eight calculations.')
  return steps.map(step=>{
    const {sheet,metric,group,month,op,order,limit}=step
    const data=sheets[sheet]
    if(!Number.isInteger(sheet)||!data||!Number.isInteger(group)||!(group===-1||data.columns[group])||
      !Number.isInteger(metric)||(op!=='count'&&!data.columns[metric]?.numeric)||!operations.includes(op)||
      typeof month!=='boolean'||(month&&(group===-1||data.columns[group].identifier))||!['top','bottom','source'].includes(order)||
      !Number.isInteger(limit)||limit<1||limit>100) throw Error('Invalid field or operation. Use the displayed column names.')
    if(step.filter!==undefined||step.predicates!==undefined)throw Error('Only local predicates are supported.')
    return {sheet,metric:op==='count'?-1:metric,group,month,op,order,limit}
  })
}
const norm=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const has=(text:string,name:string)=>!!name&&(' '+text+' ').includes(' '+name+' ')
export function checkScope(question:string){
  const q=norm(question)
  if(/\b(median|variance|forecast|predict|correlation|where|excluding|only|greater|less|profit|growth|between|filter|minus|ratio|margin|above|below|for|in|from|over|under)\b/.test(q)||/[<>/=]/.test(question))
    throw Error('This calculation needs a different plan. Try “Top 3 regions by total Sales” or “Average Sales by Region”.')
}
export function localPlan(question:string,sheets:Sheet[]):Plan[] {
  const scoped=requestedScope(question,sheets)
  if(scoped)return [scoped]
  checkScope(question)
  const q=norm(question)
  const order=/\b(top|highest|largest|best|most)\b/.test(q)?'top':/\b(lowest|bottom|least|worst|smallest)\b/.test(q)?'bottom':'source'
  const limit=Number(q.match(/\b(?:top|bottom|highest|lowest) (\d+)/)?.[1]??(order==='source'?100:1))
  const ops:Op[]=[]
  if(/\b(total|sum|combined|totals)\b/.test(q)) ops.push('sum')
  if(/\b(average|mean|avg)\b/.test(q)) ops.push('avg')
  if(/\b(minimum|min)\b/.test(q)) ops.push('min')
  if(/\b(maximum|max)\b/.test(q)) ops.push('max')
  if(/\b(count|how many|number of)\b/.test(q)) ops.push('count')
  if(!ops.length){
    if(order==='source'&&!/\b(compare|breakdown|by|per|rank|monthly|each|share|summarize)\b/.test(q)) throw Error('Name a calculation and column, such as “Total Sales by Region”.')
    ops.push('sum')
  }
  const named=sheets.filter(s=>has(q,norm(s.name.split('.')[0]).split(' ')[0]))
  const steps:Plan[]=[]
  sheets.forEach(({columns},sheet)=>{
    if(named.length&&!named.includes(sheets[sheet]))return
    const mentioned=columns.filter(c=>has(q,norm(c.name))||has(q,norm(c.name)+'s'))
    const by=q.match(/\b(?:by|per|each) (.+)/)?.[1]??''
    let key=mentioned.find(c=>has(by,norm(c.name))&&!c.numeric)??mentioned.find(c=>!c.numeric)
    const monthly=/\b(month|monthly|months)\b/.test(q)
    if(monthly) key=columns.find(c=>norm(c.name)==='month')??columns.find(c=>!c.identifier&&/date/i.test(c.name))
    if((by||monthly)&&!key) return
    const fields=mentioned.filter(c=>c.numeric)
    if(!fields.length&&sheets.some(s=>s.columns.some(c=>c.numeric&&has(q,norm(c.name))))&&!named.length)return
    const choices=fields.length?fields:columns.filter(c=>c.numeric)
    for(const op of ops){
      if(op!=='count'&&!fields.length&&choices.length!==1&&!/compare|summarize/.test(q))continue
      for(const metric of op==='count'?[-1]:choices.map(c=>c.i)){
        steps.push({sheet,metric,group:key?.i??-1,month:monthly&&!!key&&/date/i.test(key.name),
          op:!key&&op==='sum'&&order!=='source'?(order==='top'?'max':'min'):op,order,limit})
      }
    }
  })
  if(!steps.length)throw Error('Check your numeric and grouping columns. Try “Average Sales by Region”.')
  return validate({steps},sheets)
}
export function title(p:Plan,s:Sheet){
  return s.name+' · '+(p.op==='count'?'Row count':p.op.toUpperCase()+' '+s.columns[p.metric].name)+
    (p.group<0?'':' by '+(p.month?'month':s.columns[p.group].name))+
    (p.order==='source'?'':' · '+p.order+' '+p.limit)+
    ' · Scope: '+(p.filter?s.columns[p.filter.column].name+' = '+p.filter.value:p.predicates?.length?p.predicates.map(f=>s.columns[f.column].name+' '+f.op+' '+(f.kind==='category'?s.rows.find(r=>r[f.column]?.trim().toLowerCase()===f.value)?.[f.column]??f.value:f.value)).join(' and '):'All rows')
}
