// Source text -> signed base-10 chunks for additive programs. Even 100,000
// same-sign rows stay below 10^11 per pass in SQLite REAL and MicroPython.
type Raw=string|null|undefined
export const precisionError='Exact precision unavailable. Reduce the number of digits or use a supported sum.'
export function decimal(value:bigint,scale:number){
  const digits=(value<0n?-value:value).toString().padStart(scale+1,'0')
  const fraction=scale?digits.slice(-scale).replace(/0+$/,''):''
  return (value<0n?'-':'')+digits.slice(0,digits.length-scale)+(fraction?'.'+fraction:'')
}
export function chunks(input:Raw[]){
  if(input.length>100000)throw Error(precisionError)
  let scale=0,width=1
  const parts=input.map(raw=>{
    const s=raw?.trim()
    if(!s)return null
    if(s.length>128||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s))throw Error(precisionError)
    const [whole,tail='']=s.replace(/^[-+]/,'').split('.')
    scale=Math.max(scale,tail.length)
    width=Math.max(width,whole.length)
    return {whole,tail,sign:s.startsWith('-')?-1:1}
  })
  if(width+scale>120)throw Error(precisionError)
  const digits=parts.map(p=>p?p.whole+p.tail.padEnd(scale,'0'):'')
  function* passes(){
    for(let offset=0;offset<width+scale;offset+=6){
      const lane=digits.map((s,i)=>s?parts[i]!.sign*Number(s.slice(-offset-6,-offset||undefined)):null)
      yield {lane,weight:10n**BigInt(offset)}
    }
  }
  return {scale,passes}
}

// Independent reference: add whole signed coefficients, never converted
// Numbers, display strings, projected chunks or engine subtotals.
export function units(raw:string,scale:number){
  const text=raw.trim()
  const point=text.indexOf('.')
  const places=point<0?0:text.length-point-1
  if(text.length>128||places>scale||scale>120)throw Error(precisionError)
  return BigInt(text.replace('.',''))*10n**BigInt(scale-places)
}
export function exactStats(input:Raw[]){
  const {scale}=chunks(input)
  let sum=0n,min:bigint|undefined,max:bigint|undefined,count=0n
  for(const raw of input)if(raw?.trim()){
    const x=units(raw,scale)
    sum+=x;count++
    if(min===undefined||x<min)min=x
    if(max===undefined||x>max)max=x
  }
  if(!count||min===undefined||max===undefined)throw Error(precisionError)
  return {sum:decimal(sum,scale),min:decimal(min,scale),max:decimal(max,scale),
    average:sum%count===0n?decimal(sum/count,scale):decimal(sum,scale)+' / '+count}
}
export function compareDecimal(a:string,b:string){
  const scale=Math.max(...[a,b].map(t=>t.trim().split('.')[1]?.length??0))
  const diff=units(a,scale)-units(b,scale)
  return diff===0n?0:diff<0n?-1:1
}
export function contribution(x:unknown,weight:bigint){
  if(typeof x!=='number'||!Number.isSafeInteger(x))throw Error(precisionError)
  return BigInt(x)*weight
}

// JSON.parse reviver tokens can include powers of ten. Expand only within
// the same bounded decimal envelope. Never pass the token through parseFloat.
export function plainToken(text:string){
  if(!/[eE]/.test(text))return text
  const [mantissa,power]=text.replace(/^-/,'').split(/[eE]/)
  const [whole,fraction='']=mantissa.split('.')
  const digits=whole+fraction,point=whole.length+Number(power)
  if(!Number.isSafeInteger(point)||Math.max(digits.length,point)-Math.min(0,point)>120)throw Error(precisionError)
  const value=point<=0?'0.'+'0'.repeat(-point)+digits:point>=digits.length?digits.padEnd(point,'0'):digits.slice(0,point)+'.'+digits.slice(point)
  return (text.startsWith('-')?'-':'')+value
}
