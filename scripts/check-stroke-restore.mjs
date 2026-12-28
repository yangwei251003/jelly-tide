// In a clean copy of the release, interrupt a captured touchscreen drag while
// the finger is still down. Parse the interrupted save externally, before
// pointerup, so a subsequent save cannot hide a missed background write.
import { createServer, preview } from 'vite'
import { chromium } from 'playwright'
import { createHash } from 'node:crypto'
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const path = '.local/stroke-restore'
mkdirSync(path, { recursive: true })
const srv = await preview({ preview: { host: '127.0.0.1', port: 4344, open: false, strictPort: true } })
const source = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: 'error',
})
const browser = await chromium.launch({
  args: [
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
      ? ['--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
  ],
})
const viewport = { width: 393, height: 681 }
const rec = {
  physicalDevice: false,
  engine: 'Chromium',
  fault: 'WEBGL_lose_context called before touchEnd',
  sample: '128 x 128 central area on CSS-scaled frames',
  browser: browser.version(),
  viewport,
  dpr: 2,
  seed: 842719,
  failures: [],
  events: [],
  saves: [],
  frames: [],
}
const log = (...args) => console.log(...args)
const sha = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex')
try {
  const { Shelf } = await source.ssrLoadModule('/src/game/save.ts')
  const page = await browser.newPage({
    locale: 'zh-CN',
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: rec.dpr,
    viewport,
  })
  page.on('pageerror', (e) => rec.failures.push(e.message.slice(0, 120)))
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) rec.failures.push(m.text().slice(0, 160))
  })
  page.on('response', (r) => {
    if (r.status() >= 400) rec.failures.push([r.status(), new URL(r.url()).pathname])
  })
  page.setDefaultTimeout(25000)
  const btn = (id) => page.locator(`[data-act="${id}"]:not([inert] *)`).first()
  const press = async (...ids) => {
    for (const id of ids) await btn(id).tap()
  }
  const read = async (label) => {
    const all = await page.evaluate(() =>
      Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('jelly.tide.'))),
    )
    const save = new Shelf({ getItem: (k) => all[k] ?? null }).read(1)
    assert(!save.issue && save.world, save.issue)
    const w = save.world
    assert.equal(w.seed, rec.seed)
    assert.equal(w.ground.height.length, 9409)
    assert.equal(w.ground.paint.length, 9409)
    const state = {
      label,
      world: w.atlas.current,
      weather: w.weather,
      time: w.editor.time,
      sea: w.ground.sea,
      undo: w.editor.undo.length,
      redo: w.editor.redo.length,
      strokes: w.editor.undo.map((e) => e.cells?.length),
      height: sha(w.ground.height),
      paint: sha(w.ground.paint),
    }
    rec.saves.push(state)
    log(label, state.undo, state.redo, state.strokes, state.height.slice(0, 8), state.paint.slice(0, 8))
    return state
  }
  const snap = async (label, measure = false) => {
    const raw = await page.screenshot({ path: `${path}/${label}.png` })
    const frame = { label, size: raw.length }
    if (measure) {
      Object.assign(
        frame,
        await page.evaluate(async (data) => {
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
          let dark = 0,
            total = 0,
            square = 0
          for (let j = 0; j < pixels.length; j += 4) {
            const l = 0.2126 * pixels[j] + 0.7152 * pixels[j + 1] + 0.0722 * pixels[j + 2]
            total += l
            square += l * l
            if (l < 2) dark++
          }
          const n = pixels.length / 4
          return {
            lost: document.getElementById('sea').getContext('webgl2').isContextLost(),
            dark,
            mean: total / n,
            stdev: Math.sqrt(square / n - (total / n) ** 2),
          }
        }, raw.toString('base64')),
      )
    }
    rec.frames.push(frame)
    log(frame)
    if (measure) assert(!frame.lost && frame.dark < 8100 && frame.stdev > 3)
  }
  const home = await page.goto('http://127.0.0.1:4344/', { waitUntil: 'load', timeout: 45000 })
  assert.equal(await home.text(), readFileSync('dist/index.html', 'utf8'))
  const ready = async () => {
    await page.locator('#boot').waitFor({ state: 'detached' })
    assert.equal(await page.evaluate(() => 'tide' in window), false)
  }
  await ready()
  rec.entry = await page
    .locator('script[src]')
    .first()
    .evaluate((e) => e.src.split('/').pop())
  await press('new:creative')
  await page.locator('[data-field=seed]').fill(String(rec.seed))
  await page.locator('[data-field=chart]').selectOption('18')
  await press('create')
  if (await page.locator('#ui[data-lens=intro]').count()) await press('land')
  await press('world', 'weather:3', 'time:3', 'back', 'tool:raise', 'save')
  const initial = await read('clear')
  const stroke = async () =>
    page.evaluateHandle(() => {
      const canvas = document.querySelector('#sea')
      const result = { down: 0, move: 0, up: 0, cancel: 0, pointer: 0 }
      for (const event of ['down', 'move', 'up', 'cancel']) {
        canvas.addEventListener(`pointer${event}`, (e) => {
          if (e.pointerType !== 'touch') return
          result[event]++
          result.pointer = e.pointerId
        })
      }
      return result
    })
  assert.equal(initial.world, 18)
  assert.equal(initial.undo, 0)
  assert.equal(initial.weather, 3)
  assert.equal(initial.time, 1320)
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, x = 0, y = 0) =>
    cdp.send('Input.dispatchTouchEvent', {
      type: `touch${type}`,
      touchPoints: type === 'End' ? [] : [{ id: 13, x, y, force: 0.65, radiusX: 3, radiusY: 3 }],
    })
  let prev = initial
  for (const [i, tool] of ['raise', 'paint'].entries()) {
    await press(`tool:${tool}`)
    if (i) await press('soil:4')
    await press('foldBrush')
    await page.locator('.unfold').waitFor()
    const gl = await page.evaluateHandle(() => {
      const gl = document.getElementById('sea').getContext('webgl2')
      return gl.getExtension('WEBGL_lose_context')
    })
    assert(await gl.evaluate((v) => !!v))
    const start = await page.evaluate(() => document.elementFromPoint(102, 319)?.id)
    assert.equal(start, 'sea')
    const input = await stroke()
    await touch('Start', 102, 319)
    await page.waitForTimeout(135)
    for (let k = 1; k <= 16; k++) {
      await touch('Move', 102 + 10 * k, 319 - 3 * k)
      await page.waitForTimeout(24)
    }
    await snap(`${tool}-held`, true)
    const counts = await input.evaluate(({ down, move, up, cancel, pointer }) => ({
      down,
      move,
      up,
      cancel,
      captured: document.querySelector('#sea').hasPointerCapture(pointer),
    }))
    assert(counts.down === 1 && counts.move > 0 && !counts.up && !counts.cancel && counts.captured)
    await gl.evaluate((ext) => ext.loseContext())
    await page.waitForFunction(() => document.querySelector('#notice').textContent.includes('画面连接中断'))
    await btn('back').waitFor()
    const notice = await page.locator('#notice').evaluate((el) => {
      const r = el.getBoundingClientRect()
      return {
        left: r.left,
        right: innerWidth - r.right,
        centerError: Math.abs((r.left + r.right - innerWidth) / 2),
      }
    })
    assert(notice.left >= 0 && notice.right >= 0 && notice.centerError < 1)
    const cut = await read(`${tool}-interrupted`)
    assert.equal(cut.undo, i + 1)
    assert.equal(cut.redo, 0)
    assert.notEqual(cut[tool === 'raise' ? 'height' : 'paint'], prev[tool === 'raise' ? 'height' : 'paint'])
    await touch('End')
    await snap(`${tool}-paused`)
    await gl.evaluate((ext) => ext.restoreContext())
    await page.waitForFunction(() => document.querySelector('#notice').textContent.includes('已恢复'))
    await press('back')
    await page.waitForTimeout(810)
    await snap(`${tool}-recovered`, true)
    const match = (lhs, rhs) => {
      for (const key of ['height', 'paint', 'time', 'sea', 'weather', 'world'])
        assert.equal(lhs[key], rhs[key], key)
    }
    await press('save')
    match(await read(`${tool}-saved`), cut)
    await page.reload({ waitUntil: 'load' })
    await ready()
    await press('resume')
    await btn('undo').waitFor()
    await press('undo', 'save')
    const undone = await read(`${tool}-undone`)
    match(undone, prev)
    assert.equal(undone.undo, i)
    assert.equal(undone.redo, 1)
    await press('redo', 'save')
    const redone = await read(`${tool}-redone`)
    match(redone, cut)
    assert.equal(redone.undo, cut.undo)
    assert.equal(redone.redo, 0)
    prev = redone
    rec.events.push({ tool, requestedPoints: 17, notice, ...counts, restored: true })
  }
  assert.deepEqual(rec.failures, [])
} finally {
  writeFileSync(process.env.TIDE_RESULT || `${path}/report.json`, `${JSON.stringify(rec, null, 2)}\n`)
  await browser.close()
  await source.close()
  await srv.close()
}
