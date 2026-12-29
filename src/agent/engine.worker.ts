import {chunks,decimal,units,contribution,precisionError} from './precision'
import {checkReference,metricChecks} from './reference'
import {structured,contract,scalarRequest,multiplier} from './intent'
import {population,requestedScope,verifyPopulation,ScopeError} from './guidedScope'
import {requireBothTables,groupedReference,correction} from './verification'
import {assess,additiveBinding,priorFactor,boundLabels,metricLabel} from './semantic'
import {relationships,guidedLookup} from './relationships'
import type {Context} from './context'
import initSqlJs from 'sql.js'
import sqlUrl from 'sql.js/dist/sql-wasm-browser.wasm?url&inline'
import {loadMicroPython} from '@micropython/micropython-webassembly-pyscript'
import pythonUrl from '@micropython/micropython-webassembly-pyscript/micropython.wasm?url&inline'
import {dateValue} from '../cleaning/clean'
import {numberOf} from '../cleaning/profile'
import {checkScope,inspect,localPlan,title,validate,type Plan,type Sheet} from './plan'
import type {Source} from '../ai/answer'

// Generated programs run in WASM. Only the two bundled runtime assets
// are fetchable through the analysis worker's JS fetch function.
const runtimeFetch=self.fetch.bind(self)
self.fetch=(input,init)=>{
  const url=input instanceof Request?input.url:String(input)
  if((url!==sqlUrl&&url!==pythonUrl)||!url.startsWith('data:')||(init?.method??'GET')!=='GET')
    return Promise.reject(Error('Analysis network access disabled.'))
  return runtimeFetch(url,{signal:init?.signal,credentials:'omit',redirect:'error'})
}

let sheets:Sheet[]=[]
let prior:Context|undefined
const intermediates:Cell[][][]=[]
let steps:Plan[]=[]
let contracts:ReturnType<typeof contract>=[]
function announce(){
  contracts=contract(language,sheets,steps)
  index=0
  send('planned',{tasks:contracts.map(({plan})=>title(plan,sheets[plan.sheet]))})
}
let compiled:Plan[]|undefined
let compiledReference:Plan[]|undefined
let links:ReturnType<typeof relationships>=[]
let trusted=true
let question=''
let index=0
let used:number[]=[]
let plannedQuestion=''
let modelPlan=false
let language:'SQL'|'Python'='SQL'
let repairDates=false
let values:[string|null,number][]=[]
let sql='',python=''
let sqlite:Awaited<ReturnType<typeof initSqlJs>>
let py:Awaited<ReturnType<typeof loadMicroPython>>
const send=(stage:string,data:object={})=>self.postMessage({stage,...data})

// Capture the actual runtime input, including repairs and isolation wrappers.
// Do not include payloads, bound parameters or intermediate data.
let execution:import('./run').Execution|undefined
function capture(source:string,verification=false,guided=false){
  execution=verification&&execution?{...execution,verification:source}:{language,analysis:source,guided}
  send('execution',{execution})
  return source
}

