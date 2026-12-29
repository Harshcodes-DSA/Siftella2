import {useMemo,useState} from 'react'
import {defaults,type Settings} from '../cleaning/clean'
import type {Dataset,Table} from '../imports/data'
import {useClean} from './FilePreview'
import {numberOf,profile,summaryValues} from '../cleaning/profile'
import './quick.css'

const titles = {summary:'Data summary',trends:'Compare trends',chart:'Build a chart'}
export type Action = keyof typeof titles
const fmt = (n:number|null)=>n===null?'—':n.toLocaleString('en-US',{maximumFractionDigits:4})
function Results({action,info}:{action:Action,info:ReturnType<typeof profile>}){
  const {rows,columns}=info
  const numbers=columns.filter(c=>c.numeric)
  const time=columns.find(c=>!c.identifier&&/date|month|year|time|week|quarter/i.test(c.name))
  const measure=numbers.find(c=>/sales|amount|revenue|price|cost/i.test(c.name))??numbers[0]
  const [group,setGroup]=useState(time?.i??columns.find(c=>!c.numeric && !/^id$/i.test(c.name))?.i??-1)
  const [metric,setMetric]=useState(measure?.i??-1)
  const [line,setLine]=useState(action==='trends')
  const [page,setPage]=useState(0)
  const groups=useMemo(()=>{
    if(action==='summary')return []
    const sums=new Map<string|null,number>()
    rows.forEach((row,i)=>{
      const key=group<0?String(i+1):row[group]??null
      const n=metric<0?1:numberOf(row[metric])
      if(n!==null)sums.set(key,(sums.get(key)??0)+n)
    })
    const list=Array.from(sums,([key,value])=>({key:key===null?'(Null)':key||'(Blank)',value}))
    if(list.every(d=>/^\d{4}(-\d\d(-\d\d)?)?$/.test(d.key)))list.sort((a,b)=>a.key.localeCompare(b.key))
    return list
  },[rows,group,metric,action])
  if(!rows.length)return <p>No rows remain. Check the sheet’s cleaning settings in Data.</p>
  if(action==='summary')return <>
    <div className="quick-stat">{rows.length.toLocaleString()} rows · {columns.length} columns · {columns.reduce((s,c)=>s+c.missing,0)} missing values</div>
    <div className="table-scroll"><table aria-label="Column summary"><thead><tr>
      {['Column','Missing','Sum','Average','Min','Max'].map(h=><th key={h}>{h}</th>)}
    </tr></thead><tbody>{columns.map(c=><tr key={c.i}><th scope="row">{c.name}</th><td>{c.missing}</td>
      {summaryValues(c,fmt).map((v,i)=><td key={i}>{v}</td>)}
    </tr>)}</tbody></table></div>
  </>
  const start=page*10, points=groups.slice(start,start+10)
  const last=groups.at(-1), first=groups[0]
  const low=Math.min(0,...points.map(p=>p.value)), high=Math.max(0,...points.map(p=>p.value))
  const y=(v:number)=>190-165*(v-low)/(high-low||1)
  const labelLength=Math.floor(70/points.length)
  const x=(i:number)=>85+(i+.5)*580/points.length
  return <>
    <div className="quick-controls">
      <label>Group by<select value={group} onChange={e=>{setGroup(+e.target.value);setPage(0)}}>
        <option value={-1}>Row number</option>{columns.map(c=><option key={c.i} value={c.i}>{c.name}</option>)}
      </select></label>
      <label>Measure<select value={metric} onChange={e=>{setMetric(+e.target.value);setPage(0)}}>
        <option value={-1}>Row count</option>{numbers.map(c=><option key={c.i} value={c.i}>Sum of {c.name}</option>)}
      </select></label>
      <div className="views">{['Bar','Line'].map((v,i)=><button key={v} aria-pressed={line===!!i} onClick={()=>setLine(!!i)}>{v}</button>)}</div>
    </div>
    {columns[metric]?.precisionRisk&&<p>Approximate chart values. Use Analyze for exact sums.</p>}
    {action==='trends' && first && last && <div className="quick-stat">{first.key} ({fmt(first.value)}) → {last.key} ({fmt(last.value)}) · Change {fmt(last.value-first.value)}</div>}
    <div className="plot"><svg viewBox="0 0 680 235" role="img" aria-label={line?'Line chart':'Bar chart'}>
      {[0,.25,.5,.75,1].map(t=>{
        const value=low+t*(high-low||1)
        return <g key={t}><path d={'M85 '+y(value)+'H665'} stroke="#11111120"/><text x="77" y={y(value)+4} textAnchor="end">{value.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:2})}</text></g>
      })}
      <path d={'M85 '+y(0)+'H665'} stroke="currentColor"/>
      {line && <polyline fill="none" stroke="#D9541E" strokeWidth="3" points={points.map((p,i)=>[x(i),y(p.value)].join(',')).join(' ')}/>}
      {points.map((p,i)=>{
        const width=Math.min(50,350/points.length)
        return <g key={i}><title>{p.key} · {fmt(p.value)}</title>
          {line?<circle cx={x(i)} cy={y(p.value)} r="5" fill="#D9541E"/>:
          <rect x={x(i)-width/2} width={width} y={Math.min(y(p.value),y(0))} height={Math.abs(y(p.value)-y(0))} fill="#D9541E" rx="3"/>}
          <text x={x(i)} y="214" textAnchor="middle">{p.key.length>labelLength?p.key.slice(0,labelLength-1)+'…':p.key}</text>
        </g>
      })}
    </svg></div>
    <div className="file-pages"><span>{start+1}–{start+points.length} of {groups.length} groups</span>
      <button disabled={!page} onClick={()=>setPage(page-1)}>Previous</button><button disabled={start+10>=groups.length} onClick={()=>setPage(page+1)}>Next</button></div>
    <div className="table-scroll"><table aria-label="Grouped values"><thead><tr><th>{columns[group]?.name??'Row'}</th><th>{columns[metric]?.name??'Count'}</th>{action==='trends'&&<th>Change</th>}</tr></thead>
      <tbody>{points.map((p,i)=><tr key={i}><td>{p.key}</td><td>{fmt(p.value)}</td>{action==='trends'&&<td>{fmt(start+i?p.value-groups[start+i-1].value:null)}</td>}</tr>)}</tbody></table></div>
  </>
}

