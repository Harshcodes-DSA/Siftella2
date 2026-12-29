import {useEffect,useState} from 'react'
import {History,LayoutDashboard,Check,Code2,Pause,Play,Square,Table2,X} from 'lucide-react'
import {Results} from "./Results"
import {type Run} from './run'
import {CodeViewer} from './CodeViewer'
import './live.css'

const tabs=[['Results',Table2],['Overview',LayoutDashboard],['Code',Code2],['Activity',History]] as const
export function LiveAnalysis({run:r,question,pause,stop,close,edit}:{run:Run,question:string,pause:()=>void,stop:()=>void,close:()=>void,edit:()=>void}){
  const [view,setView]=useState<string>('Code')
  const [step,select]=useState<number>()
  useEffect(()=>{if(r.done)setView(r.error||!r.results.length?'Activity':'Results')},[r.done])
  useEffect(()=>{if(!r.results.length){setView('Code');select(undefined)}},[r.results.length])
  const current=step===undefined?undefined:r.results[step]
  const source=current??(r.done&&!r.error?r.results.at(-1):undefined)??r
  return <section className="live" aria-label="Live analysis">
    <div className="live-head">
      <h2>Live <em>workspace</em></h2>
      {!r.done?<><button onClick={pause}>{r.paused?<><Play/>Resume</>:<><Pause/>Pause</>}</button><button onClick={stop}><Square/>Stop</button></>:
        <><button onClick={edit}>Edit question</button><button onClick={close} aria-label="Close analysis"><X/></button></>}
    </div>
    <div className="live-grid">
      <aside>
        <div className="live-label">Your question</div>
        <p>{question}</p>
        {!!r.prior?.length&&<details className="run-context">
          <summary>Previous questions ({r.prior.length})</summary>
          {r.prior.map((q,i)=><p key={i}>{q}</p>)}
        </details>}
        {!!r.matches?.length&&<details className="run-context">
          <summary>Possible file matches ({r.matches.length})</summary>
          {r.matches.map(m=><p key={m.keys}><b>{m.keys}</b><br/>{m.details}{m.risk&&<strong> · Repeated keys can inflate totals.</strong>}</p>)}
        </details>}
        <strong role="status">{r.paused?'Paused · current operation may finish':r.status}</strong>
        <progress max={r.tasks.length||1} value={r.results.length}/>
        <div className="live-label">Analysis steps</div>
        <ol>{r.tasks.map((task,i)=><li key={i}>
          <button disabled={!r.results[i]} aria-pressed={step===i} onClick={()=>{select(i)}}>
            {r.results[i]&&r.results[i].evidence!=='incomplete'?<Check/>:i+1} {task}</button></li>)}</ol>
        {r.error&&<p role="alert">{r.error}</p>}
      </aside>
      <div className="live-panel">
        <div className="live-tabs">
          {tabs.map(([title,Icon])=><button key={title} aria-pressed={view===title}
            disabled={!r.results.length&&(title==='Overview'||title==='Results')}
            onClick={()=>{setView(title);if(title==='Results')select(undefined)}}><Icon/>{title}</button>)}
          {view==='Code'&&r.results.length>1&&<span className="step-note">Step {(step??r.results.length-1)+1} of {r.results.length}</span>}
          {step!==undefined&&view!=='Activity'&&<button onClick={()=>select(undefined)}>All steps</button>}
        </div>
        {view==='Code'&&<CodeViewer key={step??'latest'} execution={source.execution} draft={r.draft} done={r.done}/>}
        {(view==='Results'||view==='Overview')&&!!r.results.length&&<Results results={current?[current]:r.results} overview={view==='Overview'}/>}
        {view==='Activity'&&<ol className="run-timeline" aria-label="Execution timeline">
          {r.logs.map((line,i)=><li key={i}><span>{String(i+1).padStart(2,'0')}</span>{line}</li>)}
        </ol>}
        {view==='Activity'&&r.diagnostics?.length?<details className="live-log diagnostics">
          <summary>Local diagnostics · {r.diagnostics.length} rejected attempts</summary>
          {r.diagnostics.map((d,i)=><div key={i}><strong>{i+1}. {d.state}</strong><p>{d.reason}</p>
            <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{d.script}</pre></div>)}
        </details>:null}
        <details className="live-log"  hidden={view!=='Activity'}><summary>Technical log · {r.logs.length} events</summary>
          <div>{r.logs.map((line,i)=><p key={i}>{String(i+1).padStart(2,'0')}　{r.elapsed?.[i]!=null&&('+'+r.elapsed[i]+' ms · ')}{line}</p>)}
          {r.error&&<p>{r.error}</p>}</div>
        </details>
      </div>
    </div>
  </section>
}
