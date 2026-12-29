import {identifierColumns} from '../imports/identifiers'
import type { Row, Table } from '../imports/data'

export const steps = {
  trim: 'Trim spaces',
  dates: 'Standardize dates',
  amounts: 'Normalize amounts',
  empty: 'Remove blank rows',
  duplicates: 'Remove duplicates',
  fill: 'Fill missing values',
}
export type Step = keyof typeof steps
export type Options = Record<Step,boolean> & { header:boolean, replacement:string }
export type Settings = WeakMap<Table,Options>
export const defaults = (table:Table):Options => ({
  header: table.inspection?.header ?? (!table.keys && table.rows.length > 1), trim:true, dates:true, amounts:true,
  empty:true, duplicates:false, fill:false, replacement:'Missing',
})

const months = ['january','february','march','april','may','june','july','august','september','october','november','december']
export function dateValue(input:string) {
  // Never infer a locale from an ambiguous day/month pair.
  let year:number, month:number, day:number
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(input)
  const numeric = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(input)
  if (iso) {
    year = +iso[1]; month = +iso[2]; day = +iso[3]
  } else if (numeric) {
    const a = +numeric[1], b = +numeric[2]
    if (a <= 12 && b <= 12) return input
    year = +numeric[3]; month = Math.min(a,b); day = Math.max(a,b)
  } else {
    const named = /^([A-Za-z]{3,9})[ .-]+(\d{1,2}),?[ -]+(\d{4})$/.exec(input)
    const reversed = named ? null : /^(\d{1,2})[ .-]+([A-Za-z]{3,9}),?[ -]+(\d{4})$/.exec(input)
    if (!named && !reversed) return input
    const text = (named?.[1] ?? reversed![2]).toLowerCase()
    month = months.findIndex(m => m === text || m.slice(0,3) === text || (m === 'september' && text === 'sept')) + 1
    day = Number(named?.[2] ?? reversed![1])
    year = Number(named?.[3] ?? reversed![3])
  }
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year,month,0)).getUTCDate()) return input
  return [String(year),String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-')
}

const moneyHeader = /\b(amount|total|price|cost|sales|expenses?|balance|revenue|paid|payment|income|salary|fee|profit)\b/i
function amountValue(input:string, money:boolean) {
  // Preserve the original decimal precision. Do not parse IDs, percentages or free text.
  const match = /^(-?)([$€£₹¥]?)[ ]*((?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d+)?)$/.exec(input)
  if (!match || (!money && !match[2])) return input
  return match[1] + match[3].replaceAll(',','')
}

export type Change = Row | 'Blank row' | 'Duplicate'
export type Result = {
  lossless:boolean
  matches:Map<number,number>
  changes:Map<number,Change>
  counts:Record<Step,number>
  cells:number
  removed:number
}

export function clean(table:Table, options:Options): Result {
  const counts = {trim:0,dates:0,amounts:0,empty:0,duplicates:0,fill:0}
  const changes = new Map<number,Change>()
  const seen = new Map<string,number>()
  const matches = new Map<number,number>()
  const labels = table.keys ?? (options.header ? table.rows[0] : [])
  const identifier = identifierColumns(table,options.header)
  let lossless=false
  const money = labels.map(label=>moneyHeader.test((label ?? '').replaceAll('_',' ')))
  let cells = 0
  const start = options.header ? 1 : 0

  for (let i=start; i<table.rows.length; i++) {
    const original = table.rows[i]
    if (options.empty && original.every((value,i) => identifier[i] ? value===undefined || value==='' : !value?.trim())) {
      changes.set(i,'Blank row')
      counts.empty++
      continue
    }
    const row:Row = []
    let edits = 0, trimmed = 0, dates = 0, amounts = 0, filled = 0
    for (let c=0; c<table.columns; c++) {
      const before = original[c] === undefined ? '' : original[c]
      if(identifier[c]){
        if(before===null || formula(before))lossless=true
        row.push(before)
        continue
      }
      let value = before
      if (value != null) {
        if (options.trim && value !== value.trim()) { value = value.trim(); trimmed++ }
        if (options.dates && value.length >= 8 && value.length <= 24) {
          const date = dateValue(value)
          if (date !== value) { value = date; dates++ }
        }
        if (options.amounts && (money[c] || /^-?[$€£₹¥]/.test(value))) {
          const amount = amountValue(value, money[c])
          if (amount !== value) { value = amount; amounts++ }
        }
      }
      if (options.fill && !value?.trim() && options.replacement.trim()) {
        value = options.replacement
        filled++
      }
      if (before !== value) edits++
      row.push(value)
    }
    if (options.duplicates && row.some(cell => cell?.trim())) {
      const key = JSON.stringify(row)
      const first = seen.get(key)
      if (first !== undefined) {
        matches.set(i,first)
        changes.set(i,'Duplicate')
        counts.duplicates++
        continue
      }
      seen.set(key,i)
    }
    if (edits) {
      cells += edits
      counts.trim += trimmed
      counts.dates += dates
      counts.amounts += amounts
      counts.fill += filled
      changes.set(i,row)
    }
  }
  return {lossless,matches, changes, counts, cells, removed:counts.duplicates + counts.empty}
}

function formula(value:string){
  return /^\s*[=+@-]/.test(value) && !/^[+-]\d+(\.\d+)?$/.test(value)
}

// CSV cannot distinguish null from empty text or safely carry formula-like keys.
export function exportCleaned(table:Table,options:Options,result:Result){
  if(!result.lossless)return exportCsv(table,options,result)
  const rows:unknown[]=[]
  if(!table.keys && options.header)rows.push(table.rows[0])
  for(let i=options.header?1:0;i<table.rows.length;i++){
    const change=result.changes.get(i)
    if(typeof change==='string')continue
    const row=change??table.rows[i]
    rows.push(table.keys?Object.fromEntries(table.keys.map((key,j)=>[key,row[j]])):row)
  }
  return new Blob([JSON.stringify(rows)],{type:'application/json'})
}

export function exportCsv(table:Table, options:Options, result:Result) {
  if(result.lossless)throw Error('Use JSON to preserve identifiers.')
  const lines:string[] = []
  function write(row:Row) {
    const fields:string[] = []
    for (let i=0; i<table.columns; i++) {
      let value = row[i] ?? ''
      // Prevent spreadsheet applications from evaluating text as formulas.
      if (formula(value)) value = "'" + value
      fields.push(/[",\r\n]|^\s|\s$/.test(value) ? '"' + value.replaceAll('"','""') + '"' : value)
    }
    lines.push(fields.join(','))
  }
  if (table.keys) write(table.keys)
  else if (options.header) write(table.rows[0])
  for (let i=options.header ? 1 : 0; i<table.rows.length; i++) {
    const change = result.changes.get(i)
    if (typeof change !== 'string') write(change ?? table.rows[i])
  }
  return new Blob(['\ufeff',lines.join('\r\n')],{type:'text/csv;charset=utf-8'})
}
