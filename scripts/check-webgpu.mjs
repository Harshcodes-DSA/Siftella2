// Optional hardware check. Downloads ~4.3 GB and disables networking for inference.
import {chromium,expect} from '@playwright/test'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const model='Qwen 2.5 Coder · 7B WebGPU'
const pageBytes=readFileSync('web/index.html')
const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(pageBytes)})
await new Promise(resolve=>server.listen(1423,'127.0.0.1',resolve))
const browser=await chromium.launch({headless:process.env.HEADLESS==="1",executablePath:process.env.CHROMIUM_PATH})
try{
const p=await browser.newPage()
p.setDefaultTimeout(30000)
const button=name=>p.getByRole('button',{name,exact:true})
const contacts=[]
p.on('request',r=>{if(/^https?:/.test(r.url())&&/:(11434|11435)\//.test(r.url()))contacts.push(r.url())})
await p.goto('http://127.0.0.1:1423/')
await button('Settings').click()
await button('Add local model').click()
await p.getByLabel('Allow model downloads').check()
await expect(p.locator('.gpu-model')).not.toContainText('Checking WebGPU')
const download=button('Download '+model)
if(!await download.isEnabled())throw Error(await p.locator('.gpu-model').innerText())
await download.click()
await button('Active '+model).or(p.getByRole('alert')).first().waitFor({timeout:3600000})
if(await p.getByRole('alert').count())throw Error(await p.getByRole('alert').first().innerText())
await p.context().setOffline(true)
await button('Done').click()
await p.getByLabel('Message').drop({files:'tests/fixtures/Monthly_Sales.csv'})
await p.getByLabel('Preview Monthly_Sales.csv').waitFor()
await button('Analyze').click()
for(const lang of ['SQL','Python']){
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
 await button('Code').click()
 const code=await p.locator('.live-code').innerText()
 console.log(code)
 if(cells.length!==1||cells[0]!==expected||!code.includes(lang==='SQL'?'verify.sql':'verify.py')||code.includes(lang==='SQL'?'analysis.py':'analysis.sql')){
  console.error('FAILED',lang);process.exitCode=1
 }else console.log('PASSED',lang)
 await button('Edit question').click()
}
expect(contacts).toEqual([])
}finally{await browser.close();server.close()}
