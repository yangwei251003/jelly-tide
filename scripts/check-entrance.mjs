// Cold-start tap on the title page. Capture event order and the first
// audio connection for the test page only. Never read or write game state.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'
import { withHostLoad } from './host-sample.mjs'

const engine = process.env.TIDE_ENGINE ?? 'firefox'
assert(['chromium', 'firefox', 'webkit'].includes(engine))
const mode = process.env.TIDE_OPEN ?? 'creative'
assert(mode === 'creative' || mode === 'survival')
const inject = process.env.TIDE_NO_CLICK === '1'
const delay = Number(process.env.TIDE_AUDIO_START_MS ?? 0)
assert(Number.isSafeInteger(delay) && delay >= 0 && delay <= 1200)
const runs = Number(process.env.TIDE_STARTS ?? 1)
assert(Number.isSafeInteger(runs) && runs >= 1 && runs <= 8)
const folder = '.local/entrance'
const name = [engine, mode, inject ? 'suppressed' : 'normal'].join('-')
const report = {
  engine,
  mode,
  physicalDevice: false,
  suppressedClick: inject,
  simulatedConnectionDelayMs: delay,
  samples: [],
  issues: [],
}
const port = 17545
await mkdir(folder, { recursive: true })
const server = await preview({
  configFile: false,
  build: { outDir: process.env.TIDE_BUILD ?? 'dist' },
  preview: { host: '127.0.0.1', port, strictPort: true, open: false },
})

async function measure() {
  const browser = await { chromium, firefox, webkit }[engine].launch(
    engine === 'chromium'
      ? {
          args: [
            '--enable-webgl',
            '--ignore-gpu-blocklist',
            ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
          ],
        }
      : {},
  )
  try {
    report.version = browser.version()
    const p = await browser.newPage({
      locale: 'zh-CN',
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: engine !== 'firefox',
      deviceScaleFactor: 2,
    })
    p.setDefaultTimeout(58000)
    p.on('pageerror', (e) => report.issues.push(e.message.slice(0, 120)))
    await p.addInitScript(
      ({ drop, wait }) => {
        const events = []
        window.contactPath = events
        let t0
        for (const type of [
          'pointerdown',
          'pointerup',
          'pointercancel',
          'touchstart',
          'touchend',
          'touchcancel',
          'click',
          'mousedown',
          'mouseup',
          'contextmenu',
          'lostpointercapture',
          'blur',
        ]) {
          window.addEventListener(
            type,
            (e) => {
              if (type === 'pointerdown') t0 ??= performance.now()
              if (t0 === undefined || events.length > 38) return
              const target = e.target?.closest?.('[data-act]')?.dataset.act
              const nativeClick = type === 'click' && e.detail > 0 && e.isTrusted
              events.push({
                type,
                target,
                ms: Math.round(performance.now() - t0),
                id: e.pointerId,
                detail: e.detail,
                trusted: e.isTrusted,
              })
              if (drop && nativeClick) {
                e.stopImmediatePropagation()
                e.preventDefault()
              }
            },
            true,
          )
        }
        if (typeof AudioNode !== 'undefined') {
          AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
            apply(f, self, args) {
              if (t0 !== undefined && args[0] === self.context.destination) {
                // Test a single synchronous first-open stall. Applied only when
                // explicitly requested, never in the game or a performance run.
                if (wait > 0 && !events.some((e) => e.type === 'audio-stall')) {
                  const start = performance.now()
                  events.push({ type: 'audio-stall', ms: Math.round(start - t0) })
                  while (performance.now() - start < wait) {
                    // Keep the current input handler occupied for the capped interval.
                  }
                }
                events.push({ type: 'audio-connected', ms: Math.round(performance.now() - t0) })
              }
              return Reflect.apply(f, self, args)
            },
          })
        }
      },
      { drop: inject, wait: delay },
    )
    await p.goto(`http://127.0.0.1:${port}/`)
    await p.locator('#boot').waitFor({ state: 'detached' })
    const entry = await p
      .locator('script[src]')
      .first()
      .evaluate((e) => e.src.split('/').at(-1))
    const button = p.locator(`[data-act="new:${mode}"]:not([inert] *)`).first()
    await button.waitFor()
    const seed = p.locator('[data-field=seed]')
    const enabled = () => p.locator('[data-field=chart] option:enabled').count()
    const sample = await withHostLoad(async () => {
      const now = performance.now()
      await button.tap()
      const commandMs = Math.round(performance.now() - now)
      const opened = await seed.waitFor({ state: 'visible', timeout: inject ? 5000 : 58000 }).then(
        () => true,
        (e) => {
          if (e.name !== 'TimeoutError') throw e
          return false
        },
      )
      await p.waitForTimeout(450)
      const data = await p.evaluate(() => ({
        events: window.contactPath,
        visibility: document.visibilityState,
        cover: !!document.querySelector('.cover'),
        form: !!document.querySelector('[data-field=seed]'),
        focused: document.activeElement?.tagName,
        lost: document.querySelector('canvas#sea')?.getContext('webgl2')?.isContextLost(),
      }))
      const row = { entry, commandMs, opened, ...data }
      if (opened) {
        await seed.fill('842719')
        row.filled = (await seed.inputValue()) === '842719'
        if (mode === 'creative') row.enabled = await enabled()
      } else if (!inject && (await button.isVisible())) {
        // Keep the initial failure. This only distinguishes a missed first
        // gesture from an unresponsive form.
        await button.tap()
        row.nextOpened = await seed.waitFor({ state: 'visible', timeout: 12000 }).then(
          () => true,
          () => false,
        )
      }
      return row
    })
    report.samples.push(sample)
    console.log(name, sample.entry, JSON.stringify(sample))
  } finally {
    await browser.close()
  }
}

try {
  for (let i = 0; i < runs; i++) await measure()
  assert.equal(report.samples.length, runs)
  for (const s of report.samples) {
    assert(s.opened && s.form && s.filled)
    if (mode === 'creative') assert.equal(s.enabled, 19)
    if (delay) assert(s.events.some((e) => e.type === 'audio-stall'))
    assert(!s.lost)
  }
  assert.deepEqual(report.issues, [])
} catch (e) {
  report.issues.push(e.name)
  throw e
} finally {
  await server.close()
  await writeFile(`${folder}/${name}.json`, `${JSON.stringify(report, null, 2)}\n`)
}
