// Reproduce departure advice with four prepared slots on a production build.
// Uses regular browser controls after importing the fixtures. No debug API.
import assert from 'node:assert/strict'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { preview, createServer } from 'vite'
import { chromium, webkit, firefox } from 'playwright'

const engine = process.env.TIDE_ENGINE ?? 'chromium'
assert(['chromium', 'firefox', 'webkit'].includes(engine))
const mobile = engine !== 'firefox'
const root = process.env.TIDE_DIST ?? 'dist'
const dir = process.env.TIDE_SUPPLIES ?? '.local/departure'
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
const { travel, unlocked } = await source.ssrLoadModule('/src/game/voyage.ts')
const { charts, hazardHelp } = await source.ssrLoadModule('/src/data/charts.ts')
const w = makeWorld('survival', 472046)
w.lesson = 5
w.passage.guide = false
// Build each required coast through the actual travel and save functions. The
// prior stations, HP, materials and position are fixture data, not a playthrough.
for (const target of [14, 8]) {
  const stops = []
  for (let k = charts[target].from; k > 0; k = charts[k].from) stops.unshift(k)
  for (const at of stops) {
    if (w.atlas.visited.includes(at)) continue
    assert(travel(w, at).ok)
    w.atlas.steps[at] = charts[at].jobs.length
    assert(travel(w, 0).ok)
  }
  assert(unlocked(w, target))
}
w.clock = 8850
w.weather = 0
w.player.tools.coat = 11
Object.assign(w.player.stats, { hp: 79, injury: 4, water: 88, food: 95, tired: 12 })
w.player.bag = { herb: 2, water: 1, mint: 1, cloth: 1, ash: 1, reedfiber: 1 }
const dosed = structuredClone(w)
dosed.player.bag.tonic = 2
dosed.player.tools.mask = 6
const fresh = makeWorld('survival', 825832)
fresh.lesson = 5
fresh.passage.guide = false
const free = makeWorld('creative', 825832)
const slots = {}
const shelf = new Shelf({
  getItem: (k) => slots[k] ?? null,
  setItem: (k, v) => {
    slots[k] = v
  },
  removeItem: (k) => {
    delete slots[k]
  },
})
for (const [i, save] of [w, dosed, fresh, free].entries()) {
  shelf.write(i + 1, save)
  const restored = shelf.read(i + 1)
  assert.equal(restored.issue, '', `test save ${i + 1}`)
  assert.equal(restored.world.mode, save.mode)
}
await source.close()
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
  preview: { host: '127.0.0.1', port: 4463, open: false, strictPort: true },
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
  const note = page.locator('[aria-label="出航防护"]')
  async function chart(id) {
    await use(`inspect:${id}`)
    await btn(`sail:${id}`).waitFor()
    assert(await btn(`sail:${id}`).isEnabled())
  }
  async function checkPlan(id, mask, broth, tonic, shot) {
    const jump = mask ? 'restPack:mask' : 'recipe:mask'
    const drink = broth ? 'restPack:broth' : tonic ? 'restPack:tonic' : 'recipe:broth'
    await btn(drink).waitFor()
    const copy = (await note.innerText()).replace(/\s+/g, ' ')
    assert(copy.includes(mask ? `面罩耐久 ${mask}` : '未带面罩'))
    assert(copy.includes(`药汤 ${broth} · 补剂 ${tonic}`))
    assert(copy.includes('16 点') && copy.includes('八成'))
    const tools = [jump, drink, `sail:${id}`]
    const sizes = []
    for (const action of tools) {
      const el = btn(action)
      await el.waitFor()
      const box = await el.boundingBox()
      assert(box && box.width >= 43.5 && box.height >= 43.5, action)
      sizes.push([action, Math.round(box.width), Math.round(box.height)])
    }
    const layout = await note.evaluate((node) => {
      const panel = node.closest('.panel'),
        body = panel.querySelector('.scroll')
      const box = node.getBoundingClientRect(),
        footer = panel.querySelector('footer').getBoundingClientRect()
      return {
        width: innerWidth,
        height: innerHeight,
        overflow: Math.max(body.scrollWidth - body.clientWidth, node.scrollWidth - node.clientWidth),
        visible: box.bottom > body.getBoundingClientRect().top && box.top < footer.top,
        footer: footer.bottom <= innerHeight + 1,
      }
    })
    assert(layout.overflow <= 1 && layout.footer && layout.visible, JSON.stringify(layout))
    report.observations.push({ shot, id, mask, broth, tonic, sizes, layout })
    await snap(shot)
  }
  const openSlot = async (i) => {
    await use('slots', `load:${i}`)
    if (i !== 4) await use('map')
    await use('atlas')
  }
  async function pick(action, kind, id) {
    await use(action)
    await page.locator(`.satchel.${kind}`).waitFor()
    assert.equal(await btn(`choose:${id}`).getAttribute('aria-pressed'), 'true')
  }
  const save = async () => {
    const data = await page.evaluate(() => ({ ...localStorage }))
    const result = new Shelf({ getItem: (k) => data[k] ?? null }).read(1)
    assert.equal(result.issue, '')
    const player = result.world.player
    return {
      mask: player.tools.mask ?? 0,
      broth: player.bag.broth ?? 0,
      stock: ['mint', 'herb', 'water', 'ash', 'reedfiber', 'cloth'].map((k) => player.bag[k] ?? 0),
    }
  }
  try {
    await page.addInitScript(
      ({ slots, prefix, opt }) => {
        if (!localStorage.getItem(`${prefix}settings`)) {
          for (const [k, v] of Object.entries(slots)) localStorage.setItem(k, v)
          localStorage.setItem(`${prefix}settings`, opt)
        }
      },
      { slots, prefix, opt: JSON.stringify(settings) },
    )
    await page.goto('http://127.0.0.1:4463/', { timeout: 50000 })
    await enter()
    await resize(320, 480)
    await openSlot(1)
    await chart(14)
    await checkPlan(14, 0, 0, 0, 'empty')
    await pick('recipe:broth', 'making', 'broth')
    await snap('recipe')
    await use('craft:broth', 'back')
    await checkPlan(14, 0, 1, 0, 'soup')
    await pick('recipe:mask', 'making', 'mask')
    await use('craft:mask', 'back')
    await resize(754, 296)
    await checkPlan(14, 30, 1, 0, 'made')
    await pick('restPack:broth', 'carrying', 'broth')
    await use('back')
    await pick('restPack:mask', 'carrying', 'mask')
    await use('back', 'back', 'back', 'back', 'pause', 'save')
    await page.waitForFunction(() => document.getElementById('notice')?.textContent.includes('已保存'))
    report.saved = await save()
    assert.deepEqual(report.saved, { mask: 30, broth: 1, stock: [0, 0, 0, 0, 0, 0] })
    await page.reload()
    await enter()
    assert.deepEqual(await save(), report.saved)
    await resize(390, 844)
    await openSlot(2)
    await chart(8)
    await checkPlan(8, 6, 0, 2, 'tonic')
    await pick('restPack:tonic', 'carrying', 'tonic')
    await use('back', 'back')
    await chart(1)
    assert.equal(await note.count(), 0)
    assert((await page.locator('.itinerary').innerText()).includes(hazardHelp[charts[1].risk]))
    await snap('coast')
    await page.reload()
    await enter()
    await openSlot(3)
    await use('inspect:14')
    assert(await btn('sail:14').isDisabled())
    assert.equal(await note.count(), 0)
    await page.reload()
    await enter()
    await openSlot(4)
    await chart(14)
    assert.equal(await note.count(), 0)
    await snap('free')
    assert.deepEqual(await save(), report.saved)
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
