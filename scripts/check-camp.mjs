// Compare the unpacked release and dist in alternating order. Capture the
// cadence of submitted WebGL work, independently of callback frequency.
// The test runs in disposable browser contexts. No player state is imported.
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { withHostLoad } from './host-sample.mjs'
import { resolve, join } from 'node:path'
import { chromium } from 'playwright'

const prev = process.env.TIDE_PREV
assert(prev, 'Set TIDE_PREV to an unpacked copy of the 3.0.0 web release')
const releases = [resolve(prev), resolve('dist')]
const site = 'http://127.0.0.1:17596/'
const seed = 842719
const browser = await chromium.launch({
  args: [
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
  ],
})
const report = {
  physicalDevice: false,
  browser: browser.version(),
  seed,
  startedAt: new Date().toISOString(),
  runs: [],
  issues: [],
}
async function measure(release, quality, trial) {
  const touch = quality === 'medium'
  const viewport = touch ? { width: 360, height: 623 } : { width: 1920, height: 1080 }
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: touch ? 3 : 1,
    hasTouch: touch,
    isMobile: touch,
    locale: 'zh-CN',
    serviceWorkers: 'block',
  })
  const check = { trial, release: release ? '3.1.0' : '3.0.0', quality, viewport, simulatedTouch: touch }
  try {
    page.on('pageerror', (e) => report.issues.push(e.message.slice(0, 130)))
    page.on('response', (r) => {
      if (r.status() >= 400) report.issues.push(r.status())
    })
    await page.route('**/*', async (route) => {
      const url = route.request().url()
      if (!url.startsWith(site)) return route.abort()
      const asset = url.slice(site.length) || 'index.html'
      if (!/^(?:index\.html|mark\.svg|NOTICE\.txt|assets\/[\w-]+\.(?:css|js|webp|mp3))$/.test(asset))
        return route.abort()
      return route.fulfill({
        path: join(releases[release], asset),
        headers: { 'Cache-Control': 'no-store' },
      })
    })
    await page.addInitScript(() => {
      let calls = 0
      const prototype = WebGL2RenderingContext.prototype
      for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const draw = prototype[name]
        prototype[name] = function (...args) {
          if (this.canvas.id === 'sea') calls++
          return draw.call(this, ...args)
        }
      }
      window.campSeries = async (frames) => {
        const canvas = document.querySelector('#sea')
        const next = () => new Promise(requestAnimationFrame)
        for (let i = 0; i < 60; i++) await next()
        const start = await next()
        const old = calls
        let last = start,
          current = start,
          submitted = 0,
          previous = calls
        const gaps = [],
          draws = []
        for (let i = 0; i < frames; i++) {
          current = await next()
          if (calls === previous) continue
          submitted++
          gaps.push(current - last)
          draws.push(calls - previous)
          last = current
          previous = calls
        }
        const seconds = (current - start) / 1000
        const p = (sorted, k) => +(sorted[Math.floor(k * sorted.length)] ?? 0).toFixed(2)
        gaps.sort((a, b) => a - b)
        draws.sort((a, b) => a - b)
        return {
          frames,
          submitted,
          canvas: [canvas.width, canvas.height],
          seconds: +seconds.toFixed(3),
          callbacks: +(frames / seconds).toFixed(2),
          fps: +(submitted / seconds).toFixed(2),
          p50: p(gaps, 0.5),
          p95: p(gaps, 0.95),
          p99: p(gaps, 0.99),
          over50: gaps.filter((g) => g > 50.5).length,
          medianCalls: p(draws, 0.5),
          totalCalls: calls - old,
        }
      }
    })
    await page.goto(site)
    await page.locator('#boot').waitFor({ state: 'detached' })
    assert.equal(await page.evaluate(() => 'tide' in window), false)
    check.entry = await page
      .locator('script[src]')
      .first()
      .evaluate((el) => el.src.split('/').at(-1))
    if (!release) assert.equal(check.entry, 'index-BTXskbo6.js')
    else assert((await readFile('dist/index.html', 'utf8')).includes(check.entry))
    const press = async (key) => {
      const b = page.locator(`[data-act="${key}"]:not([inert] *)`).first()
      await (touch ? b.tap() : b.click())
    }
    await press('settings')
    const q = page.locator('[data-field="quality"]')
    await q.selectOption(quality)
    assert.equal(await q.inputValue(), quality)
    await press('back')
    await press('new:survival')
    await page.locator('[data-field=seed]').fill(String(seed))
    await press('create')
    if (await page.locator('#ui[data-lens=intro]').count()) await press('land')
    await press('skip')
    const sample = async (frames) => {
      const result = await withHostLoad(() => page.evaluate((n) => window.campSeries(n), frames))
      assert(result.submitted > 0 && result.totalCalls >= result.submitted)
      return result
    }
    check.camp = await sample(300)
    await press('bag')
    await page.locator('.satchel').waitFor()
    await press('back')
    check.returned = await sample(150)
    report.runs.push(check)
    console.log(
      trial,
      check.release,
      quality,
      check.camp.fps,
      check.camp.p95,
      check.camp.hostCpuPercent,
      check.returned.fps,
    )
  } finally {
    await page.close()
  }
}
try {
  for (const trial of [1, 2]) {
    for (const quality of ['high', 'low', 'medium']) {
      for (const version of trial === 1 ? [0, 1] : [1, 0]) await measure(version, quality, trial)
    }
  }
  assert.deepEqual(report.issues, [])
  await mkdir('.local', { recursive: true })
  await writeFile(process.env.TIDE_CAMP ?? '.local/camp.json', `${JSON.stringify(report, null, 2)}\n`)
} finally {
  await browser.close()
}
