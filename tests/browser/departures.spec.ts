import { test, expect } from './pilot'
declare global {
  interface Window {
    readonly soundClock: number
    pressLog: { haptics: (number | number[])[]; clock: number[]; scale: number[][]; duet: number[] }
  }
}
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })

test('按钮换页后的两次回弹、双脉冲、触感和独立关闭', async ({ page, pilot: p }) => {
  // Only the initial timing checks use a controlled clock. These should
  // request the echo at precisely 126 ms even on a busy test host.
  const start = Date.now()
  await page.clock.install({ time: new Date(start) })
  await page.addInitScript(() => {
    const log: Window['pressLog'] = { haptics: [], clock: [], scale: [], duet: [] }
    window.pressLog = log
    // This is an API spy only. A browser cannot verify the phone's motor.
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: (pattern: number | number[]) => {
        log.clock.push(performance.now())
        log.haptics.push(pattern)
        return true
      },
    })
    Element.prototype.animate = new Proxy(Element.prototype.animate, {
      apply(target, el, args) {
        if (Array.isArray(args[0]) && args[0].length === 6 && args[0].every((f) => f.scale)) {
          log.scale.push(args[0].map((f) => Number(f.scale.split(' ')[1])))
        }
        return Reflect.apply(target, el, args)
      },
    })
    const callback = AudioContext.prototype.createOscillator
    let observed: AudioContext | undefined
    AudioContext.prototype.createOscillator = function () {
      observed = this
      return callback.call(this)
    }
    Object.defineProperty(window, 'soundClock', {
      get: () => (observed?.state === 'running' ? observed.currentTime : -1),
    })
    const sweeps = new WeakMap<AudioParam, number[]>()
    // We want the spring's four-point pitch envelope, not the score or the wind.
    AudioParam.prototype.exponentialRampToValueAtTime = new Proxy(
      AudioParam.prototype.exponentialRampToValueAtTime,
      {
        apply(target, self: AudioParam, args) {
          const a = sweeps.get(self) ?? []
          a.push(args[1])
          if (a.length === 4 && Math.abs(a[1] - a[0] - 0.04) < 1e-5 && Math.abs(a[2] - a[1] - 0.036) < 1e-5)
            log.duet.push(a[0])
          if (a.length < 5) sweeps.set(self, a)
          else a.shift()
          return Reflect.apply(target, self, args)
        },
      },
    )
  })
  await page.reload()
  await p.ready()
  const read = () => page.evaluate(() => window.pressLog)
  const tap = (a: string) => p.button(a).tap()
  const launch = await p.button('new:survival').boundingBox()
  if (!launch) throw new Error('Missing survival control')
  await page.clock.pauseAt(new Date(start + 60000))
  await page.touchscreen.tap(launch.x + launch.width / 2, launch.y + launch.height / 2)
  await page.clock.runFor(125)
  expect((await read()).haptics).toEqual([12])
  await page.clock.runFor(1)
  const a = await read()
  expect(a.haptics).toEqual([12, 8])
  expect(a.clock[1] - a.clock[0]).toBe(126)
  // A view taking 100 ms to open still leaves a short gap after the first
  // task. At 160 ms, cancel the echo instead of replaying a stale pair.
  const select = (k: number) => p.button(`tide:${k}`).evaluate((el) => (el as HTMLElement).click())
  await select(0)
  await page.clock.fastForward(100)
  await page.clock.runFor(79)
  expect((await read()).haptics).toEqual([12, 8, 12])
  await page.clock.runFor(1)
  const delayed = await read()
  expect(delayed.haptics).toEqual([12, 8, 12, 8])
  expect(delayed.clock[3] - delayed.clock[2]).toBe(180)
  await select(1)
  await page.clock.fastForward(160)
  await page.clock.runFor(230)
  expect((await read()).haptics).toEqual([12, 8, 12, 8, 12])
  await page.clock.resume()
  expect(a.duet).toHaveLength(2)
  expect(a.duet[1] - a.duet[0]).toBeCloseTo(0.132)
  expect(a.scale).toHaveLength(1)
  await tap('tide:2')
  await expect(p.button('tide:2')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('[data-field=seed]').fill('842719')
  await tap('create')
  await p.land()
  expect((await p.world()).passage.level).toBe(2)
  await tap('skip')
  await tap('bag')
  // The fast-repeat gate uses the audio device clock. It can stall while
  // layout and the browser clock have already advanced on a loaded host.
  await page.waitForFunction(() => window.soundClock >= 0)
  const opened = await page.evaluate(() => window.soundClock)
  await page.waitForFunction((t) => window.soundClock - t >= 0.23, opened)
  const before = await read()
  await tap('choose:water')
  const b = await read()
  expect(b.haptics.at(-1)).toBe(7)
  expect(b.duet.length).toBe(before.duet.length + 2)
  expect(b.duet.at(-1)! - b.duet.at(-2)!).toBeCloseTo(0.096)
  expect(b.scale).toHaveLength(before.scale.length + 1)
  const r = b.scale.at(-1)!
  expect(r[0]).toBeLessThan(1)
  expect(r[1]).toBeGreaterThan(1)
  expect(r[2]).toBeLessThan(1)
  expect(r[3]).toBeGreaterThan(1)
  expect(r[3]).toBeLessThan(r[1])
  expect(r[5]).toBe(1)
  await tap('pinItem:water')
  await tap('weightSort')
  await tap('tab:6')
  await expect(page.locator('.inventory-grid button')).toHaveCount(1)
  await expect(p.button('choose:water')).toBeVisible()
  await tap('back')
  await tap('pause')
  await tap('save')
  await page.reload()
  await p.ready()
  await tap('resume')
  const w = await p.world()
  expect(w.passage).toMatchObject({ pinned: ['water'], byWeight: true, level: 2 })
  await tap('pause')
  await tap('settings')
  for (const k of ['reduced', 'haptic', 'muted']) {
    await page.locator(`.toggle:has([data-toggle="${k}"])>span`).tap()
    expect(await page.locator(`[data-toggle="${k}"]`).isChecked()).toBe(k !== 'haptic')
  }
  await tap('back')
  await tap('back')
  const old = await read()
  await tap('bag')
  await tap('choose:water')
  await tap('tab:6')
  expect(await read()).toEqual(old)
  await expect(p.button('choose:water')).toBeVisible()
})

