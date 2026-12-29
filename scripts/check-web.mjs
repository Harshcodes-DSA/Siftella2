import { utils, write } from 'xlsx'
import { chromium } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try {
  for (const url of ['offline', ...process.argv.slice(2)]) {
    const page = await browser.newPage({reducedMotion:'reduce',offline:url === 'offline'})
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('request', req => {
      if (req.url() !== url && !/^(data|blob):/.test(req.url())) errors.push(req.url().slice(0,90))
    })
    if (url === 'offline') await page.setContent(await readFile('web/index.html','utf8'))
    else await page.goto(url)
    await page.getByRole('heading',{name:'Your private analyst.'}).waitFor({timeout:5000})
    await page.evaluate(()=>document.fonts.ready)
    assert.ok(await page.locator('header .brand img').evaluate(el=>el.naturalWidth>0))
    for (const [width,height] of [[1586,992],[390,844]]) {
      await page.setViewportSize({width,height})
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
      await page.screenshot({path:'test-results/web-'+width+'.png'})
    }
    await page.getByRole('button',{name:'Menu',exact:true}).click()
    await page.getByRole('navigation').getByRole('button',{name:'Data',exact:true}).click()
    await page.getByText('3 changed cells').waitFor({timeout:5000})
    const cleanTable = page.getByRole('table',{name:'Cleaned data'})
    assert.deepEqual(await cleanTable.locator('[data-edited=true]').allTextContents(),['2025-01-06','950.00','2025-01-12'])
    const saving = page.waitForEvent('download',{timeout:5000})
    await page.getByRole('button',{name:'Export cleaned'}).click()
    const csv = await readFile(await (await saving).path(), 'utf8')
    assert.ok(csv.includes('1043,2025-01-08,950.00'))
    await page.getByLabel('Close').click()
    await page.getByLabel('Remove Expenses.csv').click()
    await page.getByLabel('Message').fill('What is the total amount?')
    await page.getByLabel('Send',{exact:true}).click()
    await page.getByLabel('Local answer').getByText(/4,830/).waitFor({timeout:5000})
    await page.getByText('New request').click()
    assert.equal(await page.getByLabel('Message').inputValue(),'')
    await page.getByLabel('Message').drop({files:'tests/fixtures/Monthly_Sales.csv'})
    await page.getByLabel('Preview Monthly_Sales.csv').click({timeout:5000})
    assert.ok((await page.getByRole('table').textContent()).includes('January'))
    await page.getByLabel('Close').click()
    await page.getByRole('button',{name:'Analyze',exact:true}).click()
    await page.getByLabel('Message').fill('Top 3 months by total Sales')
    await page.getByLabel('Send',{exact:true}).click()
    await page.locator('.live-results .run-kpis').getByText('70,000',{exact:true}).waitFor({timeout:15000})
    await page.locator('.live-results table').getByText('70,000',{exact:true}).waitFor({timeout:15000})
    await page.getByLabel('Close analysis').click()
    await page.locator('input[type=file]').setInputFiles({
      name:'local.json', mimeType:'application/json', buffer:Buffer.from('[{"sku":"local-object"}]'),
    })
    await page.getByLabel('Preview local.json').click({timeout:5000})
    assert.ok((await page.getByRole('table').textContent()).includes('local-object'))
    await page.getByLabel('Close').click()
    for (const bookType of ['xls','xlsx']) {
      const book = utils.book_new()
      utils.book_append_sheet(book,utils.aoa_to_sheet([['Product','Quantity'],['Coffee',42]]),'Orders')
      utils.book_append_sheet(book,utils.aoa_to_sheet([['Returns'],['Tea']]),'Returns')
      await page.locator('input[type=file]').setInputFiles({
        name:'report.'+bookType, mimeType:'application/octet-stream', buffer:write(book,{type:'buffer',bookType}),
      })
      await page.getByLabel('Preview report.'+bookType,{exact:true}).click({timeout:5000})
      assert.ok((await page.getByRole('table').textContent()).includes('Coffee'))
      await page.getByLabel('Sheet').selectOption({label:'Returns'})
      assert.ok((await page.getByRole('table').textContent()).includes('Tea'))
      await page.getByLabel('Close').click()
    }
    await page.getByRole('button',{name:'Explore the demo'}).click()
    const tour = page.getByRole('dialog',{name:'Workspace demo'})
    for (const name of ['Live analysis', 'Data comparison', 'Sample dashboard']) {
      await tour.getByRole('button',{name}).click()
      await tour.locator('img').evaluate(el=>el.decode())
    }
    await tour.getByLabel('Close').click()
    assert.deepEqual(errors,[])
    console.log('Verified',url)
    await page.close()
  }
} finally { await browser.close() }
