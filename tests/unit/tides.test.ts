import { describe, it, expect } from 'vitest'
import { dist, point } from '../../src/core/math'
import { tides, type Difficulty } from '../../src/data/journey'
import { items } from '../../src/data/catalog'
import { enemies } from '../../src/data/world'
import { threat } from '../../src/game/actions'
import { Game } from '../../src/game/game'
import { decode, validate } from '../../src/game/save'
import { exert, moorings, swimming, reachedBuoy, waterPace } from '../../src/game/swimming'
import { makeWorld, origin, enemy } from '../../src/game/state'
import { pass, undertow, inWater } from '../../src/game/navigation'
import { travel, setExploring, currentName } from '../../src/game/voyage'
import { idleCondition, condition } from '../../src/game/time'
import { riskStatus } from '../../src/game/climate'
import { noop } from '../../src/game/events'
import { fileJSON } from '../../src/game/snapshots'
import { warning } from '../../src/game/attacks'

function openSea(level: Difficulty, gear = false) {
  const w = makeWorld('survival', 87712, 0, '', level)
  if (gear) for (const k of ['wetsuit', 'flippers', 'buoybelt']) w.player.tools[k] = items[k].life!
  Object.assign(w.player, moorings(w)[0].p)
  expect(swimming(w)).toBe(true)
  return w
}
describe('三档海况与实际泅渡', () => {
  it('正午日晒只加热露出水面的部分，体征页按踩水估算，泳力提示上岸后清除', () => {
    for (const level of [0, 1, 2] as const)
      for (const gear of [false, true]) {
        const w = openSea(level, gear)
        w.clock = 810
        w.weather = 0
        w.lesson = 5
        const start = structuredClone(w)
        const seen = idleCondition(w)
        expect(w).toEqual(start)
        expect(seen.env.outside).toBeGreaterThan(24)
        expect(seen.rate.temp).toBeLessThan(0)
        expect(seen.rate.tired).toBeGreaterThan(0)
        expect(seen.why).toContain(gear ? '潜水衣减缓散热' : '浸水散热')
        const game = new Game(w)
        for (let tick = 0; tick < 600; tick++) game.tick()
        expect(w.player.stats.temp).toBeLessThan(start.player.stats.temp)
        expect(w.player.stats.tired).toBeGreaterThan(start.player.stats.tired)
        w.passage.stamina = 26
        expect(riskStatus(w)).toContain('泳力将尽')
        Object.assign(w.player, origin(w))
        expect(riskStatus(w)).not.toContain('泳力将尽')
        expect(idleCondition(w)).toEqual(condition(w))
        expect(idleCondition(w).rate.temp).toBeGreaterThan(0)
      }
  })
  it('体力、体温、疲劳和穿戴物耐久随泅水变化，可以在水里存读', () => {
    const w = openSea(1, true),
      v = openSea(1)
    const start = structuredClone(w.player)
    for (let i = 0; i < 601; i++) {
      exert(w, true, true, noop)
      exert(v, true, true, noop)
    }
    expect(w.passage.stamina).toBeGreaterThan(v.passage.stamina)
    expect(w.player.stats.temp).toBeLessThan(start.stats.temp)
    expect(w.player.stats.temp).toBeGreaterThan(v.player.stats.temp)
    expect(w.player.stats.tired).toBeGreaterThan(start.stats.tired)
    expect(waterPace(w, true)).toBeGreaterThan(waterPace(v, true))
    for (const k of ['wetsuit', 'flippers', 'buoybelt']) expect(w.player.tools[k]).toBe(start.tools[k] - 1)
    const resumed = decode(fileJSON(w))
    expect(swimming(resumed)).toBe(true)
    expect(resumed.passage.stamina).toBeCloseTo(w.passage.stamina, 2)
    expect(pass(resumed, resumed.player)).toBe(false)
  })
  it('生存难度改变滩面、消耗与受击系数，风暴加强消耗，岸上可以恢复', () => {
    const data = ([0, 1, 2] as const).map((level) => {
      const w = openSea(level)
      w.weather = 0
      for (let i = 0; i < 300; i++) exert(w, true, true, noop)
      const cost = 100 - w.passage.stamina
      w.weather = 3
      for (let i = 0; i < 300; i++) exert(w, true, true, noop)
      expect(100 - w.passage.stamina - cost).toBeGreaterThan(cost)
      Object.assign(w.player, origin(w))
      for (let i = 0; i < 680; i++) exert(w, false, false, noop)
      expect(w.passage.stamina).toBe(100)
      return { ground: w.ground.height, cost, damage: tides[level].damage }
    })
    for (let i = 1; i < 3; i++) {
      expect(data[i].ground).not.toEqual(data[i - 1].ground)
      expect(data[i].cost).toBeGreaterThan(data[i - 1].cost)
      expect(data[i].damage).toBeGreaterThan(data[i - 1].damage)
    }
  })
  it('泳力耗尽撤回岸上，不误触下一岛。开闸前不能泅渡逆流', () => {
    const w = openSea(2),
      g = new Game(w)
    w.passage.stamina = 0.001
    g.tick()
    expect(dist(w.player, origin(w))).toBeLessThan(0.01)
    expect(w.passage.stamina).toBe(35)
    expect(w.atlas.visited).toEqual([0])
    expect(g.flush().some((e) => e.type === 'notice' && e.text.includes('泳力耗尽'))).toBe(true)
    const strait = point(-11.5, 0)
    expect(undertow(w, strait)).toBe(true)
    expect(pass(w, strait, w.objects, 0, true)).toBe(false)
    w.gates[0] = true
    expect(undertow(w, strait)).toBe(false)
    expect(undertow(w, point(0, -11))).toBe(true)
  })
  it('从码头泅渡不会误记陆区，登岸前仍可用摇杆改道', () => {
    for (const seed of [607995, 842719]) {
      const w = makeWorld('survival', seed)
      w.lesson = 5
      const swimmer = new Game(w)
      expect(currentName(w)).toBe('泊舟营地')
      expect(swimmer.swimTo(1).ok).toBe(true)
      for (let t = 0; t < 1050 && swimmer.path.length; t++) swimmer.tick()
      expect(reachedBuoy(w, 1)).toBe(true)
      expect(currentName(w)).toBe('泊舟近海')
      expect(w.atlas.homeZones).toEqual([0])
      expect(w.scenes).not.toContain('mint')
      expect(travel(w, 1, noop, true).ok).toBe(true)
      const newMap = new Game(w)
      expect(newMap.approachShore()?.ok).toBe(true)
      expect(newMap.path.length).toBeGreaterThan(0)
      const manual = new Game(structuredClone(w))
      manual.approachShore()
      manual.direction = point(-1, 0)
      manual.tick()
      expect(manual.path).toHaveLength(0)
      for (let t = 0; t < 600 && newMap.path.length; t++) newMap.tick()
      expect(inWater(w)).toBe(false)
      expect(dist(w.player, origin(w))).toBeLessThan(0.48)
      expect(currentName(w)).toBe('白沫浅湾')
    }
  })
  it('只在游到航标后换岛，创造模式无敌并保留各自记录', () => {
    const w = makeWorld('survival', 88612)
    w.lesson = 5
    const g = new Game(w)
    expect(travel(w, 1, noop, true).ok).toBe(false)
    expect(g.swimTo(1).ok).toBe(true)
    let wet = 0
    for (let i = 0; i < 990 && g.path.length; i++) {
      g.tick()
      wet += Number(swimming(w))
    }
    expect(wet).toBeGreaterThan(42)
    expect(reachedBuoy(w, 1)).toBe(true)
    expect(travel(w, 1, noop, true).ok).toBe(true)
    const v = decode(fileJSON(w))
    expect(v.passage.crossed).toEqual([1])
    const free = makeWorld('creative', w.seed)
    setExploring(free, true)
    Object.assign(free.player, moorings(free)[0].p)
    const baseline = { ...free.player.stats }
    for (let i = 0; i < 6000; i++) exert(free, true, true, noop)
    expect(free.player.stats).toEqual(baseline)
    expect(free.passage.stamina).toBe(100)
    expect(free.passage.crossed).toEqual([])
    expect(travel(free, 15).ok).toBe(true)
    expect(free.atlas.visited).toEqual([0, 15])
    expect(v.atlas.visited).toEqual([0, 1])
  })
})
function guardian() {
  const w = makeWorld('survival', 448)
  w.read = true
  w.gates = [true, true, true]
  w.lesson = 5
  const boss = w.enemies.find((e) => e.id === 'guard')!
  Object.assign(w.player, point(boss.x + 0.58, boss.z + 3.79))
  const g = new Game(w)
  g.tick()
  return { w, boss, g }
}
describe('首领的第一次现身', () => {
  it('弹窗期间暂停所有结算，选择迎战后保持视角位置，只在第一次显示', () => {
    const { w, g, boss } = guardian()
    expect(g.alarm).toBe(true)
    const before = structuredClone(w)
    expect(g.act({ cmd: 'attack' }).ok).toBe(false)
    for (let i = 0; i < 300; i++) g.update(0.1)
    expect(w).toEqual(before)
    expect(g.flush().filter((e) => e.type === 'alarm')).toHaveLength(1)
    expect(g.act({ cmd: 'face' }).ok).toBe(true)
    expect(dist(w.player, before.player)).toBe(0)
    expect(w.passage.frights).toEqual([0])
    expect(g.act({ cmd: 'flee' }).ok).toBe(false)
    boss.pattern = 1
    boss.intent = 'chase'
    g.tick()
    const red = warning(w, boss)
    expect(red.kind === 'line' && red.angles.length).toBe(3)
    const hp = w.player.stats.hp
    for (let i = 0; i < 73; i++) g.tick()
    expect(w.bolts.filter((b) => b.foe)).toHaveLength(3)
    expect(w.player.stats.hp).toBe(hp)
    expect(g.alarm).toBe(false)
  })
  it('撤退重置敌对状态且不算击败，存档不会重演，也不允许篡改记录', () => {
    const { w, g, boss } = guardian()
    boss.hp = 10
    const old = w.passage.stamina
    expect(g.act({ cmd: 'flee' }).ok).toBe(true)
    expect(dist(w.player, origin(w))).toBe(0)
    expect(w.passage.stamina).toBe(old - 12)
    expect(threat(w)).toBe(false)
    expect(boss.hp).toBe(enemies.warden.hp)
    const loaded = decode(fileJSON(w))
    Object.assign(loaded.player, point(boss.x + 0.58, boss.z + 3.79))
    const h = new Game(loaded)
    h.tick()
    expect(h.alarm).toBe(false)
    w.passage.frights.push(9)
    expect(() => validate(w)).toThrow()
  })
  it('小怪和自由创造不触发惊叫', () => {
    for (const mode of ['creative', 'survival'] as const) {
      const w = makeWorld(mode, 78)
      if (mode === 'creative') setExploring(w, true)
      w.enemies = [enemy(mode === 'creative' ? 'warden' : 'tiger', 'watch', -11, 10)]
      Object.assign(w.player, point(-9, 10))
      const g = new Game(w)
      for (let i = 0; i < 120; i++) g.tick()
      expect(w.passage.frights).toEqual([])
      expect(g.flush().some((e) => e.type === 'alarm')).toBe(false)
      if (mode === 'creative') expect(w.player.stats.hp).toBe(100)
    }
  })
})
