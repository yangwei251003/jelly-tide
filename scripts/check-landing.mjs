// Diagnose a slow create click. The release gate still uses its original
// 12-second timeout. This trace distinguishes time in the page from the time
// the controller takes to get a response. It cannot detect a display scan.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'
import { withHostLoad } from './host-sample.mjs'

const engine = process.env.TIDE_ENGINE ?? 'firefox'
const runs = Number(process.env.TIDE_STARTS ?? (engine === 'firefox' ? 3 : 1))
assert(['chromium', 'firefox', 'webkit'].includes(engine))
assert(Number.isInteger(runs) && runs >= 1 && runs <= 10)
const port = 17543
const address = process.env.TIDE_PAGE
const folder = '.local/landing'
const target = `${folder}/${engine}${process.env.TIDE_LAND_PHONE === '1' ? '-touch' : ''}${address ? '-live' : ''}.json`
const samples = []
const touch = process.env.TIDE_LAND_PHONE === '1'
const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 }
const report = {
  engine,
  viewport,
  live: !!address,
  physicalDevice: false,
  measuredIn: 'ms',
  samples,
  issues: [],
}
await mkdir(folder, { recursive: true })
const server = address
  ? null
  : await preview({
      configFile: false,
      build: { outDir: 'dist' },
      preview: { host: '127.0.0.1', port, strictPort: true, open: false },
    })
