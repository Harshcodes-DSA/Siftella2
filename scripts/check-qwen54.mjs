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
const files=['Invoices54','Accounts54'].map(f=>'tests/fixtures/'+f+'.csv')
const records=f=>readFileSync(f,'utf8').trim().split(/\r?\n/).slice(1).map(r=>r.split(','))
const gold=new Set(records(files[1]).filter(r=>r[1]==='Gold').map(r=>r[0]))
const invoices=records(files[0]).filter(r=>r[4]==='Paid'&&gold.has(r[1]))
const net=invoices.reduce((n,r)=>n+Number(r[2])-Number(r[3]),0)
console.log('Reference',invoices.length,net)
for(const lang of process.argv[3]?[process.argv[3]]:['SQL','Python']){
 const p=await browser.newPage()
 const b=name=>p.getByRole('button',{name,exact:true})
 try{
  p.on('response',async r=>{
    if(r.url().endsWith('/chat')&&r.request().method()==='POST'){
      const data=await r.json()
      console.log(data.model,data.created_at,data.message?.content)
    }
  })
  await p.goto('http://127.0.0.1:1423/')
  await b('Settings').click()
  await p.getByLabel('Connect to Ollama').check()
  await p.locator('.model-choice').filter({hasText:model}).click()
  await b('Done').click()
  await p.getByLabel('Message').drop({files})
  await p.getByLabel('Preview Accounts54.csv').waitFor()
  await b('Analyze').click()
  await b(lang).click()
  await expect(p.getByLabel('Generate custom '+lang)).toBeChecked()
  for(const [q,value] of [
    ["Join invoices to accounts by AccountID. For Paid invoices from Gold tier accounts only, sum Gross minus Refund. Return one number.",net],
    ['Double that result.',2*net]
  ]){
    console.log(lang,q)
    await p.getByLabel('Message').fill(q)
    await b('Send').click()
    await b('Close analysis').waitFor({timeout:900000})
    console.log((await p.locator('.live').innerText()).slice(-1500))
    const cells=await p.locator('.live-results td').allTextContents()
    const checked=await p.locator('.live-results').allTextContents()
    await b('Code').click()
    const code=await p.locator('.live-code').innerText()
    console.log(code)
    expect(cells).toEqual([value.toLocaleString('en-US')])
    expect(code).toContain(lang==='SQL'?'verify.sql':'verify.py')
    expect(code).not.toContain(lang==='SQL'?'analysis.py':'analysis.sql')
    if(value!==net){
      expect(code).toMatch(/\bprev\b/i)
      expect(checked.join('')).toContain('Checked against previous result')
    }
    console.log('PASS',lang,value)
  }
 }catch(e){console.error('FAIL',lang,e);process.exitCode=1}
 finally{await p.close()}
}
}finally{await browser.close();server.close()}
