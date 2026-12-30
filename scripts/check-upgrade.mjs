// Run a real 3.0.0 distribution and this build in the same disposable origin.
// Only the static server changes. Players' files are never read or injected.
import assert from 'node:assert/strict'
import { chromium, webkit, firefox } from 'playwright'
import { resolve, join } from 'node:path'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const engine = process.env.TIDE_ENGINE ?? 'chromium'
assert(['chromium', 'webkit', 'firefox'].includes(engine))
assert(process.env.TIDE_PREV, 'Set TIDE_PREV to the unzipped 3.0.0 web directory')
const roots = [resolve(process.env.TIDE_PREV), resolve('dist')]
const titles = ['3.0.0', '3.1.0']
const origin = 'http://127.0.0.1:17593'
const folder = '.local/upgrade'
await mkdir(folder, { recursive: true })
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
  viewport: { width: 390, height: 844 },
  entries: [],
  checks: [],
  issues: [],
}
let phase = 0
try {
  const p = await browser.newPage({
    hasTouch: true,
    isMobile: engine !== 'firefox',
    viewport: report.viewport,
    deviceScaleFactor: 2,
    locale: 'zh-CN',
    acceptDownloads: true,
    serviceWorkers: 'block',
  })
  p.setDefaultTimeout(42000)
  p.on('pageerror', (error) => report.issues.push(error.message.slice(0, 130)))
  p.on('response', (r) => {
    if (r.status() >= 400) report.issues.push(`HTTP ${r.status()}`)
  })
  await p.route('**/*', async (r) => {
    const url = new URL(r.request().url())
    if (url.origin !== origin) return r.abort()
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
    if (!/^(?:index\.html|mark\.svg|NOTICE\.txt|assets\/[\w-]+\.(?:css|js|webp|mp3))$/.test(name))
      return r.abort()
    await r.fulfill({ path: join(roots[phase], name), headers: { 'Cache-Control': 'no-store' } })
  })
  const button = (key) => p.locator(`[data-act="${key}"]:not([inert] *)`).first()
  const act = async (...keys) => {
    for (const key of keys) await button(key).tap()
  }
  const ready = async () => {
    await p.goto(`${origin}/`, { waitUntil: 'load', timeout: 68000 })
    await p.locator('#boot').waitFor({ state: 'detached' })
    await button('slots').waitFor()
    assert.equal(await p.evaluate(() => 'tide' in window), false)
    assert((await p.locator('.version').textContent()).trim().endsWith(phase ? titles[phase] : '3.0'))
    const entry = await p
      .locator('script[src]')
      .first()
      .evaluate((el) => el.src.split('/').at(-1))
    assert.equal(await p.evaluate(() => location.origin), origin)
    if (!phase) assert.equal(entry, 'index-BTXskbo6.js')
    report.entries.push({ entry, release: titles[phase] })
  }
  const dump = async (n) => {
    const pending = p.waitForEvent('download')
    await act(`export:${n}`)
    const download = await pending
    const raw = await readFile(await download.path())
    return JSON.parse(raw.toString())
  }
  const digest = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex')
  const stable = (w) => {
    const { mode, seed, saveVersion, atlas, ground, editor, player, passage } = w
    const { current, visited, found, steps } = atlas
    const { height, paint, sea } = ground
    const { undo, redo } = editor
    return {
      mode,
      seed,
      saveVersion,
      current,
      visited,
      found,
      steps,
      level: passage.level,
      terrain: digest({ height, paint, sea }),
      tools: digest({ undo, redo }),
      inventory: digest(player.bag),
    }
  }
  const check = async (name, f) => {
    console.log('BEGIN', name)
    try {
      await f()
      report.checks.push(name)
      console.log('PASS', name)
    } catch (e) {
      console.log(
        'UI',
        await p
          .locator('#ui')
          .innerText()
          .then((s) => s.slice(0, 160))
          .catch(() => ''),
      )
      await p.screenshot({ path: `${folder}/${engine}-error.png`, scale: 'css' }).catch(() => {})
      throw e
    }
  }
  let oldA, oldB
  await check('3.0.0 survival + stone axe', async () => {
    await ready()
    assert.equal(await button('resume').count(), 0)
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
      'pause',
      'save',
      'home',
      'slots',
    )
    oldA = await dump(1)
    assert.equal(oldA.mode, 'survival')
    assert.equal(oldA.seed, 842719)
    assert.equal(oldA.passage.diving, undefined)
    await act('back')
  })
  await check('3.0.0 creative survey + paint', async () => {
    await act('new:creative')
    await p.locator('[data-field=seed]').fill('472046')
    await act('atlas', 'inspect:18', 'chooseStart:18')
    if (await p.locator('#ui[data-lens=intro]').count()) await act('land')
    await act(
      'toggleWalk',
      'map',
      'travel:target-0',
      'survey:target-0',
      'toggleWalk',
      'tool:paint',
      'soil:4',
    )
    await p.touchscreen.tap(151, 448)
    await p.waitForFunction(() => !document.querySelector('[data-act=undo]:disabled'))
    await act('save')
    assert.match(await p.locator('#notice').innerText(), /已保存/)
    await ready()
    await act('slots')
    oldB = await dump(2)
    assert.equal(oldB.mode, 'creative')
    assert.equal(oldB.seed, 472046)
    assert.equal(oldB.atlas.current, 18)
    assert.deepEqual(oldB.atlas.visited, [18])
    assert.equal(oldB.atlas.steps[18], 1)
    assert.equal(oldB.editor.undo.length, 1)
    assert.equal(oldB.passage.posts, undefined)
  })
  phase = 1
  const compare = async () => {
    const a = await dump(1)
    const b = await dump(2)
    for (const [old, latest] of [
      [oldA, a],
      [oldB, b],
    ]) {
      assert.deepEqual(stable(latest), stable(old))
      assert.deepEqual(latest.passage.diving, { finds: [], kit: [0, 0, 0], daily: Array(19).fill(0) })
      assert.deepEqual(latest.passage.fairways, [])
      assert.deepEqual(latest.passage.posts, Array(19).fill(0))
    }
    report.survival = stable(a)
    report.creative = stable(b)
  }
  await check('same origin after upgrade', async () => {
    await ready()
    await act('slots')
    await compare()
    await act('load:1')
    assert.match(await button('cycle').innerText(), /石刃斧/)
    await act('map', 'reef')
    await p.locator('.reef-door').waitFor({ state: 'detached' })
    await act('back', 'back', 'pause', 'save', 'home', 'slots')
  })
  await check('creative undo / redo / re-save + cross-slot readback', async () => {
    await act('load:2', 'undo')
    assert.equal(await button('redo').isEnabled(), true)
    await act('redo', 'save')
    assert.match(await p.locator('#notice').innerText(), /已保存/)
    await ready()
    await act('slots')
    await compare()
  })
  assert.deepEqual(report.issues, [])
  await writeFile(`${folder}/${engine}.json`, `${JSON.stringify(report, null, 2)}\n`)
} finally {
  await browser.close()
}
