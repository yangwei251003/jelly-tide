// Count animation-loop ticks separately from WebGL scene submissions.
// A mobile browser profile does not measure device power draw or temperature.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'
import { withHostLoad } from './host-sample.mjs'
const kind = process.env.TIDE_ENGINE ?? 'chromium'
const port = Number(process.env.TIDE_POWER_PORT ?? 17442)
const live = process.env.TIDE_PAGE
// Optional half-minute intervals for comparing the start and end of a session.
const blocks = Number(process.env.TIDE_POWER_BLOCKS ?? 0)
assert(Number.isInteger(blocks) && blocks >= 0)
const cpuFactor = Number(process.env.TIDE_CPU_FACTOR ?? 1)
assert(Number.isFinite(cpuFactor) && cpuFactor >= 1 && (cpuFactor === 1 || kind === 'chromium'))
const active = process.argv.includes('--active')
if (active) assert(kind === 'chromium' && blocks === 0)
const out = `.local/power/${kind}${active ? '-active' : ''}${live ? '-live' : ''}${blocks ? '-sustained' : ''}${cpuFactor > 1 ? `-cpu${cpuFactor}` : ''}`
await mkdir(out, { recursive: true })
const server = live
  ? null
  : await preview({
      configFile: false,
      build: { outDir: process.env.TIDE_BUILD ?? 'dist' },
      preview: { host: '127.0.0.1', port, strictPort: true },
    })
let browser
const errors = []
const series = []
try {
  browser = await { chromium, webkit, firefox }[kind].launch(
    kind === 'chromium'
      ? {
          args: [
            '--enable-webgl',
            '--ignore-gpu-blocklist',
            ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
          ],
        }
      : {},
  )
  const page = await browser.newPage({
    viewport: { width: 360, height: 623 },
    deviceScaleFactor: 3,
    ...(kind !== 'firefox' ? { isMobile: true } : {}),
    hasTouch: true,
    locale: 'zh-CN',
  })
  page.setDefaultTimeout(60000)
  if (cpuFactor > 1) {
    const client = await page.context().newCDPSession(page)
    await client.send('Emulation.setCPUThrottlingRate', { rate: cpuFactor })
  }
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 210)))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 220))
  })
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    let calls = 0
    for (const key of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const draw = gl[key]
      gl[key] = function (...args) {
        if (this.canvas.id === 'sea') calls++
        return draw.call(this, ...args)
      }
    }
    // Privacy modes can round callbacks to the same clock reading. A
    // duplicate tick must not be treated as a resize while a menu is open.
    window.checkCoarseClock = async () => {
      const own = Object.getOwnPropertyDescriptor(performance, 'now')
      const stamp = performance.now()
      const before = calls
      try {
        Object.defineProperty(performance, 'now', { configurable: true, value: () => stamp })
        for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame)
        return calls - before
      } finally {
        if (own) Object.defineProperty(performance, 'now', own)
        else delete performance.now
      }
    }
    window.monitorScenes = async (ms) => {
      const next = () => new Promise(requestAnimationFrame)
      const canvas = document.querySelector('#sea')
      for (let i = 0; i < 15; i++) await next()
      const start = await next()
      let previous = calls,
        last = start,
        frames = 0,
        painted = 0,
        prev = start
      const gaps = []
      while (last - start < ms) {
        last = await next()
        if (previous !== calls) {
          painted++
          gaps.push(last - prev)
          prev = last
          previous = calls
        }
        frames++
      }
      const rate = (n) => +((n * 1000) / (last - start)).toFixed(2)
      gaps.sort((a, b) => a - b)
      return {
        seconds: +((last - start) / 1000).toFixed(3),
        frames,
        painted,
        callbacks: rate(frames),
        fps: rate(painted),
        p95: +(gaps[Math.floor(gaps.length * 0.95)] ?? 0).toFixed(2),
        over50: gaps.filter((g) => g > 50.5).length,
        width: canvas.width,
        height: canvas.height,
      }
    }
  })
  await page.goto(live || `http://127.0.0.1:${port}/`)
  const ready = () => page.locator('#boot').waitFor({ state: 'detached' })
  await ready()
  const tap = (k) => page.locator(`[data-act="${k}"]:not([inert] *)`).first().tap()
  async function sample(scene, ms = 5800) {
    const row = { scene, ...(await withHostLoad(() => page.evaluate((n) => window.monitorScenes(n), ms))) }
    series.push(row)
    console.log(scene, row.callbacks, row.fps, row.p95, row.over50)
    return row
  }
  async function moving(scene, capped) {
    for (let block = 0; block <= blocks; block++) {
      const row = block === 0 ? await sample(scene) : await sample(`${scene}-block-${block}`, 30000)
      assert(row.fps > 0)
      if (capped) {
        assert(row.fps <= 31)
        if (row.callbacks >= 45) assert(row.fps >= 26)
      }
    }
  }
  if (active) {
    const { exerciseTouch } = await import('./motion-samples.mjs')
    await exerciseTouch(page, sample)
  } else {
    await tap('new:survival')
    await page.locator('[data-field=seed]').fill('842719')
    await tap('create')
    if (await page.locator('#ui[data-lens=intro]').count()) await tap('land')
    await tap('skip')
    await page.waitForTimeout(600)
    await moving('camp', false)
    await tap('pause')
    const held = await sample('paused', 720)
    assert.equal(held.painted, 0)
    held.drawCallsWithRepeatedStamp = await page.evaluate(() => window.checkCoarseClock())
    assert.equal(held.drawCallsWithRepeatedStamp, 0)
    await tap('settings')
    const setting = page.locator('[data-toggle=saver]')
    assert.equal(await setting.isChecked(), false)
    await page.locator('.toggle:has([data-toggle=saver])>span').tap()
    assert(await setting.isChecked())
    await page.screenshot({ path: `${out}/setting.png`, scale: 'css' })
    await tap('back')
    await tap('save')
    await page.waitForTimeout(200)
    await page.reload()
    await ready()
    await tap('resume')
    await tap('pause')
    await tap('settings')
    assert(await setting.isChecked())
    await tap('back')
    await tap('back')
    await moving('camp-30', true)
    await tap('map')
    await tap('reef')
    await tap('submerge')
    await page.locator('.submerged').waitFor()
    await moving('dive-30', true)
    await tap('holdDive')
    assert.equal((await sample('dive-paused', 900)).painted, 0)
    await tap('resumeDive')
    await tap('riseDive')
    await page.locator('.reef-plate').waitFor()
  }
  assert.deepEqual(errors, [])
} finally {
  await writeFile(
    `${out}/report.json`,
    JSON.stringify(
      {
        kind,
        version: browser?.version(),
        physicalDevice: false,
        active,
        blocks,
        cpuFactor,
        series,
        errors,
      },
      null,
      2,
    ),
  )
  await browser?.close()
  await server?.close()
}
