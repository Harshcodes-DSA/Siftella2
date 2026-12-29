// Test the same UI against the offline HTML and the local Python runner.
// Invoke from the project root. The generated CSV lives in an isolated temp folder.
import { chromium, expect } from '@playwright/test'
import { createWriteStream } from 'node:fs'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { utils, write } from 'xlsx'

const root=await mkdtemp(join(tmpdir(),'siftella-test-'))
const path=join(root,'Transactions.csv')
const size=Number(process.env.SIFTELLA_TEST_ROWS??1_000_000)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
const server=spawn(process.env.SIFTELLA_PYTHON||'python3',['engine/launch.py','--no-open'],{stdio:['ignore','pipe','inherit']})
const url=Promise.race([once(server.stdout,'data').then(([chunk])=>chunk.toString().split(' ')[1]),
  once(server,'exit').then(()=>{throw Error('Local engine did not start')})])
try {
  const stream=createWriteStream(path)
  stream.write('Order ID,Region,Amount,Active,Discount,Date,Note\r\n')
  for(let i=1;i<=size;i++){
    const n=i===size?1:i
    const line=String(n).padStart(9,'0')+',Café,$25.50,true,10%,2026-02-12,'+(n===2?'':'"Item, A"')+'\r\n'
    if(!stream.write(line)) await once(stream,'drain')
  }
  stream.end()
  await once(stream,'close')
  const before=await stat(path)
  console.log(size,'rows,',before.size,'bytes')
  for(const mode of ['Browser','Polars + DuckDB']){
    const page=await browser.newPage({viewport:{width:1440,height:860},reducedMotion:'reduce'})
    const errors=[]
    const local=await url
    page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(local))errors.push(r.url())})
    page.on('pageerror',e=>errors.push(e.message))
    if(mode==='Browser'){
      await page.context().setOffline(true)
      await page.setContent(await readFile('web/index.html','utf8'))
    }else await page.goto(local)
    const button=name=>page.getByRole('button',{name,exact:true})
    const picker=page.locator('input[type=file]')
    const started=Date.now()
    await picker.setInputFiles(path)
    await Promise.race([button('Column types').waitFor({timeout:180000}),page.getByRole('alert').waitFor({timeout:180000}).then(async()=>{throw Error(await page.getByRole('alert').innerText())})])
    console.log(mode,'imported in',Date.now()-started,'ms')
    await button('Column types').click()
    const dialog=page.getByRole('dialog')
    await expect(dialog).toContainText(mode)
    await expect(dialog).toContainText(size.toLocaleString('en-US')+' rows')
    await expect(dialog).toContainText('1 duplicate row')
    await expect(dialog).toContainText('1 missing cell')
    await expect(page.locator('.data-type')).toHaveText(['Identifier','Text','Currency','Boolean','Percentage','Date','Text'])
    await expect(page.locator('.fill-rate').last()).toHaveText('>99.99%')
    if(mode!=='Browser')await page.screenshot({path:'test-results/engine-columns.png'})
    await button('Rows').click()
    await expect(dialog.getByRole('cell',{name:'000000001'})).toBeVisible()
    await button('Last').click()
    await expect(dialog.getByRole('rowheader',{name:size.toLocaleString('en-US'),exact:true})).toBeVisible()
    await button('Duplicates').click()
    await expect(dialog.getByRole('table')).toContainText(size.toLocaleString('en-US')+'1000000001Café')
    await page.setViewportSize({width:390,height:844})
    expect(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth)).toBe(true)
    await button('Close').click()
    await button('Remove Transactions.csv').click()
    const book=utils.book_new()
    utils.book_append_sheet(book,utils.aoa_to_sheet([['Code','Amount'],['007',19.5],['008',3]]),'Orders')
    await page.setViewportSize({width:1366,height:790})
    await picker.setInputFiles([
      {name:'Mini.xlsx',mimeType:'application/octet-stream',buffer:write(book,{bookType:'xlsx',type:'buffer'})},
      {name:'Mini.json',mimeType:'application/json',buffer:Buffer.from('[{"Team":"A","Paid":true},{"Team":"A","Paid":true}]')},
    ])
    await button('Preview Mini.json').waitFor()
    await button('Preview Mini.xlsx').click()
    await button('Columns').click()
    await expect(dialog).toContainText(mode)
    await expect(page.locator('.data-type')).toHaveText(['Identifier','Decimal'])
    await page.getByLabel('File',{exact:true}).selectOption('Mini.json')
    await expect(page.locator('.data-type')).toHaveText(['Text','Boolean'])
    await expect(dialog).toContainText('Duplicate rows1')
    await expect(dialog).toContainText(mode)
    await page.close()
    expect(errors).toEqual([])
    console.log(mode,'pages, duplicate source, mobile, Excel and JSON verified')
  }
  const after=await stat(path)
  expect(after.mtimeMs).toBe(before.mtimeMs)
  expect(after.size).toBe(before.size)
} finally {
  server.kill('SIGINT')
  await browser.close()
  await rm(root,{recursive:true,force:true})
}
