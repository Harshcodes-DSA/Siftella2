import {expect,test} from '@playwright/test'

test('Ollama uses the saved model, scoped context and session history only',async({page})=>{
  const calls:string[]=[]
  const chats:{messages:{content:string}[],options:{num_predict:number}}[]=[]
  let remote=false
  await page.route('http://127.0.0.1:11434/api/**',route=>{
    const method=route.request().url().split('/').pop()!
    calls.push(method)
    if(method==='chat') chats.push(route.request().postDataJSON())
    return route.fulfill({json:method==='tags'?{models:[{name:'test:local',size:1000},{name:'foreign:cloud',size:5}]}:
      method==='show'?{remote_host:remote?'https://example.org':'',model_info:{'general.architecture':'qwen2'}}:
      {message:{content:'Local reply '+chats.length}}})
  })
  await page.goto('/')
  const settings=()=>page.getByLabel('Settings').click()
  const done=()=>page.getByText('Done',{exact:true}).click()
  async function ask(q:string){
    await page.getByLabel('Message').fill(q)
    await page.getByLabel('Send',{exact:true}).click()
    await page.getByLabel('Dismiss answer').waitFor()
  }
  await settings()
  expect(calls).toEqual([])
  await page.getByLabel('Connect to Ollama').check()
  await page.locator('.model-choice').filter({hasText:'test:local'}).click()
  await expect(page.getByText('foreign:cloud')).toHaveCount(0)
  await page.getByLabel('Reply limit').selectOption('128')
  await done()
  await page.reload()
  await ask('Explain the files')
  expect(chats[0].messages[0].content).toContain('4830')
  expect(chats[0].messages[0].content).not.toContain('"sample"')
  expect(chats[0].options.num_predict).toBe(128)
  await ask('Can you elaborate?')
  expect(chats[1].messages[2].content).toBe('Local reply 1')
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('Explain the files')
  await settings()
  await page.getByLabel('Dataset context').selectOption('sample')
  await done()
  await ask('Share samples')
  expect(chats[2].messages[0].content).toContain('"sample"')
  await settings()
  await page.getByLabel('Dataset context').selectOption('none')
  await page.getByLabel('Remember last').uncheck()
  await done()
  await ask('hello')
  await ask('hi')
  expect(chats[4].messages).toHaveLength(2)
  expect(chats[4].messages[0].content).not.toContain('4830')
  remote=true
  await ask('do not share')
  await expect(page.getByLabel('Local answer')).toContainText('Cannot verify')
  expect(chats).toHaveLength(5)
  await settings()
  await page.getByText('Reset AI settings').click()
  expect(await page.evaluate(()=>localStorage.length)).toBe(0)
})

test('library searches, filters, estimates memory and gates downloads',async({page})=>{
  await page.goto('/')
  await page.getByLabel('Settings').click()
  await page.getByText('Add local model').click()
  await page.getByLabel('Search models').fill('QWEN')
  await page.getByText('Coding',{exact:true}).click()
  await expect(page.locator('.catalog .model-line')).toHaveCount(4)
  await page.getByLabel('System RAM').selectOption('4')
  await expect(page.locator('.catalog')).toContainText('Check memory')
  await expect(page.locator('.catalog')).toContainText('Likely fits')
  await expect(page.locator('.catalog button').first()).toBeDisabled()
})

test('model transfers can pause, resume, cancel and recover from errors',async({page})=>{
  let count=0
  let release!:()=>void
  const hold=new Promise<void>(resolve=>{release=resolve})
  await page.route('http://127.0.0.1:11434/api/**',async route=>{
    if(route.request().url().endsWith('/tags'))return route.fulfill({json:{models:[]}})
    expect(route.request().postDataJSON()).toEqual({model:'qwen2.5:0.5b',stream:true})
    if(++count<3) await hold
    await route.fulfill({body:'{"error":"Out of space"}\n',contentType:'application/x-ndjson'})
  })
  await page.goto('/')
  await page.getByLabel('Settings').click()
  await page.getByText('Add local model').click()
  await page.getByLabel('Connect to Ollama').check()
  await page.getByLabel('Allow model downloads').check()
  const download=page.getByRole('button',{name:'Download',exact:true}).first()
  await download.click()
  await expect.poll(()=>count).toBe(1)
  await page.getByText('Pause',{exact:true}).click()
  await page.getByText('Resume',{exact:true}).click()
  await expect.poll(()=>count).toBe(2)
  await page.getByText('Cancel',{exact:true}).click()
  release()
  await download.click()
  await expect(page.getByRole('alert')).toContainText('Out of space')
  await expect(download).toBeEnabled()
})

test('offline connection failure is visible and a cancelled reply stays dismissed',async({page})=>{
  let offline=true
  let release!:()=>void
  const hold=new Promise<void>(resolve=>{release=resolve})
  await page.route('http://127.0.0.1:11434/api/**',async route=>{
    if(offline)return route.abort()
    if(route.request().url().endsWith('/tags'))return route.fulfill({json:{models:[{name:'test:local',size:10}]}})
    if(route.request().url().endsWith('/show'))return route.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
    await hold
    return route.fulfill({json:{message:{content:'Late response'}}})
  })
  await page.goto('/')
  await page.getByLabel('Settings').click()
  await page.getByLabel('Connect to Ollama').check()
  await expect(page.getByRole('alert')).toContainText('Cannot reach Ollama')
  offline=false
  await page.getByLabel('Refresh installed models').click()
  await page.locator('.model-choice').filter({hasText:'test:local'}).click()
  await page.getByText('Clear workspace').click()
  await page.getByLabel('Message').fill('hello')
  const request=page.waitForRequest('**/api/chat')
  await page.getByLabel('Send',{exact:true}).click()
  await request
  await page.getByText('Cancel',{exact:true}).click()
  release()
  await expect(page.getByLabel('Message')).toHaveValue('hello')
  await expect(page.getByLabel('Local answer')).toHaveCount(0)
})

test('desktop starts bundled runtime and keeps the external connection separate',async({page})=>{
  await page.addInitScript(()=>{
    Object.assign(window,{__TAURI_INTERNALS__:{invoke:async(name:string)=>{
      if(name!=='ensure_runtime')throw Error('Unexpected command')
      sessionStorage.setItem('started','yes')
    }}})
  })
  const ports:string[]=[]
  await page.route(/127\.0\.0\.1:1143[45]\/api\/tags/,route=>{
    ports.push(new URL(route.request().url()).port)
    return route.fulfill({json:{models:[]}})
  })
  await page.goto('/')
  await page.getByLabel('Settings').click()
  await expect(page.getByLabel('Runtime',{exact:true})).toHaveValue('internal')
  await page.getByLabel('Connect to Ollama').check()
  await expect(page.getByText('Ollama connected')).toBeVisible()
  expect(await page.evaluate(()=>sessionStorage.getItem('started'))).toBe('yes')
  await page.getByLabel('Connect to Ollama').uncheck()
  await page.getByLabel('Runtime',{exact:true}).selectOption('external')
  await page.getByLabel('Connect to Ollama').check()
  await expect(page.getByText('Ollama connected')).toBeVisible()
  expect(ports).toEqual(['11435','11434'])
})
