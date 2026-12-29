import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft, ChevronRight, Download, FileText, RotateCcw, ShieldCheck, SlidersHorizontal, Sparkles,
} from 'lucide-react'
import { fileSize, type Dataset, type Table } from '../imports/data'
import { defaults, exportCleaned, steps, type Options, type Result, type Settings, type Step } from '../cleaning/clean'
import {inspect} from '../imports/schema'
import {LargePreview,Overview} from './Inspection'
import Cleaner from '../cleaning/clean.worker?worker&inline'

const pageSize = 10
const views = ['Original','Cleaned','Compare','Columns'] as const
type View = typeof views[number]

const descriptions:Record<Step,string> = {
  trim: 'Remove spaces and line breaks at either end of a value.',
  dates: 'Use YYYY-MM-DD for clear calendar dates. Ambiguous dates stay unchanged.',
  amounts: 'Remove currency symbols and thousands separators from recognized amounts. No currency conversion.',
  empty: 'Remove rows with no values before filling missing cells.',
  duplicates: 'Keep the first copy of each identical row after other steps.',
  fill: 'Replace blank and null cells outside identifier columns.',
}

export function useClean(table:Table, options:Options) {
  const [output,setOutput] = useState<{options:Options,result?:Result}>()
  useEffect(() => {
    let worker:Worker | undefined
    const failed = () => setOutput({options})
    try {
      worker = new Cleaner()
      worker.onmessage = event => {
        setOutput({options,result:event.data})
        worker?.terminate()
      }
      worker.onerror = failed
      worker.onmessageerror = failed
      worker.postMessage({table,options})
    } catch { failed() }
    return () => worker?.terminate()
  },[table,options])
  return output?.options === options ? output : undefined
}

