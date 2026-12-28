import { test, expect } from './pilot'
import { makeWorld } from '../../src/game/state'
import { prefix, defaults } from '../../src/game/save'

test.use({ viewport: { width: 393, height: 681 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true })
test('内伤时先看睡眠预警，取消不耗时，查配方、服药与坚持入睡分开结算', async ({ pilot: p, page }) => {
  const w = makeWorld('survival', 472046)
  w.clock = 8850
  w.weather = 0
  w.lesson = 5
  w.passage.guide = false
  w.player.tools.coat = 11
  w.player.bag.broth = 1
  Object.assign(w.player.stats, { hp: 46.2, injury: 17.6, food: 65, water: 85 })
  const missing = structuredClone(w)
  delete missing.player.bag.broth
  await page.evaluate(
    ({ prefix, active, missing, options }) => {
      localStorage.setItem(`${prefix}1`, active)
      localStorage.setItem(`${prefix}2`, missing)
      localStorage.setItem(`${prefix}settings`, options)
    },
    {
      prefix,
      active: JSON.stringify(w),
      missing: JSON.stringify(missing),
      options: JSON.stringify({ ...defaults, muted: true }),
    },
  )
  const tap = (id: string) => p.button(id).tap()
  const visit = async (slot: number) => {
    await page.reload()
    await p.ready()
    await tap('slots')
    await tap(`load:${slot}`)
    await p.menu('')
    await tap('rest')
    await p.menu('rest')
    await expect(page.locator('.sleep-check')).toContainText('每小时失去 6 点生命')
    await expect(page.locator('.sleep-check')).toContainText('内伤发作')
    await expect(p.button('sleep:4')).toContainText('生命约')
    await expect(p.button('sleep:8')).toHaveAttribute('data-collapse', 'true')
    await expect(p.button('sleep:12')).toContainText('可能昏迷')
  }
  await visit(1)
  const before = await p.world()
  await p.snap('53-sleep-risk')
  await tap('sleep:8')
  await p.menu('confirm')
  await expect(page.locator('#dialogs')).toContainText('可能在睡梦中昏迷')
  await p.snap('54-sleep-check')
  await tap('back')
  await p.menu('rest')
  expect(await p.world()).toEqual(before)
  await tap('restPack:broth')
  await p.menu('bag')
  await expect(p.button('choose:broth')).toHaveAttribute('aria-pressed', 'true')
  expect((await p.world()).player.bag.broth).toBe(1)
  await tap('eat:broth')
  await tap('back')
  await p.menu('rest')
  const treated = await p.world()
  expect(treated.player.stats.injury).toBe(0)
  expect(treated.player.bag.broth).toBeUndefined()
  expect(treated.clock).toBe(before.clock)
  await expect(page.locator('.sleep-check')).toHaveCount(0)
  await expect(page.locator('[data-collapse]')).toHaveCount(0)
  await p.snap('55-sleep-recovered')
  await tap('sleep:8')
  await p.menu('')
  const slept = await p.world()
  expect(slept.clock - before.clock).toBeGreaterThanOrEqual(480)
  expect(slept.rescueCount).toBe(0)
  expect(slept.player.stats.hp).toBeGreaterThan(treated.player.stats.hp)
  await visit(2)
  await tap('recipe:broth')
  await p.menu('craft')
  await expect(p.button('choose:broth')).toHaveAttribute('aria-pressed', 'true')
  await tap('back')
  await p.menu('rest')
  await tap('sleep:12')
  await p.menu('confirm')
  await tap('accept')
  await p.menu('rescue')
  expect((await p.world()).rescueCount).toBe(1)
  await tap('revive')
  await p.menu('')
  expect((await p.world()).player.stats.hp).toBeGreaterThan(0)
})
