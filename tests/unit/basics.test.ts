import { describe, it, expect } from 'vitest'
import { FixedClock, dist, nextRandom, point, stream } from '../../src/core/math'
import { makeWorld, findBy, day, toCreative } from '../../src/game/state'
import { advance, condition, thermals } from '../../src/game/time'
import { craft, collect, build, sleep } from '../../src/game/actions'
import { pathTo, findSite } from '../../src/game/navigation'
import { groundY } from '../../src/game/terrain'
import { library, tune } from '../../src/data/world'
import { noop } from '../../src/game/events'
import { Shelf, prefix, decode } from '../../src/game/save'
import { wear } from '../../src/game/time'
class Memory {
  data = new Map<string, string>()
  fail = ''
  getItem(k: string) {
    return this.data.get(k) ?? null
  }
  setItem(k: string, v: string) {
    if (k === this.fail) throw new Error('quota')
    this.data.set(k, v)
  }
  removeItem(k: string) {
    this.data.delete(k)
  }
}
const fresh = () => makeWorld('survival', 2838)
describe('潮水与昼夜', () => {
  it('种子可重放，固定时钟冻结并限制单帧追赶', () => {
    const a = fresh(),
      b = fresh()
    expect(a).toEqual(b)
    expect(nextRandom(a)).toEqual(nextRandom(b))
    const r = stream(228),
      q = stream(228)
    expect(r()).toBe(q())
    const clock = new FixedClock()
    let steps = 0
    clock.update(4000, false, () => steps++)
    expect(steps).toBe(0)
    clock.update(5, true, () => steps++)
    expect(steps).toBe(6)
    for (let i = 0; i < 120; i++) clock.update(1 / 120, true, () => steps++)
    expect(steps).toBe(66)
  })
  it('气温、饥渴、创伤和疲劳影响生存', () => {
    const w = fresh()
    Object.assign(w.player.stats, { water: 1, food: 1, wound: 33, temp: 34, injury: 18 })
    const { rate } = condition(w)
    expect(rate.hp).toBeLessThan(-10)
    expect(rate.injury).toBeGreaterThan(8)
    const tired = w.player.stats.tired
    advance(w, 15, '奔跑')
    expect(w.player.stats.tired).toBeGreaterThan(tired)
    w.weather = 2
    w.clock = 18
    w.player.x = 11
    w.player.z = -7
    const cold = thermals(w).target
    w.player.tools.coat = 20
    expect(thermals(w).target).toBeGreaterThan(cold)
    expect(condition(w, true).rate.mind).toBeLessThan(3)
  })
  it('跨日寒潮预报、夜袭结算和再生', () => {
    const w = fresh()
    const wood = findBy(w, 'start-wood')!
    w.player.x = -1.1
    expect(collect(w, wood, noop).ok).toBe(true)
    expect(wood.stock).toBe(2)
    advance(w, 1060, '休息')
    expect(day(w)).toBe(2)
    expect(w.forecast).toBe(2)
    expect(wood.stock).toBe(3)
    expect(w.player.bag.wood).toBe(3)
    advance(w, 1440 * 2 - w.clock - 180, '休息')
    expect(w.raid).toBe(2)
    expect(sleep(w, 4, noop).ok).toBe(true)
    expect(w.raid).toBe(0)
    expect(day(w)).toBe(3)
    expect(w.weather).toBe(2)
    expect(w.player.bag.wood).toBe(2)
  })
  it('原子扣料，不重复制造，耐久归零卸下', () => {
    const w = fresh()
    w.player.bag.wood = 2
    expect(craft(w, 'axe', noop).ok).toBe(false)
    expect(w.player.bag.wood).toBe(2)
    w.player.bag.stone = 1
    expect(craft(w, 'axe', noop).ok).toBe(true)
    expect(w.player.bag.wood).toBeUndefined()
    expect(craft(w, 'axe', noop).ok).toBe(false)
    wear(w, 'axe', noop, 50)
    expect(w.player.tools.axe).toBeUndefined()
    expect(w.player.weapon).toBe('hand')
  })
  it('有合法建筑地块，不能重复在同处建造', () => {
    const w = fresh()
    Object.assign(w.player.bag, { wood: 9, vine: 5, stone: 8 })
    const p = findSite(w, 'bed')!
    expect(p).toBeTruthy()
    expect(build(w, 'bed', p.x, p.z, 0, noop).ok).toBe(true)
    expect(build(w, 'bed', p.x, p.z, 0, noop).ok).toBe(false)
    expect(w.player.bag.wood).toBe(6)
    expect(findSite(w, 'slip')).toBeTruthy()
    expect(build(w, 'bed', 0, 10, 0, noop).ok).toBe(false)
  })
})
describe('存档', () => {
  it('保存、回读、备份、复制创造互不覆盖', () => {
    const store = new Memory(),
      s = new Shelf(store),
      w = fresh()
    s.write(1, w)
    expect(s.read(1).world).toEqual(w)
    const a = toCreative(w, '山谷')
    expect(a.mode).toBe('creative')
    s.write(2, a)
    expect(s.read(2).world).toEqual(a)
    expect(s.read(1).world).toEqual(w)
    const before = store.getItem(prefix + 1)
    expect(() => s.putJSON(1, '{bad')).toThrow()
    expect(() => s.putJSON(1, JSON.stringify({ ...a, ground: {} }))).toThrow()
    expect(() => s.putJSON(1, JSON.stringify({ ...w, saveVersion: 65 }))).toThrow()
    expect(store.getItem(prefix + 1)).toBe(before)
    advance(w, 7, '走动')
    s.write(1, w)
    store.setItem(prefix + 1, '!broken')
    expect(s.read(1).world?.clock).toBe(tune.start)
    expect(s.read(1).issue).toContain('恢复')
    expect(decode(JSON.stringify({ ...w, saveVersion: 1 }))).toEqual(w)
  })
  it('替换失败仍可读取原档，创造不授予纪念', () => {
    const store = new Memory(),
      s = new Shelf(store),
      w = fresh()
    s.write(4, w)
    store.fail = prefix + 4
    w.clock++
    expect(() => s.write(4, w)).toThrow()
    expect(s.read(4).world?.clock).toBe(tune.start)
    const copy = toCreative(w, '新世界')
    copy.rescueCount = 5
    copy.book.endings.push('boat')
    expect(s.register(copy).tokens).toBe(0)
    w.rescueCount = 1
    expect(s.register(w).tokens).toBe(1)
    expect(s.register(w).tokens).toBe(1)
  })
})
describe('地理', () => {
  it('整岛资产登记且通道修复前后确实改变可达性', () => {
    const w = fresh()
    expect(w.objects.every((o) => library.includes(o.kind))).toBe(true)
    const sites = ['lock0', 'lock1', 'lock2', 'tower', 'obelisk', 'wreck', 'shoal0', 'cedar0']
    console.log(
      '地标实高与距离',
      sites.map((id) => {
        const a = findBy(w, id)!
        return [id, groundY(w.ground, a.x, a.z).toFixed(2), pathTo(w, a, 2).length]
      }),
    )
    expect(pathTo(w, point(11, -6), 2)).toHaveLength(0)
    expect(pathTo(w, point(-11, -6), 2)).toHaveLength(0)
    w.gates[0] = true
    expect(pathTo(w, point(-11, -6), 2).length).toBeGreaterThan(10)
    w.gates[1] = true
    expect(pathTo(w, point(11, -6), 2).length).toBeGreaterThan(10)
    expect(pathTo(w, point(0, -19), 2)).toHaveLength(0)
    w.gates[2] = true
    expect(pathTo(w, point(0, -19), 2).length).toBeGreaterThan(20)
    for (const id of sites) {
      const o = findBy(w, id)!
      expect(dist(w.player, o) < 2 || pathTo(w, o, 1.92).length > 0, id).toBe(true)
    }
  })
})
