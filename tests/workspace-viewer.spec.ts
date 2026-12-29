import {test,expect} from '@playwright/test'

for(const language of ['SQL','Python'])test(language+' viewer uses worker execution, copies the full active program and preserves steps',async({page})=>{
 test.setTimeout(60000)
 await page.addInitScript(()=>{
   const Old=window.Worker
   window.Worker=class extends Old{
     constructor(url:string|URL,opts?:WorkerOptions){
       super(url,opts)
       this.addEventListener('message',e=>{
         if(e.data.stage==='execution') (window as any).lastScript=e.data.execution
       })
     }
   }
 })
 const b=(name:string)=>page.getByRole('button',{name,exact:true})
 await page.goto('/')
 await b('Analyze').click()
 await b(language).click()
 await b('Send').click()
 await b('Close analysis').waitFor()
 await expect(b('Results')).toHaveAttribute('aria-pressed','true')
 await expect(page.locator('.live-results article')).toHaveCount(2)
 await b('Code').click()
 await expect(b('Analysis Code')).toHaveAttribute('aria-pressed','true')
 const script=await page.evaluate(()=>(window as any).lastScript)
 expect(script.language).toBe(language)
 const viewer=page.locator('.live-code')
 await expect(viewer.locator('.syntax-keyword').first()).toBeVisible()
 await expect(viewer.locator('.editor-line').first()).toHaveAttribute('data-line','1')
 await b('Copy Code').click()
 await expect(b('Copied')).toBeVisible()
 expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe(script.analysis)
 if(language==='Python'){
   await b('Expand code').click()
   expect(await viewer.locator('code').textContent()).toBe(script.analysis)
   await b('Collapse code').click()
 }
 await page.locator('.live li button').first().click()
 await expect(page.locator('.step-note')).toContainText('Step 1')
 await b('Verification Code').click()
 await expect(viewer).toContainText('no separate verification script')
 await b('Analysis Code').click()
 await page.setViewportSize({width:1440,height:1050})
 await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
 await page.waitForTimeout(350)
 await page.screenshot({path:'test-results/viewer-'+language+'.png'})
 await page.setViewportSize({width:390,height:844})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
 await page.setViewportSize({width:390,height:1160})
 await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
 await page.waitForTimeout(350)
 await page.screenshot({path:'test-results/mobile-'+language+'.png'})
})

test('custom SQLite shows the runtime replacement for a duplicate check',async({page})=>{
 const b=(name:string)=>page.getByRole('button',{name,exact:true})
 const sql='SELECT SUM(c1) FROM t0'
 await page.route('http://127.0.0.1:11434/api/**',r=>{
   const endpoint=r.request().url().split('/').pop()
   return r.fulfill({json:endpoint==='tags'?{models:[{name:'coder',size:1}]}:endpoint==='show'?{model_info:{'general.architecture':'qwen2'}}:{message:{content:JSON.stringify({plan:'Sum',sql,check:sql})}}})
 })
 await page.goto('/')
 await b('Settings').click()
 await page.getByLabel('Connect to Ollama').check()
 await page.locator('.model-choice').filter({hasText:'coder'}).click()
 await b('Done').click()
 await page.getByLabel('Message').drop({files:'tests/fixtures/Monthly_Sales.csv'})
 await page.getByLabel('Preview Monthly_Sales.csv').waitFor()
 await b('Analyze').click()
 await page.getByLabel('Message').fill('Sum Sales')
 await b('Send').click()
 await b('Close analysis').waitFor()
 await expect(page.locator('.live-results')).toContainText('Semantic verification incomplete')
 await b('Code').click()
 const source=page.locator('.editor-source code')
 expect(await source.textContent()).toBe(sql)
 await b('Verification Code').click()
 const check='SELECT (AVG(c1) * COUNT(c1)) FROM t0'
 expect(await source.textContent()).toBe(check)
 await b('Copy Code').click()
 await expect(b('Copied')).toBeVisible()
 expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe(check)
})

test('custom Python verification shows the sandbox script and excludes the payload',async({page})=>{
 const b=(name:string)=>page.getByRole('button',{name,exact:true})
 await page.route('http://127.0.0.1:11434/api/**',r=>{
   const endpoint=r.request().url().split('/').pop()
   const program={plan:'Total',python:'result = [[sum(r[1] for r in rows)]]',
     check:'amount = 0\nfor r in rows:\n    amount += r[1]\nresult = [[amount]]'}
   return r.fulfill({json:endpoint==='tags'?{models:[{name:'coder',size:1}]}:endpoint==='show'?{model_info:{'general.architecture':'qwen2'}}:{message:{content:JSON.stringify(program)}}})
 })
 await page.goto('/')
 await b('Settings').click()
 await page.getByLabel('Connect to Ollama').check()
 await page.locator('.model-choice').filter({hasText:'coder'}).click()
 await b('Done').click()
 await page.getByLabel('Message').drop({files:'tests/fixtures/Monthly_Sales.csv'})
 await page.getByLabel('Preview Monthly_Sales.csv').waitFor()
 await b('Analyze').click()
 await b('Python').click()
 await page.getByLabel('Message').fill('Sum Sales')
 await b('Send').click()
 await b('Close analysis').waitFor()
 await expect(page.locator('.live-results')).toContainText('320,000')
 await b('Code').click()
 await b('Verification Code').click()
 const text=await page.locator('.editor-source code').textContent()
 expect(text).toContain('    for user_r in user_rows:\n        user_amount += user_r[1]')
 expect(text).toContain('json.loads(payload)')
 expect(text).not.toContain('January')
})
