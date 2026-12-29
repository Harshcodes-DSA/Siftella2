import {compareDecimal,units} from './precision'
import type {Sheet,Plan,Op} from './plan'
import {numberOf} from '../cleaning/profile'
import {ScopeError} from './guidedScope'

export type Engine='SQL'|'Python'
export function route(text:string,selected:Engine){
  const education=/^(?:please )?(?:explain|teach|describe|how (?:do|can|would) i|what (?:is|does) (?:sql|python|sqlite|a |an ))\b|\b(?:write|generate|show|give)(?: me)? (?:the |a )?(?:(?:sql|sqlite|python) )?(?:query|code|script)\b/i.test(text)
  const sql=/\bsql(?:ite)?\b/i.test(text),py=/\bpython\b/i.test(text)
  const engine:Engine=py?'Python':sql?'SQL':selected
  const question=text.replace(/^(?:run|calculate|compute) (?:this )?(?:in|using) (?:python|sqlite|sql)(?: only)?[ ,:.-]+/i,'').replace(/^(?:please )?(?:(?:using|in|use|with) )?(?:python|sqlite|sql)\b(?: only)?[ ,:.-]*(?:to )?/i,'').replace(/\s+(?:using|in|with) (?:python|sqlite|sql)(?: only)?[.?!]?$/i,'').trim()
  const calculation=/\b(sum|total|totals|average|mean|avg|count|how many|minimum|maximum|min|max|top|bottom|rank|compare|calculate|compute|median|variance|standard deviation|percentile|group by|per|breakdown|highest|lowest|double|triple|halve)\b/i.test(question)
  const needsPlanner=/\b(where|count|for .+ in|in \d{4}|top \d+|bottom \d+)\b|[<>]=?|\b(?:total|sum|average|mean|maximum|minimum) (?!of )\S+ (?!by |per |for |in |from |and )\S+/i.test(question)
  return {needsPlanner,education,engine,question,calculation:calculation||scalarRequest(question),explicit:sql||py,conflict:sql&&py}
}
export function continuation(q:string){
  if(scalarRequest(q))return true
  return /^(?:(?:now|please|show me|show|what about|group|only|the|use) )*(?:(?:top|bottom) \d+|average|mean|total|maximum|minimum|sum)(?: instead)?[?.!]*$|^(?:now |group |what about )?(?:by |(?:double|triple|halve|multiply|divide|round|square|increase|decrease) (?:that|it|this|the previous|the last))|\b(?:those (?:rows|results)|previous result|same (?:rows|filter|scope)|that result)\b/i.test(q)
}

export type Predicate={column:number,kind:'category'|'date'|'number'|'year',op:string,value:string|number}
const fold=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,' ')
const iso=(v:string)=>/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
const ops:Record<string,Op>={total:'sum',sum:'sum',average:'avg',avg:'avg',mean:'avg',min:'min',minimum:'min',maximum:'max',max:'max',count:'count'}
function invalid():never{throw new ScopeError('Please clarify the metric, group or filter. Use exact field names and unambiguous values.')}
function predicate(s:Sheet,term:string):Predicate{
  const explicit=/^(.+?)\s*(>=|<=|=|>|<)\s*(.+)$/.exec(term)
  const value=explicit?explicit[3]:term
  const op=explicit?.[2]??'='
  if(explicit&&/^\d{4}-\d\d-\d\d$/.test(value)&&!iso(value))invalid()
  const matches:Predicate[]=[]
  for(const c of s.columns){
    if(c.identifier||explicit&&fold(c.name)!==explicit[1])continue
    const column=c.i
    if(c.numeric){
      if(explicit&&numberOf(value)!==null)matches.push({column,kind:'number',op,value})
    }else if(/^\d{4}$/.test(value)&&s.rows.some(r=>iso(r[column]??''))){
      matches.push({column,kind:'year',op,value})
    }else if(explicit&&iso(value)&&s.rows.some(r=>iso(r[column]??''))){
      matches.push({column,kind:'date',op,value})
    }else if(op==='='&&value&&s.rows.some(r=>fold(r[column]??'')===value)){
      matches.push({column,kind:'category',op,value})
    }
  }
  if(matches.length!==1)invalid()
  return matches[0]
}

