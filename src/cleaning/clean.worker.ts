import { clean, type Options } from './clean'
import type { Table } from '../imports/data'

self.onmessage = ({data}: MessageEvent<{table:Table, options:Options}>) => {
  self.postMessage(clean(data.table, data.options))
}
