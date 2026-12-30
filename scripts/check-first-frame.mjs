// Exercise the production bundle through normal game controls. All browser storage is disposable.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'
import { captureHeld } from './capture-held.mjs'

const engine = process.env.TIDE_ENGINE ?? 'chromium'
assert(['chromium', 'webkit', 'firefox'].includes(engine))
const baseline = process.env.TIDE_FIRST_FRAME_BASE === '1'
const reference = process.env.TIDE_FIRST_FRAME_REFERENCE
const path = '.local/first-frame'
await mkdir(path, { recursive: true })
const prefix = `${path}/${engine}-${baseline ? 'original' : 'revised'}`
const report = { engine, baseline, physicalDevice: false, issues: [], checks: [] }
const server = await preview({
  configFile: false,
  build: { outDir: 'dist' },
  preview: { host: '127.0.0.1', port: 4389, strictPort: true },
})
const home = 'http://127.0.0.1:4389/'
const browser = await { chromium, webkit, firefox }[engine].launch(
  engine === 'chromium' ? { args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11'] } : {},
)
report.version = browser.version()
try {
  const p = await browser.newPage({
    locale: 'zh-CN',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    ...(engine !== 'firefox' ? { isMobile: true } : {}),
    deviceScaleFactor: 2,
  })
  p.setDefaultTimeout(58000)
  const btn = (k) => p.locator(`[data-act="${k}"]:not([inert] *)`).first()
  async function tap(...keys) {
    for (const key of keys) await btn(key).tap()
  }
  let fault = false
  p.on('pageerror', (err) => report.issues.push(err.message))
  p.on('console', (m) => {
    if (!fault && ['error', 'warning'].includes(m.type())) report.issues.push(m.text().slice(0, 155))
  })
  const capture = async (mark) => p.screenshot({ path: `${prefix}-${mark}.png` })
  const ready = async () => {
    await p.locator('#boot').waitFor({ state: 'detached' })
    await btn('new:creative').waitFor()
    assert.equal(await p.evaluate(() => 'tide' in window), false)
  }
  const response = await p.goto(home)
  const documentHTML = await readFile('dist/index.html', 'utf8')
  assert.equal((await response.text()).trim(), documentHTML.trim())
  await ready()
  report.entry = await p
    .locator('script[src]')
    .first()
    .evaluate((e) => e.src.split('/').at(-1))
  const monitor = async (openCount) => {
    await p.evaluate((count) => {
      const cards = () => [
        ...document.querySelectorAll('#dialogs .isle:not(.locked) canvas[data-region-map]'),
      ]
      const pins = () => [...document.querySelectorAll('#dialogs canvas[data-islet]')]
      const tmp = document.createElement('canvas')
      tmp.width = tmp.height = 108
      const pen = tmp.getContext('2d', { willReadFrequently: true })
      const measure = () =>
        pins().map((c) => {
          pen.clearRect(0, 0, 108, 108)
          pen.drawImage(c, 0, 0)
          const rgba = pen.getImageData(0, 0, 108, 108).data
          let land = 0
          for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 120) land++
          return land
        })
      const observer = new MutationObserver(() => {
        if (cards().length !== count || pins().length !== count) return
        observer.disconnect()
        const before = performance.now()
        const first = measure()
        const overhead = performance.now() - before
        const frames = []
        const step = () => {
          const complete = cards().filter((c) => c.dataset.relief === 'full').length
          frames.push({ ms: Math.round(performance.now() - before - overhead), complete })
          if (complete === count) {
            window.firstPass = { first, overhead, frames, final: measure() }
          } else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      })
      window.firstPass = null
      observer.observe(document.body, { childList: true, subtree: true })
    }, openCount)
  }
  async function check(label, count) {
    await p.waitForFunction(() => window.firstPass !== null)
    const sample = await p.evaluate(() => window.firstPass)
    // Some browsers re-encode the same image differently in independent
    // sessions. Compare decoded pixels too, directly in the same color space.
    const pixels = await p.locator('#dialogs canvas[data-islet]').evaluateAll((cs) =>
      cs.map((c) => {
        const ctx = c.getContext('2d')
        const d = ctx.getImageData(0, 0, c.width, c.height).data
        let s = ''
        for (let n = 0; n < d.length; n += 4096) s += String.fromCharCode(...d.subarray(n, n + 4096))
        return btoa(s)
      }),
    )
    const rgba = pixels.map((image) =>
      createHash('sha256').update(Buffer.from(image, 'base64')).digest('hex'),
    )
    const images = await p
      .locator('#dialogs canvas[data-islet]')
      .evaluateAll((cs) => cs.map((c) => c.toDataURL().split(',')[1]))
    const hashes = images.map((raw) =>
      createHash('sha256').update(Buffer.from(raw, 'base64')).digest('hex'),
    )
    const n = sample.first.filter((a) => a > 80).length
    console.log(
      engine,
      label,
      'first',
      n,
      'detailed',
      sample.final.filter((a) => a > 80).length,
      'unique',
      new Set(hashes).size,
      'ms',
      sample.frames.at(-1).ms,
    )
    assert.equal(rgba.length, count)
    assert.equal(new Set(rgba).size, count)
    assert.equal(hashes.length, count)
    assert.equal(new Set(hashes).size, count)
    assert(sample.final.every((a) => a > 80))
    assert.equal(await p.locator('#dialogs .sea-pin.fog-bank canvas').count(), 0)
    assert.equal(await p.locator('#dialogs .sea-pin.fog-bank').count(), 19 - count)
    if (!baseline) assert.equal(n, count)
    const details = { label, count, n, hashes, rgba, ...sample }
    report.checks.push(details)
    if (reference) {
      const other = JSON.parse(await readFile(reference, 'utf8'))
      assert.equal(other.engine, engine)
      assert.equal(other.version, report.version)
      const control = other.checks.find((c) => c.label === label)
      assert.equal(control.count, count)
      assert.equal(control.rgba?.length, count, 'Rebuild the reference with this version of the test.')
      details.pngDifferences = hashes.filter((v, i) => control.hashes[i] !== v).length
      details.pixelDifferences = rgba.filter((v, i) => control.rgba[i] !== v).length
      console.log(
        'changed stamps',
        label,
        'in PNG',
        details.pngDifferences,
        'in RGBA',
        details.pixelDifferences,
      )
      assert.deepEqual(sample.final, control.final)
      assert.deepEqual(rgba, control.rgba)
    }
    await capture(label)
  }
  await tap('new:creative')
  await p.locator('[data-field=seed]').fill('842719')
  await monitor(19)
  await tap('atlas')
  await check('empty', 19)
  await tap('inspect:18', 'chooseStart:18')
  if (await p.locator('#ui[data-lens=intro]').count()) await tap('land')
  await tap('toggleWalk', 'map', 'travel:target-0', 'survey:target-0', 'atlas', 'inspect:13', 'sail:13')
  await p.waitForFunction(() => document.getElementById('clock')?.textContent.includes('雪线驿道'))
  await p.locator('.cloud-pass').waitFor({ state: 'detached' })
  await p.reload()
  await ready()
  await tap('resume', 'map')
  await monitor(19)
  await tap('atlas')
  await check('restored', 19)
  assert.match(await p.locator('.atlas-head').innerText(), /到访\s*2\/19/)
  assert.match(await p.locator('.isle[data-act="inspect:18"]').innerText(), /20%/)
  await tap('back')
  if (await p.locator('#dialogs .panel:visible').count()) await tap('back')
  await tap('pause', 'save', 'home', 'new:survival')
  await p.locator('[data-field=seed]').fill('842719')
  await tap('create')
  if (await p.locator('#ui[data-lens=intro]').count()) await tap('land')
  await tap(
    'showMove',
    'travel:start-wood',
    'gather:start-wood',
    'axeHelp',
    'gather:start-stone',
    'axeHelp',
    'craft:axe',
    'back',
    'rest',
    'sleep:2',
    'book',
    'back',
    'map',
  )
  await monitor(2)
  await tap('atlas')
  await check('closed', 2)
  await tap('back')
  if (await p.locator('#dialogs .panel:visible').count()) await tap('back')
  await tap('pause', 'save', 'home')
  const saved = () =>
    p.evaluate(() =>
      JSON.stringify(
        Object.keys(localStorage)
          .filter((k) => k.startsWith('jelly.tide.'))
          .sort()
          .map((k) => [k, localStorage.getItem(k)]),
      ),
    )
  const prior = await saved()
  assert(prior.length > 1000)
  const inject = async (match, label) => {
    fault = true
    let blocked = 0
    await p.route(match, (r) => {
      blocked++
      return r.abort('failed')
    })
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.waitForTimeout(baseline ? 2200 : 500)
    const action = p.locator('#boot button')
    const outcome = {
      label,
      blocked,
      canRetry: await action.isVisible(),
      notice: await p.locator('#boot').innerText(),
    }
    report.checks.push(outcome)
    console.log(engine, outcome)
    assert(blocked > 0)
    assert.equal(prior, await saved())
    assert.equal(outcome.canRetry, !baseline)
    await capture(`blocked-${label}`)
    await p.unroute(match)
    fault = false
    if (baseline) await p.reload()
    else {
      await Promise.all([
        p.waitForEvent('framenavigated', (frame) => frame === p.mainFrame()),
        action.tap(),
      ])
    }
    await ready()
    assert.equal(prior, await saved())
  }
  await inject('**/assets/index-*.js', 'entry')
  await inject('**/assets/three-core-*.js', 'dependency')
  await inject('**/assets/survival-*.js', 'simulation')
  if (!baseline) {
    await inject('**/assets/index-*.css', 'stylesheet')
    let unblock
    const hold = new Promise((ok) => {
      unblock = ok
    })
    const match = '**/assets/index-*.js'
    await p.route(match, async (r) => {
      await hold
      await r.continue()
    })
    try {
      await p.reload({ waitUntil: 'commit' })
      await p.locator('#boot button').waitFor({ state: 'visible', timeout: 25000 })
      const hit = await p.locator('#boot button').evaluate((b) => {
        const r = b.getBoundingClientRect()
        return (
          b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) && r.height >= 44
        )
      })
      assert(hit)
      await captureHeld(engine, p, `${prefix}-slow.png`)
      report.checks.push({ label: 'slow', notice: await p.locator('#boot').innerText() })
      assert.equal(prior, await saved())
    } finally {
      unblock()
    }
    await ready()
    assert.equal(prior, await saved())
    await p.unroute(match)
  }
  await tap('resume')
  assert.match(await btn('cycle').innerText(), /石刃斧/)
  report.retained = true
  console.log('Save intact after each reload, stone axe equipped')
  assert.deepEqual(report.issues, [])
} finally {
  await writeFile(`${prefix}.json`, `${JSON.stringify(report, null, 2)}\n`)
  await browser.close()
  await server.close()
}