// Closed grammar. Every word must bind to a field, operation or predicate.
// No model-supplied labels, expressions or values enter this compiler.
export function structured(question:string,sheets:Sheet[]):Plan[]|undefined{
  if(sheets.length!==1||/\b(?:then|subsequently|finally)\b/i.test(question))return
  const s=sheets[0]
  let q=fold(question).replace(/[?.!]$/,'').replace(/^(?:what (?:is|are)|show(?: me)?|calculate|compute) (?:the )?/,'')
  // Derived measures need custom code. Do not interpret their operands as
  // category filters on the final field.
  if(/\b(?:ratios? of .+ to |products? of .+ and |divided by |multiplied by )/.test(q))return
  const rank=/^(top|bottom) (\d+) (.+?) by (.+)$/.exec(q)
  const sort=/ (?:sorted |ordered )?(asc(?:ending)?|desc(?:ending)?)$/.exec(q)
  if(sort)q=q.slice(0,-sort[0].length)
  if(rank&&sort)invalid()
  if(rank)q=rank[4]+' by '+rank[3]
  const limit=rank?+rank[2]:100
  if(limit<1||limit>100)invalid()
  const order:Plan['order']=rank?rank[1]==='top'?'top':'bottom':sort?sort[1].startsWith('asc')?'bottom':'top':'source'
  const by=/ by (.+)$/.exec(q)
  let group=-1
  if(by){
    const keys=s.columns.filter(c=>[fold(c.name),fold(c.name)+'s'].includes(by[1]))
    if(!keys.length)return
    if(keys.length!==1)invalid()
    group=keys[0].i
    q=q.slice(0,-by[0].length)
  }
  if(order!=='source'&&group<0)return
  // An entity count is a row count only at a proven one-row-per-key grain.
  const entities=s.columns.filter(c=>c.identifier&&/id$/i.test(c.name)).map(c=>({
    name:fold(c.name.replace(/[_ -]?id$/i,'')),column:c
  })).filter(e=>e.name)
  function rowsFor(phrase:string){
    for(const {name,column} of entities){
      for(const label of [name,name+'s']){
        if(phrase===label||phrase.endsWith(' '+label)){
          if(column.missing||new Set(s.rows.map(r=>r[column.i])).size!==s.rows.length)invalid()
          return (phrase.slice(0,-label.length)+'rows').trim()
        }
      }
    }
    return phrase
  }
  // Normalize a fronted, single categorical condition only when the
  // dimension and an actual value match. Keep ambiguous counts unbound.
  const prefix=/^for (.+?), (?:calculate |show |compute )?(?:the )?(.+)$/.exec(q)
  if(prefix){
    const candidates=s.columns.flatMap(c=>{
      const name=fold(c.name)
      if(c.numeric||c.identifier||!prefix[1].endsWith(' '+name))return []
      const value=prefix[1].slice(0,-name.length-1)
      return s.rows.some(r=>fold(r[c.i]??'')===value)?[name+' = '+value]:[]
    })
    if(candidates.length===1)q=prefix[2]+' where '+candidates[0]
  }
  const terms=q.replace(/ only$/,'').split(/ (?:where|for|in) /)
  const head=terms.shift()!.replace(/^how many /,'count ')
  const metrics=head.split(/, (?:and )?| and /).map(m=>m.replace(/^number of /,'count '))
  if(metrics.length>8)invalid()
  // A conjunction between operands is not a list of aggregate requests.
  // Recognize the complete metric grammar before binding any predicates.
  if(metrics.some(part=>! /^(?:total|sum|average|mean|avg|min|max|minimum|maximum|count) .+/.test(part)&&!part.endsWith(' count')))return
  const plans:Plan[]=[]
  for(const part of metrics){
    const count=part.endsWith(' count')?/^(?:(.+?) )?(?:rows?|records?)$/.exec(rowsFor(part.slice(0,-6))):null
    const match=/^(total|sum|average|mean|avg|min|max|minimum|maximum|count) (?:of )?(.+)$/.exec(part)
    if(!count&&!match)return
    const op=count?'count':ops[match![1]]
    let metric=-1,scope=count?.[1]??''
    if(op==='count'){
      if(!count){
        const rows=/^(?:(.+?) )?(?:rows?|records?)$/.exec(rowsFor(match![2]))
        if(!rows)return
        scope=rows[1]??''
      }
    }else{
      const body=match![2]
      const fields=s.columns.filter(c=>c.numeric&&(body===fold(c.name)||body.endsWith(' '+fold(c.name))))
      if(!fields.length)return
      if(fields.length!==1)invalid()
      metric=fields[0].i
      scope=body.slice(0,-fold(fields[0].name).length).trim()
    }
    const conditions=terms.flatMap(t=>t.split(' and '))
    if(scope&&scope!=='all')conditions.unshift(scope.replace(/^all /,''))
    if(conditions.length>8||conditions.some(t=>!t||/\b(?:or|except|excluding|not)\b/.test(t)))invalid()
    const predicates=conditions.map(t=>predicate(s,rowsFor(t).replace(/ (?:rows|records)$/,'')))
    plans.push({sheet:0,metric,op,group,month:false,order,limit,predicates})
  }
  // Ranking each measure separately can select different entities.
  if(plans.length>1&&order!=='source')throw new ScopeError('Please clarify which single metric determines the ranking.')
  if(plans.length>1&&plans.some(p=>JSON.stringify(p.predicates)!==JSON.stringify(plans[0].predicates)))invalid()
  return plans
}
export function matches(raw:string|null|undefined,p:Predicate){
  if(raw==null||!raw.trim())return false
  const x=p.kind==='number'?numberOf(raw)===null?null:compareDecimal(raw,String(p.value)):p.kind==='category'?fold(raw):!iso(raw)?null:p.kind==='year'?raw.slice(0,4):raw
  if(x===null)return false
  const v=p.kind==='number'?0:p.value
  switch(p.op){
    case '=':return x===v
    case '>':return x>v
    case '<':return x<v
    case '>=':return x>=v
    case '<=':return x<=v
    default:return false
  }
}