test('水线、船桨、全岛视角和回落后的地形记录', async ({ page, pilot: p }) => {
  const tap = (key: string) => p.button(key).tap()
  await tap('new:survival')
  await page.locator('[data-field=seed]').fill('842719')
  await tap('create')
  await page.waitForFunction(() => window.tide.expedition().lens === 'intro')
  await p.snap('40-prism')
  await page.waitForFunction(() => !window.tide.expedition().lens, undefined, { timeout: 20000 })
  await tap('skip')
  await tap('map')
  await tap('overview')
  await page.waitForFunction(() => window.tide.expedition().lens === 'high')
  await tap('cube')
  await page.waitForFunction(() => Math.abs(window.tide.expedition().cube - 1) < 0.01)
  const cube = () => page.evaluate(() => window.tide.expedition().cube)
  const dev = await page.context().newCDPSession(page)
  await dev.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 190, y: 420 }] })
  await page.waitForFunction(() => window.tide.expedition().cube < 0.9)
  expect(await cube()).toBeGreaterThan(0.7)
  await dev.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForFunction(() => window.tide.expedition().cube > 1.015)
  await page.waitForTimeout(1200)
  expect(await cube()).toBeCloseTo(1, 1)
  await dev.detach()
  await tap('land')
  await tap('run')
  await expect(p.button('run')).toHaveAttribute('aria-pressed', 'true')
  await tap('run')
  await tap('map')
  await tap('atlas')
  await expect(page.locator('.fog-bank').first()).toBeVisible()
  await expect(page.locator('.isle:not(.locked) canvas[data-relief="full"]')).toHaveCount(2)
  await expect(page.locator('.isle.locked canvas[data-relief]')).toHaveCount(0)
  await expect(page.locator('.sea-pin canvas')).toHaveCount(2)
  await p.snap('41-fog')
  await tap('plot:1')
  const w = await p.world()
  await tap('swim:1')
  await page.waitForFunction(
    () =>
      window.tide.state().destination === 'swim-1' &&
      document.querySelector('#stride')?.textContent?.includes('游泳'),
  )
  await expect(page.locator('#clock')).toContainText('泊舟近海')
  await p.snap('42-shoal')
  await page.waitForFunction(
    () => window.tide.expedition().chart === 1 && !window.tide.expedition().crossing,
    undefined,
    { timeout: 27000 },
  )
  const a = await p.world()
  expect(a.passage.stamina).toBeLessThan(w.passage.stamina)
  expect(a.player.stats.temp).toBeLessThan(w.player.stats.temp)
  expect(a.atlas.visited).toContain(1)
  expect(a.atlas.homeZones).toEqual([0])
  expect(a.rescueCount).toBe(0)
  await expect(page.locator('#stride')).toContainText('步行', { timeout: 12000 })
  await tap('map')
  await tap('atlas')
  await tap('sail:0')
  await page.waitForFunction(() => window.tide.expedition().rowing)
  await p.snap('43-skiff')
  await page.waitForFunction(
    () => window.tide.expedition().chart === 0 && !window.tide.expedition().crossing,
    undefined,
    { timeout: 20000 },
  )
  const end = await p.world()
  expect(end.ground.height).toEqual(w.ground.height)
  expect(end.atlas.visited).toEqual(a.atlas.visited)
  expect(end.rescueCount).toBe(0)
})

