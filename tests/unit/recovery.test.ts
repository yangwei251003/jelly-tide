import { it, expect } from 'vitest'
import { dist } from '../../src/core/math'
import { charts, site, goalId } from '../../src/data/charts'
import { makeWorld, object, origin } from '../../src/game/state'
import { Editor } from '../../src/game/editor'
import { bridgePose } from '../../src/game/structures'
import { pass, pathTo, floorAt } from '../../src/game/navigation'
import { travel, setExploring, packingList } from '../../src/game/voyage'
import { Shelf, prefix, decode } from '../../src/game/save'
import { fileJSON, snapshotKeys } from '../../src/game/snapshots'
import { wear } from '../../src/game/time'
import { itemName, items } from '../../src/data/catalog'

it('故障注入，停泊岛写入失败与主副本损坏不能覆盖可恢复的上一代', () => {
  const values = new Map<string, string>()
  const key = prefix + 2
  let fault = ''
  const db = new Shelf({
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => {
      if (fault && (k === fault || (fault === 'map' && k.includes('.island.')))) throw Error('模拟写入中断')
      values.set(k, v)
    },
    removeItem: (k) => {
      values.delete(k)
    },
  })
  const survival = makeWorld('survival', 132)
  db.write(1, survival)
  const previous = values.get(prefix + 1)
  const w = makeWorld('creative', 1234)
  w.ground.height[4822] = 0.371678449
  expect(travel(w, 15).ok).toBe(true)
  const e = new Editor(w)
  e.setTool('channel')
  e.begin(origin(w))
  e.drag({ x: 1, z: -3 })
  e.end()
  db.write(2, w)
  const stored = fileJSON(w)
  expect(fileJSON(db.read(2).world!) === stored).toBe(true)
  expect(travel(w, 9).ok).toBe(true)
  for (fault of ['map', `${key}.pending`, `${key}.bak`, key]) {
    expect(() => db.write(2, w)).toThrow()
    expect(fileJSON(db.read(2).world!) === stored).toBe(true)
    expect(values.has(`${key}.pending`)).toBe(false)
    expect(values.get(prefix + 1)).toBe(previous)
  }
  fault = ''
  db.write(2, w)
  const written = fileJSON(w)
  const refs = snapshotKeys(key, values.get(key)!)
  expect(refs).toHaveLength(2)
  expect(fileJSON(db.read(2).world!) === written).toBe(true)
  const damaged = refs.find((k) => k.includes('.island.15.'))!
  values.set(damaged, 'z!broken')
  const fallback = db.read(2)
  expect(fallback.issue).toContain('恢复')
  expect(fileJSON(fallback.world!) === stored).toBe(true)
  db.write(2, fallback.world!)
  expect(fileJSON(db.read(2).world!) === stored).toBe(true)
  expect(values.get(prefix + 1)).toBe(previous)
  for (let i = 0; i < 7; i++) {
    travel(w, i % 2 ? 9 : 15)
    const edit = new Editor(w)
    edit.setTool('raise')
    edit.begin(origin(w))
    edit.end()
    db.write(2, w)
  }
  expect([...values.keys()].filter((k) => k.includes('.island.')).length).toBeLessThanOrEqual(4)
})

it('无敌行走绕开巨型建筑，出生点被覆盖时落到最近空地', () => {
  const w = makeWorld('creative', 871)
  const a = { x: w.player.x, z: w.player.z }
  w.objects.push(object('hut', 'extra', a.x, a.z, 2.35))
  expect(pass(w, a)).toBe(false)
  setExploring(w, true)
  expect(pass(w, w.player)).toBe(true)
  expect(dist(a, w.player)).toBeGreaterThan(3)
  expect(dist(a, w.player)).toBeLessThan(5)
  for (const c of charts.slice(1)) {
    expect(travel(w, c.id).ok).toBe(true)
    for (const [i, j] of c.jobs.entries()) {
      const p = site(c, j.at)
      expect(pathTo(w, p, 1.78).length > 0 || dist(w.player, p) <= 1.78, c.name + goalId(i)).toBe(true)
    }
  }
}, 25000)

it('出航准备和耐久警告与实际损耗一致，创造无损耗', () => {
  const w = makeWorld('survival', 873)
  const c = charts.find((q) => q.jobs.some((j) => j.gear))!
  const id = c.jobs.find((j) => j.gear)!.gear!
  expect(packingList(w, c).missing).toContain(itemName(id))
  const start = Math.max(3, Math.ceil(items[id].life! * 0.2))
  w.player.tools[id] = start + 1
  const warnings: string[] = []
  wear(w, id, (e) => {
    if (e.type === 'notice') warnings.push(e.text)
  })
  expect(warnings[0]).toContain(String(start))
  expect(packingList(w, c).low[0]).toContain(itemName(id))
  const free = makeWorld('creative', 352)
  const left = free.player.tools[id]
  wear(free, id, () => {}, 30)
  expect(free.player.tools[id]).toBe(left)
})

it('跨岛重进时，潮位、时间、光照、天气和环境开关按岛隔离', () => {
  const w = makeWorld('creative', 5757)
  expect(travel(w, 13).ok).toBe(true)
  const e = new Editor(w)
  e.sea(1.525)
  e.end()
  e.lighting('time', 1145)
  e.lighting('weather', 3)
  e.lighting('sky', 2)
  e.lighting('active', 0)
  expect(travel(w, 8).ok).toBe(true)
  expect(w.editor).toMatchObject({ time: 630, sky: 0, active: true })
  expect(w.weather).toBe(charts[8].weather)
  e.sea(-1.2)
  e.end()
  e.lighting('time', 431)
  e.lighting('weather', 1)
  const v = decode(fileJSON(w))
  expect(travel(v, 13).ok).toBe(true)
  expect(v.editor).toMatchObject({ time: 1145, sky: 2, active: false })
  expect([v.weather, v.ground.sea]).toEqual([3, 1.525])
  expect(travel(v, 8).ok).toBe(true)
  expect(v.editor).toMatchObject({ time: 431, sky: 0, active: true })
  expect([v.weather, v.ground.sea]).toEqual([1, -1.2])
})
it('斜桥旋转、缩放和岸线抬升后脚底不穿过桥面', () => {
  const w = makeWorld('creative', 893)
  expect(travel(w, 13).ok).toBe(true)
  const o = object('bridge', 'custom', w.player.x, w.player.z, 1.2, 0.872)
  w.objects.push(o)
  for (const angle of [0.872, 0, -1.785, Math.PI, 4.728]) {
    o.angle = angle
    for (const s of [0.7, 1.2, 2.1]) {
      o.scale = s
      const e = new Editor(w)
      e.setTool('raise')
      e.begin({ x: o.x + Math.sin(angle) * s * 2.53, z: o.z + Math.cos(angle) * s * 2.53 })
      e.end()
      const pose = bridgePose(w, o)
      for (let i = -10; i <= 10; i++) {
        const d = i * 0.252 * s
        const loc = { x: o.x + d * Math.sin(angle), z: o.z + d * Math.cos(angle) }
        expect(floorAt(w, loc) + 1e-6).toBeGreaterThanOrEqual(
          pose.fixedY - d * Math.tan(pose.pitch) + 0.032 * s,
        )
      }
    }
  }
})
