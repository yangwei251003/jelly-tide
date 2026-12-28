// QA contact sheets. Only the outer headings and arrangement are added here.
// Individual tiles use the game's own HTML helper and compiled mobile stylesheet.
import { createServer, preview } from 'vite'
import { chromium } from 'playwright'
import { readFile, mkdir, readdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const vite = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: 'error',
})
const { library, enemies, assetName } = await vite.ssrLoadModule('/src/data/world.ts')
const { items, itemName } = await vite.ssrLoadModule('/src/data/catalog.ts')
const { tile } = await vite.ssrLoadModule('/src/ui/icons.ts')
await vite.close()
const index = await readFile('dist/index.html', 'utf8')
const css = index.match(/href="(\.\/assets\/[^"]+\.css)"/)?.[1]
assert(css, 'build first')
const server = await preview({ preview: { host: '127.0.0.1', port: 4311, strictPort: true, open: false } })
const browser = await chromium.launch()
await mkdir('docs/icons', { recursive: true })
const report = []
try {
  for (const models of [false, true]) {
    const list = models ? [...library, ...Object.keys(enemies)] : Object.keys(items)
    const width = models ? 54 : 46
    const cols = models ? 4 : 5
    const file = models ? 'models' : 'inventory'
    const parts = list
      .map(
        (k) =>
          `<div class="item-cell">${tile(k, 30, models)}<b>${models ? assetName(k) : itemName(k)}</b></div>`,
      )
      .join('')
    const page = await browser.newPage({
      viewport: { width: 390, height: Math.ceil(list.length / cols) * (width + 36) + 108 },
      hasTouch: true,
      deviceScaleFactor: 2,
      isMobile: true,
      locale: 'zh-CN',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url())
    })
    const url = 'http://127.0.0.1:4311/sheet'
    await page.route(url, (r) =>
      r.fulfill({
        contentType: 'text/html;charset=utf-8',
        body: `<!doctype html><html lang="zh-CN"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="${css}">
   <style>
   body{padding:0;background:#122b2e;color:#ffedc8;overflow:hidden;margin:0;font:14px "Microsoft Yahei",sans-serif}
   header{padding:15px 13px;display:flex;align-items:center;justify-content:space-between;font-size:19px;font-weight:bold}
   header small{color:#d7b77e;font:13px monospace}
   .panel{all:unset;display:block;padding:8px;background:#e3d9bf}
   .grid{display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px}
   .item-cell{all:unset;display:flex;flex-direction:column;justify-content:center;align-items:center;background:#f8f3e5;height:${width + 32}px;gap:3px;border-radius:5px;color:#272a22}
   .item-cell b{font-size:13px;white-space:nowrap}footer{font-size:12px;padding:10px 14px;color:#e1d8bc;letter-spacing:.5px}
   </style>
   <body class="touch"><header>${models ? '岛屿物件与生物' : '随身物资与装备'}<small>${list.length} / JELLY TIDE</small></header>
   <section class="panel"><div class="grid ${models ? 'catalog' : ''}">${parts}</div></section>
   <footer>图标实际样式　·　${width} CSS px　·　390 px 宽触屏布局</footer></body></html>`,
      }),
    )
    await page.goto(url)
    const requests = models ? ['models'] : ['inventory', 'forage', 'galley']
    const assets = await readdir('dist/assets')
    const sheets = requests.map((name) => {
      const matches = assets.filter((path) => path.startsWith(`${name}-`) && path.endsWith('.webp'))
      assert.equal(matches.length, 1)
      return { file: name, src: `./assets/${matches[0]}` }
    })
    for (const variant of ['preview', 'full']) {
      if (variant === 'full')
        await page.evaluate(
          async (sheets) =>
            Promise.all(
              sheets.map(async ({ file, src }) => {
                const image = new Image()
                image.src = src
                await image.decode()
                document.documentElement.style.setProperty(`--${file}-sheet`, `url("${image.src}")`)
              }),
            ),
          sheets,
        )
      const check = await page.evaluate(async () => {
        const cells = [...document.querySelectorAll('.tile')]
        const imgs = new Set()
        const rects = cells.map((el) => {
          const rect = el.getBoundingClientRect()
          const s = getComputedStyle(el.firstElementChild)
          imgs.add(s.backgroundImage)
          return [rect.width, rect.height, s.backgroundImage, s.backgroundPosition, el.dataset.picture]
        })
        for (const img of imgs) {
          const image = new Image()
          image.src = img.slice(5, -2)
          await image.decode()
        }
        return {
          high: [...imgs].filter((value) => value.includes('/assets/') && value.includes('.webp')).length,
          unique: new Set(rects.map((row) => row[2] + row[3])).size,
          dimensions: rects.map((row) => row.slice(0, 2)),
          keys: rects.map((row) => row[4]),
          bottom: document.querySelector('footer').getBoundingClientRect().bottom,
        }
      })
      assert.equal(check.high, variant === 'full' ? requests.length : 0)
      assert.equal(check.keys.length, list.length)
      assert.equal(check.unique, list.length)
      assert(check.dimensions.every(([x, y]) => x === width && y === width))
      assert(check.bottom <= page.viewportSize().height)
      assert.deepEqual(errors, [])
      // Compare what the browser actually painted, excluding every text label.
      // Different atlas coordinates alone cannot catch duplicated illustrations.
      const path = `docs/icons/${file}${variant === 'full' ? '' : '-preview'}.png`
      const png = await page.screenshot({ path })
      const pixels = await page.evaluate(async (base64) => {
        const image = new Image()
        image.src = `data:image/png;base64,${base64}`
        await image.decode()
        const sheet = document.createElement('canvas')
        sheet.width = image.width
        sheet.height = image.height
        const ctx = sheet.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(image, 0, 0)
        const scale = image.width / innerWidth
        const tiles = [...document.querySelectorAll('.tile')].map((el) => {
          const { x, y, width, height } = el.getBoundingClientRect()
          const rgba = ctx.getImageData(
            Math.round(x * scale),
            Math.round(y * scale),
            Math.round(width * scale),
            Math.round(height * scale),
          ).data
          const rgb = new Uint8Array(rgba.length * 0.75)
          let filled = 0
          for (let i = 0, k = 0; i < rgba.length; i += 4) {
            if (Math.abs(rgba[i] - 248) + Math.abs(rgba[i + 1] - 243) + Math.abs(rgba[i + 2] - 229) > 45)
              filled++
            rgb[k++] = rgba[i]
            rgb[k++] = rgba[i + 1]
            rgb[k++] = rgba[i + 2]
          }
          return { rgb, filled, name: el.closest('.item-cell').querySelector('b').textContent }
        })
        const pairs = []
        for (let i = 0; i < tiles.length; i++) {
          const a = tiles[i]
          for (let j = 0; j < i; j++) {
            const b = tiles[j]
            if (a.rgb.length !== b.rgb.length) throw Error('Unexpected size')
            // Fractional CSS cells can rasterize one device pixel apart.
            // Compare an identical inner square at the nine possible alignments.
            const w = Math.sqrt(a.rgb.length / 3)
            if (!Number.isInteger(w)) throw Error('Expected a square tile')
            let total = Infinity,
              offset = [0, 0]
            for (let dy = -1; dy <= 1; dy++)
              for (let dx = -1; dx <= 1; dx++) {
                let difference = 0
                const delta = (dy * w + dx) * 3
                for (let y = 1; y < w - 1 && difference < total; y++) {
                  const end = (y * w + w - 1) * 3
                  for (let k = (y * w + 1) * 3; k < end; k++)
                    difference += Math.abs(a.rgb[k] - b.rgb[k + delta])
                }
                if (difference < total) {
                  total = difference
                  offset = [dx, dy]
                }
              }
            pairs.push({
              first: b.name,
              second: a.name,
              offset,
              meanAbsChannel: +(total / ((w - 2) ** 2 * 3)).toFixed(4),
            })
          }
        }
        pairs.sort((a, b) => a.meanAbsChannel - b.meanAbsChannel)
        return {
          scale,
          compared: pairs.length,
          closest: pairs.slice(0, 12),
          // Two 8-bit levels per channel also catch the same art re-encoded
          // in different WebP blocks, not just identical output bytes.
          meanThreshold: 2,
          pairMatches: pairs.filter((p) => p.meanAbsChannel < 2),
          minInk: Math.min(...tiles.map((t) => t.filled)),
        }
      }, png.toString('base64'))
      assert.equal(pixels.compared, (list.length * (list.length - 1)) / 2)
      assert.equal(pixels.scale, 2, 'Expected a 390 CSS px contact sheet at 2x, with no page overflow')
      assert(pixels.minInk > 0)
      console.log(file, variant, pixels.compared, 'pixel comparisons', pixels.closest[0])
      report.push({ file, variant, cssSize: width, ...pixels })
      console.log(file, variant, check.unique, 'unique image crops at', width, 'CSS px')
    }
    await page.close()
  }
  await writeFile('docs/icons/pixels.json', `${JSON.stringify(report, null, 2)}\n`)
  for (const row of report) assert.deepEqual(row.pairMatches, [])
} finally {
  await browser.close()
  await server.close()
}
