import type {Sheet} from './plan'
import {numberOf} from '../cleaning/profile'
import {verifyRows,type Cell} from './custom'

// Only check fully recognized, unfiltered requests. Never supply an answer to
// the model or replace its output. Ambiguous inputs retain the two-code check.
export function sourceCheck(question:string,sheets:Sheet[],output:Cell[][]){
  if(sheets.length!==1)return false
  const q=question.toLowerCase().trim().replace(/\s+/g,' ').replace(/[?.]?(?: return a single number\.?)?$/,'').replace(/^what is (?:the )?/,'')
  const candidates:number[]=[]
  for(const c of sheets[0].columns){
    if(!c.numeric||c.missing)continue
    const n=c.name.trim().toLowerCase()
    const ops=new Map([
      ['total '+n,c.sum],['sum of '+n,c.sum],['average '+n,c.sum/c.count],
      ['highest '+n,c.max],['lowest '+n,c.min],['range of '+n,c.max-c.min],
      ['twice the highest '+n,2*c.max],
    ])
    if(sheets[0].columns.some(col=>/^month$/i.test(col.name)&&!col.missing&&new Set(sheets[0].rows.map(r=>r[col.i])).size===c.count)){
      ops.set('by how much did the highest monthly '+n+' exceed the lowest monthly '+n,c.max-c.min)
      ops.set('twice the highest '+n+' count across all months',2*c.max)
    }
    if(ops.has(q))candidates.push(ops.get(q)!)
    if(c.count>=2&&['sum of the two largest '+n+' values','sum of the top 2 '+n+' values'].includes(q)){
      let a=-Infinity,b=-Infinity
      for(const row of sheets[0].rows){
        const x=numberOf(row[c.i])!
        if(x>a){b=a;a=x}else if(x>b)b=x
      }
      candidates.push(a+b)
    }
  }
  if(candidates.length!==1||!Number.isFinite(candidates[0]))return false
  try{verifyRows(output,[[candidates[0]]])}
  catch{throw Error('Verification failed. Both programs agree but disagree with the cleaned data. Recalculate the requested operation on the correct column and return one number.')}
  return true
}

// Feedback consists solely of fixed guidance, never an exception or row.
export function correction(error:unknown,checking:boolean){
  const msg=String(error)
  if(checking&&msg.includes('mixed numeric'))return 'Resolve mixed numeric and text values before calculating.'
  if(checking&&msg.includes('zero denominators'))return 'Verification failed against cleaned data. Exclude missing values and zero denominators for valid ratios.'
  if(checking&&msg.includes('statistic'))return 'Verification failed against cleaned data. Check the statistic, input column and null handling.'
  if(checking&&msg.includes('Follow-up verification failed'))return 'Apply the requested operation once to the previous result in prev. Return one number.'
  if(checking&&msg.includes('Grouped verification failed'))return 'Grouped verification failed. Check the join key and grouping. Return exactly one row per group with the group label and numeric value. Do not duplicate amounts.'
  if(checking)return msg.includes('cleaned data')?'Verification failed against cleaned data. Recheck the requested table, operation, column and all row conditions in BOTH programs.':'Verification failed. Check row order, dimensions and arithmetic.'
  if(/Python input too large|MemoryError/i.test(msg))return 'Local memory or input limit reached. Reduce the dataset before retrying.'
  if(/read-only SQLite SELECT/i.test(msg))return 'Invalid SQL program. Both sql and check must be executable read-only SQLite SELECT statements. Never return prose, comments or extensions.'
  if(/unsupported Python token|string prefixes/i.test(msg))return 'Restricted Python. No imports, files, open, attributes or print. Read the in-memory rows or tables[index]. Assign result in both scripts. The check must be executable Python.'
  if(/wrong engine/i.test(msg))return 'Wrong execution engine. Use rows or tables[index] in Python, never SQL names.'
  if(/unsupported date function/i.test(msg))return "Unsupported SQLite function. Use strftime('%Y', date_column) with a text year."
  if(/no such function/i.test(msg))return 'Unsupported function. Use only built-in SQLite functions.'
  if(/schema reference|unnecessary join/i.test(msg))return 'Invalid schema reference. Remove unnecessary joins and use only listed tables and field indexes.'
  if(/rectangular|output|dimensions/i.test(msg))return 'Invalid output structure. Return a bounded rectangular table.'
  if(/syntax|incomplete input/i.test(msg))return 'Syntax error. Check the selected dialect, delimiters and expressions.'
  if(/ambiguous column/i.test(msg))return 'Qualify each column with its table alias in both queries.'
  if(msg.includes('Join requires both'))return 'Both calculations must use the two input tables and match the key before applying the filters.'
  if(/Both SELECT statements must read|no such (column|table)/i.test(msg))return 'Invalid SQL identifiers. Replace file names with t0, t1 etc and field labels with c0, c1 etc in both queries. Use only the supplied schema.'
  if(/NameError|IndexError/i.test(msg))return 'Use only listed tables and zero-based field positions. SQL uses c0, c1 etc. Python uses row[0], row[1] etc.'
  if(/subquery/.test(msg))return 'Rank and limit the input rows in a subquery before applying the aggregate.'
  if(/zero division|ZeroDivision|division by zero/i.test(msg))return 'Handle zero denominators explicitly. Do not invent missing values.'
  if(/iterable|TypeError/i.test(msg))return 'Check numeric types and nulls. Aggregate a list of values, not a scalar.'
  if(/repeat|different|independent/i.test(msg))return 'Use a different mathematical approach for check. Changing aliases or spacing is insufficient.'
  return 'Check syntax, allowed operations and field indices. Use two distinct calculations.'
}

