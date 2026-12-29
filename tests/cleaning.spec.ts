import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { utils, write } from 'xlsx'
import { clean, defaults, exportCsv } from '../src/cleaning/clean'
import type { Table } from '../src/imports/data'

const original = (page:Page) => page.getByRole('table',{name:'Original data'})
const cleaned = (page:Page) => page.getByRole('table',{name:'Cleaned data'})
const button = (page:Page,name:string) => page.getByRole('button',{name,exact:true})

test('calendar, money, blanks and identifiers stay exact',async()=>{
  const table:Table={name:'Sales',columns:4,rows:[
    ['ID','Amount','Date','Memo'],
    ['001',' $2,310.00 ','Feb 29, 2024','  Hi  '],
    ['003','0005','2025-02-29','03/04/2025'],
    ['003','0005','2025-02-29','03/04/2025'],
    ['004','1,20','31/01/2025','=SUM(A1)'],
    ['005','-3.50','2025/2/7','a,"b"'],
    ['',' ','',''],
  ]}
  const before = structuredClone(table)
  const options={...defaults(table),duplicates:true}
  const output=clean(table,options)
  expect(output.changes.get(1)).toEqual(['001','2310.00','2024-02-29','Hi'])
  expect(output.changes.has(2)).toBe(false)
  expect(output.changes.get(3)).toBe('Duplicate')
  expect(output.changes.get(4)).toEqual(['004','1,20','2025-01-31','=SUM(A1)'])
  expect(output.cells).toBe(5)
  expect(output.removed).toBe(2)
  expect(await exportCsv(table,options,output).text()).toBe([
    'ID,Amount,Date,Memo','001,2310.00,2024-02-29,Hi','003,0005,2025-02-29,03/04/2025',
    '004,"1,20",2025-01-31,\'=SUM(A1)','005,-3.50,2025-02-07,"a,""b"""',
  ].join('\r\n'))
  expect(table).toEqual(before)
})

