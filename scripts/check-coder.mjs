// Optional live check. Downloads 986 MB into an isolated Chromium profile.
// Set SIFTELLA_TEST_PROFILE to reuse a dedicated profile between runs.
import {chromium,expect} from '@playwright/test'
const context=await chromium.launchPersistentContext(process.env.SIFTELLA_TEST_PROFILE||'',{
  executablePath:process.env.CHROMIUM_PATH,viewport:{width:1440,height:980},reducedMotion:'reduce'
})
try {
  const page=context.pages()[0]
  const button=name=>page.getByRole('button',{name,exact:true})
  const requests=[]
  await context.route('**/*',route=>{
    const url=route.request().url()
    if(url.includes(':11434/')){requests.push(url);return route.abort()}
    return route.continue()
  })
  page.setDefaultTimeout(120000)
  await page.goto(process.argv[2]||'http://127.0.0.1:3000/')
  await button('Settings').click()
  await expect(page.getByLabel('Connect to Ollama')).not.toBeChecked()
  if(!await page.getByText('Qwen 2.5 Coder · 1.5B',{exact:true}).count()){
    await button('Add local model').click()
    await page.getByLabel('Allow model downloads').check()
    await button('Download Qwen 2.5 Coder · 1.5B').click()
  }
  await page.getByText('✓ Active',{exact:true}).waitFor({timeout:900000})
  await button('Done').click()
  await context.setOffline(true)
  await page.getByLabel('Message').drop({files:'tests/fixtures/Monthly_Sales.csv'})
  await page.getByLabel('Preview Monthly_Sales.csv').waitFor()
  await button('Analyze').click()
  await expect(page.getByLabel('Generate custom SQL with Qwen 2.5 Coder · 1.5B')).toBeChecked()
  for(const [question,expected] of [
    ['Retrieve the individual Sales values and calculate the difference between highest and lowest sales in Python.',30000],
    ...(process.env.SIFTELLA_STRESS ? [['Retrieve the individual Orders values. What is the sum of the two largest order counts?',627]] : []),
  ]){
    console.log(question)
    await page.getByLabel('Message').fill(question)
    await button('Send').click()
    await button('Close analysis').waitFor({timeout:1900000})
    console.log(await page.locator('.live').innerText())
    await expect(page.locator('.live-results')).toContainText('SQL calculations agree')
    await expect(page.locator('.live-results td')).toHaveText(expected.toLocaleString('en-US'))
    await button('Code').click()
    const code=await page.locator('.live-code').innerText()
    console.log(code)
    expect(code).toMatch(/SELECT/i)
    expect(code).toContain("verify.sql")
    expect(requests).toEqual([])
  }
}finally{await context.close()}
