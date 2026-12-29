import {route} from './agent/intent'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import {
  ArrowUp, ChartPie, ChevronDown, CopyCheck, Inbox, LoaderCircle, Lock,
  Paperclip, TableProperties, TrendingUp, WandSparkles, X,
} from 'lucide-react'
import { SheetIcon, ColumnsIcon } from './components/FileIcons'
import { Button } from './components/ui'
import { DesktopSection } from './components/DesktopTour'
import { HomeHeader, HomeFooter } from './components/HomeNavigation'
import { HomeDialog, type Panel } from './components/HomeDialog'
import { extensions } from './imports/data'
import type { Settings } from './cleaning/clean'
import { useAnalyst } from './ai/useAnalyst'
import { LiveAnalysis } from './agent/LiveAnalysis'
import { LocalAnswer } from './components/LocalAnswer'
import { useImports } from './imports/useImports'

const samplePrompt = 'Compare sales and expenses by month.'

const suggestions = [
  {label:'Compare trends', icon:TrendingUp, action:'trends'},
  {label:'Find duplicates', icon:CopyCheck, action:'duplicates'},
  {label:'Summarize data', icon:TableProperties, action:'summary'},
  {label:'Build a chart', icon:ChartPie, action:'chart'},
] as const

function Intro() {
  return <div className="intro">
    <h1>Your private <em>analyst.
      <svg aria-hidden="true" viewBox="0 0 416 24" preserveAspectRatio="none">
        <path d="M6 18 Q244 -3 410 11" fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" />
      </svg>
    </em></h1>
    <p>Ask questions, find patterns, and build dashboards on your device.</p>
  </div>
}

