// A deliberately small Python dialect. Lex the entire input, reject unknown
// punctuation and isolate user names from every interpreter global / builtin.
const reserved=new Set('if elif else for in and or not is True False None break continue pass'.split(' '))
const functions=new Set('sum len min max abs round sorted range enumerate zip list tuple int float str bool all any reversed'.split(' '))
const banned=new Set('import from class def global nonlocal with try except finally raise assert async await yield lambda while open eval exec compile globals locals getattr setattr js ffi micropython'.split(' '))
export function isolatePython(source:string){
  if(typeof source!=='string'||!source.trim()||source.length>6000)throw Error('Provide a short Python script.')
  // Restrict literal expansion as a preflight. Dynamic work is still
  // bounded by the interpreter heap and the parent worker deadline.
  const token=/[ \t\n\r]+|#[^\n\r]*|'[^'\\\n\r]*'|"[^"\\\n\r]*"|[a-zA-Z][a-zA-Z0-9_]*|\d+(?:\.\d+)?|[+*/%()\[\],:!<>=-]/y
  let output='',pos=0
  while(pos<source.length){
    token.lastIndex=pos
    const word=token.exec(source)?.[0]
    if(!word||word.includes('\0')||banned.has(word))throw Error('Unsupported Python token. Use arithmetic, loops, indexing and built-in functions only.')
    pos+=word.length
    if(/^\d/.test(word)&&word.length>64)throw Error('Numeric literal too large.')
    if(word==='range'){
      const args=/^\s*\(([0-9, +\-]+)\)/.exec(source.slice(pos))
      if(args&&args[1].split(',').some(n=>Math.abs(Number(n))>1000000))throw Error('Range exceeds execution limit.')
    }
    if(/^[a-zA-Z]/.test(word)){
      if(/^[ \t]*['"]/.test(source.slice(pos)))throw Error('String prefixes are disabled.')
      const sortOption=word==='reverse'&&/,\s*$/.test(output)&&/^\s*=\s*(True|False)\s*\)/.test(source.slice(pos))
      output+=reserved.has(word)||functions.has(word)||sortOption?word:'user_'+word
    }else output+=word
  }
  return output
}

export function readQuery(input:string){
  if(typeof input!=='string'||input.length>6000)throw Error('Provide a short SQLite query.')
  const sql=input.trim().replace(/;$/,'')
  if(!/^(select|with)\s/i.test(sql)||/[;\0]|--|\/\*|\b(attach|detach|pragma|vacuum|recursive|insert|update|delete|replace|create|alter|drop|load_extension|writefile|readfile|randomblob|zeroblob|printf|format|sqlite_\w+|pragma_\w+)\b/i.test(sql))
    throw Error('Use one read-only SQLite SELECT without comments or extensions.')
  const shape=sql.replace(/'(?:''|[^'])*'/g,'')
  if((shape.match(/,/g)?.length??0)>96||(shape.match(/\bjoin\b/gi)?.length??0)>12||
    /\b(readfile|writefile|fts3_tokenizer|eval|shell|zipfile|fsdir)\s*\(/i.test(shape))
    throw Error('Query exceeds the supported read-only scope.')
  // LIMIT after a scalar aggregate limits the single output row, never
  // the source records. Reject this misleading top-N construction.
  if(/\b(sum|count|avg|min|max)\s*\(/i.test(sql)&&/\border\s+by\b.*\blimit\b/is.test(sql)&&
    !/\b(group\s+by|over|with)\b|\(\s*select\b/i.test(sql))
    throw Error('Rank input rows in a subquery before aggregating.')
  return sql
}
export type Cell=string|number|null
export function verifyRows(rows:Cell[][],reference:Cell[][]){
  if(!Array.isArray(rows)||!rows.length||rows.length>100||rows.length!==reference.length||
    rows.some((row,i)=>!Array.isArray(row)||!row.length||row.length>32||!Array.isArray(reference[i])||row.length!==reference[i].length||row.some((cell,j)=>{
      const other=reference[i][j]
      if(typeof cell==='number'&&typeof other==='number')return !Number.isFinite(cell)||!Number.isFinite(other)||(Number.isInteger(cell)&&Number.isInteger(other)?cell!==other:Math.abs(cell-other)>1e-9+1e-12*Math.max(Math.abs(cell),Math.abs(other)))
      return cell!==other||!(cell===null||typeof cell==='string'&&cell.length<=1000)
    })))throw Error('Primary and verification calculations must return the same nonempty rows, columns and order (100 rows maximum).')
}

export function independentCheck(query:string,check:string){
  const canonical=(s:string)=>{
    // Drop qualifications only for a single-table aggregate. Keep literals,
    // join aliases and distinct predicates intact.
    const simple=/^select\s+(sum|avg|min|max|count|total)\s*\(\s*(?:t(\d+)\.)?(c\d+)\s*\)(?:\s+(?:as\s+)?\w+)?\s+from\s+t(\d+)(\s+where\s+[^;]+)?;?$/i.exec(s.trim())
    if(simple&&(!simple[2]||simple[2]===simple[4])&&!/\bselect\b/i.test(simple[5]??'')){
      const tail=(simple[5]??'').replace(/'(?:''|[^'])*'|\bt\d+\.(?=c\d+\b)/gi,
        token=>token.toLowerCase()==='t'+simple[4]+'.'?'':token)
      s='select '+simple[1]+'('+simple[3]+') from t'+simple[4]+tail
    }
    return s.replace(/'(?:''|[^'])*'|\s+as\s+\w+(?=\s*(?:,|from\b))|\s+|\w+/gi,
      token=>token.startsWith("'")?token:/^\s/.test(token)?'':token.toLowerCase())
  }
  const nested=(s:string)=>/\bsum\s*\([^)]*\)\s*(?:as\s+\w+\s*)?from\s*\(\s*select\s+sum\s*\(/i.test(s)&&! /\bgroup\s+by\b/i.test(s)
  if(nested(check)||nested(query)||canonical(query)===canonical(check))
    throw Error('The verification query repeats the input query. Use a separate calculation.')
}

// Some small models put the comprehension outside an aggregate and call
// max/min/sum on an individual number. Only move the loop for an expression
// consisting entirely of these calls, numeric constants and arithmetic.
export function repairScalarLoop(code:string){
  const match=/^\s*result\s*=\s*\[\[(.+?)\s+for\s+([a-zA-Z][a-zA-Z0-9_]*)\s+in\s+rows\s*\]\]\s*$/.exec(code)
  if(!match)return
  const [,expression,item]=match
  const calls=new RegExp('\\b(max|min|sum)\\(\\s*('+item+'\\[\\d+\\])\\s*\\)','g')
  if(!calls.test(expression)||!/^[0-9. +*/%()-]+$/.test(expression.replace(calls,'1')))return
  return 'result = [['+expression.replace(calls,(_,fn,field)=>fn+'(['+field+' for '+item+' in rows])')+']]'
}

// When the model repeats a query, independently recalculate simple numeric
// expressions. Leave joins and filters intact and show the alternative SQL.
// Do not rewrite quoted tokens, window functions or arbitrary expressions.
export function alternateArithmetic(query:string){
  if(/['"`\[\]]|\b(over|filter|distinct)\b/i.test(query))return
  const alternate=query
    .replace(/\bsum\(\s*((?:\w+\.)?\w+)\s*\)/gi,'(AVG($1) * COUNT($1))')
    .replace(/\bmax\(\s*((?:\w+\.)?\w+)\s*\)\s*-\s*min\(\s*\1\s*\)/gi,'(MAX($1) + MAX(-$1))')
    .replace(/\b2\s*\*\s*((?:prev\.|s\d+\.)?c\d+)\b/gi,'($1 + $1)')
    .replace(/\b((?:prev\.|s\d+\.)?c\d+)\s*\*\s*2\b/gi,'($1 + $1)')
  if(alternate!==query)return readQuery(alternate)
}

// Preflight both scripts before either is executed. Runtime restrictions
// remain in force even for references that cannot be resolved statically.
export function pythonSchema(source:string,widths:number[],steps:number[],prior?:number){
  isolatePython(source)
  const text=source.replace(/'[^']*'|"[^"]*"|#[^\n]*/g,'""')
  const variables=new Map<string,number>()
  if(/\bt\d+\b|\bselect\s+.+from\b/i.test(text))throw Error('Wrong engine. Use Python rows.')
  if(/\bprev\b/.test(text)&&!prior)throw Error('Invalid schema reference.')
  for(const m of text.matchAll(/\b(tables|steps)\b\s*(?:\[\s*(\d+)\s*\])?/g)){
    if(!m[2]||!(m[1]==='tables'?widths:steps)[+m[2]])throw Error('Invalid schema reference.')
  }
  for(const m of text.matchAll(/\bfor\s+(\w+)\s+in\s+(rows|prev|tables|steps)\b(?:\s*\[\s*(\d+)\s*\])?/g)){
    const width=m[2]==='rows'?widths[0]:m[2]==='prev'?prior:(m[2]==='tables'?widths:steps)[+m[3]]
    if(width)variables.set(m[1],Math.min(variables.get(m[1])??width,width))
  }
  for(const m of text.matchAll(/\b(\w+)\s*\[\s*([^\[\]]+)\s*\]/g)){
    const width=variables.get(m[1])
    if(width!==undefined&&(!/^\d+$/.test(m[2].trim())||+m[2]>=width))throw Error('Invalid schema reference.')
  }
  for(const m of text.matchAll(/\b((?:rows|prev)\b|(?:tables|steps)\s*\[\s*\d+\s*\])\s*\[[^\[\]]+\]\s*\[([^\[\]]+)\]/g)){
    const width=m[1]==='rows'?widths[0]:m[1]==='prev'?prior:(m[1].startsWith('tables')?widths:steps)[Number(m[1].match(/\d+/)?.[0])]
    if(!width||!/^\d+$/.test(m[2].trim())||+m[2]>=width)throw Error('Invalid schema reference.')
  }
}
export function pythonPair(a:string,b:string){
  const expression=(s:string)=>{
    const names=new Map<string,string>()
    let x=s.trim().replace(/^result\s*=\s*/,'').replace(/'[^']*'|"[^"]*"|#[^\n]*|\s+|[a-zA-Z]\w*/g,t=>{
      if(/^['"]/.test(t))return t
      if(/^[#\s]/.test(t))return ''
      if(reserved.has(t)||functions.has(t)||['rows','tables','steps','prev','result'].includes(t))return t
      if(!names.has(t))names.set(t,'$'+names.size)
      return names.get(t)!
    })
    while(x.startsWith('[')&&x.endsWith(']'))x=x.slice(1,-1)
    return x.replace(/^(sum|min|max)\(\[(.+)\]\)$/,'$1($2)')
  }
  // Inline simple aliases for comparison only, never for execution.
  function metrics(source:string){
    const vars=new Map<string,string>()
    for(const line of source.trim().split('\n')){
      const match=/^(\w+)\s*=\s*(.+)$/.exec(line)
      if(!match)return []
      let budget=12000
      const rhs=match[2].replace(/'[^']*'|"[^"]*"|\b\w+\b/g,x=>{
        const token=vars.get(x)??x
        if((budget-=token.length)<0)throw Error('Reduce Python expression size.')
        return token
      })
      if(rhs.length>12000)return []
      if(match[1]==='result'){
        const fields=/^\[\[(.*)\]\]$/.exec(rhs)?.[1].split(/,\s*/)
        return fields?.map(expression)??[]
      }
      vars.set(match[1],rhs)
    }
    return []
  }
  const left=metrics(a),right=metrics(b)
  if(left.length&&left.length===right.length&&left.some((x,i)=>x===right[i]&&/^(sum|len|min|max)\(/.test(x)))
    throw Error('Use independent Python calculations for each aggregate metric.')
  if(expression(a)===expression(b))throw Error('Use independent Python calculations.')
}

// Only replace a repeated, single-field sum. Revalidate and record the
// actual accumulator program. Never rewrite arbitrary Python or predicates.
export function accumulator(source:string){
  const m=/^result\s*=\s*\[\[sum\(\[([a-zA-Z]\w*)\[(\d+)\] for \1 in (rows|tables\[\d+\]|steps\[\d+\])(?: if (.+?))?\]\)\]\]$/.exec(source.trim())
  if(!m||['rows','tables','steps','prev','result','subtotal'].includes(m[1]))return
  const [,v,i,table,condition]=m
  if(condition&&!condition.split(' and ').every(t=>new RegExp('^'+v+'\\[\\d+\\] *(?:==|>=?|<=?) *(?:-?\\d+(?:\\.\\d+)?|\'[^\']*\'|"[^"]*")$').test(t)))return
  return 'subtotal = 0\nfor '+v+' in '+table+':\n    '+(condition?'if '+condition+':\n        ':'')+
    'subtotal += '+v+'['+i+']\nresult = [[subtotal]]'
}
export function sqlSchema(code:string,tables:number,steps:number,prior:boolean){
  const shape=code.replace(/'(?:''|[^'])*'/g,"''")
  if(/[?@$:]|(?:\bwith|,)\s*(?:t\d+|s\d+|prev)\s*(?:\([^)]*\)\s*)?as\s*\(/i.test(shape.replace(/["\x60\[\]]/g,'')))throw Error('Invalid schema reference.')
  if(/\b(year|month|day|datepart|extract)\s*\(/i.test(shape))throw Error('Unsupported date function.')
  if(/\bprev\b/i.test(shape)&&!prior)throw Error('Invalid schema reference.')
  for(const m of shape.matchAll(/\b([ts])(\d+)\b/gi)){
    if(+m[2]>=(m[1].toLowerCase()==='t'?tables:steps))throw Error('Invalid schema reference.')
  }
}