function Workbench({duplicates,data,table,settings,view,setView,selectors}:{
  duplicates:boolean,data:Dataset,table:Table,settings:Settings,view:View,setView:(next:View)=>void,selectors:React.ReactNode
}) {
  const [options, setOptions] = useState(() => {
    const saved = settings.get(table) ?? defaults(table)
    return duplicates ? {...saved, trim:false, dates:false, amounts:false, fill:false, empty:false, duplicates:true} : saved
  })
  const info=useMemo(()=>view==='Columns'?inspect(table,options.header):undefined,[view,table,options.header])
  const [matchesOnly,setMatchesOnly] = useState(duplicates)
  const [only,setOnly] = useState(false)
  const [page,setPage] = useState(0)
  const [expanded,setExpanded] = useState(false)
  const [replacement,setReplacement] = useState(options.replacement)
  const [downloadError,setDownloadError] = useState(false)
  const original = useRef<HTMLDivElement>(null)
  const cleaned = useRef<HTMLDivElement>(null)
  const output = useClean(table,options)
  const result = output?.result
  const offset = options.header ? 1 : 0
  const total = table.rows.length - offset
  const labels = table.keys ?? (options.header ? table.rows[0] : [])
  const columns = Array.from({length:table.columns},(_,i)=>i)
  const start = page * pageSize
  const indexes = useMemo(() => {
    if (matchesOnly && result) {
      const groups = new Map<number,number[]>()
      for (const [repeat,first] of result.matches) {
        if (!groups.has(first)) groups.set(first,[first])
        if (view !== 'Cleaned') groups.get(first)!.push(repeat)
      }
      return Array.from(groups.values()).flat()
    }
    const rows:number[] = []
    for (let i=offset; i<table.rows.length; i++) {
      const change = result?.changes.get(i)
      if (only && !change) continue
      if (view === 'Cleaned' && typeof change === 'string') continue
      rows.push(i)
    }
    return rows
  },[table,offset,result,view,only,matchesOnly])
  const visible = indexes.slice(start,start+pageSize)
  const changed = result?.cells ?? 0
  const shownRows = (count:number) => count.toLocaleString() + (count===1 ? " row" : " rows")
  const removed = result?.removed ?? 0
  const pendingValue = options.fill && replacement !== options.replacement

  function changeView(next:View) {
    setPage(0)
    setView(next)
  }
  function update(next:Options, show=true) {
    if (!duplicates) settings.set(table,next)
    if (!next.duplicates) setMatchesOnly(false)
    setOptions(next)
    setPage(0)
    if (show && view === 'Original') setView('Compare')
  }

  function download() {
    if (!result) return
    try {
      const link = document.createElement('a')
      const sheet = data.tables.length > 1 ? '-' + table.name : ''
      link.download = (data.name.replace(/\.[^.]+$/, '') + sheet + '-cleaned.' + (result.lossless?'json':'csv')).replace(/[\\/:*?"<>|]/g,'_')
      link.href = URL.createObjectURL(exportCleaned(table,options,result))
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      setDownloadError(false)
    } catch { setDownloadError(true) }
  }

  function grid(isClean:boolean) {
    const label = isClean ? 'Cleaned' : 'Original'
    const other = isClean ? original : cleaned
    return <div className="data-grid">
      <h3>{isClean ? <Sparkles size={19}/> : <FileText size={18}/>}{label}
        <small>{shownRows(total - (isClean ? removed : 0))} · {table.columns} {table.columns === 1 ? 'column' : 'columns'}</small>
      </h3>
      <div className="table-scroll" tabIndex={0} key={[page,view,only,offset].join('-')}
        ref={isClean ? cleaned : original} onScroll={event=>{
          if (!other.current) return
          const {scrollTop,scrollLeft} = event.currentTarget
          if (other.current.scrollTop !== scrollTop) other.current.scrollTop = scrollTop
          if (other.current.scrollLeft !== scrollLeft) other.current.scrollLeft = scrollLeft
        }}>
        <table aria-label={label + " data"} style={view==="Compare" ? {minWidth: `calc(var(--row-col) + ${table.columns} * var(--data-col))`} : undefined}>
          <thead><tr><th scope="col" title="Source row">#</th>{columns.map(i =>
            <th key={i} scope="col" title={labels[i] ?? ''}>{labels[i] || 'Column ' + (i + 1)}</th>)}</tr></thead>
          <tbody>{visible.map(i => {
            const source = table.rows[i]
            const diff = result?.changes.get(i)
            const row = isClean && Array.isArray(diff) ? diff : source
            const removedRow = typeof diff === 'string'
            return <tr key={i} data-repeat={duplicates && diff==='Duplicate'} data-removed={removedRow && isClean}>
              <th scope="row">{i-offset+1}</th>
              {isClean && removedRow ? <td colSpan={table.columns}>Removed · {diff}{duplicates && diff==='Duplicate' && result && ' of row ' + (result.matches.get(i)!-offset+1)}</td> :
                columns.map(c => {
                  const cell = row[c] === undefined ? '' : row[c]
                  const prev = source[c] === undefined ? '' : source[c]
                  const edited = cell !== prev
                  return <td key={c} style={{whiteSpace:"pre-wrap"}} data-edited={edited} title={edited ? 'Previously “' + prev + '”' : String(cell)}>
                    {cell === null ? <i>null</i> : cell || (edited ? '∅' : '')}
                  </td>
                })}
            </tr>
          })}</tbody>
        </table>
        {!visible.length && <div className="empty-grid">{matchesOnly ? 'No duplicate rows found.' : only ? 'No changed rows in this view.' : 'No rows to show.'}</div>}
      </div>
    </div>
  }

  return <>
    <div className="data-heading">
      <h2 id="dialog-title">Data <em>preview</em></h2>
      <button className="export-cleaned" disabled={pendingValue || !result || !total || removed===total}
        title="Download all cleaned rows from this sheet" onClick={download}><Download size={18}/>Export cleaned</button>
    </div>
    {result?.lossless && <p>Export uses JSON to preserve null or formula-like identifiers.</p>}
    {downloadError && <div role="alert">The export could not be created. Try a smaller sheet.</div>}
    <div className="workbench">
      <aside className="steps" data-expanded={expanded}>
        <div className="steps-title"><SlidersHorizontal size={17}/>Cleaning steps</div>
        <button className="steps-toggle" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
          <SlidersHorizontal size={16}/>Cleaning steps<ChevronRight size={16}/>
        </button>
        <div className="step-options">
          {(Object.keys(steps) as Step[]).map(key => <div key={key}>
            <label title={descriptions[key]}>
              <input type="checkbox" checked={options[key]} onChange={e=>{
                if (key === 'fill') setReplacement(options.replacement)
                update({...options,[key]:e.target.checked})
              }}/>
              {steps[key]}<span>{options[key] ? result?.counts[key]?.toLocaleString() ?? '…' : '–'}</span>
            </label>
            {key==='fill' && options.fill && <form className="fill-value" onSubmit={e=>{
              e.preventDefault()
              if (replacement.trim()) update({...options,replacement})
            }}>
              <input aria-label="Replacement value" maxLength={120} value={replacement}
                onChange={e=>setReplacement(e.target.value)}/>
              <button disabled={!replacement.trim() || replacement===options.replacement}>Set</button>
            </form>}
          </div>)}
          {pendingValue && <div className="fill-hint">Enter a value and select Set to update the preview and export.</div>}
          <div className="step-actions">
            <button onClick={()=>{
              const next = defaults(table)
              setReplacement(next.replacement)
              update(next,false)
              setOnly(false)
            }}><RotateCcw size={14}/>Reset defaults</button>
          </div>
          <div className="safe-note"><ShieldCheck size={18}/>Your original file stays unchanged.</div>
        </div>
      </aside>
      <div className="data-main">
        <div className="data-tools">
          {selectors}
          <div className="views" role="group" aria-label="Data view">
            {views.map(item=><button key={item} aria-pressed={item===view} onClick={()=>changeView(item)}>{item}</button>)}
          </div>
        </div>
        <div className="data-details">
          <span>{data.source ? fileSize(data.source.size) : 'Example data'} · Local only</span>
          {!table.keys && <label><input type="checkbox" checked={options.header}
            onChange={e=>update({...options,header:e.target.checked},false)}/>First row as headers</label>}
        </div>
        {info?<Overview info={info}/>:<>
        {duplicates && options.duplicates && <div className="duplicate-status">
          <strong aria-live="polite">{result ? result.matches.size.toLocaleString() + (result.matches.size===1 ? ' duplicate row' : ' duplicate rows') : 'Checking rows…'}</strong>
          <button onClick={()=>{setPage(0); setOnly(false); setMatchesOnly(!matchesOnly)}}>{matchesOnly?'Show all rows':'Show matches'}</button>
        </div>}
        {!output && view !== 'Original' ? <div className="empty-grid">Cleaning locally…</div> :
        !result && output && view !== 'Original' ? <div role="alert">Cleaning failed. Reopen the file or try a smaller sheet.</div> :
        <div className="data-grids" data-compare={view==='Compare'}>
          {view!=='Cleaned' && grid(false)}
          {view!=='Original' && grid(true)}
        </div>}
        <div className="change-summary">
          <strong aria-live="polite">{result ? changed.toLocaleString() + (changed===1 ? ' changed cell' : ' changed cells') +
            (removed ? ' · ' + shownRows(removed) + ' removed' : '') : output ? 'Cleaning unavailable' : 'Checking…'}</strong>
          <label><input type="checkbox" role="switch" checked={only} disabled={!result}
            onChange={e=>{setPage(0);setMatchesOnly(false);setOnly(e.target.checked)}}/>Changes only</label>
        </div>
        <div className="file-pages">
          <span>Rows {indexes.length ? start+1 : 0}–{start+visible.length} of {indexes.length.toLocaleString()}</span>
          <button disabled={!page} aria-label="Previous rows" onClick={()=>setPage(page-1)}><ChevronLeft/></button>
          <button disabled={!result || start+pageSize>=indexes.length} aria-label="Next rows" onClick={()=>setPage(page+1)}><ChevronRight/></button>
        </div>
        </>}
      </div>
    </div>
  </>
}

