import type {Table} from './data'

function words(label:string){
  return label.replace(/([A-Z]+)([A-Z][a-z])/g,'$1 $2').replace(/([a-z0-9])([A-Z])/g,'$1 $2')
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
}

export function identifierName(label:string){
  const name=words(label)
  return /\b(ids?|identifier|sku|code|key|zip|postcode|phone|serial|postal|ssn|uuid|guid|barcode|ref|reference|token|tag|passport|isbn|iban|upc|ean)\b/.test(name)
    || /(?:^| )(number|num|no)$/.test(name)
    || /(?:identifier|code|number|uuid|guid|sku|barcode)$/.test(name)
    || /(?:account|customer|transaction|employee|product|user|order|client|record|item)id$/.test(name)
    || /#\s*$/.test(label)
}

export const identifierDigits=(value:string)=>/^(?:0\d+|\d{16,})$/.test(value)

// Decide once from the original column, never from a cleaned or filtered subset.
export function identifierColumns(table:Table,header:boolean){
  const labels=table.keys??(header?table.rows[0]:[])
  return Array.from({length:table.columns},(_,i)=>{
    const label=labels[i]??''
    if(identifierName(label))return true
    if(/\b(amount|total|price|cost|sales|expenses?|balance|revenue|paid|payment|income|salary|fee|profit|quantity|qty|count|units|date|time|year|when|timestamp|day|month)\b/.test(words(label)))return false
    // Unknown headings can be codes. Avoid collapsing alternate spellings
    // of the same apparent date, even when neither has leading zero digits.
    const dates=new Map<string,string>()
    for(let j=header?1:0;j<table.rows.length;j++){
      const raw=table.rows[j][i]
      if(!raw)continue
      const value=raw.trim()
      if(identifierDigits(value))return true
      const parts=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(value)
      if(!parts)continue
      const key=parts[1]+'-'+Number(parts[2])+'-'+Number(parts[3])
      if(dates.has(key)&&dates.get(key)!==raw)return true
      dates.set(key,raw)
    }
    return false
  })
}
