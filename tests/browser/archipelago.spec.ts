import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { charts, goalId, site } from '../../src/data/charts'
import { makeWorld } from '../../src/game/state'
import { explored, investigate, travel, unlocked } from '../../src/game/voyage'
import { prefix, Shelf } from '../../src/game/save'
import { test, expect, slowHost, type Pilot } from './pilot'

test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
  trace: 'off',
})
const press = (p: Pilot, act: string) => p.button(act).tap()
const readSlot = async (page: Page) =>
  page.evaluate(
    (key) => [`${key}1`, `${key}1.bak`, `${key}book`].map((k) => localStorage.getItem(k)),
    prefix,
  )
async function seed(page: Page, raw: Record<string, string>) {
  await page.evaluate((data) => {
    // Each Playwright test owns an isolated, ephemeral storage area.
    localStorage.clear()
    for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v)
  }, raw)
}
function partial() {
  const data: Record<string, string> = {}
  const db = new Shelf({
    getItem: (k) => data[k] ?? null,
    removeItem: (k) => {
      delete data[k]
    },
    setItem: (k, v) => {
      data[k] = v
    },
  })
  const w = makeWorld('survival', 37361)
  expect(travel(w, 1).ok).toBeTruthy()
  w.player.bag.wood = 1
  for (const [j, job] of charts[1].jobs.entries()) {
    Object.assign(w.player, site(charts[1], job.at))
    expect(investigate(w, goalId(j), job.test?.answer).ok).toBeTruthy()
  }
  expect(travel(w, 0).ok).toBeTruthy()
  expect(unlocked(w, 2)).toBe(true)
  expect(unlocked(w, 3)).toBe(false)
  db.write(1, w)
  db.register(w)
  return data
}
for (const existing of [false, true]) {
  test(`首次创造可直达 19 岛并独立回读 · ${existing ? '部分解锁' : '无生存存档'}`, async ({
    page,
    pilot: p,
  }) => {
    test.setTimeout(slowHost ? 1440000 : 360000)
    const start: Record<string, string> = existing ? partial() : {}
    const slot = existing ? 2 : 1
    for (const c of charts) {
      await seed(page, start)
      if (!c.id) {
        await page.reload()
        await p.ready()
      }
      await press(p, 'new:creative')
      expect(await page.locator('[data-field=chart] option:enabled').count()).toBe(charts.length)
      await expect(page.locator('[data-field=slot]')).toHaveValue(String(slot))
      // Keep slot 1 as the control, including the empty-slot condition.
      if (!existing) await page.locator('[data-field=slot]').selectOption('2')
      if (c.id === 18) {
        await press(p, 'atlas')
        expect(await page.locator('#dialogs .isle:not(.locked)').count()).toBe(charts.length)
        await p.frames(25)
        expect(
          await page
            .locator('.relief')
            .evaluateAll((els) => new Set(els.map((o) => (o as HTMLCanvasElement).toDataURL())).size),
        ).toBe(19)
        await p.noOverflow()
        if (existing) await p.snap('32-mobile-chart')
        await press(p, 'inspect:18')
        await press(p, 'chooseStart:18')
      } else {
        await page.locator('[data-field=chart]').selectOption(String(c.id))
        await press(p, 'create')
      }
      await p.menu('')
      await p.land()
      const w = await p.world()
      expect(w.atlas.current, c.name).toBe(c.id)
      expect(w.atlas.visited).toEqual([c.id])
      expect(explored(w, c.id)).toBe(0)
      expect(w.player.stats.hp).toBe(100)
      if (c.id !== 18) {
        await press(p, 'pause')
        await press(p, 'home')
      }
    }
    const before = [
      start[`${prefix}1`] ?? null,
      start[`${prefix}1.bak`] ?? null,
      start[`${prefix}book`] ?? null,
    ]
    expect(await readSlot(page)).toEqual(before)
    await press(p, 'toggleWalk')
    expect((await p.world()).editor.exploring).toBe(true)
    await p.frames(8)
    await p.noOverflow()
    if (existing) await p.snap('33-mobile-roam')
    await press(p, 'map')
    await press(p, 'travel:target-0')
    await p.walk()
    await p.menu('interact')
    const job = charts[18].jobs[0]
    await press(p, `survey:target-0${job.test ? `:${job.test.answer}` : ''}`)
    const first = await p.world()
    expect(first.atlas.steps[18]).toBe(1)
    expect(explored(first, 18)).toBeGreaterThan(0)
    await press(p, 'atlas')
    await press(p, 'inspect:13')
    const tracking = page.evaluate(() => {
      const frames: { island: number | undefined; opaque: number; layers: number; caption: string }[] = []
      return new Promise<typeof frames>((resolve) => {
        const until = performance.now() + 7500
        const observe = () => {
          const v = document.querySelector('.cloud-pass')
          const layer = v?.querySelector('div')
          if (v && layer)
            frames.push({
              island: window.tide.expedition().chart,
              opaque: Number(getComputedStyle(layer).opacity),
              layers: v.querySelectorAll('canvas').length,
              caption: v.querySelector('strong')?.textContent ?? '',
            })
          if ((!v && frames.length) || performance.now() > until) resolve(frames)
          else requestAnimationFrame(observe)
        }
        observe()
      })
    })
    await press(p, 'sail:13')
    await page.locator('.cloud-pass').waitFor()
    if (existing) {
      await expect(page.locator('.cloud-pass div')).toHaveCSS('opacity', '1', { timeout: 4000 })
      await p.snap('34-mobile-cloud')
    }
    await page.locator('.cloud-pass').waitFor({ state: 'detached' })
    const frames = await tracking
    const switchFrame = frames.findIndex((f) => f.island === 13)
    expect(switchFrame).toBeGreaterThan(0)
    expect(frames[switchFrame - 1].island).toBe(18)
    expect(frames[switchFrame].opaque).toBe(1)
    expect(frames.every((f) => f.layers === 2 && f.caption.includes(charts[13].name))).toBe(true)
    expect(frames.slice(switchFrame).every((f) => f.island === 13)).toBe(true)
    expect(frames.at(-1)!.opaque).toBeLessThan(0.3)
    console.log('云层转场', frames.length, '帧，切换帧', switchFrame, '遮挡率', frames[switchFrame].opaque)
    await p.frames(5)
    await expect(page.locator('#clock')).toContainText(charts[13].name)
    expect((await p.world()).atlas.visited).toEqual([18, 13])
    await page.reload()
    await p.ready()
    await press(p, 'resume')
    const w = await p.world()
    expect(w.atlas.current).toBe(13)
    expect(w.atlas.visited).toEqual([18, 13])
    expect(w.atlas.steps[18]).toBe(1)
    expect(w.atlas.steps[13]).toBe(0)
    expect(w.player.stats.hp).toBe(100)
    expect(explored(w, 18)).toEqual(explored(first, 18))
    await press(p, 'toggleWalk')
    await press(p, 'save')
    expect(await readSlot(page)).toEqual(before)
    if (existing) {
      await press(p, 'pause')
      await press(p, 'home')
      await press(p, 'slots')
      await press(p, 'load:1')
      const survival = await p.world()
      expect(survival.mode).toBe('survival')
      expect(survival.atlas.visited).toEqual([0, 1])
      expect(unlocked(survival, 2)).toBe(true)
      expect(unlocked(survival, 3)).toBe(false)
      await press(p, 'map')
      await press(p, 'atlas')
      await press(p, 'inspect:18')
      await expect(p.button('sail:18')).toBeDisabled()
    }
    console.log(
      existing ? '部分解锁' : '初始空档',
      '逐岛直达',
      charts.length,
      '旧气象所回读',
      explored(w, 18),
      '%',
    )
  })
}

