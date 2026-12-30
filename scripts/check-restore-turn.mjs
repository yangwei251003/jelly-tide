// Loss on the title followed by a resize used to delete buffers from the
// previous context. Loss in play also exercises the pause and save path.
// Each run uses a disposable profile and the same controls as the public game.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { createServer, preview } from 'vite'

const engine = process.env.TIDE_ENGINE ?? 'webkit'
assert(['chromium', 'webkit', 'firefox'].includes(engine))
const site = process.env.TIDE_PAGE
const root = `.local/restore-turn/${engine}${site ? '-site' : ''}`
await mkdir(root, { recursive: true })
const html = await readFile('dist/index.html', 'utf8')
const entry = html.match(/index-[\w-]+\.js/)[0]
const at = site || 'http://127.0.0.1:4358/'
const report = {
  engine,
  entry,
  physicalDevice: false,
  remote: !!site,
  version: '',
  mechanism:
    'WEBGL_lose_context on title and island. Resize to 754 x 296 and return. Save before and after undo/redo, then reload and sail.',
  navigations: [],
  injectedWarnings: [],
  events: [],
  frames: [],
  saves: [],
  issues: [],
}
const server = site
  ? null
  : await preview({
      configFile: false,
      preview: { host: '127.0.0.1', port: 4358, strictPort: true, open: false },
    })
