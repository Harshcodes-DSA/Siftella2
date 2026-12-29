import { useEffect, useReducer, useState } from 'react'
import Reader from './reader.worker?worker&inline'
import { cellCount, extensions, large, limits, samples, type Dataset, type ImportResult } from './data'

import {available, release, request, stores} from './bridge'
import type {PageRow,PageStore} from './schema'

type State = { files: Dataset[], queue: File[], issues: string[] }
type Action =
  | { type:'add', files:File[] }
  | { type:'finish', file:File, result:ImportResult }
  | { type:'remove', name:string }
  | { type:'reset', example:boolean }
  | { type:'dismiss' | 'cancel' }

function initial(example: boolean): State {
  return {files: example ? samples : [], queue:[], issues:[]}
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'reset': return initial(action.example)
    case 'dismiss': return {...state, issues:[]}
    case 'cancel': return {...state, queue:[]}
    case 'remove': return {...state, files:state.files.filter(file => file.name !== action.name)}
    case 'add': {
      const queue = [...state.queue]
      const issues: string[] = []
      const sources = state.files.flatMap(data => data.source ? [data.source] : []).concat(queue)
      const names = new Set(sources.map(source => source.name))
      let bytes = sources.reduce((sum, source) => sum + source.size, 0)
      for (const file of action.files) {
        let error = ''
        if (!extensions.some(ext => file.name.toLowerCase().endsWith(ext))) error = 'Choose CSV, Excel, or JSON files.'
        else if (!file.size) error = 'File is empty.'
        else if (/\.csv$/i.test(file.name) ? file.size > large.csv : file.size > limits.file)
          error = /\.csv$/i.test(file.name)?'CSV exceeds 100 MB.':'File exceeds 10 MB.'
        else if (names.has(file.name)) error = 'Already attached. Remove it first to replace it.'
        else if (names.size >= limits.count || bytes + file.size > large.total) error = 'Use up to 10 files and 150 MB total.'
        if (error) {
          issues.push(file.name + ' — ' + error)
        } else {
          bytes += file.size
          names.add(file.name)
          queue.push(file)
        }
      }
      return {...state, queue, issues:state.queue.length ? state.issues.concat(issues) : issues}
    }
    case 'finish': {
      // Ignore late messages if the draft was reset or importing was cancelled.
      if (state.queue[0] !== action.file) return state
      const queue = state.queue.slice(1)
      if ('error' in action.result) {
        return {...state, queue, issues:[...state.issues, action.file.name + ' — ' + action.result.error]}
      }
      const data = {name:action.file.name, source:action.file, tables:action.result.tables}
      return {...state, queue, files:[...state.files.filter(item => item.source), data]}
    }
  }
}

function localPages(worker:Worker):PageStore {
  let id=0
  const waiting=new Map<number,(rows:PageRow[])=>void>()
  worker.onmessage=({data})=>{
    waiting.get(data.id)?.(data.rows)
    waiting.delete(data.id)
  }
  return {
    page:(offset,repeats)=>new Promise(resolve=>{
      waiting.set(++id,resolve)
      worker.postMessage({kind:'page',id,offset,repeats})
    }),
    close:()=>{waiting.clear();worker.terminate()},
  }
}
export function useImports() {
  const [state, dispatch] = useReducer(reducer, true, initial)
  const [progress,setProgress]=useState(0)
  const current = state.queue[0]
  const attached=state.files.filter(d=>d.source).flatMap(d=>d.tables)
  const remaining=limits.cells-cellCount(attached)
  const budget=large.cells-attached.reduce((s,t)=>s+t.columns*(t.inspection?.total??t.rows.length),0)

  useEffect(() => {
    if (!current) return
    let worker:Worker|undefined
    let closed=false,retained=false
    let timer:number
    const keys=new Set<string>()
    const finish=(result:ImportResult)=>{
      if(closed) return
      closed=true
      clearTimeout(timer)
      dispatch({type:'finish',file:current,result})
    }
    const failed=()=>finish({error:'Local processing failed. Check available memory and disk space, then try again.'})
    const refresh=()=>{
      clearTimeout(timer)
      timer=window.setTimeout(()=>finish({error:'Reading timed out. Try a smaller file.'}),90_000)
    }
    refresh()
    setProgress(0)
    async function start(){
      const native=await available()
      if(closed) return
      const reader=worker=new Reader()
      reader.onerror=reader.onmessageerror=failed
      reader.onmessage=async({data})=>{
        if(closed) return
        refresh()
        if(data.kind==='progress'){setProgress(data.rows);return}
        if(data.kind==='engine'){
          const {command}=data
          keys.add(command.key)
          try {
            const reply=await request(command)
            if (command.op==='drop') keys.delete(command.key)
            if (!closed) reader.postMessage({kind:'ack',reply})
          } catch {failed()}
          return
        }
        const result=data.result
        const table=result.tables?.[0]
        if(table?.paged){
          const key=result.key
          if(key){
            keys.delete(key)
            stores.set(table,{page:(offset,repeats)=>request({op:'page',key,offset,repeats}),close:()=>release(key)})
          }else{
            retained=true
            stores.set(table,localPages(reader))
          }
        }
        finish(result)
      }
      reader.postMessage({file:current,remaining,native,budget})
    }
    start().catch(failed)
    return () => {
      closed=true
      clearTimeout(timer)
      if(!retained) worker?.terminate()
      keys.forEach(release)
    }
  }, [current,remaining,budget])
  function send(action:Action){
    if(action.type==='reset'||action.type==='remove'){
      for(const file of state.files){
        if(action.type==='remove'&&action.name!==file.name) continue
        for(const table of file.tables) stores.get(table)?.close()
      }
    }
    dispatch(action)
  }
  return {...state,progress,dispatch:send}
}
