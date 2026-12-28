// Open the production game without a dev probe. Two synthetic survival slots
// differ only by the medicine in the backpack. Inputs after seeding are real
// browser taps (Chromium/WebKit) or mouse clicks (Firefox).
import assert from 'node:assert/strict'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { preview, createServer } from 'vite'
import { chromium, webkit, firefox } from 'playwright'

const engine = process.env.TIDE_ENGINE ?? 'chromium'
assert(['chromium', 'firefox', 'webkit'].includes(engine))
const mobile = engine !== 'firefox'
const root = process.env.TIDE_DIST ?? 'dist'
const dir = process.env.TIDE_BEDSIDE ?? '.local/treatment'
const out = `${dir}/${engine}`
await mkdir(out, { recursive: true })
const source = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
})
const { makeWorld } = await source.ssrLoadModule('/src/game/state.ts')
const { prefix, defaults, Shelf } = await source.ssrLoadModule('/src/game/save.ts')
const w = makeWorld('survival', 472046)
w.lesson = 5
w.weather = 0
w.passage.guide = false
w.clock = 8850
w.player.tools.coat = 11
w.player.bag.broth = 1
Object.assign(w.player.stats, { hp: 46.2, injury: 17.6, food: 65, water: 85 })
await source.close()
const without = structuredClone(w)
delete without.player.bag.broth
const settings = { ...defaults, muted: true, reduced: true, large: true, quality: 'medium' }
const browser = await { chromium, webkit, firefox }[engine].launch(
  engine === 'chromium'
    ? {
        args: [
          '--enable-webgl',
          '--ignore-gpu-blocklist',
          ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
        ],
      }
    : {},
)
const report = {
  engine,
  version: browser.version(),
  physicalDevice: false,
  input: mobile ? 'touch' : 'mouse',
  fixture: true,
  start: { clock: w.clock, hp: w.player.stats.hp, injury: w.player.stats.injury },
  quality: settings.quality,
  large: true,
  entry: '',
  widths: [],
  actions: [],
  observations: [],
  problems: [],
}
const host = await preview({
  configFile: false,
  build: { outDir: root },
  preview: { host: '127.0.0.1', port: 4457, open: false, strictPort: true },
})
try {
  const page = await browser.newPage({
    viewport: { width: 320, height: 480 },
    hasTouch: mobile,
    isMobile: mobile,
    locale: 'zh-CN',
    deviceScaleFactor: 2,
  })
  page.setDefaultTimeout(20000)
  const problem = (s) => report.problems.push(s)
  page.on('pageerror', (e) => problem(e.message))
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) problem(m.text().slice(0, 170))
  })
  page.on('response', (r) => {
    if (r.status() >= 400) problem(`${r.status()} ${new URL(r.url()).pathname}`)
  })
  const btn = (act) => page.locator(`[data-act="${act}"]:not([inert] *)`).first()
  async function use(...acts) {
    for (const act of acts) {
      if (mobile) await btn(act).tap()
      else await btn(act).click()
      report.actions.push(act)
    }
  }
  async function resize(width, height) {
    await page.setViewportSize({ width, height })
    await page.waitForFunction(([a, b]) => innerWidth === a && innerHeight === b, [width, height])
    report.widths.push([width, height])
  }
  async function snap(id) {
    await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))))
    await page.screenshot({ path: `${out}/${id}.png` })
  }
  const enter = async () => {
    await page.waitForSelector('#boot', { state: 'detached', timeout: 35000 })
    assert.equal(await page.evaluate(() => 'tide' in window), false)
    assert(await page.locator('html.large').count())
    const path = await page.locator('script[src]').first().getAttribute('src')
    report.entry = path.split('/').at(-1)
    assert((await readFile(`${root}/index.html`, 'utf8')).includes(report.entry))
  }
  const readSaved = async (slot) => {
    const raw = await page.evaluate(() => ({ ...localStorage }))
    const result = new Shelf({ getItem: (k) => raw[k] ?? null }).read(slot)
    assert.equal(result.issue, '')
    const data = result.world
    return {
      seed: data.seed,
      clock: data.clock,
      hp: data.player.stats.hp,
      injury: data.player.stats.injury,
      broth: data.player.bag.broth ?? 0,
      rescues: data.rescueCount,
    }
  }
  const slotResult = async (slot) => {
    await use('pause', 'save')
    await page.waitForFunction(() => document.getElementById('notice')?.textContent.includes('已保存'))
    const saved = await readSaved(slot)
    report.observations.push({ slot, ...saved })
    assert.equal(saved.seed, w.seed)
    assert.equal(saved.broth, 0)
    assert.equal(saved.rescues, slot === 1 ? 0 : 1)
    assert(saved.hp > 0)
    await page.reload()
    await enter()
    assert.deepEqual(await readSaved(slot), saved)
    return saved
  }
  try {
    await page.addInitScript(
      ({ prefix, a, b, opt }) => {
        if (!localStorage.getItem(`${prefix}1`)) {
          localStorage.setItem(`${prefix}1`, a)
          localStorage.setItem(`${prefix}2`, b)
          localStorage.setItem(`${prefix}settings`, opt)
        }
      },
      { prefix, a: JSON.stringify(w), b: JSON.stringify(without), opt: JSON.stringify(settings) },
    )
    await page.goto('http://127.0.0.1:4457/', { timeout: 40000 })
    await enter()
    await resize(320, 480)
    await use('slots', 'load:1', 'rest')
    await btn('sleep:8').waitFor()
    assert.equal(await btn('sleep:8').getAttribute('data-collapse'), 'true')
    assert.match(await btn('sleep:2').innerText(), /生命约/)
    await snap('warning')
    await use('sleep:8')
    await btn('accept').waitFor()
    await resize(754, 296)
    await snap('rotate')
    await use('back', 'restPack:broth')
    assert.equal(await btn('choose:broth').getAttribute('aria-pressed'), 'true')
    await use('eat:broth', 'back')
    await btn('sleep:8').waitFor()
    assert.equal(await page.locator('[data-collapse]').count(), 0)
    assert.equal(await page.locator('.sleep-check').count(), 0)
    await use('sleep:8')
    const after = await slotResult(1)
    assert.equal(after.injury, 0)
    assert(after.clock >= 9330 && after.hp > 46.2)
    assert.deepEqual(await readSaved(2), {
      seed: w.seed,
      clock: 8850,
      hp: 46.2,
      injury: 17.6,
      broth: 0,
      rescues: 0,
    })
    await resize(390, 844)
    await use('slots', 'load:2', 'rest', 'recipe:broth')
    await btn('choose:broth').waitFor()
    assert.equal(await btn('choose:broth').getAttribute('aria-pressed'), 'true')
    await snap('recipe')
    await use('back', 'sleep:12', 'accept')
    await btn('revive').waitFor()
    await snap('rescue')
    await use('revive')
    const rescued = await slotResult(2)
    assert(rescued.clock < 9570)
    assert.deepEqual(await readSaved(1), after)
    assert.deepEqual(report.problems, [])
  } catch (error) {
    console.error(report.actions, report.problems)
    await page.screenshot({ path: `${out}/problem.png` }).catch(() => {})
    throw error
  }
  console.log(
    engine,
    report.entry,
    report.actions.length,
    'actions',
    JSON.stringify(report.observations),
    report.problems.length,
    'issues',
  )
} finally {
  await writeFile(`${out}/result.json`, `${JSON.stringify(report, null, 2)}\n`)
  await browser.close()
  await host.close()
}
