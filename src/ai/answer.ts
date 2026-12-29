import { clean, type Options } from '../cleaning/clean'
import { describeColumns, numberOf, profile, summaryValues } from '../cleaning/profile'
import type { Row, Table } from '../imports/data'
import { classify, type Operation } from './intent'

export type Source = { file:string, table:Table, options:Options, sheet?:string }
export type Request = { question:string, sources:Source[], prediction?:Operation }
export type Finding = {
  source:string, rows:number, headline:string, detail?:string, filter?:string,
  headers?:string[], values?:string[][], truncated?:boolean
}
export type Answer = { findings:Finding[], message?:string }
const format = new Intl.NumberFormat('en-US',{maximumFractionDigits:4})
const fmt = (n:number) => Number.isFinite(n) ? format.format(n) : '—'
const normalize = (s:string)=>s.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\b(\w{3,}[^s])s\b/g,'$1')
const contains = (s:string, phrase:string)=>!!phrase && (' '+s+' ').includes(' '+phrase+' ')
const names = {sum:'Total',average:'Average',min:'Minimum',max:'Maximum',count:'Row count'}
const pageSize = 50

const months = 'january february march april may june july august september october november december'.split(' ')
function filterRows(query:string,table:Table,header:boolean,rows:Row[],labels:string[],identifiers:boolean[]) {
  // Bind one exact value to a single column. Never silently drop an unmatched
  // filter or count an ambiguous value in several unrelated columns.
  const part = /\b(?:for|in|from|during|where) (.+?)(?= by | per |$)/.exec(query)
  let target=part?.[1]
  if (target && /^(?:(?:my|this|the|our|your) )?(?:data|file|dataset|table|sheet|spreadsheet|csv|total|all)$|^(each|every)\b/.test(target)) target=undefined
  const dateWords=months.filter(m=>contains(query,m))
  if(!target && dateWords.length) target=dateWords.join(' ')
  if(!target) return {rows}
  const column=labels.findIndex(label=>label && target!.startsWith(label+' '))
  const text=column>=0?target.slice(labels[column].length+1).replace(/^(is|equal) /,''):target
  const month=months.indexOf(text)+1
  const matches=new Map<number,Row[]>()
  for (const row of rows) {
    for(let i=0;i<labels.length;i++) {
      if(column>=0 && i!==column) continue
      const value=row[i]?.trim()
      if (!value) continue
      const iso=/^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(value)
      if (normalize(value)!==text && !(iso && (month===+iso[2] || text===iso[1]))) continue
      if(identifiers[i])return
      if (!matches.has(i)) matches.set(i,[])
      matches.get(i)!.push(row)
    }
  }
  if (matches.size!==1) return
  const [i,filtered]=matches.entries().next().value!
  const name=table.keys?.[i]??(header?table.rows[0][i]:null)??'Column '+(i+1)
  const label=month?months[month-1][0].toUpperCase()+text.slice(1):text.length===4 && /^\d{4}$/.test(text)?text:filtered[0][i]
  return {rows:filtered,filter:name+' · '+label}
}

