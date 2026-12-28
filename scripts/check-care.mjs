// Read the live warning before and after treatment. An internal injury still
// requires attention after a bandage and takes priority over a storm.
import { chromium } from 'playwright'
import { createServer, preview } from 'vite'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'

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
const server = await preview({ preview: { host: '127.0.0.1', port: 4336, strictPort: true, open: false } })
const dir = '.local/care'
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
  scenarios: ['external and internal injury', 'external wound only'],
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
    await page.goto('http://127.0.0.1:4336/')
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

    for (const slot of [1, 2]) {
      if (slot === 2) {
        await page.reload()
        await page.locator('#boot').waitFor({ state: 'detached' })
      }
      await tap('slots')
      await tap(`load:${slot}`)
      const read = async () =>
        page.evaluate(() => {
          const button = document.querySelector('#weather-note button')
          const box = button.getBoundingClientRect()
          const title = button.textContent.trim()
          const stats = Array.from(document.getElementById('stats').children, (el) =>
            el.textContent.trim(),
          ).join('\n')
          const a = box.left + box.width / 2
          const b = box.top + box.height / 2
          return {
            title,
            stats,
            alpha: Number(getComputedStyle(document.getElementById('danger')).opacity),
            hit: button.contains(document.elementFromPoint(a, b)),
          }
        })
      await page.waitForFunction(() =>
        document.getElementById('weather-note')?.textContent.includes('失血危险'),
      )
      await page.waitForTimeout(700)
      const before = await read()
      assert(before.title.includes('失血危险') && before.alpha > 0.71 && before.hit)
      const save = `${dir}/${large ? 'large' : 'normal'}-${slot}-`
      await page.screenshot({ path: `${save}before.png` })
      await tap('bag')
      await tap('choose:wrap')
      await tap('eat:wrap')
      for (let i = 0; i < 4 && (await page.locator('#panelTitle').isVisible()); i++) await tap('back')
      await page.waitForTimeout(760)
      const after = await read()
      await page.screenshot({ path: `${save}after.png` })
      console.log(large, slot, before, after)
      assert(after.title.includes(slot === 1 ? '内伤发作' : '风暴'))
      assert(after.hit && after.alpha <= before.alpha - 0.06)
      await page.locator('#weather-note button').tap()
      await page.locator('#panelTitle').waitFor()
      assert.equal(await page.locator('#panelTitle').innerText(), '生存体征')
      await page.waitForTimeout(400)
      await page.screenshot({ path: `${save}help.png` })
      out.checks.push({ large, slot, before, after })
    }
    await page.close()
  }
  assert.deepEqual(out.issues, [])
  await writeFile('docs/care.json', `${JSON.stringify(out, null, 2)}\n`)
} finally {
  await browser.close()
  await server.close()
}