test('直接点营地工位，再下水采青口，存档保留库存和体温', async ({ page, pilot: p }) => {
  const tap = (act: string) => p.button(act).tap()
  await p.newGame()
  await tap('skip')
  const w = await p.world()
  const bench = w.objects.find((o) => o.kind === 'bench')!
  const reef = w.objects.find((o) => o.kind === 'musselBed')!
  const hit = async (id: string) => {
    await p.frames(20)
    // World projection and picking are read-only, all actual input is touch.
    const xy = await page.evaluate((id) => {
      for (const h of [0.53, 0.35, 0.8, 0.12, -0.24, -0.52, -0.82, -1.08, -1.29]) {
        const c = window.tide.id(id, h)
        if (!c) break
        for (const dx of [0, 5, -5, 11, -11])
          for (const dy of [0, 4, -4]) {
            const x = Math.round(c.x + dx),
              y = Math.round(c.y + dy)
            if (document.elementFromPoint(x, y)?.id === 'sea' && window.tide.pick(x, y) === id)
              return { x, y }
          }
      }
    }, id)
    expect(xy, id).toBeTruthy()
    await page.touchscreen.tap(xy!.x, xy!.y)
  }
  await hit(bench.id)
  await p.menu('craft')
  await p.noOverflow()
  await tap('back')
  // Walk from the bench to the beach, then wade out past the jetty.
  for (let i = 0; i < 3; i++) {
    await p.frames(28)
    await page.touchscreen.tap(111, 574)
    await page.waitForFunction(() => !window.tide.state().path)
  }
  await p.frames(28)
  const sign = page.locator(`.sea-sign[data-act="travel:${reef.id}"]`)
  await expect(sign).toBeVisible()
  await p.snap('45-forage')
  const rect = await sign.boundingBox()
  expect(rect?.height).toBeGreaterThanOrEqual(44)
  expect(rect!.x).toBeGreaterThanOrEqual(0)
  expect(rect!.x + rect!.width).toBeLessThanOrEqual(390)
  await hit(reef.id)
  await p.menu('interact')
  await tap('back')
  await sign.tap()
  await p.menu('interact')
  await expect(p.button(`gather:${reef.id}`)).toBeEnabled()
  const start = await p.world()
  await tap(`gather:${reef.id}`)
  const a = await p.world()
  expect(a.clock - start.clock).toBeGreaterThanOrEqual(10)
  expect(a.passage.wet).toBeGreaterThan(0)
  expect(a.player.bag.mussel).toBe(3)
  expect(a.objects.find((o) => o.id === reef.id)!.stock).toBe(reef.stock - 1)
  await tap('bag')
  await tap('choose:mussel')
  await p.snap('44-pockets')
  await tap('back')
  await tap('pause')
  await tap('save')
  const b = await p.world()
  await page.reload()
  await p.ready()
  await tap('resume')
  await tap('pause')
  const c = await p.world()
  expect(c.player.bag.mussel).toBe(b.player.bag.mussel)
  expect(c.player.stats.temp).toBeCloseTo(b.player.stats.temp, 0)
  expect(c.objects.find((o) => o.id === reef.id)!.stock).toBe(reef.stock - 1)
  expect(c.rescueCount).toBe(0)
})

