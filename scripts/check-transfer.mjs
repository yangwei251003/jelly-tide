// Round trip a real creative download through three independent browser contexts.
// No direct storage writes, internal game hooks, synthetic saves or shared profiles.
import { chromium, webkit } from 'playwright'
import { preview } from 'vite'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

const home = process.env.TIDE_PAGE ?? 'http://127.0.0.1:4321/'
const server = process.env.TIDE_PAGE
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4321, strictPort: true, open: false } })
const html = (await readFile('dist/index.html', 'utf8')).trim()
const report = { physicalDevice: false, url: home, phases: [], issues: [] }
const out = '.local/transfer'
await mkdir(out, { recursive: true })
function validate(data) {
  assert.equal(data.mode, 'creative')
  assert.equal(data.saveVersion, 4)
  assert.equal(data.passage.level, 1)
  assert.deepEqual(data.passage.oldShores, [])
  assert.equal(data.seed, 842719)
  assert.equal(data.atlas.current, 18)
  assert.deepEqual(data.atlas.visited, [18])
  assert.equal(data.atlas.steps[18], 1)
  assert.equal(data.editor.undo.length, 1)
}
function match(data, expected) {
  validate(data)
  assert.deepEqual(data.ground.height, expected.ground.height)
  assert.deepEqual(data.ground.paint, expected.ground.paint)
  assert.deepEqual(data.ground.sea, expected.ground.sea)
  assert.deepEqual(data.editor.undo, expected.editor.undo)
  assert.deepEqual(data.editor.redo, expected.editor.redo)
  assert.deepEqual(data.atlas.found, expected.atlas.found)
  assert.deepEqual(data.atlas.steps, expected.atlas.steps)
  assert.equal(data.editor.time, expected.editor.time)
  assert.equal(data.weather, expected.weather)
  assert.deepEqual(data.passage, expected.passage)
}
async function run(phase, source) {
  const mobile = phase !== 2
  const view = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }
  const browser = mobile
    ? await webkit.launch({ executablePath: process.env.TIDE_WEBKIT_BIN })
    : await chromium.launch({
        args: [
          '--enable-webgl',
          '--ignore-gpu-blocklist',
          ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
            ? ['--use-angle=d3d11']
            : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
        ],
      })
  const log = {
    phase,
    browser: browser.version(),
    engine: mobile ? 'WebKit' : 'Chromium',
    viewport: view,
    slot: phase,
  }
  const p = await browser.newPage({
    locale: 'zh-CN',
    viewport: view,
    hasTouch: mobile,
    isMobile: mobile,
    deviceScaleFactor: mobile ? 2 : 1,
    acceptDownloads: true,
  })
  p.setDefaultTimeout(22000)
  const fail = (s) => report.issues.push({ phase, message: s.slice(0, 130) })
  p.on('pageerror', (e) => fail(e.message))
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) fail(m.text())
  })
  p.on('response', (r) => {
    const url = new URL(r.url())
    if (r.status() >= 400 || url.origin !== new URL(home).origin) fail(`${r.status()} ${url.pathname}`)
  })
  const btn = (a) => p.locator(`[data-act="${a}"]:not([inert] *)`).first()
  const act = async (...steps) => {
    for (const a of steps) {
      if (mobile) await btn(a).tap()
      else await btn(a).click()
    }
  }
  const ready = async () => {
    await p.locator('#boot').waitFor({ state: 'detached' })
    assert.equal(await p.evaluate(() => 'tide' in window), false)
    await btn('slots').waitFor()
  }
  const download = async () => {
    const event = p.waitForEvent('download')
    await act(`export:${phase}`)
    const file = await event
    const bytes = await readFile(await file.path())
    assert(file.suggestedFilename().endsWith('.json'))
    return bytes
  }
  try {
    const r = await p.goto(home, { waitUntil: 'load', timeout: 55000 })
    assert.equal(r.status(), 200)
    assert.equal((await r.text()).trim(), html)
    await ready()
    assert.equal(await btn('resume').count(), 0)
    log.entry = await p
      .locator('script[src]')
      .first()
      .evaluate((e) => e.src.split('/').at(-1))
    if (!source) {
      await act('new:creative')
      await p.locator('[data-field=seed]').fill('842719')
      await act(
        'atlas',
        'inspect:18',
        'chooseStart:18',
        'toggleWalk',
        'map',
        'travel:target-0',
        'survey:target-0',
        'toggleWalk',
        'tool:paint',
        'soil:4',
      )
      await p.touchscreen.tap(151, 448)
      await btn('undo').waitFor()
      assert.equal(await btn('undo').isEnabled(), true)
    } else {
      await act('slots')
      const chooser = p.waitForEvent('filechooser')
      await act('import')
      await (await chooser).setFiles({
        name: '旧气象所.json',
        mimeType: 'application/json',
        buffer: source,
      })
      await act(`to:${phase}`)
      await btn('undo').waitFor()
      assert.equal(await btn('undo').isEnabled(), true)
      await act('undo')
      assert.equal(await btn('redo').isEnabled(), true)
      await act('redo')
    }
    await act('save')
    assert.match(await p.locator('#notice').innerText(), /已保存/)
    await p.reload()
    await ready()
    await act('slots')
    let bytes = await download()
    const data = JSON.parse(bytes.toString())
    if (source) match(data, JSON.parse(source.toString()))
    else validate(data)
    await act(`load:${phase}`)
    await btn('undo').waitFor()
    assert(await btn('undo').isEnabled())
    if (phase === 2) {
      await act('world', 'weather:3', 'time:3', 'back', 'save')
      await act('pause', 'home', 'slots')
      bytes = await download()
      const storm = JSON.parse(bytes.toString())
      assert.equal(storm.weather, 3)
      assert.equal(storm.editor.time, 1320)
      assert.notEqual(data.editor.time, storm.editor.time)
      match(storm, { ...data, weather: 3, editor: { ...data.editor, time: 1320 } })
    }
    if (phase === 2) await act('load:2')
    await act('toggleWalk')
    assert.match(await p.locator('#clock').innerText(), /旧气象所/)
    await p.waitForTimeout(500)
    await p.screenshot({ path: `${out}/phase-${phase}.png` })
    const current = JSON.parse(bytes.toString())
    Object.assign(log, {
      seed: current.seed,
      visited: current.atlas.visited,
      steps: current.atlas.steps[18],
      undo: current.editor.undo.length,
      weather: current.weather,
      time: current.editor.time,
      cells: current.ground.height.length,
      bytes: bytes.length,
    })
    assert.deepEqual(report.issues, [])
    console.log('transfer', phase, log.engine, log.time, log.weather, log.steps, log.undo, log.bytes)
    report.phases.push(log)
    return bytes
  } catch (e) {
    console.log(
      'transfer failure',
      phase,
      (
        await p
          .locator('body')
          .innerText()
          .catch(() => '')
      ).slice(0, 185),
      report.issues,
    )
    await p.screenshot({ path: `${out}/failure.png` }).catch(() => {})
    throw e
  } finally {
    await browser.close()
  }
}
try {
  const first = await run(1)
  const second = await run(2, first)
  await run(3, second)
  await writeFile(
    process.env.TIDE_PAGE ? `${out}/public.json` : 'docs/transfer.json',
    `${JSON.stringify(report, null, 2)}\n`,
  )
} finally {
  await server?.close()
}
