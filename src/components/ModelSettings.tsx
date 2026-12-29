import {gpuName} from '../ai/gpu'
import {useRef,useState} from 'react'
import {ArrowLeft,Check,CirclePlus,Cpu,Download,FolderOpen,HardDrive,Layers,RefreshCw,Search,ShieldCheck,Trash2} from 'lucide-react'
import {directModels} from '../ai/direct'
import {bundled,desktop,setBundled,catalog,type Scope} from '../ai/ollama'
import type {useAnalyst} from '../ai/useAnalyst'
import {Button} from './ui'
import './models.css'

type Props=ReturnType<typeof useAnalyst>['modelSettings']
const size=(bytes:number)=>bytes>=1e9?(bytes/1e9).toFixed(1)+' GB':Math.round(bytes/1e6)+' MB'
function Toggle({label,checked,change,disabled=false}:{label:string,checked:boolean,change:(value:boolean)=>void,disabled?:boolean}){
  return <label className="preference">{label}<input type="checkbox" checked={checked} disabled={disabled} onChange={e=>change(e.target.checked)}/></label>
}
export function ModelSettings({gpu,direct,prefs:p,configure,models,connected,issue,temporary,refresh,download,progress,cancel,paused,erase,deleting,choose,select,model,loading,error,custom,disabled,clear,hasTurn}:Props) {
  const [library,open]=useState(false)
  const [filter,setFilter]=useState('All models')
  const [query,search]=useState('')
  const [confirm,setConfirm]=useState('')
  const picker=useRef<HTMLInputElement>(null)
  const locked=disabled||!!deleting||!!direct.task
  const detected=(navigator as Navigator & {deviceMemory?:number}).deviceMemory
  const ram=p.ram||detected
  const installed=models.reduce((acc,m)=>acc+m.size,0)
  const results=catalog.filter(([name,category])=>(filter==='All models'||category===filter)&&name.includes(query.trim().toLowerCase()))
  const percent=progress?.total?Math.min(100,Math.floor(100*(progress.completed??0)/progress.total)):undefined
  const [remove,setRemove]=useState('')
  const directList=directModels.filter(m=>library?(filter==='All models'||filter===m.category)&&m.id.toLowerCase().replace(/[ .-]/g,'').includes(query.toLowerCase().replace(/[ .-]/g,'')):direct.saved.includes(m.id))
  const showGPU=library?(filter==='All models'||filter==='Coding')&&gpuName.toLowerCase().replace(/[^a-z0-9]/g,'').includes(query.toLowerCase().replace(/[^a-z0-9]/g,'')):!!gpu.cached
  const native=<>
    {showGPU&&<div className="gpu-model">
      <div className="model-line">
        <div><b>{gpuName}</b>
          <small>4.3 GB download · 6 GB GPU memory recommended</small>
          <small>{gpu.issue||'Runs in your browser without Ollama. GPU memory availability can vary.'}</small>
        </div>
        {!gpu.task&&<Button disabled={locked||!!progress||!!gpu.issue||gpu.ready||(!p.downloads&&gpu.cached!=='ready')} aria-label={(gpu.ready?'Active ':gpu.cached==='ready'?'Use ':'Download ')+gpuName} onClick={()=>void gpu.start()}>
          {gpu.ready?'✓ Active':gpu.cached==='ready'?'Use model':gpu.cached?'Retry':'Download'}
        </Button>}
      </div>
      {gpu.cached&&!gpu.task&&<div className="categories">
        {gpu.ready&&<button disabled={locked} onClick={()=>{clear();gpu.release()}}>Unload</button>}
        <button disabled={locked} onClick={()=>setRemove(gpuName)}>Remove</button>
        {remove===gpuName&&<><button onClick={()=>{clear();void gpu.start(true);setRemove('')}}>Delete from device</button><button onClick={()=>setRemove('')}>Cancel</button></>}
      </div>}
    </div>}
    {directList.map(m=><div className="model-line direct-row" key={m.id}>
      <div><b>{m.name}</b><small>{m.category} · {size(m.size)} · {ram&&ram>=m.ram?'Likely fits · '+m.ram+' GB RAM':m.ram+' GB RAM suggested'}</small>
        {m.id==='Qwen2.5-Coder-3B-Instruct'&&<small>Research and evaluation only. Commercial use requires a separate <a href="https://huggingface.co/Qwen/Qwen2.5-Coder-3B-Instruct/blob/main/LICENSE" target="_blank" rel="noreferrer" style={{textDecoration:'underline'}}>license</a>.</small>}</div>
      {direct.saved.includes(m.id)?<div className="model-line">
        <button disabled={locked||m.id===direct.active} onClick={()=>direct.use(m)}>{direct.active===m.id?'✓ Active':'Use model'}</button>
        <button aria-label={'Remove '+m.name} disabled={locked} onClick={()=>setRemove(m.id)}><Trash2 size={16}/></button>
      </div>:<Button disabled={locked||!p.downloads||!!progress} aria-label={'Download '+m.name} onClick={()=>direct.get(m)}><Download/>Download</Button>}
      {remove===m.id&&<div className="categories"><button onClick={()=>{void direct.erase(m);setRemove('')}}>Delete from device</button><button onClick={()=>setRemove('')}>Cancel</button></div>}
    </div>)}
  </>
  const activeDownload=directModels.find(m=>m.id===direct.task?.id)
  const status=<>
    {gpu.task&&<div className="transfer" role="status"><b>{gpuName}</b>
      <progress max={1} value={gpu.task.progress}/><small>{gpu.task.text}</small>
      <button onClick={gpu.release}>Cancel</button>
    </div>}
    {direct.task&&activeDownload&&!loading&&<div className="transfer" role="status">
      <b>{activeDownload.name}</b>
      <progress value={direct.task.bytes} max={activeDownload.size}/>
      <small>{Math.floor(direct.task.bytes*100/activeDownload.size)}% · {size(direct.task.bytes)} of {size(activeDownload.size)}</small>
      <button onClick={direct.toggle}>{direct.task.paused?'Resume':'Pause'}</button> <button onClick={direct.cancel}>Cancel</button>
    </div>}
    {direct.error&&<div role="alert">{direct.error}</div>}
    {loading&&<small role="status">Loading on this device…</small>}
  </>
  const connection=<>
    {desktop&&<label className="preference">Runtime<select aria-label="Runtime" disabled={locked||p.enabled} value={bundled?'internal':'external'} onChange={e=>{setBundled(e.target.value==='internal');configure({enabled:false})}}><option value="internal">Bundled Ollama</option><option value="external">Existing Ollama</option></select></label>}
    <Toggle label="Connect to Ollama"  disabled={locked} checked={p.enabled} change={enabled=>configure({enabled})}/>
    {p.enabled && <div className="model-line"><small>{connected?'Ollama connected':issue?'Disconnected':'Connecting…'}</small>
      <button aria-label="Refresh installed models" disabled={locked} onClick={refresh}><RefreshCw size={16}/></button></div>}
    {issue && <div role="alert">{issue}</div>}
  </>
  const downloads=<Toggle label="Allow model downloads" checked={p.downloads} change={downloads=>configure({downloads})}/>
  const transfer=progress?<div className="transfer" role="status">
    <small>Active download · {progress.name}</small>
    <strong>{percent!==undefined?percent+'% · ':''}{progress.status}</strong>
    <progress max={100} value={percent}/>
    {progress.total!=null && <small>{size(progress.completed??0)} of {size(progress.total)} · current layer</small>}
    <button onClick={()=>cancel(true)}>Pause</button> <button onClick={()=>cancel()}>Cancel</button>
  </div>:paused?<div className="transfer"><small>Paused · {paused}</small><button onClick={()=>download(paused)}>Resume</button> <button onClick={()=>cancel()}>Cancel</button></div>:null
  return <div className="models">
    <input type="file" hidden ref={picker} accept=".gguf" aria-label="Local GGUF file" onChange={e=>{
      const file=e.target.files?.[0]
      if(file) {open(false);void choose(file)}
      e.target.value=''
    }}/>
    {library && <button className="model-back" onClick={()=>open(false)}><ArrowLeft size={16}/> Back to settings</button>}
    <div className="model-line">
      <h2 id="dialog-title">{library?'Model':'Workspace'} <em>{library?'library':'settings'}</em></h2>
      {library && <Button variant="outline" disabled={locked||custom} onClick={()=>picker.current?.click()}><FolderOpen/> Import from disk</Button>}
    </div>
    {temporary && <div role="alert">Storage unavailable. Preferences apply to this session only.</div>}
    {library?<div className="model-grid browse">
      <div>
        <label className="model-search"><Search size={18}/><input type="search" aria-label="Search models" placeholder="Search models…" value={query} onChange={e=>search(e.target.value)}/></label>
        <div className="categories">{['All models','Coding','Reasoning','General'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
        <h3><Cpu/> Run in Siftella</h3>
        <small>Models download to this browser. Choose WebGPU for 7B or a smaller CPU model.</small>
        {native}
        <h3>{bundled?'Larger models · Bundled Ollama':'Optional · Ollama'}</h3>
        <div className="catalog">
          {results.map(([name,category,gb])=>{
            const required=name.endsWith(":14b")?24:name.includes('14b-instruct')||name.endsWith(":7b")?16:Math.ceil(gb*1.25+2)
            const found=models.some(m=>m.name===name)
            return <div className="model-line" key={name}>
              <div><b>{name}</b><small>{category} · ~{gb} GB</small>
                <small>{required} GB RAM suggested · {!ram?'Unknown fit':ram>=required?'Likely fits':'Check memory'}</small></div>
              {found?<button disabled={locked} onClick={()=>{select(name);open(false)}}><Check size={16}/> {p.model===name?'Default':'Use model'}</button>:
                <Button disabled={!connected||!p.downloads||!!progress||!!paused||!!deleting} onClick={()=>download(name)}><Download/>{progress?.name===name?'Getting…':'Download'}</Button>}
            </div>
          })}
          {!results.length && <small>No matching models. Try another search or filter.</small>}
        </div>
      </div>
      <div className="dark-model">
        <h3><Layers/> Model downloads</h3>
        {downloads}{status}
        {direct.active&&<small>Active · {model}</small>}
        {error&&<div role="alert">{error}</div>}
        <small>Enable downloads, then choose a Siftella model. It loads automatically after verification.</small>
        {connection}{transfer}
        <small>{bundled?'Connect to start the included runtime. No separate install.':'The optional catalog uses local Ollama. The smaller 14B Q2_K download trades precision for lower memory use.'}</small>
        <h3><Cpu/> Your device</h3>
        <small>{navigator.hardwareConcurrency||'Unknown'} logical cores · {detected?'~'+detected+' GB RAM reported':'RAM unavailable'}. Browsers can cap this estimate.</small>
        <label className="preference">System RAM<select value={p.ram} onChange={e=>configure({ram:+e.target.value})}>
          <option value={0}>Auto</option>{[2,4,6,8,12,16,24,32,48,64,128].map(r=><option key={r} value={r}>{r} GB</option>)}
        </select></label>
        <small>{custom?'Unload the session model before importing another.':'Import a trusted chat GGUF up to 1 GB for this session. GGUF mode chooses built-in calculations.'}</small>
      </div>
    </div>:<div className="model-grid">
      <div className="dark-model">
        <h3><Cpu/> Local AI model</h3>
        {status}{native}
        {connection}
        <small>{gpu.ready?'WebGPU · On device':direct.active?'Siftella engine · Offline':p.model?'Default for conversations':custom?'Session model · limited calculations':'Built-in handles common calculations. Download a Siftella model for open-ended questions.'}</small>
        <div className="installed">
          <button className="model-choice" aria-pressed={!p.model&&!custom} disabled={locked} onClick={()=>select('')}>
            {custom?'Use built-in model':'Built-in'}<small>Offline</small></button>
          {custom&&!gpu.ready&&!direct.active&&<div className="model-choice" aria-pressed="true">{model}</div>}
          {models.map(m=><div className="installed-row" key={m.name}>
            <button className="model-choice" aria-pressed={p.model===m.name} onClick={()=>select(m.name)} disabled={locked||!connected}>{m.name}<small>{size(m.size)}</small></button>
            <button disabled={locked||!connected||!!progress} aria-label={'Delete '+m.name} onClick={()=>setConfirm(m.name)}><Trash2 size={17}/></button>
          </div>)}
        </div>
        {p.model&&!models.some(m=>m.name===p.model)&&<small>Saved default · {p.model} unavailable</small>}
        {confirm&&<div className="transfer">Delete {confirm} {bundled?'from Siftella?':'from Ollama for all apps?'}
          <div><button disabled={locked} onClick={()=>{void erase(confirm);setConfirm('')}}>Delete model</button> <button onClick={()=>setConfirm('')}>Cancel</button></div></div>}
        {error && <div role="alert">{error}</div>}
        <button className="add-model" disabled={locked} onClick={()=>open(true)}><CirclePlus size={19}/>{loading?'Loading model…':'Add local model'}</button>
        {transfer}
        <small className="disk"><HardDrive size={16}/> {size(installed)} listed in Ollama · shared layers may overlap</small>
      </div>
      <div>
        <h3><ShieldCheck/> Privacy</h3>
        <label className="preference">Dataset context<select value={p.scope} disabled={locked} onChange={e=>configure({scope:e.target.value as Scope})}>
          <option value="none">None</option><option value="summary">Summary</option><option value="sample">Summary + rows</option>
        </select></label>
        <small>{p.scope==='none'?'Only your messages and enabled chat history go to your local model.':'Your local model gets file names, cleaned row counts, column names and statistics.'+(p.scope==='sample'?' Includes up to 5 sample rows per sheet.':' No sample rows.')}</small>
        <Toggle label="Remember last 3 turns in memory" checked={p.memory} disabled={locked} change={memory=>configure({memory})}/>
        {downloads}
        <h3><Cpu/> Model preferences</h3>
        <label className="preference">Temperature · {p.temperature.toFixed(1)}<input type="range" min="0" max="1" step=".1" value={p.temperature} onChange={e=>configure({temperature:+e.target.value})}/></label>
        <label className="preference">Reply limit<select value={p.length} onChange={e=>configure({length:+e.target.value})}>{[128,512,1024].map(n=><option key={n} value={n}>{n} tokens</option>)}</select></label>
        <div className="categories"><button disabled={!hasTurn||locked} onClick={clear}>Clear chat</button><button disabled={locked} onClick={()=>{if(custom)select('');configure({},true);setConfirm('')}}>Reset AI settings</button></div>
        <small>AI settings save automatically on this device. Chats clear when you reload or change files.</small>
      </div>
    </div>}
  </div>
}
