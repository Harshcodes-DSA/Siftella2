import {LoaderCircle,Pencil,ShieldCheck,X} from 'lucide-react'
import type { useAnalyst } from '../ai/useAnalyst'
import './answer.css'

type Analyst=ReturnType<typeof useAnalyst>
export function LocalAnswer({turn,edit,clear,reset}:{
  turn:NonNullable<Analyst['turn']>,edit:()=>void,clear:()=>void,reset:()=>void
}) {
  const {answer,question,model} = turn
  return <section className="local-answer" aria-label="Local answer" aria-live="polite">
    <div className="answer-top">
      <span><ShieldCheck size={17}/>Local AI <b>·</b> <span title={model}>{model}</span></span>
      <button onClick={edit}>{answer?<><Pencil size={14}/>Edit question</>:'Cancel'}</button>
      {answer && <button onClick={clear} aria-label="Dismiss answer"><X size={19}/></button>}
    </div>
    <h2>{question}</h2>
    {!answer?<p className="thinking"><LoaderCircle className="reading" size={18}/>Analyzing locally…</p>:
      <div className="answer-body" key={question}>
        {!!turn.conversation?.length && <details>
          <summary>Previous questions ({turn.conversation.length})</summary>
          {turn.conversation.map((pair,i)=><article key={i}><strong>{pair.question}</strong><p>{pair.reply}</p></article>)}
        </details>}
        {answer.message && <p>{answer.message}</p>}
        {answer.findings.map((finding,i)=><article key={i}>
          <small>{finding.source} · {finding.rows.toLocaleString('en-US')} cleaned {finding.rows===1?'row':'rows'}{finding.filter && ' · '+finding.filter}</small>
          <h3>{finding.headline}</h3>
          {finding.detail && <p>{finding.detail}</p>}
          {finding.headers && <div className="answer-table">
            <table aria-label={finding.source+' results'}>
              <thead><tr>{finding.headers.map((h,j)=><th key={j}>{h}</th>)}</tr></thead>
              <tbody>{finding.values?.map((row,k)=><tr key={k}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody>
            </table>
          </div>}
          {finding.truncated && <small>Showing the first {finding.values?.length} results.</small>}
        </article>)}
      </div>}
    {answer && <div className="answer-bottom"><span>{turn.conversation?'Local model · Verify important answers':'Calculated on this device'}</span><button onClick={reset} title="Clear files and start over">New request</button></div>}
  </section>
}
