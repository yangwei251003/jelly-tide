// Measure DOM work and requests to the browser. No physical motor is inferred.
import { chromium } from 'playwright'
import { preview } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const tag = process.env.TIDE_RUN ?? 'current'
if (!/^[a-z0-9-]+$/.test(tag)) throw new Error('Invalid run')
const path = `.local/pulse/${tag}`
await mkdir(path, { recursive: true })
const outDir = process.env.TIDE_BUILD ?? 'dist'
const port = Number(process.env.TIDE_UI_PORT ?? 17441)
const server = await preview({
  configFile: false,
  build: { outDir },
  preview: { host: '127.0.0.1', port, strictPort: true, open: false },
})
let browser
try {
  browser = await chromium.launch({
    headless: true,
    args: [
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
    ],
  })
  const page = await browser.newPage({
    viewport: { width: 360, height: 748 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  })
  page.setDefaultTimeout(75000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 1024))
  })
  await page.addInitScript(() => {
    const work = { taps: [], pulses: [] }
    window.panelTiming = work
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: (p) => {
        work.pulses.push([performance.now(), p])
        return true
      },
    })
  })
  // Observe after the HUD has consumed compatibility clicks from touch release.
  // Use the live root, after boot, so one opening is measured exactly once.
  const attach = () =>
    page.evaluate(() => {
      const work = window.panelTiming
      document.getElementById('ui').addEventListener(
        'click',
        (e) => {
          const key = e.target.closest('[data-act]')?.dataset.act
          const start = performance.now()
          const entry = { key, start }
          if (key === 'bag') {
            const observer = new MutationObserver(() => {
              if (!document.querySelector('.satchel')) return
              observer.disconnect()
              entry.sheet = performance.now() - start
              requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                  entry.visible = performance.now() - start
                }),
              )
            })
            observer.observe(document.querySelector('#dialogs'), { childList: true, subtree: true })
          }
          work.taps.push(entry)
          window.addEventListener(
            'click',
            () => {
              entry.done = performance.now() - start
            },
            { once: true },
          )
          requestAnimationFrame(() => {
            entry.frame = performance.now() - start
            requestAnimationFrame(() => {
              entry.paintOpportunity = performance.now() - start
            })
          })
        },
        true,
      )
    })
  const tap = async (key) => page.locator(`[data-act="${key}"]:not([inert] *)`).first().tap()
  await page.goto(`http://127.0.0.1:${port}/`)
  await page.locator('#boot').waitFor({ state: 'detached' })
  await tap('new:survival')
  await page.locator('[data-field=seed]').fill('842719')
  await tap('create')
  if (await page.locator('#ui[data-lens=intro]').count()) await tap('land')
  await tap('skip')
  await page.waitForTimeout(1700)
  await attach()
  const report = {
    engine: browser.version(),
    physicalDevice: false,
    viewport: page.viewportSize(),
    errors,
    series: [],
    sizes: [],
  }
  const session = await page.context().newCDPSession(page)
  for (const slowdown of [1, 4]) {
    await session.send('Emulation.setCPUThrottlingRate', { rate: slowdown })
    await page.evaluate(() => {
      window.panelTiming = { ...window.panelTiming }
      window.panelTiming.taps.length = 0
      window.panelTiming.pulses.length = 0
    })
    for (let i = 0; i < 8; i++) {
      await tap('bag')
      await page.waitForTimeout(420)
      const item = i % 2 ? 'roast' : 'wrap'
      await tap(`choose:${item}`)
      await page.waitForTimeout(287)
      if (i === 0) await page.screenshot({ path: `${path}/bag-${slowdown}.png`, scale: 'css' })
      await tap('back')
      await page.waitForTimeout(340)
    }
    const list = await page.evaluate(() => window.panelTiming)
    const summary = (key) => {
      const taps = list.taps.filter((x) => x.key === key),
        pairs = []
      const med = (field) =>
        Math.round(taps.map((x) => x[field]).sort((a, b) => a - b)[Math.floor(taps.length / 2)])
      for (const t of taps) {
        const window = list.pulses.filter(([ms]) => ms >= t.start && ms < t.start + 280)
        pairs.push(window.map(([ms, delay]) => [Math.round(ms - t.start), delay]))
      }
      return {
        key,
        n: taps.length,
        handlerMedian: med('done'),
        sheetMedian: med('sheet'),
        secondFrameMedian: med('visible'),
        first: pairs.filter((a) => a[0]?.[1] === 12).length,
        echo: pairs.filter((a) => a[1]?.[1] === 8).length,
        pairs,
      }
    }
    const overview = summary('bag')
    console.log(slowdown, JSON.stringify(overview))
    assert.equal(overview.n, 8)
    report.series.push({ slowdown, overview, list })
    await writeFile(`${path}/metrics.json`, JSON.stringify(report, null, 2))
  }
  await session.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  // Dispatch the cancellation inside the tap task before the echo can fire.
  for (const scenario of ['escape', 'blur', 'pointerdown', 'pagehide']) {
    await page.waitForTimeout(320)
    await page.evaluate((s) => {
      window.panelTiming.pulses.length = 0
      document.querySelector('.belt-item[data-act=bag]').click()
      if (!document.querySelector('.open-clasp')) throw Error('No clasp')
      if (s === 'escape')
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' }))
      else if (s === 'pointerdown') window.dispatchEvent(new PointerEvent(s))
      else window.dispatchEvent(new Event(s))
    }, scenario)
    await page.waitForTimeout(350)
    const result = await page.evaluate(() => ({
      pulses: window.panelTiming.pulses.map((a) => a[1]),
      sheets: document.querySelectorAll('.satchel').length,
      clasp: !!document.querySelector('.open-clasp'),
    }))
    assert.deepEqual(result, { pulses: [12], sheets: scenario === 'escape' ? 0 : 1, clasp: false })
    if (scenario === 'pagehide') await page.evaluate(() => window.dispatchEvent(new Event('pageshow')))
    if (result.sheets) await page.evaluate(() => document.querySelector('#dialogs [data-act=back]').click())
    console.log(scenario, 'ok')
  }
  await tap('bag')
  await tap('toggleBag')
  for (const [width, height] of [
    [320, 568],
    [360, 748],
    [393, 681],
    [754, 296],
    [844, 390],
    [533, 240],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(360)
    const item = await page.evaluate(() => {
      const grid = document.querySelector('.satchel .inventory-grid'),
        ch = grid.querySelector('button')
      const names = Array.from(grid.querySelectorAll('button strong'))
      const rect = ch.querySelector('.tile').getBoundingClientRect()
      const clip = names.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)
      return {
        button: [ch.offsetWidth, ch.offsetHeight],
        picture: [Math.round(rect.width), Math.round(rect.height)],
        n: names.length,
        clip,
      }
    })
    console.log(width, height, JSON.stringify(item))
    assert.equal(item.n, 56)
    assert.deepEqual(item.clip, [])
    report.sizes.push({ width, height, ...item })
    await page.screenshot({ path: `${path}/craft-${width}.png`, scale: 'css' })
  }
  await writeFile(`${path}/metrics.json`, JSON.stringify(report, null, 2))
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
