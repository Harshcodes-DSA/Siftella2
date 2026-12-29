// Score only completed observations. Unattempted cases stay outside denominators.
import {readFileSync} from 'node:fs'
const ratio=(n,d)=>({n,d,percent:d?Math.round(1000*n/d)/10:null})
const all=[]
for(const file of process.argv.slice(2)){
 const report=JSON.parse(readFileSync(file,'utf8'))
 if(['guided','inspect'].includes(report.mode))throw Error('Exclude non-AI runs')
 for(const lang of ['SQL','Python']){
   const runs=report.runs.filter(r=>r.lang===lang&&r.id!=='follow-base')
   if(!runs.length)continue
   if(runs.some(r=>!r.events))throw Error('Incomplete capture')
   const eligible=runs.filter(r=>r.expected!==null)
   const retried=eligible.filter(r=>r.retries>0)
   const score=r=>ratio(r.filter(x=>x.correct).length,r.length)
   const special=runs.filter(r=>r.expected===null)
   const correct=eligible.filter(x=>x.correct)
   const metrics={
    timeouts:runs.filter(r=>r.timeout).map(r=>r.id),
    attempts:runs.map(r=>({id:r.id,ms:r.ms,retries:r.retries,executed:r.events.filter(e=>e.stage==='customVerify').length,submitted:r.events.filter(e=>e.cmd==='custom').length})),
    firstAttempt:ratio(correct.filter(r=>!r.retries).length,eligible.length),
    final:score(eligible),execution:ratio(runs.filter(r=>r.events.some(e=>e.stage==='customVerify')).length,runs.length),
    repair:score(retried),incorrectVerified:eligible.filter(r=>!r.correct&&r.verified).map(r=>r.id),
    correctIncomplete:correct.filter(r=>!r.verified).map(r=>r.id),
    multiStepCompletion:ratio(runs.filter(r=>r.id==='multi'&&r.actual&&r.events.filter(e=>e.stage==='result').length===2).length,runs.filter(r=>r.id==='multi').length),
    follow:score(runs.filter(r=>r.id==='follow')),
    reviewClarification:special.map(r=>({id:r.id,actual:r.actual,verified:r.verified,error:r.error,logs:r.logs}))
   }
   all.push({file,lang,metrics})
   if(metrics.incorrectVerified.length)process.exitCode=2
 }
}

console.log(JSON.stringify(all,null,2))
