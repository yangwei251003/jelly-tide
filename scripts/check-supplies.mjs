// Cover, satchel and recovery of the three full-size icon sheets after a network error.
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'

const engine = process.env.TIDE_ENGINE ?? 'chromium'
const original = process.env.TIDE_SUPPLIES_BASE === '1'
const report = { engine, original, physicalDevice: false, issues: [], requests: [], failed: [] }
const prefix = `.local/supplies/${engine}-${original ? 'original' : 'revised'}`
await mkdir('.local/supplies', { recursive: true })
const server = await preview({
  configFile: false,
  build: { outDir: 'releases/guide' },
  preview: { host: '127.0.0.1', port: 4424, strictPort: true },
})
const browser = await { chromium, webkit, firefox }[engine].launch()
report.version = browser.version()
try {
  const p = await browser.newPage({
    locale: 'zh-CN',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    ...(engine === 'firefox' ? {} : { isMobile: true }),
  })
  p.setDefaultTimeout(55000)
  let offline = true
  const match = /\/images\/(inventory|forage|galley)\.webp$/
  p.on('pageerror', (err) => report.issues.push(err.message))
  p.on('requestfailed', (r) => {
    if (match.test(r.url())) report.failed.push(r.url().split('/').at(-1))
  })
  await p.route(match, (r) => {
    report.requests.push({ file: r.request().url().split('/').at(-1), offline })
    return offline ? r.abort('failed') : r.continue()
  })
  const sample = () =>
    p.evaluate(async () => {
      const groups = {}
      const nodes = [...document.querySelectorAll('#objects .supply')]
      const jobs = []
      const bounds = []
      for (const n of nodes) {
        const g = n.classList[1] ?? 'inventory'
        const css = getComputedStyle(n)
        const s = css.backgroundImage.slice(4, -1).replace(/^['"]|['"]$/g, '')
        bounds.push([n.closest('[data-id]').dataset.id, css.backgroundSize, css.backgroundPosition])
        if (groups[g]) {
          groups[g].tiles++
          continue
        }
        const detail = {
          tiles: 1,
          inline: s.startsWith('data:image/'),
          source: s.startsWith('data:') ? 'inline' : s.split('/').pop(),
        }
        groups[g] = detail
        if (s && (!window.blockedSheets || detail.inline || g === 'arrows')) {
          jobs.push(
            new Promise((ok) => {
              const img = new Image()
              img.onload = () => {
                detail.pixels = [img.naturalWidth, img.naturalHeight]
                ok()
              }
              img.onerror = () => {
                detail.failed = true
                ok()
              }
              img.src = s
            }),
          )
        }
      }
      await Promise.all(jobs)
      return {
        groups,
        bounds,
        items: nodes.length,
        extra: document.documentElement.scrollWidth - innerWidth,
      }
    })
  await p.goto('http://127.0.0.1:4424/')
  await p.waitForFunction(() => document.getElementById('objects').children.length === 95)
  await p.evaluate(() => {
    window.blockedSheets = true
  })
  report.beforeScroll = report.requests.length
  const shown = Date.now()
  if (!original) assert.equal(report.beforeScroll, 0)
  await p
    .locator('#provisions')
    .evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }))
  await p.waitForFunction(() => document.getElementById('provisions').getBoundingClientRect().top < 120)
  // An observer notification may follow a slow layout. Prove the failures
  // really occurred instead of treating a short fixed delay as network state.
  if (new Set(report.failed).size !== 3)
    await p.waitForEvent('requestfailed', {
      predicate: (r) => match.test(r.url()) && new Set(report.failed).size === 3,
    })
  report.sampleAfterMs = Date.now() - shown
  report.preview = await sample()
  console.log(
    'Before scroll',
    report.beforeScroll,
    'failed',
    report.failed,
    'preview',
    report.preview.groups,
  )
  assert.equal(report.preview.items, 95)
  assert.equal(report.preview.extra, 0)
  const tiles = { inventory: 33, forage: 36, galley: 25, arrows: 1 }
  for (const [g, n] of Object.entries(tiles)) {
    const row = report.preview.groups[g]
    assert.equal(row.tiles, n)
    if (!original) assert(row.inline && row.pixels[0] > 0)
  }
  await p.screenshot({ path: `${prefix}-fallback.png` })
  assert.equal(new Set(report.failed).size, 3)
  await p.locator('[data-id=mussel]').tap()
  assert.equal(await p.locator('#leaf h3').first().textContent(), '贻贝')
  await p.locator('#wipe').tap()
  await p
    .locator('#provisions')
    .evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }))
  offline = false
  await p.evaluate(() => {
    window.blockedSheets = false
    window.dispatchEvent(new Event('online'))
  })
  if (!original) {
    await p.waitForFunction(() =>
      ['inventory', 'forage', 'galley'].every((k) =>
        document.getElementById('provisions').style.getPropertyValue(`--book-${k}`).includes(`${k}.webp`),
      ),
    )
    report.full = await sample()
    console.log('Restored', report.full.groups)
    assert.deepEqual(report.preview.bounds, report.full.bounds)
    assert.equal(report.full.extra, 0)
    for (const key of ['inventory', 'forage', 'galley']) {
      const photo = report.full.groups[key]
      assert(!photo.inline)
      assert.equal(photo.source, `${key}.webp`)
      assert(photo.pixels[0] > report.preview.groups[key].pixels[0])
    }
    assert(report.full.groups.arrows.inline)
    await p.screenshot({ path: `${prefix}-restored.png` })
  }
  assert.deepEqual(report.issues, [])
  report.ok = true
} finally {
  await writeFile(`${prefix}.json`, `${JSON.stringify(report, null, 2)}\n`)
  await browser.close()
  await server.close()
}
