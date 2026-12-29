import {test,expect,type Page} from '@playwright/test'
import {readQuery,isolatePython,verifyRows} from '../src/agent/custom'
const marker='SYNTHETIC_CANARY_427'
const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
test('B05 same-length cached CPU model must be authenticated before offering reuse',async({page})=>{
  await page.addInitScript(()=>{
    const bad=new File(['GGUF synthetic damage'],'x.gguf')
    Object.defineProperty(bad,'size',{value:397808192})
    Object.defineProperty(navigator.storage,'getDirectory',{value:async()=>({
      getDirectoryHandle:async()=>({getFileHandle:async(name:string)=>{
        if(!name.includes('0.5B'))throw Error('absent')
        return {getFile:async()=>bad}
      }})
    })})
  })
  await page.goto('/')
  await button(page,'Settings').click()
  await page.getByText('Add local model').click()
  const row=page.locator('.direct-row').filter({hasText:'0.5B'})
  console.log('CPU offered:',await row.innerText())
  await expect(row).not.toContainText('Use model',{timeout:1200})
  await expect(page.getByRole('alert')).toContainText(/integrity/i)
})
test('B06 hosted browser policy blocks unrelated fetch before routing',async({page})=>{
  let received=0
  await page.route('https://blocked.invalid/**',r=>{received++;return r.fulfill({body:'synthetic',headers:{'Access-Control-Allow-Origin':'*'}})})
  await page.goto('/')
  const outcome=await page.evaluate(async()=>{
    const events:string[]=[]
    document.addEventListener('securitypolicyviolation',e=>events.push(e.effectiveDirective))
    await fetch('https://blocked.invalid/policy').catch(()=>{})
    await new Promise(r=>setTimeout(r,100))
    return events
  })
  console.log('POLICY',received,outcome)
  expect(received).toBe(0)
  expect(outcome).toContain('connect-src')
})
test('B07 invalid local model metadata rejected before use',async({page})=>{
  await page.route('**/api/tags',r=>r.fulfill({json:{models:[{name:'safe:local',size:10},{name:'invalid:local',size:'100'}]}}))
  await page.goto('/')
  await button(page,'Settings').click()
  await page.getByLabel('Connect to Ollama').check()
  await expect(page.getByText('safe:local')).toBeVisible()
  console.log('INVALID displayed:',await page.getByText('invalid:local').count())
  await expect(page.getByText('invalid:local')).toHaveCount(0,{timeout:1000})
})
test('B06 bound generated execution and output shapes before submission',()=>{
  expect(()=>isolatePython('result = [[sum(range(2000000))]]')).toThrow()
  expect(()=>readQuery('SELECT '+Array(100).fill('c0').join(',')+' FROM t0')).toThrow()
  const wide=[Array(33).fill(1)]
  expect(()=>verifyRows(wide,wide)).toThrow()
})

import {authenticated,ggufHeader,boundedBytes,modelDestination} from '../src/ai/integrity'
import {createHash} from 'node:crypto'
test('streamed digest, truncation, import header, source and response limits',async()=>{
  const valid=Buffer.alloc(128)
  valid.write('GGUF')
  valid.writeUInt32LE(3,4)
  valid.writeBigUInt64LE(1n,8)
  valid.writeBigUInt64LE(1n,16)
  const hash=createHash('sha256').update(valid).digest('hex')
  expect(await authenticated(new Blob([valid]),128,hash)).toBe(true)
  expect(await ggufHeader(new Blob([valid]))).toBe(true)
  valid[60]=1
  expect(await authenticated(new Blob([valid]),128,hash)).toBe(false)
  expect(await authenticated(new Blob([valid.slice(0,20)]),128,hash)).toBe(false)
  valid.writeUInt32LE(0,4)
  expect(await ggufHeader(new Blob([valid]))).toBe(false)
  expect(await ggufHeader(new Blob(['GGUF']))).toBe(false)
  await expect(boundedBytes(new Response(valid),64)).rejects.toThrow('allowed size')
  expect(modelDestination('https://huggingface.co/model')).toBe(true)
  for(const url of ['https://huggingface.co.invalid/a','http://huggingface.co/a','https://unrelated.invalid/a'])
    expect(modelDestination(url)).toBe(false)
})

