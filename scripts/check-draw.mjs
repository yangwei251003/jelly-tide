// Simulated WebGL creation failures and delayed first paint on the real production bundle.
// No synthetic save is created, and the production page does not expose a test API.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'

const engine = process.env.TIDE_ENGINE ?? 'chromium'
const base = process.env.TIDE_RETRY_BASE === '1'
const root = '.local/retry-start'
await mkdir(root, { recursive: true })
const prefix = `${root}/${engine}-${base ? 'original' : 'revised'}`
const web = await preview({
  configFile: false,
  build: { outDir: 'dist' },
  preview: { host: '127.0.0.1', strictPort: true, port: 4423 },
})
const home = 'http://127.0.0.1:4423/'
const browser = await { chromium, firefox, webkit }[engine].launch(
  engine === 'chromium' ? { args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11'] } : {},
)
const log = { engine, base, version: browser.version(), physicalDevice: false, cases: [], problems: [] }
try {
  const p = await browser.newPage({
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 1,
    hasTouch: true,
    locale: 'zh-CN',
  })
  p.setDefaultTimeout(44000)
  p.on('pageerror', (e) => log.problems.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') log.problems.push(m.text().slice(0, 155))
  })
  await p.addInitScript(() => {
    const mode = location.search.slice(1),
      calls = []
    window.attempts = calls
    const proto = HTMLCanvasElement.prototype
    const real = proto.getContext
    const seen = new WeakSet()
    proto.getContext = function (...args) {
      const [kind, attrs] = args
      if (kind === 'webgl2' && this.id === 'sea' && !seen.has(this)) {
        seen.add(this)
        calls.push([attrs?.powerPreference, attrs?.antialias])
        if (mode === 'interrupted' && calls.length <= 3) return { isContextLost: () => true }
        if (mode === 'restored' && calls.length === 1) {
          let lost = true
          setTimeout(() => {
            const event = new Event('webglcontextlost', { cancelable: true })
            if (this.dispatchEvent(event)) return
            lost = false
            this.dispatchEvent(new Event('webglcontextrestored'))
          }, 30)
          return { isContextLost: () => lost }
        }
        if ((mode === 'deferred' && calls.length < 3) || mode === 'absent') return null
      }
      return real.apply(this, args)
    }
    if (mode === 'slow') {
      const nativeRAF = window.requestAnimationFrame.bind(window)
      const held = []
      window.requestAnimationFrame = (cb) => -held.push(cb)
      window.restoreFrames = () => {
        window.requestAnimationFrame = nativeRAF
        for (const cb of held.splice(0)) nativeRAF(cb)
      }
    }
  })
  const btn = (k) => p.locator(`[data-act="${k}"]:not([inert] *)`).first()
  const click = async (...keys) => {
    for (const key of keys) await btn(key).click()
  }
  const ready = async () => {
    await p.locator('#boot').waitFor({ state: 'detached' })
    await btn('resume').waitFor()
    assert.equal(await p.evaluate(() => 'tide' in window), false)
    assert.equal(await p.locator('#sea').count(), 1)
  }
  const storage = () =>
    p.evaluate(() =>
      JSON.stringify(
        Object.entries(localStorage)
          .filter(([k]) => k.startsWith('jelly.tide.'))
          .sort(),
      ),
    )
  await p.goto(home)
  log.entry = await p
    .locator('script[src]')
    .first()
    .evaluate((el) => el.src.split('/').at(-1))
  await p.locator('#boot').waitFor({ state: 'detached' })
  await click('new:creative', 'create')
  if (await p.locator('#ui[data-lens=intro]').count()) await click('land')
  await click('save', 'pause', 'home')
  await ready()
  const stored = await storage()
  assert(stored.length > 1000)
  log.saveHash = createHash('sha256').update(stored).digest('hex')
  for (const mode of ['deferred', 'absent', ...(base ? [] : ['interrupted', 'restored']), 'slow']) {
    await p.goto(`${home}?${mode}`)
    const r = { mode }
    log.cases.push(r)
    const unavailable = mode === 'absent' || (mode === 'deferred' && base)
    if (unavailable) await p.locator('#boot button').waitFor()
    else if (mode === 'slow') {
      if (base) await p.waitForTimeout(13000)
      else
        await p.waitForFunction(() => document.querySelector('#boot button'), undefined, {
          polling: 110,
          timeout: 30000,
        })
    } else await ready()
    Object.assign(
      r,
      await p.evaluate(() => ({
        attempts: window.attempts,
        coarse: matchMedia('(pointer: coarse)').matches,
        touches: navigator.maxTouchPoints,
        message: document.querySelector('#boot p')?.textContent ?? '',
        choices: document.querySelectorAll('#boot button').length,
        menu: !!document.querySelector('[data-act="resume"]'),
      })),
    )
    console.log(mode, r)
    if (mode !== 'slow') {
      assert.deepEqual(
        r.attempts,
        base || mode === 'restored'
          ? [['high-performance', false]]
          : [
              ['high-performance', false],
              ['default', false],
              ['low-power', false],
              ...(mode === 'interrupted' ? [['low-power', false]] : []),
            ],
      )
    }
    if (unavailable) {
      assert.match(r.message, /WebGL 2/)
      assert.equal(r.choices, 1)
    }
    if (mode === 'slow') {
      assert.equal(r.choices, base ? 0 : 1)
      if (!base) assert.match(r.message, /第一帧/)
      await p.screenshot({ path: `${prefix}-slow.png`, timeout: 35000 })
      await p.evaluate(() => window.restoreFrames())
      await ready()
      r.firstFrameRestored = true
    }
    if (mode === 'restored' || mode === 'interrupted') {
      await p.waitForTimeout(850)
      assert.equal(await p.evaluate(() => window.attempts.length), mode === 'restored' ? 1 : 4)
      assert.equal(await btn('resume').count(), 1)
      assert.equal(await p.locator('#sea').count(), 1)
      assert(r.menu)
    }
    r.saveUnchanged = (await storage()) === stored
    assert(r.saveUnchanged)
  }
  await p.goto(home)
  await ready()
  await click('resume')
  await btn('tool:raise').waitFor()
  assert.deepEqual(log.problems, [])
  log.continued = true
} finally {
  await writeFile(`${prefix}.json`, `${JSON.stringify(log, null, 2)}\n`)
  await browser.close()
  await web.close()
}
