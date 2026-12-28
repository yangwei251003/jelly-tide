import { expect, it } from 'vitest'
import { makeWorld } from '../../src/game/state'
import { sleep, consume } from '../../src/game/actions'
import { bedsideCare, sleepHours, sleepPlan } from '../../src/game/rest'
import { noop } from '../../src/game/events'
import { items, recipes } from '../../src/data/catalog'
import { travel } from '../../src/game/voyage'

it('休息前试算内伤和补给，预览不读写真实世界的进度', () => {
  const w = makeWorld('survival', 472046)
  w.clock = 8850
  w.weather = 0
  w.player.tools.coat = 11
  w.player.bag.broth = 1
  Object.assign(w.player.stats, { hp: 46.2, injury: 17.6, wound: 0, food: 65, water: 85 })
  const before = structuredClone(w)
  const plan = sleepPlan(w)!
  expect(plan.rate.hp).toBe(-6)
  expect(plan.interruptedAfter).toBeGreaterThan(7 * 60)
  expect(plan.interruptedAfter).toBeLessThanOrEqual(8 * 60)
  expect(plan.options.map((o) => o.collapse)).toEqual([false, false, true, true])
  expect(bedsideCare(w)).toEqual([{ reason: '内伤发作', id: 'broth', held: true }])
  expect(w).toEqual(before)
  expect(consume(w, 'broth', noop).ok).toBe(true)
  expect(w.player.stats.injury).toBe(0)
  expect(sleepPlan(w)?.interruptedAfter).toBeNull()
  expect(sleep(w, 8, noop).ok).toBe(true)
  expect(w.rescueCount).toBe(0)
  expect(w.clock).toBe(before.clock + 480)
  expect(w.player.stats.hp).toBeGreaterThan(before.player.stats.hp)
})
it.each([0, 1, 2] as const)('难度 %i 跨夜，四档时长的预览与实际结算吻合', (difficulty) => {
  let rescued = 0
  for (let i = 0; i < 8; i++) {
    const w = makeWorld('survival', 842719 + i, 0, '', difficulty)
    w.weather = i % 4
    w.forecast = (i + 1) % 4
    w.clock = 1440 * 7 + 1177 + 23 * i
    w.player.tools.coat = 1
    w.player.tools.lamp = 2
    w.player.bag.wood = 4
    w.player.bag.vine = 3
    w.player.warmUntil = w.clock + 105
    Object.assign(w.player.stats, {
      hp: 24 + 8 * i,
      temp: i % 2 ? 34.2 : 36.3,
      food: i === 1 ? 3 : 69,
      injury: i % 3 === 0 ? 17 : 10,
      wound: i % 3 === 1 ? 29 : 3,
      water: i % 2 ? 64 : 8,
    })
    const copy = structuredClone(w)
    const plan = sleepPlan(w)!
    expect(plan.options.map((v) => v.hours)).toEqual(sleepHours)
    for (const option of plan.options) {
      const next = structuredClone(w)
      expect(sleep(next, option.hours, noop).ok).toBe(true)
      expect(next.rescueCount > 0).toBe(option.collapse)
      if (option.collapse) {
        rescued++
        expect(next.clock - w.clock).toBe(plan.interruptedAfter)
      } else expect(next.player.stats.hp).toBeCloseTo(option.hp, 8)
    }
    expect(w).toEqual(copy)
  }
  expect(rescued).toBeGreaterThan(0)
  expect(rescued).toBeLessThan(32)
})
it('缺药可查配方，优先行囊中可用的药品和饮食', () => {
  const w = makeWorld('survival', 60594)
  Object.assign(w.player.stats, { hp: 21, injury: 16, wound: 44, water: 2, food: 3, temp: 33 })
  w.player.bag = {}
  const options = bedsideCare(w)
  expect(options.map((q) => q.id)).toEqual(['broth', 'wrap', 'water', 'roast'])
  expect(options.at(-1)?.reason).toBe('饥饿、失温')
  for (const { id, held } of options) {
    expect(held).toBe(false)
    expect(recipes.some((r) => r.out === id)).toBe(true)
  }
  w.player.bag = { tonic: 1, salve: 1, water: 1, ration: 1, fruit: 1 }
  const available = bedsideCare(w).filter((q) => q.held)
  expect(available.map((q) => q.id)).toEqual(['tonic', 'salve', 'water', 'fruit'])
  expect(available.every((q) => items[q.id].use)).toBe(true)
})
it('外岛和创造世界不预报在营地睡觉的后果', () => {
  const w = makeWorld('survival', 7730)
  expect(travel(w, 1).ok).toBe(true)
  expect(sleepPlan(w)).toBeUndefined()
  expect(sleepPlan(makeWorld('creative', 7729))).toBeUndefined()
})
