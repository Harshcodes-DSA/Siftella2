import { test,expect } from '@playwright/test'
import { detectHeader,inspect } from '../src/imports/schema'

test('inference covers common types and preserves original values',()=>{
  const table={name:'Example',columns:12,rows:[
    ['CustomerID','Postal code','Units','Ratio','Fee','Rate','When','At','Logged','Active','Extra','Different'],
    ['00093','001','-2','1.5','$10.00','21.5%','2024-02-29','12:40','2025-01-03T13:00:00Z','YES','', 'unknown'],
    ['00421','122','100','2','2','8%','Jan 2, 2025','01:00','2025-01-04T11:09:12Z','no',null, '2'],
  ]}
  const before=structuredClone(table)
  const info=inspect(table,true)
  expect(info.types).toEqual(['Identifier','Identifier','Integer','Decimal','Currency','Percentage','Date','Time','Date & time','Boolean','Empty','Mixed'])
  expect(info.missing[10]).toBe(2)
  expect(table).toEqual(before)
  expect(detectHeader(table.rows)).toBe(true)
  expect(detectHeader(table.rows.slice(1))).toBe(false)
  expect(inspect({name:'Dates',columns:1,rows:[['2025-02-29'],['03/04/2025']]},false).types).toEqual(['Text'])
})

test('CSV quoted fields survive streaming, type inspection and header changes offline',async({page,context})=>{
  await page.goto('/')
  await context.setOffline(true)
  const prefix='ID,Name,Note,Sales\r\n001,Jane,"'
  const text=prefix+'a'.repeat(524287-prefix.length)+'é\r\nend ""quoted""",12\r\n002,Bob,,40\r\n002,Bob,,40\r\n'
  await page.locator('input[type=file]').setInputFiles({name:'quoted.csv',mimeType:'text/csv',buffer:Buffer.from(text)})
  await page.getByLabel('Preview quoted.csv').click()
  const table=page.getByRole('table')
  await expect(table).toContainText('end "quoted"')
  await page.getByRole('button',{name:'Columns',exact:true}).click()
  await expect(page.locator('.data-type')).toHaveText(['Identifier','Text','Text','Integer'])
  await expect(page.locator('.profile-stats strong')).toHaveText(['3','4','2','1'])
  await page.getByLabel('First row as headers').uncheck()
  await expect(page.locator('.profile-stats strong')).toHaveText(['4','4','2','1'])
  await expect(table).toContainText('Column 1')
})

test('paged CSV matches across blocks, can jump and never feeds a sample to analysis',async({page})=>{
  await page.goto('/')
  await page.locator('input[type=file]').setInputFiles({
    name:'large.csv',mimeType:'text/csv',buffer:Buffer.from('ID,Name\n'+Array.from({length:100003},(_,i)=>(i===100002?0:i)+',Café').join('\n'))
  })
  await page.getByText('Column types',{exact:true}).click()
  await expect(page.locator('.profile-stats strong')).toHaveText(['100,003','2','0','1'])
  await page.getByRole('button',{name:'Rows',exact:true}).click()
  await page.getByLabel('Page number').fill('9999')
  await page.getByText('Go',{exact:true}).click()
  await expect(page.getByRole('rowheader').first()).toHaveText('99,981')
  await page.getByLabel('Close').click()
  await page.getByText('Find duplicates',{exact:true}).click()
  await expect(page.getByRole('rowheader')).toHaveText('100,003')
  await expect(page.getByRole('cell').first()).toHaveText('1')
  await page.getByLabel('Close').click()
  await page.getByLabel('Message').fill('How many rows?')
  await page.getByLabel('Message').press('Enter')
  await expect(page.getByRole('status')).toContainText('read-only')
  await expect(page.getByLabel('Local answer')).toHaveCount(0)
  await page.getByLabel('Remove large.csv').click()
  await expect(page.getByRole('listitem')).toHaveCount(0)
})