// Build the reference from the cleaned inputs before any generated code runs.
// The reference never leaves the worker. Require exact field names and one key.
export function groupedReference(question:string,sheets:Sheet[],links:import('./relationships').Link[]){
  const match=/^(?:what is (?:the )?)?(total|sum|average|mean|min|minimum|max|maximum) (?:of )?(.+?) (?:by|per) (.+?)[?.]?$/i.exec(question.trim())
  if(!match)return
  const [,operation,measure,group]=match.map(v=>v.toLowerCase())
  const find=(name:string)=>sheets.flatMap((s,i)=>s.columns.filter(c=>c.name.trim().toLowerCase()===name).map(c=>({i,c})))
  const metrics=find(measure),groups=find(group)
  if(metrics.length!==1||groups.length!==1)return
  const {i:a,c:m}=metrics[0],{i:b,c:g}=groups[0]
  if(!m.numeric||m.missing||g.numeric)return
  let from=g.i
  let lookup:Map<string,string|null>|undefined
  if(a!==b){
    const options=links.filter(l=>l.a===a&&l.b===b||l.b===a&&l.a===b)
    if(options.length!==1)throw Error('No unambiguous join key. Specify the files and key in your question.')
    const l=options[0],forward=l.a===a
    if(forward?!l.uniqueB||l.missingA:!l.uniqueA||l.missingB)
      throw Error('Cannot safely group these files. Check duplicate lookup keys and unmatched rows, or specify how to handle them.')
    from=forward?l.x:l.y
    const to=forward?l.y:l.x
    lookup=new Map()
    for(const row of sheets[b].rows)if(row[to])lookup.set(row[to]!,row[g.i]??null)
  }
  const stats=new Map<string,{sum:number,count:number,min:number,max:number}>()
  for(const row of sheets[a].rows){
    const key=row[from]
    const label=lookup&&key?lookup.get(key):key
    if(!label)return
    const x=numberOf(row[m.i])!
    const s=stats.get(label)??{sum:0,count:0,min:x,max:x}
    s.sum+=x;s.count++;s.min=Math.min(s.min,x);s.max=Math.max(s.max,x)
    stats.set(label,s)
    if(stats.size>100)throw Error('More than 100 groups. Narrow the question before running analysis.')
  }
  const expected=new Map<string,number>()
  for(const [label,s] of stats)expected.set(label,
    operation.startsWith('min')?s.min:operation.startsWith('max')?s.max:
    operation==='average'||operation==='mean'?s.sum/s.count:s.sum)
  return expected
}

export function verifyGroups(output:Cell[][],expected:Map<string,number>){
  const remaining=new Map(expected)
  try{
    for(const row of output){
      const [key,value]=row
      if(row.length!==2||typeof key!=='string'||!remaining.has(key))throw Error()
      verifyRows([[value]],[[remaining.get(key)!]])
      remaining.delete(key)
    }
    if(remaining.size)throw Error()
  }catch{
    throw Error('Grouped verification failed. Check join keys, missing or repeated groups and amounts.')
  }
}

// A follow-up may refer to a previously checked scalar without naming its
// source files. Keep that scalar inside the worker, including during repairs.
export function checkFollowup(q:string,rows:Cell[][]|undefined,output:Cell[][]){
  const op=/^(double|triple|halve) (?:it|that|this|the previous)(?: (?:number|total|result|difference|amount))?[.!?]?(?: return (?:a )?(?:single|one) number\.?)?$/i.exec(q.trim())
  if(!op||rows?.length!==1||rows[0].length!==1||typeof rows[0][0]!=='number')return false
  const factor=op[1].toLowerCase()==='double'?2:op[1].toLowerCase()==='triple'?3:0.5
  try{verifyRows(output,[[rows[0][0]*factor]])}
  catch{throw Error('Follow-up verification failed. Apply the requested operation once to the previous result.')}
  return true
}

// Catch omitted tables in explicit two-file joins. This is a necessary
// condition only. It cannot establish that the predicate is correct.
export function requireBothTables(code:string,language:'SQL'|'Python'){
  const text=code.replace(/'(?:''|[^'])*'/g,' ')
  const present=language==='SQL'
    ? /\bt0\b/i.test(text)&&/\bt1\b/i.test(text)
    : (()=>{
      const py=text.replace(/"[^"]*"|#[^\n]*/g,' ')
      return /\brows\b|\btables\s*\[\s*0\s*\]/.test(py)&&/\btables\s*\[\s*1\s*\]/.test(py)
    })()
  if(!present)throw Error('Join requires both input tables in each calculation.')
}
