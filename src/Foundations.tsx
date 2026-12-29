import { useEffect, useState } from 'react'
import { Check, Copy, Palette, RotateCcw, Type } from 'lucide-react'
import { motion } from 'motion/react'
import { Button, Card, TextField } from './components/ui'

const sample = 'Clearer insights.'
const colors = [
  ['cream', 'Cream', '60%'],
  ['ink', 'Ink black', '30%'],
  ['orange', 'Burnt orange', '10%'],
] as const

function Swatches() {
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (!status) return
    const timer = setTimeout(() => setStatus(''), 1800)
    return () => clearTimeout(timer)
  }, [status])

  async function copy(hex: string) {
    try {
      await navigator.clipboard.writeText(hex)
      setStatus('Copied ' + hex)
    } catch {
      setStatus('Select the hex value to copy it manually.')
    }
  }

  const theme = getComputedStyle(document.documentElement)
  return <Card className="palette">
    <h2><Palette />Palette</h2>
    <div className="strip" aria-hidden="true">
      {colors.map(([key,,width]) => <span key={key} style={{width, background:`var(--color-${key})`}} />)}
    </div>
    {colors.map(([key,name]) => {
      const token = '--color-' + key
      const value = theme.getPropertyValue(token).trim().toUpperCase()
      // Production CSS may shorten six-digit colors.
      const hex = value.replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3")
      const copied = status === 'Copied ' + hex
      return <div className="swatch" key={key}>
        <span className="dot" style={{background:`var(${token})`}}/>
        <strong>{name}</strong><code>{hex}</code>
        <Button variant="outline" aria-label={'Copy ' + name} onClick={() => copy(hex)}>
          {copied ? <Check /> : <Copy />}
        </Button>
      </div>
    })}
    <div className="feedback" role="status">{status}</div>
  </Card>
}

export function Foundations() {
  const [value, setValue] = useState(sample)
  const [italic, setItalic] = useState(true)
  const words = (value.trim() || sample).split(/\s+/)
  const last = words.pop()
  return <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{duration:0.24}}>
    <h1>Design <em>system</em></h1>
    <div className="specimens">
      <Card className="type-card">
        <h2><Type />Typography</h2>
        <div className="sample">{words.join(' ')} {italic ? <em>{last}</em> : last}</div>
        <TextField label="Preview text" value={value} onChange={e=>setValue(e.target.value)}
          maxLength={36} placeholder={sample} autoComplete="off" />
        <div className="mt-5 flex items-center gap-3 flex-wrap">
          <Button aria-pressed={italic} onClick={()=>setItalic(!italic)}>
            <span className="font-serif italic text-xl">Aa</span> Serif accent
          </Button>
          <Button variant="outline" onClick={()=>{setValue(sample);setItalic(true)}}>
            <RotateCcw /> Reset
          </Button>
        </div>
      </Card>
      <Swatches />
    </div>
  </motion.div>
}