try {
  for (let i = 0; i < runs; i++) {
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
        viewport,
        locale: 'zh-CN',
        ...(touch ? { isMobile: engine !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : {}),
      })
      // Keep recording past slow starts. Release assertions retain their original limits.
      p.setDefaultTimeout(120000)
      p.on('pageerror', (e) => report.issues.push(e.message.slice(0, 160)))
      const button = (k) => p.locator(`[data-act="${k}"]:not([inert] *)`).first()
      const act = (k) => (touch ? button(k).tap() : button(k).click())
      await p.addInitScript(() => {
        const steps = { lost: 0 }
        window.firstIsland = steps
        const stamp = () => Math.round(performance.now())
        window.addEventListener('webglcontextlost', () => steps.lost++, true)
        window.addEventListener(
          'DOMContentLoaded',
          () => {
            steps.domReady = stamp()
          },
          { once: true },
        )
        window.addEventListener(
          'load',
          () => {
            steps.loaded = stamp()
          },
          { once: true },
        )
        const observer = new MutationObserver(() => {
          const boot = document.getElementById('boot')
          if (boot) {
            steps.overlay ??= stamp()
            if (boot.hasAttribute('data-starting')) steps.script ??= stamp()
            if (boot.querySelector('button')) steps.reloadOffered ??= stamp()
            return
          }
          if (steps.overlay !== undefined) {
            steps.firstDraw = stamp()
            observer.disconnect()
          }
        })
        observer.observe(document, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['data-starting'],
        })
      })
      const boot = await withHostLoad(async () => {
        const begin = performance.now()
        await p.goto(address || `http://127.0.0.1:${port}/`)
        await p.locator('#boot').waitFor({ state: 'detached' })
        const hostObserved = Math.round(performance.now() - begin)
        const metrics = await p.evaluate(() => {
          const end = performance
            .getEntriesByType('resource')
            .filter((r) => /\.js(\?|$)/.test(r.name))
            .map((r) => r.responseEnd)
          return { ...window.firstIsland, scriptArrived: end.length ? Math.round(Math.max(...end)) : null }
        })
        return { ...metrics, hostObserved, within45Seconds: hostObserved <= 45000 }
      })
      console.log(engine, i + 1, 'start', JSON.stringify(boot))
      assert(Number.isFinite(boot.firstDraw))
      assert.equal(await p.evaluate(() => 'tide' in window), false)
      const entry = await p
        .locator('script[src]')
        .first()
        .evaluate((s) => s.src.split('/').pop())
      // Match the original release check's initial capture and input sequence.
      await p.screenshot()
      await act('new:survival')
      await p.locator('[data-field=seed]').fill('842719')
      await p.evaluate(() => {
        const stats = {}
        window.landingTimes = stats
        const trigger = (e) => e.isTrusted && e.target.closest('[data-act=create]')
        const ms = (t) => Math.round((performance.now() - t) * 10) / 10
        const usable = (key) => {
          const b = document.querySelector(`[data-act="${key}"]:not([inert] *)`)
          if (!b || b.disabled || !b.isConnected) return false
          const r = b.getBoundingClientRect()
          return (
            r.width > 0 &&
            r.height > 0 &&
            b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))
          )
        }
        let down
        window.addEventListener(
          'pointerdown',
          (e) => {
            if (trigger(e)) down = performance.now()
          },
          { capture: true, passive: true },
        )
        window.addEventListener(
          'click',
          (e) => {
            if (!trigger(e)) return
            const t = performance.now()
            stats.downToClick = ms(down)
            const postClick = () => {
              stats.eventComplete = ms(t)
              window.removeEventListener('click', postClick)
            }
            window.addEventListener('click', postClick)
            const observer = new MutationObserver(() => {
              if (
                !document.querySelector('#survey [data-act=land]') &&
                !document.querySelector('[data-act=skip]')
              )
                return
              stats.mounted = ms(t)
              observer.disconnect()
            })
            observer.observe(document.getElementById('ui'), { subtree: true, childList: true })
            let prev = ''
            const sample = () => {
              const key = usable('land') ? 'land' : usable('skip') ? 'skip' : ''
              if (key && key === prev) {
                stats.control = key
                stats.secondFrame = ms(t)
                observer.disconnect()
                return
              }
              if (key) stats.firstFrame = ms(t)
              prev = key
              requestAnimationFrame(sample)
            }
            requestAnimationFrame(sample)
          },
          { capture: true, passive: true },
        )
      })
      const trace = await withHostLoad(async () => {
        const begin = performance.now()
        await act('create')
        const command = Math.round(performance.now() - begin)
        await p.waitForFunction(() => !!window.landingTimes.control)
        const stats = await p.evaluate(() => window.landingTimes)
        const hostObserved = Math.round(performance.now() - begin)
        if (await p.locator('#ui[data-lens=intro]').count()) await act('land')
        await act('skip')
        const mapBegin = performance.now()
        await act('map')
        await button('reef').waitFor()
        const mapOpenedMs = Math.round(performance.now() - mapBegin)
        return {
          entry,
          ...stats,
          command,
          hostObserved,
          withinOriginalClickTimeout: command <= 12000,
          mapOpened: true,
          mapOpenedMs,
        }
      })
      console.log(engine, i + 1, JSON.stringify(trace))
      await act('back')
      await act('pause')
      await act('save')
      await act('home')
      await button('new:creative').waitFor()
      await p.evaluate((touchscreen) => {
        // Time from the trusted input that actually opens the menu. A
        // compatibility click can be late or absent after a touch release.
        const trigger = touchscreen ? 'pointerup' : 'click'
        window.addEventListener(
          trigger,
          (e) => {
            if (!e.isTrusted || !e.target.closest('[data-act="new:creative"]')) return
            if (touchscreen && e.pointerType !== 'touch') return
            const start = performance.now()
            const timing = { trigger }
            window.creationMenu = timing
            let previous = false
            const examine = () => {
              const el = document.querySelector('[data-field=chart]')
              if (
                el &&
                el.getBoundingClientRect().height > 0 &&
                el.querySelectorAll('option:enabled').length === 19
              ) {
                if (previous) {
                  timing.secondFrame = Math.round(performance.now() - start)
                  return
                }
                timing.firstFrame = Math.round(performance.now() - start)
                previous = true
              }
              requestAnimationFrame(examine)
            }
            requestAnimationFrame(examine)
          },
          { capture: true, passive: true },
        )
      }, touch)
      const creationMenu = await withHostLoad(async () => {
        const start = performance.now()
        await act('new:creative')
        const command = Math.round(performance.now() - start)
        await p.waitForFunction(() => Number.isFinite(window.creationMenu?.secondFrame))
        const frames = await p.evaluate(() => window.creationMenu)
        const enabled = await p.locator('[data-field=chart] option:enabled').count()
        assert.equal(enabled, 19)
        return { ...frames, command, withinOriginalClickTimeout: command <= 12000, enabled }
      })
      console.log(engine, i + 1, 'creation', JSON.stringify(creationMenu))
      samples.push({ ...trace, boot, touch, creationMenu })
      assert(Number.isFinite(trace.downToClick) && Number.isFinite(trace.mounted))
      assert(trace.secondFrame >= trace.firstFrame)
    } finally {
      await browser.close()
    }
  }
  assert.equal(samples.length, runs)
  assert.deepEqual(report.issues, [])
} catch (e) {
  report.issues.push(e.message.slice(0, 160))
  throw e
} finally {
  await server?.close()
  await writeFile(target, `${JSON.stringify(report, null, 2)}\n`)
}
