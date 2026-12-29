import type {Result} from './run'
export type Context={exact?:boolean,questions:string[],headers:string[],rows:import('./custom').Cell[][]}
export function remember(questions:string[],question:string,result:Result):Context{
  if(result.exact&&result.grouped||result.approximate||result.evidence==='incomplete')throw Error('Unverified results cannot enter memory.')
  const history=[...questions,question].slice(-3)
  if(result.exact&&!result.grouped)return {exact:true,questions:history,headers:[result.labels?.[result.output?0:1]??'Value'],rows:[[result.output?.[0][0]??result.rows[0][1]]]}
  const headers=result.headers??(result.share?['Group','Value','Share']:['Group','Value'])
  const rows=result.output??result.rows.map(r=>headers.map((_,i)=>r[i]??null))
  return {questions:history,headers,rows}
}
export function guidedQuestion(previous:string,question:string){
  if(!previous)return question
  const rank=question.match(/^(?:now |show |show me |only |the )*(top|bottom)\s+(\d+)(?: instead)?[?.!]*$/i)
  if(rank)return rank[1]+' '+rank[2]+' '+previous.replace(/^(top|bottom)\s+\d+\s+/i,'')
  const op=question.match(/^(?:now |what about |the |use |show )*(average|mean|total|maximum|minimum|sum)(?: instead)?[?.!]*$/i)
  if(op&&!/\b(total|average|mean|sum|maximum|minimum)\b/i.test(previous))return op[1]+' '+previous
  if(op)return previous.replace(/\b(total|average|mean|sum|maximum|minimum)\b/i,op[1])
  const by=question.match(/^(?:now |what about |group |that |it )*by (.+)$/i)
  return by?previous.replace(/\s+(?:by|per)\s+.+$/i,'')+' by '+by[1]:question
}
