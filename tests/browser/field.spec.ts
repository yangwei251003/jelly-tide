import { test, expect } from './pilot'
import { brushes, toolNames } from '../../src/game/editor'
import { makeWorld } from '../../src/game/state'
import { prefix } from '../../src/game/save'
import type { Ground } from '../../src/game/terrain'

test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
  trace: 'off',
})

const geometry = (g: Ground) => JSON.stringify([g.height, g.paint, g.sea])

test('手指按压、快速划过、双指缩放、取消和 11 项塑形的撤销重做', async ({ page, pilot: p }) => {
  test.setTimeout(169000)
  const tap = (act: string) => p.button(act).tap()
  await tap('new:creative')
  await page.locator('[data-field=seed]').fill('842719')
  await tap('create')
  await p.menu('')
  await tap('tool:raise')
  await p.noOverflow()
  await p.snap('34-brush')
  await tap('foldBrush')
  const cdp = await page.context().newCDPSession(page)
  const dispatch = (
    type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
    coords: number[][] = [],
  ) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: coords.map(([x, y], id) => ({ x, y, id, force: 0.65 })),
    })
  const first = await p.world()
  const inspect = () =>
    page.evaluate(() => {
      const f = window.tide.expedition()
      return [f.stroke, f.bed, Math.min(...f.displacement!), Math.max(...f.displacement!)] as const
    })
  await dispatch('touchStart', [[150, 405]])
  await dispatch('touchCancel')
  await dispatch('touchStart', [
    [122, 309],
    [241, 311],
  ])
  await dispatch('touchMove', [
    [95, 309],
    [270, 311],
  ])
  await dispatch('touchEnd')
  expect(geometry((await p.world()).ground) === geometry(first.ground), '捏合和中断不应留下笔迹').toBe(true)
  expect((await p.state()).undo).toBe(0)
  // Reproduce a browser dropping the native click immediately after stamping.
  // Other tools exercise the normal click along with pointerup (no double undo).
  const checkHistory = async (act: 'undo' | 'redo', count: number, tool: string) => {
    await tap(act)
    expect((await p.state()).undo, `${tool} once per ${act}`).toBe(count)
  }
  let pressure = 0
  for (const tool of brushes) {
    if (tool !== 'raise') await tap(`tool:${tool}`)
    const before = await p.world()
    expect((await p.state()).tool).toBe(tool)
    if (tool === 'paint') {
      await tap('foldBrush')
      await tap('soil:7')
      await tap('foldBrush')
    }
    if (tool === 'stamp') {
      await page.touchscreen.tap(120, 398)
      await expect(page.locator('#location')).toContainText('已取样')
      expect((await p.state()).undo).toBe(before.editor.undo.length)
    }
    await dispatch('touchStart', [[tool === 'stamp' ? 226 : 101, 389]])
    if (tool === 'raise') {
      await page.waitForTimeout(453)
      const f = await inspect()
      expect(f[0]).toBe(true)
      expect(f[1]).toBe(true)
      expect(f[2]).toBeLessThan(-0.06)
      pressure = f[2]
      expect(f[3]).toBeGreaterThan(0)
    }
    if (tool !== 'stamp') await dispatch('touchMove', [[154, 396]])
    await dispatch('touchMove', [[274, 420]])
    await dispatch('touchEnd')
    const after = await p.world()
    expect(after.editor.undo.length, toolNames[tool]).toBe(before.editor.undo.length + 1)
    const edit = after.editor.undo.at(-1)!
    expect(edit.label).toBe(toolNames[tool])
    expect(edit.cells!.length).toBeGreaterThan(2)
    if (tool === 'raise') {
      await page.waitForFunction(() => !window.tide.expedition().bed, undefined, { timeout: 7000 })
      const settled = await inspect()
      expect(settled).toEqual([false, false, 0, 0])
      expect(geometry((await p.world()).ground) === geometry(after.ground)).toBe(true)
      expect(geometry(after.ground) !== geometry(first.ground)).toBe(true)
      const columns = Array.from(new Set(edit.cells!.map((c) => c.i % 97))).sort((a, b) => a - b)
      expect(columns.length).toBeGreaterThan(20)
      expect(columns.at(-1)! - columns[0] + 1).toBe(columns.length)
    }
    if (tool === 'stamp') {
      await page.evaluate(() => {
        const drop = (event: MouseEvent) => {
          if (event.isTrusted && (event.target as Element).closest('.history')) {
            event.stopImmediatePropagation()
            document.removeEventListener('click', drop, true)
          }
        }
        document.addEventListener('click', drop, true)
      })
    }
    await checkHistory('undo', before.editor.undo.length, tool)
    expect(geometry((await p.world()).ground) === geometry(before.ground), `${tool} undo`).toBe(true)
    await checkHistory('redo', after.editor.undo.length, tool)
    expect(geometry((await p.world()).ground) === geometry(after.ground), `${tool} redo`).toBe(true)
    console.log(toolNames[tool], edit.cells!.length, 'cells')
  }
  const after = await p.world()
  const btn = (await p.button('undo').boundingBox())!
  const touch = [btn.x + btn.width / 2, btn.y + btn.height / 2]
  await dispatch('touchStart', [touch])
  await dispatch('touchCancel')
  await dispatch('touchStart', [touch])
  await dispatch('touchMove', [[touch[0] + 80, touch[1] + 84]])
  await dispatch('touchEnd')
  await page.waitForTimeout(720)
  expect((await p.state()).undo).toBe(brushes.length)
  expect(geometry((await p.world()).ground) === geometry(after.ground)).toBe(true)
  await page.setViewportSize({ width: 680, height: 352 })
  await tap('foldBrush')
  await p.noOverflow()
  await tap('save')
  await page.reload()
  await p.ready()
  await tap('resume')
  const restored = await p.world()
  expect(geometry(restored.ground) === geometry(after.ground)).toBe(true)
  expect(restored.editor.undo.length).toBe(brushes.length)
  console.log('指尖位移', pressure, '撤销重做与重载', restored.editor.undo.length)
})

