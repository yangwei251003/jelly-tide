import { describe, it, expect } from 'vitest'
import * as T from 'three'
import { point, stream } from '../../src/core/math'
import { Editor, type Brush } from '../../src/game/editor'
import { makeWorld } from '../../src/game/state'
import { N } from '../../src/game/terrain'
import { startAt } from '../../src/game/voyage'
import { chartTerrain } from '../../src/game/islands'
import { ElasticBed } from '../../src/game/elastic'
import { Landscape, pickSurface, refreshNormals } from '../../src/render/ground'
import type { Palette } from '../../src/render/materials'

function materials() {
  return {
    shared: { sea: { value: 0 } },
    solid: () => new T.ShaderMaterial(),
    water: () => new T.ShaderMaterial({ uniforms: { title: { value: 0 } } }),
  } as unknown as Palette
}
function diff(a: ArrayLike<number>, b: ArrayLike<number>) {
  expect(a.length).toBe(b.length)
  let max = 0
  for (let i = 0; i < a.length; i++) max = Math.max(max, Math.abs(a[i] - b[i]))
  return max
}

describe('地形网格和潮湿带的局部刷新', () => {
  it.each([0, 13])(
    '海域 %d · 跨岸、跨行、边界、升海后和完全回弹与完整重建一致',
    (id) => {
      const w = startAt(makeWorld('creative', 834), id)
      const e = new Editor(w)
      const mesh = new Landscape(materials(), w.ground)
      const buffers = ['position', 'normal', 'color', 'coat', 'weave'].map((name) => {
        const attr = mesh.geometry.getAttribute(name) as T.BufferAttribute
        return { name, attr, copy: attr.array.slice() }
      })
      let narrow = 0
      const check = () => {
        mesh.update()
        // Replay exactly the ranges queued between renders, also after a
        // sequence of substeps that never drew to the GPU.
        for (const { name, attr, copy } of buffers) {
          for (const { start, count } of attr.updateRanges) {
            expect(start).toBeGreaterThanOrEqual(0)
            expect(count).toBeGreaterThan(0)
            expect(start + count).toBeLessThanOrEqual(copy.length)
            if (count < copy.length) narrow++
            copy.set(attr.array.subarray(start, start + count), start)
          }
          expect(diff(copy, attr.array), name).toBe(0)
          attr.clearUpdateRanges()
        }
        const fresh = new Landscape(materials(), w.ground)
        // Compare to the actual area-weighted normals in Three.js, including
        // the far side of the strip, rather than a second call to our algorithm.
        fresh.geometry.computeVertexNormals()
        const expected = fresh.geometry.getAttribute('normal').array
        const actual = mesh.geometry.getAttribute('normal').array
        expect(diff(actual, expected)).toBeLessThan(0.000001)
        for (const kind of ['positions', 'colours', 'mix', 'lacquer', 'texels'] as const)
          expect(diff(mesh[kind], fresh[kind]), kind).toBe(0)
        expect(mesh.sea.position.y).toBe(w.ground.sea)
        expect(mesh.update()).toBe(false)
        fresh.dispose()
      }
      check()
      for (const [tool, x, z] of [
        ['raise', -27, -27],
        ['lower', 27, 27],
        ['paint', 3, -12],
        ['channel', -14, 9],
        ['ridge', -5, -6],
      ] as [Brush, number, number][]) {
        e.setTool(tool)
        e.size = 3.7
        e.soil = 8
        e.begin(point(x, z), 0.91)
        for (let k = 0; k < 5; k++) {
          e.advance(0.074)
          check()
        }
        e.drag(point(-x * 0.82, -z * 0.74))
        e.advance(0.013)
        check()
        e.end()
        check()
        for (let i = 0; i < 22; i++) {
          e.advance(0.105)
          mesh.update()
          if (i === 0 || i === 5 || i === 21) check()
        }
        expect(e.bed.moving).toBe(false)
        expect(e.back().ok).toBe(true)
        check()
        expect(e.back(true).ok).toBe(true)
        check()
      }
      for (const height of [-1.8, 2.6, 0]) {
        e.sea(height)
        e.end()
        check()
      }
      expect(narrow).toBeGreaterThan(0)
      expect(mesh.geometry.getAttribute('normal').count).toBe(N * N)
      mesh.dispose()
    },
    40000,
  )
})

