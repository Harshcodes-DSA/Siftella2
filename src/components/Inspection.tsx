import {useEffect,useState,type ReactNode} from 'react'
import {ChevronLeft,ChevronRight,Database,ShieldCheck} from 'lucide-react'
import {stores,hasBridge} from '../imports/bridge'
import type {Table} from '../imports/data'
import type {Inspection,PageRow} from '../imports/schema'
import './inspection.css'

const fmt=(n:number)=>n.toLocaleString('en-US')
export function Overview({info}:{info:Inspection}){
  const missing=info.missing.reduce((s,n)=>s+n,0)
  return <div className="overview">
    <div className="profile-stats">
      <div><small>Data rows</small><strong>{fmt(info.total)}</strong></div>
      <div><small>Columns</small><strong>{info.types.length}</strong></div>
      <div><small>Missing cells</small><strong>{fmt(missing)}</strong></div>
      <div><small>Duplicate rows</small><strong>{fmt(info.duplicates)}</strong></div>
    </div>
    <div className="table-scroll">
      <table aria-label="Detected columns"><thead><tr><th>#</th><th>Column</th><th>Detected type</th><th>Missing</th><th>Complete</th></tr></thead>
        <tbody>{info.types.map((type,i)=>{
          const filled=info.total?100-100*info.missing[i]/info.total:0
          return <tr key={i}><th scope="row">{i+1}</th><td>{info.labels[i]}</td>
            <td><span className="data-type">{type}</span></td><td>{fmt(info.missing[i])}</td>
            <td><span className="fill-rate"><span><i style={{width:filled+'%'}}/></span>{filled>99.99&&filled<100?'>99.99':filled>0&&filled<0.01?'<0.01':+filled.toFixed(2)}%</span></td>
          </tr>
        })}</tbody>
      </table>
    </div>
    <div className="inspection-note"><Database size={16}/>{info.engine==='Browser'&&hasBridge?'Browser fallback · Python unavailable':info.engine} · Original values · Duplicates count extra copies of nonblank rows.</div>
  </div>
}

export function LargePreview({table,selectors,duplicates,columns}:{columns:boolean,table:Table,selectors:ReactNode,duplicates:boolean}) {
  const info=table.inspection!
  const [mode,setMode]=useState(duplicates?'Duplicates':columns?'Columns':'Rows')
  const [offset,setOffset]=useState(0)
  const [rows,setRows]=useState<PageRow[]>()
  const [failed,setFailed]=useState(false)
  const repeated=mode==='Duplicates'
  const missing=info.missing.reduce((sum,n)=>sum+n,0)
  const total=repeated?info.duplicates:info.total
  const last=Math.max(1,Math.ceil(total/10))
  useEffect(()=>{
    if(mode==='Columns') return
    let cancelled=false
    setRows(undefined)
    setFailed(false)
    const pages=stores.get(table)
    if(!pages){setFailed(true);return}
    pages.page(offset,repeated).then(data=>{if(!cancelled)setRows(data)})
      .catch(()=>{if(!cancelled)setFailed(true)})
    return ()=>{cancelled=true}
  },[mode,offset,repeated,table])
  return <div className="large-preview">
    <div className="data-heading"><h2 id="dialog-title">Data <em>preview</em></h2></div>
    <div className="data-tools">{selectors}
      <div className="views">{['Rows','Columns','Duplicates'].map(name=>
        <button key={name} aria-pressed={mode===name} onClick={()=>{if(name!==mode){setRows(undefined);setMode(name);setOffset(0)}}}>{name}</button>)}</div>
    </div>
    <div className="data-details"><span>{fmt(info.total)} rows · {info.types.length} columns · {info.engine}</span>
      <span>{fmt(info.duplicates)} duplicate {info.duplicates===1?"row":"rows"} · {fmt(missing)} missing {missing===1?"cell":"cells"}</span></div>
    {mode==='Columns'?<Overview info={info}/>:<>
      <div className="data-grid">
        <div className="table-scroll" key={offset}>
          <table aria-label={repeated?'Duplicate rows':'Original data'}><thead><tr>
            <th>#</th>{repeated&&<th>Matches row</th>}{info.labels.map((label,i)=>
              <th key={i}>{label}<small>{info.types[i]}</small></th>)}
          </tr></thead><tbody>{rows?.map(r=><tr key={r.index}>
            <th scope="row">{fmt(r.index)}</th>{repeated&&<td>{r.first?fmt(r.first):"—"}</td>}
            {info.labels.map((_,i)=><td key={i}>{r.row[i]??''}</td>)}
          </tr>)}</tbody></table>
          {failed?<div role="alert" className="empty-grid">Unable to load this page. Remove and reopen the file.</div>:
            !rows?<div className="empty-grid">Reading locally…</div>:!rows.length&&<div className="empty-grid">No duplicate rows found.</div>}
        </div>
      </div>
      <div className="file-pages"><span>{fmt(total?offset+1:0)}–{fmt(Math.min(offset+10,total))} of {fmt(total)}</span>
        <button aria-label="Previous rows" disabled={!offset} onClick={()=>setOffset(offset-10)}><ChevronLeft/></button>
        <form key={offset} onSubmit={e=>{
          e.preventDefault()
          setOffset((Number(new FormData(e.currentTarget).get('page'))-1)*10)
        }}><label>Page <input aria-label="Page number" type="number" name="page" required min={1} max={last} defaultValue={offset/10+1}/></label>
          <button type="submit">Go</button></form>
        <button aria-label="Next rows" disabled={offset+10>=total} onClick={()=>setOffset(offset+10)}><ChevronRight/></button>
        <button disabled={offset/10+1===last} onClick={()=>setOffset((last-1)*10)}>Last</button>
      </div>
    </>}
    <div className="inspection-note"><ShieldCheck size={17}/>Large file · Read-only inspection across all rows. Open a smaller extract for cleaning, charts or questions.</div>
  </div>
}
