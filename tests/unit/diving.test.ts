import { expect, it } from 'vitest'
import { clamp } from '../../src/core/math'
import { items } from '../../src/data/catalog'
import { charts } from '../../src/data/charts'
import { reefs, surveyCredits, firstDive, type Mark } from '../../src/data/reefs'
import { makeWorld, toCreative, type World } from '../../src/game/state'
import { bottom, Dive, divingError, upgradeDiveKit, diveCount } from '../../src/game/diving'
import { startAt, setExploring, unlocked, travel, passageMinutes } from '../../src/game/voyage'
import { decode, validate } from '../../src/game/save'
import { fileJSON } from '../../src/game/snapshots'

function run(d: Dive, t: number, x = 0, y = 0) {
  for (let i = 0; i < Math.round(t * 60); i++) d.update(1 / 60, x, y)
}
function steer(d: Dive, [x, depth]: Mark) {
  const gap = () => Math.hypot(x - d.x, depth - d.depth)
  for (let i = 0; i < 1500 && !d.ended && gap() > 0.37; i++) {
    d.update(1 / 60, clamp((x - d.x) * 2 - d.force / d.speed, -1, 1), clamp((depth - d.depth) * 1.7, -1, 1))
    if (d.depth > bottom(d.reef, d.x) - 0.619 || d.depth < 0.36) throw Error('海床穿透')
  }
  if (gap() > 0.6) throw Error(`${d.reef.name} 未到 ${[x, depth]} 当前位置 ${[d.x, d.depth]}`)
}
function haul(d: Dive, n: number) {
  const [x, depth] = d.sites[n]
  if (d.depth > 1) steer(d, [d.x, 0.4])
  steer(d, [x, 0.4])
  run(d, 0.15)
  steer(d, [x, depth])
  expect(d.actionAt).toBe(n)
  for (let i = 0; i < 140 && !d.has(n); i++) {
    d.take()
    const vx = clamp(x - d.x - d.force / d.speed, -1, 1)
    run(d, 1 / 30, d.reef.method === '听音' ? 0 : vx, d.hauling ? -1 : 0)
  }
  expect(d.has(n), `${d.reef.name} ${n}`).toBe(true)
}
function surface(d: Dive) {
  d.ascend()
  run(d, 12)
  expect(d.ended).toBe(true)
  return d.settle()
}
it('19 个独立剖面在三档难度下均能徒手游抵三处目标并返航，不靠改坐标或改氧气', () => {
  expect(reefs).toHaveLength(charts.length)
  expect(new Set(reefs.map((r) => r.name)).size).toBe(19)
  expect(new Set(reefs.map((r) => r.depths.join('-'))).size).toBe(19)
  for (const level of [0, 1, 2] as const) {
    const w = makeWorld('survival', 842719, 0, '潜标', level)
    for (const c of charts) {
      w.atlas.current = c.id
      w.passage.diving = firstDive()
      const d = new Dive(w)
      expect(items[d.reef.catchId]).toBeTruthy()
      for (const [x, z] of [...d.vents, ...d.sites, d.buoy]) {
        expect(x).toBeGreaterThan(0.65)
        expect(x).toBeLessThan(d.reef.span - 0.65)
        expect(z).toBeGreaterThan(0.62)
        expect(z).toBeLessThan(bottom(d.reef, x) - 0.61)
      }
      for (let k = 0; k < 3; k++) haul(d, k)
      steer(d, [d.x, 0.42])
      steer(d, [d.buoy[0], 0.42])
      steer(d, d.buoy)
      expect(d.charted, c.name).toBe(true)
      d.ascend()
      run(d, 14)
      expect(d.failed).toBe(false)
      expect(d.ended).toBe(true)
      expect(d.credits).toBe(3)
    }
  }
})
it('只在成功上浮后结算一次，装备升级扣除勘探点，带回札记与首次奖励后不重复发放', () => {
  const w = makeWorld('survival', 173)
  const original = structuredClone(w),
    d = new Dive(w)
  expect(divingError(w)).toBe('')
  expect(d.open(2)).toBe(false)
  for (let k = 0; k < 3; k++) haul(d, k)
  expect(w).toEqual(original)
  expect(d.settle().ok).toBe(false)
  expect(surface(d).ok).toBe(true)
  expect(w.clock).toBeGreaterThan(original.clock)
  expect(w.player.bag.mussel).toBe(2)
  expect(w.player.bag.pearlGem).toBe(1)
  expect(diveCount(w, 0)).toBe(3)
  expect(w.journal.some((e) => e.text.includes(d.reef.memo))).toBe(true)
  const fresh = decode(fileJSON(w))
  expect(d.settle().ok).toBe(false)
  expect(w.player.bag).toEqual(fresh.player.bag)
  const sameDay = new Dive(fresh)
  expect([0, 1, 2].map((k) => sameDay.open(k))).toEqual([false, false, false])
  expect(sameDay.next).toBe(3) // only the uncharted current remains
  expect(upgradeDiveKit(fresh, 0).ok).toBe(true)
  expect(upgradeDiveKit(fresh, 0).ok).toBe(false)
  expect(surveyCredits(fresh.passage.diving)).toBe(1)
  expect(new Dive(fresh).tank).toBe(d.tank + 5)
  const sail = new Dive(fresh)
  steer(sail, [sail.buoy[0], 0.4])
  steer(sail, sail.buoy)
  expect(sail.charted).toBe(true)
  expect(surface(sail).ok).toBe(true)
  fresh.clock += 1440
  const again = new Dive(fresh)
  expect(again.next).toBe(0)
  expect(again.open(2)).toBe(false)
  steer(again, again.sites[0])
  again.take()
  expect(again.recovered.has(0)).toBe(true)
  expect(again.credits).toBe(0)
  expect(surface(again).ok).toBe(true)
  expect(fresh.player.bag.mussel).toBe(4)
  validate(fresh)
})
it('创造成就独立，直接从最远的冰岛下水，无敌游动不耗能，不改变物品或生存权限', () => {
  const w = makeWorld('survival', 179),
    source = structuredClone(w)
  const free = startAt(toCreative(w, '自由浅潜'), 15)
  setExploring(free, true)
  expect(divingError(free)).toBe('')
  expect(unlocked(w, 15)).toBe(false)
  const before = structuredClone(free.player),
    d = new Dive(free)
  for (let k = 0; k < 3; k++) haul(d, k)
  run(d, 125, 0, 1)
  expect(d.air).toBe(d.tank)
  expect(surface(d).ok).toBe(true)
  expect(free.player).toEqual(before)
  expect(diveCount(decode(fileJSON(free)), 15)).toBe(3)
  expect(upgradeDiveKit(free, 1).ok).toBe(true)
  expect(w).toEqual(source)
})
it('预留上浮潜息随深度、下降速度、难度和装备调整，补气后能再次提醒', () => {
  const w = makeWorld('survival', 842719, 0, '浮标', 2)
  const notices: string[] = []
  const d = new Dive(w)
  expect(d.returnReserve).toBe(6)
  d.depth = 13
  const deep = d.returnReserve
  expect(deep).toBeGreaterThan(6)
  d.vd = 2
  expect(d.returnReserve).toBeGreaterThan(deep)
  d.vd = 0
  d.hauling = true
  expect(d.returnReserve).toBeGreaterThan(deep)
  d.hauling = false
  const equipped = makeWorld('survival', 842719, 0, '脚蹼', 2)
  equipped.player.tools.flippers = 5
  const fast = new Dive(equipped)
  fast.depth = 13
  expect(fast.returnReserve).toBeLessThan(deep)
  const calm = new Dive(makeWorld('survival', 842719, 0, '静湾', 0))
  calm.depth = 13
  expect(calm.returnReserve).toBeLessThan(deep)
  const repeat = new Dive(w, (msg, sound) => {
    if (sound === 'warn') notices.push(msg)
  })
  for (let i = 1; i <= 2; i++) {
    for (let f = 0; f < 2000 && !repeat.lowAir; f++) repeat.update(1 / 60, 0, 1)
    expect(repeat.lowAir).toBe(true)
    run(repeat, 0.85)
    expect(notices).toHaveLength(i)
    run(repeat, 3, 0, -1)
    expect(repeat.safe).toBe(true)
    expect(repeat.lowAir).toBe(false)
  }
  expect(repeat.failed).toBe(false)
})
it('失氧丢失本次收获，新的尝试仍可采集。气泡能补气，强行上浮需要时间', () => {
  const w = makeWorld('survival', 219),
    d = new Dive(w)
  haul(d, 0)
  run(d, 8, 0, 1)
  const air = d.air
  steer(d, d.vents[0])
  run(d, 1.2)
  expect(d.air).toBeGreaterThan(air)
  run(d, 40, 0, 1)
  expect(d.failed).toBe(true)
  expect(d.settle().ok).toBe(false)
  expect(new Dive(w).open(0)).toBe(true)
  expect(diveCount(w, 0)).toBe(0)
  expect(w.player.stats.hp).toBeLessThanOrEqual(88)
  expect(w.player.bag.mussel).toBeUndefined()
  validate(w)
})
it('循海图触标且安全上浮后才有邻岛优惠。真实扣时、双端标记、免费返航和锁定规则保持独立', () => {
  const w = makeWorld('survival', 127984)
  expect(passageMinutes(w, 1)).toBe(18)
  expect(unlocked(w, 2)).toBe(false)
  const first = new Dive(w)
  for (const k of [1, 2]) haul(first, k)
  const mark = (d: Dive) => {
    steer(d, [d.x, 0.42])
    steer(d, [d.buoy[0], 0.42])
    steer(d, d.buoy)
    expect(d.charted).toBe(true)
  }
  mark(first)
  expect(w.passage.fairways).toEqual([])
  expect(surface(first).ok).toBe(true)
  const next = decode(fileJSON(w))
  expect(next.passage.fairways).toEqual([0])
  expect(passageMinutes(next, 1)).toBe(11)
  expect(passageMinutes(next, 2)).toBe(charts[2].passage)
  expect(travel(next, 2).ok).toBe(false)
  const t = next.clock
  expect(travel(next, 1).ok).toBe(true)
  expect(next.clock - t).toBe(11)
  const other = new Dive(next)
  for (const k of [1, 2]) haul(other, k)
  mark(other)
  expect(surface(other).ok).toBe(true)
  const t2 = next.clock
  expect(passageMinutes(next, 0)).toBe(0)
  expect(travel(next, 0).ok).toBe(true)
  expect(next.clock).toBe(t2)
  expect(passageMinutes(next, 1)).toBe(7)
  expect(unlocked(next, 2)).toBe(false)
  expect(decode(fileJSON(next)).passage.fairways).toEqual([0, 1])
})
it('回访有新海产的潜区时，顺潮标比重复采集优先引路', () => {
  const w = makeWorld('survival', 1031)
  const d = new Dive(w)
  for (const k of [0, 1, 2]) haul(d, k)
  expect(surface(d).ok).toBe(true)
  w.clock += 1440
  const again = new Dive(w)
  expect(again.foodAgain).toBe(true)
  expect(again.next).toBe(3)
  steer(again, [again.buoy[0], 0.4])
  steer(again, again.buoy)
  expect(again.charted).toBe(true)
  expect(again.next).toBe(0)
})
it('水下没有札记时不能开航线。触标后溺水也不记航线，拒收虚假标记', () => {
  const w = makeWorld('survival', 204)
  const d = new Dive(w)
  steer(d, [d.buoy[0], 0.4])
  steer(d, d.buoy)
  expect(d.charted).toBe(false)
  for (const i of [1, 2]) haul(d, i)
  steer(d, [d.x, 0.4])
  steer(d, [d.buoy[0], 0.4])
  steer(d, d.buoy)
  expect(d.charted).toBe(true)
  run(d, 44, 0, 1)
  expect(d.settle().ok).toBe(false)
  expect(w.passage.fairways).toHaveLength(0)
  w.passage.fairways.push(0)
  expect(() => decode(fileJSON(w))).toThrow()
})
it('无潜水字段的旧档可读，跨岛伪造、孤立札记、超额升级和未来补给戳会被拒绝', () => {
  const original = makeWorld('survival', 190)
  const old = JSON.parse(fileJSON(original))
  delete old.passage.diving
  expect(decode(JSON.stringify(old)).passage.diving).toEqual(firstDive())
  for (const over of [
    { finds: [0, 0] },
    { finds: [4] },
    { finds: [0.4] },
    { finds: [2] },
    { kit: [1, 0, 0] },
    { kit: [-1, 0, 0] },
    { daily: [2, ...Array(18).fill(0)] },
    { daily: [1, ...Array(18).fill(0)] },
  ]) {
    const w: World = structuredClone(original)
    Object.assign(w.passage.diving, over)
    expect(() => decode(fileJSON(w))).toThrow()
  }
})
it('游向白瓷礁会越过潜镜的触及边缘，停下后能听满一段声纹', () => {
  const w = makeWorld('survival', 2831)
  w.atlas.current = 1
  w.player.tools.goggles = 30
  for (const hz of [24, 30, 60, 90, 120]) {
    for (const phase of [0, 0.4, 1.3, 1.9, 2.55, 3.12]) {
      const d = new Dive(w)
      run(d, phase)
      for (const i of [0, 1]) {
        const [x, y] = d.sites[i]
        let passedEdge = false
        for (let t = 0; t < hz * 6.4 && !d.besideTarget(i); t++) {
          d.update(
            1 / hz,
            clamp((x - d.x) * 1.8 - d.force / d.speed, -1, 1),
            clamp((y - d.depth) * 1.8, -1, 1),
          )
          if (d.available && !d.besideTarget(i)) passedEdge = true
        }
        expect(passedEdge).toBe(true)
        expect(d.besideTarget(i)).toBe(true)
        if (!i) d.take()
      }
      run(d, 1.4)
      expect(d.hearing).toBe(1)
      expect(d.verb).toBe('收录')
      d.take()
      expect(d.recovered.has(1)).toBe(true)
    }
  }
})
it('水面试戴潜具不扣时，越过安全线开始耗气并计时', () => {
  const w = makeWorld('survival', 19511)
  const previous = structuredClone(w)
  const fit = new Dive(w)
  fit.depth = 0.62
  run(fit, 0.5)
  expect(fit.air).toBe(fit.tank)
  expect(fit.minutes).toBe(0)
  expect(surface(fit).ok).toBe(true)
  expect(w).toEqual(previous)
  const d = new Dive(w)
  d.depth = 0.639
  run(d, 0.35)
  expect(d.safe).toBe(false)
  expect(d.air).toBeLessThan(d.tank)
  expect(d.minutes).toBeGreaterThan(0)
  expect(surface(d).ok).toBe(true)
  expect(w.clock).toBeGreaterThan(previous.clock)
})
it('相同轨迹在 30/60/120 Hz 下以同一水流积分，停帧与收起页面不会一次耗尽气息', () => {
  const w = makeWorld('survival', 3923)
  const trials = [30, 60, 120].map((f) => {
    const d = new Dive(w)
    for (let t = 0; t < 6 * f; t++) d.update(1 / f, Math.sin(t / f < 3 ? 1 : -1), 0.5)
    const time = d.age
    d.update(43200, 0, 1)
    expect(d.age - time).toBeLessThan(0.201)
    return [d.x, d.depth, d.air, d.force, d.age]
  })
  expect(trials[0]).toEqual(trials[1])
  expect(trials[1]).toEqual(trials[2])
})
