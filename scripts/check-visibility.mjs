// Measure the actual foreground in the built game, not just the palette.
// Pause the page clock only after a real storm frame has been drawn.
// The second frame only hides text and text shadows. Compare the same pixels.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright'
import { createServer, preview } from 'vite'

const loader = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: 'error',
})
const { makeWorld } = await loader.ssrLoadModule('/src/game/state.ts')
const { defaults, prefix } = await loader.ssrLoadModule('/src/game/save.ts')
const w = makeWorld('survival', 45839)
w.lesson = 5
w.passage.guide = false
w.clock = 1320
w.weather = 3
Object.assign(w.player.stats, { hp: 26, wound: 28, injury: 33 })
await loader.close()
const dir = '.local/visibility'
await mkdir(dir, { recursive: true })
const service = await preview({ preview: { host: '127.0.0.1', port: 4342, strictPort: true, open: false } })
const browser = await chromium.launch({
  args:
    process.platform === 'win32' ? ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11'] : [],
})
const data = {
  browser: browser.version(),
  physicalDevice: false,
  fixture: true,
  build: '',
  statistic:
    'For each text line, P90 of the observed light/dark luminance ratio over pixels lightened by at least 60 levels in one channel. Compared with same frame with transparent glyphs and no text shadows. Includes anti-aliasing. Not a compliance rating.',
  views: [],
  issues: [],
}
const selectors = [
  '.meter strong',
  '#clock b',
  '#clock small',
  '#weather-note .forecast span',
  '#weather-note .forecast small',
  '#stride span',
  '.belt-item span',
]
try {
  for (const [width, height, dpr, large] of [
    [393, 681, 2.75, false],
    [393, 681, 2.75, true],
    [754, 296, 2.75, false],
    [754, 296, 2.75, true],
    [320, 480, 2, false],
    [480, 320, 2, false],
    [390, 844, 3, false],
    [844, 390, 3, false],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: dpr,
      hasTouch: true,
      isMobile: true,
      locale: 'zh-CN',
    })
    const id = [width, height, large ? 'large' : 'normal'].join('-')
    p.on('console', (m) => {
      if (['warning', 'error'].includes(m.type())) data.issues.push(m.text().slice(0, 170))
    })
    p.on('pageerror', (e) => data.issues.push(e.message))
    p.on('response', (r) => {
      if (r.status() >= 400) data.issues.push(new URL(r.url()).pathname)
    })
    await p.clock.install()
    await p.addInitScript(
      ({ slot, key, settings }) => {
        localStorage.setItem(`${key}1`, slot)
        localStorage.setItem(`${key}settings`, settings)
      },
      {
        slot: JSON.stringify(w),
        key: prefix,
        settings: JSON.stringify({ ...defaults, large, quality: 'medium', muted: true }),
      },
    )
    await p.goto('http://127.0.0.1:4342/')
    await p.locator('#boot').waitFor({ state: 'detached' })
    const build = await p.locator('script[src]').getAttribute('src')
    data.build ||= build
    assert.equal(data.build, build)
    assert.equal(await p.evaluate(() => 'tide' in window), false)
    const tap = (a) => p.locator(`[data-act="${a}"]:not([inert] *)`).first().tap()
    await tap('slots')
    await tap('load:1')
    await p.locator('#weather-note small').waitFor()
    await p.waitForTimeout(700)
    await p.clock.pauseAt(await p.evaluate(() => Date.now() + 1500))
    const visible = async () =>
      p.evaluate((list) => {
        const lines = []
        for (const selector of list) {
          for (const el of document.querySelectorAll(selector)) {
            for (const node of el.childNodes) {
              if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue
              const range = document.createRange()
              range.selectNodeContents(node)
              for (const r of range.getClientRects()) {
                if (r.width < 2 || r.height < 2) continue
                const key = el.parentElement.dataset.stat || el.closest('[data-act]')?.dataset.act || ''
                lines.push({
                  selector,
                  key,
                  label: node.textContent.trim(),
                  font: parseFloat(getComputedStyle(el).fontSize),
                  box: [r.x, r.y, r.right, r.bottom],
                })
              }
            }
          }
        }
        return lines
      }, selectors)
    const lines = await visible()
    assert.equal(lines.filter((l) => l.selector === '.meter strong').length, 6)
    assert(lines.some((l) => l.label.includes('失血危险')))
    const shade = Number(await p.locator('#danger').evaluate((el) => getComputedStyle(el).opacity))
    assert(shade >= 0.7)
    const first = await p.screenshot({ path: `${dir}/${id}.png` })
    await p.addStyleTag({
      content: `${selectors.join(',')}{-webkit-text-fill-color:transparent!important;text-shadow:none!important}`,
    })
    assert.deepEqual(await visible(), lines)
    const back = await p.screenshot()
    const checks = await p.evaluate(
      async ({ uris, labels }) => {
        const read = async (src) => {
          const img = new Image()
          img.src = src
          await img.decode()
          const canvas = document.createElement('canvas')
          canvas.width = img.naturalWidth
          canvas.height = img.naturalHeight
          const g = canvas.getContext('2d')
          g.drawImage(img, 0, 0)
          return {
            width: canvas.width,
            height: canvas.height,
            pixels: g.getImageData(0, 0, canvas.width, canvas.height).data,
          }
        }
        const [a, b] = await Promise.all(uris.map(read))
        const rx = a.width / innerWidth,
          ry = a.height / innerHeight
        function linear(v) {
          const c = v / 255
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        }
        const luma = (rgb, k) =>
          0.2126 * linear(rgb[k]) + 0.7152 * linear(rgb[k + 1]) + 0.0722 * linear(rgb[k + 2])
        const q = (arr, k) => Math.round(arr[Math.floor((arr.length - 1) * k)] * 100) / 100
        return labels.map(({ box, ...l }) => {
          const [x, y, r, u] = box
          const ratios = []
          for (let j = Math.ceil(y * ry); j < Math.floor(u * ry); j++) {
            for (let i = Math.ceil(x * rx); i < Math.floor(r * rx); i++) {
              const k = (j * a.width + i) * 4
              if (
                Math.max(
                  a.pixels[k] - b.pixels[k],
                  a.pixels[k + 1] - b.pixels[k + 1],
                  a.pixels[k + 2] - b.pixels[k + 2],
                ) < 60
              )
                continue
              ratios.push((luma(a.pixels, k) + 0.05) / (luma(b.pixels, k) + 0.05))
            }
          }
          ratios.sort((x, y) => x - y)
          return { ...l, inkPixels: ratios.length, p50: q(ratios, 0.5), p90: q(ratios, 0.9) }
        })
      },
      { uris: [first, back].map((b) => `data:image/png;base64,${b.toString('base64')}`), labels: lines },
    )
    const weakest = checks.toSorted((a, b) => a.p90 - b.p90)[0]
    console.log(
      id,
      checks.length,
      'lowest P90',
      weakest.label,
      weakest.p90,
      'lowest ink count',
      Math.min(...checks.map((r) => r.inkPixels)),
    )
    data.views.push({
      id,
      width,
      height,
      dpr,
      large,
      shade,
      sha256: createHash('sha256').update(first).digest('hex'),
      checks,
    })
    assert(checks.every((c) => c.inkPixels >= 5 && c.p90 >= 4))
    await p.close()
  }
  assert.deepEqual(data.issues, [])
  await writeFile('docs/visibility.json', `${JSON.stringify(data, null, 2)}\n`)
} finally {
  await browser.close()
  await service.close()
}