// The compiler accepts only validated enums and bounded integers.
// User strings, column names and cell values never become source text.
function compile(){
  const p=steps[index]
  const fn=p.op==='count'?'COUNT(*)':p.op.toUpperCase()+'(amount)'
  sql='SELECT bucket, '+fn+' AS result\nFROM cleaned\n'+
    (p.op==='count'?'':'WHERE amount IS NOT NULL\n')+
    'GROUP BY bucket\nORDER BY MIN(rowid)\nLIMIT 5001;'
  if(language==='SQL'){python='';send('sql',{sql,index});return}
  sql=''
  const aggregate={sum:'sum(xs)',count:'len(xs)',min:'min(xs)',max:'max(xs)',avg:'sum(xs)/len(xs)'}[p.op]
  python=['import json','groups = {}','keys = []','for key, amount in json.loads(payload):','    if amount is None: continue','    if key not in groups:','        keys.append(key)','        groups[key] = []','    groups[key].append(amount)','values = ['+aggregate+' for xs in [groups[k] for k in keys]]','order = list(range(len(values)))',
    ...(p.order==='source'?[]:['order.sort(key=lambda i: values[i], reverse='+(p.order==='top'?'True':'False')+')']),
    'selected = order[:'+p.limit+']',
    ...(p.op==='sum'||p.op==='count'?['total = sum(values)','shares = [100 * values[i] / total if total else None for i in selected]']:['shares = [None for i in selected]']),
    'result = json.dumps([list(zip(keys, values)), selected, shares])'].join('\n')
  send('python',{python,index})
}
function rowInput(row:Sheet['rows'][number],p:Plan,id:number):[string|null,number|null] {
  let key=p.group<0?(p.filter||p.predicates?.length?'Matching rows':'All rows'):row[p.group]??null
  if(p.month&&key){
    if(repairDates)key=dateValue(key)
    if(!/^\d{4}-\d\d(-\d\d)?$/.test(key)) throw Error('Monthly grouping requires ISO dates. Check Standardize dates in Data.')
    key=key.slice(0,7)
  }
  return [key,p.op==='count'?1:lane?lane[id]:numberOf(row[p.metric])]
}
async function runSql(){
  sqlite??=await initSqlJs({wasmBinary:await (await fetch(sqlUrl)).arrayBuffer()})
  const db=new sqlite.Database()
  const p=steps[index]
  used=population(sheets[p.sheet],p)
  try {
    db.run('PRAGMA temp_store=MEMORY; CREATE TABLE cleaned(bucket TEXT, amount REAL); BEGIN')
    const insert=db.prepare('INSERT INTO cleaned VALUES (?,?)')
    try {for(const i of used)insert.run(rowInput(sheets[p.sheet].rows[i],p,i))}
    finally {insert.free()}
    db.run('COMMIT; PRAGMA query_only=ON')
    const rows=db.exec(capture(sql,false,true))[0]?.values
    if(!rows?.length&&p.op==='count'&&p.group<0){values=[['Matching rows',0]];ranked=[0];shares=[null];if(!lane)send('verify');return}
    if(!rows?.length)throw Error('No matching numeric rows.')
    if(rows.length>5000)throw Error('More than 5,000 groups. Choose a lower-cardinality field.')
    values=rows as [string|null,number][]
    if(values.some(([,v])=>!Number.isFinite(v))) throw Error('Result is outside the numeric range.')
    ranked=values.map((_,i)=>i)
    if(p.order!=='source')ranked.sort((a,b)=>(p.order==='top'?-1:1)*(values[a][1]-values[b][1]))
    ranked=ranked.slice(0,p.limit)
    const total=values.reduce((sum,row)=>sum+row[1],0)
    shares=ranked.map(i=>total?100*values[i][1]/total:null)
    if(!lane)send('verify')
  } finally {db.close()}
}
let ranked:number[]=[],shares:(number|null)[]=[]
async function runPython(){
  py??=await loadMicroPython({url:pythonUrl,heapsize:8*1024*1024})
  const p=steps[index]
  used=population(sheets[p.sheet],p)
  py.globals.set('payload',JSON.stringify(used.map(i=>rowInput(sheets[p.sheet].rows[i],p,i))))
  py.runPython(capture(python,false,true))
  ;[values,ranked,shares]=JSON.parse(String(py.globals.get('result')))
  if(!values.length&&p.op==='count'&&p.group<0){values=[['Matching rows',0]];ranked=[0];shares=[null]}
  if(!values.length)throw Error('No matching numeric rows.')
  if(values.length>5000)throw Error('Choose between 1 and 5,000 groups.')
  if(!lane)send('verify')
}
// Exact sums use the selected WASM engine for every signed chunk. Never
// combine partial rankings or percentages: order once after recomposition.
let lane:(number|null)[]|undefined
let accumulated:Map<string|null,bigint>|undefined
let places=0
async function guided(){
  const p=steps[index],sheet=sheets[p.sheet]
  const run=language==='SQL'?runSql:runPython
  accumulated=undefined
  if(sheet.columns[p.metric]?.limited||p.predicates?.some(f=>sheet.columns[f.column].limited))throw Error(precisionError)
  if(p.op!=='sum'||!sheet.columns[p.metric].precisionRisk)return run()
  const input=chunks(sheet.rows.map(row=>row[p.metric]))
  places=input.scale
  accumulated=new Map()
  try{
    for(const pass of input.passes()){
      lane=pass.lane
      await run()
      const seen=new Set<string|null>()
      for(const [key,value] of values){
        if(seen.has(key))throw Error(precisionError)
        seen.add(key)
        accumulated.set(key,(accumulated.get(key)??0n)+contribution(value,pass.weight))
      }
      if(seen.size!==accumulated.size)throw Error(precisionError)
    }
  }finally{lane=undefined}
  send('verify')
}
function verifyExact(groups:Map<string|null,bigint>){
  const p=steps[index],sheet=sheets[p.sheet]
  const expected=new Map<string|null,bigint>()
  for(const id of verifyPopulation(plannedQuestion,sheets,p,used,modelPlan)){
    const row=sheet.rows[id],raw=row[p.metric]
    if(!raw?.trim())continue
    let key=p.group<0?(p.filter||p.predicates?.length?'Matching rows':'All rows'):row[p.group]??null
    if(p.month&&key)key=(repairDates?dateValue(key):key).slice(0,7)
    expected.set(key,(expected.get(key)??0n)+units(raw,places))
  }
  if(!expected.size||expected.size!==groups.size||[...expected].some(([k,v])=>groups.get(k)!==v))
    throw Error('Exact sum failed source verification.')
  const ordered=[...expected.keys()]
  if(p.order!=='source')ordered.sort((a,b)=>{
    const x=groups.get(a)!,y=groups.get(b)!
    return x===y?0:(x>y?1:-1)*(p.order==='top'?-1:1)
  })
  const total=[...expected.values()].reduce((a,b)=>a+b,0n)
  const rows=ordered.slice(0,p.limit).map(k=>{
    const value=groups.get(k)!
    return [k??'(missing)',decimal(value,places),total?Number(100n*value)/Number(total):null]
  })
  if(rows.some(r=>r.length!==contracts[index].output.length))throw Error('Invalid output structure.')
  const labels=[p.group<0?'Scope':p.month?'Month':sheet.columns[p.group].name,metricLabel(p.op,sheet.columns[p.metric].name),'Share of total']
  const name=title(p,sheet)+(p.filter||p.predicates?.length?' · '+used.length+' of '+sheet.rows.length+' rows':'')
  send('result',{result:{execution,labels,grouped:p.group>=0,name,rows,share:true,groups:groups.size,sql,python,exact:true},more:++index<steps.length})
}
function verify(){
  if(accumulated)return verifyExact(accumulated)
  const p=steps[index],sheet=sheets[p.sheet]
  const groups=new Map<string|null,{sum:number,n:number,min:number,max:number}>()
  for(const id of verifyPopulation(plannedQuestion,sheets,p,used,modelPlan)){
    // Rebuild buckets independently of the projection supplied to WASM.
    const row=sheet.rows[id]
    const x=p.op==='count'?1:numberOf(row[p.metric])
    let key:string|null=p.group<0?(p.filter||p.predicates?.length?'Matching rows':'All rows'):row[p.group]??null
    if(p.month&&key){
      const date=repairDates?dateValue(key):key
      const month=/^(\d{4}-\d{2})(?:-\d{2})?$/.exec(date)
      if(!month)throw Error('Monthly bucket cross-check failed.')
      key=month[1]
    }
    if(x===null)continue
    const g=groups.get(key)??{sum:0,n:0,min:x,max:x}
    g.sum+=x;g.n++;g.min=Math.min(g.min,x);g.max=Math.max(g.max,x)
    groups.set(key,g)
  }
  if(!groups.size&&p.op==='count'&&p.group<0)groups.set('Matching rows',{sum:0,n:0,min:0,max:0})
  const expected=[...groups].map(([key,g])=>({key,value:p.op==='count'?g.n:p.op==='avg'?g.sum/g.n:g[p.op]}))
  const equal=(a:number,b:number)=>Number.isFinite(a)&&Number.isFinite(b)&&
    (Number.isInteger(a)&&Number.isInteger(b)?a===b:Math.abs(a-b)<=1e-9+1e-12*Math.max(1,Math.abs(a),Math.abs(b)))
  if(expected.length!==values.length||expected.some(({key,value},i)=>values[i][0]!==key||!equal(values[i][1],value)))throw Error('Aggregate cross-check failed.')
  const total=expected.reduce((sum,r)=>sum+r.value,0)
  if(p.order!=='source')expected.sort((a,b)=>(p.order==='top'?-1:1)*(a.value-b.value))
  const share=p.op==='sum'||p.op==='count'
  if(ranked.length!==Math.min(expected.length,p.limit)||shares.length!==ranked.length||new Set(ranked).size!==ranked.length)
    throw Error('Invalid ranking shape.')
  const rows=expected.slice(0,p.limit).map(({key,value},i)=>{
    if(values[ranked[i]]?.[0]!==key||!equal(values[ranked[i]][1],value)||(share&&(total?!equal(shares[i]!,100*value/total):shares[i]!==null)))throw Error('Ranking cross-check failed.')
    return [key??'(missing)',value,...(share?[shares[i]]:[])]
  })
  if(rows.some(row=>row.length!==contracts[index].output.length))throw Error('Invalid output structure.')
  const labels=[p.group<0?'Scope':p.month?'Month':sheet.columns[p.group].name,
    metricLabel(p.op,sheet.columns[p.metric]?.name),...(share?['Share of total']:[])]
  const approximate=p.op!=='count'&&(sheet.columns[p.metric].precisionRisk||
    expected.some(r=>!Number.isSafeInteger(r.value))||values.some(([,x])=>!Number.isSafeInteger(x))||
    p.op==='avg'&&[...groups.values()].some(g=>g.sum%g.n!==0))
  send('result',{result:{approximate,evidence:approximate?'incomplete':undefined,execution,labels,grouped:p.group>=0,name:title(p,sheet)+(p.filter||p.predicates?.length?' · '+used.length+' of '+sheet.rows.length+' rows':''),rows,share,groups:groups.size,sql,python},more:++index<steps.length})
}
self.onmessage=async({data})=>{
  try {
    switch(data.cmd){
      case 'inspect':
        if(!['SQL','Python'].includes(data.language))throw Error('Requested execution engine unavailable.')
        language=data.language
        question=data.question
        sheets=data.sources.map((s:Source)=>inspect(s))
        prior=data.context
        links=relationships(sheets)
        if(data.custom)groupedReference(question.split(/,?\s+then\s+/i)[0],sheets,links)
        const hints=links.map(l=>l.label)
        const matches=links.map(l=>{
          const left=sheets[l.a],right=sheets[l.b]
          const keys=left.name+' ('+left.columns[l.x].name+') ↔ '+right.name+' ('+right.columns[l.y].name+')'
          return {keys,details:l.label.split(' · ').slice(1).join(' · '),risk:!l.uniqueA&&!l.uniqueB}
        })
        if(!data.custom||data.preferLocal){
          const joined=guidedLookup(sheets,links,question)
          if(joined&&(!data.custom||structured(question,[joined])))sheets=[joined]
        }
        if(!sheets.length||sheets.every(s=>!s.rows.length))throw Error('No cleaned rows to analyze.')
        if(!data.custom||data.preferLocal)compiled=structured(question,sheets)
        if(data.custom){
          compiledReference=compiled??structured(question,sheets)
        }
        let candidate
        if(!data.custom){
          try {
            const local=localPlan(question,sheets)
            // Resolved values stay inside the worker. The model only needs
            // the existing schema-compatible unfiltered candidate.
            if(!local.some(p=>p.filter))candidate={steps:local}
          }catch{ /* allow the model to propose a plan */ }
        }
        const layout=language==='Python'||sheets.length>1?sheets.map((s,i)=>{
          if(language==='Python'){
            const variable='row'+i
            return 'for '+variable+' in tables['+i+'] ('+JSON.stringify(s.name)+'): '+s.columns.map(c=>JSON.stringify(c.name)+' = '+variable+'['+c.i+'] ('+(c.numeric?'number':'text')+(c.missing?', nullable':'')+')').join(', ')
          }
          const table='t'+i
          const definitions=s.columns.map(c=>'c'+c.i+(c.numeric?' REAL':' TEXT'))
          const meanings=s.columns.map(c=>JSON.stringify(c.name)+' = '+table+'.c'+c.i)
          return 'CREATE TABLE '+table+' ('+definitions.join(', ')+');\nLabels only for '+JSON.stringify(s.name)+': '+meanings.join(', ')
        }).join('\n'):sheets.map((s,i)=>'Table t'+i+(sheets.length>1?' ('+JSON.stringify(s.name)+')':'')+': '+s.columns.map(c=>'c'+c.i+' '+(c.numeric?'REAL':'TEXT')+' meaning '+JSON.stringify(c.name)).join(', ')).join('\n')
        const mappings=language==='Python'&&sheets.length>1?links.map(l=>'row'+l.a+'['+l.x+'] == row'+l.b+'['+l.y+'] · '+l.label.split(' · ').slice(1).join(' · ')):hints
        send('fields',{compiled:!!compiled,candidate,hints,matches,layout:layout.slice(0,6000)+(hints.length?'\nCandidate joins (unmatched counts left/right). Aggregate before many-to-many joins.\n'+mappings.join('\n'):''),fields:JSON.stringify(sheets.map((s,i)=>({sheet:i,name:s.name,columns:s.columns.map(c=>[c.i,c.name,c.numeric?'number':'other'])}))).slice(0,5500)})
        break
      case 'plan':
        if(compiled){
          steps=compiled
          plannedQuestion=question
          announce()
          break
        }
        modelPlan=data.plan!=null
        plannedQuestion=data.plan===null?question.replace(/\b(revenues?|turnover)\b/gi,'Sales').replace(/\bgrouped according to\b/gi,'by'):question
        // A local predicate takes precedence over a model proposal. The
        // guided model schema has no filter field and cannot clear scope.
        const scoped=requestedScope(plannedQuestion,sheets,modelPlan)
        if(!scoped)checkScope(plannedQuestion)
        steps=scoped?[scoped]:modelPlan?validate(data.plan,sheets):localPlan(plannedQuestion,sheets)
        if(modelPlan&&!scoped){
          let resolved:Plan[]|undefined
          try{resolved=localPlan(plannedQuestion,sheets)}catch{/* retain supported guided model vocabulary */}
          if(resolved&&JSON.stringify(steps)!==JSON.stringify(resolved))throw Error('Plan differs from the requested operation, columns or scope.')
          const rank=question.match(/\b(top|bottom)\s+(\d+)/i)
          if(rank&&steps.some(p=>p.order!==rank[1].toLowerCase()||p.limit!==Number(rank[2])||p.group<0))
            throw Error('The requested ranking needs a group, order and exact limit.')
        }
        announce()
        break
      case 'custom':
        custom=data.plan
        rewritten=false
        if(custom.single&&sheets.length===2&&/\bjoin\b/i.test(question)&&!prior){
          requireBothTables(language==='SQL'?custom.sql:custom.python,language)
          requireBothTables(custom.check,language)
        }
        await generated()
        break
      case 'crosscheck':
        verifyRows(output,reference)
        send('agreement')
        if(!exactEvidence&&compiledReference&&custom.single)checkReference(question,sheets,compiledReference,output)
        const evidence=exactEvidence??assess(question,sheets,links,custom,output,prior?.rows,intermediates,trusted)
        const approximate=!exactEvidence&&(sheets.some(s=>s.columns.some(c=>c.precisionRisk))||
          [output,reference].some(rows=>rows.some(row=>row.some(x=>typeof x==='number'&&!Number.isSafeInteger(x))))||
          /[<>=]=?\s*[+-]?(?:\d*\.\d+|\d{16,})/.test(question))
        trusted=trusted&&!approximate&&evidence!=='incomplete'
        intermediates.push(output)
        const metrics=custom.single&&compiledReference&&compiledReference.length>1&&compiledReference[0].group<0?compiledReference:undefined
        const breakdown=metrics?metricChecks(metrics,sheets,output):undefined
        const labels=metrics?metrics.map(p=>metricLabel(p.op,sheets[p.sheet].columns[p.metric]?.name)):trusted&&custom.single&&evidence==='source'?boundLabels(question,sheets,output[0].length):undefined
        send('result',{result:{...custom,breakdown,approximate,exact:!!exactEvidence,labels,execution,name:custom.plan,headers,output,evidence:trusted?evidence:'incomplete',rewritten}})
        break
      case 'compile':compile();break
      case 'dates':repairDates=true;await guided();break
      case 'sql':
      case 'python':
        if(data.cmd!==contracts[index].engine.toLowerCase())throw Error('Incorrect execution engine.')
        await guided()
        break
      case 'verify':verify();break
    }
  } catch(e){
    const reason=(e as Error).message===precisionError?precisionError:e instanceof PriorError?(e as Error).message:correction(e,data.cmd==='crosscheck')
    // Interpreter diagnostics may include cell values or generated literals.
    const message=(e as Error).message===precisionError?precisionError:data.cmd==='custom'?'Generated calculation failed. '+reason:(e as Error).message||'Calculation failed.'
    send('failure',{fatal:e instanceof PriorError&&e.stop||message===precisionError||data.cmd==='inspect'||/Python input too large|MemoryError|mixed numeric and text/.test(String(e))||e instanceof ScopeError&&!/\b(revenues?|turnover|grouped according to)\b/i.test(question),reason,message})
  }
}