test('real browser CacheStorage rejects corrupted WebLLM config offline',async({page})=>{
  const url='https://huggingface.co/mlc-ai/Qwen2.5-Coder-7B-Instruct-q4f16_1-MLC/resolve/main/mlc-chat-config.json'
  await page.addInitScript(()=>{
    localStorage.setItem('siftella.webgpu.7b.v1','ready')
    Object.defineProperty(navigator,'gpu',{value:{requestAdapter:async()=>({
      features:new Set(['shader-f16']),limits:{maxBufferSize:2**31,maxStorageBufferBindingSize:2**30,maxComputeWorkgroupStorageSize:32768}
    })}})
  })
  const external:string[]=[]
  await page.route('https://**',r=>{external.push(r.request().url());return r.abort()})
  await page.goto('/')
  await page.evaluate(async url=>{await (await caches.open('webllm/config')).put(url,new Response('{}'))},url)
  await button(page,'Settings').click()
  await page.getByText('Add local model').click()
  await button(page,'Use Qwen 2.5 Coder · 7B WebGPU').click()
  await expect(page.getByRole('alert')).toContainText(/integrity/i,{timeout:12000})
  expect(await page.evaluate(async url=>!!await (await caches.open('webllm/config')).match(url),url)).toBe(false)
  expect(external).toEqual([])
})

test('loopback rejects redirects even to an allowed asset domain',async({page})=>{
  const outgoing:string[]=[]
  await page.route('https://**',r=>{outgoing.push(r.request().url());return r.abort()})
  await page.route('**/api/tags',r=>r.fulfill({status:307,headers:{location:'https://huggingface.co/redirect-test','Access-Control-Allow-Origin':'*'}}))
  await page.goto('/')
  await button(page,'Settings').click()
  await page.getByLabel('Connect to Ollama').check()
  await expect(page.getByRole('alert')).toContainText('Cannot reach Ollama')
  expect(outgoing).toEqual([])
})

test('scope canary, no outside traffic, failed response redaction, reset and dataset isolation',async({page})=>{
  test.setTimeout(65000)
  const messages:string[]=[],external:string[]=[]
  let failing=false
  await page.route('**/*',r=>{
    const u=new URL(r.request().url())
    if(u.origin==='http://127.0.0.1:1421')return r.continue()
    if(u.origin!=='http://127.0.0.1:11434'){external.push(u.origin);return r.abort()}
    if(u.pathname.endsWith('/tags'))return r.fulfill({json:{models:[{name:'safe:local',size:10}]}})
    if(u.pathname.endsWith('/show'))return r.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
    messages.push(r.request().postData()!)
    if(failing)return r.fulfill({status:400,json:{error:marker}})
    return r.fulfill({json:{message:{content:'Test reply'}}})
  })
  await page.goto('/')
  const attach=async(name:string,value:string)=>{
    await page.getByLabel('Message').drop({files:[{name,mimeType:'text/csv',buffer:Buffer.from('Location,Value\n'+value+',11\nOther,15')}]})
    await page.getByLabel('Preview '+name).waitFor()
  }
  const ask=async(q:string)=>{
    await page.getByLabel('Message').fill(q)
    await button(page,'Send').click()
    await page.getByLabel('Dismiss answer').waitFor()
  }
  await attach('A.csv',marker)
  for(const scope of ['summary','sample','none']){
    await button(page,'Settings').click()
    if(scope==='summary'){
      await page.getByLabel('Connect to Ollama').check()
      await page.locator('.model-choice').filter({hasText:'safe:local'}).click()
    }
    await page.getByLabel('Dataset context').selectOption(scope)
    await button(page,'Done').click()
    await ask('Check '+scope)
    expect(messages.at(-1)?.includes(marker)).toBe(scope==='sample')
    expect(messages.at(-1)?.includes('A.csv')).toBe(scope!=='none')
  }
  await button(page,'Settings').click()
  await page.getByLabel('Dataset context').selectOption('sample')
  await button(page,'Done').click()
  await ask('First dataset only')
  await button(page,'Settings').click()
  await page.getByText('Clear workspace').click()
  await attach('B.csv','NewLocation')
  await ask('Second dataset only')
  expect(messages.at(-1)).toContain('NewLocation')
  expect(messages.at(-1)).not.toContain(marker)
  expect(messages.at(-1)).not.toContain('First dataset only')
  failing=true
  await ask('Failure test')
  await expect(page.getByLabel('Local answer')).not.toContainText(marker)
  expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).not.toContain(marker)
  expect(external).toEqual([])
  console.log('CANARY',JSON.stringify({perRequest:messages.map(m=>m.includes(marker)),external}))
})

