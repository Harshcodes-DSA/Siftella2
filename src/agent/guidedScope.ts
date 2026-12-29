import {matches,referencePopulation} from './intent'
import type {Plan,Sheet,Op} from './plan'

export type Filter={column:number,value:string}
const fold=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,' ')
const operations:Record<string,Op>={total:'sum',sum:'sum',average:'avg',mean:'avg',avg:'avg',minimum:'min',min:'min',maximum:'max',max:'max'}
const clarify='This calculation needs a different plan. Please clarify the scope. Use one exact category value and one measure, or use custom analysis for more complex conditions.'
export class ScopeError extends Error{
  constructor(message=clarify){super(message)}
}

// Bind only whole, exact categorical values. Never infer conditions from
// fragments, data samples, a partial column name or the order of columns.
function category(sheet:Sheet,metric:number,phrase:string):Filter{
  const matches:Filter[]=[]
  for(const c of sheet.columns){
    if(c.numeric||c.i===metric)continue
    const value=sheet.rows.find(r=>fold(r[c.i]??'')===phrase)?.[c.i]
    // The guided grammar folds case and whitespace. Never apply it to opaque keys.
    if(value&&c.identifier)throw new ScopeError('Use custom analysis for an exact identifier filter.')
    if(value)matches.push({column:c.i,value})
  }
  if(matches.length!==1)throw new ScopeError()
  const name=fold(sheet.columns[matches[0].column].name)
  if(sheet.columns.filter(c=>fold(c.name)===name).length!==1)throw new ScopeError()
  return matches[0]
}

// For unfiltered plans require the entire request to consist of recognized
// measure/group names and supported grammar. Unknown words are never optional.
function checkUnfiltered(q:string,sheets:Sheet[],model:boolean){
  const fields=new Set(['month','months','rows','records'])
  for(const sheet of sheets){
    const seen=new Set<string>()
    for(const c of sheet.columns){
      const name=fold(c.name)
      if(!name)continue
      if(seen.has(name)&&
        (' '+q+' ').includes(' '+name+' '))throw new ScopeError()
      seen.add(name)
      fields.add(name)
      fields.add(name+'s')
    }
    const file=fold(sheet.name.split(/[._]/)[0])
    if(file&&sheet.columns.filter(c=>c.numeric).length===1)fields.add(file)
  }
  const names=[...fields].sort((a,b)=>b.length-a.length)
  const grammar=/^(?:total|totals|sum|combined|average|mean|avg|minimum|min|maximum|max|count|how many|number of|compare|breakdown|by|per|each|share|summarize|monthly|rank|of|and|the|show me|show|what is|calculate|please|top|bottom|highest|lowest|largest|best|most|least|worst|smallest)$/
  // A guided model can resolve alternative ranking vocabulary. Restrict it
  // to rank + dimension + operation + one metric, never trailing conditions.
  if(model&&/^(?:which|what|show) (?:one|two|three|four|five|\d+) (?:calendar )?[\p{L}]+ (?:led|ranked highest|ranked lowest) (?:on|by) (?:mean|average|total|sum|count|maximum|minimum) [\p{L}]+$/u.test(q))return
  let rest=q.replace(/^(?:top|bottom|highest|lowest) \d+ /,'')
  let previousField=false
  while(rest){
    const term=names.find(n=>rest===n||rest.startsWith(n+' '))
      ??['how many','number of','show me','what is'].find(n=>rest.startsWith(n+' '))
      ??rest.split(' ')[0]
    const field=fields.has(term)
    if((field&&previousField)||(!field&&!grammar.test(term)))throw new ScopeError()
    previousField=field
    rest=rest.slice(term.length).trimStart()
  }
}

export function requestedScope(question:string,sheets:Sheet[],model=false):Plan|undefined{
  const q=fold(question).replace(/[?.!]$/,'').trim()
  if(!q||/[<>=!%]|\b(?:after|before|between|since|until|excluding|except|without|above|below|under|over|greater|less|only|where|not|or|last|this|previous|next)\b/.test(q))
    throw new ScopeError('Unsupported guided condition. Please clarify or use custom analysis.')
  const simple=/^(?:what is (?:the )?|show (?:me )?|calculate )?(total|sum|average|mean|avg|minimum|min|maximum|max) (?:of )?(.+)$/.exec(q)
  if(simple&&!/\b(?:by|each|per|and|monthly)\b/.test(simple[2])){
    const body=simple[2]
    const matches:Plan[]=[]
    let exact=false
    for(const [i,sheet] of sheets.entries()){
      for(const metric of sheet.columns.filter(c=>c.numeric)){
        const name=fold(metric.name)
        if(body===name){exact=true;continue}
        const phrase=body.endsWith(' '+name)?body.slice(0,-name.length-1):
          body.startsWith(name+' for ')?body.slice(name.length+5):''
        if(!phrase)continue
        if(!/^[\p{L}][\p{L}\p{M} '-]*$/u.test(phrase)||/\b(?:for|in|from|with|to)\b/.test(phrase))throw new ScopeError()
        if(sheet.columns.filter(c=>fold(c.name)===name).length!==1)throw new ScopeError()
        const filter=category(sheet,metric.i,phrase)
        matches.push({sheet:i,metric:metric.i,op:operations[simple[1]],filter,group:-1,month:false,order:'source',limit:100})
      }
    }
    if(matches.length>1||matches.length&&exact)throw new ScopeError()
    if(matches.length)return matches[0]
  }
  checkUnfiltered(q,sheets,model)
}

export function population(sheet:Sheet,p:Plan){
  const filter=p.filter
  const indexes:number[]=[]
  for(const [i,row] of sheet.rows.entries()){
    if(p.predicates&&!p.predicates.every(f=>matches(row[f.column],f)))continue
    if(!filter||fold(row[filter.column]??'')===fold(filter.value))indexes.push(i)
  }
  return indexes
}

// Derive the expected membership from the original question again, independent
// of the execution plan. Compare row identities even when sums happen to match.
export function verifyPopulation(question:string,sheets:Sheet[],p:Plan,used:number[],model=false){
  if(p.predicates)return referencePopulation(question,sheets,p,used)
  const requested=requestedScope(question,sheets,model)
  const f=requested?.filter
  if(f?.column!==p.filter?.column||f?.value!==p.filter?.value||
    requested&&(requested.sheet!==p.sheet||requested.metric!==p.metric||requested.op!==p.op))
    throw new ScopeError()
  const expected:number[]=[]
  sheets[p.sheet].rows.forEach((row,i)=>{
    if(!f||fold(row[f.column]??'')===fold(f.value))expected.push(i)
  })
  if(!expected.length||expected.length!==used.length||expected.some((id,i)=>used[i]!==id))throw new ScopeError()
  return expected
}
