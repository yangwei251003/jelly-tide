// Exercise the camp's sleep panel at narrow widths without running the world clock.
// Uses the real game menus and the CSS packed with the website.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { createServer, preview } from 'vite'
import { strict as assert } from 'node:assert'
import { chromium, firefox, webkit } from 'playwright'

const engine = process.env.TIDE_ENGINE ?? 'chromium'
assert(['chromium', 'webkit', 'firefox'].includes(engine))
const root = process.env.TIDE_DIST ?? 'dist'
const s = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: 'error',
})
const { makeWorld } = await s.ssrLoadModule('/src/game/state.ts')
const { restScreen } = await s.ssrLoadModule('/src/ui/inventory.ts')
const m = makeWorld('survival', 472046)
m.clock = 8850
m.weather = 0
m.lesson = 5
m.passage.guide = false
m.player.tools.coat = 11
m.player.bag = { broth: 1 }
Object.assign(m.player.stats, { hp: 46.2, injury: 17.6, food: 65, water: 85 })
const missing = structuredClone(m)
missing.player.bag = {}
Object.assign(missing.player.stats, { hp: 22, wound: 48, water: 2, temp: 33.9, food: 1 })
const mixed = structuredClone(missing)
mixed.player.bag = { tonic: 1, dressing: 1, roast: 2 }
const panels = { broth: restScreen(m), missing: restScreen(missing), mixed: restScreen(mixed) }
await s.close()
const port = 4419,
  origin = `http://127.0.0.1:${port}/`
const index = await readFile(`${root}/index.html`, 'utf8')
const style = index.match(/assets\/index-[\w-]+\.css/)[0]
const stylesheet = await readFile(`${root}/${style}`)
const server = await preview({
  configFile: false,
  build: { outDir: root },
  preview: { host: '127.0.0.1', port, strictPort: true, open: false },
})
const browser = await { chromium, webkit, firefox }[engine].launch(
  engine === 'chromium' ? { args: ['--disable-gpu'] } : {},
)
const out = {
  engine,
  version: browser.version(),
  physicalDevice: false,
  method:
    'Actual menu HTML and bundled CSS. No WebGL, synthetic survival conditions. Scroll each item into view before checking its target.',
  style,
  sha256: createHash('sha256').update(stylesheet).digest('hex'),
  runs: [],
  errors: [],
}
const dir = `.local/bedside/${engine}`
await mkdir(dir, { recursive: true })
try {
  const sizes = [
    [320, 480],
    [360, 640],
    [393, 681],
    [390, 844],
    [480, 320],
    [754, 296],
    [844, 390],
    [768, 1024],
    [1440, 900],
  ]
  const page = await browser.newPage({
    viewport: { width: 393, height: 681 },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    hasTouch: true,
    isMobile: engine !== 'firefox',
    reducedMotion: 'reduce',
  })
  page.on('pageerror', (e) => out.errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) out.errors.push([r.status(), new URL(r.url()).pathname])
  })
  await page.route(origin, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'text/html',
      body: `<!DOCTYPE html><html lang="zh-CN" class="touch reduced"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><link rel="stylesheet" href="./${style}"><body><main id="ui"><div id="dialogs"></div></main></body></html>`,
    }),
  )
  await page.goto(origin)
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    for (const large of [false, true])
      for (const [scenario, panel] of Object.entries(panels)) {
        const id = `${width}-${height}-${large ? 'large' : 'normal'}-${scenario}`
        const rec = await page.evaluate(
          async ({ panel, large }) => {
            document.documentElement.classList.toggle('large', large)
            document.getElementById('dialogs').innerHTML = panel
            await document.fonts.ready
            await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
            const bounds = document.querySelector('.panel').getBoundingClientRect()
            const scroller = document.querySelector('.scroll')
            const bad = []
            if (
              scroller.scrollWidth > scroller.clientWidth + 1 ||
              bounds.width > innerWidth ||
              bounds.height > innerHeight
            )
              bad.push('panel overflow')
            const visible =
              document.querySelector('.sleep-check').getBoundingClientRect().top <
              scroller.getBoundingClientRect().bottom
            const targets = [...document.querySelectorAll('.sleep-check button,.sleep-options button')].map(
              (el) => {
                el.scrollIntoView({ block: 'center', behavior: 'instant' })
                const r = el.getBoundingClientRect()
                const pressed = el.contains(
                  document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
                )
                if (
                  !pressed ||
                  r.width < 39.5 ||
                  r.height < 39.5 ||
                  r.left < 0 ||
                  r.right > innerWidth + 0.5 ||
                  el.scrollWidth > el.clientWidth + 2 ||
                  el.scrollHeight > el.clientHeight + 2
                )
                  bad.push(el.dataset.act)
                return {
                  action: el.dataset.act,
                  hit: pressed,
                  w: Math.round(r.width),
                  h: Math.round(r.height),
                  risk: !!el.dataset.collapse,
                }
              },
            )
            scroller.scrollTop = 0
            return { targets, bad, visible }
          },
          { panel, large },
        )
        out.runs.push({ id, ...rec })
        if (rec.bad.length) console.log(id, rec.bad)
        if (
          rec.bad.length ||
          (width === 320 && large) ||
          (width === 754 && large) ||
          (width === 393 && !large)
        )
          await page.screenshot({ path: `${dir}/${id}.png` })
        const actions = rec.targets.map((v) => v.action)
        assert.equal(actions.includes('restPack:broth'), scenario === 'broth')
        assert.equal(actions.includes('recipe:broth'), scenario === 'missing')
        assert.equal(actions.includes('restPack:tonic'), scenario === 'mixed')
        assert.equal(rec.targets.filter((o) => o.risk).length, scenario === 'broth' ? 2 : 4)
      }
  }
  const targets = out.runs.flatMap((r) => r.targets),
    missed = out.runs.flatMap((r) => r.bad)
  console.log(
    engine,
    out.runs.length,
    'layouts',
    targets.length,
    'targets, minimum height',
    Math.min(...targets.map((t) => t.h)),
    'issues',
    missed.length,
    out.errors.length,
  )
  assert.deepEqual(missed, [])
  assert.deepEqual(out.errors, [])
} finally {
  await browser.close()
  await server.close()
  await writeFile(`${dir}/results.json`, `${JSON.stringify(out, null, 2)}\n`)
}
