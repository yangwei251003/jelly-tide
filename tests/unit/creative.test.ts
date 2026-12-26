import { describe, it, expect } from 'vitest'
import { makeWorld, toCreative } from '../../src/game/state'
import { Editor, adjustment, baseY } from '../../src/game/editor'
import { decode, Shelf } from '../../src/game/save'
import { point } from '../../src/core/math'
import { groundY } from '../../src/game/terrain'
const fresh = () => makeWorld('creative', 77268)
describe('创造工具', () => {
  it('一整笔连续编辑可撤回，历史跨越保存并可重做', () => {
    const w = fresh(),
      e = new Editor(w),
      g = w.ground,
      original = g.height.slice()
    e.setTool('raise')
    e.begin(point(-4, 9))
    for (let i = 1; i < 180; i++) e.drag(point(-4 + i / 20, 9 + Math.sin(i * 0.075)))
    e.end()
    expect(e.history.undo).toHaveLength(1)
    const changed = g.height.slice()
    expect(original).not.toEqual(changed)
    e.back()
    expect(g.height).toEqual(original)
    const other = decode(JSON.stringify(w)),
      e2 = new Editor(other)
    e2.back(true)
    expect(other.ground.height).toEqual(changed)
    e.setTool('paint')
    e.soil = 3
    e.begin(point(0, 9))
    e.end()
    expect(e.history.redo).toHaveLength(0)
    expect(g.paint.filter((v) => v === 3).length).toBeGreaterThan(0)
  })
  it('水边和陡坡拒绝建房，物体跟随地形，地形变化可定位问题', () => {
    const w = fresh(),
      e = new Editor(w),
      p = point(0, 10)
    e.choose('flowers')
    expect(e.place(p).ok).toBe(true)
    const o = e.current!
    const y = baseY(w, o)
    e.setTool('raise')
    e.strength = 0.9
    e.size = 1.3
    for (let i = 0; i < 4; i++) {
      e.begin(p)
      e.end()
    }
    expect(baseY(w, o)).toBeGreaterThan(y + 1)
    e.choose('hut')
    expect(e.check(point(25, -25))).toContain('靠水')
    expect(e.check(point(0.84, 10))).toContain('坡度')
    e.sea(2)
    e.end()
    const other = w.objects.find((t) => t.kind === 'drift')!
    expect(adjustment(w, other)).toContain('海水')
    e.back()
    expect(w.ground.sea).toBe(0)
  })
  it('摆放、移动、变换、复制、删除保持同一模型和数组顺序', () => {
    const w = fresh(),
      e = new Editor(w),
      before = w.objects.length
    e.choose('starfish')
    expect(e.place(point(0, 10)).ok).toBe(true)
    const orig = { ...e.current! }
    e.setTool('move')
    expect(e.place(point(-0.46, 11.794)).ok).toBe(true)
    expect(e.transform(1.5, 1.125).ok).toBe(true)
    e.duplicate()
    expect(e.place(point(0.53, 12.375)).ok).toBe(true)
    const copy = e.selected,
      items = structuredClone(w.objects)
    expect(w.objects.length).toBe(before + 2)
    expect(copy).not.toBe(orig.id)
    e.select(orig.id)
    e.delete()
    e.back()
    expect(w.objects).toEqual(items)
    e.back(true)
    expect(w.objects.some((o) => o.id === orig.id)).toBe(false)
    e.back()
    e.back()
    e.back()
    e.back()
    expect(e.current).toEqual(orig)
    e.back()
    expect(w.objects.length).toBe(before)
  })
  it('80 笔撤销重做、平滑、降低和整平，压缩存档完整回放', () => {
    const w = fresh(),
      e = new Editor(w),
      map = new Map<string, string>()
    const s = new Shelf({
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => map.set(k, v),
      removeItem: (k) => map.delete(k),
    })
    const p = point(0, 10)
    const y = groundY(w.ground, 0, 10)
    e.setTool('lower')
    e.begin(p)
    e.end()
    expect(groundY(w.ground, 0, 10)).toBeLessThan(y)
    e.setTool('smooth')
    e.begin(p)
    e.end()
    e.setTool('flatten')
    e.begin(p)
    e.drag(point(2, 11))
    e.end()
    for (let i = 0; i < 90; i++) {
      e.setTool(i % 2 ? 'raise' : 'lower')
      e.begin(point(i / 20, 9.6))
      e.end()
    }
    expect(e.history.undo.length).toBe(80)
    s.write(1, w)
    const live = s.read(1).world!,
      loaded = new Editor(live)
    for (let i = 0; i < 80; i++) expect(loaded.back().ok).toBe(true)
    expect(loaded.back().ok).toBe(false)
    for (let i = 0; i < 80; i++) expect(loaded.back(true).ok).toBe(true)
    expect(live.ground.height).toEqual(w.ground.height)
  })
  it('生存世界的副本独立，不共享地形或容器引用', () => {
    const s = makeWorld('survival', 41),
      copy = toCreative(s, '副本')
    copy.ground.height[0] = 5
    copy.objects.pop()
    expect(s.ground.height[0]).not.toBe(5)
    expect(s.friends).toHaveLength(3)
    expect(s.objects.some((o) => o.kind === 'tuan')).toBe(false)
  })
})