test('原发布版生成的两个样本能读入、再保存、跨岛并读回', async ({ page, pilot: p }) => {
  const old = JSON.parse(readFileSync('tests/fixtures/legacy.json', 'utf8'))
  await seed(page, old)
  await page.reload()
  await p.ready()
  await press(p, 'slots')
  await press(p, 'load:1')
  const before = await p.world()
  expect(before.saveVersion).toBe(4)
  expect(before.atlas.legacy).toBe(true)
  expect(before.player.stats.hp).toBeCloseTo(73, 0)
  expect(before.player.tools.axe).toBe(21)
  expect(before.boat).toBe(1)
  expect(before.gates).toEqual([true, false, false])
  await press(p, 'pause')
  await press(p, 'home')
  await press(p, 'slots')
  await press(p, 'load:4')
  const c = await p.world()
  expect(c.mode).toBe('creative')
  expect(c.ground.height[4751]).toBe(2.123)
  expect(c.editor.time).toBe(1103)
  expect(c.weather).toBe(3)
  for (const id of [7, 0]) {
    await press(p, 'atlas')
    await press(p, `inspect:${id}`)
    await press(p, `sail:${id}`)
    await page.waitForFunction(
      (to) => window.tide.expedition().chart === to && !window.tide.expedition().crossing,
      id,
    )
  }
  await page.reload()
  await p.ready()
  await press(p, 'resume')
  const loaded = await p.world()
  expect(loaded.ground.height).toEqual(c.ground.height)
  expect(loaded.weather).toBe(c.weather)
  expect(loaded.editor.time).toBe(c.editor.time)
  await press(p, 'pause')
  await press(p, 'home')
  await press(p, 'slots')
  await press(p, 'load:1')
  const reread = await p.world()
  expect(reread.gates).toEqual(before.gates)
  expect(reread.boat).toBe(before.boat)
  expect(reread.player.tools).toEqual(before.player.tools)
  expect(reread.atlas.visited).toEqual([0])
})
