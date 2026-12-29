// Optional offline test with a user-supplied Qwen2.5 0.5B Instruct GGUF.
import {chromium,expect} from '@playwright/test'
import {basename} from 'node:path'

const file=process.argv[2]
if (!file) throw new Error('Pass the local path of the GGUF model')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try {
  const page=await browser.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1440,height:860}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(r.url()!==url && !/^(blob|data):/.test(r.url())) errors.push(r.url().slice(0,80))})
  // Use a secure origin for WASM workers. Fulfill the document directly from
  // disk while the browser is offline, without starting an HTTP server.
  const url='https://siftella.test/'
  await page.route(url,route=>route.fulfill({path:'web/index.html',contentType:'text/html'}))
  await page.goto(url)
  await page.getByLabel('Settings').click()
  await page.getByLabel('Local GGUF file').setInputFiles(file)
  await expect(page.getByText('Use built-in model')).toBeVisible({timeout:90_000})
  await page.getByText('Done',{exact:true}).click()
  await page.getByLabel('Message').drop({files:'tests/fixtures/Monthly_Sales.csv'})
  await page.getByLabel('Preview Monthly_Sales.csv').waitFor()
  for(const [question,result] of [
    ['Which month had the highest sales?','June · 70,000'],
    ['What is the total sales?','Total Sales · 320,000'],
  ]) {
    await page.getByLabel('Message').fill(question)
    await page.getByLabel('Send',{exact:true}).click()
    const answer=page.getByLabel('Local answer')
    await expect(answer).toContainText(result,{timeout:120_000})
    await expect(answer).toContainText(basename(file))
    console.log('Verified',result)
  }
  await page.getByLabel('Settings').click()
  await page.getByText('Use built-in model').click()
  await expect(page.getByText('Add local model')).toBeVisible()
  expect(errors).toEqual([])
} finally { await browser.close() }
