import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'motion/react'
import '@fontsource-variable/inter'
import '@fontsource/instrument-serif/latin-400-italic.css'
import './theme.css'
import { Brand } from './components/ui'
import { Foundations } from './Foundations'
import { Home } from './Home'
import '@fontsource/newsreader/latin-400-italic.css'
import './home.css'
import './showcase.css'
import './imports.css'
import './cleaning/preview.css'

function DesignPreview() {
  return <>
    <header className="flex items-center justify-between">
      <Brand />
      <span className="version">v0.1.0</span>
    </header>
    <main><Foundations /></main>
  </>
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><MotionConfig reducedMotion="user">{location.hash === '#design-system' ? <DesignPreview /> : <Home />}</MotionConfig></StrictMode>
)
