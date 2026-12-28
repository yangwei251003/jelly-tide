import { describe, expect, it } from 'vitest'
import { dist, point } from '../../src/core/math'
import { charts } from '../../src/data/charts'
import { chartTerrain, generateIsland } from '../../src/game/islands'
import { pass, pathTo, stepTo } from '../../src/game/navigation'
import { Game } from '../../src/game/game'
import { makeWorld, origin } from '../../src/game/state'

describe('低于行走高度的三角形边界不能被自动寻路跨过', () => {
  for (const [seed, id, x, z, endX, endZ] of [
    [7672952, 15, -9.375, -11.625, -9.75, -11.25],
    [7681851, 13, -13.125, -1.125, -13.125, -1.5],
  ]) {
    it(`${charts[id].name} · ${seed} · 双向绕行`, () => {
      const w = Object.assign(makeWorld('survival', seed), generateIsland(seed, id))
      w.atlas.current = id
      // These two recorded V2 shoals are dry on the new coastline. Pin the original height field.
      w.ground = chartTerrain(seed, id, null)
      const p = point(x, z),
        q = point(endX, endZ)
      const blend = (a: typeof p, b: typeof p, t: number) =>
        point(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)
      // Both grid nodes and the midpoint pass the old test.
      expect(pass(w, p, w.objects, 0.105)).toBe(true)
      expect(pass(w, q, w.objects, 0.105)).toBe(true)
      expect(pass(w, blend(p, q, 0.5), w.objects, 0.032)).toBe(true)
      expect(pass(w, blend(p, q, id === 15 ? 0.6 : 0.2))).toBe(false)
      // A single sprint or dodge can span the same gap. Sliding along a dry
      // axis is legal, but a step cannot land on the other side of the dip.
      const a0 = blend(p, q, id === 15 ? 0.52 : 0.05)
      const a1 = blend(p, q, id === 15 ? 0.68 : 0.31)
      expect(pass(w, a0) && pass(w, a1)).toBe(true)
      expect(dist(a0, a1)).toBeLessThan(0.11)
      const foot = { ...a0 }
      stepTo(w, foot, a1.x - a0.x, a1.z - a0.z)
      expect(dist(foot, a1)).toBeGreaterThan(0.01)
      expect(pass(w, foot)).toBe(true)
      w.mode = 'creative'
      const free = { ...a0 }
      stepTo(w, free, a1.x - a0.x, a1.z - a0.z)
      expect(dist(free, a1)).toBeLessThan(1e-6)
      w.mode = 'survival'
      for (const [start, end] of [
        [p, q],
        [q, p],
      ]) {
        const route = pathTo(w, end, 0.015, start)
        expect(route.length).toBeGreaterThan(1)
        let a = start
        for (const b of route) {
          for (let i = 1; i <= 64; i++) if (!pass(w, blend(a, b, i / 64))) throw Error('经过潮线以下')
          a = b
        }
        expect(dist(a, end)).toBeLessThan(0.015)
      }
    })
  }
})

describe('从海产点边缘的窄沙洲回到营地', () => {
  for (const [seed, id, x, z, endX, endZ] of [
    [7686705, 16, -16.875, 22.5, 18, 12],
    [7700458, 11, 22.875, 23.625, -20, 15],
    [7702885, 12, -4.125, -22.875, 18, 17],
    [7702885, 13, 12, 10.5, -20, 18],
  ]) {
    it(`${charts[id].name} · ${seed} · 余量不足仍可全程走旱路`, () => {
      const w = Object.assign(makeWorld('survival', seed), generateIsland(seed, id))
      w.atlas.current = id
      let a = point(x, z)
      const end = point(endX, endZ)
      expect(pass(w, a)).toBe(true)
      expect(pass(w, a, w.objects, 0.105)).toBe(false)
      const route = pathTo(w, end, 0.38, a)
      expect(route.length).toBeGreaterThan(0)
      for (const b of route) {
        for (let i = 1; i <= 32; i++) {
          if (!pass(w, point(a.x + ((b.x - a.x) * i) / 32, a.z + ((b.z - a.z) * i) / 32)))
            throw Error('跨过潮线或障碍')
        }
        a = b
      }
      expect(dist(a, end)).toBeLessThanOrEqual(0.38)
    })
  }
})

describe('从只比潮线高一点的主岛滩尖退到桥面', () => {
  for (const [seed, level, x, z] of [
    [842719, 0, 10.104512209981769, -0.7813885307502105],
    [4294967295, 0, -10.5, -0.75],
    [4294967295, 1, -10.5, -0.75],
    [4294967295, 2, -10.5, -0.75],
  ] as const) {
    it(`${seed} · ${level} · 过桥回营`, () => {
      const w = makeWorld('survival', seed, 0, '', level)
      w.gates = [true, true, false]
      w.lesson = 3
      w.enemies = []
      Object.assign(w.player, point(x, z))
      expect(pass(w, w.player)).toBe(true)
      const g = new Game(w)
      expect(g.walkTo(origin(w)).ok).toBe(true)
      expect(g.waterPath).toBe(false)
      for (let n = 0; n < 600 && g.path.length; n++) {
        g.tick()
        if (!pass(w, w.player)) throw Error('没有踩稳桥面')
      }
      expect(dist(w.player, origin(w))).toBeLessThan(0.43)
    })
  }
})
