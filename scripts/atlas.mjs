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
const { charts } = await code.ssrLoadModule('/src/data/charts.ts')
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
  await page.locator('[data-field=seed]').fill('842719')
  assert.equal(await page.locator('[data-field=chart] option:enabled').count(), charts.length)
  await tap('create')
  for (const c of charts) {
    const id = String(c.id + 1).padStart(2, '0')
    if (c.id) {
      await tap('atlas')
      await tap(`inspect:${c.id}`)
      await tap(`sail:${c.id}`)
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
    const { map, mini, coastDiff } = await canvas.evaluate((el) => {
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
            mask.push(Number(pixels[i] > 90 && pixels[i + 2] - pixels[i] < 52))
          }
        return mask
      }
      const big = coast(el),
        little = coast(small)
      const delta = big.reduce((n, k, i) => n + Number(k !== little[i]), 0) / big.length
      return {
        map: el.toDataURL('image/webp', 0.91),
        mini: small.toDataURL('image/webp', 0.91),
        coastDiff: delta,
      }
    })
    assert(!names.has(map), 'duplicate map')
    names.add(map)
    assert(coastDiff < 0.1, `${id} map disagreement ${coastDiff}`)
    for (const [suffix, pic] of [
      ['chart', map],
      ['mini', mini],
    ]) {
      assert(pic.startsWith('data:image/webp;base64,'))
      await writeFile(`${folder}/${id}-${suffix}.webp`, Buffer.from(pic.split(',')[1], 'base64'))
    }
    data.push({ id, name: c.name, markers: c.jobs.length, coastDisagreement: +coastDiff.toFixed(5) })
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
    '[在线游玩](https://yangwei251003.github.io/jelly-tide/) · [路线、资源与风险](../content.md) · [复核结果](../testing.md)',
    '',
    '从同一份新建的自由创造档逐岛航行。左边为游戏拍照模式俯瞰，右边两栏为切回无敌探索后的实际导航图。俯瞰镜头略有倾斜，地图正北朝上。金圈是当前目标，红圈为险区，问号为可选记录。点击图片可放大。',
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
        seed: 842719,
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