export function Home() {
  const { files, queue, issues, progress, dispatch } = useImports()
  const pending = queue[0]
  const imported = !!files[0]?.source
  const [settings,setSettings] = useState<Settings>(()=>new WeakMap())
  const analyst = useAnalyst(files,settings)
  const [selected, selectFile] = useState('')
  const [draft, setPrompt] = useState<string | null>(null)
  const prompt = draft ?? (imported ? '' : samplePrompt)
  const attachments = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (imported && attachments.current) {
      attachments.current.scrollLeft = attachments.current.scrollWidth
    }
  }, [files, imported])
  const [language,setLanguage]=useState<'SQL'|'Python'>('SQL')
  const automatic=useRef(false)
  const [guided,setGuided]=useState(false)
  const selectedAI=analyst.modelSettings.gpu.ready||analyst.modelSettings.direct.active?analyst.modelSettings.model:analyst.modelSettings.prefs.model
  const canGenerate=!!selectedAI&&analyst.modelSettings.prefs.scope!=='none'
  const [mode, setMode] = useState<'Analyze' | 'Dashboard' | null>(null)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [enterSends, setEnterSends] = useState(true)
  const [notice, setNotice] = useState('')
  const [dragging, setDragging] = useState(false)
  const [pristine, setPristine] = useState(true)
  const picker = useRef<HTMLInputElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const dragDepth = useRef(0)

  // Never let a dropped file navigate the webview away from the app.
  useEffect(() => {
    function preventFileNavigation(event: globalThis.DragEvent) {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
    }
    window.addEventListener('dragover', preventFileNavigation)
    window.addEventListener('drop', preventFileNavigation)
    return () => {
      window.removeEventListener('dragover', preventFileNavigation)
      window.removeEventListener('drop', preventFileNavigation)
    }
  }, [])

  function attach(list: FileList) {
    if (!list.length) return
    // Snapshot before the input is cleared or the drop event ends.
    dispatch({type:'add', files:Array.from(list)})
    setNotice('')
  }

  function openFile(name: string, compare=false) {
    selectFile(name)
    setPanel(compare?'clean':'file')
  }

  function onDrag(event: DragEvent) {
    if (!event.dataTransfer.types.includes('Files') || panel) return
    event.preventDefault()
    if (event.type === 'drop') {
      dragDepth.current = 0
      attach(event.dataTransfer.files)
    } else if (event.type === 'dragenter') {
      dragDepth.current++
    } else {
      dragDepth.current = Math.max(0, dragDepth.current - 1)
    }
    setDragging(dragDepth.current > 0)
  }

  function ask() {
    if (pending || analyst.waiting) return
    if (!prompt.trim()) {
      setNotice('Enter a question to get an answer.')
      input.current?.focus()
      return
    }
    if (!files.length && (mode==='Analyze'||!selectedAI)) {
      setNotice('Add a file to get an answer.')
      return
    }
    if(files.some(f=>f.tables.some(t=>t.paged))){
      setNotice('Remove large read-only files before asking a question. Use Data to inspect them.')
      return
    }
    const request=route(prompt.trim(),language)
    if(!request.education&&request.conflict){
      setNotice('Choose one engine per request, SQL or Python.')
      return
    }
    const auto=mode!=='Analyze'||automatic.current
    const execute=files.length>0&&!request.education&&(
      mode==='Analyze'||request.explicit||request.calculation&&(!!selectedAI||request.needsPlanner))
    if(execute){
      automatic.current=auto
      setMode('Analyze')
      setLanguage(request.engine)
    }
    setNotice('')
    void analyst.ask(execute?request.question:prompt.trim(),execute,canGenerate&&!guided,request.engine,auto||request.explicit)
    setPrompt('')
    setPristine(false)
    window.scrollTo(0,0)
  }

  function reset(example: boolean) {
    setSettings(new WeakMap())
    dispatch({type:'reset', example})
    selectFile('')
    setPrompt(example ? null : '')
    setPristine(example)
    setMode(null)
    setNotice('')
    setPanel(null)
    window.scrollTo(0, 0)
    if (!example) requestAnimationFrame(() => input.current?.focus({preventScroll:true}))
  }

  function suggest(item: typeof suggestions[number]) {
    if (!files.length) {
      setNotice('Add a file to use this shortcut.')
      return
    }
    const example = item.action === 'duplicates' ? 'Expenses.csv' : 'Sales_2025.xlsx'
    const file = files.find(f=>f.source && f.name===selected) ??
      files.find(f=>!f.source && f.name===example) ?? files[0]
    selectFile(file.name)
    setNotice('')
    if(file.tables[0].paged && item.action!=='duplicates'){
      if(item.action==='summary') setPanel('columns')
      else setNotice('Charts and trends need a smaller extract. Open Data to inspect the entire file.')
      return
    }
    setPanel(item.action)
  }

  return <div className="home">
    <div className="home-content">
      <HomeHeader open={setPanel} openData={files.length && !pending ? ()=>openFile(files[0].name,true) : undefined}/>
      <main>
        <section className="hero" id="workspace" aria-label="Workspace"
          onDragEnter={onDrag} onDragLeave={onDrag} onDrop={onDrag}>
          <div className="workspace-inner">
            {analyst.turn?.run ? <LiveAnalysis run={analyst.turn.run} question={analyst.turn.question}
              pause={analyst.toggle} stop={analyst.stop} close={analyst.clear}
              edit={()=>{setPrompt(analyst.turn!.question);analyst.clear();input.current?.focus()}}/> : analyst.turn ? <LocalAnswer turn={analyst.turn} clear={analyst.clear} reset={()=>reset(false)}
              edit={()=>{
                setPrompt(analyst.turn!.question)
                analyst.clear()
                requestAnimationFrame(()=>input.current?.focus())
              }}/> : <Intro />}
            <form className="composer" data-dragging={dragging}
              onSubmit={event => { event.preventDefault(); ask() }}>
              {files.length > 0 && <ul ref={attachments} aria-label="Attachments" className="attachments">
                {files.map(({name, source}) => <li key={name}>
                  <button type="button" className="open-file" aria-label={'Preview ' + name}
                    title={(source ? 'Preview ' : 'Preview example ') + name}
                    disabled={!!pending && !source} onClick={() => openFile(name)}>
                    <SheetIcon/><span>{name}</span>
                  </button>
                  <button type="button" aria-label={'Remove ' + name} onClick={() => {
                    if (imported && draft === null) setPrompt('')
                    dispatch({type:'remove', name})
                    if (selected === name) selectFile('')
                    setNotice('')
                  }}><X /></button>
                </li>)}
              </ul>}
              <div className="prompt">
                <textarea spellCheck={false} autoComplete="off" ref={input} aria-label="Message" maxLength={500} placeholder={mode==='Analyze'&&analyst.turn?.run?.done&&analyst.modelSettings.prefs.memory?'Ask a follow-up about these results…':mode==='Analyze'?'Try “Top 3 regions by total Sales”':analyst.turn?"Ask another question…":"Type a message…"} rows={2}
                  value={prompt} onFocus={() => setPristine(false)}
                  onChange={e => {setPrompt(e.target.value); setNotice('')}}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing && !e.shiftKey &&
                      (enterSends || e.ctrlKey || e.metaKey)) {
                      e.preventDefault()
                      ask()
                    }
                  }} />
                {pristine && !imported && prompt === samplePrompt && <span aria-hidden="true" className="example-caret">{samplePrompt}</span>}
              </div>
              {mode==='Analyze'&&<div className="analysis-choice"><div role="group" aria-label="Analysis language">{(['SQL','Python'] as const).map(lang=><button key={lang} type="button" aria-pressed={language===lang} onClick={()=>setLanguage(lang)}>{lang}</button>)}</div>{canGenerate?<label><input type="checkbox" checked={!guided} onChange={e=>{automatic.current=false;setGuided(!e.target.checked)}}/> Generate custom {language} with {selectedAI}</label>:<span>Guided analysis · Select a local model and enable summary context in Settings for custom code.</span>}</div>}
              <div className="actions">
                <input hidden type="file" multiple ref={picker} accept={extensions.join(',')}
                  onChange={event => {
                    if (event.target.files) attach(event.target.files)
                    event.target.value = ''
                  }} />
                <Button aria-label="Add files" title="Add files" onClick={() => picker.current?.click()}><Paperclip />Add files</Button>
                {(['Analyze', 'Dashboard'] as const).map(option =>
                  <Button key={option} variant="outline" aria-pressed={mode === option}
                    onClick={() => {automatic.current=false;setMode(mode === option ? null : option)}}>
                    {option === 'Analyze' ? <WandSparkles /> : <ColumnsIcon />}{option}
                  </Button>
                )}
                <Button type="submit" disabled={!!pending || analyst.waiting} className="send" aria-label="Send"><ArrowUp /></Button>
              </div>
            </form>
            <div role="status" className="drop-caption">
              {dragging ? <><Inbox/>Drop files to attach</> : pending ? <>
                <LoaderCircle className="reading"/><span>Reading {pending.name} locally{progress?' · '+progress.toLocaleString()+' rows':''}</span>
                <button onClick={() => dispatch({type:'cancel'})}>Cancel</button>
              </> : notice ? notice : imported ? <>
                <Lock/><span>{files.length} {files.length === 1 ? 'file' : 'files'} on this device</span>
                <button onClick={() => openFile(files[0].name)}>Preview data</button>
                {files[0].tables[0].paged?
                  <button onClick={()=>{selectFile(files[0].name);setPanel('columns')}}>Column types</button>:
                  <button onClick={() => openFile(files[0].name,true)}>Clean data</button>}
              </> : <><Inbox/>Drag and drop CSV, Excel, or JSON files here</>}
            </div>
            {issues.length > 0 && <div className="import-issues" role="alert">
              <div>{issues.map((message,i) => <p key={i}>{message}</p>)}</div>
              <button aria-label="Dismiss file errors" onClick={() => dispatch({type:'dismiss'})}><X size={18}/></button>
            </div>}
            <div className="suggestions" role="group" aria-label="Data shortcuts">
              {suggestions.map(item => <button key={item.label}
                disabled={!!pending} onClick={() => suggest(item)} title={item.label}>
                <item.icon size={17}/>{item.label}
              </button>)}
            </div>
          </div>
          <a className="scroll-link" href="#desktop" aria-label="Explore Siftella demo"><ChevronDown/></a>
        </section>
        <DesktopSection open={() => setPanel('analysis')}/>
      </main>
    </div>
    <HomeFooter open={setPanel}/>
    {panel && <HomeDialog settings={settings} panel={panel} close={() => {analyst.invalidateEdits();setPanel(null)}} reset={reset}
      enterSends={enterSends} setEnterSends={setEnterSends} files={files} selected={selected} modelSettings={analyst.modelSettings} />}
  </div>
}
