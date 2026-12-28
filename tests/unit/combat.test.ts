import { describe, it, expect } from 'vitest'
import { makeWorld, enemy, findBy } from '../../src/game/state'
import { threat } from '../../src/game/actions'
import { Game } from '../../src/game/game'
import { point, dist } from '../../src/core/math'
import { tune } from '../../src/data/world'
import { Shelf } from '../../src/game/save'
function encounter() {
  const w = makeWorld('survival', 242)
  w.lesson = 5
  w.player.z = 8.76
  w.player.x = -8.075
  w.enemies = [enemy('crab', 'test', -10.58, 8.76)]
  w.player.tools = { spear: 8, bow: 4 }
  const g = new Game(w)
  g.tick()
  return { g, w, e: w.enemies[0] }
}
function run(g: Game, n: number) {
  for (let i = 0; i < n; i++) g.tick()
}
describe('实时战斗与暂停', () => {
  it('猎弓起手时停止自动前进，未出手时不取消路线，手动输入仍可移动', () => {
    const { g, w } = encounter()
    g.act({ cmd: 'equip', id: 'bow' })
    const goal = point(-10, 9.25)
    expect(g.walkTo(goal).ok).toBe(true)
    expect(g.path.length).toBeGreaterThan(0)
    expect(g.act({ cmd: 'attack' }).ok).toBe(false)
    expect(g.path.length).toBeGreaterThan(0)
    w.player.bag.ammo = 2
    const pos = point(w.player.x, w.player.z)
    expect(g.act({ cmd: 'attack' }).ok).toBe(true)
    expect(g.path).toHaveLength(0)
    run(g, 8)
    expect(dist(w.player, pos)).toBe(0)
    g.direction = point(0, 1)
    run(g, 7)
    expect(dist(w.player, pos)).toBeGreaterThan(0.02)
  })
  it('洞口倒退半步不让刺水母回满血，修桥前不跨区开战，退回岸上可脱战', () => {
    const w = makeWorld('survival', 472046)
    w.lesson = 5
    w.weather = 1
    const p = w.player
    Object.assign(p, { x: 11.63, z: 0.21 })
    const g = new Game(w)
    const e = w.enemies.find((e) => e.id === 'puff1')!
    run(g, 50)
    expect(e.intent).toBe('idle')
    w.gates[1] = true
    run(g, 50)
    expect(e.intent).toBe('idle')
    p.z = -0.03
    g.tick()
    expect(threat(w)).toBe(true)
    e.hp = 23
    p.z = 0.28
    run(g, 20)
    expect(threat(w)).toBe(true)
    expect(e.hp).toBe(23)
    p.z = 4.24
    run(g, 300)
    expect(threat(w)).toBe(false)
    expect(e.hp).toBe(52)
    expect(e.intent).toBe('idle')
  })
  it('短拳打空，切矛在前摇结束后造成击退，不能连点绕开冷却', () => {
    const { w, g, e } = encounter()
    g.act({ cmd: 'attack', target: e })
    run(g, 8)
    expect(e.hp).toBe(43)
    g.act({ cmd: 'equip', id: 'spear' })
    expect(g.act({ cmd: 'attack' }).ok).toBe(false)
    run(g, 28)
    expect(g.act({ cmd: 'attack' }).ok).toBe(true)
    const x = e.x
    run(g, 11)
    expect(e.hp).toBe(43)
    run(g, 3)
    expect(e.hp).toBe(19)
    expect(e.x).toBeLessThan(x - 0.63)
    expect(w.player.tools.spear).toBe(7)
    expect(g.act({ cmd: 'attack' }).ok).toBe(false)
  })
  it('射程、弹药与耐久独立结算', () => {
    const { w, g, e } = encounter()
    g.act({ cmd: 'equip', id: 'bow' })
    e.x = -13.1
    expect(g.act({ cmd: 'attack' }).ok).toBe(false)
    w.player.bag.ammo = 1
    expect(g.act({ cmd: 'attack' }).ok).toBe(true)
    expect(w.player.bag.ammo).toBeUndefined()
    run(g, 22)
    expect(w.bolts.length).toBe(1)
    run(g, 25)
    expect(e.hp).toBe(14)
    expect(w.player.tools.bow).toBe(3)
  })
  it('战斗中切后台暂停，闪避躲伤害，回营后脱战', () => {
    const { w, g, e } = encounter()
    e.x = w.player.x - 0.82
    run(g, 18)
    const before = structuredClone(w)
    g.update(30, false)
    expect(w).toEqual(before)
    g.act({ cmd: 'dodge', dir: point(0, -1) })
    expect(g.act({ cmd: 'dodge', dir: point(1, 0) }).ok).toBe(false)
    run(g, 24)
    expect(w.player.stats.hp).toBe(100)
    expect(w.player.evadeCd).toBeGreaterThan(0)
    w.player.x = 0
    w.player.z = 10
    run(g, 120)
    expect(threat(w)).toBe(false)
    expect(dist(e, e.nest)).toBeLessThan(0.2)
  })
  it('受击、外伤、昏迷回营和一次性纪念', () => {
    const { w, g, e } = encounter()
    e.x = -11.8
    e.nest = point(-11.8, 8.76)
    w.player.x = -12.59
    w.player.bag.stone = 8
    run(g, 58)
    expect(w.player.stats.wound).toBeGreaterThan(0)
    expect(w.player.stats.hp).toBeLessThan(100)
    run(g, 2000)
    expect(w.rescueCount).toBe(1)
    expect(w.player.bag.stone).toBe(7)
    expect(findBy(w, 'camp-bench')).toBeTruthy()
    expect(w.player.tools.spear).toBe(8)
    expect(w.player.x).toBe(0)
    expect(g.flush().some((e) => e.type === 'rescue')).toBe(true)
    expect(tune.safe).toBeGreaterThan(0)
    const db = new Map<string, string>(),
      s = new Shelf({
        getItem: (k) => db.get(k) ?? null,
        setItem: (k, v) => db.set(k, v),
        removeItem: (k) => db.delete(k),
      })
    expect(s.register(w).tokens).toBe(1)
    expect(s.register(w).tokens).toBe(1)
    expect(makeWorld('survival', 67, 2).follower).toBe('tuan')
  })
})
