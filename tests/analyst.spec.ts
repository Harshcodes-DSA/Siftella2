import { expect, test, type Page } from '@playwright/test'
import { answer } from '../src/ai/answer'
import { defaults } from '../src/cleaning/clean'
import { samples } from '../src/imports/data'

const ask = async(page:Page,question:string)=>{
  const input=page.getByLabel('Message')
  await input.fill(question)
  await page.getByLabel('Send',{exact:true}).click()
  const result=page.getByLabel('Local answer')
  await expect(result.getByRole('heading',{name:question,level:2,exact:true})).toBeVisible()
  await expect(result.getByText('New request')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  return result
}

test('the sample question includes both cleaned sheets and respects date and field names',()=>{
  const sources=samples.map(f=>({file:f.name,table:f.tables[0],options:defaults(f.tables[0])}))
  const check=(question:string)=>answer({sources,question}).findings
  const result=check('Compare sales and expenses by month.')
  expect(result.map(f=>f.headline)).toEqual(['Total Amount · 4,830','Total Expense · 425'])
  expect(result.map(f=>f.detail)).toEqual(['Month · 2025-01','Month · 2025-01'])
  expect(check('What is the total expense for Supplies?')[0].headline).toContain('300')
  expect(check('What was the total sales in January?')[0].headline).toContain('4,830')
  expect(check('How many duplicate rows are there?').map(f=>f.headline)).toEqual(['0 duplicate rows','1 duplicate row'])
  expect(check('What is the average amount?')[0].headline).toBe('Average Amount · 805')
  expect(check('What is the total profit?')).toEqual([])
  expect(check('Predict sales for next year')).toEqual([])
  expect(check('How many missing values are there?')[1].headline).toBe('1 missing value')
})

test('offline questions, monthly comparisons, filters, edits and invalidation',async({page,context})=>{
  await page.setViewportSize({width:1440,height:860})
  await page.goto('/')
  await page.evaluate(()=>document.fonts.ready)
  const calls:string[]=[]
  page.on('request',req=>{if(/^https?:/.test(req.url())) calls.push(req.url())})
  await context.setOffline(true)
  await page.getByLabel('Message').drop({files:'tests/fixtures/Monthly_Sales.csv'})
  await expect(page.getByLabel('Preview Monthly_Sales.csv')).toBeVisible()
  await expect(await ask(page,'What are the total sales?')).toContainText('320,000')
  await expect(await ask(page,'Average sales')).toContainText('53,333.3333')
  await expect(await ask(page,'How many rows are in this file?')).toContainText('Row count · 6')
  await expect(await ask(page,'What are the total sales for June?')).toContainText('Total Sales · 70,000')
  await expect(await ask(page,'What are the total sales for August?')).toContainText('couldn’t match')
  await expect(await ask(page,'Compare sales and expenses by month.')).toContainText('June70,00040,000')
  const result=await ask(page,'Which month had the highest sales?')
  await expect(result).toContainText('June · 70,000')
  await expect(result.getByRole('row')).toHaveCount(7)
  await page.screenshot({path:'test-results/answer.png'})
  await page.setViewportSize({width:390,height:844})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
  await page.screenshot({path:'test-results/answer-mobile.png'})
  await result.getByText('Edit question').click()
  await expect(page.getByLabel('Message')).toHaveValue('Which month had the highest sales?')
  await ask(page,'How many distinct regions?')
  await expect(result).toContainText('1 distinct')
  await page.getByLabel('Remove Monthly_Sales.csv').click()
  await expect(result).toHaveCount(0)
  expect(calls).toEqual([])
})

test('answers reflect cleaning changes and grouped sums, and reject unsupported operations',async({page})=>{
  await page.goto('/')
  await page.getByLabel('Message').drop({files:'tests/fixtures/Sales_to_clean.csv'})
  await expect(page.getByLabel('Preview Sales_to_clean.csv')).toBeVisible()
  const result=await ask(page,'What is the sum of Amount?')
  await expect(result).toContainText('5,610')
  await page.getByText('Clean data',{exact:true}).click()
  await page.getByLabel('Remove duplicates').check()
  await page.getByLabel('Close',{exact:true}).click()
  await expect(result).toHaveCount(0)
  await expect(await ask(page,'What is the sum of Amount?')).toContainText('4,830')
  await expect(await ask(page,'Which customer had the highest total amount?')).toContainText('Asha · 1,630')
  await expect(await ask(page,'How many unique customers?')).toContainText('3 distinct')
  await expect(await ask(page,'What is the median amount?')).toContainText('Try a total')
})

test('invalid GGUF leaves built-in available and JSON data can be queried',async({page})=>{
  await page.goto('/')
  await page.getByLabel('Settings').click()
  await page.getByLabel('Local GGUF file').setInputFiles({name:'broken.gguf',mimeType:'application/octet-stream',buffer:Buffer.from('invalid')})
  await expect(page.getByRole('alert')).toContainText('valid single GGUF')
  await page.getByText('Done',{exact:true}).click()
  await page.locator('input[type=file]').setInputFiles({
    name:'points.json',mimeType:'application/json',buffer:Buffer.from('[{"team":"Orange","points":-5},{"team":"Ink","points":3},{"team":"Orange","points":10}]'),
  })
  await expect(page.getByLabel('Preview points.json')).toBeVisible()
  const result=await ask(page,'Total points by team')
  await expect(result).toContainText('Orange5')
  await expect(result).toContainText('Ink3')
  await expect(result).toContainText('Built-in')
})
