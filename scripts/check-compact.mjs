// Reproduce short mobile viewports and native touch releases without a click.
// Uses public, production controls in a disposable context, with no debug query or save injection.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'

const base = process.env.TIDE_COMPACT_BASE === '1'
const engine = process.env.TIDE_ENGINE ?? 'chromium'
const url = process.env.TIDE_PAGE
const path = '.local/compact'
await mkdir(path, { recursive: true })
const out = `${path}/${engine}${base ? '-original' : '-revised'}${url ? '-site' : ''}`
const server = url
  ? null
  : await preview({
      configFile: false,
      build: { outDir: 'dist' },
      preview: { host: '127.0.0.1', port: 4391, strictPort: true },
    })
const browser = await { chromium, webkit, firefox }[engine].launch(
  engine === 'chromium' ? { args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11'] } : {},
)
const log = {
  base,
  engine,
  version: browser.version(),
  url,
  physicalDevice: false,
  sizes: [],
  saves: [],
  issues: [],
}
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    locale: 'zh-CN',
    deviceScaleFactor: 2,
    ...(engine === 'firefox' ? {} : { isMobile: true }),
  })
  page.setDefaultTimeout(45000)
  page.on('pageerror', (e) => log.issues.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') log.issues.push(m.text().slice(0, 220))
  })
  await page.addInitScript(() => {
    const keys = /^jelly\.tide\.v2\.\d+$/
    const stats = { down: 0, up: 0, browser: 0, synthetic: 0, writes: 0, drop: false }
    window.pressStats = stats
    const save = (e) => e.target?.closest?.('.top-world button[data-act="save"]')
    for (const type of ['pointerup', 'pointerdown', 'click'])
      document.addEventListener(
        type,
        (e) => {
          if (!save(e)) return
          if (e.type === 'pointerdown') stats.down++
          else if (e.type === 'pointerup') stats.up++
          else if (!e.isTrusted) stats.synthetic++
          else {
            stats.browser++
            if (stats.drop) e.stopImmediatePropagation()
          }
        },
        true,
      )
    const raw = Storage.prototype.setItem
    Storage.prototype.setItem = function (k, v) {
      const result = raw.call(this, k, v)
      if (keys.test(k)) stats.writes++
      return result
    }
  })
  const btn = (key) => page.locator(`button[data-act="${key}"]:not([inert] *)`).first()
  const tap = (key) => btn(key).tap()
  const ready = async () => {
    await page.locator('#boot').waitFor({ state: 'detached' })
    await btn('new:creative').waitFor()
    assert.equal(await page.evaluate(() => 'tide' in window), false)
  }
  await page.goto(url || 'http://127.0.0.1:4391/')
  await ready()
  log.js = await page
    .locator('script[src]')
    .first()
    .evaluate((el) => el.src.split('/').pop())
  console.log(engine, log.js)
  await tap('new:creative')
  await page.locator('[data-field=seed]').fill('646932')
  await tap('create')
  if (await page.locator('#ui[data-lens=intro]').count()) await tap('land')
  await btn('flightDown').waitFor()
  const frames = async () =>
    page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))))
  for (const [width, height] of [
    [390, 681],
    [320, 480],
    [412, 720],
    [844, 390],
    [680, 352],
    [667, 311],
    [568, 280],
    [570, 260],
    [480, 320],
    [533, 240],
    [754, 296],
  ]) {
    await page.setViewportSize({ width, height })
    await frames()
    const status = await page.evaluate(() => {
      const root = document.querySelector('.cam-tools'),
        inset = root.getBoundingClientRect()
      const column = [...root.querySelectorAll('button')].map((b) => {
        const r = b.getBoundingClientRect()
        const x = r.left + r.width / 2,
          y = r.top + r.height / 2
        return {
          key: b.dataset.act,
          x,
          y,
          w: r.width,
          h: r.height,
          hit: b.contains(document.elementFromPoint(x, y)),
          fullyVisible:
            r.left >= inset.left &&
            r.right <= inset.right &&
            r.top >= inset.top &&
            r.bottom <= inset.bottom &&
            r.top >= 0 &&
            r.bottom <= innerHeight &&
            r.left >= 0 &&
            r.right <= innerWidth,
        }
      })
      return { viewport: [innerWidth, innerHeight], column, scroll: root.scrollHeight - root.clientHeight }
    })
    log.sizes.push(status)
    const ok = status.column.filter((b) => b.hit && b.fullyVisible)
    console.log(status.viewport, ok.length, '/ 6', status.scroll, 'px outside')
    assert.deepEqual(status.viewport, [width, height])
    assert.equal(status.column.length, 6)
    if (!base) {
      assert.equal(ok.length, 6)
      assert.equal(status.scroll, 0)
      assert(ok.every((b) => b.w >= 41 && b.h >= 41))
      if (width > height)
        for (let i = 0; i < 6; i += 2) {
          const a = ok[i],
            b = ok[i + 1]
          assert(Math.hypot(a.x - b.x, a.y - b.y) < 49, 'control pairs too far apart')
        }
    }
    if ([320, 480, 533, 754, 568, 844].includes(width))
      await page.screenshot({ path: `${out}-${width}.png` })
  }
  await tap('flightUp')
  await tap('flightDown')
  const steps = ['dropped', 'regular', 'dropped', 'regular', 'keyboard', 'mouse']
  for (const method of steps) {
    const read = () => page.evaluate(() => window.pressStats)
    await page.evaluate((v) => {
      window.pressStats.drop = v
    }, method === 'dropped')
    const before = await read()
    if (method === 'keyboard') await btn('save').press('Enter')
    else if (method === 'mouse') await btn('save').click()
    else await tap('save')
    await page.waitForTimeout(430)
    const after = await read()
    const writes = after.writes - before.writes
    log.saves.push({ method, before, after, writes })
    console.log(method, writes)
    if (method === 'regular' || method === 'dropped') {
      assert.equal(after.down - before.down, 1)
      assert.equal(after.up - before.up, 1)
    }
    assert.equal(writes, base && method === 'dropped' ? 0 : 1)
  }
  await tap('tool:raise')
  await page.touchscreen.tap(422, 150)
  await btn('undo').waitFor()
  await page.waitForFunction(() => !document.querySelector('.history [data-act=undo]')?.disabled)
  await page.evaluate(() => {
    window.pressStats.drop = true
  })
  const stored = () =>
    page.evaluate(() => {
      const name = Object.keys(localStorage).find((k) => /^jelly\.tide\.v2\.\d+$/.test(k))
      return name && localStorage.getItem(name)
    })
  const old = await stored()
  await tap('save')
  await page.waitForTimeout(400)
  const current = await stored()
  log.changed = current !== old
  console.log('new height saved', log.changed)
  assert.equal(log.changed, !base)
  if (!base) {
    await page.reload()
    await ready()
    await tap('resume')
    await btn('undo').waitFor()
    assert.equal(await btn('undo').isDisabled(), false)
    assert.equal(await btn('redo').isDisabled(), true)
    await tap('undo')
    assert.equal(await btn('redo').isDisabled(), false)
    assert.equal(await btn('undo').isDisabled(), true)
    log.kept = true
    // A horizontal strip has its own gesture and accessible next-page button.
    // Verify all twelve swatches without scrolling the surrounding scene.
    await page.setViewportSize({ width: 533, height: 240 })
    await frames()
    await btn('tool:paint').evaluate((e) =>
      e.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' }),
    )
    await tap('tool:paint')
    if (await page.locator('.edit-aside .unfold').count()) await tap('foldBrush')
    await btn('soilMore').waitFor()
    const swatches = () =>
      page.locator('.soils .soil').evaluateAll((nodes) =>
        nodes
          .filter((el) => {
            const r = el.getBoundingClientRect()
            return el.contains(document.elementFromPoint(r.x + r.width * 0.5, r.y + r.height * 0.5))
          })
          .map((el) => el.dataset.act),
      )
    const brush = () => page.locator('.editor-panel input').evaluateAll((els) => els.map((e) => e.value))
    const original = await brush()
    assert.equal(original.length, 2)
    log.palette = []
    for (let i = 0; i < 4; i++) {
      await page.waitForFunction((idx) => {
        const row = document.querySelector('.soils')
        const tile = row.children[idx * 3]
        return Math.abs(tile.getBoundingClientRect().left - row.getBoundingClientRect().left) < 1.1
      }, i)
      const group = await swatches()
      log.palette.push(group)
      assert.deepEqual(
        group,
        [0, 1, 2].map((k) => `soil:${i * 3 + k}`),
      )
      await tap(group[2])
      await page.waitForFunction((k) => document.querySelector('.soil.chosen')?.dataset.act === k, group[2])
      assert.deepEqual(await swatches(), group)
      if (i !== 3) await tap('soilMore')
    }
    await page.screenshot({ path: `${out}-paint.png` })
    assert.deepEqual(await brush(), original)
    await tap('foldBrush')
    await page.locator('.edit-aside .unfold').waitFor()
    await tap('foldBrush')
    await btn('soilMore').waitFor()
    assert((await swatches()).includes('soil:11'))
    await page.setViewportSize({ width: 390, height: 681 })
    await btn('soilMore').waitFor({ state: 'hidden' })
    await frames()
    assert.equal(await page.locator('.soil.chosen').getAttribute('data-act'), 'soil:11')
    await page.setViewportSize({ width: 754, height: 296 })
    await btn('soilMore').waitFor()
    await frames()
    assert((await swatches()).includes('soil:11'))
    assert.deepEqual(await brush(), original)
    log.reselected = true
    console.log('12 materials, 4 selections, fold and rotation retained 11')
  }
  assert.deepEqual(log.issues, [])
  console.log('Done')
} finally {
  await writeFile(`${out}.json`, `${JSON.stringify(log, null, 2)}\n`)
  await browser.close()
  await server?.close()
}
