import { expect, slowHost, test } from './pilot'
import { tapHud, PhonePilot } from './phone-pilot'
import { dist } from '../../src/core/math'
import { extent } from '../../src/game/terrain'
import { explored, unlocked } from '../../src/game/voyage'
test.use({
  viewport: { width: 393, height: 681 },
  deviceScaleFactor: 2.75,
  hasTouch: true,
  isMobile: true,
  trace: 'off',
})

test('摇杆松手后立即切手记与腰带，浏览器漏发点击时仍执行一次，滑走则取消', async ({ page, pilot: p }) => {
  test.setTimeout(120000)
  const finger = new PhonePilot(page)
  await finger.instrument()
  await finger.click('settings')
  await page.locator('label:has(input[data-toggle=reduced])').tap()
  await finger.clear()
  await finger.newGame('survival', 472046)
  await finger.tutorial()
  await page.evaluate(() => {
    const belt = (ev: Event) => (ev.target as Element)?.closest?.<HTMLButtonElement>('.belt-item')
    // Suppress only browser-generated clicks, never our pointer release.
    window.addEventListener(
      'click',
      (e) => {
        if (belt(e) && document.body.dataset.suppress && e.isTrusted) e.stopImmediatePropagation()
      },
      true,
    )
    document.addEventListener('click', (e) => {
      const b = belt(e)
      if (b) document.body.dataset.picks = `${(document.body.dataset.picks || '') + b.dataset.act},`
    })
  })
  const checks = [
    ['book', 'book'],
    ['bag', 'bag'],
    ['craft', 'craft'],
    ['map', 'map'],
    ['buildMenu', 'build'],
    ['rest', 'rest'],
    ['log', 'log'],
  ]
  let picks = ''
  for (const [key, screen] of checks) {
    await finger.press('s')
    await page.locator(`.belt-item[data-act="${key}"]`).tap()
    picks += `${key},`
    await expect.poll(async () => (await p.state()).screen, { timeout: 3000 }).toBe(screen)
    await expect(finger.button('back')).toBeVisible()
    await finger.clear()
    await p.frames(2)
    expect(await page.evaluate(() => document.body.dataset.picks)).toBe(picks)
    if (key === 'book')
      await page.evaluate(() => {
        document.body.dataset.suppress = '1'
      })
  }
  // The minimap and belt map share an action, but they are separate targets.
  await finger.press('s')
  await page.locator('.minimap').tap()
  await p.menu('map')
  await finger.clear()
  // A real compatibility click can fall through to "atlas" after the
  // minimap has opened the local map. It must not trigger a second action.
  await page.evaluate(() => {
    delete document.body.dataset.suppress
  })
  await finger.click('map')
  await p.frames(5)
  expect((await p.state()).screen).toBe('map')
  await finger.click('tab:1')
  await p.menu('map')
  await finger.clear()
  const session = await page.context().newCDPSession(page)
  const r = await finger.button('book').boundingBox()
  const pt = { x: r!.x + r!.width / 2, y: r!.y + r!.height / 2, id: 2 }
  for (const type of ['touchEnd', 'touchCancel'] as const) {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] })
    if (type === 'touchEnd') {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ ...pt, y: pt.y - 39 }],
      })
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt] })
    }
    await session.send('Input.dispatchTouchEvent', { type, touchPoints: [] })
  }
  await p.frames(3)
  expect((await p.state()).screen).toBe('')
  expect(await page.evaluate(() => document.body.dataset.picks)).toBe(picks)
  await session.detach()
})

