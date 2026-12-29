import {useEffect,useState} from 'react'
import {Check,Copy,FileCode2,Maximize2,Minimize2,ShieldCheck} from 'lucide-react'
import type {Execution} from './run'

const sqlWords=new Set('SELECT FROM AS ON JOIN INNER LEFT RIGHT OUTER FULL CROSS WHERE GROUP ORDER BY ASC DESC HAVING LIMIT OFFSET UNION ALL DISTINCT WITH CASE WHEN THEN ELSE END AND OR NOT IS NULL IN BETWEEN LIKE OVER PARTITION ROWS'.split(' '))
const pyWords=new Set('import from def return for in if elif else and or is not True False None break continue pass while as'.split(' '))

// Render tokens as text nodes. Neither source text nor model output becomes HTML.
function highlight(line:string,sql:boolean){
  const tokens=sql?/('(?:''|[^'])*'|"(?:""|[^"])*"|--.*|\b\d+(?:\.\d+)?\b|[\w]+|[+*=<>!\/%-]+)/g:
    /('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|#.*|\b\d+(?:\.\d+)?\b|[\w]+|[+*=<>!\/%-]+)/g
  const parts=line.split(tokens)
  return parts.map((part,i)=>{
    if(i%2===0)return part
    const kind=/^['"]/.test(part)?'string':/^(#|--)/.test(part)?'comment':
      (sql?sqlWords.has(part.toUpperCase()):pyWords.has(part))?'keyword':
      /^\d/.test(part)?'number':/^\s*\(/.test(parts[i+1])?'function':/^\w/.test(part)?'name':'operator'
    return <span key={i} className={'syntax-'+kind}>{part}</span>
  })
}

function Script({text,sql}:{text:string,sql:boolean}){
  const [expanded,expand]=useState(false)
  const [feedback,setFeedback]=useState('')
  useEffect(()=>{
    if(!feedback)return
    const timeout=setTimeout(()=>setFeedback(''),2600)
    return ()=>clearTimeout(timeout)
  },[feedback])
  const lines=text.split(/\r?\n/)
  const long=lines.length>12
  async function copy(){
    try{await navigator.clipboard.writeText(text);setFeedback('Copied')}
    catch{setFeedback('Clipboard unavailable. Select the code to copy.')}
  }
  return <>
    <div className="editor-tools">
      <span>{sql?'SQL · SQLite':'Python · MicroPython'} · {lines.length} {lines.length===1?'line':'lines'}</span>
      <button type="button" onClick={copy}>{feedback==='Copied'?<Check/>:<Copy/>}{feedback==='Copied'?'Copied':'Copy Code'}</button>
    </div>
    {feedback&&<span className="copy-note" aria-live="polite">{feedback}</span>}
    <pre className="editor-source"><code>{lines.slice(0,expanded?undefined:12).map((line,i)=>
      <span key={i} className="editor-line" data-line={i+1}>{highlight(line,sql)}{i<lines.length-1?'\n':''}</span>)}</code></pre>
    {long&&<button type="button" className="editor-more" aria-expanded={expanded} onClick={()=>expand(!expanded)}>
      {expanded?<Minimize2/>:<Maximize2/>}{expanded?'Collapse':'Expand'} code
    </button>}
  </>
}

export function CodeViewer({execution,draft,done}:{execution?:Execution,draft?:string,done:boolean}){
  const [verify,setVerify]=useState(false)
  const sql=execution?.language==='SQL'
  const ext=sql?'sql':'py'
  const text=verify?execution?.verification:execution?.analysis
  return <section className="live-code" aria-label="Code viewer">
    <div className="editor-tabs" role="group" aria-label="Code selection">
      {[false,true].map(v=><button key={String(v)} type="button" aria-pressed={v===verify} onClick={()=>setVerify(v)}
        aria-label={v?'Verification Code':'Analysis Code'}>
        {v?<ShieldCheck/>:<FileCode2/>}<span>{v?'Verification Code':'Analysis Code'}
        {execution&&(!v||execution.verification)&&<small>{v?'verify':'analysis'}.{ext}</small>}</span>
      </button>)}
    </div>
    {text?<Script key={String(verify)+text} text={text} sql={sql}/>:
      !verify&&draft&&!done?<div className="editor-message"><b>Model output · draft</b><pre>{draft}</pre></div>:
      <p className="editor-message">{verify&&execution?.guided?
        'Siftella checks the cleaned rows directly. Guided analysis runs no separate verification script.':
        done?'No '+(verify?'verification':'analysis')+' script ran for this step.':'Waiting for '+(verify?'verification':'analysis')+' code to run…'}</p>}
  </section>
}
