// Read the canvases after the menu has been inserted, before the next paint.
// Recheck after progressive rendering. Do not include the readback work in FPS data.
import { chromium, webkit } from 'playwright'
import { preview } from 'vite'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { mkdir, writeFile, readFile } from 'node:fs/promises'

const folder = '.local/stamps'
const server = await preview({ preview: { host: '127.0.0.1', port: 4322, strictPort: true, open: false } })
const baseline = process.env.TIDE_STAMP_BASE === '1'
const report = { physicalDevice: false, views: [], issues: [] }
const html = (await readFile('dist/index.html', 'utf8')).trim()
const paths = process.env.TIDE_STAMP_REFERENCE
const ref = paths ? JSON.parse(await readFile(paths, 'utf8')) : undefined
await mkdir(folder, { recursive: true })
async function capture(engine) {
  const mobile = {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    locale: 'zh-CN',
  }
  const browser =
    engine === 'chromium'
      ? await chromium.launch({
          args: [
            '--enable-webgl',
            '--ignore-gpu-blocklist',
            ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
              ? ['--use-angle=d3d11']
              : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
          ],
        })
      : await webkit.launch({ executablePath: process.env.TIDE_WEBKIT_BIN })
  try {
    const p = await browser.newPage(mobile)
    const tap = (a) => p.locator(`[data-act="${a}"]:not([inert] *)`).first().tap()
    p.on('console', (m) => {
      if (['warning', 'error'].includes(m.type())) report.issues.push(m.text().slice(0, 105))
    })
    p.on('pageerror', (e) => report.issues.push(e.message))
    p.on('response', (r) => {
      if (r.status() >= 400) report.issues.push([new URL(r.url()).pathname, r.status()])
    })
    const r = await p.goto('http://127.0.0.1:4322/')
    assert.equal((await r.text()).trim(), html)
    await tap('new:creative')
    await p.locator('[data-field=seed]').fill('842719')
    await p.evaluate(() => {
      const cards = () => [...document.querySelectorAll('#dialogs .isle canvas[data-region-map]')]
      const sample = document.createElement('canvas')
      sample.width = sample.height = 160
      const ctx = sample.getContext('2d', { willReadFrequently: true })
      const read = (c) => {
        ctx.clearRect(0, 0, 160, 160)
        ctx.drawImage(c, 0, 0)
        const d = ctx.getImageData(0, 0, c.width, c.height).data
        const rgb = new Set()
        let pixels = 0
        for (let j = 0; j < d.length; j += 4)
          if (d[j + 3]) {
            if (rgb.size < 20) rgb.add(d[j] * 65536 + d[j + 1] * 256 + d[j + 2])
            pixels++
          }
        return pixels === c.width * c.height && rgb.size >= 8
      }
      window.stamps = () => cards().filter(read).length
      const observer = new MutationObserver(() => {
        if (cards().length !== 19) return
        observer.disconnect()
        window.initialMaps = window.stamps()
      })
      observer.observe(document.querySelector('#dialogs'), { childList: true, subtree: true })
    })
    await tap('atlas')
    const first = await p.evaluate(() => window.initialMaps)
    if (!baseline) assert.equal(first, 19)
    await p.waitForTimeout(520)
    const seen = await p.evaluate(() => window.stamps())
    await p.screenshot({ path: `${folder}/${engine}-${baseline ? 'before' : 'after'}.png` })
    if (!baseline)
      await p.waitForFunction(
        () => document.querySelectorAll('#dialogs .isle canvas[data-relief="full"]').length === 19,
      )
    else await p.waitForFunction(() => window.stamps() === 19, null, { polling: 250 })
    const final = await p.evaluate(() => window.stamps())
    assert.equal(final, 19)
    const images = await p.evaluate(() =>
      [...document.querySelectorAll('#dialogs .isle canvas[data-region-map]')].map(
        (c) => c.toDataURL().split(',')[1],
      ),
    )
    const digests = images.map((data) =>
      createHash('sha256').update(Buffer.from(data, 'base64')).digest('hex'),
    )
    assert.equal(new Set(digests).size, 19)
    const expected = ref?.views.find((row) => row.engine === engine && row.browser === browser.version())
    if (expected) assert.deepEqual(digests, expected.digests)
    if (ref) assert(expected)
    await p.screenshot({ path: `${folder}/${engine}-ready.png` })
    await tap('inspect:18')
    await tap('chooseStart:18')
    if (await p.locator('#ui[data-lens=intro]').count()) await tap('land')
    await tap('toggleWalk')
    assert.match(await p.locator('#clock').innerText(), /旧气象所/)
    const row = {
      engine,
      browser: browser.version(),
      viewport: mobile.viewport,
      seed: 842719,
      first,
      afterWait: seen,
      complete: final,
      comparedToPrior: !!expected,
      digests,
    }
    report.views.push(row)
    console.log(engine, first, seen, final, 'unique', new Set(digests).size, 'match', !!expected)
  } finally {
    await browser.close()
  }
}
try {
  for (const engine of ['chromium', 'webkit']) await capture(engine)
  assert.deepEqual(report.issues, [])
  await writeFile(
    process.env.TIDE_STAMP_OUTPUT ?? 'docs/stamps.json',
    `${JSON.stringify(report, null, 2)}\n`,
  )
} finally {
  await server.close()
}
