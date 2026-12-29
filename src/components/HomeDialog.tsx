import { useEffect, useRef } from 'react'
import { ModelSettings } from './ModelSettings'
import type { useAnalyst } from '../ai/useAnalyst'
import { X } from 'lucide-react'
import { QuickResults, type Action } from './QuickResults'
import { FilePreview } from './FilePreview'
import type { Settings } from '../cleaning/clean'
import type { Dataset } from '../imports/data'
import { Button } from './ui'
import { TourViewer, screens, type TourPage } from './DesktopTour'

export type Panel = Action | 'settings' | 'privacy' | 'file' | 'columns' | 'clean' | 'duplicates' | 'help' | TourPage

interface HomeDialogProps {
  settings: Settings
  panel: Panel
  close: () => void
  reset: (example: boolean) => void
  enterSends: boolean
  setEnterSends: (value: boolean) => void
  files: Dataset[]
  selected: string
  modelSettings: ReturnType<typeof useAnalyst>['modelSettings']
}

export function HomeDialog({
  settings, panel, close, reset, enterSends, setEnterSends, files, selected, modelSettings,
}: HomeDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const quick = panel==='chart' || panel==='trends' || panel==='summary'
  const isData = panel === 'columns' || panel === 'file' || panel === 'clean' || panel === 'duplicates'
  const tour = screens.find(screen => screen.id === panel)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  const shortcuts = enterSends ? 'Enter sends your request. Shift + Enter starts a new line.'
    : 'Use Ctrl + Enter or ⌘ + Enter to send. Enter starts a new line.'

  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={close}
    className={panel==='settings'?'settings-dialog':quick ? 'quick-dialog' : tour ? 'tour-dialog' : isData ? 'file-dialog' : undefined}
    onClick={event => { if (event.target === event.currentTarget) close() }}>
    <section>
      <button aria-label="Close" className="close" onClick={close}><X /></button>
      {quick && <QuickResults action={panel} files={files} selected={selected} settings={settings}/>}
      {isData && <FilePreview columns={panel==='columns'} files={files} initial={selected} settings={settings} compare={panel!=='file'} duplicates={panel==='duplicates'}/>}
      {tour && <TourViewer initial={tour.id}/>}
      {panel === 'privacy' && <>
        <h2 id="dialog-title">Data privacy</h2>
        <p>Siftella reads selected files locally. Nothing is uploaded to the model registry from your files. Ollama is optional. When selected, it receives your question and the context allowed in Settings on this device. Model downloads contact the registry. Browser mode uses local memory. The optional Python engine processes batches on this device and uses private temporary files for paging. Only an explicit export saves a cleaned CSV.</p>
        <p>Remove a file to release it from the workspace. Reloading clears your draft and restores the sample data. The workspace demo only uses examples.</p>
      </>}
      {panel === 'help' && <>
        <h2 id="dialog-title">Files and shortcuts</h2>
        <p>Choose Add files or drop CSV, Excel (.xls or .xlsx), or JSON files into the workspace. Your first import replaces the examples.</p>
        <p>Click a filename to preview its rows. Use × to remove it. A new file with the same name requires removing the old one first.</p>
        <p>Open Data to compare the original and cleaned rows. Adjust cleaning steps for each sheet. Export cleaned saves all retained rows from the current sheet as a new CSV, even with Changes only enabled.</p>
        <p>Open Columns for inferred types, missing cells and duplicate counts. Use up to 10 files and 150 MB total. CSV supports up to 100 MB and 2 million rows per file. Large CSVs open in read-only pages. Excel and JSON support 10 MB per file. Excel previews show saved values without running formulas or macros.</p>
        <p>Find duplicates compares matching rows directly. The other shortcuts show local results for the selected sheet using its cleaning settings. Send asks a question about the cleaned rows in your attachments. Try “What is the total Amount?” or “Compare sales and expenses by month.” Results appear for each matching sheet. Choose an installed Ollama model in Settings for follow-up questions.</p>
        <p>Choose Analyze before sending to run a local plan. Try “Top 3 months by total Sales” or “Average Sales by Region”. Choose SQL or Python. The Code tab shows only the language you select. Select a finished step to inspect its code. Pause waits at the next checkpoint. Stop cancels the run. Leave Analyze off for normal questions.</p>
        <p>For multi-step analysis, describe each calculation in order using “then”. Expand Possible file matches to review shared columns and unmatched rows. With memory enabled, ask a follow-up directly in the message bar. Closing the analysis or changing files clears that context.</p>
        <p>{shortcuts}</p>
      </>}
      {panel === 'settings' && <>
        <ModelSettings {...modelSettings}/>
        <label><input type="checkbox" checked={enterSends}
          onChange={e => setEnterSends(e.target.checked)} />Send with Enter</label>
        <p>{shortcuts}</p>
        <div className="dialog-actions">
          <Button variant="outline" onClick={() => reset(false)}>Clear workspace</Button>
          <Button variant="outline" onClick={() => reset(true)}>Restore example</Button>
          <Button onClick={close}>Done</Button>
        </div>
      </>}
    </section>
  </dialog>
}