import {accumulator,pythonPair,pythonSchema,sqlSchema,alternateArithmetic,repairScalarLoop,independentCheck,isolatePython,readQuery,verifyRows,type Cell} from './custom'
let rewritten=false
let custom:{final:boolean,single:boolean,plan:string,sql:string,python:string,check:string}
let payload='',reference:Cell[][]=[],headers:string[]=[],output:Cell[][]=[]
let exactEvidence:'source'|'prior'|undefined
let projection:{table:number,metric:number,values:(number|null)[]}|undefined
function numeric(table:number,row:number,col:number,raw:string|null|undefined){
  return projection?.table===table&&projection.metric===col?projection.values[row]:numberOf(raw)
}
function previousRows(){
  return projection?.table===-1?[[projection.values[0]]]:prior?.rows
}
class PriorError extends Error{
  constructor(message:string,readonly stop=false){super(message)}
}
async function generated(){
  exactEvidence=undefined
  const run=language==='SQL'?extract:calculatePython
  if(scalarRequest(question)){
    if(!custom.single)throw new PriorError('Use one calculation returning a single value from prev.')
    if(!prior||prior.rows.length!==1||prior.rows[0].length!==1||(!prior.exact&&typeof prior.rows[0][0]!=='number'))
      throw new PriorError('No verified scalar is available. Enable memory and complete one verified scalar calculation on the current files first.',true)
    if(!multiplier(question)&&!/^halve (?:that|it|this)[.!?]?$/i.test(question.trim()))
      throw new PriorError('Please clarify the operation and provide one integer multiplier for the previous value.',true)
    if(multiplier(question)&&!priorFactor(question,custom))
      throw new PriorError('Invalid previous-result scope or shape. Return exactly one scalar using only '+(language==='SQL'?'c0 FROM prev':'prev[0][0] in result = [[expression]]')+'. Use multiplication and a separate equivalent check. Never reference original rows or tables.')
    if(!multiplier(question)&&[custom.sql||custom.python,custom.check].some(t=>!/\bprev\b/i.test(t)||/\b(?:rows|tables|steps|[ts]\d+)\b/i.test(t)))
      throw new PriorError('Use only the previous scalar in prev. Return one value.')
  }
  // A ratio of rounded intermediates is unsuitable for exact sums. Only
  // recover a fully bound, unfiltered identity on the very same column.
  if(custom.sql){
    const m=/^select\s+\(?avg\((c\d+)\)\s*\*\s*count\(\1\)\)?(?:\s+as\s+\w+)?\s+from\s+(t\d+);?$/i.exec(custom.check.trim())
    if(m){
      const check='SELECT TOTAL('+m[1]+') FROM '+m[2]
      const bound=additiveBinding(question,sheets,{...custom,check})
      if(bound&&sheets[bound.table].columns[bound.metric].precisionRisk){
        readQuery(custom.check)
        send('recovery',{rejected:custom.check,check})
        custom.check=check
      }
    }
  }
  const scope=additiveBinding(question,sheets,custom)
  const factor=prior&&priorFactor(question,custom)
  if(prior?.exact&&!factor&&/\bprev\b/i.test([custom.sql,custom.python,custom.check].join(' ')))throw Error(precisionError)
  const column=scope&&sheets[scope.table].columns[scope.metric]
  if(!factor&&(!column?.precisionRisk||column.limited))return run()
  const table=scope?.table??-1,metric=scope?.metric??0
  const raw=factor?[String(prior!.rows[0][0])]:sheets[table].rows.map(r=>r[metric])
  if(!factor&&compiledReference){
    const [p]=compiledReference
    if(compiledReference.length!==1||p.sheet!==table||p.metric!==metric||p.group>=0||p.op!=='sum'||
       verifyPopulation(question,sheets,p,population(sheets[table],p),false).length!==raw.length)throw Error(precisionError)
  }
  const input=chunks(raw)
  let primary=0n,secondary=0n
  try{
    for(const {lane,weight} of input.passes()){
      projection={table,metric,values:lane}
      await run()
      if(factor?priorFactor(question,custom)!==factor:!additiveBinding(question,sheets,custom))throw Error(precisionError)
      verifyRows(output,reference)
      if(output.length!==1||output[0].length!==1)throw Error(precisionError)
      primary+=contribution(output[0][0],weight)
      secondary+=contribution(reference[0][0],weight)
    }
  }finally{projection=undefined}
  const expected=raw.reduce((sum,v)=>sum+units(v!,input.scale),0n)*BigInt(factor??1)
  if(primary!==expected||secondary!==expected)throw Error('Exact sum failed source verification.')
  output=[[decimal(primary,input.scale)]]
  reference=[[decimal(secondary,input.scale)]]
  exactEvidence=factor?'prior':'source'
  send('customVerify')
}
async function extract(){
  const query=readQuery(custom.sql)
  let check=readQuery(custom.check)
  for(const statement of [query,check]){
    sqlSchema(statement,sheets.length,intermediates.length,!!prior)
    if(compiledReference&&/\bjoin\b/i.test(statement))throw Error('Unnecessary join.')
  }
  try{independentCheck(query,check)}
  catch(e){
    // Never introduce division into the signed-chunk execution path.
    // The second aggregate is a consistency check only. generated() must
    // still compare BOTH recompositions to the independent source BigInts.
    const bound=projection&&projection.table>=0?additiveBinding(question,sheets,custom):undefined
    if(bound){
      const op=/^select\s+sum\s*\(/i.test(query)?'TOTAL':'SUM'
      const replacement=readQuery('SELECT '+op+'(c'+bound.metric+') FROM t'+bound.table)
      sqlSchema(replacement,sheets.length,intermediates.length,!!prior)
      independentCheck(query,replacement)
      if(!additiveBinding(question,sheets,{...custom,check:replacement}))throw Error(precisionError)
      send('recovery',{duplicate:true,rejected:custom.check,check:replacement})
      check=custom.check=replacement
    }else{
      const alternative=alternateArithmetic(query)
      if(!alternative)throw e
      independentCheck(query,alternative)
      rewritten=true
      check=custom.check=alternative
      send('alternate',{check})
    }
  }
  if(![query,check].every(q=>/\b(?:from|join)\s+["`\[]?(?:[ts]\d+|prev)\b/i.test(q)))throw Error('Both SELECT statements must read an available source or prior result table.')
  sqlite??=await initSqlJs({wasmBinary:await (await fetch(sqlUrl)).arrayBuffer()})
  const db=new sqlite.Database()
  try{
    db.run('PRAGMA temp_store=MEMORY; PRAGMA trusted_schema=OFF; PRAGMA max_page_count=32768; BEGIN')
    if(!scalarRequest(question))sheets.forEach(({columns,rows},i)=>{
      db.run('CREATE TABLE t'+i+'('+columns.map(c=>'c'+c.i+(c.numeric?' REAL':' TEXT')).join(',')+')')
      const stmt=db.prepare('INSERT INTO t'+i+' VALUES ('+columns.map(()=>'?').join(',')+')')
      try{for(const [id,row] of rows.entries())stmt.run(columns.map(c=>c.numeric?numeric(i,id,c.i,row[c.i]):row[c.i]??null))}
      finally{stmt.free()}
    })
    function addResult(name:string,rows:Cell[][]){
      const fields=rows[0].map((_,i)=>'c'+i)
      db.run('CREATE TABLE '+name+' ('+fields.join(',')+')')
      const stmt=db.prepare('INSERT INTO '+name+' VALUES ('+fields.map(()=>'?').join(',')+')')
      try{for(const row of rows)stmt.run(row)}finally{stmt.free()}
    }
    intermediates.forEach((rows,i)=>addResult('s'+i,rows))
    if(prior)addResult('prev',previousRows()!)
    db.run('COMMIT; PRAGMA query_only=ON')
    function select(text:string,max:number){
      const stmt=db.prepare(text)
      const data:Cell[][]=[]
      let size=0
      try{
        if(stmt.getColumnNames().length>32)throw Error('Reduce query width.')
        while(stmt.step()){
          const row=stmt.get()
          size+=JSON.stringify(row).length
          if(row.length>32||data.length>=max||size>500000||row.some(v=>v instanceof Uint8Array))throw Error('Reduce query output or aggregate in SQL.')
          data.push(row as Cell[])
        }
        return {data,labels:stmt.getColumnNames()}
      }finally{stmt.free()}
    }
    // SQLite resolves aliases, ambiguity, columns and functions at prepare time.
    for(const statement of [query,check]){
      // SQLite can interpret an unknown double-quoted name as literal text.
      // Prepare a strict identifier equivalent too, without rewriting execution.
      const strict=statement.replace(/'(?:''|[^'])*'|"(?:[^"]|"")*"/g,t=>
        t.startsWith('"')?'['+t.slice(1,-1).replaceAll('""','"')+']':t)
      if(strict!==statement)db.prepare(strict).free()
      db.prepare(statement).free()
    }
    const primary=select(capture(query),100)
    output=primary.data
    headers=primary.labels
    reference=select(capture(check,true),100).data
    if(!projection)send('customVerify')
  }finally{db.close()}
}
async function calculatePython(){
  for(const script of [custom.python,custom.check])pythonSchema(script,sheets.map(s=>s.columns.length),intermediates.map(t=>t[0].length),prior?.headers.length)
  try{pythonPair(custom.python,custom.check)}
  catch(e){
    const alternative=accumulator(custom.check)
    if(!alternative)throw e
    pythonSchema(alternative,sheets.map(s=>s.columns.length),intermediates.map(t=>t[0].length),prior?.headers.length)
    pythonPair(custom.python,alternative)
    custom.check=alternative
    send('accumulator',{check:alternative})
  }

  payload=JSON.stringify([scalarRequest(question)?[[]]:sheets.map((s,i)=>s.rows.map((row,id)=>s.columns.map(c=>c.numeric?numeric(i,id,c.i,row[c.i]):row[c.i]??null))),intermediates,previousRows()??[]])
  if(payload.length>1500000)throw Error('Python input too large. Reduce the dataset or select SQL.')
  py??=await loadMicroPython({url:pythonUrl,heapsize:16*1024*1024})
  py.globals.set('payload',payload)
  function execute(field:'python'|'check'):Cell[][]{
    const code=isolatePython(custom[field])
    try{
      py.runPython(capture('import json\ndef calculate(inputs):\n    user_tables, user_steps, user_prev = inputs\n    user_rows = user_tables[0]\n    '+code.replaceAll('\r','').replaceAll('\n','\n    ')+'\n    return user_result\nanswer = json.dumps(calculate(json.loads(payload)))',field==='check'))
    }catch(e){
      const fixed=repairScalarLoop(custom[field])
      if(!fixed||!String(e).includes('iterable'))throw e
      custom[field]=fixed
      send('repaired',{python:custom.python,check:custom.check})
      return execute(field)
    }
    const raw=String(py.globals.get('answer'))
    if(raw.length>500000)throw Error('Reduce Python output.')
    const value=JSON.parse(raw)
    const result=!Array.isArray(value)?[[value]]:value.every(v=>!Array.isArray(v))?value.map(v=>[v]):value
    if(!result.length||result.length>100||!result[0]?.length||result[0].length>32||result.some((r:unknown)=>!Array.isArray(r)||r.length!==result[0].length))throw Error('Return a rectangular table.')
    return result
  }
  output=execute('python')
  reference=execute('check')
  pythonPair(custom.python,custom.check)
  headers=output[0].map((_,i)=>output[0].length===1?'Result':'Column '+(i+1))
  if(!projection)send('customVerify')
}
