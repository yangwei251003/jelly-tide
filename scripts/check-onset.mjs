// Observe the first real press on a fresh release page. No audio files,
// recorded samples, microphone, device IDs or OS mixer access are needed.
// Preserve the 510 ms + 12 frame window used by the separate browser suite.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { withHostLoad } from './host-sample.mjs'

const port = 17544
const checkLevels = process.env.TIDE_CLOCK_LEVELS === '1'
const trials = Number(process.env.TIDE_AUDIO_TRIALS ?? 3)
assert(Number.isInteger(trials) && trials > 0 && trials <= 12)
const dir = '.local/onset'
const report = { physicalDevice: false, threshold: 0.00005, samples: [], issues: [] }
await mkdir(dir, { recursive: true })
const server = await preview({
  configFile: false,
  build: { outDir: 'dist' },
  preview: { host: '127.0.0.1', port, strictPort: true, open: false },
})

// A second measurement answers a separate question: do the gain controls
// actually affect the rendered samples once time advances in the audio graph?
// It never overwrites the original wall-time result or its acceptance limit.
async function levels(page) {
  const readings = []
  const measure = async (key, audible) => {
    const clock = await page.evaluate(() => window.monitorOutput.clock())
    await page.waitForFunction(
      (start) => window.monitorOutput.clock().audioMs - start >= 510,
      clock.audioMs,
    )
    const measurement = await page.evaluate(async () => {
      const { read, clock } = window.monitorOutput
      let total = 0
      const from = clock()
      for (let i = 0; i < 12; i++) {
        total += read()
        await new Promise((ok) => requestAnimationFrame(ok))
      }
      return { from, to: clock(), rms: total / 12 }
    })
    readings.push({ key, audible, clock, ...measurement })
  }
  const muted = page.locator('[data-toggle=muted]')
  const fx = page.locator('[data-range=effects]')
  await measure('sound', true)
  await muted.check()
  await measure('muted', false)
  await muted.uncheck()
  await fx.press('Home')
  await measure('musicOnly', true)
  await page.locator('[data-range=music]').press('Home')
  await measure('bothOff', false)
  await fx.press('End')
  await measure('fxOnly', true)
  await page.locator('[data-range=volume]').press('Home')
  await measure('volumeOff', false)
  return readings
}

async function trial(browser, touch) {
  const page = await browser.newPage({
    viewport: touch ? { width: 360, height: 748 } : { width: 1440, height: 900 },
    locale: 'zh-CN',
    isMobile: touch,
    hasTouch: touch,
    deviceScaleFactor: touch ? 2 : 1,
  })
  page.setDefaultTimeout(90000)
  page.on('pageerror', (e) => report.issues.push(e.message.slice(0, 130)))
  try {
    await page.addInitScript(() => {
      let down
      window.addEventListener(
        'pointerdown',
        () => {
          down = performance.now()
        },
        { capture: true, once: true },
      )
      AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
        apply(f, self, args) {
          if (args[0] === self.context.destination) {
            const c = self.context
            const monitor = c.createAnalyser()
            monitor.fftSize = 4096
            const time = () => Math.round(performance.now() - down)
            const trace = { connected: time(), states: [], firstOutput: null, firstTick: null, peaks: 0 }
            const clock = () => ({ ms: time(), audioMs: Math.round(c.currentTime * 1000) })
            const state = () => trace.states.push({ ...clock(), state: c.state })
            state()
            c.addEventListener('statechange', state)
            Reflect.apply(f, self, [monitor])
            const buf = new Float32Array(monitor.fftSize)
            const read = () => {
              monitor.getFloatTimeDomainData(buf)
              const rms = Math.sqrt(buf.reduce((a, x) => a + x * x, 0) / buf.length)
              if (!trace.firstTick && c.currentTime > 0) trace.firstTick = clock()
              if (!trace.firstOutput && rms > 0.00005) trace.firstOutput = clock()
              trace.peaks = Math.max(rms, trace.peaks)
              return rms
            }
            // Record wall and audio-clock times separately. A suspended or
            // stalled render thread can leave the analyser at zero.
            const sampler = setInterval(read, 32)
            window.monitorOutput = {
              trace,
              read,
              clock,
              stop: () => clearInterval(sampler),
              running: () => c.state === 'running',
            }
          }
          return Reflect.apply(f, self, args)
        },
      })
    })
    await page.goto(`http://127.0.0.1:${port}/`)
    await page.locator('#boot').waitFor({ state: 'detached' })
    const entry = await page
      .locator('script[src]')
      .first()
      .evaluate((s) => new URL(s.src).pathname.split('/').at(-1))
    assert.match(entry, /^index-[\w-]+\.js$/)
    assert.equal(await page.evaluate(() => !!window.monitorOutput), false)
    const command = page.locator('[data-act="settings"]:visible').first()
    const sample = await withHostLoad(async () => {
      await (touch ? command.tap() : command.click())
      await page.waitForFunction(() => window.monitorOutput?.running())
      await page.waitForTimeout(510)
      return page.evaluate(async () => {
        const { trace, clock, read, stop } = window.monitorOutput
        const start = clock()
        let total = 0
        for (let n = 0; n < 12; n++) {
          total += read()
          await new Promise((ok) => requestAnimationFrame(ok))
        }
        const end = clock()
        // Keep a later diagnostic separate. Never replace the first window.
        while (!trace.firstOutput && clock().ms < 15000) await new Promise((ok) => setTimeout(ok, 75))
        stop()
        return { ...trace, start, end, rms: total / 12, finish: clock() }
      })
    })
    if (checkLevels) sample.levels = await levels(page)
    console.log(entry, touch ? 'touch' : 'mouse', JSON.stringify(sample))
    return { entry, touch, ...sample }
  } finally {
    await page.close()
  }
}
let browser
try {
  browser = await chromium.launch({
    args: [
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
    ],
  })
  report.version = browser.version()
  for (let i = 0; i < trials; i++) {
    for (const touch of [false, true]) report.samples.push(await trial(browser, touch))
  }
  for (const r of report.samples) {
    if (checkLevels) {
      assert.equal(r.levels.length, 6)
      for (const level of r.levels) {
        assert(level.from.audioMs - level.clock.audioMs >= 510)
        if (level.audible) assert(level.rms > report.threshold && level.rms < 0.7)
        else assert(level.rms < 0.00001)
      }
    }
    assert(r.firstOutput && r.firstTick && r.connected >= 0)
    assert(r.rms > report.threshold && r.rms < 0.7)
  }
  assert.deepEqual(report.issues, [])
} catch (e) {
  report.issues.push(e.message.slice(0, 150))
  throw e
} finally {
  await browser?.close()
  await server.close()
  await writeFile(`${dir}/report.json`, `${JSON.stringify(report, null, 2)}\n`)
}
