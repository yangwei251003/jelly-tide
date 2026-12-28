import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { writeFile, mkdir, readFile } from 'node:fs/promises'
import { preview } from 'vite'
await mkdir('.local', { recursive: true })
const engine = process.env.TIDE_ENGINE ?? 'chromium'
const home = process.env.TIDE_PAGE ?? 'http://127.0.0.1:4309/'
const server = process.env.TIDE_PAGE
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4309, strictPort: true, open: false } })
if (!['chromium', 'webkit'].includes(engine)) throw Error('Expected chromium or webkit')
const b = await (engine === 'chromium' ? chromium : webkit).launch(
  engine === 'chromium'
    ? {
        args: [
          '--enable-webgl',
          '--ignore-gpu-blocklist',
          ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
            ? ['--use-angle=d3d11']
            : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
        ],
      }
    : {},
)
try {
  const page = await b.newPage({
    locale: 'zh-CN',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  })
  const errors = [],
    requests = new Set(),
    actions = []
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 250))
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    const u = new URL(r.url())
    if (u.origin !== new URL(home).origin || r.status() >= 400) errors.push(`${r.status()} ${u.pathname}`)
    requests.add(u.pathname)
  })
  const shot = async (label) => {
    await page.waitForTimeout(520)
    if (label === 'map' || label === 'landscape') {
      const issues = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.panel,.scroll,.editor-panel,#dialogs'))
          .filter((e) => e.clientWidth > 0 && e.clientWidth + 4 < e.scrollWidth)
          .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
      )
      assert.deepEqual(issues, [])
    }
    await page.screenshot({ path: `.local/live-touch-${engine}-${label}.png` })
  }
  const btn = (a) => page.locator(`[data-act="${a}"]:not([inert] *)`).first()
  const tap = async (a) => {
    await btn(a).tap({ timeout: 15000 })
    actions.push(a)
  }
  const check = async () => {
    await page.locator('#boot').waitFor({ state: 'detached' })
    assert.equal(await page.evaluate(() => 'tide' in window), false)
    assert.ok(await page.locator('#sea').isVisible())
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  }
  try {
    const r = await page.goto(home, { waitUntil: 'load', timeout: 40000 })
    assert.equal(r.status(), 200)
    assert.equal(
      (await r.text()).replaceAll('\r', ''),
      (await readFile('dist/index.html', 'utf8')).replaceAll('\r', ''),
    )
    await check()
    await shot('home')
    await tap('new:survival')
    await page.locator('[data-field=seed]').fill('842719')
    await tap('create')
    if (await page.locator('#ui[data-lens=intro]').count()) await tap('land')
    await page.locator('[data-joy]').waitFor({ state: 'visible' })
    await shot('camp')
    if (engine === 'chromium') {
      const c = await page.context().newCDPSession(page)
      const send = (type, points = []) =>
        c.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: points.map(([x, y], id) => ({ x, y, id })),
        })
      const joy = await page.locator('[data-joy]').boundingBox()
      const x = joy.x + joy.width / 2,
        y = joy.y + joy.height / 2
      await send('touchStart', [[x, y]])
      await send('touchMove', [[x - 33, y]])
      await btn('travel:start-wood').waitFor({ state: 'visible', timeout: 5000 })
      await send('touchEnd')
      await send('touchStart', [
        [136, 240],
        [249, 247],
      ])
      await send('touchMove', [
        [111, 242],
        [271, 249],
      ])
      await send('touchEnd')
      await c.detach()
      actions.push('joystick', 'pinch')
    } else await tap('showMove')
    for (const a of [
      'travel:start-wood',
      'gather:start-wood',
      'axeHelp',
      'gather:start-stone',
      'axeHelp',
      'craft:axe',
      'back',
      'rest',
      'sleep:4',
      'book',
      'back',
      'pause',
      'save',
    ])
      await tap(a)
    assert.match(await page.locator('#notice').innerText(), /已保存/)
    await page.reload()
    await check()
    await tap('resume')
    await btn('cycle').waitFor()
    assert.match(await btn('cycle').innerText(), /石刃斧/)
    await tap('map')
    await shot('map')
    await tap('back')
    await tap('pause')
    await tap('home')
    await tap('new:creative')
    assert.equal(await page.locator('[data-field=chart] option:enabled').count(), 19)
    await tap('atlas')
    await page.waitForFunction(
      () => document.querySelectorAll('#dialogs .isle canvas[data-relief="full"]').length === 19,
    )
    await shot('islands')
    await tap('inspect:18')
    await tap('chooseStart:18')
    if (await page.locator('#ui[data-lens=intro]').count()) await tap('land')
    for (const a of ['tool:paint', 'soil:4']) await tap(a)
    await page.touchscreen.tap(151, 448)
    await tap('undo')
    await tap('redo')
    await tap('world')
    await tap('weather:3')
    await tap('back')
    await tap('save')
    assert.match(await page.locator('#notice').innerText(), /已保存/)
    await page.reload()
    await check()
    await tap('resume')
    await tap('undo')
    assert.equal(await btn('redo').isEnabled(), true)
    await tap('redo')
    await tap('toggleWalk')
    await btn('map').waitFor()
    assert.match(await page.locator('#clock').innerText(), /旧气象所/)
    await shot('first')
    await tap('map')
    await tap('atlas')
    await tap('inspect:13')
    await tap('sail:13')
    await page.locator('.cloud-pass').waitFor({ state: 'detached' })
    await page.waitForFunction(() => document.getElementById('clock')?.textContent.includes('雪线驿道'))
    await shot('snow')
    await tap('map')
    await shot('map')
    await tap('back')
    await tap('toggleWalk')
    await page.setViewportSize({ width: 844, height: 390 })
    await tap('catalog')
    await shot('landscape')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 844)
    assert.deepEqual(errors, [])
    const summary = {
      engine,
      browser: b.version(),
      url: home,
      viewport: [390, 844],
      rotation: [844, 390],
      DPR: 2,
      physicalDevice: false,
      actions,
      issues: errors,
      resources: [...requests],
    }
    await writeFile(`.local/live-touch-${engine}.json`, JSON.stringify(summary, null, 2))
    console.log(
      engine,
      b.version(),
      actions.length,
      'actions',
      requests.size,
      'resources, live touch PASS, errors',
      errors.length,
    )
  } catch (e) {
    console.log(engine, actions.slice(-4), errors)
    if (!page.isClosed()) await shot('error').catch(() => {})
    throw e
  }
} finally {
  await b.close()
  await server?.close()
}
