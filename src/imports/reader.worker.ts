import {plainToken} from '../agent/precision'
import {identifierName} from './identifiers'
import Papa from 'papaparse'
import { unzipSync } from 'fflate'
import { read, utils } from 'xlsx'
import { Scanner, detectHeader } from './schema'
import { large, limits, MiB, type Row, type Table, type ImportResult } from './data'

class ImportError extends Error {}

function checkDimensions(rows: number, columns: number, remaining: number) {
  if (columns > limits.columns || rows > limits.rows) {
    throw new ImportError('Use up to 100,000 rows and 512 columns per sheet.')
  }
  if (rows * columns > remaining) throw new ImportError('Keep the workspace under one million cells.')
}

function textOf(bytes: Uint8Array) {
  const encoding = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le'
    : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : 'utf-8'
  try {
    const text = new TextDecoder(encoding, {fatal:true}).decode(bytes)
    if (!text.includes('\0')) return text
  } catch { /* show a safe message without including any file content */ }
  throw new ImportError('Save the file as UTF-8 text and try again.')
}

function valueOf(value: unknown): string | null {
  if (value == null) return value === null ? null : ''
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

function json(text: string, remaining: number): Table {
  let parsed: unknown
  try {
    parsed = JSON.parse(text,(key:string,value:unknown,context?:{source?:string})=>{
      if(typeof value!=='number')return value
      // Modern browsers expose the token before IEEE-754 rounding.
      if(context?.source){
        try{return identifierName(key)?context.source:plainToken(context.source)}
        catch{throw new ImportError('JSON number exceeds supported precision. Save it as quoted text.')}
      }
      throw new ImportError('Save JSON numbers as quoted text in this browser to preserve precision.')
    })
  } catch(error) {
    if(error instanceof ImportError)throw error
    throw new ImportError('Invalid JSON. Check the file syntax.')
  }
  const items: unknown[] = Array.isArray(parsed) ? parsed : [parsed]
  if (items.every(Array.isArray)) {
    const columns = items.reduce((width, row) => Math.max(width, row.length), 0)
    checkDimensions(items.length, columns, remaining)
    return {name:'JSON', columns, rows:items.map(row => row.map(valueOf))}
  }
  const record = (item: unknown): item is Record<string, unknown> =>
    !!item && typeof item === 'object' && !Array.isArray(item)
  if (items.every(record)) {
    const fields = new Set<string>()
    for (const item of items) {
      for (const key of Object.keys(item)) fields.add(key)
      checkDimensions(items.length, fields.size, remaining)
    }
    const keys = [...fields]
    const rows = items.map(item => keys.map(key => Object.hasOwn(item, key) ? valueOf(item[key]) : ''))
    return {name:'JSON', keys, columns:keys.length, rows}
  }
  if (!Array.isArray(parsed)) throw new ImportError('Choose a JSON object or array.')
  checkDimensions(items.length, 1, remaining)
  return {name:'JSON', columns:1, keys:['Value'], rows:items.map(item => [valueOf(item)])}
}

// Inspect the ZIP directory without inflating files before passing an XLSX to SheetJS.
function checkWorkbook(bytes: Uint8Array, xlsx: boolean) {
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
    if (xlsx) throw new ImportError('Choose an unencrypted XLSX workbook.')
    return
  }
  if (!xlsx || bytes[0] !== 80 || bytes[1] !== 75) throw new ImportError('Choose a valid Excel workbook.')
  let size = 0
  let workbook = false
  unzipSync(bytes, { filter(entry) {
    size += entry.originalSize
    if (size > 64 * MiB) throw new ImportError('Workbook exceeds 64 MB when expanded. Split it into smaller files.')
    if (entry.name === 'xl/workbook.xml') workbook = true
    return false
  }})
  if (!workbook) throw new ImportError('Missing the Excel workbook. Save as XLSX and try again.')
}

