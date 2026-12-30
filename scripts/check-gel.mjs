// Production build with Web Audio hidden. Delay the first click sound on the loopback server.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'
const base = process.env.TIDE_GEL_BASE === '1'
const engine = process.env.TIDE_ENGINE ?? 'chromium'
const dir = '.local/gel'
await mkdir(dir, { recursive: true })
const prefix = `${dir}/${engine}-${base ? 'original' : 'revised'}`
const report = { engine, base, physicalDevice: false, network: [], problems: [], taps: [] }
const delay = 1220
const server = await preview({
  configFile: false,
  build: { outDir: 'dist' },
  preview: { host: '127.0.0.1', port: 4408, strictPort: true },
  plugins: [
    {
      name: 'delay-first-contact',
      configurePreviewServer(s) {
        s.middlewares.use((req, res, next) => {
          if (!/\/gel-deep-[\w-]+\.mp3(?:[?]|$)/.test(req.url)) return next()
          const ms = report.network.length ? 0 : delay
          report.network.push({ ms, file: req.url.split('/').pop() })
          res.setHeader('Cache-Control', 'no-store')
          setTimeout(next, ms)
        })
      },
    },
  ],
})
const browser = await { chromium, firefox, webkit }[engine].launch(
  engine === 'chromium' ? { args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11'] } : {},
)
report.version = browser.version()
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    locale: 'zh-CN',
    hasTouch: true,
    ...(engine !== 'firefox' ? { isMobile: true } : {}),
  })
  p.setDefaultTimeout(50000)
  p.on('pageerror', (e) => report.problems.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) report.problems.push(r.status())
  })
  await p.addInitScript(() => {
    if (typeof AudioContext !== 'undefined')
      Object.defineProperty(window, 'AudioContext', { value: undefined, configurable: true })
    window.springLog = []
    let uid = 0
    const ids = new WeakMap()
    const proto = HTMLMediaElement.prototype
    const play = proto.play
    proto.play = function () {
      if (!this.src.includes('/gel-deep-')) return play.call(this)
      if (!ids.has(this)) ids.set(this, ++uid)
      const start = performance.now()
      const row = { id: ids.get(this), ready: this.readyState, level: this.volume }
      window.springLog.push(row)
      this.addEventListener(
        'playing',
        () => {
          row.latency = Math.round(performance.now() - start)
          row.staleSuppressed = this.paused
        },
        { once: true },
      )
      this.addEventListener(
        'error',
        () => {
          row.error = this.error?.code
        },
        { once: true },
      )
      return play.call(this)
    }
  })
  const btn = (k) => p.locator(`[data-act="${k}"]:not([inert] *)`).first()
  const tap = (k) => btn(k).tap()
  await p.goto('http://127.0.0.1:4408/')
  await p.locator('#boot').waitFor({ state: 'detached' })
  await btn('new:creative').waitFor()
  report.entry = await p
    .locator('script[src]')
    .first()
    .evaluate((el) => el.src.split('/').at(-1))
  assert.equal(report.network.length, 0)
  for (let i = 0; i < 5; i++) {
    await tap('new:creative')
    await p.waitForFunction(
      (n) => window.springLog[n] && ('latency' in window.springLog[n] || window.springLog[n].error),
      i,
    )
    const row = await p.evaluate((n) => window.springLog[n], i)
    report.taps.push(row)
    console.log(engine, i + 1, row.id, row.ready, row.latency, row.staleSuppressed)
    assert.equal(row.error, undefined)
    assert(row.level > 0)
    if (!i) {
      assert(row.latency >= delay - 40)
      assert(row.staleSuppressed)
    } else if (!base) assert.equal(row.id, report.taps[0].id)
    if (i === 1 || i === 2) await p.waitForTimeout(800)
    await tap('back')
    // Closing the sheet now has its own spring. Test distinct sounds here.
    // The sub-67 ms de-duplication window is tested with a controlled clock.
    await p.waitForTimeout(95)
  }
  console.log(report.entry, report.network)
  const ids = new Set(report.taps.map((t) => t.id))
  assert.equal(ids.size, base ? 5 : 1)
  if (!base) assert(report.taps.slice(1).some((t) => !t.staleSuppressed))
  await tap('settings')
  await p.locator('[data-toggle=muted]').check()
  await tap('back')
  await tap('new:creative')
  await p.waitForTimeout(780)
  assert.equal(await p.evaluate(() => window.springLog.length), 5)
  assert.deepEqual(report.problems, [])
  report.muted = true
} finally {
  await writeFile(`${prefix}.json`, `${JSON.stringify(report, null, 2)}\n`)
  await browser.close()
  await server.close()
}
