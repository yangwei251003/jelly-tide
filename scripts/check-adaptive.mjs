import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { preview } from 'vite'
import { writeFile } from 'node:fs/promises'

// A deliberately throttled rAF driver verifies the medium-quality fallback.
// This test does not claim to measure the performance of a physical device.
const server = await preview({ preview: { host: '127.0.0.1', port: 4315, strictPort: true, open: false } })
const browser = await chromium.launch({
  args: [
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
      ? ['--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
  ],
})
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    locale: 'zh-CN',
  })
  const issues = []
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) issues.push(m.text().slice(0, 180))
  })
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) issues.push(r.status())
  })
  // Use real time between callbacks. No test API, save modification, or fast clock.
  await page.addInitScript(() => {
    const frame = window.requestAnimationFrame.bind(window)
    window.testGap = 0
    window.requestAnimationFrame = (fn) => {
      const started = performance.now()
      function tick(at) {
        if (at - started + 1 < window.testGap) frame(tick)
        else fn(at)
      }
      return frame(tick)
    }
  })
  const steps = []
  const read = async (name) => {
    const info = await page.evaluate(() => {
      const c = document.querySelector('#sea')
      const box = c.getBoundingClientRect()
      return {
        pixels: [c.width, c.height],
        css: [box.x, box.y, box.width, box.height],
        island: document.querySelector('.world-name')?.textContent,
      }
    })
    assert.deepEqual(info.css, [0, 0, 390, 844])
    steps.push({ name, ...info })
    console.log(name, info.pixels)
    return info
  }
  const hold = (delay) =>
    page.evaluate((gap) => {
      window.testGap = gap
    }, delay)
  const entry = (a) => page.locator(`[data-act="${a}"]:not([inert] *)`).first()
  const tap = (a) => entry(a).tap({ timeout: 13000 })
  const atWidth = async (width, timeout = 25000) =>
    page.waitForFunction((w) => document.querySelector('#sea')?.width === w, width, { timeout })
  await page.goto('http://127.0.0.1:4315/')
  await page.locator('#boot').waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => 'tide' in window), false)
  await tap('new:creative')
  await page.locator('[data-field=seed]').fill('842719')
  await page.locator('[data-field=chart]').selectOption('1')
  await tap('create')
  if (await page.locator('#ui[data-lens=intro]').count()) await tap('land')
  await entry('tool:raise').waitFor()
  assert.equal(await entry('fix').count(), 0)
  await atWidth(475, 60000)
  const initial = await read('medium')
  await hold(50)
  await atWidth(390)
  await read('moderate pressure')
  await atWidth(335)
  const low = await read('sustained pressure')
  assert.equal(low.island, initial.island)
  await hold(90)
  await atWidth(280)
  const severe = await read('heavy sustained pressure')
  assert.equal(severe.island, initial.island)
  await tap('tool:raise')
  await page.touchscreen.tap(192, 423)
  await page.waitForTimeout(780)
  assert.equal(await entry('undo').isEnabled(), true)
  await tap('undo')
  assert.equal(await entry('redo').isEnabled(), true)
  await tap('redo')
  await tap('save')
  assert.match(await page.locator('#notice').innerText(), /已保存/)
  await hold(0)
  await atWidth(335, 65000)
  await read('heavy pressure eased')
  await atWidth(390, 65000)
  await read('initial recovery')
  await atWidth(475, 65000)
  await read('stable recovery')
  assert.equal(await entry('undo').isEnabled(), true)
  await tap('pause')
  await tap('settings')
  const select = page.locator('select[data-field=quality]')
  assert.equal(await select.inputValue(), 'medium')
  await hold(50)
  for (const [quality, width] of [
    ['low', 312],
    ['high', 643],
  ]) {
    await select.selectOption(quality)
    await atWidth(width)
    await page.waitForTimeout(5300)
    const state = await read(quality)
    assert.equal(state.pixels[0], width)
    assert.equal(await select.inputValue(), quality)
  }
  await hold(0)
  await select.selectOption('medium')
  await tap('back')
  await tap('back')
  await tap('undo')
  assert.equal(await entry('redo').isEnabled(), true)
  assert.deepEqual(issues, [])
  await writeFile(
    'docs/adaptive.json',
    `${JSON.stringify(
      {
        browser: browser.version(),
        physicalDevice: false,
        ratio: 2,
        requestAnimationFrameDelayMs: [50, 90],
        steps,
        issues,
      },
      null,
      2,
    )}\n`,
  )
  console.log('adaptive resolution, touch, fixed quality and recovery PASS')
} finally {
  await browser.close()
  await server.close()
}