function excel(bytes: Uint8Array, xlsx: boolean, remaining: number): Table[] {
  checkWorkbook(bytes, xlsx)
  const book = read(bytes, {type:'array', cellHTML:false, cellFormula:false, nodim:true})
  const tables: Table[] = []
  for (const name of book.SheetNames) {
    const sheet = book.Sheets[name]
    if (!sheet?.['!ref']) continue
    const range = utils.decode_range(sheet['!ref'])
    const columns = range.e.c - range.s.c + 1
    checkDimensions(range.e.r - range.s.r + 1, columns, remaining)
    const rows = utils.sheet_to_json<string[]>(sheet, {
      header:1, raw:false, defval:'', blankrows:true,
    })
    if (rows.length) {
      remaining -= columns * rows.length
      // Workbook display formatting may round a stored numeric cell.
      // Keep formatted IDs and dates unchanged, flag affected measures.
      const limited=new Set<number>()
      rows.forEach((row,r)=>row.forEach((text,c)=>{
        const cell=sheet[utils.encode_cell({r:r+range.s.r,c:c+range.s.c})]
        if(cell?.t==='n'&&(Number(text.replace(/[, $€£₹¥]/g,''))!==cell.v||
          Number.isInteger(cell.v)&&!Number.isSafeInteger(cell.v)))limited.add(c)
      }))
      tables.push({name, columns, rows,limitedPrecision:[...limited]})
    }
  }
  return tables
}

async function parse(file: File, remaining: number): Promise<ImportResult> {
  let bytes: Uint8Array
  try { bytes = new Uint8Array(await file.arrayBuffer()) }
  catch { return {error:'Could not read this file. Select it again.'} }
  const ext = file.name.toLowerCase().split('.').pop()
  try {
    const tables = ext === 'json' ? [json(textOf(bytes), remaining)]
      : excel(bytes, ext === 'xlsx', remaining)
    if (!tables.some(table => table.rows.some(row => row.some(cell => cell?.trim())))) {
      return {error:'No data found in this file.'}
    }
    return {tables}
  } catch (error) {
    return {error: error instanceof ImportError ? error.message :
      'Could not open this file. Check the format and remove any password protection.'}
  }
}

// Browser workers cannot invoke a desktop command directly. Wait for an
// acknowledgement before decoding the next batch to bound in-flight memory.
let acknowledge:((reply:Stats)=>void)|undefined
type Stats={total:number,missing:number[],duplicates:number}
function send(command:object){
  return new Promise<Stats>(resolve=>{
    acknowledge=resolve
    self.postMessage({kind:'engine',command})
  })
}
const newKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
let saved:Scanner|undefined
async function consume(scan:Scanner,rows:Row[],width:number,key?:string) {
  scan.scan(rows,width)
  if(key) {
    const size=Math.min(20000,Math.max(1,Math.floor(100000/width)))
    for(let start=0;start<rows.length;start+=size) {
      await send({op:'append',key,rows:rows.slice(start,start+size)})
    }
  }
}
async function finish(table:Table,scan:Scanner,labels:Row,header:boolean,key?:string) {
  scan.seen.clear()
  const info=scan.result(labels,header)
  if(key && scan.total) {
    const stats=await send({op:'finish',key})
    if (stats.total!==scan.total) throw new ImportError('Local row count mismatch. Import stopped.')
    info.duplicates=stats.duplicates
    info.missing=info.types.map((_,i)=>stats.missing[i]??scan.total)
    if(!table.paged) await send({op:'drop',key})
  }
  if (!key && table.paged) saved=scan
  table.inspection=info
}

