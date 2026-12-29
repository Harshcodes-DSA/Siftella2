// A small supervised nearest-neighbour classifier. Fit once to local examples,
// using inverse document frequency so uncommon terms carry more weight.
const examples = {
  sum: ['total sales','total','sum','add up','how much','combined','altogether','in total','compare','versus','vs','breakdown','trend','monthly','yearly','by','per','for each','how much did we earn','how much did we spend','what did we make'],
  average:['average','mean','avg','on average','typical','average sales','average amount','average per','average by','average each','how much on average','how much did we spend on average','average for each customer'],
  max:['max','maximum','highest','most','largest','biggest','greatest','best','highest sales','most sales','top','peak','which had the highest','highest total','highest average'],
  min:['min','minimum','lowest','least','smallest','worst','fewest','lowest sales','which had the lowest','lowest total','lowest average'],
  count:['count','how many','row count','number of','how many rows','total number of records','how many records','how many entries','count by'],
  summary:['summary','summarize','summarise','overview','describe','statistics','stats','what does this contain','summarize data','summary of this file','insights','show columns','what columns','list fields'],
  missing:['missing','null','empty','blank','missing values','how many missing','how many blanks','any gaps','count missing','missing by column'],
  duplicates:['duplicate','duplicates','repeated','duplicate rows','how many duplicates','how many duplicate rows','count duplicates'],
  unique:['unique','distinct','different','how many unique','how many distinct','how many different','count unique','count distinct'],
}
export type Operation = keyof typeof examples
export const operations = Object.keys(examples) as Operation[]
const ignored = new Set('what is the of in on a an did we sales amount for which had me this are there my do data file dataset'.split(' '))
const tokens = (text:string) => [...new Set(text.toLowerCase().match(/[a-z]+/g))].filter(w=>!ignored.has(w))
const frequencies = new Map<string,number>()
const training = operations.flatMap(op => examples[op].map(text=>{
  const terms = tokens(text)
  for(const word of terms) frequencies.set(word,(frequencies.get(word)??0)+1)
  return {op,terms}
}))
const weight = (word:string)=> Math.log((training.length+1)/(1+(frequencies.get(word)??0)))**2
const norm = (terms:string[])=>Math.sqrt(terms.reduce((n,w)=>n+weight(w),0))

export function classify(question:string):Operation | undefined {
  if (/\b(what(?:'s| is) in|tell me about) (this|my|the) (data|file|table|dataset)\b/i.test(question)) return 'summary'
  const words = tokens(question).filter(w=>frequencies.has(w))
  if (!words.some(w=>!['how','about','rows','records','values','show','any','entries','row','column','list','customer'].includes(w))) return
  let best=0, result:Operation|undefined
  const length = norm(words)
  for(const {op,terms} of training) {
    const dot = terms.reduce((s,w)=>s+(words.includes(w)?weight(w):0),0)
    if (!dot) continue
    const score = dot/(length*norm(terms))
    if(score>best){best=score;result=op}
  }
  return result
}