function Sheet({action,table,settings}:{action:Action,table:Table,settings:Settings}){
  const options=useMemo(()=>settings.get(table)??defaults(table),[settings,table])
  const output=useClean(table,options)
  const info=useMemo(()=>output?.result && profile(table,options.header,output.result),[table,options,output])
  return info?<Results info={info} action={action}/>:<p>{output?'Unable to read this sheet.':'Preparing local results…'}</p>
}

export function QuickResults({action,files,selected,settings}:{action:Action,files:Dataset[],selected:string,settings:Settings}){
  const [name,setName]=useState(selected)
  const [sheet,setSheet]=useState(0)
  const file=files.find(f=>f.name===name)??files[0]
  return <>
    <h2 id="dialog-title">{titles[action]}</h2>
    <div className="file-selectors">
      <select aria-label="File" value={file.name} onChange={e=>{setName(e.target.value);setSheet(0)}}>{files.map(f=><option key={f.name}>{f.name}</option>)}</select>
      {file.tables.length>1&&<select aria-label="Sheet" value={sheet} onChange={e=>setSheet(+e.target.value)}>{file.tables.map((t,i)=><option key={i} value={i}>{t.name}</option>)}</select>}
      <small>{file.source?'Cleaned data':'Example data'} · Local only</small>
    </div>
    {file.tables[sheet].paged?<p>Large file · Use Data to inspect all rows and column types.</p>:<Sheet key={JSON.stringify([file.name,sheet])} action={action} table={file.tables[sheet]} settings={settings}/>}
  </>
}
