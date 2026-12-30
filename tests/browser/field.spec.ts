import { test, expect, slowHost } from './pilot'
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
  test.setTimeout(slowHost ? 900000 : 169000)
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
  // Let the brush make provisional changes before cancelling. Also reproduce
  // a late second finger. Neither should commit an isolated dot to the world.
  const hold = async (at: number[]) => {
    const revision = (await p.world()).ground.revision
    await dispatch('touchStart', [at])
    await page.waitForFunction((revision) => window.tide.world()!.ground.revision > revision, revision, {
      timeout: slowHost ? 60000 : 7000,
    })
    const held = await p.world()
    expect(geometry(held.ground) !== geometry(first.ground), '按住期间形变').toBe(true)
  }
  await hold([150, 405])
  await dispatch('touchCancel')
  expect(geometry((await p.world()).ground) === geometry(first.ground), '取消长按').toBe(true)
  expect((await p.state()).undo).toBe(0)
  await hold([122, 309])
  await dispatch('touchStart', [
    [122, 309],
    [241, 311],
  ])
  await dispatch('touchMove', [
    [95, 309],
    [270, 311],
  ])
  await dispatch('touchEnd')
  expect(geometry((await p.world()).ground) === geometry(first.ground), '长按后转双指').toBe(true)
  expect((await p.state()).undo).toBe(0)
  await dispatch('touchStart', [[150, 405]])
  await dispatch('touchCancel')
  await dispatch('touchStart', [
    [122, 309],
    [241, 311],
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
      await page.waitForFunction(() => !window.tide.expedition().bed, undefined, {
        timeout: slowHost ? 90000 : 7000,
      })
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

test('松手立即俯瞰时清除弹性凹痕，保留实际笔迹和撤销', async ({ page, pilot: p }) => {
  test.setTimeout(slowHost ? 190000 : 65000)
  await p.newGame('creative')
  const tap = (key: string) => p.button(key).tap()
  await tap('tool:raise')
  await tap('foldBrush')
  const first = geometry((await p.world()).ground)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ id: 3, x: 150, y: 405, force: 0.85 }],
  })
  await page.waitForFunction(() => {
    const e = window.tide.expedition()
    return e.stroke && Math.min(...e.displacement!) < -0.09 && window.tide.world()!.ground.revision > 0
  })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await p.press('z')
  await page.locator('#ui[data-lens=high]').waitFor()
  await p.frames(6)
  const cleared = await page.evaluate(() => window.tide.terrainDelta())
  console.log('松手后的全岛高度对照', cleared)
  expect(cleared.live).toBe(false)
  expect(cleared.offset).toBe(0)
  const edited = geometry((await p.world()).ground)
  expect(edited === first).toBe(false)
  await tap('land')
  await p.frames(6)
  expect((await page.evaluate(() => window.tide.terrainDelta())).offset).toBe(0)
  expect(geometry((await p.world()).ground) === edited).toBe(true)
  await tap('undo')
  await p.frames(6)
  expect(geometry((await p.world()).ground) === first).toBe(true)
  expect((await page.evaluate(() => window.tide.terrainDelta())).offset).toBe(0)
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

