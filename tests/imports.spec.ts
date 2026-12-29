import { expect, test, type Page } from '@playwright/test'
import { utils, write } from 'xlsx'

const fixture = (name:string, contents:string|Buffer) => ({
  name, mimeType:'application/octet-stream', buffer:Buffer.from(contents),
})
const csv = fixture('Orders.CSV','\uFEFFOrder,Customer,Region,Units,Sales\r\n' +
  Array.from({length:23},(_,i)=>'00'+(i+1)+',"Miller, Jane",West,'+(i+1)+',$'+(120+i*20)).join('\r\n'))

async function choose(page:Page, files:ReturnType<typeof fixture>[]) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button',{name:'Add files'}).click()
  await (await chooser).setFiles(files)
}

async function drop(page:Page, entries:string[][]) {
  const dataTransfer = await page.evaluateHandle(entries=>{
    const dt = new DataTransfer()
    for (const [name, contents] of entries) dt.items.add(new File([contents],name))
    return dt
  }, entries)
  const zone = page.locator('form')
  await zone.dispatchEvent('dragenter',{dataTransfer})
  await expect(page.getByRole('status')).toHaveText('Drop files to attach')
  await zone.dispatchEvent('dragover',{dataTransfer})
  await zone.dispatchEvent('drop',{dataTransfer})
  await dataTransfer.dispose()
}

test.beforeEach(async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  await page.evaluate(()=>document.fonts.ready)
})

test('picker loads CSV locally with pagination and optional headers',async({page,context})=>{
  const requests:string[]=[]
  page.on('request', req=>{ if (/^https?:/.test(req.url())) requests.push(req.url()) })
  await context.setOffline(true)
  await page.getByLabel('Message').fill('Check these orders')
  await choose(page,[csv])
  await expect(page.getByRole('listitem')).toHaveText(['Orders.CSV'])
  await expect(page.getByLabel('Message')).toHaveValue('Check these orders')
  await expect(page.getByRole('status')).toContainText('1 file on this device')
  await page.screenshot({path:'test-results/import.png'})
  await page.getByLabel('Preview Orders.CSV').click()
  const dialog=page.getByRole('dialog')
  await expect(dialog).toContainText('23 rows · 5 columns')
  await expect(dialog.getByRole('cell',{name:'Miller, Jane'})).toHaveCount(10)
  await expect(dialog.getByRole('cell',{name:'001',exact:true})).toBeVisible()
  await expect(dialog.getByRole('rowheader',{name:'10',exact:true})).toBeInViewport({ratio:1})
  await page.screenshot({path:'test-results/file-preview.png'})
  await page.getByLabel('Next rows').click()
  await expect(dialog).toContainText('11–20 of 23')
  await page.getByLabel('Next rows').click()
  await expect(dialog).toContainText('21–23 of 23')
  await expect(page.getByLabel('Next rows')).toBeDisabled()
  await page.getByLabel('First row as headers').uncheck()
  await expect(dialog).toContainText('24 rows · 5 columns')
  await expect(dialog.getByRole('cell',{name:'Customer'})).toBeVisible()
  await page.getByLabel('First row as headers').check()
  await page.keyboard.press('Escape')
  await page.getByLabel('Message').fill('What is the total Units?')
  await page.getByLabel('Send',{exact:true}).click()
  await expect(page.getByLabel('Local answer')).toContainText('276')
  await expect(dialog).not.toBeVisible()
  await page.getByText('New request').click()
  await expect(page.getByRole('listitem')).toHaveCount(0)
  expect(requests).toEqual([])
  expect(await page.evaluate(()=>[localStorage.length,sessionStorage.length])).toEqual([0,0])
})