test('sample comparison reproduces the mockup and highlights three changes',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.setViewportSize({width:1440,height:860})
  await page.goto('/')
  await button(page,'Data').click()
  await expect(page.getByText('3 changed cells')).toBeVisible()
  await expect(cleaned(page).locator('[data-edited=true]')).toHaveText(['2025-01-06','950.00','2025-01-12'])
  await expect(original(page)).toContainText('$950.00')
  await page.screenshot({path:'test-results/compare.png'})
  await page.getByRole('switch').check()
  await expect(cleaned(page).getByRole('rowheader')).toHaveText(['2','3','5'])
  await page.getByLabel('Standardize dates').uncheck()
  await expect(page.getByText('1 changed cell')).toBeVisible()
  await button(page,'Reset defaults').click()
  await expect(page.getByText('3 changed cells')).toBeVisible()
  await page.setViewportSize({width:390,height:844})
  await page.screenshot({path:'test-results/compare-mobile.png'})
  expect(await page.getByRole('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  await button(page,'Cleaning steps').click()
  await page.getByLabel('Normalize amounts').uncheck()
  await expect(cleaned(page)).toContainText('$950.00')
})

test('local CSV cleaning, filters, removal, export and undo',async({page,context})=>{
  await page.goto('/')
  await page.evaluate(()=>document.fonts.ready)
  const calls:string[]=[]
  page.on('request',req=>{if (/^https?:/.test(req.url())) calls.push(req.url())})
  await context.setOffline(true)
  await page.getByLabel('Message').drop({files:'tests/fixtures/Sales_to_clean.csv'})
  await button(page,'Clean data').click()
  await expect(original(page)).toContainText('Jan 6, 2025')
  await expect(cleaned(page)).toContainText('Removed · Blank row')
  await expect(cleaned(page)).toContainText('1200.00')
  await page.getByLabel('Remove duplicates').check()
  await expect(cleaned(page)).toContainText('Removed · Duplicate')
  await page.getByLabel('Fill missing values').check()
  await page.getByLabel('Replacement value').fill('Unknown')
  await button(page,'Set').click()
  await expect(cleaned(page)).toContainText('Unknown')
  await page.getByRole('switch').check()
  await expect(original(page).getByRole('cell',{name:'006',exact:true})).toHaveCount(0)
  await button(page,'Cleaned').click()
  await expect(original(page)).toHaveCount(0)
  await expect(cleaned(page)).not.toContainText('Removed')
  const downloading=page.waitForEvent('download')
  await button(page,'Export cleaned').click()
  const download=await downloading
  expect(download.suggestedFilename()).toBe('Sales_to_clean-cleaned.csv')
  const csv=await readFile(await download.path(),'utf8')
  expect(csv.split('\r\n')).toHaveLength(7)
  expect(csv).toContain('002,2025-01-06,Mateo,1200.00')
  expect(csv).toContain('004,2025-01-09,Unknown,620.00')
  expect(csv).toContain('006,2025-01-16,Mateo,430.00')
  await button(page,'Close').click()
  await button(page,'Clean data').click()
  await expect(cleaned(page)).toContainText('Unknown')
  await button(page,'Reset defaults').click()
  await expect(cleaned(page)).not.toContainText('Unknown')
  await page.getByLabel('Remove blank rows').uncheck()
  await expect(cleaned(page).getByRole('rowheader')).toHaveCount(8)
  await expect(original(page)).toContainText('$1,200.00')
  expect(calls).toEqual([])
})

test('sheet rules stay separate and JSON null differs from literal text',async({page})=>{
  const book=utils.book_new()
  for (const sheet of ['First','Second']) utils.book_append_sheet(book,
    utils.aoa_to_sheet([['Product','Amount'],[' Tea ','$20.50']]),sheet)
  await page.goto('/')
  await page.locator('input[type=file]').setInputFiles([
    {name:'book.xlsx',mimeType:'application/octet-stream',buffer:write(book,{type:'buffer',bookType:'xlsx'})},
    {name:'test.json',mimeType:'application/json',buffer:Buffer.from('[{"a":null},{"a":"null"},{"b":0}]')},
  ])
  await button(page,'Clean data').click()
  await expect(cleaned(page)).toContainText('20.50')
  await page.getByLabel('Normalize amounts').uncheck()
  await expect(cleaned(page)).toContainText('$20.50')
  await page.getByLabel('Sheet').selectOption({label:'Second'})
  await expect(cleaned(page).getByRole('cell',{name:'20.50',exact:true})).toBeVisible()
  await page.getByLabel('Sheet').selectOption({label:'First'})
  await expect(cleaned(page)).toContainText('$20.50')
  await page.getByLabel('File',{exact:true}).selectOption('test.json')
  await page.getByLabel('Fill missing values').check()
  await expect(cleaned(page).getByRole('cell',{name:'Missing'})).toHaveCount(2)
  await expect(cleaned(page)).toContainText('Removed · Blank row')
  await page.getByLabel('Remove blank rows').uncheck()
  await expect(cleaned(page).getByRole('cell',{name:'Missing'})).toHaveCount(4)
  await expect(cleaned(page).getByRole('cell',{name:'null'})).toHaveCount(1)
  await expect(cleaned(page).getByRole('cell',{name:'0',exact:true})).toHaveCount(1)
})

test('Find duplicates goes directly to matching pairs without editing the draft',async({page})=>{
  await page.goto('/')
  await page.getByLabel('Message').fill('My draft')
  await page.getByLabel('Message').drop({files:'tests/fixtures/Sales_to_clean.csv'})
  await button(page,'Clean data').waitFor()
  await button(page,'Find duplicates').click()
  await expect(button(page,'Compare')).toHaveAttribute('aria-pressed','true')
  await expect(original(page).getByRole('rowheader')).toHaveText(['5','6'])
  await expect(cleaned(page)).toContainText('Duplicate of row 5')
  await expect(page.getByRole('dialog')).not.toContainText('Analysis request')
  await page.screenshot({path:'test-results/duplicates.png',animations:'disabled'})
  await button(page,'Show all rows').click()
  await expect(original(page).getByRole('rowheader')).toHaveCount(8)
  await button(page,'Close').click()
  await expect(page.getByLabel('Message')).toHaveValue('My draft')
  await button(page,'Clean data').click()
  await expect(page.getByLabel('Remove duplicates')).not.toBeChecked()
})
