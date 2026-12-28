// Stress the production HUD with a deliberately severe save. Both screen
// orientations use the real game clock, audio settings and sensor insets.
import { chromium } from 'playwright'
import { createServer, preview } from 'vite'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'

const modes = [
  // Short browser windows, split screens and the thresholds either side of 900px.
  [320, 480],
  [320, 496, 20, 0, 14, 0],
  [350, 490],
  [375, 512, 35, 0, 20, 0],
  [390, 510],
  [412, 530],
  [412, 531],
  [430, 480],
  [480, 520],
  [512, 512],
  [480, 320],
  [492, 300],
  [516, 376],
  [540, 360],
  [568, 320, 0, 44, 21, 44],
  [575, 320, 0, 47, 21, 47],
  [644, 376],
  [645, 376],
  [695, 355],
  [696, 355],
  [715, 355],
  [716, 355],
  [740, 360],
  [740, 360, 0, 44, 21, 44],
  [760, 640],
  [761, 663],
  [900, 844],
  [901, 844],
  [915, 535],
  [940, 618],
  [941, 618],
  [1160, 768],
  [1161, 768],
  [1920, 1080],
  [320, 568],
  [355, 675],
  [360, 640],
  [375, 561],
  [390, 844],
  [393, 681],
  [428, 801],
  [540, 300],
  [568, 320],
  [600, 300],
  [640, 300],
  [667, 375],
  [712, 384],
  [720, 360],
  [754, 296],
  [768, 1024],
  [800, 540],
  [844, 320],
  [916, 412],
  [1024, 768],
  [1132, 536],
  [1440, 900],
  [390, 844, 47, 0, 34, 0],
  [375, 812, 44, 0, 34, 0],
  [393, 852, 59, 0, 34, 0],
  [812, 375, 0, 44, 21, 44],
  [844, 390, 0, 47, 21, 47],
  [852, 393, 0, 59, 21, 59],
  [932, 430, 0, 66, 21, 66],
]
const source = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
})
const { makeWorld } = await source.ssrLoadModule('/src/game/state.ts')
const { prefix, defaults } = await source.ssrLoadModule('/src/game/save.ts')
const world = makeWorld('survival', 45839)
world.lesson = 5
world.passage.guide = false
world.clock = 1320
world.weather = 3
Object.assign(world.player.stats, { hp: 26, wound: 28, injury: 33 })
await source.close()
const server = await preview({ preview: { host: '127.0.0.1', port: 4328, strictPort: true, open: false } })
const dir = '.local/watch'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({
  args: [
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
      ? ['--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
  ],
})
const out = {
  physicalDevice: false,
  fixture: true,
  browser: browser.version(),
  build: '',
  order: 'width,height,top,right,bottom,left',
  checks: [],
  issues: [],
}
try {
  for (const large of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: 393, height: 681 },
      deviceScaleFactor: 2.75,
      hasTouch: true,
      isMobile: true,
      locale: 'zh-CN',
    })
    page.setDefaultTimeout(16000)
    page.on('pageerror', (e) => out.issues.push(e.message))
    page.on('console', (m) => {
      if (['warning', 'error'].includes(m.type())) out.issues.push(m.text().slice(0, 150))
    })
    await page.addInitScript(
      ({ prefix, slot, options }) => {
        localStorage.setItem(`${prefix}1`, slot)
        const externalOnly = JSON.parse(slot)
        externalOnly.player.stats.injury = 0
        localStorage.setItem(`${prefix}2`, JSON.stringify(externalOnly))
        localStorage.setItem(`${prefix}settings`, JSON.stringify(options))
      },
      {
        prefix,
        slot: JSON.stringify(world),
        options: { ...defaults, large, quality: 'medium', muted: true },
      },
    )
    const client = await page.context().newCDPSession(page)
    await page.goto('http://127.0.0.1:4328/')
    await page.locator('#boot').waitFor({ state: 'detached' })
    const build = await page.evaluate(() =>
      [...document.scripts]
        .find((s) => s.src)
        ?.src.split('/')
        .at(-1),
    )
    if (!out.build) out.build = build
    assert.equal(out.build, build)
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('large')), large)
    assert.equal(await page.evaluate(() => 'tide' in window), false)
    const tap = (act) => page.locator(`[data-act="${act}"]:not([inert] *)`).first().tap()
    await tap('slots')
    await tap('load:1')
    await page.locator('#weather-note small').waitFor()
    await page.waitForTimeout(620)
    // Recheck the shorter one-line forecast that replaces the bleeding alert.
    for (const healed of [false, true]) {
      if (healed) {
        // An internal injury has its own higher-priority warning. Start the
        // bandage scenario in the slot with only the external wound.
        await page.setViewportSize({ width: 390, height: 844 })
        await page.reload()
        await page.locator('#boot').waitFor({ state: 'detached' })
        await tap('slots')
        await tap('load:2')
        await page.waitForFunction(() =>
          document.getElementById('weather-note')?.textContent.includes('失血危险'),
        )
        await tap('bag')
        await tap('choose:wrap')
        await tap('eat:wrap')
        for (let i = 0; i < 4 && (await page.locator('#panelTitle').isVisible()); i++) await tap('back')
        await page.waitForFunction(
          () => !document.getElementById('weather-note').textContent.includes('失血危险'),
        )
        await page.waitForTimeout(620)
      }
      const screens = healed
        ? modes.filter(([w]) => [320, 390, 480, 568, 695, 715, 740, 754, 901, 1161, 1440].includes(w))
        : modes
      for (const [width, height, top = 0, right = 0, bottom = 0, left = 0] of screens) {
        const view = [width, height, top, right, bottom, left]
        await page.setViewportSize({ width, height })
        await client.send('Emulation.setSafeAreaInsetsOverride', {
          insets: {
            top,
            right,
            bottom,
            left,
            topMax: top,
            rightMax: right,
            bottomMax: bottom,
            leftMax: left,
          },
        })
        const state = await page.evaluate(async () => {
          for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame)
          const probe = document.createElement('span')
          probe.style.cssText =
            'position:fixed;inset:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);pointer-events:none;visibility:hidden'
          document.body.appendChild(probe)
          const frame = probe.getBoundingClientRect()
          probe.remove()
          const edge = [frame.top, innerWidth - frame.right, innerHeight - frame.bottom, frame.left].map(
            Math.round,
          )
          const rows = [],
            issues = []
          let min = Infinity
          const buttons = document.querySelectorAll('#base button[data-act],#base [data-joy],#base #clock')
          for (const b of buttons) {
            if (!b.offsetWidth) continue
            const id = b.dataset.act || b.id || 'joy'
            const { x, y, width: w, height: h } = b.getBoundingClientRect()
            const box = [id, x, y, w, h]
            if (
              x < frame.left - 1 ||
              x + w > frame.right + 1 ||
              y < frame.top - 1 ||
              y + h > frame.bottom + 1
            )
              issues.push(['unsafe', box])
            if (id !== 'clock') {
              min = Math.min(min, w, h)
              if (w < 39.5 || h < 39.5) issues.push(['small', box])
              if (!b.contains(document.elementFromPoint(x + w / 2, y + h / 2))) issues.push(['miss', box])
            }
            for (const [key, bx, by, bw, bh] of rows) {
              const dx = Math.min(x + w, bx + bw) - Math.max(x, bx)
              const dy = Math.min(y + h, by + bh) - Math.max(y, by)
              if (dx > 0.5 && dy > 0.5) issues.push(['overlap', key, id, Math.round(dx), Math.round(dy)])
            }
            rows.push(box)
          }
          const forecast = document.querySelector('#weather-note button')
          const area = forecast.getBoundingClientRect()
          const range = document.createRange()
          range.selectNodeContents(forecast.querySelector('span'))
          const lines = [...range.getClientRects()]
          const outside = lines.some(
            (r) =>
              r.left < area.left - 1 ||
              r.right > area.right + 1 ||
              r.top < area.top - 1 ||
              r.bottom > area.bottom + 1,
          )
          if (!lines.length || outside) issues.push(['forecast text', area.toJSON()])
          return {
            edge,
            targets: rows.length - 1,
            min: +min.toFixed(2),
            issues,
            risk: document.getElementById('weather-note').textContent,
          }
        })
        assert.deepEqual(state.edge, view.slice(2))
        assert(state.targets >= 17)
        if (healed) assert(!state.risk.includes('失血危险') && state.risk.includes('风暴'))
        else
          assert(
            state.risk.includes('失血危险') && state.risk.includes('外伤') && state.risk.includes('内伤'),
          )
        const key = `${healed ? 'treated-' : ''}${large ? 'large' : 'normal'}-${width}-${height}-${top || left}`
        out.checks.push({ view, large, healed, targets: state.targets, min: state.min })
        if (state.issues.length) {
          console.log(key, state.issues)
          out.issues.push({ key, issues: state.issues })
        }
        if (state.issues.length || [754, 568, 393, 320, 844, 916, 740, 901, 480].includes(width))
          await page.screenshot({ path: `${dir}/${key}.png` })
      }
    }
    await page.locator('#weather-note button').tap()
    await page.locator('#panelTitle').waitFor()
    const title = await page.locator('#panelTitle').innerText()
    assert.equal(title, '生存体征')
    console.log(large ? 'large' : 'normal', title)
    await page.close()
  }
  const totals = out.checks.reduce((n, r) => n + r.targets, 0)
  console.log(
    out.build,
    out.checks.length,
    totals,
    Math.min(...out.checks.map((r) => r.min)),
    out.issues.length,
  )
  await writeFile(
    process.env.TIDE_WATCH ?? (out.issues.length ? `${dir}/failed.json` : 'docs/watch.json'),
    `${JSON.stringify(out, null, 2)}\n`,
  )
  assert.deepEqual(out.issues, [])
} finally {
  await browser.close()
  await server.close()
}