test('手机新生存档，仅触屏采集、制斧、战斗、解锁下一岛与刷新后重航', async ({ pilot: p, page }) => {
  test.setTimeout(slowHost ? 770000 : 220000)
  const tap = (act: string) => p.button(act).tap()
  await tap('new:survival')
  await page.locator('[data-field=seed]').fill('842719')
  await tap('create')
  for (const action of [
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
    'map',
    'atlas',
  ])
    await tap(action)
  expect((await p.world()).player.bag.wood).toBeGreaterThan(0)
  await expect(p.button('inspect:2')).toHaveClass(/locked/)
  await tap('inspect:2')
  await expect(p.button('sail:2')).toBeDisabled()
  await tap('back')
  const sail = async (id: number) => {
    await tap(`inspect:${id}`)
    await tap(`sail:${id}`)
    await page.waitForFunction(
      (n) => window.tide.expedition().chart === n && !window.tide.expedition().crossing,
      id,
    )
    await p.frames()
    expect((await p.world()).atlas.current).toBe(id)
  }
  await sail(1)
  let attacks = 0
  async function fight() {
    // Preserve the same 575-frame combat window on both runners. Polling
    // more often must not cut it to 115 frames on a fast desktop.
    const interval = slowHost ? 1 : 5
    for (let frame = 0; frame < 575; frame += interval) {
      const state = await p.state()
      if (!state.threat) return
      if (state.screen) {
        await tap('back')
        continue
      }
      const foe = await page.evaluate(() => window.tide.world()!.enemies.find((e) => e.hp > 0))
      if (!foe) return
      if (!state.player!.cool && dist(foe, state.player!) < 1.97) {
        await tapHud(p, 'attack')
        attacks++
      }
      await p.frames(interval)
    }
    const final = await p.state()
    if (final.threat) throw Error(`未能脱离战斗，攻击 ${attacks} 次，生命 ${final.player?.stats.hp}`)
  }
  for (let j = 0; j < 3; j++) {
    if (j === 2) {
      // The buoy is reachable without combat. First take the side trip to
      // the crab's nest via the island map so this run always tests touch combat.
      const enemy = (await p.world()).enemies[0]
      await tap('map')
      const chart = page.locator('[data-chart]')
      const position = await chart.evaluate(
        (el, { x, z, span }) => ({
          x: el.clientLeft + (x / span + 0.5) * el.clientWidth,
          y: el.clientTop + (z / span + 0.5) * el.clientHeight,
        }),
        { x: enemy.nest.x, z: enemy.nest.z, span: 2 * extent },
      )
      await chart.tap({ position })
      await p.menu('')
      await page.waitForFunction(() => window.tide.state().threat, undefined, { timeout: 25000 })
      await fight()
      expect((await p.world()).enemies[0].hp).toBeLessThan(enemy.hp)
      expect(attacks).toBeGreaterThan(0)
    }
    for (let attempts = 0; attempts < 6; attempts++) {
      await fight()
      if ((await p.state()).screen === 'interact') break
      await tap('map')
      await tap(`travel:target-${j}`)
      await p.walk()
      await p.frames(4)
    }
    await p.menu('interact')
    await tap(`survey:target-${j}`)
    expect((await p.world()).atlas.steps[1]).toBe(j + 1)
  }
  await p.menu('landfall')
  const w = await p.world()
  expect(unlocked(w, 2)).toBe(true)
  expect(unlocked(w, 3)).toBe(false)
  expect(explored(w, 1)).toBe(75)
  await p.snap('36-touch-checkpoint')
  await tap('back')
  await tap('pause')
  await tap('save')
  await page.reload()
  await p.ready()
  await tap('resume')
  await tap('atlas')
  await expect(p.button('inspect:2')).not.toHaveClass(/locked/)
  await expect(p.button('inspect:3')).toHaveClass(/locked/)
  await sail(2)
  await p.noOverflow()
  await p.snap('37-touch-delta')
  const v = await p.world()
  expect(v.atlas.visited).toEqual([0, 1, 2])
  expect(explored(v, 1)).toBe(75)
  expect(attacks).toBeGreaterThan(0)
  console.log('触摸出航与恢复', v.atlas.visited, '攻击', attacks, '生命', v.player.stats.hp)
})

test('换页后迟到的兼容点击不会打开航图，后续触摸、鼠标和键盘仍可打开', async ({ page, pilot: p }) => {
  test.setTimeout(slowHost ? 190000 : 82000)
  await page.setViewportSize({ width: 360, height: 623 })
  await p.newGame()
  await p.click('skip')
  const openMap = async () => {
    // Keep the browser's trusted release. Hold back only its compatibility
    // click so we can replay a delayed WebKit click with a different ID.
    await page.evaluate(() => {
      const tap = document.querySelector<HTMLElement>('.minimap')!
      const hold = (e: MouseEvent) => {
        if (e.isTrusted && e.detail) e.stopImmediatePropagation()
      }
      const remember = (e: PointerEvent) => {
        tap.dataset.contact = JSON.stringify({
          x: e.clientX,
          y: e.clientY,
          id: e.pointerId,
          at: performance.now(),
        })
        window.addEventListener('click', hold, true)
        window.addEventListener('pointerdown', () => window.removeEventListener('click', hold, true), {
          once: true,
          capture: true,
        })
      }
      tap.addEventListener('pointerup', remember, { once: true, capture: true })
    })
    await page.locator('.minimap').tap()
    await p.menu('map')
  }
  await openMap()
  await page.waitForTimeout(1510)
  const replay = await p.button('atlas').evaluate((el) => {
    const raw = document.querySelector<HTMLElement>('.minimap')!.dataset.contact!
    const { x, y, id, at } = JSON.parse(raw)
    let skip = false
    const check = () => {
      skip = true
    }
    window.addEventListener('click', check, { once: true })
    el.dispatchEvent(
      new PointerEvent('click', {
        detail: 1,
        pointerType: 'touch',
        pointerId: id + 1,
        clientX: x,
        clientY: y,
        cancelable: true,
        bubbles: true,
      }),
    )
    window.removeEventListener('click', check)
    return {
      elapsed: Math.round(performance.now() - at),
      allowed: skip,
      screen: window.tide.state().screen,
    }
  })
  console.log('retargeted', replay)
  expect(replay.elapsed).toBeGreaterThanOrEqual(1480)
  expect(replay.screen).toBe('map')
  expect(replay.allowed).toBe(false)
  await p.button('atlas').tap()
  await p.menu('atlas')
  await p.clear()
  for (const via of ['mouse', 'keyboard', 'touch'] as const) {
    await openMap()
    const next = p.button('atlas')
    if (via === 'mouse') await next.click()
    else if (via === 'keyboard') await next.press('Enter')
    else await next.tap()
    await p.menu('atlas')
    await p.clear()
  }
})
