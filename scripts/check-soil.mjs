// Delay and then fail the full sheet. The first two frames must have a usable
// terrain texture; a simulated online event must install the original one.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'
import { captureHeld } from './capture-held.mjs'

const engine = process.env.TIDE_ENGINE ?? 'chromium'
const legacy = process.env.TIDE_TERRAIN_BASE === '1'
const base = '.local/soil-test'
await mkdir(base, { recursive: true })
const prefix = `${base}/${engine}${legacy ? '-before' : '-after'}`
const server = await preview({
  configFile: false,
  build: { outDir: 'dist' },
  preview: { host: '127.0.0.1', port: 4386, strictPort: true },
})
const browser = await { chromium, webkit, firefox }[engine].launch(
  engine === 'chromium' ? { args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11'] } : {},
)
const report = {
  engine,
  version: browser.version(),
  legacy,
  physicalDevice: false,
  faults: [],
  requests: [],
  errors: [],
}
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    deviceScaleFactor: 2,
    ...(engine !== 'firefox' ? { isMobile: true } : {}),
    locale: 'zh-CN',
  })
  page.setDefaultTimeout(54000)
  await page.addInitScript(() => {
    const gpu = WebGL2RenderingContext.prototype
    window.uploads = []
    for (const key of ['texImage2D', 'texSubImage2D']) {
      const original = gpu[key]
      gpu[key] = function (...args) {
        const result = original.apply(this, args)
        const image = args.find((v) => v instanceof HTMLImageElement)
        if (
          image &&
          (image.naturalWidth === 1254 || image.naturalWidth === 224) &&
          image.naturalWidth === image.naturalHeight
        ) {
          window.uploads.push({
            key,
            width: image.naturalWidth,
            at: Math.round(performance.now()),
            inline: image.src.startsWith('data:'),
          })
        }
        return result
      }
    }
  })
  let missed
  const gate = new Promise((ok) => {
    missed = ok
  })
  const match = '**/assets/terrain-*.webp'
  await page.route(match, async (r) => {
    report.requests.push(new URL(r.request().url()).pathname)
    if (report.requests.length === 1) {
      await gate
      await r.abort('failed')
    } else await r.continue()
  })
  page.on('pageerror', (e) => report.errors.push(e.message))
  page.on('requestfailed', (r) => report.faults.push(new URL(r.url()).pathname))
  const btn = (k) => page.locator(`[data-act="${k}"]:not([inert] *)`).first()
  const snap = async (name) => captureHeld(engine, page, `${prefix}-${name}.png`)
  const read = () =>
    page.evaluate(() => ({
      uploads: window.uploads,
      state: document.readyState,
      load: Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd),
      check: Math.round(performance.now()),
    }))
  try {
    const expected = page.waitForRequest(match)
    await page.goto('http://127.0.0.1:4386/', { waitUntil: 'commit' })
    await expected
    await page.locator('#boot').waitFor({ state: 'detached' })
    if (!legacy) await page.waitForFunction(() => window.uploads.some((u) => u.width === 224))
    report.atMenu = await read()
    assert.equal(
      report.atMenu.uploads.some((u) => u.width === 1254),
      false,
    )
    if (!legacy) {
      assert(report.atMenu.uploads.find((u) => u.width === 224)?.inline)
      assert.equal(report.atMenu.state, 'complete')
      assert(report.atMenu.load > 0)
    }
    await snap('title')
    await btn('new:survival').tap()
    await page.locator('[data-field=seed]').fill('842719')
    await btn('create').tap()
    if (await page.locator('#ui[data-lens=intro]').count()) await btn('land').tap()
    await btn('showMove').waitFor()
    await snap('waiting')
    const handled = page.waitForEvent('requestfailed', { predicate: (r) => r.url().includes('/terrain-') })
    missed()
    await handled
  } finally {
    missed()
  }
  await page.waitForTimeout(580)
  report.offline = await read()
  await snap('without-atlas')
  assert.equal(
    report.offline.uploads.some((u) => u.width === 1254),
    false,
  )
  assert.equal(report.faults.length, 1)
  assert.equal(report.faults[0], report.requests[0])
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  if (!legacy) {
    await page.waitForFunction(() => window.uploads.some((u) => u.width === 1254 && !u.inline))
    await page.waitForTimeout(500)
    assert.equal(report.requests.length, 2)
    assert.equal(new Set(report.requests).size, 1)
  }
  report.again = await read()
  await snap('back')
  assert.deepEqual(report.errors, [])
  console.log(
    engine,
    report.atMenu.state,
    'pending',
    report.atMenu.uploads,
    'reconnected',
    report.again.uploads,
  )
} finally {
  await writeFile(`${prefix}.json`, `${JSON.stringify(report, null, 2)}\n`)
  await browser.close()
  await server.close()
}
