import { describe, expect, it } from 'vitest'
import { dist, point } from '../../src/core/math'
import { charts } from '../../src/data/charts'
import { generateIsland } from '../../src/game/islands'
import { pass, pathTo, stepTo } from '../../src/game/navigation'
import { makeWorld } from '../../src/game/state'

describe('低于行走高度的三角形边界不能被自动寻路跨过', () => {
  for (const [seed, id, x, z, endX, endZ] of [
    [7672952, 15, -9.375, -11.625, -9.75, -11.25],
    [7681851, 13, -13.125, -1.125, -13.125, -1.5],
  ]) {
    it(`${charts[id].name} · ${seed} · 双向绕行`, () => {
      const w = Object.assign(makeWorld('survival', seed), generateIsland(seed, id))
      w.atlas.current = id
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
