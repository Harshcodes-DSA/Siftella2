// Live integration check against the configured local Ollama model and a served site.
import {chromium} from '@playwright/test'
const model=process.argv[2]||'qwen2.5-coder:7b'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
 const p=await browser.newPage()
 p.on('response',async r=>{if(r.url().endsWith('/chat'))console.log((await r.json()).message?.content)})
 const b=name=>p.getByRole('button',{name,exact:true})
 await p.goto(process.argv[3]||'http://127.0.0.1:1424/')
 await b('Settings').click()
 await p.getByLabel('Connect to Ollama').check()
 await p.locator('.model-choice').filter({hasText:model}).click()
 await b('Done').click()
 await p.getByLabel('Message').drop({files:['tests/fixtures/Orders51.csv','tests/fixtures/Customers51.csv']})
 await p.getByLabel('Preview Customers51.csv').waitFor()
 await b('Analyze').click()
 await b('SQL').click()
 for(const [q,value] of [
  ['Join orders to customers by CustomerID. First sum Sales by Region, then return the difference between highest and lowest regional totals as one number.','40'],
  ['Double that difference. Return one number.','80']]){
  await p.getByLabel('Message').fill(q)
  await b('Send').click()
  await b('Close analysis').waitFor({timeout:1900000})
  const text=await p.locator('.live').innerText()
  console.log(text.slice(0,1800))
  const values=await p.locator('.live-results article').last().locator('td').allTextContents()
  if(values.length!==1||values[0]!==value)throw Error('Expected '+value)
  if(value==='40'&&await p.locator('.live-results article').count()<2)throw Error('Expected separate steps')
 }
}finally{await browser.close()}
