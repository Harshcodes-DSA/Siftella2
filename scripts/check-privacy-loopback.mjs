import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {chromium} from '@playwright/test'
import assert from 'node:assert/strict'
const marker='LOOPBACK_SYNTHETIC_85'
const app=await readFile('web/index.html')
const pageServer=createServer((req,res)=>{
  if(req.url!=='/')return res.writeHead(404).end()
  res.setHeader('content-type','text/html')
  res.end(app)
})
pageServer.listen(0,'127.0.0.1')
await once(pageServer,'listening')
const site='http://127.0.0.1:'+pageServer.address().port
const calls=[]
const api=createServer(async(req,res)=>{
  if(req.headers.origin!==site)return res.writeHead(403).end()
  res.setHeader('Access-Control-Allow-Origin',site)
  res.setHeader('Access-Control-Allow-Headers','Content-Type')
  res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS')
  if(req.method==='OPTIONS')return res.writeHead(204).end()
  let body=''
  for await(const chunk of req)body+=chunk
  calls.push({url:req.url,marker:body.includes(marker),filename:body.includes('Canary.csv'),credentials:!!(req.headers.cookie||req.headers.authorization),referrer:!!req.headers.referer})
  res.setHeader('Content-Type','application/json')
  res.end(JSON.stringify(req.url==='/api/tags'?{models:[{name:'local:mock',size:1}]}:req.url==='/api/show'?{model_info:{'general.architecture':'test'}}:{message:{content:'Synthetic answer'}}))
})
let browser
try{
  api.listen(11434,'127.0.0.1')
  await once(api,'listening')
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  const p=await browser.newPage({reducedMotion:'reduce'})
  const outside=[]
  await p.route('**/*',r=>{
    const url=new URL(r.request().url())
    if([site,'http://127.0.0.1:11434'].includes(url.origin))return r.continue()
    outside.push(url.origin)
    return r.abort()
  })
  await p.goto(site)
  const b=name=>p.getByRole('button',{name,exact:true})
  await p.getByLabel('Message').drop({files:[{name:'Canary.csv',mimeType:'text/csv',buffer:Buffer.from('Label,Amount\n'+marker+',42\nTest,9')}]})
  await p.getByLabel('Preview Canary.csv').waitFor()
  for(const scope of ['summary','sample','none']){
    await b('Settings').click()
    if(scope==='summary'){
      await p.getByLabel('Connect to Ollama').check()
      await p.locator('.model-choice').filter({hasText:'local:mock'}).click()
    }
    await p.getByLabel('Dataset context').selectOption(scope)
    await b('Done').click()
    await p.getByLabel('Message').fill('Show scope '+scope)
    await b('Send').click()
    await p.getByLabel('Dismiss answer').waitFor()
    assert.equal(calls.at(-1).url,'/api/chat')
    assert.equal(calls.at(-1).marker,scope==='sample')
    assert.equal(calls.at(-1).filename,scope!=='none')
  }
  assert.equal(calls.some(c=>c.credentials||c.referrer),false)
  assert.deepEqual(outside,[])
  console.log(JSON.stringify({calls,outside}))
}finally{await browser?.close();api.close();pageServer.close()}
