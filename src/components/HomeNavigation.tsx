import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Lock, Menu, Settings, X } from 'lucide-react'
import { Brand } from './ui'
import { screens } from './DesktopTour'
import type { Panel } from './HomeDialog'

type OpenPanel = (panel: Panel) => void

export function HomeHeader({open,openData}: {open: OpenPanel,openData?:()=>void}) {
  const [raised, setRaised] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const header = useRef<HTMLElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const update = () => setRaised(window.scrollY > 16)
    update()
    window.addEventListener('scroll', update, {passive: true})
    return () => window.removeEventListener('scroll', update)
  }, [])

  useEffect(() => {
    if (!expanded) return
    function dismiss(event: Event) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setExpanded(false)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [expanded])

  return <header ref={header} className="topbar" data-floating={raised || expanded}
    onKeyDown={e => {
      if (e.key === 'Escape' && expanded) {
        setExpanded(false)
        toggle.current?.focus()
      }
    }}>
    <a className="brand-link" href="#workspace" onClick={() => setExpanded(false)}><Brand/></a>
    <button className="menu-toggle" ref={toggle} aria-label="Menu" aria-expanded={expanded}
      aria-controls="navigation" onClick={() => setExpanded(!expanded)}>{expanded ? <X/> : <Menu/>}</button>
    <nav id="navigation" aria-label="Main" data-expanded={expanded} onClick={() => setExpanded(false)}>
      <a href="#workspace">Workspace</a>
      {openData && <button onClick={openData}>Data</button>}
      <a href="#desktop">Demo</a>
      <button onClick={() => open('privacy')}>Privacy</button>
      <button onClick={() => open('help')}>Help</button>
    </nav>
    <div className="utilities">
      <span><Lock/>Local mode</span>
      <button aria-label="Settings" onClick={() => open('settings')}><Settings/></button>
    </div>
  </header>
}

export function HomeFooter({open}: {open: OpenPanel}) {
  return <footer className="page-footer">
    <div className="footer-inner">
      <div className="footer-links">
        <div>
          <a className="brand-link" href="#workspace"><Brand/></a>
          <p>Your private <em>analyst.</em></p>
        </div>
        <div>
          <h3>Workspace</h3>
          <a href="#workspace">Ask a question</a>
          <button onClick={() => open('settings')}>Preferences</button>
        </div>
        <div>
          <h3>Workspace demo</h3>
          {screens.map(({id, label}) => <button key={id} onClick={() => open(id)}>{label}</button>)}
        </div>
        <div>
          <h3>Resources</h3>
          <button onClick={() => open('help')}>Files and shortcuts</button>
          <button onClick={() => open('privacy')}>Data privacy</button>
        </div>
      </div>
      <div className="footer-meta">
        <span>© {new Date().getFullYear()} Siftella</span>
        <a href="#workspace">Back to top <ArrowUp size={16}/></a>
      </div>
    </div>
  </footer>
}
