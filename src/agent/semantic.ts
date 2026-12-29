import {multiplier} from './intent'
import {checkAdvanced} from './advanced'
import type {Sheet} from './plan'
import {numberOf} from '../cleaning/profile'
import {verifyRows,type Cell} from './custom'
import {checkFollowup,groupedReference,sourceCheck,verifyGroups} from './verification'
import type {Link} from './relationships'

type Program={sql:string,python:string,check:string,final:boolean,single:boolean}
type Condition={column:number,operator:string,value:string|number}
type Scope={table:number,metric:number,op:string,conditions:Condition[]}
export type Evidence='source'|'prior'|'incomplete'

const fold=(s:string)=>s.trim().toLowerCase()
const operation=(s:string)=>/^(sum|total)$/i.test(s)?'sum':/^(mean|average|avg)$/i.test(s)?'avg':s.toLowerCase().slice(0,3)
function mismatch():never{
  throw Error('Verification failed against cleaned data. Check the input table, operation, measure and exact row conditions.')
}

// Resolve a complete request against the original cleaned columns. Never use
// generated plan text, aliases or a sample to choose a population.
function scalar(question:string,sheets:Sheet[]):Scope|undefined{
  const parts=/^(?:what is (?:the )?)?(sum|total|average|mean|minimum|maximum|min|max) (?:of )?(.+?)(?: (?:for|where) (.+?))?[?.]?$/i.exec(question.trim())
  if(!parts)return
  const matches=sheets.flatMap((s,table)=>s.columns.filter(c=>fold(c.name)===fold(parts[2])).map(c=>({table,c})))
  if(matches.length!==1)return
  const [{table,c}]=matches,sheet=sheets[table]
  if(!c.numeric||c.missing)return
  const conditions:Condition[]=[]
  if(parts[3])for(const term of parts[3].replace(/ only$/i,'').split(/ and /i)){
    const explicit=/^(.+?)\s*(>=|<=|=|>|<)\s*(.+)$/.exec(term)
    const candidates:Condition[]=[]
    for(const col of sheet.columns){
      if(explicit&&fold(col.name)!==fold(explicit[1])||col.identifier)continue
      const value=explicit?explicit[3]:term
      const operator=explicit?explicit[2]:'='
      if(col.numeric){
        const n=numberOf(value)
        if(explicit&&n!==null&&Math.abs(n)<=Number.MAX_SAFE_INTEGER)candidates.push({column:col.i,operator,value:n})
      }else if(operator==='='){
        if(!/^[\p{L}\d][\p{L}\d _-]*$/u.test(value))return
        const values=new Set(sheet.rows.map(r=>r[col.i]).filter(v=>v&&fold(v)===fold(value)))
        if(values.size>1)return
        if(values.size===1)candidates.push({column:col.i,operator,value:[...values][0]!})
      }else if(/^\d{4}-\d\d-\d\d$/.test(value)&&sheet.rows.every(r=>/^\d{4}-\d\d-\d\d$/.test(r[col.i]??''))){
        candidates.push({column:col.i,operator,value})
      }
    }
    if(candidates.length!==1)return
    conditions.push(candidates[0])
  }
  return {table,metric:c.i,op:operation(parts[1]),conditions}
}

