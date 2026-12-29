// Offline production build. Use a fresh browser per measurement.
import {chromium} from '@playwright/test'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import os from 'node:os'
const report={platform:os.platform(),cpu:os.cpus()[0].model,measurements:[]}
function rss(pid){
  if(process.platform!=='linux')return null
  const children=new Set([pid])
  let kb=0
  const processes=execFileSync('ps',['-e','-o','pid=,ppid=,rss='],{encoding:'utf8'}).trim().split('\n').map(line=>line.trim().split(/\s+/).map(Number))
  for(let i=0;i<6;i++)for(const [id,parent] of processes)if(children.has(parent))children.add(id)
  for(const [id,,size] of processes)if(children.has(id))kb+=size
  return Math.round(kb/1024)
}
for(const size of [1000,10000,100000])for(const engine of ['SQL','Python']){
 const browser=await chromium.launchServer({executablePath:process.env.CHROMIUM_PATH})
 const client=await chromium.connect(browser.wsEndpoint())
 const row={engine,size,expected:size/100*4950,requests:[],browser:client.version()}
 const page=await client.newPage({offline:true})
 page.on('request',req=>{if(/^https?:/.test(req.url()))row.requests.push(new URL(req.url()).origin)})
 const b=name=>page.getByRole('button',{name,exact:true})
 let timer
 try{
  await page.setContent(readFileSync('web/index.html','utf8'))
  const buffer=Buffer.from('Sequence,Flux\n'+Array.from({length:size},(_,i)=>[i+1,i%100].join(',')).join('\n'))
  row.baseMiB=row.peakMiB=rss(browser.process().pid)
  if(row.baseMiB)timer=setInterval(()=>{row.peakMiB=Math.max(row.peakMiB,rss(browser.process().pid))},250)
  const start=performance.now()
  await page.getByLabel('Message').drop({files:[{name:'Pulse.csv',mimeType:'text/csv',buffer}]})
  await page.getByLabel('Preview Pulse.csv').waitFor({timeout:60000})
  row.importMs=Math.round(performance.now()-start)
  await b('Analyze').click()
  await b(engine).click()
  await page.getByLabel('Message').fill('Total Flux')
  const before=performance.now()
  await b('Send').click()
  await page.locator('.live button[aria-label="Close analysis"],.drop-caption:not(:has(svg))').first().waitFor({timeout:120000})
  row.analysisMs=Math.round(performance.now()-before)
  const cell=page.locator('.live-results td').nth(1)
  if(await cell.count())row.actual=Number((await cell.innerText()).replaceAll(',',''))
  else row.error=(await page.locator('.live [role=alert],.drop-caption').allInnerTexts()).join(' ')
  row.check=await page.locator('.live-results small').allInnerTexts()
 }catch(e){row.error=String(e).slice(0,256)}
 finally{clearInterval(timer);await client.close();await browser.close()}
 row.pass=row.actual===row.expected&&!row.requests.length&&row.check?.[0]?.startsWith(engine+' · Checked')
 report.measurements.push(row)
 console.log(row)
 writeFileSync(process.argv[2]??'reports/engine_scale.json',JSON.stringify(report,null,2))
}
if(report.measurements.some(r=>!r.pass))process.exitCode=1
