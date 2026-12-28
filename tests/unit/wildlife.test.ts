import { describe, it, expect } from 'vitest'
import { point, dist, step } from '../../src/core/math'
import { charts } from '../../src/data/charts'
import { enemies } from '../../src/data/world'
import { enemy, makeWorld, object, protectedAt } from '../../src/game/state'
import { battleTick } from '../../src/game/combat'
import { observe } from '../../src/game/pursuit'
import { pass } from '../../src/game/navigation'
import { noop } from '../../src/game/events'

function pen(kind: string, level: 0 | 1 | 2 = 1, d = 3) {
  const w = makeWorld('survival', 263, 0, '', level)
  const e = enemy(kind, 'wild', -14, 10)
  w.enemies = [e]
  w.objects = []
  w.ground.height.fill(1)
  w.lesson = 5
  const p = w.player
  Object.assign(p, point(e.x + d, 10))
  return { w, p, e }
}
describe('栖息地、攻击预判与脱战', () => {
  it('十九张地图分别有独立的野生动物组合，包含藤蝰和林虎', () => {
    const w = makeWorld('survival', 663)
    const home = w.enemies.map((e) => e.kind)
    expect(home).toEqual(expect.arrayContaining(['viper', 'tiger']))
    const roster = [home, ...charts.slice(1).map((c) => c.creatures.map(([, kind]) => kind))]
    const species = new Set(roster.flat())
    expect(species).toEqual(new Set(Object.keys(enemies)))
    expect(species.size).toBe(24)
    expect(new Set(roster.map((r) => [...r].sort().join('/'))).size).toBe(19)
  })
  it('会截住横跑路线，出手前锁定红线，急转能躲过远程攻击', () => {
    const attempts = ([0, 1, 2] as const).map((level) => {
      const { w, e, p } = pen('tern', level, 4.1)
      for (let i = 0; i < 30; i++) observe(w, point(p.x, p.z - 1.2 * step))
      battleTick(w, noop, point(p.x, p.z - 1.2 * step))
      expect(e.intent).toBe('aim')
      const locked = { ...e.aim }
      const lead = e.timer
      for (let i = 0; i < 112; i++) {
        const prior = point(p.x, p.z)
        if (i < 49) p.z -= 3 * step
        battleTick(w, noop, prior)
        expect(e.aim).toEqual(locked)
      }
      expect(p.stats.hp).toBe(100)
      return { offset: locked.z - e.z, lead }
    })
    const [a, b, c] = attempts
    expect(a.offset).toBeGreaterThan(0)
    expect(a.offset).toBeLessThan(b.offset)
    expect(b.offset).toBeLessThan(c.offset)
    expect(c.offset).toBeLessThanOrEqual(1.721)
    expect(a.lead).toBeGreaterThan(c.lead)
    expect(c.lead).toBeGreaterThan(0.9)
  })
  it('绕过紧邻的两棵树，仍能追上静止的玩家。进营后回到巢穴', () => {
    const { w, e, p } = pen('badger', 2, 4)
    w.objects = [object('palm', 'a', -12, 9.63), object('palm', 'b', -12, 10.37)]
    let offset = 0
    for (let i = 0; i < 277; i++) {
      const last = point(e.x, e.z)
      battleTick(w, noop)
      expect(dist(last, e)).toBeLessThan(0.069)
      expect(pass(w, e)).toBe(true)
      expect(protectedAt(w, e)).toBe(false)
      offset = Math.max(offset, Math.abs(e.z - 10))
      if (p.stats.hp < 100) break
    }
    expect(offset).toBeGreaterThan(0.8)
    expect(p.stats.hp).toBeLessThan(100)
    Object.assign(p, point(0, 10))
    for (let i = 0; i < 261; i++) {
      const last = point(e.x, e.z)
      battleTick(w, noop)
      expect(dist(last, e)).toBeLessThan(0.12)
    }
    expect(e.intent).toBe('idle')
    expect(dist(e, e.nest)).toBeLessThan(0.01)
  })
  it('扑击时横向避让能闪开，毒咬造成额外外伤，盾牌按次磨损', () => {
    function hit(kind: string, side = false, guard = false) {
      const { w, p } = pen(kind, 2, kind === 'tiger' ? 3.62 : 1.17)
      if (guard) p.tools.shield = 3
      for (let i = 0; i < 89; i++) {
        const prev = point(p.x, p.z)
        if (side && i > 3 && i < 49) p.z += 3.56 * step
        battleTick(w, noop, prev)
      }
      return p
    }
    expect(hit('tiger').stats.hp).toBeLessThan(100)
    expect(hit('tiger', true).stats.hp).toBe(100)
    const snake = hit('viper'),
      shield = hit('viper', false, true)
    expect(snake.stats.wound).toBeGreaterThan(hit('crab').stats.wound)
    expect(shield.stats.hp).toBeGreaterThan(snake.stats.hp)
    expect(shield.tools.shield).toBe(2)
  })
})