export function FilePreview({files,initial,settings,compare,duplicates,columns}: {
  columns:boolean
  files:Dataset[],initial:string,settings:Settings,compare:boolean,duplicates:boolean
}) {
  const [view,setView] = useState<View>(columns?'Columns':compare?'Compare':'Original')
  const [name,setName] = useState(initial)
  const [sheet,setSheet] = useState(0)
  const data = files.find(file=>file.name===name) ?? files[0]
  const table = data.tables[sheet] ?? data.tables[0]
  const selectors = <div className="file-selectors">
    <select aria-label="File" value={data.name} onChange={e=>{setName(e.target.value);setSheet(0)}}>
      {files.map(file=><option key={file.name}>{file.name}</option>)}
    </select>
    {/\.xlsx?$/i.test(data.name) && <select aria-label="Sheet" value={sheet} onChange={e=>setSheet(+e.target.value)}>
      {data.tables.map((item,i)=><option key={i} value={i}>{item.name}</option>)}
    </select>}
  </div>
  if(table.paged) return <LargePreview columns={columns} key={name} table={table} selectors={selectors} duplicates={duplicates}/>
  return <Workbench duplicates={duplicates} key={JSON.stringify([data.name,sheet])} data={data} table={table}
    settings={settings} view={view} setView={setView} selectors={selectors}/>
}
