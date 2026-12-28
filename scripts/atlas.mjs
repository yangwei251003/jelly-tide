import { chromium } from 'playwright'
import { createServer, preview } from 'vite'
import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const code = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: 'error',
})
const { regions, home, gates } = await code.ssrLoadModule('/src/data/regions.ts')
const { charts, site } = await code.ssrLoadModule('/src/data/charts.ts')
const { chartTerrain } = await code.ssrLoadModule('/src/game/islands.ts')
const { groundY, extent } = await code.ssrLoadModule('/src/game/terrain.ts')
const seed = 842719
await code.close()
const remote = process.env.TIDE_PAGE
const server = remote
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4310, strictPort: true, open: false } })
const args =
  process.platform === 'win32' && !process.env.SOFTWARE_GL
    ? ['--use-angle=d3d11']
    : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
const browser = await chromium.launch({ args: ['--enable-webgl', '--ignore-gpu-blocklist', ...args] })
const folder = process.env.TIDE_ATLAS ?? 'docs/atlas'
await mkdir(folder, { recursive: true })
const page = await browser.newPage({
  viewport: { width: 504, height: 504 },
  deviceScaleFactor: 1.5,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
})
// Observe only the strokes issued to the two visible navigation canvases.
// Apply their actual transform and normalize by the backing-store dimensions.
// Each setTransform begins a fresh drawChart, so a stale island fails the test.
function observeCompass() {
  const state = new WeakMap()
  const proto = CanvasRenderingContext2D.prototype
  for (const name of ['setTransform', 'beginPath', 'moveTo', 'lineTo', 'arc', 'stroke']) {
    proto[name] = new Proxy(proto[name], {
      apply(fn, ctx, args) {
        const el = ctx.canvas
        if (el.id === 'mini' || el.hasAttribute('data-chart')) {
          if (name === 'setTransform') state.set(el, { paths: [], marks: [], path: [] })
          const s = state.get(el)
          if (s && name === 'beginPath') s.path = []
          if (s && ['moveTo', 'lineTo', 'arc'].includes(name)) {
            const pos = new DOMPoint(args[0], args[1]).matrixTransform(ctx.getTransform())
            const xy = [pos.x / el.width, pos.y / el.height]
            if (name === 'arc') s.marks.push(xy)
            else s.path.push(xy)
          }
          if (s && name === 'stroke' && ctx.getLineDash().length && s.path.length > 1)
            s.paths.push(s.path.slice())
        }
        return Reflect.apply(fn, ctx, args)
      },
    })
  }
  window.readChartLines = (el) => [state.get(el), state.get(document.getElementById('mini'))]
}
function validateNavigation(c, drawings) {
  const lines = c.id
    ? c.trails.map((trail) => trail.map((index) => site(c, index)))
    : [
        [regions[1], home, regions[2]],
        [regions[1], gates[0], regions[3]],
        [regions[2], gates[1], regions[4], gates[2], regions[5]],
      ]
  const pins = c.id ? c.jobs.map((j) => site(c, j.at)) : regions
  const error = ([u, v], p) => Math.hypot((u * 2 - 1) * extent - p.x, (v * 2 - 1) * extent - p.z)
  const delta = []
  for (const { paths, marks } of drawings) {
    assert.equal(paths.length, lines.length, c.name)
    lines.forEach((row, j) => {
      assert.equal(row.length, paths[j].length)
      for (const [k, wp] of row.entries()) delta.push(error(paths[j][k], wp))
    })
    for (const pin of pins) delta.push(Math.min(...marks.map((p) => error(p, pin))))
    for (const [i] of c.danger) delta.push(Math.min(...marks.map((p) => error(p, site(c, i)))))
  }
  const maxWorldError = Math.max(...delta)
  assert(maxWorldError < 0.002, `${c.name} waypoint offset ${maxWorldError}`)
  return {
    paths: lines.length,
    vertices: lines.flat().length,
    points: pins.length,
    dangers: c.danger.length,
    maxWorldError: Number(maxWorldError.toFixed(7)),
  }
}
await page.addInitScript(observeCompass)
const errors = []
const a = (t) => page.locator(`[data-act="${t}"]:not([inert] *)`).first()
const tap = (t) => a(t).tap({ timeout: 12000 })
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 100))
})
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status())
})
const overview = [],
  data = []
