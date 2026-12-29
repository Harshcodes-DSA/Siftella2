import { useState } from 'react'
import { ArrowRight, Check, Monitor, ZoomIn, ZoomOut } from 'lucide-react'
import analysis from '../assets/analysis.webp'
import compare from '../assets/compare.webp'
import dashboard from '../assets/dashboard.webp'
import { SheetIcon } from './FileIcons'

export const screens = [
  { id: 'analysis', label: 'Live analysis', image: analysis,
    description: 'A progress log and a SQL editor show how a monthly comparison is prepared.' },
  { id: 'compare', label: 'Data comparison', image: compare,
    description: 'The original and cleaned spreadsheet appear side by side with three changed cells highlighted.' },
  { id: 'dashboard', label: 'Sample dashboard', image: dashboard,
    description: 'The dashboard compares six months of sales and expenses and shows a $110,000 surplus.' },
] as const
export type TourPage = typeof screens[number]['id']

const monthly = [
  ['Jan', 40, 30], ['Feb', 50, 30], ['Mar', 45, 35],
  ['Apr', 55, 35], ['May', 60, 40], ['Jun', 70, 40],
] as const

// A decorative miniature of the sample dashboard, independent of the user's draft.
function DesktopIllustration() {
  return <div className="tour-art" aria-hidden="true">
    <svg className="connections" viewBox="0 0 600 360" fill="none" preserveAspectRatio="none">
      <path d="M200 123 H262 Q276 123 276 137 V166 Q276 180 290 180 H342
               M200 237 H262 Q276 237 276 223 V194 Q276 180 290 180" stroke="currentColor" strokeDasharray="5 4" strokeWidth="2"/>
      <circle cx="276" cy="180" r="6" fill="currentColor" />
    </svg>
    <span className="art-file sales"><SheetIcon />Sales_2025.xlsx <Check /></span>
    <span className="art-file expenses"><SheetIcon />Expenses.csv <Check /></span>
    <div className="mini-window">
      <div className="window-bar"><img alt="" src="/siftella.svg"/>Siftella<i/><i/><i/></div>
      <div className="chart">
        <strong>Sales vs. expenses</strong>
        <div className="chart-columns">
          {monthly.map(([month,sales,costs]) => <div key={month}>
            <i style={{height: sales / .8 + '%'}}/><i style={{height: costs / .8 + '%'}}/>
            <small>{month}</small>
          </div>)}
        </div>
      </div>
    </div>
  </div>
}

export function DesktopSection({open}: {open: () => void}) {
  return <section id="desktop" className="desktop-section" aria-labelledby="desktop-title">
    <div className="desktop-card">
      <div className="tour-copy">
        <div className="eyebrow"><Monitor size={18}/> Siftella demo</div>
        <h2 id="desktop-title">From files to <em>insights.</em></h2>
        <p>Follow a sales question through the workspace demo. See how Siftella would check the data, write a query, and compare monthly results.</p>
        <button className="tour-link" onClick={open}>Explore the demo <ArrowRight size={19}/></button>
      </div>
      <DesktopIllustration/>
    </div>
  </section>
}

export function TourViewer({initial}: {initial: TourPage}) {
  const [current, setCurrent] = useState(initial)
  const [zoom, setZoom] = useState(false)
  const slide = screens.find(item => item.id === current)!
  return <>
    <h2 id="dialog-title">Workspace demo</h2>
    <div className="tour-controls">
      {screens.map(item => <button key={item.id} aria-pressed={current === item.id}
        onClick={() => {setCurrent(item.id); setZoom(false)}}>{item.label}</button>)}
      <button className="zoom" aria-label={zoom ? 'Fit preview' : 'Zoom in'} onClick={() => setZoom(!zoom)}>
        {zoom ? <ZoomOut/> : <ZoomIn/>}
      </button>
    </div>
    <div className="tour-screen" key={slide.id} data-zoom={zoom} tabIndex={0} aria-live="polite">
      <img src={slide.image} alt={slide.description}/>
    </div>
  </>
}
