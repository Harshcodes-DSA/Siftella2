// Requires the model on local Ollama. Uses the same web build as the Windows wrapper.
import {chromium,expect} from '@playwright/test'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const model=process.argv[2]
if(!model)throw Error('Supply an installed model tag')
const pageBytes=readFileSync('web/index.html')
const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(pageBytes)})
await new Promise(resolve=>server.listen(1423,'127.0.0.1',resolve))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
const p=await browser.newPage()
p.setDefaultTimeout(30000)
const button=name=>p.getByRole('button',{name,exact:true})
p.on('response',async r=>{
 if(r.url().endsWith('/chat')) console.log('AI',r.status(),(await r.text()).slice(0,1000))
})
await p.goto('http://127.0.0.1:1423/')
await button('Settings').click()
await p.getByLabel('Connect to Ollama').check()
await p.locator('.model-choice').filter({hasText:model}).click()
await button('Done').click()
await p.getByLabel('Message').drop({files:'tests/fixtures/Monthly_Sales.csv'})
await p.getByLabel('Preview Monthly_Sales.csv').waitFor()
await button('Analyze').click()
for(const lang of ['SQL','Python']){
 const challenge=process.argv.includes('--correction')
 let repaired=false
 if(challenge){
   // Inject only the first response. Every repair must come from real inference.
   const bad=lang==='SQL'
     ?{plan:'Calculate monthly Sales range',sql:'SELECT MAX(c1) FROM t0',check:'SELECT c1 FROM t0 ORDER BY c1 DESC LIMIT 1'}
     :{plan:'Double the maximum Orders',python:'result = [[max(r[3] for r in rows)]]',check:'result = [[sorted([r[3] for r in rows])[-1]]]'}
   let first=true
   await p.route('**/api/chat',route=>{
     if(route.request().method()!=='POST')return route.continue()
     if(first){
       first=false
       console.log('Injected incorrect first response',bad)
       return route.fulfill({json:{message:{content:JSON.stringify(bad)}}})
     }
     if(route.request().postData().includes('Verification failed against cleaned data'))repaired=true
     return route.continue()
   })
 }
 await button(lang).click()
 await expect(p.getByLabel('Generate custom '+lang)).toBeChecked()
 const question=lang==='SQL'?'By how much did the highest monthly Sales exceed the lowest monthly Sales? Return a single number.':'What is twice the highest Orders count across all months? Return a single number.'
 console.log(model,lang,question,new Date())
 await p.getByLabel('Message').fill(question)
 await button('Send').click()
 await button('Close analysis').waitFor({timeout:720000})
 const expected=lang==='SQL'?'30,000':'680'
 const cells=await p.locator('.live-results td').allTextContents()
 console.log((await p.locator('.live').innerText()).slice(0,1000))
 if(challenge)await expect(p.locator('.live-results')).toContainText('Checked against cleaned data')
 await button('Code').click()
 const code=await p.locator('.live-code').innerText()
 console.log(code)
 if(challenge){
   await p.unroute('**/api/chat')
   expect(repaired).toBeTruthy()
 }
 if(cells.length!==1||cells[0]!==expected||!code.includes(lang==='SQL'?'verify.sql':'verify.py')||code.includes(lang==='SQL'?'analysis.py':'analysis.sql')){
  console.error('FAILED',lang);process.exitCode=1
 }else console.log('PASSED',lang)
 await button('Edit question').click()
}
}finally{await browser.close();server.close()}