// Preserve incomplete records (including quoted newlines) and decoder state
// across byte boundaries. All offsets used for CSV parsing are character offsets.
async function csv(file:File,remaining:number,native:boolean,budget:number) {
  const prefix=new Uint8Array(await file.slice(0,2).arrayBuffer())
  const encoding=prefix[0]===255&&prefix[1]===254?'utf-16le':prefix[0]===254&&prefix[1]===255?'utf-16be':'utf-8'
  const decoder=new TextDecoder(encoding,{fatal:true})
  const scan=new Scanner(native,true)
  const table:Table={name:'CSV',columns:0,rows:[],paged:file.size>limits.file}
  const key=native?newKey():undefined
  let carry='', labels:Row=[], header=false, started=false, hasValue=false
  let config:Papa.ParseConfig|undefined
  const block=512*1024
  for(let pos=0;pos<file.size;pos+=block) {
    const end=Math.min(file.size,pos+block),last=end===file.size
    const bytes=await file.slice(pos,end).arrayBuffer()
    let text:string
    try { text=carry+decoder.decode(bytes,{stream:!last}) }
    catch {throw new ImportError('Save the file as UTF-8 text and try again.')}
    if(text.includes('\0')) throw new ImportError('CSV contains binary data. Save as text and try again.')
    if(!config){
      const meta=Papa.parse(text,{preview:10}).meta
      config={delimiter:meta.delimiter,newline:meta.linebreak as '\n'|'\r'|'\r\n'}
    }
    // A closing quote or CRLF may straddle two chunks. Give Papa only whole
    // records. Two escaped quotes toggle twice, leaving quote state unchanged.
    let cut=text.length
    if(!last){
      const newline=config.newline||'\n'
      let quoted=false,lines=0
      cut=0
      for(let i=0;i<text.length;i++){
        if(text[i]==='"') quoted=!quoted
        else if(!quoted && text.startsWith(newline,i)){
          cut=i+newline.length
          lines++
        }
      }
      if(!started && lines<2) cut=0
    }
    carry=text.slice(cut)
    text=text.slice(0,cut)
    if(carry.length>4*MiB) throw new ImportError('A CSV record is too large to preview.')
    if(!text && !last) continue
    if(last) text=text.replace(/(\r\n|\r|\n)$/,'')
    const parsed:Papa.ParseResult<string[]>=new Papa.Parser(config).parse(text,0,!last)
    if(parsed.errors.length) throw new ImportError('Check the quotation marks in this CSV.')
    const rows=parsed.data
    if(!rows.length) continue
    if(!started){
      header=detectHeader(rows)
      if(header) labels=rows[0]
    }
    for(const row of rows){
      table.columns=Math.max(table.columns,row.length)
      hasValue ||= row.some(v=>!!v.trim())
    }
    const data=!started&&header?rows.slice(1):rows
    started=true
    const count=scan.total+data.length
    if(table.columns>limits.columns || count>large.rows || count*table.columns>budget)
      throw new ImportError('Use up to 2 million rows, 512 columns and 20 million cells across the workspace.')
    if(count>limits.rows || (count+Number(header))*table.columns>remaining) {
      table.paged=true
      table.rows=[]
    }
    if(!table.paged) table.rows=table.rows.concat(rows)
    await consume(scan,data,table.columns,key)
    self.postMessage({kind:'progress',rows:scan.total})
  }
  if(!hasValue) throw new ImportError('No data found in this file.')
  await finish(table,scan,labels,header,key)
  return {tables:[table],key:table.paged?key:undefined}
}

type Start={file:File,remaining:number,native:boolean,budget:number}
async function load({file,remaining,native,budget}:Start) {
  if(/\.csv$/i.test(file.name)) return csv(file,remaining,native,budget)
  const result=await parse(file,Math.min(remaining,budget))
  if('error' in result) return result
  for(const table of result.tables){
    const header=!table.keys&&detectHeader(table.rows)
    const scan=new Scanner(native,false)
    const key=native?newKey():undefined
    await consume(scan,table.rows.slice(header?1:0),table.columns,key)
    await finish(table,scan,table.keys??(header?table.rows[0]:[]),header,key)
  }
  return result
}
self.onmessage=async({data})=>{
  if(data.kind==='ack') {acknowledge?.(data.reply);return}
  if(data.kind==='page'){
    self.postMessage({kind:'page',id:data.id,rows:saved?.page(data.offset,data.repeats)})
    return
  }
  try {
    self.postMessage({kind:'result',result:await load(data)})
  } catch(e) {
    self.postMessage({kind:'result',result:{error:e instanceof ImportError?e.message:'Could not open this file. Check its format and try again.'}})
  }
}
