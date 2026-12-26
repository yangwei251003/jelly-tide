import { chromium } from 'playwright'
import { preview } from 'vite'
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'

const server = await preview({ preview: { host: '127.0.0.1', port: 4297, strictPort: true, open: false } })
const url = 'http://127.0.0.1:4297/'
const browser = await chromium.launch({
  headless: true,
  args: [
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
      ? ['--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader']),
  ],
})
const issues = []
const files = {}
const scenarios = []
const length = Number(process.env.TIDE_FRAMES) || 300
const output = process.env.TIDE_RESULT || '.local/performance.json'
try {
  for (const name of await readdir('dist', { recursive: true, withFileTypes: true })) {
    if (name.isDirectory()) continue
    const data = await readFile(`${name.parentPath}/${name.name}`)
    files[name.name] = { bytes: data.length, gzip: gzipSync(data, { level: 9 }).length }
  }
  const tabs = process.env.TIDE_QUICK ? [false] : [false, true]
  for (const mobile of tabs) {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1920, height: 1080 }
    const page = await browser.newPage({
      viewport,
      deviceScaleFactor: mobile ? 2 : 1,
      hasTouch: mobile,
      isMobile: mobile,
      locale: 'zh-CN',
    })
    const requested = new Set()
    page.on('console', (m) => {
      if (['warning', 'error'].includes(m.type())) issues.push(m.text().slice(0, 420))
    })
    page.on('pageerror', (e) => issues.push(e.message))
    page.on('response', (r) => {
      const u = new URL(r.url())
      if (r.status() >= 400 || u.origin !== new URL(url).origin) issues.push(`${u.pathname} ${r.status()}`)
      requested.add(u.pathname)
    })
    await page.goto(url)
    await page.waitForSelector('#boot', { state: 'detached' })
    const platform = await page.evaluate(() => {
      const canvas = document.querySelector('canvas')
      const gl = canvas.getContext('webgl2')
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      return {
        renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '未提供',
        size: [canvas.width, canvas.height],
        start: Math.round(performance.now()),
        resourceBytes: performance
          .getEntriesByType('resource')
          .reduce((sum, a) => sum + a.encodedBodySize, 0),
        qa: 'tide' in window,
      }
    })
    console.log(viewport, platform)
    const firstScreen = Array.from(requested)
    const results = []
    const sample = async (label, n = length) => {
      const summary = await page.evaluate(async (count) => {
        const raf = () => new Promise((r) => requestAnimationFrame(r))
        for (let i = 0; i < 55; i++) await raf()
        const values = []
        const start = await raf()
        let last = start
        for (let i = 0; i < count; i++) {
          const now = await raf()
          values.push(now - last)
          last = now
        }
        const ms = last - start
        values.sort((a, b) => a - b)
        return {
          frames: count,
          duration: Math.round(ms),
          fps: Number(((1000 * count) / ms).toFixed(2)),
          median: Number(values[Math.floor(count * 0.5)].toFixed(2)),
          p95: Number(values[Math.floor(count * 0.95)].toFixed(2)),
          over50ms: values.filter((n) => n > 50).length,
        }
      }, n)
      const entry = { scene: label, ...summary }
      results.push(entry)
      console.log(entry)
    }
    const click = async (a) => page.locator(`[data-act="${a}"]`).first().click()
    const start = async (mode) => {
      await click(`new:${mode}`)
      await page.locator('[data-field=seed]').fill('842719')
      await click('create')
    }
    await sample('title', Math.min(180, length))
    await start('survival')
    await click('skip')
    await sample('camp')
    await page.mouse.move(viewport.width * 0.29, viewport.height * 0.38)
    await page.mouse.down()
    const movement = sample('orbit')
    for (let i = 0; i < 59; i++)
      await page.mouse.move(
        viewport.width * (0.29 + i * 0.0071),
        viewport.height * (0.38 + 0.034 * Math.sin(i * 0.1)),
        { steps: 4 },
      )
    await page.mouse.up()
    await movement
    if (!process.env.TIDE_QUICK) {
      await click('pause')
      await click('home')
      await start('creative')
      await click('world')
      await click('time:3')
      await click('weather:3')
      await click('back')
      await sample('entire island, storm')
    }
    scenarios.push({ viewport, mobile, platform, firstScreen, results, requested: Array.from(requested) })
    await page.close()
  }
  const report = { browser: browser.version(), date: new Date().toISOString(), files, issues, scenarios }
  await mkdir('.local', { recursive: true })
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`)
  console.log('结果', output, issues)
  if (issues.length) process.exitCode = 1
} finally {
  await browser.close()
  await server.close()
}
