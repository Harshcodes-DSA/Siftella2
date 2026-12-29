import { test, expect } from '@playwright/test'

test('design preview uses local assets and supports keyboard interaction', async ({page})=>{
  const external:string[]=[]
  page.on('request', r=>{
    if (!r.url().startsWith('http://127.0.0.1:1421/')) external.push(r.url())
  })
  await page.setViewportSize({width:1152,height:800})
  await page.goto('/#design-system')
  await expect(page.getByRole('heading',{name:'Design system'})).toBeVisible()
  await page.evaluate(()=>document.fonts.ready)
  await expect(page.locator('header')).toHaveText(/Siftella/)
  await expect(page.locator('header img')).toHaveJSProperty('complete',true)
  await expect(page.locator('main')).toHaveCSS('opacity','1')
  await page.screenshot({path:'test-results/shell.png'})
  await expect(page.getByText('#111111')).toBeVisible()
  const input=page.getByLabel('Preview text')
  await input.fill('New sample')
  await expect(page.locator('.sample em')).toHaveText('sample')
  await input.press('Tab')
  await page.keyboard.press('Space')
  await expect(page.locator('.sample em')).toHaveCount(0)
  await page.getByText('Reset').click()
  await expect(input).toHaveValue('Clearer insights.')
  await page.getByRole('button',{name:'Copy Burnt orange'}).click()
  await expect(page.getByRole('status')).toContainText('#D9541E')
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe('#D9541E')
  expect(external).toEqual([])
})

test('minimum desktop width and narrow layouts fit',async({page})=>{
  await page.goto('/#design-system')
  await page.getByLabel('Preview text').fill('M'.repeat(36))
  for(const width of [320,680,900,1152]){
    await page.setViewportSize({width,height:540})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
  }
})