function tableAnswer({file,sheet,table,options}:Source,query:string,op:Operation):Finding|undefined {
  const source = sheet ? file+' · '+sheet : file
  const all = profile(table,options.header,clean(table,options))
  const labels = all.columns.map(c=>normalize(c.name))
  const filtered = filterRows(query,table,options.header,all.rows,labels,all.columns.map(c=>c.identifier))
  if (!filtered) return
  const {rows,filter} = filtered
  const columns = filter ? describeColumns(table,options.header,rows) : all.columns
  const mentioned = columns.filter(c=>contains(query,labels[c.i]))
  const measures = columns.filter(c=>c.numeric)
  const fields = mentioned.filter(c=>c.numeric)
  const title = normalize(file.replace(/\.[^.]+$/,'')+' '+(sheet??''))
  const byFile = title.split(' ').some(w=>w.length>=3 && contains(query,w))
  const base = {source,rows:rows.length,filter}
  if (!rows.length) return {...base,headline:'No rows remain with the current cleaning settings.'}
  if (op==='summary') {
    return {...base,headline:fmt(rows.length)+' rows · '+columns.length+' columns',
      detail:fmt(columns.reduce((s,c)=>s+c.missing,0))+' missing values',
      headers:['Column','Missing','Total','Average','Min','Max'],
      values:columns.slice(0,pageSize).map(c=>[c.name,fmt(c.missing),...summaryValues(c,fmt)]),
      truncated:columns.length>pageSize}
  }
  if (op==='duplicates') {
    const seen = new Set<string>()
    let repeats=0
    for (const row of rows) {
      if(!row.some(cell=>cell?.trim())) continue
      const key=JSON.stringify(row)
      if(seen.has(key)) repeats++
      else seen.add(key)
    }
    return {...base,headline:fmt(repeats)+' duplicate '+(repeats===1?'row':'rows'),detail:'Counts extra copies of identical nonblank rows.'}
  }
  if (op==='missing' || op==='unique') {
    const cols = mentioned.length?mentioned:columns
    if(op==='unique' && !mentioned.length && columns.length>1) return
    const missing = cols.reduce((s,c)=>s+c.missing,0)
    const values = cols.slice(0,pageSize).map(c=>[c.name,fmt(op==='missing'?c.missing:
      new Set(rows.map(r=>r[c.i]).filter(v=>v?.trim())).size)])
    const missingRows = op==='missing' && /\brow\b/.test(query)
    const count = missingRows?rows.filter(r=>cols.some(c=>!r[c.i]?.trim())).length:missing
    return {...base,headline:op==='unique' ? (cols.length===1?values[0][1]+(values[0][1]==='1'?' distinct value in ':' distinct values in ')+cols[0].name:'Distinct values'):
      fmt(count)+(missingRows?' rows with missing values':count===1?' missing value':' missing values'),
      headers:['Column',op==='missing'?'Empty cells':'Distinct nonblank values'],values,truncated:cols.length>pageSize}
  }

  const extreme = op==='max'||op==='min'
  const by = /\b(?:by|per|each|every) (.+)/.exec(query)?.[1]
  const month = /\b(?:monthly|(?:by|per|each|every|which|what) month)\b/.test(query)
  const year = /\b(?:yearly|(?:by|per|each|every|which|what) year)\b/.test(query)
  let group = by ? columns.find(c=>contains(by,labels[c.i])) : undefined
  if (!group && (month||year)) group=columns.find(c=>labels[c.i]===(month?'month':'year')) ??
    columns.find(c=>!c.identifier&&/\bdate\b/.test(labels[c.i]))
  if ((by||month||year) && !group) return
  const rank = extreme && !by && !/\b(?:monthly|yearly)\b/.test(query)
  if (rank && !group) group=mentioned.find(c=>!c.numeric)
  const metrics = fields.filter(c=>c!==group)
  const generic = /^(?:what|is|the|my|our|please|show|me|find|calculate|a|give|total|sum|average|mean|minimum|maximum|highest|lowest|amount|value|max|min|avg|how|much|in|of|overall|it|up|add|all|did|we|earn|spend|spent|make)$/
  if (!metrics.length && op!=='count' && measures.length===1 && (byFile||query.split(' ').every(w=>generic.test(w)))) metrics.push(measures[0])
  if (op!=='count' && !metrics.length) return
  if (op==='count' && metrics.length===1 && /\bhow many\b/.test(query) && !/\b(row|record|entrie)\b/.test(query)) op='sum'
  const selected = op==='count'?[]:metrics
  const dimension = group
  const groupName = month?'Month':year?'Year':dimension?.name
  const grouped = new Map<string|null,Row[]>()
  for(const row of rows) {
    let key = dimension ? row[dimension.i]??null : 'All'
    if (key && !dimension?.identifier && (month||year) && /^\d{4}-\d\d(-\d\d)?$/.test(key)) key=key.slice(0,month?7:4)
    if (!grouped.has(key)) grouped.set(key,[])
    grouped.get(key)!.push(row)
  }
  const calc = rank && dimension ? (/\b(average|mean|avg)\b/.test(query)?'average':'sum') : op
  if(selected.some(c=>c.precisionRisk)){
    if(!dimension&&selected.every(c=>!c.precisionRisk||c.exact)){
      const offset={sum:0,average:1,min:2,max:3}[calc as 'sum'|'average'|'min'|'max']
      if(offset!==undefined)return {...base,headline:selected.map(c=>names[calc]+' '+c.name+' · '+summaryValues(c,fmt)[offset]).join('   /   ')}
    }
    return {...base,headline:'Precision unavailable here. Use Analyze for exact grouped sums.'}
  }
  const results = Array.from(grouped,([key,members])=>{
    const numbers = selected.map(c=>{
      let sum=0,n=0,low=Infinity,high=-Infinity
      for(const row of members){
        const v = numberOf(row[c.i])
        if(v===null) continue
        n++;sum+=v;low=Math.min(low,v);high=Math.max(high,v)
      }
      if (!n) return NaN
      return calc==='min'?low:calc==='max'?high:calc==='average'?sum/n:sum
    })
    if (!numbers.length) numbers.push(members.length)
    return {key:key===null?'(Null)':key||'(Blank)',numbers}
  })
  const headers = selected.length ? selected.map(c=>names[calc]+' '+c.name) : [names.count]
  if (!dimension) {
    const headline = headers.map((label,i)=>label+' · '+fmt(results[0].numbers[i])).join('   /   ')
    const missing = selected.reduce((n,c)=>n+c.missing,0)
    return {...base,headline,detail:missing?fmt(missing)+' empty numeric cells skipped':undefined}
  }
  const ranked = rank && selected.length===1
  if (ranked) {
    results.sort((a,b)=>{
      const x=a.numbers[0], y=b.numbers[0]
      if (!Number.isFinite(x)) return 1
      if (!Number.isFinite(y)) return -1
      return op==='max'?y-x:x-y
    })
  } else if(results.every(r=>/^\d{4}(-\d\d(-\d\d)?)?$/.test(r.key))) results.sort((a,b)=>a.key.localeCompare(b.key))
  const first = results[0]
  if (results.length===1 && selected.length<=1) {
    return {...base,headline:headers[0]+' · '+fmt(first.numbers[0]),detail:groupName+' · '+first.key}
  }
  const ties = ranked ? results.filter(r=>r.numbers[0]===first.numbers[0]).length : 0
  const headline = ranked ? first.key+' · '+fmt(first.numbers[0])+' '+selected[0].name.toLowerCase() :
    (op==='count'?'Rows':names[calc]+(selected.length===1?' '+selected[0].name:'s'))+' by '+groupName
  return {...base,headline,detail:ranked?(op==='max'?'Highest':'Lowest')+' '+headers[0].toLowerCase()+' by '+groupName+(ties>1?' · '+ties+' tied':''):undefined,
    headers:[groupName!,...headers],values:results.slice(0,pageSize).map(r=>[r.key,...r.numbers.map(fmt)]),
    truncated:results.length>pageSize}
}

export function answer({question,sources,prediction}:Request):Answer {
  const query = normalize(question)
  const op = prediction ?? classify(question) ?? (/(?:for|in|during)/.test(query) && /(?:sale|expense|amount|revenue|cost|order|income)/.test(query)?'sum':undefined)
  const unsupported = /\b(predict|forecast|why|median|correlation|ratio|percentage|growth|difference|percent|change|increase|decrease|except|above|below|between|greater|less|over|under|before|after|excluding|top \d+|bottom \d+)\b/.test(query) || /[><=]/.test(question)
  if (!op || unsupported) return {findings:[],message:'Try a total, average, highest or lowest value, row count, summary, missing values or duplicates. You can group totals by a column.'}
  const findings = sources.map(s=>tableAnswer(s,query,op)).filter((r):r is Finding=>!!r)
  if (!findings.length) {
    const {table,options} = sources[0]
    const columns=(table.keys??(options.header?table.rows[0]:[])).filter(Boolean).slice(0,8)
    return {findings:[],message:'I couldn’t match the column or filter to the data. '+(columns.length?'Try naming a column such as '+columns.join(', ')+'.':'Try “Summarize data” to see the column names.')}
  }
  return {findings}
}