const app = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: 'error',
})
const portrait = { width: 390, height: 681 }
const hash = (d) => createHash('sha256').update(JSON.stringify(d)).digest('hex')
const problem = (msg) => report.issues.push(String(msg).slice(0, 210))
let browser
try {
  const { Shelf } = await app.ssrLoadModule('/src/game/save.ts')
  browser = await { chromium, webkit, firefox }[engine].launch(
    engine === 'chromium'
      ? {
          args: [
            '--enable-webgl',
            '--ignore-gpu-blocklist',
            ...(process.platform === 'win32' && !process.env.SOFTWARE_GL ? ['--use-angle=d3d11'] : []),
          ],
        }
      : undefined,
  )
  report.version = browser.version()
  const page = await browser.newPage({
    viewport: portrait,
    hasTouch: true,
    deviceScaleFactor: 2,
    ...(engine === 'firefox' ? {} : { isMobile: true }),
    locale: 'zh-CN',
  })
  page.setDefaultTimeout(60000)
  page.setDefaultNavigationTimeout(150000)
  let injecting = ''
  page.on('console', (m) => {
    // Firefox identifies the exact source of the intentionally triggered
    // warning. Keep it in the record, one per loss. Any other source,
    // repeated loss, GL error, or warning still fails this run.
    if (
      engine === 'firefox' &&
      injecting &&
      m.type() === 'warning' &&
      /^\[JavaScript Warning: "WebGL context was lost\." \{file: "debugger eval code line \d+ > eval" line: 1\}\]$/.test(
        m.text(),
      ) &&
      !report.injectedWarnings.some((e) => e.label === injecting)
    ) {
      report.injectedWarnings.push({ label: injecting, message: m.text() })
      return
    }
    if (['warning', 'error'].includes(m.type())) problem(m.text())
  })
  page.on('pageerror', (err) => problem(err.message))
  page.on('response', (r) => {
    if (r.status() >= 400) problem(`${r.status()} ${new URL(r.url()).pathname}`)
  })
  const btn = (key) => page.locator(`[data-act="${key}"]:not([inert] *)`).first()
  const press = async (...keys) => {
    for (const key of keys) await btn(key).tap()
  }
  async function ready(res) {
    const status = res.status()
    const reloading = report.navigations.length === 1
    assert.equal(res.url(), new URL(at).href)
    assert.equal(res.request().method(), 'GET')
    // A 304 can reuse the first 200 only on this same-page reload. The
    // script name, rendered page and saved state must still match below.
    if (!reloading || status !== 304) assert.equal(status, 200)
    report.navigations.push(status)
    await page.locator('#boot').waitFor({ state: 'detached' })
    assert.equal(await page.evaluate(() => 'tide' in window), false)
    assert.equal(
      await page
        .locator('script[src]')
        .first()
        .evaluate((e) => e.src.split('/').pop()),
      entry,
    )
  }
  async function picture(label) {
    const png = await page.screenshot({ path: `${root}/${label}.png`, scale: 'css' })
    const result = await page.evaluate(async (data) => {
      const img = new Image()
      img.src = `data:image/png;base64,${data}`
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = 128
      canvas.height = 128
      const g = canvas.getContext('2d', { willReadFrequently: true })
      g.drawImage(
        img,
        img.width * 0.26,
        img.height * 0.32,
        img.width * 0.48,
        img.height * 0.28,
        0,
        0,
        128,
        128,
      )
      const pixels = g.getImageData(0, 0, 128, 128).data
      let total = 0,
        square = 0,
        dark = 0
      for (let i = 0; i < pixels.length; i += 4) {
        const l = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]
        total += l
        square += l * l
        if (l < 2) dark++
      }
      const n = pixels.length / 4,
        mean = total / n
      const target = document.getElementById('sea')
      return {
        mean,
        stdev: Math.sqrt(square / n - mean * mean),
        dark,
        lost: target.getContext('webgl2').isContextLost(),
        width: innerWidth,
        height: innerHeight,
      }
    }, png.toString('base64'))
    report.frames.push({ label, ...result })
    assert(!result.lost && result.dark < 8100 && result.stdev > 3, label)
  }
  async function cycle(label, playing) {
    // Subscribe before asking the browser to lose its context. Event counts
    // must belong to this loss, even if a status toast has already expired.
    const handle = await page.evaluateHandle(() => {
      const canvas = document.querySelector('#sea')
      const ctx = canvas.getContext('webgl2')
      const ext = ctx.getExtension('WEBGL_lose_context')
      if (!ext) throw Error('WEBGL_lose_context unavailable')
      const state = { lost: false, restored: false }
      canvas.addEventListener(
        'webglcontextlost',
        () => {
          state.lost = ctx.isContextLost()
        },
        { once: true },
      )
      canvas.addEventListener(
        'webglcontextrestored',
        () => {
          state.restored = !ctx.isContextLost()
        },
        { once: true },
      )
      return { state, ext }
    })
    try {
      injecting = label
      await handle.evaluate((v) => v.ext.loseContext())
      await page.waitForFunction((v) => v.state.lost, handle)
      if (playing) await btn('back').waitFor()
      await page.waitForTimeout(460)
      await handle.evaluate((v) => v.ext.restoreContext())
      await page.waitForFunction((v) => v.state.restored, handle)
      report.events.push({ label, ...(await handle.evaluate((v) => v.state)) })
    } finally {
      injecting = ''
      await handle.dispose()
    }
    if (playing) await press('back')
    for (const size of [{ width: 754, height: 296 }, portrait]) {
      await page.setViewportSize(size)
      await page.waitForFunction((s) => innerWidth === s.width && innerHeight === s.height, size)
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
      )
      await picture(`${label}-${size.width}`)
    }
    console.log(label, 'context restored, both rotations visible')
  }
  async function readSlot(label) {
    const values = await page.evaluate(() =>
      Object.fromEntries(
        Object.entries(localStorage).filter(
          ([k]) => k === 'jelly.tide.v2.1' || k.startsWith('jelly.tide.v2.1.island.'),
        ),
      ),
    )
    const save = new Shelf({ getItem: (k) => values[k] ?? null }).read(1)
    assert(save.world && !save.issue, save.issue)
    const w = save.world
    assert.equal(w.seed, 646932)
    assert.equal(w.atlas.current, 18)
    assert.equal(w.editor.undo.length, 1)
    assert.equal(w.editor.redo.length, 0)
    assert.equal(w.ground.height.length, 9409)
    const { revision, ...ground } = w.ground
    const normalized = { ...w, ground }
    report.saves.push({
      label,
      revision,
      whole: hash(w),
      exceptRevision: hash(normalized),
      height: hash(ground.height),
      paint: hash(ground.paint),
      history: hash(w.editor),
    })
    return { revision, body: hash(normalized) }
  }
  await ready(await page.goto(at))
  await cycle('title', false)
  await press('new:creative')
  await page.locator('[data-field=seed]').fill('646932')
  await page.locator('[data-field=chart]').selectOption('18')
  await press('create')
  if (await page.locator('#ui[data-lens=intro]').count()) await press('land')
  await press('tool:raise')
  await page.touchscreen.tap(173, 321)
  assert(await btn('undo').isEnabled())
  await press('save')
  const before = await readSlot('stroke')
  await cycle('island', true)
  await press('undo')
  assert(await btn('redo').isEnabled())
  await press('redo', 'save')
  const after = await readSlot('reapplied')
  assert.equal(after.revision, before.revision + 2)
  assert.equal(after.body, before.body)
  await press('pause', 'home')
  await btn('resume').waitFor()
  await press('resume')
  await btn('tool:raise').waitFor()
  await ready(await page.reload())
  assert.deepEqual(await readSlot('reload'), after)
  await press('resume')
  await btn('tool:raise').waitFor()
  assert(await btn('undo').isEnabled())
  await press('toggleWalk', 'map', 'atlas', 'inspect:13', 'sail:13')
  await page.waitForFunction(() => document.getElementById('clock')?.textContent.includes('雪线驿道'))
  await page.locator('.cloud-pass').waitFor({ state: 'detached' })
  await btn('map').waitFor()
  await page.waitForTimeout(800)
  await picture('snow')
  assert.equal(report.navigations.length, 2)
  await page.close()
  assert.deepEqual(report.issues, [])
  console.log(
    engine,
    entry,
    'PASS: two recoveries, edited island matches, reloaded state valid, next island visible',
  )
} catch (error) {
  report.failed = error.message.slice(0, 230)
  throw error
} finally {
  await browser?.close()
  await app.close()
  await server?.close()
  await writeFile(`${root}/observations.json`, `${JSON.stringify(report, null, 2)}\n`)
}
