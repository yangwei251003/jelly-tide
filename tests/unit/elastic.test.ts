import { describe, it, expect } from 'vitest'
import { Editor, type Brush } from '../../src/game/editor'
import { ElasticBed, surfaceY } from '../../src/game/elastic'
import { makeWorld, object } from '../../src/game/state'
import { groundY, half, N, spacing } from '../../src/game/terrain'
import { baseY } from '../../src/game/editor'
import { point } from '../../src/core/math'
import { decode } from '../../src/game/save'
import { startAt } from '../../src/game/voyage'

describe('可塑地表与弹性响应', () => {
  it.each(['raise', 'lower'] as const)('%s 首个微小时间片保留压力余数，只有地形变化才刷新高度', (tool) => {
    const w = makeWorld('creative', 842719)
    const editor = new Editor(w)
    const g = w.ground
    const initial = g.height.slice()
    const revision = g.revision
    editor.setTool(tool)
    editor.begin(point(0, 0), 0.65)
    editor.advance(0.1)
    editor.advance(0.1)
    // Cross the stationary hold threshold by just one microsecond. The
    // initial dose is below the terrain's 0.001 quantisation.
    editor.advance(0.016001)
    expect(editor.painting).toBe(true)
    expect(editor.bed.moving).toBe(true)
    expect(g.height).toEqual(initial)
    expect(g.revision).toBe(revision)
    editor.advance(0.018)
    expect(g.height).not.toEqual(initial)
    expect(g.revision).toBe(revision + 1)
    editor.finishGesture()
    expect(g.height).toEqual(initial)
    expect(g.revision).toBe(revision + 2)
    expect(editor.history.undo).toHaveLength(0)
  })

  it('重复绘制相同材质和重复潮位采样不会触发空更新', () => {
    const w = makeWorld('creative', 842719)
    const e = new Editor(w)
    const g = w.ground
    g.paint.fill(4)
    const rev = g.revision
    e.setTool('paint')
    e.soil = 4
    e.begin(point(0, 0))
    for (let i = 0; i < 90; i++) e.advance(1 / 30)
    e.end()
    expect(g.revision).toBe(rev)
    expect(e.history.undo).toHaveLength(0)
    e.sea(g.sea)
    e.sea(g.sea + 0.0001)
    expect(g.revision).toBe(rev)
    e.sea(0.31)
    e.sea(0.31)
    e.end()
    expect(g.revision).toBe(rev + 1)
    expect(e.history.undo).toHaveLength(1)
  })

  it.each([30, 60, 120])('%i Hz 连压、松开、阻尼回弹与贴地接触', (fps) => {
    const w = makeWorld('creative', 834)
    const e = new Editor(w),
      g = w.ground,
      p = point(0, 9.6),
      pin = object('post', 'test', p.x, p.z)
    const limit = half + (half + 16) * N,
      initial = g.height[limit]
    e.size = 2.75
    e.strength = 0.25
    e.setTool('raise')
    e.begin(p, 0.75)
    for (let n = 0; n < Math.round(fps * 0.17); n++) e.advance(1 / fps)
    expect(surfaceY(g, p.x, p.z)).toBeLessThan(initial - 0.18)
    expect(g.height[limit]).toBe(initial)
    for (let n = 0; n < fps; n++) {
      e.advance(1 / fps)
      expect(baseY(w, pin)).toBeCloseTo(g.height[limit] + e.bed.y[limit], 5)
    }
    e.end()
    const committed = g.height.slice()
    expect(committed[limit]).toBeGreaterThan(initial + 0.85)
    expect(e.history.undo).toHaveLength(1)
    expect(decode(JSON.stringify(w)).ground.height).toEqual(committed)
    let peak = -1,
      tail = 0,
      velocity = 0
    for (let n = 0; n < fps * 2.5; n++) {
      e.advance(1 / fps)
      const val = e.bed.y[limit]
      peak = Math.max(peak, val)
      if (n >= fps) tail = Math.max(tail, Math.abs(val))
      velocity = Math.max(velocity, Math.abs(e.bed.velocity[limit]))
      expect(Number.isFinite(val) && Math.abs(val) < 0.44).toBe(true)
      expect(baseY(w, pin)).toBeCloseTo(g.height[limit] + val, 5)
    }
    expect(peak).toBeGreaterThan(0.03)
    expect(tail).toBeLessThan(0.005)
    expect(velocity).toBeLessThan(6)
    expect(e.bed.moving).toBe(false)
    expect(g.height).toEqual(committed)
    expect(baseY(w, pin)).toBeCloseTo(g.height[limit], 5)
    console.log('弹性', fps, { press: initial, committed: committed[limit], peak, tail, velocity })
  })
  it('快速划过 48 个场景单位，不漏格，不反转三角网格，不遗忘最终高度', () => {
    const w = makeWorld('creative', 373),
      g = w.ground,
      e = new Editor(w)
    const z = spacing * 16,
      before = g.height.slice()
    e.size = 1.15
    e.strength = 0.55
    e.setTool('raise')
    e.begin(point(-24, z))
    e.advance(0.05)
    e.drag(point(24, z))
    e.advance(0.033)
    e.end()
    const shape = g.height.slice()
    for (let i = half - 40; i <= half + 40; i++) {
      const k = i + (half + 16) * N
      expect(g.height[k]).toBeGreaterThan(before[k])
      expect(Number.isFinite(e.bed.y[k]) && Math.abs(e.bed.y[k]) > 0).toBe(true)
    }
    for (let n = 0; n < 160; n++) e.advance(1 / 60)
    expect(g.height).toEqual(shape)
    expect(g.height.every((h) => Number.isFinite(h) && h <= 6.75 && h >= -3.65)).toBe(true)
    e.back()
    expect(g.height).toEqual(before)
    e.back(true)
    expect(g.height).toEqual(shape)
  })
  it('反复逆向拖动，骤停、掉帧和低动态模式下残差归零', () => {
    const w = startAt(makeWorld('creative', 312), 12),
      e = new Editor(w)
    const g = w.ground
    for (let n = 0; n < 100; n++) {
      e.size = 0.8 + (n % 7)
      e.strength = 0.21 + (n % 9) * 0.085
      e.setTool(n % 2 ? 'lower' : 'raise')
      e.begin(point(-11, n % 3), 1)
      e.drag(point(8, n % 4))
      e.drag(point(-4, n % 5))
      e.advance(n % 12 ? 0.023 : 0.245, n % 9 === 0)
      e.end()
    }
    expect(e.history.undo.length).toBe(80)
    const changed = g.height.slice()
    for (let n = 0; n < 300; n++) e.advance(1 / 90)
    expect(e.bed.y.every((y) => y === 0)).toBe(true)
    expect(e.bed.velocity.every((v) => v === 0)).toBe(true)
    expect(g.height).toEqual(changed)
    expect(g.height.every((y) => Number.isFinite(y) && y <= 6.75 && y >= -3.65)).toBe(true)
  })
  it('固定步长，以三种显示频率回放同一按压，1.5 秒时位移一致', () => {
    const outcomes = [30, 60, 120].map((fps) => {
      const g = makeWorld('creative', 973).ground,
        b = new ElasticBed(g)
      b.press(point(0, 0), 2, 0.77)
      for (let n = 0; n < fps; n++) b.update(1 / fps)
      b.release()
      for (let n = 0; n < fps * 0.5; n++) b.update(1 / fps)
      return b.y
    })
    expect(outcomes[0]).toEqual(outcomes[1])
    expect(outcomes[2]).toEqual(outcomes[1])
  })
  it('独立用途 · 开渠、筑堤、梯田、推土、拓印、原貌', () => {
    const w = makeWorld('creative', 763),
      g = w.ground,
      e = new Editor(w)
    e.size = 2.7
    e.strength = 1
    const at = (x: number, z = 9.6) => groundY(g, x, z)
    const use = (t: Brush, x: number, z = 9.6) => {
      e.setTool(t)
      e.begin(point(x, z))
      e.end()
    }
    const initial = at(0)
    use('channel', 0)
    expect(at(0)).toBeLessThan(g.sea)
    expect(at(1.8)).toBeGreaterThan(initial)
    use('restore', 0)
    expect(at(0)).toBeCloseTo(initial, 3)
    use('ridge', 0)
    expect(at(0)).toBeGreaterThan(initial + 1.25)
    e.terrace = 0.6
    use('terrace', 0)
    expect(at(0) / 0.6).toBeCloseTo(Math.round(at(0) / 0.6), 3)
    e.soil = 7
    use('paint', 0)
    use('stamp', 0)
    const source = at(0)
    use('stamp', 6)
    expect(at(6)).toBeCloseTo(source, 3)
    expect(g.paint[half + 10 + (half + 16) * N]).toBe(7)
    const before = at(2.4)
    e.setTool('drag')
    e.begin(point(0, 9.6))
    e.drag(point(3, 9.6))
    e.end()
    expect(at(2.4)).toBeGreaterThan(before + 0.25)
    expect(e.back().ok).toBe(true)
    expect(at(2.4)).toBeCloseTo(before, 4)
    expect(decode(JSON.stringify(w)).ground.paint).toEqual(g.paint)
  })
})