test('mixed drop imports JSON and CSV, keeps good files, handles duplicates and re-adding', async({page})=>{
  await drop(page,[
    ['data.json','[{"City":"東京","Flag":false},{"City":"Berlin","Count":3,"Notes":{"ready":true}}]'],
    ['sample.csv','Name;Value\nCafé;15'],
    ['bad.json','{"incomplete":'],
    ['skip.png','unsupported'],
    ['empty.csv',''],
    ['data.json','[]'],
  ])
  await expect(page.getByRole('alert')).toContainText('Invalid JSON')
  await expect(page.getByRole('alert')).toContainText('Already attached')
  await expect(page.getByRole('alert')).toContainText('File is empty')
  await expect(page.getByRole('alert')).toContainText('Choose CSV')
  await expect(page.getByRole('listitem')).toHaveText(['data.json','sample.csv'])
  await expect(page.getByLabel('Message')).toHaveValue('')
  await page.getByLabel('Dismiss file errors').click()
  await page.getByText('Preview data').click()
  const table = page.getByRole('table')
  await expect(table).toContainText('東京')
  await expect(table).toContainText('false')
  await expect(table).toContainText('{"ready":true}')
  await page.getByLabel('File',{exact:true}).selectOption('sample.csv')
  await expect(table.getByRole('cell',{name:'Café'})).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByLabel('Remove data.json').click()
  await choose(page,[fixture('data.json','{"City":"Oslo"}')])
  await page.getByLabel('Preview data.json').click()
  await expect(table).toContainText('Oslo')
  await expect(table).not.toContainText('東京')
  await page.reload()
  await expect(page.getByRole('listitem')).toHaveText(['Sales_2025.xlsx','Expenses.csv'])
})

for (const bookType of ['xlsx','xls'] as const) {
  test('opens a real multi-sheet '+bookType+' workbook with a mobile preview',async({page})=>{
    await page.setViewportSize({width:390,height:844})
    const book = utils.book_new()
    utils.book_append_sheet(book,utils.aoa_to_sheet([['Region','Orders'],['North',237]]),'Summary')
    utils.book_append_sheet(book,utils.aoa_to_sheet([]),'Blank')
    utils.book_append_sheet(book,utils.aoa_to_sheet([['Product','Cost'],['茶',15.75]]),'Items')
    const name='Sales_2025.'+bookType
    await choose(page,[fixture(name,write(book,{bookType,type:'buffer'}))])
    await expect(page.getByRole('status')).toContainText('1 file on this device')
    await page.getByLabel('Preview '+name).click()
    await expect(page.getByRole('table')).toContainText('North')
    await expect(page.getByRole('table')).toContainText('237')
    await page.getByLabel('Sheet').selectOption({label:'Items'})
    await expect(page.getByRole('table')).toContainText('茶')
    await expect(page.getByRole('table')).toContainText('15.75')
    expect(await page.getByRole('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
    if (bookType === 'xlsx') await page.screenshot({path:'test-results/phone-file.png'})
    await page.getByLabel('Close').click()
    await page.getByLabel('Settings').click()
    await page.getByText('Clear workspace').click()
    await expect(page.getByRole('listitem')).toHaveCount(0)
  })
}

test('malformed, empty and oversized inputs do not replace the draft',async({page})=>{
  await choose(page,[fixture('fake.xlsx','abc'),fixture('blank.json','[]'),fixture('broken.csv','a,b\n"broken')])
  await expect(page.getByRole('alert')).toContainText('Check the quotation marks')
  await expect(page.getByRole('alert')).toContainText('valid Excel workbook')
  await expect(page.getByRole('alert')).toContainText('No data found')
  await expect(page.getByRole('listitem')).toHaveText(['Sales_2025.xlsx','Expenses.csv'])
  await page.locator('input[type=file]').evaluate(el=>{
    const dt=new DataTransfer()
    dt.items.add(new File([new Uint8Array(11*1024*1024)],'big.json'))
    ;(el as HTMLInputElement).files=dt.files
    el.dispatchEvent(new Event('change',{bubbles:true}))
  })
  await expect(page.getByRole('alert')).toContainText('exceeds 10 MB')
  await choose(page,[fixture('text.csv','Name,Content\nJane,<img src=x>')])
  await page.getByLabel('Preview text.csv').click()
  await expect(page.getByRole('table')).toContainText('<img src=x>')
  await expect(page.getByRole('table').locator('img')).toHaveCount(0)
})
