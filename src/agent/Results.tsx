import {ShieldCheck,Info} from 'lucide-react'
import {verdict,type Result} from './run'
import type {Cell} from './custom'

const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:5})
const display=(x:Cell)=>typeof x==='number'?(x!==0&&Math.abs(x)<0.00001?String(x):number.format(x)):x??'—'
function headers(r:Result,rows:Cell[][]){
  if(r.labels)return r.labels
  return rows[0].map((_,i)=>{
    const alias=r.headers?.[i]
    if(alias&&!/^(?:result|value|column ?\d+|c\d+|.*\(.*)$/i.test(alias))return alias.replaceAll('_',' ')
    if(rows[0].length===1)return 'Calculated value'
    const numeric=rows.some(row=>typeof row[i]==='number')&&rows.every(row=>row[i]==null||typeof row[i]==='number')
    return (numeric?'Measure ':'Field ')+(i+1)
  })
}

function summarize(r:Result,labels:string[],rows:Cell[][]){
  if(r.evidence==='incomplete')return
  if(rows.length===1&&(!r.grouped||!r.output)){
    const i=r.output?0:1
    if(!r.exact&&typeof rows[0][i]!=='number'||r.output&&rows[0].length!==1)return
    const label=labels[i]+(r.grouped?' · '+display(rows[0][0]):'')
    return {cards:[[label,display(rows[0][i])]],text:label+' is '+display(rows[0][i])+'.'}
  }
  if(!r.labels||rows.length<2||!rows.every(row=>typeof row[1]==='number'))return
  const high=rows.reduce((best,row)=>Number(row[1])>Number(best[1])?row:best)
  const low=rows.reduce((best,row)=>Number(row[1])<Number(best[1])?row:best)
  const ties=rows.filter(row=>row[1]===high[1]).length
  const cards=[['Highest · '+display(high[0]),display(high[1])],['Lowest · '+display(low[0]),display(low[1])]]
  const total=rows.reduce((sum,row)=>sum+Number(row[1]),0)
  if(r.share&&rows.length===r.groups&&Number.isFinite(total))cards.unshift([labels[1],display(total)])
  const text=ties>1?ties+' groups share the highest value shown ('+display(high[1])+').':
    display(high[0])+' has the highest '+labels[1].toLowerCase()+' shown at '+display(high[1])+
    (r.share&&typeof high[2]==='number'?' ('+high[2].toFixed(2)+'% of the total)':'')+'.'
  const summary=cards.length===3?labels[1]+' across '+rows.length+' groups is '+display(total)+'. ':'' 
  return {cards,text,summary}
}

export function Results({results,overview}:{results:Result[],overview:boolean}){
  return <div className={overview?'run-overview':'live-results'}>{results.map((r,i)=>{
    const rows:Cell[][]=r.output??r.rows.map(([k,x,s])=>r.share?[k,x,s??null]:[k,x])
    const labels=headers(r,rows)
    const insight=summarize(r,labels,rows)
    const incomplete=r.evidence==='incomplete'
    const language=r.execution?.language??(r.sql?'SQL':'Python')
    const count=r.output?rows.length+(rows.length===1?' row':' rows'):r.grouped?rows.length+' of '+r.groups+' groups':'Single result'
    return <article key={i}>
      {overview?<h3>{r.name}</h3>:<>
        {insight&&<dl className="run-kpis">{insight.cards.map(([label,value],j)=>
          <div key={j}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        <div className="result-caption"><h3>{r.labels&&!r.output?r.grouped?labels[1]+' by '+labels[0]:labels[1]:r.name}</h3><span>{count}</span></div>
      </>}
      {insight&&<p className="run-insight">{overview&&'summary' in insight&&insight.summary}{insight.text}</p>}
      {r.breakdown&&<p className="result-scope">{r.breakdown.map((v,k)=>labels[k]+" · "+v).join(" / ")}</p>}
      {!overview&&<div className="result-table">
        <table><thead><tr>{labels.map((h,k)=><th scope="col" key={k}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((row,j)=><tr key={j}>{row.map((v,k)=>
          <td key={k}>{r.share&&k===2&&typeof v==='number'?<>
            {v>=0&&v<=100&&<span className="share-track"><i style={{width:v+'%'}}/></span>}{v.toFixed(2)}%
          </>:display(v)}</td>)}</tr>)}</tbody></table>
      </div>}
      {!r.output&&!overview&&<p className="result-scope">{r.name}</p>}
      <small className={incomplete?'pending-check':''}>{incomplete?<Info/>:<ShieldCheck/>}
        <span>{language} · {overview&&count+' · '}{r.output&&'Execution successful · Calculations agree · '}{verdict(r)}</span>
      </small>
      {incomplete&&<p className="review-note">{r.rewritten?'The repeated query was checked with alternate arithmetic on the same rows. ':''}{r.approximate?'Exact precision could not be established. Values may include rounding or cancellation errors.':'The checks could not establish that the calculation matches your question.'} This result is excluded from follow-up memory.</p>}
    </article>
  })}</div>
}
