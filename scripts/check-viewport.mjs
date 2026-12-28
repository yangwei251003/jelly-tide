// Compare the physical default framebuffer and viewport after a resize.
// Do not infer the viewport from CSS or engine settings. The framebuffer may
// be one pixel smaller when the effective pixel ratio is fractional.
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

const engine = process.env.TIDE_ENGINE ?? 'chromium'
assert(['chromium', 'firefox', 'webkit'].includes(engine))
const desktop = engine === 'firefox'
const root = process.env.TIDE_DIST ?? 'dist'
const out = process.env.TIDE_PIXEL_DIR ?? '.local/viewport'
await mkdir(out, { recursive: true })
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
const server = await preview({
  configFile: false,
  build: { outDir: root },
  preview: { host: '127.0.0.1', port: 4466, strictPort: true, open: false },
})
const stats = {
  engine,
  version: browser.version(),
  physicalDevice: false,
  deviceScaleFactor: 2,
  touch: !desktop,
  build: '',
  readings: [],
  errors: [],
  warnings: [],
}
try {
  const page = await browser.newPage({
    viewport: { width: 320, height: 480 },
    hasTouch: !desktop,
    isMobile: !desktop,
    deviceScaleFactor: 2,
    locale: 'zh-CN',
  })
  page.on('pageerror', (e) => stats.errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) stats.errors.push(`${r.status()} ${new URL(r.url()).pathname}`)
  })
  page.on('console', (m) => {
    if (m.type() === 'warning') stats.warnings.push(m.text().slice(0, 240))
    if (m.type() === 'error') stats.errors.push(m.text().slice(0, 200))
  })
  await page.goto('http://127.0.0.1:4466/', { timeout: 45000 })
  await page.locator('#boot').waitFor({ state: 'detached', timeout: 36000 })
  assert.equal(await page.evaluate(() => 'tide' in window), false)
  stats.build = (await page.locator('script[src]').first().getAttribute('src')).split('/').at(-1)
  const controls = page.locator('[data-act="settings"]:not([inert] *)').first()
  if (desktop) await controls.click()
  else await controls.tap()
  const select = page.locator('select[data-field="quality"]')
  for (const quality of ['medium', 'low', 'high']) {
    await select.selectOption(quality)
    assert.equal(await select.inputValue(), quality)
    for (const [width, height] of [
      [320, 480],
      [480, 320],
      [393, 681],
      [390, 844],
      [844, 390],
      [754, 296],
      [360, 640],
      [412, 915],
      [414, 896],
      [375, 667],
      [768, 1024],
      [1024, 768],
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height])
      const sample = await page.evaluate(async () => {
        for (let i = 0; i < 5; i++) await new Promise((ok) => requestAnimationFrame(ok))
        const c = document.querySelector('#sea')
        const gl = c.getContext('webgl2')
        const box = c.getBoundingClientRect()
        const viewport = Array.from(gl.getParameter(gl.VIEWPORT))
        return {
          css: [box.width, box.height],
          canvas: [c.width, c.height],
          buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
          viewport,
          screen: gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) === null,
          contextLost: gl.isContextLost(),
        }
      })
      stats.readings.push({ quality, width, height, ...sample })
      assert.deepEqual(sample.css, [width, height])
      assert(sample.screen && !sample.contextLost)
      assert.deepEqual(sample.buffer, sample.canvas)
      assert(sample.buffer[0] > 0 && sample.buffer[1] > 0)
      const scales = quality === 'high' ? [1.65] : quality === 'low' ? [0.8] : [1.22, 1, 0.86]
      assert(
        scales.some(
          (scale) =>
            Math.floor(width * scale) === sample.buffer[0] &&
            Math.floor(height * scale) === sample.buffer[1],
        ),
        JSON.stringify(sample),
      )
    }
  }
  const wrong = stats.readings.filter(
    ({ buffer, viewport: v }) => v[0] || v[1] || v[2] !== buffer[0] || v[3] !== buffer[1],
  )
  console.log(
    engine,
    stats.build,
    stats.readings.length,
    'sizes',
    wrong.length,
    'mismatches',
    stats.warnings.length,
    'warnings',
    stats.errors.length,
    'errors',
  )
  assert.equal(wrong.length, 0)
  assert.deepEqual(stats.warnings, [])
  assert.deepEqual(stats.errors, [])
} finally {
  await writeFile(`${out}/${engine}.json`, `${JSON.stringify(stats, null, 2)}\n`)
  await browser.close()
  await server.close()
}