it.each(['raise', 'paint'] as const)('长按 %s 后改用双指或取消，不应写入孤立笔点', (tool) => {
  const w = makeWorld('creative', 834)
  const e = new Editor(w)
  const p = point(0, 9.6)
  const snapshot = () => JSON.stringify([w.ground.height, w.ground.paint, w.ground.sea, e.history])
  e.setTool('lower')
  e.begin(point(-3, 9))
  e.end()
  e.begin(point(3, 9))
  e.end()
  expect(e.back().ok).toBe(true)
  expect(e.history.redo).toHaveLength(1)
  e.setTool(tool)
  e.soil = 11
  const before = snapshot()
  e.begin(p)
  for (let i = 0; i < 9; i++) e.advance(0.09)
  e.drag(point(0.08, 9.6))
  expect(e.changes.size).toBeGreaterThan(0)
  const revision = w.ground.revision
  e.finishGesture()
  expect(snapshot() === before, '还原地形和材质，同时保留已有撤销与重做').toBe(true)
  expect(w.ground.revision).toBeGreaterThan(revision)
  expect(e.painting).toBe(false)
  expect(e.changes.size).toBe(0)
  e.finishGesture()
  expect(snapshot() === before).toBe(true)

  // A deliberate drag already travelled a full brush interval. Keep its history.
  e.begin(p)
  e.drag(point(4, 9.6))
  e.finishGesture()
  expect(e.history.undo).toHaveLength(2)
  expect(e.history.redo).toHaveLength(0)
  expect(e.history.undo.at(-1)?.cells?.length).toBeGreaterThan(1)
  expect(e.back().ok).toBe(true)
  expect(e.back(true).ok).toBe(true)
  e.begin(point(-4, 10))
  e.end()
  expect(e.history.undo).toHaveLength(3)
})