// Accept only whole expressions whose table, column and predicate semantics
// can be read without executing any model text in the verifier.
function readScope(code:string,sql:boolean):Scope|undefined{
  let s=code.trim()
  if(sql){
    // Remove only the matching table qualifier, never text inside a literal.
    const table=/\bfrom\s+(t\d+)\b/i.exec(s)?.[1]
    if(table)s=s.replace(/'(?:''|[^'])*'|\bt\d+\.(?=c\d+\b)/gi,
      token=>token.toLowerCase()===table.toLowerCase()+'.'?'':token)
  }else{
    // Whole-program match: one zero-initialized accumulator, no hidden steps.
    const generated=/^subtotal = 0\nfor (\w+) in (rows|tables\[\d+\]):\n    (?:if (.+):\n        )?subtotal \+= \1\[(\d+)\]\nresult = \[\[subtotal\]\]$/.exec(s)
    if(generated&&!['subtotal','rows','tables','steps','prev','result'].includes(generated[1])){
      const [,v,table,condition,i]=generated
      s='result = [[sum('+v+'['+i+'] for '+v+' in '+table+(condition?' if '+condition:'')+')]]'
    }
    const loop=/^([a-zA-Z]\w*) *= *0(?:\.0)?\r?\nfor (\w+) in rows:\r?\n[ \t]+\1 *\+= *\2\[(\d+)\]\r?\nresult *= *\[\[\1\]\]$/.exec(s)
    if(loop&&loop[1]!==loop[2]&&!loop.slice(1,3).some(name=>['rows','result','tables','steps','prev'].includes(name)))
      return {table:0,metric:+loop[3],op:'sum',conditions:[]}
  }
  const m=sql
    ? /^select\s+(sum|total|min|max|avg)\s*\(\s*c(\d+)\s*\)(?:\s+(?:as\s+)?\w+)?\s+from\s+t(\d+)(?:\s+where\s+(.+?))?;?$/i.exec(s)
    : /^result\s*=\s*\[\[\s*(sum|min|max)\(\[?(\w+)\[(\d+)\] for \2 in (rows|tables\[(\d+)\])(?: if (.+?))?\]?\)\s*\]\]$/.exec(s)
  if(!m)return
  const conditions:Condition[]=[]
  const predicate=sql?m[4]:m[6]
  if(predicate)for(const term of predicate.split(sql?/\s+and\s+/i:/\s+and\s+/)){
    const match=sql?/^c(\d+)\s*(>=|<=|==?|>|<)\s*('[^']*'|-?\d+(?:\.\d+)?)$/i.exec(term):
      new RegExp('^'+m[2]+'\\[(\\d+)\\]\\s*(>=|<=|==|>|<)\\s*(\'[^\']*\'|"[^"]*"|-?\\d+(?:\\.\\d+)?)$').exec(term)
    if(!match||(!sql&&match[3].includes('\\')))return
    const [,index,operator,literal]=match
    conditions.push({column:+index,operator:operator==='=='?'=':operator,value:/^['"]/.test(literal)?literal.slice(1,-1):Number(literal)})
  }
  return {table:sql?+m[3]:Number(m[5]??0),metric:+m[sql?2:3],op:operation(m[1]),conditions}
}

export function metricLabel(op:string,name:string){
  if(op==='count')return 'Row count'
  const prefix=({sum:'Total',avg:'Average',min:'Minimum',max:'Maximum'} as Record<string,string>)[op]
  return prefix+' '+name
}

// Display metadata only. Do not change the worker output or follow-up schema.
export function boundLabels(question:string,sheets:Sheet[],width:number){
  const scope=width===1?scalar(question,sheets):undefined
  if(scope)return [metricLabel(scope.op,sheets[scope.table].columns[scope.metric].name)]
  const parts=/^(?:what is (?:the )?)?(total|sum|average|mean|min|minimum|max|maximum) (?:of )?(.+?) (?:by|per) (.+?)[?.]?$/i.exec(question.trim())
  if(width===2&&parts)return [parts[3],metricLabel(operation(parts[1]),parts[2])]
}

function population(sheet:Sheet,conditions:Condition[]){
  return sheet.rows.flatMap((row,i)=>conditions.every(({column,operator,value})=>{
    const x=sheet.columns[column]?.numeric?numberOf(row[column]):row[column]
    if(x==null||typeof x!==typeof value)return false
    return operator==='='?x===value:operator==='>'?x>value:operator==='<'?x<value:operator==='>='?x>=value:x<=value
  })?[i]:[])
}

function verifyScalar(scope:Scope,sheets:Sheet[],program:Program,output:Cell[][]):Evidence{
  const sheet=sheets[scope.table]
  const indexes=population(sheet,scope.conditions)
  if(!indexes.length)return 'incomplete'
  const values=indexes.map(i=>numberOf(sheet.rows[i][scope.metric])!)
  const sum=values.reduce((a,b)=>a+b,0)
  const expected=scope.op==='sum'?sum:scope.op==='avg'?sum/values.length:values.reduce(scope.op==='min'?(a,b)=>Math.min(a,b):(a,b)=>Math.max(a,b))
  try{verifyRows(output,[[expected]])}catch{mismatch()}
  let complete=true
  for(const code of [program.sql||program.python,program.check]){
    const actual=readScope(code,!!program.sql)
    if(!actual){complete=false;continue}
    if(actual.op!==scope.op||actual.metric!==scope.metric||actual.table!==scope.table)mismatch()
    const rows=population(sheet,actual.conditions)
    if(rows.length!==indexes.length||rows.some((v,i)=>v!==indexes[i]))mismatch()
    const keys=(conditions:Condition[])=>conditions.map(c=>JSON.stringify(c)).sort()
    if(JSON.stringify(keys(scope.conditions))!==JSON.stringify(keys(actual.conditions)))complete=false
  }
  return complete?'source':'incomplete'
}

// A matching table alone cannot establish grouping provenance. Require the
// primary expression to bind the independently resolved fields and join.
function groupBound(request:string,sheets:Sheet[],links:Link[],program:Program){
  const parts=/^(?:what is (?:the )?)?(total|sum|average|mean|min|minimum|max|maximum) (?:of )?(.+?) (?:by|per) (.+?)[?.]?$/i.exec(request.trim())
  if(!parts)return false
  const field=(label:string)=>sheets.flatMap((s,i)=>s.columns.filter(c=>fold(c.name)===fold(label)).map(c=>({i,col:c.i})))
  const [a]=field(parts[2]),[b]=field(parts[3])
  const op=operation(parts[1])
  if(!a||!b)return false
  let sql=program.sql.trim().toLowerCase().replace(/;$/,'').replace(/\s+/g,' ')
  if(a.i===b.i){
    const m=/^select c(\d+),\s*(sum|total|min|max|avg)\(c(\d+)\) from t(\d+) group by c\1(?: order by c\1)?$/.exec(sql)
    return !!m&&+m[1]===b.col&&operation(m[2])===op&&+m[3]===a.col&&+m[4]===a.i
  }
  const link=links.find(l=>l.a===a.i&&l.b===b.i||l.b===a.i&&l.a===b.i)
  if(!link)return false
  const [x,y]=link.a===a.i?[link.x,link.y]:[link.y,link.x]
  if(sql){
    // Normalize the reversed order of a two-table inner join only when its
    // two aliases bind to the expected dimension and fact respectively.
    const reverse=/^select (\w+)\.c\d+,\s*\w+\((\w+)\.c\d+\) from (t\d+ \1) (?:inner )?join (t\d+ \2) on /.exec(sql)
    if(reverse)sql=sql.replace(/ from t\d+ \w+ (?:inner )?join t\d+ \w+ on /,' from '+reverse[4]+' join '+reverse[3]+' on ')
    const m=/^select (\w+)\.c(\d+),\s*(sum|total|min|max|avg)\((\w+)\.c(\d+)\) from t(\d+) \4 (?:inner )?join t(\d+) \1 on \4\.c(\d+)\s*=\s*\1\.c(\d+) group by \1\.c\2(?: order by \1\.c\2)?$/.exec(sql)
    return !!m&&m[1]!==m[4]&&+m[2]===b.col&&operation(m[3])===op&&+m[5]===a.col&&+m[6]===a.i&&+m[7]===b.i&&+m[8]===x&&+m[9]===y
  }
  const m=/^result = \[\[(\w+),\s*sum\((\w+)\[(\d+)\] for \2 in rows for (\w+) in tables\[(\d+)\] if \2\[(\d+)\]==\4\[(\d+)\] and \4\[(\d+)\]==\1\)\] for \1 in \[(?:"[\w -]+"(?:,\s*)?)+\]\]$/.exec(program.python.trim())
  return !!m&&new Set([m[1],m[2],m[4]]).size===3&&![m[1],m[2],m[4]].includes('tables')&&
    op==='sum'&&a.i===0&&+m[3]===a.col&&+m[5]===b.i&&+m[6]===x&&+m[7]===y&&+m[8]===b.col
}

export function assess(question:string,sheets:Sheet[],links:Link[],program:Program,output:Cell[][],
  previous:Cell[][]|undefined,steps:Cell[][][],trusted:boolean):Evidence{
  const parts=question.trim().split(/,?\s+then\s+/i)
  const pair=parts.length===2&&/^(?:calculate (?:the )?)?(range|total)[?.]?$/i.test(parts[1])
  const first=pair&&!program.single&&steps.length===0&&!program.final
  const request=first?parts[0]:question
  if(program.single&&checkFollowup(question,previous,output)){
    const code=program.sql||program.python
    const expectedFactor=/^double/i.test(question.trim())?2:/^triple/i.test(question.trim())?3:0.5
    const factor=code.includes('/')?0.5:Number(code.match(/([23])\s*\*/)?.[1])
    return factor===expectedFactor&&(program.sql?/^select\s+(?:[23]\s*\*\s*c0|c0\s*[/]\s*2)\s+from\s+prev;?$/i:/^result\s*=\s*\[\[[23]\*prev\[0\]\[0\]\]\]$/).test(code.trim())?'prior':'incomplete'
  }
  if(pair&&program.final&&steps.length===1&&trusted){
    const values=steps[0].map(r=>r[1])
    if(!values.every((v):v is number=>typeof v==='number'))return 'incomplete'
    const range=/range/i.test(parts[1])
    const expected=range?Math.max(...values)-Math.min(...values):values.reduce((x,y)=>x+y,0)
    try{verifyRows(output,[[expected]])}catch{mismatch()}
    const code=(program.sql||program.python).trim()
    const bound=range?/^select max\(c1\)-min\(c1\) from s0$/i.test(code):
      /^result = \[\[sum\((\w+)\[1\] for \1 in steps\[0\]\)\]\]$/.test(code)
    return bound?'source':'incomplete'
  }
  if(!first&&!program.final)return 'incomplete'
  const rank=/^(top|bottom) (\d+) (.+?) values[?.]?$/i.exec(request.trim())
  if(rank){
    const fields=sheets.flatMap(s=>s.columns.filter(c=>fold(c.name)===fold(rank[3])).map(c=>({s,c})))
    if(fields.length===1&&fields[0].c.numeric&&!fields[0].c.missing&&+rank[2]>0&&+rank[2]<=100){
      const {s,c}=fields[0]
      const ranked=s.rows.map(r=>numberOf(r[c.i])!).sort((x,y)=>fold(rank[1])==='top'?y-x:x-y)
      try{verifyRows(output,ranked.slice(0,+rank[2]).map(v=>[v]))}catch{mismatch()}
      const direction=fold(rank[1])==='top'?'desc':'asc'
      const expectedTable=sheets.indexOf(s)
      const programs=[program.sql||program.python,program.check]
      const strategies=new Set<string>()
      for(const text of programs){
        const sql=program.sql&&/^select\s+c(\d+)\s+from\s+t(\d+)\s+order\s+by\s+c(\d+)\s+(asc|desc)\s+limit\s+(\d+);?$/i.exec(text.trim())
        const py=!program.sql&&/^result\s*=\s*\[\[([a-zA-Z]\w*)\] for \1 in sorted\(\[(\w+)\[(\d+)\] for \2 in rows\](?:, *reverse=(True|False))?\)\[:(\d+)\]\]$/.exec(text.trim())
        const window=program.sql&&/^select c(\d+) from \(select c\1,\s*row_number\(\) over \(order by c\1 (asc|desc)\) as rn from t(\d+)\) where rn\s*<=\s*(\d+) order by rn;?$/i.exec(text.trim().replace(/\s+/g,' '))
        const reversed=!program.sql&&/^result\s*=\s*\[\[(\w+)\] for \1 in sorted\(\[(\w+)\[(\d+)\] for \2 in rows\]\)\[-(\d+):\]\[::\-1\]\]$/.exec(text.trim())
        if(sql){
          strategies.add('limit')
          if(+sql[1]!==c.i||+sql[2]!==expectedTable||+sql[3]!==c.i||fold(sql[4])!==direction||+sql[5]!==+rank[2])mismatch()
        }else if(window){
          strategies.add('window')
          if(+window[1]!==c.i||fold(window[2])!==direction||+window[3]!==expectedTable||+window[4]!==+rank[2])mismatch()
        }else if(reversed){
          strategies.add('tail')
          if(expectedTable!==0||+reversed[3]!==c.i||direction!=='desc'||+reversed[4]!==+rank[2])mismatch()
        }else if(py){
          strategies.add('head')
          if(expectedTable!==0||+py[3]!==c.i||(py[4]==='True')!==(direction==='desc')||+py[5]!==+rank[2])mismatch()
        }
      }
      if(program.single&&strategies.size===2)return 'source'
    }
    return 'incomplete'
  }
  if(checkAdvanced(request,sheets,links,output))return 'incomplete'
  const grouped=groupedReference(request,sheets,links)
  if(grouped){
    verifyGroups(output,grouped)
    const bound=groupBound(request,sheets,links,program)
    const secondary=!program.sql||groupBound(request,sheets,links,{...program,sql:program.check})
    return (program.single||first)&&bound&&secondary?'source':'incomplete'
  }
  const scope=scalar(request,sheets)
  if(scope){
    const evidence=verifyScalar(scope,sheets,program,output)
    return program.single?evidence:'incomplete'
  }
  // Existing reference checks can disprove a claim even when provenance
  // cannot be certified (e.g. arbitrary ranking implementations).
  sourceCheck(request,sheets,output)
  return 'incomplete'
}

// Only additive, whole-program bindings commute with signed digit projection.
// In particular never split a predicate, product, division or arbitrary script.
export function additiveBinding(question:string,sheets:Sheet[],program:Program){
  if(!program.single)return
  const scope=scalar(question,sheets)
  if(scope?.op!=='sum'||scope.conditions.length)return
  for(const text of [program.sql||program.python,program.check]){
    const actual=readScope(text,!!program.sql)
    if(!actual||actual.conditions.length||actual.table!==scope.table||actual.metric!==scope.metric||actual.op!=='sum')return
  }
  return scope
}
export function priorFactor(question:string,program:Program){
  const factor=multiplier(question)
  if(!program.single||!factor)return
  for(const text of [program.sql||program.python,program.check]){
    const x=program.sql?'c0':'prev[0][0]'
    const expression=program.sql?/^select\s+(.+?)(?:\s+as\s+\w+)?\s+from\s+prev;?$/i.exec(text.trim())?.[1]?.toLowerCase().replace(/\bprev\./g,''):
      /^result\s*=\s*\[\[(.+)\]\]$/.exec(text.trim())?.[1]
    if(!expression||/\d\s+\d/.test(expression))return
    const formula=expression.replace(/\s/g,'').replace(/^\(([^()]+)\)$/,'$1')
    if(formula!==factor+'*'+x&&formula!==x+'*'+factor&&!(factor<=10&&formula===Array(factor).fill(x).join('+')))return
  }
  return factor
}
