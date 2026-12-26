import { describe, it, expect } from 'vitest'
import { builds, tune } from '../../src/data/world'
import {
  build,
  upgrade,
  service,
  transfer,
  storeCapacity,
  salvage,
  craft,
  recipePlan,
} from '../../src/game/actions'
import { condition, advance, thermals } from '../../src/game/time'
import { makeWorld, type World } from '../../src/game/state'
import { findSite } from '../../src/game/navigation'
import { noop } from '../../src/game/events'
import { recipes } from '../../src/data/catalog'
import { decode } from '../../src/game/save'

// These are isolated boundary tests. The route suites gather every ingredient in play.
function install(w: World, id: string) {
  const p = findSite(w, id)!
  w.player.bag = { ...builds[id].cost }
  expect(build(w, id, p.x, p.z, 0, noop).ok).toBe(true)
  expect(w.player.bag).toEqual({})
  return w.objects.at(-1)!
}
describe('营地的实际收益', () => {
  it('储物箱拒绝超取、超量转存和带货拆除，升级时容量翻倍', () => {
    const w = makeWorld('survival', 508)
    const o = install(w, 'chest')
    expect(storeCapacity(w)).toBe(50)
    w.player.bag = { wood: 33 }
    expect(transfer(w, 'wood', -1, 'store').ok).toBe(false)
    expect(transfer(w, 'wood', 33, 'store').ok).toBe(true)
    expect(transfer(w, 'wood', 1, 'store').ok).toBe(false)
    expect(transfer(w, 'wood', 34, 'bag').ok).toBe(false)
    expect(salvage(w, o.id, noop).ok).toBe(false)
    w.player.bag = { wood: 18 }
    expect(transfer(w, 'wood', 18, 'store').ok).toBe(false)
    expect(w.player.bag.wood).toBe(18)
    w.player.bag = { ...builds.chest.upgrade }
    expect(upgrade(w, o, noop).ok).toBe(true)
    expect(upgrade(w, o, noop).ok).toBe(false)
    expect(storeCapacity(w)).toBe(100)
    expect(transfer(w, 'wood', 33, 'bag').ok).toBe(true)
    expect(w.store).toEqual({})
    expect(salvage(w, o.id, noop).ok).toBe(true)
    expect(salvage(w, o.id, noop).ok).toBe(false)
  })
  it('集露和种植按时产出，收完不允许重复领，升级种植盆新增薄荷', () => {
    const w = makeWorld('survival', 2345)
    const d = install(w, 'dewpot'),
      pot = install(w, 'planter')
    expect(service(w, d, noop).ok).toBe(false)
    advance(w, d.next - w.clock - 1, '静息')
    expect(d.stock).toBe(0)
    advance(w, 1, '静息')
    expect(service(w, d, noop).ok).toBe(true)
    expect(w.player.bag.water).toBe(1)
    expect(service(w, d, noop).ok).toBe(false)
    w.player.bag = { ...builds.planter.upgrade }
    expect(upgrade(w, pot, noop).ok).toBe(true)
    advance(w, pot.next - w.clock, '静息')
    expect(service(w, pot, noop).ok).toBe(true)
    expect(w.player.bag).toEqual({ herb: 1, root: 1, mint: 1 })
    expect(decode(JSON.stringify(w))).toEqual(w)
  })
  it('床、营火和工位升级改变恢复、温度、耗时和可用配方', () => {
    const w = makeWorld('survival', 937),
      p = w.player
    const bare = condition(w, true).rate
    const bed = install(w, 'bed')
    const first = condition(w, true).rate
    expect(first.tired).toBeLessThan(bare.tired)
    p.bag = { ...builds.bed.upgrade }
    upgrade(w, bed, noop)
    expect(condition(w, true).rate.mind).toBeGreaterThan(first.mind)
    const bench = w.objects.find((o) => o.id === 'camp-bench')!,
      fire = w.objects.find((o) => o.id === 'camp-fire')!
    const roast = recipes.find((r) => r.out === 'roast')!,
      lens = recipes.find((r) => r.out === 'lens')!
    const standard = recipePlan(w, roast)
    expect(recipePlan(w, lens).unavailable).toContain('升级')
    p.bag = { ...builds.fire.upgrade }
    expect(upgrade(w, fire, noop).ok).toBe(true)
    expect(recipePlan(w, roast).time).toBeLessThan(standard.time)
    expect(thermals(w).fire).toBe(12)
    p.bag = { ...builds.bench.upgrade }
    expect(upgrade(w, bench, noop).ok).toBe(true)
    p.bag = { ...lens.cost }
    expect(craft(w, 'lens', noop).ok).toBe(true)
    expect(p.bag).toEqual({ lens: 1 })
  })
  it('三段围栏完整保护行囊，睡过整个夜袭也能结算', () => {
    const w = makeWorld('survival', 937)
    for (let i = 0; i < 3; i++) install(w, 'fence')
    w.player.bag = { wood: 10, dew: 4, stone: 5 }
    w.clock = 1440 + tune.raidStart - 1
    advance(w, 180, '休息')
    expect(w.player.bag).toEqual({ wood: 10, dew: 4, stone: 5 })
    expect(w.raid).toBe(0)
    expect(w.enemies.every((e) => !e.raid)).toBe(true)
  })
  it('固定种子的连续 28 天预报在读档前后相同', () => {
    const w = makeWorld('survival', 77541)
    const healthy = { ...w.player.stats }
    for (let i = 0; i < 5; i++) {
      w.player.stats = { ...healthy }
      expect(advance(w, 1440, '休息')).toBe(true)
    }
    const copy = decode(JSON.stringify(w))
    const forecast = (world: World) => {
      const record = []
      for (let i = 0; i < 28; i++) {
        // Isolate weather from food supply and rescue interrupts.
        world.player.stats = { ...healthy }
        const before = world.clock
        expect(advance(world, 1440, '休息')).toBe(true)
        expect(world.clock - before).toBe(1440)
        record.push([world.weather, world.forecast, world.rng, world.rescueCount])
      }
      return record
    }
    const first = forecast(w)
    expect(first).toEqual(forecast(copy))
    expect(new Set(first.map((r) => r[0])).size).toBe(4)
  })
})