it('按住抬高和降低时每帧连续累积，30/60/120 Hz 下的结果一致，短按只改一次', () => {
  for (const tool of ['raise', 'lower'] as const) {
    const sign = tool === 'raise' ? 1 : -1
    const results: number[] = []
    for (const hz of [30, 60, 120]) {
      const w = makeWorld('creative', 834),
        e = new Editor(w)
      const p = point(0, 9.6),
        k = half + (half + 16) * N
      const initial = w.ground.height[k]
      e.size = 2.75
      e.strength = 0.45
      e.setTool(tool)
      e.begin(p, 0.75)
      let last = initial
      for (let n = 0; n < 1.2 * hz; n++) {
        e.advance(1 / hz)
        const h = w.ground.height[k]
        const delta = (h - last) * sign
        expect(delta).toBeGreaterThanOrEqual(0)
        expect(delta).toBeLessThanOrEqual((0.62 * e.strength) / 0.108 / hz + 0.00101)
        last = h
      }
      e.end()
      results.push((w.ground.height[k] - initial) * sign)
      expect(e.history.undo).toHaveLength(1)
      expect(e.back().ok).toBe(true)
      for (const hold of [0.05, 0.22, 0.25, 0.303]) {
        e.begin(p, 0.75)
        let elapsed = 0
        while (elapsed < hold - 1e-6) {
          e.advance(Math.min(hold - elapsed, 1 / hz))
          elapsed += 1 / hz
        }
        e.end()
        expect((w.ground.height[k] - initial) * sign).toBeCloseTo(0.62 * e.strength, 3)
        expect(e.back().ok).toBe(true)
      }
    }
    expect(results[0]).toBeCloseTo(2.542, 3)
    expect(results).toEqual([results[0], results[0], results[0]])
  }
})