test('游向浮标时海产与航线标识避开角色头部、躯干和双脚', async ({ page, pilot: p }) => {
  await page.setViewportSize({ width: 393, height: 681 })
  const tap = (key: string) => p.button(key).tap()
  await p.newGame('survival', 607995)
  await tap('skip')
  await tap('map')
  await tap('atlas')
  await tap('plot:1')
  await tap('swim:1')
  const report = await page.evaluate(async () => {
    const out = { labeled: 0, swimming: 0, misses: 0, overlap: 0, crab: 0, buoy: 0 }
    const start = performance.now()
    while (!window.tide.expedition().crossing && performance.now() - start < 28000) {
      const signs = Array.from(document.querySelectorAll<HTMLElement>('.sea-sign'))
      if (signs.length) {
        out.labeled++
        if (document.querySelector('#stride')?.textContent?.includes('游泳')) out.swimming++
        const body = window.tide.swimmer()
        for (const el of signs) {
          const r = el.getBoundingClientRect()
          if (el.textContent?.includes('蟹礁')) out.crab++
          if (el.textContent?.includes('白沫浅湾')) out.buoy++
          if (!el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)))
            out.misses++
          for (const { x, y } of body)
            if (x > r.left - 3 && x < r.right + 3 && y > r.top - 3 && y < r.bottom + 3) out.overlap++
        }
      }
      await new Promise(requestAnimationFrame)
    }
    return out
  })
  console.log('海面控件逐帧检查', report)
  expect(report.labeled).toBeGreaterThan(8)
  expect(report.swimming).toBeGreaterThan(5)
  expect(report.crab).toBeGreaterThan(0)
  expect(report.buoy).toBeGreaterThan(0)
  expect(report.overlap).toBe(0)
  expect(report.misses).toBe(0)
  await page.waitForFunction(
    () => window.tide.expedition().chart === 1 && !window.tide.expedition().crossing,
  )
  await expect(page.locator('#stride')).toContainText('步行', { timeout: 7000 })
})

test('云中短暂切后台，抵岸先暂停，继续后游回干地并能划船返程', async ({ page, pilot: p }) => {
  const tap = (key: string) => p.button(key).tap()
  await p.newGame('survival', 842719)
  await tap('skip')
  const interrupted = async (to: number) => {
    await page.waitForFunction(() => !!document.querySelector('.cloud-pass'), undefined, { timeout: 27000 })
    const covered = await page.evaluate(() => {
      if (!document.querySelector('.cloud-pass')) return false
      window.dispatchEvent(new Event('pagehide'))
      window.dispatchEvent(new Event('pageshow'))
      return true
    })
    expect(covered).toBe(true)
    await page.waitForFunction(
      (to) => window.tide.expedition().chart === to && !window.tide.expedition().crossing,
      to,
    )
    await expect(page.locator('#panelTitle')).toHaveText('稍作休息')
    const w = await p.world()
    await p.frames(24)
    expect((await p.world()).clock).toEqual(w.clock)
    expect((await p.world()).player.stats).toEqual(w.player.stats)
    expect((await p.state()).playing).toBe(false)
    await tap('back')
    expect((await p.state()).playing).toBe(true)
  }
  for (const key of ['map', 'atlas', 'plot:1', 'swim:1']) await tap(key)
  await interrupted(1)
  await expect(page.locator('#stride')).toContainText('步行', { timeout: 12000 })
  for (const key of ['map', 'atlas', 'sail:0']) await tap(key)
  await interrupted(0)
  expect((await p.world()).rescueCount).toBe(0)
  expect((await p.world()).atlas.visited).toEqual([0, 1])
})

test('延迟的第二次触感不会追到下一步操作、切后台或长帧之后', async ({ page, pilot: p }) => {
  await p.button('new:survival').tap()
  await p.button('tide:0').waitFor()
  await page.waitForTimeout(270)
  // Dispatch the next event in the same task. A slow machine cannot insert a
  // timer between these two events. Only the last case simulates a long frame.
  const samples = await page.evaluate(async () => {
    const seen: number[] = []
    let policy = 'ok'
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: (ms: number) => {
        seen.push(ms)
        if (policy === 'throw') throw new Error('not allowed')
        return policy !== 'deny'
      },
    })
    const batches: number[][] = []
    for (const [i, state] of [
      'pointerdown',
      'keydown',
      'pagehide',
      'visibilitychange',
      'deny',
      'throw',
      'stall',
    ].entries()) {
      policy = state
      const id = i % 2 === 0 ? 0 : 2
      document.querySelector<HTMLButtonElement>(`[data-act="tide:${id}"]`)!.click()
      if (state === 'stall') {
        const until = performance.now() + 259
        while (performance.now() < until) {
          /* Render thread busy past the echo window. */
        }
      } else if (state === 'visibilitychange') document.dispatchEvent(new Event(state))
      else if (state === 'pointerdown' || state === 'keydown' || state === 'pagehide')
        window.dispatchEvent(new Event(state))
      await new Promise((ok) => setTimeout(ok, 265))
      if (state === 'pagehide') window.dispatchEvent(new Event('pageshow'))
      batches.push(seen.splice(0))
    }
    return batches
  })
  expect(samples).toEqual(Array.from({ length: 7 }, () => [12]))
  await expect(p.button('tide:0')).toHaveAttribute('aria-pressed', 'true')
})
