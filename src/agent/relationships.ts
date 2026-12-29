import type {Sheet} from './plan'

const normalize=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
export type Link={a:number,b:number,x:number,y:number,uniqueA:boolean,uniqueB:boolean,missingA:number,missingB:number,label:string}
function key(sheet:Sheet,i:number){
  const name=normalize(sheet.columns[i].name)
  if(name!=='id')return name
  return normalize(sheet.name.split('.')[0]).replace(/s$/,'')+'id'
}

// Compare only plausible dimension fields. Never send sample keys to the model.
export function relationships(sheets:Sheet[]){
  const links:Link[]=[]
  let budget=3000000
  for(const [a,left] of sheets.entries()){
    for(let b=a+1;b<sheets.length;b++){
      const right=sheets[b]
      for(const l of left.columns.slice(0,120)){
        const name=key(left,l.i)
        if(!name||/^column\d+$/.test(name)||l.numeric)continue
        const r=right.columns.find(c=>!c.numeric&&key(right,c.i)===name)
        if(!r)continue
        budget-=left.rows.length+right.rows.length
        if(budget<0||links.length>=16)return links
        const keys=(s:Sheet,i:number)=>s.rows.map(row=>row[i]).filter((v):v is string=>!!v)
        const first=keys(left,l.i),second=keys(right,r.i)
        const A=new Set(first),B=new Set(second)
        let overlap=0
        for(const v of A)if(B.has(v))overlap++
        if(!overlap)continue
        const uniqueA=A.size===first.length,uniqueB=B.size===second.length
        const missingA=left.rows.length-first.filter(v=>B.has(v)).length
        const missingB=right.rows.length-second.filter(v=>A.has(v)).length
        const label='t'+a+'.c'+l.i+' ↔ t'+b+'.c'+r.i+' · '+(uniqueA?'one':'many')+' to '+(uniqueB?'one':'many')+
          ' · '+overlap+' shared keys · '+missingA+'/'+missingB+' unmatched rows'
        links.push({a,b,x:l.i,y:r.i,uniqueA,uniqueB,missingA,missingB,label})
      }
    }
  }
  return links
}

// A guided lookup needs an unambiguous, fully matched dimension table.
export function guidedLookup(sheets:Sheet[],links:Link[],question:string):Sheet|undefined{
  const q=normalize(question)
  const group=normalize(question.match(/\b(?:by|per|each)\s+(.+)/i)?.[1]??'')
  if(!group)return
  const candidates:{fact:Sheet,dim:Sheet,from:number,to:number,field:number}[]=[]
  for(const [i,fact] of sheets.entries()){
    if(!fact.columns.some(c=>c.numeric&&q.includes(normalize(c.name))))continue
    if(fact.columns.some(c=>group.startsWith(normalize(c.name))))continue
    for(const [j,dim] of sheets.entries()){
      if(i===j)continue
      const field=dim.columns.find(c=>!c.numeric&&group.startsWith(normalize(c.name)))
      if(!field)continue
      const options=links.filter(l=>l.a===i&&l.b===j||l.b===i&&l.a===j)
      const safe=options.filter(l=>l.a===i?l.uniqueB&&!l.missingA:l.uniqueA&&!l.missingB)
      if(safe.length!==1)throw Error('Cannot safely match '+fact.name+' to '+dim.name+'. Check missing or duplicate keys, or specify the join in custom analysis.')
      const l=safe[0]
      candidates.push({fact,dim,from:l.a===i?l.x:l.y,to:l.a===i?l.y:l.x,field:field.i})
    }
  }
  if(candidates.length>1)throw Error('Multiple files could supply this grouping. Specify the files and join keys in custom analysis.')
  if(!candidates.length)return
  const {fact,dim,from,to,field}=candidates[0]
  const lookup=new Map(dim.rows.map(row=>[row[to],row[field]]))
  const columns=[...fact.columns,{...dim.columns[field],i:fact.columns.length}]
  const rows=fact.rows.map(row=>[...fact.columns.map(c=>row[c.i]??null),lookup.get(row[from])??null])
  return {name:fact.name+' + '+dim.name,columns,rows}
}