test('塑形、海平面与撤销会刷新海岸线，读图时转屏不丢地图', async ({ page, pilot: p }) => {
  const tap = (act: string) => p.button(act).tap()
  await tap('new:creative')
  await page.locator('[data-field=seed]').fill('842719')
  await tap('create')
  await p.menu('')
  // Capture the actual source layer, separate from newly discovered pins.
  type Layer = HTMLCanvasElement & { paper?: HTMLCanvasElement }
  await page.evaluate(() => {
    const proto = CanvasRenderingContext2D.prototype
    proto.drawImage = new Proxy(proto.drawImage, {
      apply(target, ctx: CanvasRenderingContext2D, args) {
        const src = args[0]
        if (
          ctx.canvas.hasAttribute('data-chart') &&
          src instanceof HTMLCanvasElement &&
          src.width === 480 &&
          src.height === 480
        )
          (ctx.canvas as Layer).paper = src
        return Reflect.apply(target, ctx, args)
      },
    })
  })
  const readPlate = async (paper = false) => {
    const canvas = page.locator('.panel canvas[data-chart]')
    await expect(canvas).toHaveAttribute('data-relief', 'full')
    const print = await canvas.evaluate((sheet: Layer, base) => {
      const c = base ? sheet.paper! : sheet
      const ctx = c.getContext('2d')!
      const data = ctx.getImageData(0, 0, c.width, c.height).data
      let n = 0,
        painted = 0
      for (let i = 0; i < data.length; i += 4) {
        n = (Math.imul(n, 31) + data[i] * 65536 + data[i + 1] * 256 + data[i + 2]) >>> 0
        if (data[i + 3] === 255) painted++
      }
      return [n, painted / (c.width * c.height)]
    }, paper)
    expect(print[1]).toBeGreaterThan(0.99)
    return print[0]
  }
  const coast = async (paper = false) => {
    await tap('map')
    const print = await readPlate(paper)
    await tap('back')
    return print
  }
  const raw = await coast()
  await tap('tool:raise')
  await tap('foldBrush')
  await page.touchscreen.tap(136, 406)
  const ink = await coast()
  const terrain = await coast(true)
  const saved = geometry((await p.world()).ground)
  const known = (await p.world()).known.length
  expect(ink).not.toEqual(raw)
  await tap('undo')
  expect(await coast()).toEqual(raw)
  await tap('redo')
  expect(await coast()).toEqual(ink)
  await tap('world')
  await page.locator('.panel [data-range=sea]').fill('1.25')
  await tap('back')
  await expect.poll(async () => (await p.world()).ground.sea).toBe(1.25)
  const flooded = await coast()
  expect(flooded).not.toEqual(ink)
  await tap('undo')
  expect(await coast()).toEqual(ink)
  await tap('toggleWalk')
  await tap('map')
  // Exploration adds live bearings, player position and direction. Keep
  // the same chart open while the viewport changes to isolate rotation.
  const compass = await readPlate()
  expect(compass).not.toEqual(ink)
  expect(await readPlate(true)).toEqual(terrain)
  await page.setViewportSize({ width: 844, height: 390 })
  await p.frames(10)
  await p.noOverflow()
  await expect(page.locator('.panel canvas[data-chart]')).toBeVisible()
  expect(await readPlate()).toEqual(compass)
  await tap('back')
  await tap('toggleWalk')
  expect(geometry((await p.world()).ground) === saved).toBe(true)
  expect(await coast(true)).toEqual(terrain)
  console.log('切换探索时已知地点数', known, (await p.world()).known.length, '地形图层', terrain)
})

test('窄屏工具栏逐组点开所有笔刷并能从末组回到开头', async ({ page, pilot: p }) => {
  await p.newGame('creative')
  for (const [width, height] of [
    [320, 568],
    [360, 740],
    [393, 681],
    [568, 320],
    [754, 296],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await p.frames(8)
    const more = p.button('brushMore')
    const names = new Set<string>()
    let turns = 0
    const count = async () => {
      const area = await page.evaluate(() => {
        const el = document.querySelector('.pencils')!
        const box = el.getBoundingClientRect()
        const all = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).filter((b) => {
          const r = b.getBoundingClientRect()
          return (
            r.left >= box.left - 1 &&
            r.right <= box.right + 1 &&
            b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          )
        })
        return {
          names: all.map((b) => b.dataset.act!),
          min: Math.min(...all.map((b) => Math.min(b.offsetWidth, b.offsetHeight))),
          pos: el.scrollLeft,
        }
      })
      expect(area.min).toBeGreaterThanOrEqual(44)
      for (const id of area.names) names.add(id)
      return area.pos
    }
    await count()
    if (await more.isVisible()) {
      const rect = await more.boundingBox()
      expect(Math.min(rect!.width, rect!.height)).toBeGreaterThanOrEqual(44)
      while ((await more.getAttribute('aria-label')) !== '回到第一组工具' && turns++ < 6) {
        await more.tap()
        await page.waitForTimeout(555)
        await count()
      }
      await expect(more).toHaveAttribute('aria-label', '回到第一组工具')
      await more.tap()
      await page.waitForTimeout(602)
      expect(await count()).toBeLessThanOrEqual(1)
    }
    expect(Array.from(names), String(width)).toEqual(
      ['orbit', 'select', ...brushes].map((k) => `tool:${k}`),
    )
    console.log('笔刷栏', width, height, names.size, turns)
  }
})