it('矩形边界上的法线与全量刷新逐位相同，未触及的法线保持原值', () => {
  const g = chartTerrain(842719, 0),
    view = new Landscape(materials(), g)
  const p = view.positions,
    full = new Float32Array(p.length),
    partial = new Float32Array(p.length)
  refreshNormals(p, full, 0, N - 1)
  for (const [x, z, width, depth] of [
    [0, 0, 1, 1],
    [0, N - 1, 1, 1],
    [N - 1, 0, 1, 1],
    [N - 1, N - 1, 1, 1],
    [27, 16, 34, 21],
    [5, 0, 1, N],
    [0, 49, N, 1],
  ]) {
    partial.fill(-7)
    refreshNormals(p, partial, z, z + depth - 1, x, x + width - 1)
    for (let row = 0; row < N; row++)
      for (let col = 0; col < N; col++) {
        const inside = col >= x && col < x + width && row >= z && row < z + depth
        for (let k = 0; k < 3; k++) {
          const i = (row * N + col) * 3 + k
          if (!Object.is(partial[i], inside ? full[i] : -7))
            throw new Error(`更新范围 ${x} ${z} ${width} ${depth} 在 ${col} ${row} 分量 ${k} 不匹配`)
        }
      }
  }
  view.dispose()
})

// Keep the original full-mesh query as an oracle. Include clipped and grazing
// rays, cell edges, high water, active spring displacement and edited cliffs.
describe('指尖落点与 Three.js 完整拾取对照', () => {
  it('19 座岛的陆地、水面和临界掠射', () => {
    const random = stream(80771),
      ray = new T.Raycaster()
    ray.layers.enableAll()
    let tests = 0,
      maxError = 0,
      misses = 0
    for (let id = 0; id < 19; id++) {
      const g = chartTerrain(842719, id)
      const bed = new ElasticBed(g)
      const view = new Landscape(materials(), g)
      for (let stage = 0; stage < 2; stage++) {
        if (stage) {
          for (let j = 36; j < 61; j++)
            for (let i = 37; i < 60; i++) g.height[i + j * N] = (i + j) % 2 === 0 ? 6.75 : -3.65
          g.revision++
          g.sea = id % 2 ? 2.6 : -1.8
          bed.press(point(0, 0), 4.8, 0.9)
          bed.update(0.085)
          view.update()
        }
        view.land.updateMatrixWorld()
        view.sea.updateMatrixWorld()
        for (let k = 0; k < 64; k++) {
          const axis = k % 8
          const yaw = axis < 4 ? (axis * Math.PI) / 2 : random() * 2 * Math.PI
          const pitch = k % 6 === 0 ? Math.PI / 2 : k % 7 === 0 ? 0.085 : 0.32 + random() * 1.06
          const x =
            k < 6
              ? [-28.8, -0.6, 0, 0.6, 28.8, 28.80001][k]
              : k < 18
                ? (random() - 0.5) * 14
                : random() * 85 - 42.5
          const z = k < 6 ? -x : k < 18 ? (random() - 0.5) * 14 : random() * 80 - 40
          ray.ray.direction
            .set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
            .normalize()
          if (k < 6) ray.ray.direction.set(0, -1, 0)
          ray.ray.origin.set(x, 0, z).addScaledVector(ray.ray.direction, -91)
          ray.near = k > 40 && k % 5 === 0 ? 90 : 0
          ray.far = k > 40 && k % 3 === 0 ? 92 : Infinity
          const wet = k % 2 === 0
          const targets = wet ? [view.land, view.sea] : [view.land]
          const slow = ray.intersectObjects(targets, false)[0]?.point
          const fast = pickSurface(view, ray, wet)
          if (!!fast !== !!slow)
            throw new Error(JSON.stringify({ id, k, x, z, yaw, pitch, stage, slow, fast }))
          if (fast && slow)
            maxError = Math.max(maxError, Math.abs(slow.x - fast.x), Math.abs(slow.z - fast.z))
          else misses++
          tests++
        }
      }
      view.dispose()
    }
    console.log('触点射线', tests, '无交点', misses, '最大坐标差', maxError)
    expect(tests).toBe(2432)
    expect(misses).toBeGreaterThan(30)
    expect(maxError).toBeLessThan(0.0000001)
  }, 60000)
})
