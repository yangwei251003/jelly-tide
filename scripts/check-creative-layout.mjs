import { chromium } from 'playwright'
import { preview } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const server = await preview({
  configFile: false,
  build: { outDir: 'dist' },
  preview: { host: '127.0.0.1', port: 4465, strictPort: true, open: false },
})
const layouts = [
  [390, 844, 47, 0, 34, 0],
  [320, 480, 0, 0, 0, 0],
  [360, 640, 24, 0, 12, 0],
  [375, 812, 44, 0, 34, 0],
  [393, 852, 59, 0, 34, 0],
  [430, 932, 59, 0, 34, 0],
  [932, 430, 0, 59, 21, 59],
  [852, 393, 0, 59, 21, 59],
  [844, 390, 0, 47, 21, 47],
  [812, 375, 0, 44, 21, 44],
  [734, 346, 0, 44, 21, 44],
  [698, 311, 0, 47, 21, 47],
  [667, 298, 0, 0, 0, 0],
  [754, 296, 0, 0, 0, 0],
  [754, 296, 0, 44, 20, 44],
  [652, 288, 0, 46, 20, 46],
  [668, 286, 0, 47, 21, 47],
  [568, 280, 0, 0, 0, 0],
  [568, 280, 0, 37, 16, 37],
  [480, 320, 0, 0, 0, 0],
  [533, 240, 0, 0, 0, 0],
  [533, 240, 0, 31, 12, 31],
  [741, 323, 0, 50, 21, 50],
  [768, 353, 0, 44, 20, 44],
  [736, 331, 0, 44, 20, 44],
]
const browser = await chromium.launch({
  args: [
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
      ? ['--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
  ],
})
try {
  await mkdir('.local/safe-creative', { recursive: true })
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    locale: 'zh-CN',
  })
  const cdp = await page.context().newCDPSession(page)
  const issues = [],
    checks = []
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) issues.push(m.text().slice(0, 160))
  })
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) issues.push(r.status())
  })
  page.setDefaultTimeout(70000)
  const insets = async ([width, height, top, right, bottom, left]) => {
    await page.setViewportSize({ width, height })
    await cdp.send('Emulation.setSafeAreaInsetsOverride', {
      insets: { top, right, bottom, left, topMax: top, rightMax: right, bottomMax: bottom, leftMax: left },
    })
  }
  await insets(layouts[0])
  await page.goto('http://127.0.0.1:4465/')
  await page.locator('#boot').waitFor({ state: 'detached' })
  const asset = await page.evaluate(() =>
    [...document.scripts]
      .find((s) => s.src)
      ?.src.split('/')
      .at(-1),
  )
  const button = (a) => page.locator(`[data-act="${a}"]:not([inert] *)`).first()
  const tap = (a) => button(a).tap()
  const inspect = async (name, controls) => {
    for (const layout of layouts) {
      const [width, height, top, right, bottom, left] = layout
      await insets(layout)
      await page.evaluate(async () => {
        for (let n = 0; n < 3; n++) await new Promise((resolve) => requestAnimationFrame(resolve))
      })
      const state = await page.evaluate((tags) => {
        const probe = document.createElement('i')
        probe.style.cssText =
          'position:fixed;inset:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);pointer-events:none;visibility:hidden'
        document.body.appendChild(probe)
        const edge = probe.getBoundingClientRect()
        probe.remove()
        const bounds = [edge.top, innerWidth - edge.right, innerHeight - edge.bottom, edge.left].map(
          Math.round,
        )
        const sizes = [],
          bad = []
        for (const tag of tags) {
          const selector = tag.startsWith('.') ? tag : `[data-act="${tag}"]:not([inert] *)`
          const item = document.querySelector(selector)
          if (!item) {
            bad.push([tag, 'missing'])
            continue
          }
          const b = item.getBoundingClientRect()
          const fx = b.x + b.width / 2,
            fy = b.y + b.height / 2
          const hit = document.elementFromPoint(fx, fy)
          if (item.tagName === 'BUTTON' && !item.disabled) {
            const x0 = b.x + 3,
              x1 = b.right - 3,
              y0 = b.y + 3,
              y1 = b.bottom - 3
            for (const [x, y] of [
              [x0, fy],
              [x1, fy],
              [fx, y0],
              [fx, y1],
            ]) {
              const layer = document.elementFromPoint(x, y)?.closest('button,input')
              if (layer && !item.contains(layer) && layer !== item)
                bad.push([
                  tag,
                  'under',
                  layer.dataset.act || layer.dataset.range,
                  Math.round(x),
                  Math.round(y),
                ])
            }
          }
          const rect = [b.x, b.y, b.width, b.height].map(Math.round)
          sizes.push([tag, ...rect])
          if (!b.height || !b.width || !item.contains(hit))
            bad.push([
              tag,
              'blocked',
              hit?.closest('[data-act]')?.dataset.act ?? hit?.className?.toString(),
              rect,
            ])
          if (
            b.top < edge.top - 1 ||
            b.right > edge.right + 1 ||
            b.bottom > edge.bottom + 1 ||
            b.left < edge.left - 1
          )
            bad.push([tag, 'edge', rect])
        }
        return { bounds, sizes, bad }
      }, controls.split(' '))
      assert.deepEqual(state.bounds, [top, right, bottom, left])
      if (state.bad.length || [754, 533, 852, 320].includes(width))
        await page.screenshot({ path: `.local/safe-creative/${name}-${width}-${left}.png` })
      for (const issue of state.bad) issues.push([name, width, issue])
      checks.push({ name, width, height, insets: state.bounds, buttons: state.sizes })
      if (state.bad.length) console.warn(name, width, JSON.stringify(state.bad))
    }
    console.log(name, layouts.length, 'layouts', issues.length, 'issues so far')
    await insets(layouts[0])
  }

  await tap('new:creative')
  await page.locator('[data-field=seed]').fill('472046')
  await page.locator('[data-field=chart]').selectOption('18')
  await tap('create')
  if (await page.locator('#ui[data-lens=intro]').count()) await tap('land')
  await button('tool:raise').waitFor()
  const controls =
    'atlas toggleWalk undo redo world photo save pause catalog tool:raise center map in out flightUp flightDown'
  await inspect('sculpt', controls)
  await tap('tool:raise')
  await inspect('brush', `${controls} foldBrush`)
  await tap('foldBrush')
  await inspect('closed', `${controls} foldBrush`)
  // The WebView can leave only 240 CSS pixels of height. Check every actual
  // brush, including the longer material, terrace and stamp cards.
  const detail = []
  const short = [533, 240, 0, 31, 12, 31]
  await insets(short)
  const buttons = await page
    .locator('.pencils [data-act^="tool:"]')
    .evaluateAll((nodes) =>
      nodes.map((n) => n.dataset.act).filter((n) => !['tool:orbit', 'tool:select'].includes(n)),
    )
  assert.equal(buttons.length, 11)
  for (const key of buttons) {
    const tool = button(key)
    await tool.evaluate((b) =>
      b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' }),
    )
    await tool.tap()
    if (await page.locator('.edit-aside .unfold').count()) await tap('foldBrush')
    await page.locator('.editor-panel').waitFor()
    await page.waitForTimeout(420)
    const panel = page.locator('.edit-aside .editor-panel')
    const prepare = async (atEnd = false) =>
      panel.evaluate((el, end) => {
        el.scrollTop = end ? el.scrollHeight : 0
        const hit = (b) => {
          const r = b.getBoundingClientRect()
          return !!r.width && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        }
        const inputs = [...el.querySelectorAll('input,.soil,[data-act=resample]')]
        const btn = el.querySelector('[data-act=foldBrush]')
        const rect = el.getBoundingClientRect()
        const tip = document.querySelector('.edit-note').getBoundingClientRect()
        return {
          height: el.clientHeight,
          unseen: el.scrollHeight - el.clientHeight,
          xOverflow: el.scrollWidth - el.clientWidth,
          hits: inputs.filter(hit).map((v) => v.dataset.range ?? v.dataset.act),
          total: inputs.length,
          fold: hit(btn),
          noteCoversPanel: tip.bottom > rect.top && tip.left < rect.right - 1 && tip.right > rect.left + 1,
        }
      }, atEnd)
    const top = await prepare()
    if (['tool:raise', 'tool:paint', 'tool:stamp', 'tool:terrace'].includes(key))
      await page.screenshot({ path: `.local/safe-creative/detail-${key.slice(5)}.png` })
    const last = await prepare(true)
    const controls = await panel.locator('input,.soil,[data-act=resample]').evaluateAll((els) => {
      const reach = []
      for (const item of els) {
        if (item.classList.contains('soil')) {
          const tray = item.closest('.soils')
          if (tray.scrollWidth > tray.clientWidth) {
            tray.scrollLeft += item.getBoundingClientRect().left - tray.getBoundingClientRect().left
          }
        }
        const parent = item.closest('.editor-panel')
        const obstacle = parent.querySelector('.between')
        const y =
          getComputedStyle(obstacle).position === 'sticky' ? obstacle.getBoundingClientRect().height + 6 : 0
        const center = (b) => b.getBoundingClientRect().y + b.getBoundingClientRect().height / 2
        parent.scrollTop += center(item) - (center(parent) + y / 2)
        const r = item.getBoundingClientRect()
        const found = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        reach.push({
          key: item.dataset.range ?? item.dataset.act,
          hit: item.contains(found),
          blockedBy: item.contains(found) ? null : (found?.dataset.act ?? found?.className?.toString()),
        })
      }
      return reach
    })
    detail.push({ key, top, last, controls })
    const fixed = key !== 'tool:paint'
    if (
      !top.fold ||
      !last.fold ||
      top.xOverflow > 1 ||
      top.noteCoversPanel ||
      controls.some((v) => !v.hit) ||
      top.unseen > 1 ||
      (fixed && top.hits.length !== top.total)
    ) {
      issues.push([key, top, last, controls.filter((v) => !v.hit)])
      console.warn(key, JSON.stringify(issues.at(-1)))
    }
    await prepare(true)
    await tap('foldBrush')
    await page.locator('.edit-aside .unfold').waitFor()
  }
  console.log(
    'brushes',
    detail.length,
    'targets',
    detail.reduce((sum, v) => sum + v.controls.length, 0),
    'issues',
    issues.length,
  )
  const touchLog = { sheets: [], drags: [] }
  const drag = async (p0, p1, count = 12) => {
    const send = (type, t) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints:
          type === 'touchEnd' ? [] : [{ x: p0.x + t * (p1.x - p0.x), y: p0.y + t * (p1.y - p0.y) }],
      })
    await send('touchStart', 0)
    for (let i = 1; i <= count; i++) {
      await send('touchMove', i / count)
      await page.waitForTimeout(26)
    }
    await send('touchEnd', 1)
    await page.waitForTimeout(480)
  }
  const choose = async (id) => {
    const tool = button(`tool:${id}`)
    await tool.evaluate((el) =>
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' }),
    )
    await tool.tap()
    if (await page.locator('.edit-aside .unfold').count()) await tap('foldBrush')
    await page.locator(`.editor-panel[data-brush="${id}"]`).waitFor()
    await page.waitForTimeout(380)
  }
  await choose('paint')
  const palette = page.locator('.editor-panel .soils')
  const visibleSoils = () =>
    palette.evaluate((el) =>
      [...el.querySelectorAll('.soil')]
        .filter((item) => {
          const b = item.getBoundingClientRect()
          return item.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
        })
        .map((el) => el.dataset.act),
    )
  const ranges = () =>
    page
      .locator('.editor-panel input[type=range]')
      .evaluateAll((items) => Object.fromEntries(items.map((f) => [f.dataset.range, Number(f.value)])))
  const initial = await ranges()
  const paintGroup = async (i) => {
    const keys = await visibleSoils()
    console.log('materials', i, keys)
    assert.deepEqual(
      keys,
      [0, 1, 2].map((n) => `soil:${i * 3 + n}`),
    )
    touchLog.sheets.push(keys)
    for (const k of keys) {
      await tap(k)
      await page.waitForFunction(
        (v) => document.querySelector('.editor-panel .chosen')?.dataset.act === v,
        k,
      )
      assert.equal(await button(k).getAttribute('aria-pressed'), 'true')
      assert.deepEqual(await visibleSoils(), keys)
    }
    await page.screenshot({ path: `.local/safe-creative/paint-${i}.png` })
    if (i === 3) assert.equal(await button('soilMore').getAttribute('aria-label'), '回到第一组材质')
    await tap('soilMore')
    const expect = i === 3 ? 0 : i + 1
    await page.waitForFunction((idx) => {
      const el = document.querySelector('.soils')
      // clientWidth rounds a fractional CSS width before multiplying it.
      // Measure the actual painted leading edge on each page instead.
      const edge = el.getBoundingClientRect().left
      return Math.abs(el.children[3 * idx].getBoundingClientRect().left - edge) < 1
    }, expect)
  }
  for (let i = 0; i < 4; i++) await paintGroup(i)
  assert.deepEqual(await visibleSoils(), touchLog.sheets[0])
  const box = await palette.boundingBox()
  const pos = (x) => ({ x: box.x + box.width * x, y: box.y + box.height * 0.5 })
  await drag(pos(0.9), pos(0.06), 18)
  await page.waitForFunction(() => document.querySelector('.soils').scrollLeft > 15)
  touchLog.swiped = await visibleSoils()
  assert.notDeepEqual(touchLog.swiped, touchLog.sheets[0])
  assert.deepEqual(await ranges(), initial)
  assert.equal(await page.locator('.soil.chosen').getAttribute('data-act'), 'soil:11')
  console.log('swipe', touchLog.swiped, 'radius and sea remained', initial)
  await insets(layouts[0])
  await button('soilMore').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('.soil.chosen').getAttribute('data-act'), 'soil:11')
  assert.equal(await palette.locator('.soil').count(), 12)
  await insets(short)
  await button('soilMore').waitFor()
  await page.waitForFunction(() => {
    const tile = document.querySelector('.soil.chosen')
    const r = tile.getBoundingClientRect()
    return tile.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
  })
  touchLog.rotated = await visibleSoils()
  assert(touchLog.rotated.includes('soil:11'))
  await tap('foldBrush')
  await page.locator('.edit-aside .unfold').waitFor()
  await tap('foldBrush')
  assert((await visibleSoils()).includes('soil:11'))
  assert.deepEqual(await ranges(), initial)
  const move = async (name) => {
    const before = await ranges()
    const slider = page.locator(`.editor-panel input[data-range="${name}"]`)
    const rect = await slider.boundingBox()
    const proc = (t) => ({ x: rect.x + rect.width * t, y: rect.y + 0.5 * rect.height })
    await drag(proc(0.25), proc(0.8))
    const after = await ranges()
    console.log(name, before[name], 'to', after[name])
    touchLog.drags.push({ name, before, after })
    assert(after[name] > before[name], name)
    assert.deepEqual(
      Object.keys(before).filter((k) => before[k] !== after[k]),
      [name],
    )
    assert.equal(await button('foldBrush').isVisible(), true)
  }
  await choose('raise')
  await move('size')
  await move('hardness')
  await move('strength')
  await choose('terrace')
  await move('terrace')
  await move('sea')
  await page.waitForFunction(() => !document.querySelector('.history [data-act="undo"]').disabled)
  const repair = button('fix')
  if (await repair.count()) {
    touchLog.repairHit = await repair.evaluate((b) => {
      const r = b.getBoundingClientRect()
      return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    })
    assert(touchLog.repairHit)
    await page.screenshot({ path: '.local/safe-creative/repair.png' })
  }
  await tap('undo')
  assert.equal((await ranges()).sea, initial.sea)
  await tap('foldBrush')
  await page.locator('.edit-aside .unfold').waitFor()
  console.log('sea undone', initial.sea, 'panel closed')
  const report = {
    touchLog,
    detail,
    style: await page
      .locator('link[rel=stylesheet]')
      .first()
      .evaluate((s) => s.href.split('/').at(-1)),
    browser: browser.version(),
    asset,
    physicalDevice: false,
    order: 'top,right,bottom,left',
    box: 'x,y,width,height in CSS pixels',
    checks,
    issues,
  }
  if (!issues.length)
    await writeFile(
      process.env.TIDE_EDITOR_INSETS ?? '.local/safe-creative/results.json',
      `${JSON.stringify(report, null, 2)}\n`,
    )
  else await writeFile('.local/safe-creative/failed.json', JSON.stringify(report))
  console.log(
    'checks',
    checks.length,
    'controls',
    checks.reduce((s, d) => s + d.buttons.length, 0),
  )
  assert.deepEqual(issues, [])
} finally {
  await browser.close()
  await server.close()
}
