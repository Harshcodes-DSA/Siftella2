import type { Inspection } from './schema'
export const extensions = ['.csv', '.xls', '.xlsx', '.json']
export const MiB = 1024 ** 2
export const limits = { file: 10 * MiB, count: 10, cells: 1_000_000, columns: 512, rows: 100_000 }
export const large = {csv:100*MiB, total:150*MiB, rows:2_000_000, cells:20_000_000}

export type Row = (string | null)[]
export type Table = {
  limitedPrecision?:number[]
  inspection?: Inspection
  paged?: boolean
  name: string
  columns: number
  // Records carry explicit JSON keys. Other formats keep their first row intact.
  keys?: string[]
  rows: Row[]
}
export type Dataset = { name: string, source?: File, tables: Table[] }
export type ImportResult = { tables: Table[] } | { error: string }

export const samples: Dataset[] = [
  {name:'Sales_2025.xlsx', tables:[{name:'Sales', columns:3, rows:[
    ['ID','Date','Amount'],
    ['1041','2025-01-03','850.00'], ['1042','Jan 6, 2025','1200.00'],
    ['1043','2025-01-08','$950.00'], ['1044','2025-01-09','620.00'],
    ['1045','Jan 12, 2025','780.00'], ['1046','2025-01-14','430.00'],
  ]}]},
  {name:'Expenses.csv', tables:[{name:'Expenses', columns:3, rows:[
    ['Date','Category','Expense'],
    ['Jan 3, 2025',' Shipping ','$45.00'], ['2025-01-07','Supplies','150.00'],
    ['2025-01-07','Supplies','150.00'], ['2025-01-09','','80.00'],
  ]}]},
]

export function cellCount(tables: Table[]) {
  return tables.reduce((total, table) => total + table.rows.length * table.columns, 0)
}

export function fileSize(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  return bytes < MiB ? Math.ceil(bytes / 1024) + ' KB' : (bytes / MiB).toFixed(1) + ' MB'
}