test('风暴深夜失血、雨丝与落地溅水，包扎后暗角恢复，控件保持可用', async ({ page, pilot: p }) => {
  const tap = (act: string) => p.button(act).tap()
  const w = makeWorld('survival', 45839)
  w.lesson = 5
  w.clock = 1320
  w.weather = 3
  w.player.stats.hp = 26
  w.player.stats.wound = 28
  await page.evaluate(([key, raw]) => localStorage.setItem(key, raw), [`${prefix}1`, JSON.stringify(w)])
  await page.reload()
  await p.ready()
  await tap('slots')
  await tap('load:1')
  await page.waitForFunction(() => {
    const f = window.tide.expedition()
    return f.night > 0.65 && f.wet > 1 && f.rings > 0 && f.drops > 0 && f.spray > 0
  })
  const opacity = () => page.locator('#danger').evaluate((el) => Number(getComputedStyle(el).opacity))
  await expect(page.locator('#weather-note')).toContainText('失血危险')
  await p.noOverflow()
  await expect.poll(opacity).toBeGreaterThan(0.71)
  const danger = await opacity()
  expect(danger).toBeGreaterThan(0.71)
  await p.snap('35-storm')
  const f = await page.evaluate(() => window.tide.expedition())
  console.log('夜间', f.night, '湿润', f.wet, '雨丝/水环/水滴', f.drops, f.rings, f.spray)
  // The fixed hand button and the contextual target are separate touch targets.
  // Capture rect, paint order and node identity in a single frame.
  const checks = await page.evaluate(async () => {
    const selectors = [
      '.minimap',
      '.belt [data-act=bag]',
      '#context [data-act=use]',
      '.actions [data-act=use]',
      '.actions [data-act=dodge]',
      '.actions [data-act=attack]',
      '.top-world [data-act=pause]',
    ]
    const last = new Map<string, Element>()
    const replaced: string[] = [],
      hidden: string[] = []
    for (let i = 0; i < 46; i++) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      for (const selector of selectors) {
        const node = document.querySelector(selector)
        if (!node) {
          hidden.push(`${i} ${selector} missing`)
          continue
        }
        if (last.has(selector) && last.get(selector) !== node) replaced.push(selector)
        last.set(selector, node)
        const r = node.getBoundingClientRect()
        const front = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        if (r.width < 39 || r.height < 39 || !node.contains(front))
          hidden.push(
            `${i} ${selector} ${r.width}x${r.height} behind ${front?.tagName}.${front?.className}`,
          )
      }
    }
    return { hidden: [...new Set(hidden)].slice(0, 6), replaced }
  })
  console.log('46帧命中检测', checks)
  expect(checks.hidden).toEqual([])
  expect(checks.replaced).toEqual([])
  for (const selector of ['.actions [data-act=use]', '#context [data-act=use]']) {
    await page.locator(selector).tap()
    await expect(page.locator('#panelTitle')).toBeVisible()
    await tap('back')
    await p.menu('')
  }
  await tap('bag')
  await tap('choose:wrap')
  await tap('eat:wrap')
  await p.clear()
  await expect.poll(opacity).toBeLessThan(danger - 0.06)
  const health = (await p.world()).player.stats
  const healed = await opacity()
  expect(health.hp).toBeGreaterThan(32)
  expect(health.wound).toBe(0)
  expect(healed).toBeLessThan(danger - 0.06)
  await expect(page.locator('#weather-note')).toContainText('风暴')
  console.log('包扎前后遮罩', danger, healed)
  await page.setViewportSize({ width: 740, height: 360 })
  await p.noOverflow()
  await tap('map')
  await p.noOverflow()
  await tap('atlas')
  await p.noOverflow()
})