const names = new Set()
try {
  await page.goto(remote ?? 'http://127.0.0.1:4310/', { timeout: 40000 })
  const ready = async () => {
    await page.locator('#boot').waitFor({ state: 'detached', timeout: 30000 })
    assert.equal(await page.evaluate(() => 'tide' in window), false)
  }
  await ready()
  await tap('new:creative')
  await page.locator('[data-field=seed]').fill(String(seed))
  assert.equal(await page.locator('[data-field=chart] option:enabled').count(), charts.length)
  await tap('create')
  if (await page.locator('#ui[data-lens=intro]').count()) await tap('land')
  for (const c of charts) {
    const id = String(c.id + 1).padStart(2, '0')
    if (c.id) {
      await tap('atlas')
      await tap(`inspect:${c.id}`)
      await tap(`sail:${c.id}`)
      await page.locator('#ui[data-lens=sail]').waitFor({ state: 'detached', timeout: 14000 })
      await page.locator('.cloud-pass').waitFor({ state: 'detached' })
    }
    await a('photo').waitFor()
    await tap('photo')
    await page.locator('.photo-ui:not(.show)').waitFor({ state: 'attached', timeout: 15000 })
    await page.waitForTimeout(450)
    await page.screenshot({ path: `${folder}/${id}.jpg`, type: 'jpeg', quality: 87 })
    await page.keyboard.press('Escape')
    await tap('toggleWalk')
    await page.waitForFunction(
      (name) => document.getElementById('clock')?.textContent.includes(name),
      c.id ? c.name : '泊舟营地',
    )
    await page.waitForTimeout(400)
    await tap('map')
    const canvas = page.locator(`canvas[data-region-map="${c.id}"][data-chart]`)
    await canvas.waitFor()
    await page.waitForTimeout(280)
    const coordinates = validateNavigation(c, await canvas.evaluate((el) => window.readChartLines(el)))
    const ground = chartTerrain(seed, c.id)
    // Project the terrain forward, separately from both canvas renderers. The
    // ink map and the teal locator deliberately use different water pigments.
    const truth = []
    for (let z = 1; z < 120; z++)
      for (let x = 1; x < 120; x++)
        truth.push(
          Number(groundY(ground, extent * (x / 60 - 1), extent * (z / 60 - 1)) - ground.sea > 0.036),
        )
    const { map, mini, coastDiff, bigDiff, smallDiff, land } = await canvas.evaluate((el, truth) => {
      const small = document.getElementById('mini')
      const coast = (img) => {
        const ctx = img.getContext('2d', { willReadFrequently: true })
        const W = img.width,
          H = img.height
        const pixels = ctx.getImageData(0, 0, W, H).data
        const mask = []
        for (let z = 1; z < 120; z++)
          for (let x = 1; x < 120; x++) {
            const i = 4 * (Math.floor((z * H) / 120) * W + Math.floor((x * W) / 120))
            const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]]
            // Green-red contrast separates the blue washes from the vegetation.
            // The neutral olive rim in inkWash is intertidal, outside the ink line.
            const rim = Math.abs(g - r) < 5 && r - b > 37 && g > 178 && r < 207
            mask.push(Number(img === small ? r > 0.605 * g : g - r < 27 && !rim))
          }
        return mask
      }
      const big = coast(el),
        little = coast(small)
      const mismatch = (a, b) => a.reduce((n, k, i) => n + Number(k !== b[i]), 0) / a.length
      const delta = mismatch(big, little)
      return {
        map: el.toDataURL('image/webp', 0.91),
        mini: small.toDataURL('image/webp', 0.91),
        coastDiff: delta,
        bigDiff: mismatch(big, truth),
        smallDiff: mismatch(little, truth),
        land: [truth, big, little].map((a) => a.reduce((a, b) => a + b)),
      }
    }, truth)
    assert(!names.has(map), 'duplicate map')
    names.add(map)
    console.log(id, land, coastDiff.toFixed(4), bigDiff.toFixed(4), smallDiff.toFixed(4))
    assert(
      coastDiff < 0.1 && bigDiff < 0.1 && smallDiff < 0.1,
      `${id} map disagreement ${coastDiff} ${bigDiff} ${smallDiff}`,
    )
    for (const [suffix, pic] of [
      ['chart', map],
      ['mini', mini],
    ]) {
      assert(pic.startsWith('data:image/webp;base64,'))
      await writeFile(`${folder}/${id}-${suffix}.webp`, Buffer.from(pic.split(',')[1], 'base64'))
    }
    data.push({
      id,
      name: c.name,
      markers: c.jobs.length,
      coordinates,
      samples: truth.length,
      land,
      coastDisagreement: +coastDiff.toFixed(5),
      chartVsTerrain: +bigDiff.toFixed(5),
      miniVsTerrain: +smallDiff.toFixed(5),
    })
    overview.push(
      `|**${id} · ${c.name}**<br>${c.sector} · ${c.coast}<br>${c.id ? c.risk : '营地'}|![${c.name}](${id}.jpg)|![${c.name} 大地图](${id}-chart.webp)|![${c.name} 小地图](${id}-mini.webp)|`,
    )
    console.log(c.name, (100 * coastDiff).toFixed(2), '%')
    await tap('back')
    await tap('toggleWalk')
  }
  await tap('save')
  await page.reload()
  await ready()
  await tap('resume')
  await tap('atlas')
  const title = await page.locator('.atlas-head').innerText()
  assert.match(title, /到访\s*19\/19/)
  assert.deepEqual(errors, [])
  const doc = [
    '# 十九座岛的实景与航图',
    '',
    '[在线游玩](https://yangwei251003.github.io/jelly-tide/) · [路线、资源与风险](../content.md) · [复核结果](../testing-v3.md)',
    '',
    '从同一份新建的自由创造档逐岛航行。左边为游戏拍照模式俯瞰，右边两栏为切回无敌探索后的实际导航图。俯瞰镜头略有倾斜，地图正北朝上。金圈是当前目标，红圈为险区，问号为可选记录。点击图片可放大。',
    '',
    '按两张画布生成时的实际变换读取路线、任务点和险区。再用每岛 119 × 119 个像素采样点，与同一种子生成的高度逐点比对。颜色差包含图框、标记、水线和纸张纹理，不能当作路线偏移。参见[逐岛检查结果](comparison.json)。',
    '',
    '|海域|游戏实景|大地图|小地图|',
    '|---|---|---|---|',
    ...overview,
    '',
  ].join('\n')
  await writeFile(`${folder}/README.md`, doc)
  await writeFile(
    `${folder}/comparison.json`,
    JSON.stringify(
      {
        seed,
        viewport: [504, 504],
        dpr: 1.5,
        browser: browser.version(),
        visits: title,
        results: data,
      },
      null,
      2,
    ),
  )
  console.log('Verified', names.size, 'charts reloaded', title)
} finally {
  await browser.close()
  await server?.close()
}
