// Measure throttled production startup, then abort all four large atlases in a separate mobile context.
import { chromium } from 'playwright'
import { preview } from 'vite'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

const home = process.env.TIDE_PAGE ?? 'http://127.0.0.1:4320/'
const server = process.env.TIDE_PAGE
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4320, strictPort: true, open: false } })
const browser = await chromium.launch({
  args: [
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
      ? ['--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
  ],
})
const device = {
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
  locale: 'zh-CN',
}
const paint = (p) =>
  p.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))),
  )
const axe = '#dialogs .tile[data-picture=axe] .supply'
const model = '#dialogs .tile .model'
const forage = '#dialogs .item-cell .tile .supply.forage'
const galley = '#dialogs .item-cell .tile .supply.galley'
const shot = async (p, name) => p.screenshot({ path: `.local/network/${name}.png` })
async function settledShot(p, name) {
  await p.locator('#dialogs').evaluate(async (dialogs) => {
    const finite = dialogs
      .getAnimations({ subtree: true })
      .filter((a) => a.effect?.getTiming().iterations !== Infinity)
    await Promise.allSettled(finite.map((a) => a.finished))
  })
  await paint(p)
  return shot(p, name)
}
const press = async (p, a) => {
  await p.locator(`[data-act="${a}"]:not([inert] *)`).first().tap()
  if (a === 'create' && (await p.locator('#ui[data-lens=intro]').count()))
    await p.locator('[data-act=land]').tap()
}
async function checkSprite(p, selector) {
  await p.locator(selector).first().waitFor({ state: 'visible' })
  const sprite = await p
    .locator(selector)
    .first()
    .evaluate(async (el) => {
      const src = /url\(["']?([^"')]+)/.exec(getComputedStyle(el).backgroundImage)?.[1]
      if (!src) return null
      const image = new Image()
      image.src = src
      await image.decode()
      // Compare layout sizes independently of the panel opening animation.
      const { clientWidth: width, clientHeight: height } = el
      return {
        picture: el.parentElement.dataset.picture,
        format: src.startsWith('data:image/webp;base64,') ? 'inline' : 'file',
        pixels: [image.naturalWidth, image.naturalHeight],
        sizeCSS: [Math.round(width), Math.round(height)],
      }
    })
  assert(sprite?.sizeCSS.every((x) => x > 10))
  return sprite
}
// The second context deliberately fails only the four large image requests.
// Verify that all gameplay, styles and compact sprite sheets keep working.
async function failHighResolution() {
  const p = await browser.newPage(device)
  const info = { faults: [], failed: [], issues: [] }
  const filter = /\/assets\/(?:inventory|models|galley|forage)-[\w-]+\.webp$/
  p.on('console', (m) => {
    if (!['warning', 'error'].includes(m.type())) return
    if (filter.test(m.location().url) && m.text().includes('net::ERR_FAILED')) return
    info.issues.push([m.type(), m.text().slice(0, 120)])
  })
  p.on('requestfailed', (r) => {
    if (!filter.test(r.url())) info.issues.push(new URL(r.url()).pathname)
    else info.failed.push([new URL(r.url()).pathname, r.failure()?.errorText])
  })
  p.on('pageerror', (e) => info.issues.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400 || new URL(r.url()).origin !== new URL(home).origin)
      info.issues.push([new URL(r.url()).pathname, r.status()])
  })
  await p.route(filter, async (route) => {
    info.faults.push(new URL(route.request().url()).pathname)
    await route.abort('failed')
  })
  await p.goto(home)
  await press(p, 'new:survival')
  await p.locator('[data-field=seed]').fill('842719')
  for (const a of ['create', 'skip', 'craft']) await press(p, a)
  await paint(p)
  info.inventory = await checkSprite(p, axe)
  assert.deepEqual(info.inventory.pixels, [278, 274])
  assert.equal(info.inventory.format, 'inline')
  info.forage = await checkSprite(p, forage)
  info.galley = await checkSprite(p, galley)
  assert.deepEqual(info.forage.pixels, [300, 300])
  assert.deepEqual(info.galley.pixels, [250, 250])
  assert.equal(info.forage.format, 'inline')
  assert.equal(info.galley.format, 'inline')
  await settledShot(p, 'low-inventory')
  for (const a of ['back', 'pause', 'home', 'new:creative', 'create', 'catalog']) await press(p, a)
  await paint(p)
  info.models = await checkSprite(p, model)
  assert.deepEqual(info.models.pixels, [384, 672])
  assert.equal(info.models.format, 'inline')
  await settledShot(p, 'low-models')
  assert.equal(info.faults.length, 4)
  assert(
    info.faults.some((s) => s.includes('/inventory-')) && info.faults.some((s) => s.includes('/models-')),
  )
  // Leave the catalogue open until the retry delay elapses, without reloading
  // the game or faking its clock. Reopen each panel after restoring connectivity.
  const start = await p.evaluate(() => performance.now())
  await p.unroute(filter)
  await p.waitForFunction((t) => performance.now() - t >= 30500, start, { timeout: 47000, polling: 250 })
  const upgrade = async (selector, name, dims, preview) => {
    await p.waitForFunction(
      ({ selector, name }) => {
        const tile = document.querySelector(selector)
        return tile && getComputedStyle(tile).backgroundImage.includes(`/assets/${name}-`)
      },
      { selector, name },
    )
    const full = await checkSprite(p, selector)
    assert.equal(full.format, 'file')
    assert.deepEqual(full.pixels, dims)
    assert.deepEqual(full.sizeCSS, preview.sizeCSS)
    return full
  }
  for (const a of ['back', 'catalog']) await press(p, a)
  info.afterReconnect = {
    models: await upgrade(model, 'models', [1536, 2688], info.models),
  }
  await settledShot(p, 'restored-models')
  for (const a of ['back', 'pause', 'home', 'new:survival', 'create', 'skip', 'craft']) await press(p, a)
  info.afterReconnect.inventory = await upgrade(axe, 'inventory', [1261, 1247], info.inventory)
  info.afterReconnect.forage = await upgrade(forage, 'forage', [1254, 1254], info.forage)
  info.afterReconnect.galley = await upgrade(galley, 'galley', [1254, 1254], info.galley)
  info.afterReconnect.elapsedMs = await p.evaluate((t) => Math.round(performance.now() - t), start)
  await settledShot(p, 'restored-inventory')
  assert.deepEqual(info.failed.map(([path]) => path).sort(), info.faults.slice().sort())
  assert.deepEqual(info.issues, [])
  await p.close()
  return info
}
try {
  const network = { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 }
  const report = {
    url: home,
    physicalDevice: false,
    browser: browser.version(),
    network,
    viewport: [390, 844],
    issues: [],
    events: [],
  }
  const page = await browser.newPage(device)
  await mkdir('.local/network', { recursive: true })
  page.setDefaultTimeout(60000)
  const dev = await page.context().newCDPSession(page)
  await dev.send('Network.enable')
  await dev.send('Network.emulateNetworkConditions', network)
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) report.issues.push(m.text().slice(0, 150))
  })
  page.on('pageerror', (e) => report.issues.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400 || new URL(r.url()).origin !== new URL(home).origin)
      report.issues.push([new URL(r.url()).pathname, r.status()])
  })
  page.on('requestfailed', (r) => report.issues.push([new URL(r.url()).pathname, r.failure()?.errorText]))
  await page.addInitScript(() => {
    const records = []
    const observer = new MutationObserver(() => {
      if (!document.getElementById('boot') && !records.length) return
      const intro = document.querySelector('[data-act="new:survival"]')
      if (!records.length) records.push({ event: 'loader', ms: Math.round(performance.now()) })
      if (intro && !document.getElementById('boot') && records.length === 1) {
        records.push({ event: 'buttons', ms: Math.round(performance.now()) })
        observer.disconnect()
      }
    })
    observer.observe(document, { childList: true, subtree: true })
    window.startupTimings = records
  })
  const button = (a) => page.locator(`[data-act="${a}"]:not([inert] *)`).first()
  const tap = (a) => press(page, a)
  const event = async (name) => {
    const ms = await page.evaluate(() => Math.round(performance.now()))
    report.events.push({ event: name, ms })
    console.log(name, ms)
  }
  const screen = (name) => shot(page, name)
  const nextPaint = () => paint(page)
  const response = await page.goto(home, { waitUntil: 'commit' })
  assert.equal(response.status(), 200)
  await page.locator('#boot p').waitFor()
  await screen('progress')
  await page.locator('#boot').waitFor({ state: 'detached' })
  await button('new:survival').waitFor()
  const timing = await page.evaluate(() => window.startupTimings)
  assert.deepEqual(
    timing.map((t) => t.event),
    ['loader', 'buttons'],
  )
  report.events.push(...timing)
  await page.waitForFunction(() =>
    performance.getEntriesByType('resource').some((r) => r.name.includes('/terrain-') && r.responseEnd > 0),
  )
  await nextPaint()
  await event('terrainDownloaded')
  await screen('title')
  await tap('new:survival')
  await page.locator('[data-field=seed]').fill('842719')
  await tap('create')
  if (await page.locator('#ui[data-lens=intro]').count()) await tap('land')
  await button('skip').waitFor()
  await event('camp')
  await tap('skip')
  await event('beforeWorkshop')
  await tap('craft')
  await page.locator('#panelTitle').waitFor()
  await event('workshop')
  report.initial = await checkSprite(page, axe)
  if (report.initial.format === 'inline') {
    assert.deepEqual(report.initial.pixels, [278, 274])
    await nextPaint()
    await event('previewReady')
    await settledShot(page, 'preview')
  }
  await page.waitForFunction((selector) => {
    const el = document.querySelector(selector)
    return (
      el &&
      getComputedStyle(el).backgroundImage.includes('/inventory-') &&
      performance
        .getEntriesByType('resource')
        .some((r) => r.name.includes('/inventory-') && r.responseEnd > 0)
    )
  }, axe)
  report.full = await checkSprite(page, axe)
  assert.deepEqual(report.full.pixels, [1261, 1247])
  assert.deepEqual(report.full.sizeCSS, report.initial.sizeCSS)
  await nextPaint()
  await event('inventoryReady')
  await screen('axe')
  assert.equal((await response.text()).trim(), (await readFile('dist/index.html', 'utf8')).trim())
  report.requests = await page.evaluate(() =>
    [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')].map(
      (r) => ({
        file: new URL(r.name).pathname,
        start: Math.round(r.startTime),
        end: Math.round(r.responseEnd),
        bytes: r.encodedBodySize,
        raw: r.decodedBodySize,
      }),
    ),
  )
  const assets = report.requests.map((r) => r.file)
  assert(assets.some((x) => x.includes('/assets/index-') && x.endsWith('.js')))
  assert.deepEqual(report.issues, [])
  console.log(report.events, 'requests', assets.length, 'issues', report.issues.length)
  await page.close()
  report.blocked = await failHighResolution()
  console.log('Simulated image failures', report.blocked.faults, 'issues', report.blocked.issues.length)
  const file =
    process.env.TIDE_NETWORK ?? (process.env.TIDE_PAGE ? '.local/network/public.json' : 'docs/network.json')
  await writeFile(file, `${JSON.stringify(report, null, 2)}\n`)
} finally {
  await browser.close()
  await server?.close()
}
