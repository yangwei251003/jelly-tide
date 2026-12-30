// Exercise consecutive surface → map → atlas → map → surface taps. Avoid
// direct game state access and retries so the first swallowed event is visible.
import assert from 'node:assert/strict'
import { chromium, webkit, firefox } from 'playwright'
import { preview } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
const engine = process.env.TIDE_ENGINE ?? 'chromium'
assert(['chromium', 'webkit', 'firefox'].includes(engine))
const folder = '.local/menus'
await mkdir(folder, { recursive: true })
const port = 17594
const root = process.env.TIDE_PAGE ?? `http://127.0.0.1:${port}/`
const server = process.env.TIDE_PAGE
  ? null
  : await preview({
      configFile: false,
      build: { outDir: 'dist' },
      preview: { host: '127.0.0.1', port, strictPort: true, open: false },
    })
const report = { engine, physicalDevice: false, rounds: [], issues: [] }
let browser
try {
  browser = await { chromium, webkit, firefox }[engine].launch(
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
  report.version = browser.version()
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: engine !== 'firefox',
    deviceScaleFactor: 2,
    locale: 'zh-CN',
  })
  p.setDefaultTimeout(45000)
  p.on('pageerror', (e) => report.issues.push(e.message.slice(0, 132)))
  const btn = (k) => p.locator(`[data-act="${k}"]:not([inert] *)`).first()
  const act = async (...keys) => {
    for (const key of keys) await btn(key).tap()
  }
  await p.goto(root)
  await p.locator('#boot').waitFor({ state: 'detached' })
  assert.equal(await p.evaluate(() => 'tide' in window), false)
  report.entry = await p
    .locator('script[src]')
    .first()
    .evaluate((s) => s.src.split('/').pop())
  await act('new:survival')
  await p.locator('[data-field=seed]').fill('842719')
  await act('create')
  if (await p.locator('#ui[data-lens=intro]').count()) await act('land')
  await act(
    'showMove',
    'travel:start-wood',
    'gather:start-wood',
    'axeHelp',
    'gather:start-stone',
    'axeHelp',
    'craft:axe',
    'back',
    'rest',
    'sleep:2',
    'book',
    'back',
  )
  await p.evaluate(() => {
    window.trace = []
    for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click']) {
      window.addEventListener(
        type,
        (e) =>
          window.trace.push({
            time: Math.round(performance.now()),
            type,
            id: e.pointerId,
            trusted: e.isTrusted,
            x: Math.round(e.clientX),
            y: Math.round(e.clientY),
            action: e.target.closest('[data-act]')?.dataset.act,
            dialog: document.getElementById('panelTitle')?.textContent,
          }),
        true,
      )
    }
    document.getElementById('ui').addEventListener(
      'click',
      () => {
        const row = window.trace.at(-1)
        row.handled = true
      },
      true,
    )
  })
  const title = p.locator('#panelTitle')
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [360, 623],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height })
    for (let i = 0; i < 3; i++) {
      const row = { width, height, i }
      report.rounds.push(row)
      await p.evaluate(() => {
        window.trace.length = 0
      })
      try {
        await btn('map').tap()
        assert.match(await title.innerText({ timeout: 5500 }), /岛屿地图/)
        await btn('atlas').tap()
        assert.match(await title.innerText({ timeout: 5500 }), /群岛航图/)
        assert.equal(await p.locator('#dialogs .sea-pin.fog-bank canvas').count(), 0)
        await btn('back').tap()
        assert.match(await title.innerText({ timeout: 5500 }), /岛屿地图/)
        await btn('back').tap()
        await btn('pause').tap({ timeout: 6500 })
        assert.match(await title.innerText({ timeout: 5500 }), /稍作休息/)
        await btn('back').tap()
        await btn('map').waitFor({ timeout: 5500 })
        const records = await p.evaluate(() => window.trace)
        const actions = records.filter((x) => x.handled).map((x) => x.action)
        assert.deepEqual(actions, ['map', 'atlas', 'back', 'back', 'pause', 'back'])
        assert.equal(records.filter((x) => x.type === 'pointerdown').length, 6)
        row.accepted = actions.length
        row.duplicatesStopped = records.filter((x) => x.type === 'click' && !x.handled).length
        console.log('PASS', width, height, i, row)
      } catch (e) {
        row.trace = await p.evaluate(() => window.trace)
        row.result = await p.evaluate(() => document.getElementById('panelTitle')?.textContent ?? 'HUD')
        console.log(row.result, JSON.stringify(row.trace))
        await p.screenshot({ path: `${folder}/${engine}-error.png`, scale: 'css' })
        throw e
      }
    }
  }
  assert.deepEqual(report.issues, [])
} finally {
  await writeFile(`${folder}/${engine}.json`, `${JSON.stringify(report, null, 2)}\n`)
  await browser?.close()
  await server?.close()
}
