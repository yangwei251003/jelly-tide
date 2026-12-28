import { describe, it, expect } from 'vitest'
import { type Bag, items, recipes, mass } from '../../src/data/catalog'
import { builds, nodes, spirits, tune, gateCosts } from '../../src/data/world'
import { makeWorld, capacity } from '../../src/game/state'
import { collectPlan, craft, recipePlan, collect, consume, excess } from '../../src/game/actions'
import { noop } from '../../src/game/events'
import { fileJSON } from '../../src/game/snapshots'
import { decode } from '../../src/game/save'

describe('从采集到成品', () => {
  it('只从徒手资源开始，扩展到全部配方、二级工作台、伙伴任务和关隘', () => {
    const w = makeWorld('survival', 842719)
    const have = new Set<string>()
    const raw = [...new Set(w.objects.map((o) => o.kind))].map((k) => nodes[k]).filter(Boolean)
    const ready = (cost: Bag) => Object.keys(cost).every((k) => have.has(k))
    const outputs = new Set()
    let previous = -1
    while (previous !== have.size) {
      previous = have.size
      for (const n of raw)
        if (!n.tool || have.has(n.tool)) for (const k of Object.keys(n.yield)) have.add(k)
      for (const r of recipes) {
        if (r.place === '二级工作台' && !ready(builds.bench.upgrade!)) continue
        if (r.place === '绒芽' && !ready(spirits.sprig.request)) continue
        if (ready(r.cost)) {
          outputs.add(r.out)
          have.add(r.out)
        }
      }
    }
    expect(outputs.size).toBe(recipes.length)
    expect(Object.keys(items).filter((k) => !have.has(k))).toEqual([])
    expect(gateCosts.every(ready)).toBe(true)
    for (const b of Object.values(builds)) {
      expect(ready(b.cost)).toBe(true)
      if (b.upgrade) expect(ready(b.upgrade)).toBe(true)
    }
  })
  it('所有配方逐一校验材料、数量、耗时、装备耐久及存档', () => {
    const initial = makeWorld('survival', 842719)
    initial.objects.find((o) => o.kind === 'bench')!.level = 2
    initial.friends.find((f) => f.id === 'sprig')!.rewarded = true
    for (const r of recipes) {
      const w = structuredClone(initial),
        p = w.player
      const original = { ...r.cost }
      p.bag = { ...original }
      expect(mass(p.bag)).toBeLessThanOrEqual(tune.capacity)
      const plan = recipePlan(w, r)
      expect(plan.error, r.out).toBe('')
      expect(craft(w, r.out, noop).ok, r.out).toBe(true)
      expect(w.clock).toBe(initial.clock + plan.time)
      for (const k of Object.keys(original)) expect(p.bag[k]).toBeUndefined()
      if (items[r.out].life) {
        expect(p.tools[r.out]).toBe(items[r.out].life)
        expect(p.bag[r.out]).toBeUndefined()
      } else expect(p.bag[r.out]).toBe(r.count)
      expect(r.cost).toEqual(original)
      const restored = decode(fileJSON(w))
      expect(restored.player).toEqual(p)
      expect(restored.book.recipes).toContain(r.out)
    }
  }, 18000)
  it('潜镜、抄网和海钓竿都是加成，未取得装备时仍能拿到第一份材料', () => {
    const w = makeWorld('survival', 842719)
    for (const o of w.objects.filter((o) => nodes[o.kind]?.marine)) {
      const meta = nodes[o.kind]
      const k = Object.keys(meta.yield)[0]
      w.player.x = o.x
      w.player.z = o.z
      w.player.tools = {}
      const a = collectPlan(w, o)
      expect(a.error).toBe('')
      if (!meta.bonus) continue
      w.player.tools[meta.bonus] = items[meta.bonus].life!
      const b = collectPlan(w, o)
      expect(b.goods[k]).toBeGreaterThan(a.goods[k])
      expect(b.time).toBeLessThan(a.time)
    }
  })
})

it('满包时明确负重缺口，不扣资源，先吃补给再采集', () => {
  const w = makeWorld('survival', 1, 0, '', 2)
  const o = w.objects.find((n) => n.id === 'start-vine')!
  Object.assign(w.player, { x: o.x, z: o.z })
  w.player.tools.pack = 1
  w.player.tools.axe = 12
  w.player.bag = { water: 3, fruit: 1, ammo: 5, wood: capacity(w) - 7 }
  const massBefore = mass(w.player.bag),
    stock = o.stock
  const { goods, error } = collectPlan(w, o)
  const over = massBefore + mass(goods) - capacity(w)
  expect(excess(w, goods)).toBe(over)
  expect(over).toBeGreaterThan(0)
  expect(error).toContain(String(over))
  expect(collect(w, o, noop).ok).toBe(false)
  expect(o.stock).toBe(stock)
  expect(mass(w.player.bag)).toBe(massBefore)
  expect(consume(w, 'fruit', noop).ok).toBe(true)
  expect(collect(w, o, noop).ok).toBe(true)
  expect(o.stock).toBe(stock - 1)
  expect(mass(w.player.bag)).toBeLessThanOrEqual(capacity(w))
})
