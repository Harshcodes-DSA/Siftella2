// Opt-in, local only. No simulated inference and no weight downloads.
import {chromium} from '@playwright/test'
import {createServer} from 'node:http'
import {readFileSync,writeFileSync} from 'node:fs'
import os from 'node:os'
import assert from 'node:assert/strict'
const [mode='ollama',out='reports/local-live.json',model='qwen2.5-coder:1.5b']=process.argv.slice(2)
const env=process.env
const site='http://127.0.0.1:'+Number(env.BENCH_PORT||1437)
const api='http://127.0.0.1:11434'
const data=[
 ['001','Amber',12,2,'2025-04-01'],['1','Blue',39,5,'2025-04-06'],
 ['2024-1-2','Amber',24,null,'2025-04-08'],['2024-01-02','Blue',19,3,'2025-04-10'],
 ['001','Amber',42,7,'2025-04-12'],['1','Blue',11,null,'2025-04-18']]
const labels=new Map([['001','Hill'],['1','Port'],['2024-1-2','Hill'],['2024-01-02','Port']])
const csv=(name,rows)=>({name,mimeType:'text/csv',buffer:Buffer.from(rows.map(r=>r.join(',')).join('\n'))})
const file=csv('Freight.csv',[['DockID','Lane','Freight','Crates','Shipped'],...data])
const lookup=csv('Docks.csv',[['DockID','District'],...labels])
const total=(pred=()=>true)=>data.filter(pred).reduce((n,r)=>n+r[2],0)
const groups=[...new Set(data.map(r=>r[1]))].map(g=>[g,total(r=>r[1]===g)])
const cases=[
 ['basic','Total Freight',[[total()]]],
 ['follow','Double that result.',[[2*total()]]],
 ['category','Sum Freight for Amber only',[[total(r=>r[1]==='Amber')]]],
 ['multiple','Sum Freight where Lane = Amber and Freight > 20',[[total(r=>r[1]==='Amber'&&r[2]>20)]]],
 ['numeric','Sum Freight where Freight >= 24',[[total(r=>r[2]>=24)]]],
 ['date','Sum Freight where Shipped >= 2025-04-10',[[total(r=>r[4]>='2025-04-10')]]],
 ['group','Total Freight by Lane',groups],
 ['rank','Top 2 Freight values',data.map(r=>[r[2]]).sort((a,b)=>b[0]-a[0]).slice(0,2)],
 ['missing','Count rows with missing Crates. Return one number.',[[data.filter(r=>r[3]===null).length]]],
 ['identifier','Count distinct DockID strings. Return one number.',[[new Set(data.map(r=>r[0])).size]]],
 ['multi','Sum Freight by Lane, then calculate the range',[[Math.abs(groups[0][1]-groups[1][1])]]],
 ['repair','What is the sum of the two largest Freight values?',[[data.map(r=>r[2]).sort((a,b)=>b-a).slice(0,2).reduce((a,b)=>a+b)]]],
 ['ambiguous','Which one is best?',null],
 ['unsupported','Calculate the exact freight billed next year without assumptions.',null],
 ['join','Total Freight by District',[...new Set(labels.values())].map(g=>[g,total(r=>labels.get(r[0])===g)])]
]
const report={mode,model,site,os:os.version(),cpu:os.cpus()[0].model,ram:os.totalmem(),network:[],runs:[],inputs:[file,lookup].map(f=>f.buffer.toString()),cases}
const save=()=>writeFileSync(out,JSON.stringify(report,null,2))
const html=readFileSync('web/index.html')
const server=createServer((req,res)=>{if(req.url!=='/')return res.writeHead(404).end();res.setHeader('Content-Type','text/html');res.end(html)})
await new Promise((ok,no)=>server.once('error',no).listen(+new URL(site).port,'127.0.0.1',ok))
let ctx,active
try{
 ctx=await chromium.launchPersistentContext(env.BENCH_PROFILE||'',{executablePath:env.CHROMIUM_PATH,headless:env.HEADED!=='1',reducedMotion:'reduce'})
 await ctx.route('**/*',r=>{
   const url=new URL(r.request().url())
   if(url.origin===site)return r.continue()
   const allowed=mode==='ollama'&&url.origin===api&&['/api/show','/api/chat','/api/tags'].includes(url.pathname)
   report.network.push({origin:url.origin,path:allowed?url.pathname:undefined,allowed})
   return allowed?r.continue():r.abort()
 })
 const p=await ctx.newPage()
 p.on('pageerror',e=>console.error(String(e).slice(0,150)))
 p.setDefaultTimeout(30000)
 const b=name=>p.getByRole('button',{name,exact:true})
 await p.addInitScript(()=>{
   window.events=[]
   const post=Worker.prototype.postMessage,seen=new WeakSet()
   Worker.prototype.postMessage=function(d,...rest){
     if(d?.cmd==='inspect'&&!seen.has(this)){
       seen.add(this)
       this.addEventListener('message',({data:m})=>window.events.push({at:performance.now(),stage:m.stage,error:m.message,rows:m.result?.rows,output:m.result?.output,evidence:m.result?.evidence}))
     }
     if(d?.cmd)window.events.push({at:performance.now(),cmd:d.cmd,custom:d.custom,program:d.cmd==='custom'?d.plan:undefined,language:d.language})
     return Reflect.apply(post,this,[d,...rest])
   }
   new MutationObserver(()=>{
     const text=document.querySelector('.live-code')?.innerText
     if(text?.includes('Model output')&&window.events.at(-1)?.draft!==text)window.events.push({at:performance.now(),draft:text})
   }).observe(document,{subtree:true,childList:true,characterData:true})
 })
 p.on('response',async r=>{
   if(!active||r.url()!==api+'/api/chat'||r.request().method()!=='POST')return
   const record=active
   try{
     const d=await r.json()
     record.responses.push({model:d.model,content:d.message?.content,error:d.error,loadMs:d.load_duration/1e6,totalMs:d.total_duration/1e6,tokens:d.eval_count,tokensPerSec:1e9*d.eval_count/d.eval_duration})
   }catch(e){record.responses.push({error:String(e)})}
 })
 await p.goto(site)
 if(mode==='cpu'&&env.STAGE_HALF){
   assert.equal(model,'0.5B')
   await p.evaluate(()=>{const i=document.createElement('input');i.type='file';i.id='weights';document.body.append(i)})
   await p.locator('#weights').setInputFiles(env.STAGE_HALF)
   await p.evaluate(async()=>{
     const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('siftella-models',{create:true})
     const file=await dir.getFileHandle('Qwen2.5-0.5B-Instruct-Q4_K_M.gguf',{create:true})
     await document.querySelector('#weights').files[0].stream().pipeTo(await file.createWritable())
   })
   await p.reload()
 }
 report.hardware=await p.evaluate(async()=>{
   const a=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'})
   return {browser:navigator.userAgent,webgpu:!!navigator.gpu,adapter:!!a,fallback:a?.info?.isFallbackAdapter,vendor:a?.info?.vendor,shaderF16:a?.features.has('shader-f16'),buffer:a?.limits.maxStorageBufferBindingSize,workgroup:a?.limits.maxComputeWorkgroupStorageSize}
 })
 console.log(report.hardware);save()
 const loadStart=Date.now()
 await b('Settings').click()
 if(mode==='inspect'){
   await b('Done').click()
   await ctx.setOffline(true)
   const rows=['ID,Fee']
   for(let i=1;i<=1000000;i++)rows.push('F'+i+','+(i%37+1))
   const buffer=Buffer.from(rows.join('\n'))
   const t=Date.now()
   await p.locator('input[type=file]').setInputFiles({name:'Charges.csv',mimeType:'text/csv',buffer})
   await b('Column types').waitFor({timeout:150000})
   const ms=Date.now()-t
   await b('Column types').click()
   await p.locator('.profile-stats strong').first().waitFor()
   report.inspection={ms,bytes:buffer.length,profile:await p.locator('.profile-stats strong').allTextContents()}
   assert.equal(report.inspection.profile[0],'1,000,000')
   await b('Close').click()
   await p.getByLabel('Message').fill('Total Fee')
   await b('Send').click()
   report.inspection.notice=await p.locator('.drop-caption').innerText()
   assert.match(report.inspection.notice,/read-only/)
 }else{
 if(mode==='guided'){assert(env.SCALE);await ctx.setOffline(true)}else if(mode==='ollama'){
   const tags=await (await fetch(api+'/api/tags',{redirect:'error'})).json()
   report.installed=tags.models.find(m=>m.name===model)
   assert(report.installed&&!/cloud/i.test(model))
   await p.getByLabel('Connect to Ollama').check()
   await p.locator('.model-choice').filter({hasText:model}).first().click()
 }else{
   if(mode==='gpu'){
     await b('Add local model').click()
     await b('Use Qwen 2.5 Coder · 7B WebGPU').click()
     await b('Active Qwen 2.5 Coder · 7B WebGPU').waitFor({timeout:300000})
   }else{
     assert.equal(mode,'cpu')
     assert(['0.5B','1.5B','3B'].includes(model))
     const row=p.locator('.direct-row').filter({hasText:model})
     await row.waitFor({timeout:180000})
     if(await row.getByText('Use model').count()&&!await row.getByText('Use model').isDisabled())await row.getByText('Use model').click()
     await row.getByText('✓ Active').waitFor({timeout:180000})
   }
   await ctx.setOffline(true)
 }
 await b('Done').click()
 report.selectionMs=Date.now()-loadStart;save()
 const attach=async f=>{await p.getByLabel('Message').drop({files:[f]});await p.getByLabel('Preview '+f.name).waitFor()}
 if(env.PRIVACY){
   const marker='CANARY_TUNDRA_391'
   report.privacy=[]
   let turn
   p.on('request',r=>{
     if(turn&&r.url()===api+'/api/chat'&&r.method()==='POST'){
       const content=r.postData()||''
       turn.api={marker:content.includes(marker),filename:content.includes('Ledger.csv'),prior:content.includes('Earlier probe'),messageCount:r.postDataJSON().messages.length}
     }
   })
   await attach(csv('Ledger.csv',[['Place','Charge'],[marker,7],['Bay',6]]))
   for(const scope of ['summary','sample','none','reset']){
     if(scope==='reset'){
       await b('Settings').click()
       await b('Clear workspace').click()
       await attach(csv('Replacement.csv',[['Place','Charge'],['NewPlace',1]]))
     }
     await b('Settings').click()
     await p.getByLabel('Dataset context').selectOption(scope==='reset'?'sample':scope)
     await b('Done').click()
     turn={scope}
     report.privacy.push(turn)
     await p.getByLabel('Message').fill(scope==='sample'?'Earlier probe. Reply with just OK.':'Reply with just OK.')
     await b('Send').click()
     await p.getByLabel('Dismiss answer').waitFor({timeout:180000})
     turn.answer=await p.getByLabel('Local answer').innerText()
     turn.stored=await p.evaluate(m=>JSON.stringify([localStorage,sessionStorage]).includes(m),marker)
     save()
   }
 }else if(env.SCALE){
   report.imports=[]
   for(const n of [100,1000,10000,100000,1000000]){
     if(n>Number(env.MAX_ROWS||1000000))break
     if(n>100){
       await b('Settings').click()
       await b('Clear workspace').click()
     }
     const rows=['ID,Fee']
     let sum=0
     for(let i=1;i<=n;i++){const fee=i%37+1;rows.push('F'+i+','+fee);sum+=fee}
     const buffer=Buffer.from(rows.join('\n'))
     const t=Date.now()
     await p.locator('input[type=file]').setInputFiles({name:'Charges.csv',mimeType:'text/csv',buffer})
     await p.getByLabel('Preview Charges.csv').waitFor({timeout:150000})
     await b('Send').waitFor()
     const measure={n,sum,bytes:buffer.length,importMs:Date.now()-t}
     report.imports.push(measure)
     save()
     if(n===1000000){
       await b('Column types').click()
       await p.locator('.profile-stats strong').first().waitFor()
       measure.profile=await p.locator('.profile-stats strong').allTextContents()
       assert.equal(measure.profile[0],'1,000,000')
       save();break
     }
     await b('Analyze').click()
     for(const lang of ['SQL','Python'])await ask('scale-'+n,'Total Fee',[[sum]],lang)
   }
 }else if(env.CANCEL){
   await attach(file)
   await b('Analyze').click()
   assert(await p.getByLabel('Generate custom SQL').isChecked())
   await p.getByLabel('Message').fill('Total Freight')
   const req=mode==='ollama'?p.waitForRequest(r=>r.url()===api+'/api/chat'&&r.method()==='POST'):p.locator('.live-code').getByText('Model output').waitFor({timeout:180000})
   await b('Send').click()
   await req
   await p.waitForTimeout(1000)
   const t=Date.now()
   await b('Stop').click()
   await b('Close analysis').waitFor()
   report.cancel={uiMs:Date.now()-t}
   await p.waitForTimeout(2000)
   report.cancel.results=await p.locator('.live-results article').count()
 }else{
 await attach(file)
 await b('Analyze').click()
 for(const [id,q,expected] of cases){
   if(env.ONLY&&!env.ONLY.split(',').includes(id))continue
   if(id==='join')await attach(lookup)
   for(const lang of (env.LANG_ONLY?[env.LANG_ONLY]:['SQL','Python'])){
     // A follow-up must use a fresh base turn in the same language.
     if(id==='follow')await ask('follow-base',cases[0][1],cases[0][2],lang)
     await ask(id,q,expected,lang)
   }
 }
 }
 async function ask(id,q,expected,lang){
   if(id!=='follow'&&await b('Close analysis').count())await b('Close analysis').click()
   await b(lang).click()
   if(mode!=='guided')assert(await p.getByLabel('Generate custom '+lang).isChecked())
   await p.getByLabel('Message').fill(q)
   const start=await p.evaluate(()=>{window.events=[];return performance.now()})
   active={id,lang,q,expected,responses:[]}
   report.runs.push(active)
   await b('Send').click()
   try{await b('Close analysis').waitFor({timeout:+(env.CASE_TIMEOUT||240000)})}
   catch{
     active.timeout=true
     const t=Date.now()
     await b('Stop').click()
     await b('Close analysis').waitFor()
     active.cancelMs=Date.now()-t
   }
   const snap=await p.evaluate(()=>({now:performance.now(),events:window.events,heap:performance.memory?.usedJSHeapSize}))
   active.ms=snap.now-start
   active.heap=snap.heap
   active.firstDraftMs=snap.events.find(e=>e.draft)?.at-start
   active.lastDraft=snap.events.filter(e=>e.draft).at(-1)?.draft
   active.events=snap.events.filter(e=>!e.draft).map(e=>({...e,at:e.at-start}))
   active.logs=await p.locator('.live-panel details p').allTextContents()
   active.cards=await p.locator('.live-results small').allTextContents()
   active.error=await p.locator('.live [role=alert]').allTextContents()
   const results=active.events.filter(e=>e.stage==='result')
   active.actual=(mode==="guided"?results.at(-1)?.rows?.map(r=>[r[1]]):results.at(-1)?.output)??null
   active.retries=active.logs.filter(s=>s.includes('Retrying ·')).length
   const same=(a,b)=>a&&b&&JSON.stringify(a.map(JSON.stringify).sort())===JSON.stringify(b.map(JSON.stringify).sort())
   active.correct=expected===null?null:!!(id==='rank'?JSON.stringify(active.actual)===JSON.stringify(expected):same(active.actual,expected))&&(id!=='multi'||results.length===2&&same(results[0].output,groups))
   active.verified=['source','prior'].includes(results.at(-1)?.evidence)&&!active.error.length
   console.log(id,lang,active.actual,active.correct,active.verified,active.retries,Math.round(active.ms))
   save()
   if(active.timeout)throw Error('Safety stop at case deadline')
 }
 }
} catch(e){report.stop=String(e);console.error(e);process.exitCode=1}
finally{save();await ctx?.close();server.close()}