// Re-resolve the request, then use a separate comparison implementation.
// Membership is compared by source offset, even for equal totals.
export function referencePopulation(q:string,sheets:Sheet[],p:Plan,used:number[]){
  const plan=structured(q,sheets)?.find(step=>JSON.stringify(step)===JSON.stringify(p))
  if(!plan?.predicates)invalid()
  const indexes:number[]=[]
  sheets[plan.sheet].rows.forEach((row,i)=>{
    for(const f of plan.predicates!){
      const raw=row[f.column]
      if(!raw?.trim())return
      let x:string|bigint=fold(raw),target:string|bigint=String(f.value)
      if(f.kind==='number'){
        if(numberOf(raw)===null)return
        x=units(raw,120);target=units(String(f.value),120)
      }else if(f.kind!=='category'){
        if(!iso(raw))return
        x=f.kind==='year'?raw.split('-')[0]:raw
      }
      const sign=x===target?0:x<target?-1:1
      if(!({'=':[0],'>':[1],'<':[-1],'>=':[0,1],'<=':[-1,0]} as Record<string,number[]>)[f.op]?.includes(sign))return
    }
    indexes.push(i)
  })
  if(indexes.length!==used.length||indexes.some((id,i)=>id!==used[i]))invalid()
  return indexes
}

export function contract(engine:Engine,sheets:Sheet[],steps:Plan[]){
  if(!['SQL','Python'].includes(engine)||!steps.length||steps.length>8)invalid()
  return steps.map(plan=>{
    const {sheet,metric,group,op,limit,order,predicates}=plan
    const source=sheets[sheet]
    if(!source||!Number.isInteger(sheet)||!Number.isInteger(metric)||!Number.isInteger(group)||
      !(Object.values(ops).includes(op))||(op==='count'?metric!==-1:!source.columns[metric]?.numeric)||
      (group!==-1&&!source.columns[group])||!Number.isInteger(limit)||limit<1||limit>100||
      !['source','top','bottom'].includes(order))invalid()
    if(predicates?.some(f=>!source.columns[f.column]||source.columns[f.column].identifier||
      !['=','<','>','<=','>='].includes(f.op)||!['number','year','category','date'].includes(f.kind)||
      (f.kind==='number'?!source.columns[f.column].numeric||numberOf(String(f.value))===null:typeof f.value!=='string')))invalid()
    return {engine,source:source.name,plan,output:op==='sum'||op==='count'?['Group','Value','Share']:['Group','Value']}
  })
}

// Bind only a single arithmetic instruction. Extra sentences may constrain
// source and shape, never add an unparsed filter or another operation.
export function scalarRequest(q:string){
  const text=q.toLowerCase().trim().replace(/\s+/g,' ')
  return /^(?:please |now )?(?:double|triple|multiply|halve|divide|square|increase|decrease) (?:that|this|it|(?:the )?(?:previous|last|prior))\b/.test(text)
}
export function multiplier(q:string){
  if(!scalarRequest(q))return
  const [main,...rest]=q.toLowerCase().trim().replace(/\s+/g,' ').replace(/^(?:please |now )/,'').split(/[.!?]+(?: |$)/)
  if(rest.some(s=>s&&!/^(?:use (?:the )?(?:previous|last|prior) (?:analysis )?(?:result|answer)(?:,? not (?:the )?(?:original )?(?:dataset|data|rows))?|return (?:a |one )?(?:single )?(?:numeric(?:al)? )?(?:value|number|result))$/.test(s)))return
  const m=/^(double|triple|multiply) (?:that|it|this|(?:the )?(?:previous|last|prior))(?: (?:verified|analysis|total|number|amount|difference|answer|result|value))*(?: (?:by|times) ([1-9]\d{0,3}))?$/.exec(main)
  if(!m||!!m[2] !== (m[1]==='multiply'))return
  return m[2]?Number(m[2]):m[1]==='double'?2:3
}
