// Exercise one no-assist mobile survival outing against the built page.
// Use the same HUD, touch events and save/resume controls as a player.
import assert from 'node:assert/strict'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'

const engine = process.env.TIDE_ENGINE || 'chromium'
assert(['chromium', 'firefox', 'webkit'].includes(engine))
const live = process.env.TIDE_PAGE
const port = 17584
const folder = `.local/first-dive/${engine}${live ? '-live' : ''}`
const viewport = { width: 360, height: 623 }
const result = {
  engine,
  physicalDevice: false,
  viewport,
  dpr: 3,
  live: !!live,
  actions: [],
  positions: [],
  issues: [],
}
await mkdir(folder, { recursive: true })
const server = live
  ? null
  : await preview({
      configFile: false,
      build: { outDir: 'dist' },
      preview: { host: '127.0.0.1', port, strictPort: true, open: false },
    })
let browser
let page
try {
  browser = await { chromium, firefox, webkit }[engine].launch(
    engine === 'chromium'
      ? {
          args: [
            '--enable-webgl',
            '--ignore-gpu-blocklist',
            ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
          ],
        }
      : {},
  )
  result.version = browser.version()
  page = await browser.newPage({
    viewport,
    deviceScaleFactor: result.dpr,
    hasTouch: true,
    isMobile: engine !== 'firefox',
    locale: 'zh-CN',
  })
  page.on('pageerror', (e) => result.issues.push(e.message.slice(0, 150)))
  page.setDefaultTimeout(45000)
  const btn = (key) => page.locator(`[data-act="${key}"]:not([inert] *):visible`).first()
  const el = (key) => page.locator(key)
  const tap = async (...keys) => {
    for (const key of keys) {
      await btn(key).tap({ timeout: 18000 })
      result.actions.push(key)
    }
  }
  const checkBoot = async () => {
    await el('#boot').waitFor({ state: 'detached' })
    assert.equal(await page.evaluate(() => 'tide' in window), false)
    return el('script[src]')
      .first()
      .evaluate((node) => node.src.split('/').pop())
  }
  const photo = async (key) => page.screenshot({ path: `${folder}/${key}.png`, scale: 'css' })
  await page.goto(live || `http://127.0.0.1:${port}/`)
  result.entry = await checkBoot()
  await tap('new:survival', 'create')
  if (await el('#ui[data-lens=intro]').count()) await tap('land')
  await tap('skip', 'map', 'reef')
  const tank = async () => {
    const m = /下潜\s*·\s*(\d+) 点潜息/.exec(await btn('submerge').innerText())
    assert(m, 'Fresh survival slot must have a limited oxygen reserve')
    return Number(m[1])
  }
  result.tank = await tank()
  assert.equal(await el('.reef-index .done').count(), 0)
  await tap('submerge')
  await el('.submerged').waitFor()
  await el('.air-label')
    .filter({ hasText: /潜息 \d+/ })
    .waitFor()
  const read = async (step) => {
    const air = await el('.air-label').innerText()
    assert.match(air, /^潜息 [1-9]\d*$/)
    const found = await el('.haul-label').innerText()
    result.positions.push({ step, air, found })
    return found
  }
  // A new current can push the swimmer out of range. Re-engage from the
  // touch panel only when the assisting arrow is visibly switched off.
  const approach = async (index) => {
    const near = async () =>
      index === 3
        ? el('.flow-buoy').isHidden()
        : (await el('.echo-pin').nth(index).getAttribute('class')).includes('within')
    for (let pass = 0; pass < 4; pass++) {
      if (await near()) return
      await tap('aimDive')
      await page.waitForFunction(
        (i) =>
          document.querySelector('.dive-target')?.getAttribute('aria-pressed') === 'true' ||
          (i === 3
            ? document.querySelector('.flow-buoy')?.hidden
            : document.querySelectorAll('.echo-pin')[i]?.classList.contains('within')),
        index,
        { timeout: 5500 },
      )
      await el('.dive-target[aria-pressed="false"]').waitFor({ timeout: 26000 })
    }
    assert(await near(), `Could not reach underwater goal ${index}`)
  }
  const hauled = async (count) =>
    el('.haul-label')
      .filter({ hasText: `${count} / 3` })
      .waitFor({ timeout: 5500 })
  await approach(0)
  assert.equal(await read('catch'), '0 / 3')
  await tap('takeDive')
  await hauled(1)
  await approach(1)
  assert.equal(await read('rope'), '1 / 3')
  const cuts = el('.lift-catch b')
  for (let n = 1; n <= 3; n++) {
    await approach(1)
    assert.equal(await cuts.innerText(), `剪绳 ${n}/3`)
    await tap('takeDive')
    if (n < 3) await page.waitForTimeout(365)
  }
  await hauled(2)
  await approach(2)
  assert.equal(await read('logbook'), '2 / 3')
  await tap('takeDive')
  await hauled(3)
  await el('.flow-buoy').waitFor()
  await approach(3)
  assert.equal(await read('buoy'), '3 / 3')
  await tap('riseDive')
  const recap = el('.reef-result')
  result.landed = await recap.innerText()
  assert.match(result.landed, /勘探点 \+3/)
  assert.match(result.landed, /顺潮航线已绘制/)
  assert.match(result.landed, /小满/)
  assert.match(await btn('inspect:1').innerText(), /11 分/)
  await photo('return')
  await tap('tab:1')
  const balance = () => el('.reef-upgrades>p b').first().innerText()
  assert.equal(await balance(), '3 点')
  await tap('fit:0')
  result.balance = await balance()
  assert.equal(result.balance, '1 点')
  assert(await btn('fit:0').isDisabled())
  await tap('back')
  await btn('map').waitFor()
  await page.reload()
  assert.equal(await checkBoot(), result.entry)
  await tap('resume', 'map', 'reef')
  result.afterReload = await tank()
  assert.equal(result.afterReload, result.tank + 5)
  assert.equal(await el('.reef-index .done').count(), 3)
  assert.match(await el('.reef-crop').innerText(), /今天已经收过/)
  result.fairway = await btn('inspect:1').innerText()
  assert.match(result.fairway, /11 分/)
  await tap('tab:1')
  assert.equal(await balance(), result.balance)
  await photo('kit')
  await tap('tab:2')
  assert.match(await el('.reef-book').innerText(), /小满的海图\s+1 \/ 19/)
  assert.equal(await el('.reef-book article').count(), 1)
  assert.match(await el('.reef-book article').innerText(), /铜铃/)
  await photo('log')
  assert.deepEqual(result.issues, [])
  result.completed = true
  console.log(
    engine,
    result.entry,
    result.actions.length,
    result.tank,
    result.afterReload,
    result.fairway,
    result.balance,
  )
} catch (e) {
  console.error(result.actions.slice(-5), result.positions)
  result.issues.push(e.message.split('\n')[0].slice(0, 160))
  if (page)
    await page.screenshot({ path: `${folder}/error.png`, scale: 'css', timeout: 7000 }).catch(() => {})
  throw e
} finally {
  await browser?.close()
  await server?.close()
  await writeFile(`${folder}/report.json`, `${JSON.stringify(result, null, 2)}\n`)
}
