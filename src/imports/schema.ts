import {identifierName,identifierDigits} from './identifiers'
import type {Row, Table} from './data'
import {dateValue} from '../cleaning/clean'

export type Kind = 'Empty'|'Identifier'|'Boolean'|'Integer'|'Decimal'|'Currency'|'Percentage'|'Date'|'Date & time'|'Time'|'Text'|'Mixed'
export type Inspection = {
  total:number, duplicates:number, missing:number[], types:Kind[], labels:string[],
  header:boolean, engine:'Browser'|'Polars + DuckDB'
}
export type PageRow = {index:number,row:Row,first?:number|null}
export type PageStore = {page:(offset:number,repeats:boolean)=>Promise<PageRow[]>,close:()=>void}

const money=/^(?:-?[$€£₹¥]\s*|[$€£₹¥]-)(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/
const decimal=/^[+-]?(?:\d+\.?\d*|\.\d+|\d{1,3}(?:,\d{3})+(?:\.\d+)?)(?:[eE][+-]?\d+)?$/
function kind(v:string):Kind {
  if (!v) return 'Empty'
  if (/^(true|false|yes|no)$/i.test(v)) return 'Boolean'
  if (identifierDigits(v)) return 'Identifier'
  if (/^[+-]?\d+$/.test(v)) return 'Integer'
  if (decimal.test(v)) return 'Decimal'
  if (money.test(v)) return 'Currency'
  if (v.endsWith('%') && decimal.test(v.slice(0,-1).trim())) return 'Percentage'
  if (/^(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(v)) return 'Time'
  if (v.length>=8 && v.length<=40) {
    if (/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(v) && Number.isFinite(Date.parse(v)) && validDay(v.slice(0,10))) return 'Date & time'
    const day=dateValue(v)
    if (/^\d{4}-\d\d-\d\d$/.test(day) && validDay(day)) return 'Date'
  }
  return 'Text'
}
function validDay(s:string) {
  const d=new Date(s)
  return Number.isFinite(+d) && d.toISOString().slice(0,10)===s
}
function combine(a:Kind,b:Kind):Kind {
  if (b==='Empty'||a===b||a==='Mixed') return a
  if (a==='Empty') return b
  if ([a,b].every(x=>x==='Identifier'||x==='Integer')) return 'Identifier'
  if ([a,b].every(x=>['Integer','Decimal','Currency'].includes(x))) return a==='Currency'||b==='Currency'?'Currency':'Decimal'
  if ([a,b].every(x=>x==='Date'||x==='Date & time')) return 'Date & time'
  return 'Mixed'
}

// Header detection is conservative for numeric or date-like first rows.
// All-text first rows are treated as headings and can be overridden in Data.
export function detectHeader(rows:Row[]) {
  if(rows.length<2) return false
  const cells=rows[0].map(v=>v?.trim()??'').filter(Boolean)
  return cells.length>0 && cells.every(v=>kind(v)==='Text')
}

export class Scanner {
  total=0
  duplicates=0
  types:Kind[]=[]
  missing:number[]=[]
  readonly seen=new Map<string,number>()
  readonly records:string[]=[]
  readonly repeats:{index:number,first:number}[]=[]
  constructor(private native:boolean,private keepPages:boolean) {}
  scan(rows:Row[],width:number) {
    while(this.types.length<width) {
      this.types.push('Empty')
      this.missing.push(this.total)
    }
    for (const row of rows) {
      this.total++
      let blank=true
      for(let c=0;c<this.types.length;c++){
        const value=row[c]?.trim()
        if(!value){this.missing[c]++;continue}
        blank=false
        this.types[c]=combine(this.types[c],kind(value))
      }
      if(this.native) continue
      let length=row.length
      while(length && row[length-1]==='') length--
      const key=JSON.stringify(length===row.length?row:row.slice(0,length))
      if (this.keepPages) this.records.push(key)
      if(blank) continue
      const first=this.seen.get(key)
      if(first) {
        this.duplicates++
        if(this.keepPages) this.repeats.push({index:this.total,first})
      } else this.seen.set(key,this.total)
    }
  }
  result(names:Row,header:boolean):Inspection {
    const labels=this.types.map((_,i)=>names[i]?.trim()||'Column '+(i+1))
    const types=this.types.map((type,i)=>type!=='Empty'&&identifierName(labels[i])?'Identifier':type)
    return {labels,types,header,missing:this.missing,total:this.total,duplicates:this.duplicates,engine:this.native?'Polars + DuckDB':'Browser'}
  }
  page(offset:number,repeats:boolean):PageRow[]{
    const refs=repeats?this.repeats.slice(offset,offset+10):this.records.slice(offset,offset+10).map((_,i)=>({index:offset+i+1}))
    return refs.map(ref=>({...ref,row:JSON.parse(this.records[ref.index-1])}))
  }
}
export function inspect(table:Table,header:boolean) {
  if(table.inspection?.header===header) return table.inspection
  const scanner=new Scanner(false,false)
  scanner.scan(table.rows.slice(header?1:0),table.columns)
  return scanner.result(table.keys??(header?table.rows[0]:[]),header)
}