for(const action of ['cancel','deadline']){
  test('analysis worker termination on '+action,async({page})=>{
    test.setTimeout(70000)
    await page.addInitScript(action=>{
      const send=Worker.prototype.postMessage,terminate=Worker.prototype.terminate
      const tracked=new WeakSet<Worker>()
      Worker.prototype.postMessage=function(data:any,...args:any[]){
        if(data.cmd==='inspect')tracked.add(this)
        if(data.cmd==='sql'){sessionStorage.setItem('pending','yes');return}
        Reflect.apply(send,this,[data,...args])
      }
      Worker.prototype.terminate=function(){
        if(tracked.has(this))sessionStorage.setItem('terminated','yes')
        terminate.call(this)
      }
    },action)
    await page.goto('/')
    await page.context().setOffline(true)
    await button(page,'Analyze').click()
    await button(page,'Send').click()
    await page.waitForFunction(()=>sessionStorage.pending==='yes')
    if(action==='cancel')await button(page,'Stop').click()
    else await expect(page.getByRole('alert')).toContainText('exceeded 45 seconds',{timeout:55000})
    await expect.poll(()=>page.evaluate(()=>sessionStorage.terminated)).toBe('yes')
    await expect(page.locator('.live-results article')).toHaveCount(0)
  })
}

for(const lang of ['SQL','Python']){
  test(lang+' worker failures do not echo cell data into activity or repairs',async({page})=>{
    const calls:string[]=[]
    const out:string[]=[]
    page.on('console',m=>{if(m.text().includes(marker))out.push(m.type())})
    await page.route('http://127.0.0.1:11434/api/**',r=>{
      if(r.request().url().endsWith('/tags'))return r.fulfill({json:{models:[{name:'safe:local',size:10}]}})
      if(r.request().url().endsWith('/show'))return r.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
      calls.push(r.request().postData()!)
      const program=lang==='SQL'?{sql:'SELECT c9 FROM t0',check:'SELECT c9+0 FROM t0'}:
        {python:'result = [[int(r[0]) for r in rows]]',check:'result = [[int(rows[0][0])]]'}
      return r.fulfill({json:{message:{content:JSON.stringify({plan:'Inspect values',...program})}}})
    })
    await page.goto('/')
    await button(page,'Settings').click()
    await page.getByLabel('Connect to Ollama').check()
    await page.locator('.model-choice').filter({hasText:'safe:local'}).click()
    await button(page,'Done').click()
    await page.getByLabel('Message').drop({files:[{name:'Log.csv',mimeType:'text/csv',buffer:Buffer.from('Label,Value\n'+marker+',9\nOther,2')}]})
    await page.getByLabel('Preview Log.csv').waitFor()
    await button(page,'Analyze').click()
    await button(page,lang).click()
    await page.getByLabel('Message').fill('Inspect values')
    await button(page,'Send').click()
    await button(page,'Close analysis').waitFor()
    expect(calls).toHaveLength(3)
    expect(calls.join('')).not.toContain(marker)
    expect(out).toEqual([])
    await expect(page.locator('.live')).not.toContainText(marker)
    await expect(page.getByRole('alert')).toContainText('Generated calculation failed')
  })
}
