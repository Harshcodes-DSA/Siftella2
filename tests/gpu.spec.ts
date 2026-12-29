import {test,expect,type Page} from '@playwright/test'
const name='Qwen 2.5 Coder · 7B WebGPU'
async function open(page:Page){
  await page.goto('/')
  await page.getByLabel('Settings').click()
  await page.getByText('Add local model').click()
  await page.getByLabel('Allow model downloads').check()
  return page.getByRole('button',{name:'Download '+name})
}
test('no adapter blocks the large transfer',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:{requestAdapter:async()=>null}}))
  const button=await open(page)
  await expect(button).toBeDisabled()
  await expect(page.locator('.gpu-model')).toContainText('No hardware')
})
async function compatible(page:Page){
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'gpu',{value:{requestAdapter:async()=>({
      features:new Set(['shader-f16']),limits:{maxBufferSize:2**31,maxStorageBufferBindingSize:2**30,maxComputeWorkgroupStorageSize:32768}
    })}})
    Object.defineProperty(navigator.storage,'estimate',{value:async()=>({quota:10**10,usage:0})})
  })
}
test('real WebLLM worker requests the 7B config and cancels',async({page})=>{
  await compatible(page)
  let release!:()=>void
  const gate=new Promise<void>(r=>release=r)
  await page.route('https://huggingface.co/**',async route=>{await gate;await route.abort()})
  const button=await open(page)
  const request=page.waitForRequest(/Qwen2.5-Coder-7B-Instruct-q4f16_1-MLC.*mlc-chat-config.json/,{timeout:12000})
  await button.click()
  try{
    await request
    await page.getByRole('button',{name:'Cancel',exact:true}).click()
    await expect(button).toBeEnabled()
  }finally{release()}
})
for(const language of ['SQL','Python']){
  test(language+' executes alone with simulated WebGPU inference',async({page})=>{
    await compatible(page)
    const requests:string[]=[]
    page.on('request',r=>{if(/1143[45]/.test(r.url().slice(0,45)))requests.push(r.url())})
    await page.addInitScript(()=>{
      const send=Worker.prototype.postMessage
      Worker.prototype.postMessage=function(message:any,...rest:any[]){
        if(message?.cmd==='load'&&'downloads' in message){
          setTimeout(()=>this.dispatchEvent(new MessageEvent('message',{data:{answer:''}})),10)
        }else if(message?.cmd==='generate'&&message.code){
          const sql=message.messages[0].content.includes('SQLite')
          const answer=JSON.stringify(sql?
            {plan:'Sales range',sql:'SELECT MAX(c1)-MIN(c1) FROM t0',check:'SELECT (SELECT MAX(c1) FROM t0)-(SELECT MIN(c1) FROM t0)'}:
            {plan:'Twice peak orders',python:'result = [[2 * max(r[3] for r in rows)]]',check:'result = [[2 * sorted(r[3] for r in rows)[-1]]]'})
          setTimeout(()=>this.dispatchEvent(new MessageEvent('message',{data:{answer}})),10)
        }else Reflect.apply(send,this,[message,...rest])
      }
    })
    const b=(n:string)=>page.getByRole('button',{name:n,exact:true})
    await (await open(page)).click()
    await expect(b('Active '+name)).toBeVisible()
    await b('Done').click()
    await page.context().setOffline(true)
    await page.getByLabel('Message').drop({files:'tests/fixtures/Monthly_Sales.csv'})
    await page.getByLabel('Preview Monthly_Sales.csv').waitFor()
    await b('Analyze').click()
    await b(language).click()
    await page.getByLabel('Message').fill(language==='SQL'?'Range of Sales':'Twice peak orders')
    await b('Send').click()
    await expect(page.locator('.live-results td')).toHaveText(language==='SQL'?'30,000':'680',{timeout:15000})
    await b('Code').click()
    await expect(page.locator('.live-code')).toContainText(language==='SQL'?'verify.sql':'verify.py')
    await expect(page.locator('.live-code')).not.toContainText(language==='SQL'?'analysis.py':'analysis.sql')
    expect(requests).toEqual([])
  })
}
