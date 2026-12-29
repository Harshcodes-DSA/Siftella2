import {test,expect,type Page} from '@playwright/test'
const b=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
async function attach(p:Page){
  await p.getByLabel('Message').drop({files:['tests/fixtures/Orders51.csv','tests/fixtures/Customers51.csv']})
  await p.getByLabel('Preview Customers51.csv').waitFor()
  await b(p,'Analyze').click()
}
async function ask(p:Page,q:string){
  await p.getByLabel('Message').fill(q)
  await b(p,'Send').click()
  await b(p,'Close analysis').waitFor({timeout:15000})
}
test('guided grouping looks up customer regions and keeps ranking context',async({page:p})=>{
  await p.goto('/')
  await attach(p)
  await ask(p,'Total Sales by Region')
  await expect(p.locator('.live-results')).toContainText('South110')
  await ask(p,'Top 1')
  await expect(p.locator('.live-results tbody tr')).toHaveCount(1)
  await expect(p.locator('.live-results')).toContainText('North150')
})
for(const lang of ['SQL','Python']){
 test(lang+' joins files, feeds verified steps forward and keeps prior rows local',async({page:p})=>{
  const prompts:string[]=[]
  const sql=lang==='SQL'
  const steps=sql?[
    {plan:'Sum sales by region',sql:'SELECT b.c1,SUM(a.c2) FROM t0 a JOIN t1 b ON a.c1=b.c0 GROUP BY b.c1 ORDER BY b.c1',check:'SELECT b.c1,TOTAL(a.c2) FROM t1 b JOIN t0 a ON a.c1=b.c0 GROUP BY b.c1 ORDER BY b.c1'},
    {plan:'Calculate range',sql:'SELECT MAX(c1)-MIN(c1) FROM s0',check:'SELECT MAX(c1)-MIN(c1) FROM (SELECT c1 FROM s0)'}
  ]:[
    {plan:'Sum sales by region',python:'result = [[g,sum(a[2] for a in rows for b in tables[1] if a[1]==b[0] and b[1]==g)] for g in ["North","South"]]',check:'result = [[g,sum([r[2] for c in tables[1] for r in tables[0] if c[1]==g and r[1]==c[0]])] for g in ["North","South"]]'},
    {plan:'Calculate totals',python:'result = [[sum(r[1] for r in steps[0])]]',check:'result = [[sum([x[1] for x in steps[0]])]]'}
  ]
  const follow=sql?{plan:'Double',sql:'SELECT 2*c0 FROM prev',check:'SELECT c0+c0 FROM prev'}:
    {plan:'Double',python:'result = [[2*prev[0][0]]]',check:'result = [[prev[0][0]+prev[0][0]]]'}
  await p.route('http://127.0.0.1:11434/api/**',r=>{
    if(r.request().url().endsWith('/tags'))return r.fulfill({json:{models:[{name:'coder',size:1}]}})
    if(r.request().url().endsWith('/show'))return r.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
    prompts.push(r.request().postData()!)
    return r.fulfill({json:{message:{content:JSON.stringify(prompts.length===1?{steps}:follow)}}})
  })
  await p.goto('/')
  await b(p,'Settings').click()
  await p.getByLabel('Connect to Ollama').check()
  await p.locator('.model-choice').filter({hasText:'coder'}).click()
  await b(p,'Done').click()
  await attach(p)
  await b(p,lang).click()
  await ask(p,sql?'Sum Sales by Region, then calculate the range':'Sum Sales by Region, then calculate the total')
  await expect(p.locator('.live-results article')).toHaveCount(2)
  await expect(p.locator('.live-results article').first().locator('tbody tr')).toHaveText(['North150','South110'])
  await expect(p.locator('.live-results small')).toHaveText([/Verified · Checked against cleaned data/,/Verified · Checked against cleaned data/])
  expect(prompts[0]).toContain('many to one')
  if(sql)expect(prompts[0]).toContain('CREATE TABLE t0 (c0 TEXT, c1 TEXT, c2 REAL)')
  await ask(p,'Double that')
  await expect(p.locator('.live-results td')).toHaveText(sql?'80':'520')
  expect(prompts[1]).toContain('previous verified result')
  await expect(p.locator('.live-results')).toContainText('Checked against previous result')
  expect(prompts[1]).not.toContain('Customer_ID')
  expect(prompts.join('')).not.toContain('North')
  await b(p,'Close analysis').click()
  await ask(p,'Double that')
  expect(prompts[2]).not.toContain('Sum Sales by')
  await expect(p.locator('.live-results')).toHaveCount(0)
 })
}

test('guided joins reject repeated dimension keys',async({page:p})=>{
  await p.goto('/')
  await p.getByLabel('Message').drop({files:[
    {name:'Orders.csv',mimeType:'text/csv',buffer:Buffer.from('CustomerID,Sales\nC1,10\nC1,20\nC2,40')},
    {name:'Customers.csv',mimeType:'text/csv',buffer:Buffer.from('CustomerID,Region\nC1,North\nC1,East\nC2,South')}
  ]})
  await p.getByLabel('Preview Customers.csv').waitFor()
  await b(p,'Analyze').click()
  await ask(p,'Total Sales by Region')
  await expect(p.locator('.live [role=alert]')).toContainText('Cannot safely match')
  await expect(p.locator('.live-results')).toHaveCount(0)
})

for(const lang of ['SQL','Python']){
 test(lang+' catches two matching inflated regional totals and repairs them',async({page:p})=>{
  const requests:string[]=[]
  await p.route('http://127.0.0.1:11434/api/**',r=>{
    if(r.request().url().endsWith('/tags'))return r.fulfill({json:{models:[{name:'coder',size:1}]}})
    if(r.request().url().endsWith('/show'))return r.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
    requests.push(r.request().postData()!)
    const factor=requests.length===1?'*2':''
    const program=lang==='SQL'?{
      sql:'SELECT b.c1,SUM(a.c2)'+factor+' FROM t0 a JOIN t1 b ON a.c1=b.c0 GROUP BY b.c1 ORDER BY b.c1',
      check:'SELECT b.c1,TOTAL(a.c2)'+factor+' FROM t1 b JOIN t0 a ON a.c1=b.c0 GROUP BY b.c1 ORDER BY b.c1'
    }:{
      python:'result = [[g,sum(a[2] for a in rows for b in tables[1] if a[1]==b[0] and b[1]==g)'+factor+'] for g in ["North","South"]]',
      check:'result = [[g,sum([a[2] for b in tables[1] for a in rows if b[1]==g and a[1]==b[0]])'+factor+'] for g in ["North","South"]]'
    }
    return r.fulfill({json:{message:{content:JSON.stringify({plan:'Regional sales',...program})}}})
  })
  await p.goto('/')
  await b(p,'Settings').click()
  await p.getByLabel('Connect to Ollama').check()
  await p.locator('.model-choice').filter({hasText:'coder'}).click()
  await b(p,'Done').click()
  await attach(p)
  await b(p,lang).click()
  await ask(p,'Total Sales by Region')
  expect(requests).toHaveLength(2)
  expect(requests[1]).toContain('Grouped verification failed')
  await expect(p.locator('.live-results tbody tr')).toHaveText(['North150','South110'])
  await expect(p.locator('.live-results')).toContainText('Checked against cleaned data')
 })
}
