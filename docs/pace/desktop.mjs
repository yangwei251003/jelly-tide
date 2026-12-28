// Additional 1080p check using only the public quality selector. No test hooks.
// Node's CPU counters cover every process on the host. They cannot be used to
// attribute performance to any particular application.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { chromium } from 'playwright'
import { preview } from 'vite'

const root = '.local/desktop-pace'
const port = 4471
mkdirSync(root, { recursive: true })
const stamp = () =>
  cpus().reduce(
    (acc, c) => {
      const t = c.times
      return [acc[0] + t.idle, acc[1] + t.user + t.nice + t.sys + t.idle + t.irq]
    },
    [0, 0],
  )
const percent = (a, b) => +(100 * (1 - (b[0] - a[0]) / (b[1] - a[1]))).toFixed(1)
const view = { width: 1920, height: 1080 }
const origin = `http://127.0.0.1:${port}`
const server = await preview({ preview: { host: '127.0.0.1', port, strictPort: true, open: false } })
const issues = []
const record = {
  platform: process.platform,
  viewport: view,
  deviceScaleFactor: 1,
  physicalDevice: false,
  method:
    'Chromium desktop. Whole-system CPU busy sampled with node:os before and after each interval, not process or GPU use. Rates from requestAnimationFrame. 55 frames warm-up. Quality selected through settings before starting survival. Seed 842719.',
  issues,
  trials: [],
}
const keep = () => writeFileSync(`${root}/results.json`, `${JSON.stringify(record, null, 2)}\n`)
let browser
try {
  browser = await chromium.launch({
    headless: true,
    args: [
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
    ],
  })
  record.browser = browser.version()
  for (const [index, q] of ['high', 'medium', 'low', 'low', 'medium', 'high'].entries()) {
    const page = await browser.newPage({ viewport: view, deviceScaleFactor: 1, locale: 'zh-CN' })
    const trial = { index: index + 1, quality: q, start: new Date().toISOString(), samples: [] }
    record.trials.push(trial)
    page.on('console', (m) => {
      if (['warning', 'error'].includes(m.type())) issues.push(m.text().slice(0, 120))
    })
    page.on('pageerror', (e) => issues.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400 || !r.url().startsWith(`${origin}/`))
        issues.push(`${r.status()} ${new URL(r.url()).pathname}`)
    })
    const act = (name) => page.locator(`[data-act="${name}"]:not([inert] *)`).first().click()
    try {
      await page.goto(`${origin}/`)
      await page.locator('#boot').waitFor({ state: 'detached' })
      const platform = await page.evaluate(() => {
        const gl = document.querySelector('#sea').getContext('webgl2')
        const ext = gl.getExtension('WEBGL_debug_renderer_info')
        return {
          build: [...document.scripts]
            .find((x) => x.src)
            ?.src.split('/')
            .at(-1),
          api: 'tide' in window,
          renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
        }
      })
      assert(!platform.api && platform.build)
      Object.assign(trial, platform)
      await act('settings')
      const select = page.locator('[data-field="quality"]')
      await select.selectOption(q)
      assert.equal(await select.inputValue(), q)
      await act('back')
      const measure = async (scene, n) => {
        const initial = stamp()
        const sample = await page.evaluate(async (count) => {
          const frame = () => new Promise((cb) => requestAnimationFrame(cb))
          const canvas = document.querySelector('#sea')
          for (let i = 0; i < 55; i++) await frame()
          const deltas = []
          const start = await frame()
          let last = start
          for (let i = 0; i < count; i++) {
            const t = await frame()
            deltas.push(t - last)
            last = t
          }
          deltas.sort((a, b) => a - b)
          return {
            frames: count,
            buffer: [canvas.width, canvas.height],
            fps: +((1000 * count) / (last - start)).toFixed(2),
            median: +deltas[Math.floor(count * 0.5)].toFixed(2),
            p95: +deltas[Math.floor(count * 0.95)].toFixed(2),
            over50ms: deltas.filter((n) => n > 50).length,
          }
        }, n)
        const busy = percent(initial, stamp())
        trial.samples.push({ scene, ...sample, hostBusyPercent: busy })
        console.log(index + 1, q, scene, sample.fps, sample.p95, busy)
        keep()
      }
      await measure('title', 180)
      await act('new:survival')
      await page.locator('[data-field="seed"]').fill('842719')
      await act('create')
      if (await page.locator('#ui[data-lens=intro]').count()) await act('land')
      await act('skip')
      await measure('camp', 300)
      if (index < 3) await page.screenshot({ path: `${root}/${q}.png` })
      await page.mouse.move(view.width * 0.29, view.height * 0.38)
      await page.mouse.down()
      const motion = measure('orbit', 300)
      for (let i = 0; i < 59; i++)
        await page.mouse.move(
          view.width * (0.29 + i * 0.0071),
          view.height * (0.38 + 0.034 * Math.sin(i * 0.1)),
          { steps: 4 },
        )
      await page.mouse.up()
      await motion
      assert.equal(trial.samples.length, 3)
      assert(
        trial.samples.every(
          (s) => s.fps > 0 && s.buffer.join() === (q === 'low' ? '1536,864' : '1920,1080'),
        ),
      )
      assert.deepEqual(issues, [])
    } finally {
      await page.close()
      keep()
    }
  }
} finally {
  await browser?.close()
  await server.close()
}
