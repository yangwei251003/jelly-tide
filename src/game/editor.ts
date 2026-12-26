import { clamp, dist, lerp, round3, smooth, type Point } from '../core/math'
import { library, tune, assetName, builds, radius } from '../data/world'
import { findBy, object, type Edit, type PainterChange, type World, type Placed } from './state'
import { N, half, spacing, groundY, slope, soils } from './terrain'
import { siteError } from './navigation'
import { no, yes, type Result } from './events'
export type Brush = 'raise' | 'lower' | 'flatten' | 'smooth' | 'paint'
export type Tool = Brush | 'select' | 'place' | 'move' | 'orbit'
export const toolNames: Record<Tool, string> = {
  raise: '抬高',
  lower: '降低',
  flatten: '整平',
  smooth: '平滑',
  paint: '绘制',
  select: '选择',
  place: '摆放',
  move: '移动',
  orbit: '镜头',
}
export const isBrush = (t: Tool): t is Brush => ['raise', 'lower', 'flatten', 'smooth', 'paint'].includes(t)
const floatKinds = ['boat', 'bridge', 'dock', 'shoal']
// A plank spans both banks. Re-sample both end points after terraforming.
export function bridgePose(w: World, o: Placed) {
  const span = 5.06 * o.scale
  const dx = 0.5 * span * Math.sin(o.angle),
    dz = 0.5 * span * Math.cos(o.angle)
  const water = w.ground.sea
  const a = Math.max(water, groundY(w.ground, o.x - dx, o.z - dz))
  const b = Math.max(water, groundY(w.ground, o.x + dx, o.z + dz))
  return {
    fixedY: (a + b) / 2 + 0.137,
    pitch: -Math.atan2(b - a, span),
    stretch: Math.hypot(span, b - a) / span,
  }
}
export function baseY(w: World, o: Placed) {
  const y = groundY(w.ground, o.x, o.z)
  if (w.mode === 'survival') return o.fixedY ?? y
  if (o.kind === 'bridge') return bridgePose(w, o).fixedY
  if (floatKinds.includes(o.kind)) return Math.max(y, w.ground.sea + 0.027)
  if (o.kind === 'coral' || o.id.startsWith('reef')) return Math.max(y, w.ground.sea - 0.28)
  return y
}
export function adjustment(w: World, o: Placed) {
  if (o.kind === 'bridge') {
    const pose = bridgePose(w, o)
    if (Math.abs(pose.pitch) > 0.58) return '两岸高度差太大'
    for (let i = -2; i <= 2; i++) {
      const d = i * o.scale * 0.875
      if (
        groundY(w.ground, o.x + d * Math.sin(o.angle), o.z + d * Math.cos(o.angle)) >
        pose.fixedY - d * Math.tan(pose.pitch) + 0.22
      )
        return '桥面被地形遮挡'
    }
  }
  if (floatKinds.includes(o.kind) || o.kind === 'coral' || o.id.startsWith('reef')) return ''
  // Shore arches have pilings, and shrubs anchor with a narrow root, unlike a floor slab.
  const broad = builds[o.kind] || o.kind === 'hut' || o.kind === 'signal'
  const footprint = broad ? radius(o.kind) * 0.74 : 0.127
  const f = slope(w.ground, o.x, o.z, o.scale * footprint)
  if (f.lo < w.ground.sea - 0.013) return '被海水覆盖'
  if (f.range > (broad ? 0.53 : 0.43)) return '地面过陡'
  return ''
}
export class Editor {
  tool: Tool = 'orbit'
  size = 2.2
  strength = 0.45
  soil = 2
  asset = 'palm'
  variant = 1
  angle = 0
  scale = 1
  selected = ''
  changes = new Map<number, PainterChange>()
  private flattenLevel = 0
  private last: Point | null = null
  private seaStart: number | null = null
  constructor(public w: World) {
    if (w.mode !== 'creative') throw new Error('只有创造地图可以编辑')
  }
  get current() {
    return findBy(this.w, this.selected)
  }
  get history() {
    return this.w.editor
  }
  get painting() {
    return this.last !== null
  }
  private record(h: Edit) {
    this.history.undo.push(h)
    if (this.history.undo.length > tune.history) this.history.undo.shift()
    this.history.redo.length = 0
  }
  setTool(tool: Tool) {
    this.end()
    this.tool = tool
    if (tool !== 'move' && tool !== 'select') this.selected = ''
  }
  begin(p: Point) {
    if (!isBrush(this.tool)) return
    this.end()
    this.flattenLevel = groundY(this.w.ground, p.x, p.z)
    this.last = { ...p }
    this.paint(p)
  }
  drag(p: Point) {
    if (!this.last || !isBrush(this.tool)) return
    const d = dist(this.last, p)
    if (d < 0.109) return
    const n = Math.min(65, Math.ceil(d / Math.max(this.size * 0.29, 0.23)))
    for (let k = 1; k <= n; k++)
      this.paint({ x: lerp(this.last.x, p.x, k / n), z: lerp(this.last.z, p.z, k / n) })
    this.last = { ...p }
  }
  private paint(p: Point) {
    const g = this.w.ground
    const u = p.x / spacing + half,
      v = p.z / spacing + half
    const r = clamp(this.size, 0.67, 6) / spacing,
      b = clamp(this.strength, 0.05, 1)
    const h = this.tool === 'smooth' ? g.height.slice() : g.height
    for (let j = Math.max(1, Math.floor(v - r)); j <= Math.min(N - 2, Math.ceil(v + r)); j++) {
      for (let i = Math.max(1, Math.floor(u - r)); i <= Math.min(N - 2, Math.ceil(u + r)); i++) {
        const t = Math.hypot(i - u, j - v) / r
        if (t > 1) continue
        const k = j * N + i,
          weight = (1 - smooth(0.02, 1, t)) * b
        const change = this.changes.get(k) ?? {
          i: k,
          before: h[k],
          after: h[k],
          soil: g.paint[k],
          newSoil: g.paint[k],
        }
        let result = h[k]
        if (this.tool === 'paint') {
          if (t < 0.94) change.newSoil = clamp(Math.floor(this.soil), 0, soils.length - 1)
        } else if (this.tool === 'smooth') {
          const average =
            (h[k - 1] +
              h[k + 1] +
              h[k + N] +
              h[k - N] +
              0.5 * (h[k - N - 1] + h[k - N + 1] + h[k + N - 1] + h[k + N + 1])) /
            6
          result = lerp(h[k], average, weight)
        } else if (this.tool === 'flatten')
          result = lerp(h[k], this.flattenLevel, Math.min(1, weight * 1.79))
        else result += (this.tool === 'raise' ? 1 : -1) * 0.62 * weight
        const height = round3(clamp(result, -3.65, 5.9))
        if (height === g.height[k] && change.newSoil === g.paint[k]) continue
        change.after = height
        g.height[k] = height
        g.paint[k] = change.newSoil
        this.changes.set(k, change)
      }
    }
    g.revision++
  }
  end() {
    if (this.last) {
      const cells = Array.from(this.changes.values()).filter(
        (c) => c.before !== c.after || c.soil !== c.newSoil,
      )
      if (cells.length) this.record({ label: toolNames[this.tool], cells })
      this.changes.clear()
      this.last = null
    }
    const s = this.seaStart
    if (s !== null && s !== this.w.ground.sea) this.record({ label: '潮位', sea: [s, this.w.ground.sea] })
    this.seaStart = null
  }
  sea(value: number) {
    this.seaStart ??= this.w.ground.sea
    this.w.ground.sea = round3(clamp(value, -1.8, 2.6))
    this.w.ground.revision++
  }
  lighting(kind: 'time' | 'sky' | 'weather' | 'active', value: number) {
    if (kind === 'time') this.w.editor.time = Math.floor(clamp(value, 0, 1439))
    if (kind === 'sky') this.w.editor.sky = Math.floor(clamp(value, 0, 3))
    if (kind === 'weather') this.w.weather = Math.floor(clamp(value, 0, 3))
    if (kind === 'active') this.w.editor.active = !!value
  }
  select(id: string) {
    this.setTool('select')
    this.selected = id
    const o = this.current
    this.angle = o?.angle ?? 0
    this.scale = o?.scale ?? 1
  }
  choose(kind: string) {
    if (!library.includes(kind)) return
    this.setTool('place')
    this.asset = kind
    this.variant = 1
    this.scale = 1
    this.angle = 0
  }
  preview(p: Point): Placed {
    const current = this.current
    if (this.tool === 'move' && current) return { ...current, ...p, scale: this.scale, angle: this.angle }
    return {
      ...object(this.asset, `c${this.w.serial}`, p.x, p.z, this.scale, this.angle),
      level: this.variant,
    }
  }
  check(p: Point) {
    return siteError(this.w, this.preview(p), this.tool === 'move' ? this.selected : '')
  }
  place(p: Point): Result {
    if (this.tool !== 'move' && this.tool !== 'place') return no('先选一件物品')
    const o = this.preview({ x: round3(p.x), z: round3(p.z) })
    const err = this.check({ x: o.x, z: o.z })
    if (err) return no(err)
    if (this.tool === 'move') {
      const before = this.current
      if (!before) return no('待移动的物体已不存在')
      this.record({ label: '移动', old: { ...before }, now: { ...o } })
      Object.assign(before, o)
      this.select(before.id)
      return yes('已移动')
    }
    if (this.w.objects.length >= 1800) return no('这张地图已放满，请整理后再试')
    this.w.serial++
    this.w.objects.push(o)
    this.record({ label: '摆放', now: { ...o } })
    this.select(o.id)
    return yes(`已放下${assetName(o.kind)}`)
  }
  transform(rotation: number, scale: number): Result {
    const angle = round3((rotation + Math.PI * 2) % (Math.PI * 2)),
      factor = round3(clamp(scale, 0.35, 2.35))
    const o = this.current
    if (o && this.tool === 'select') {
      const changed = { ...o, angle, scale: factor }
      const err = siteError(this.w, changed, o.id)
      if (err && factor > o.scale) return no(err)
      if (o.angle !== angle || o.scale !== factor) {
        this.record({ label: o.angle !== angle ? '旋转' : '缩放', old: { ...o }, now: { ...changed } })
        Object.assign(o, changed)
      }
    }
    this.angle = angle
    this.scale = factor
    return yes()
  }
  duplicate() {
    const o = this.current
    if (!o) return no('先选择物体')
    this.choose(o.kind)
    this.variant = o.level
    this.scale = o.scale
    this.angle = o.angle
    return yes('点击空地摆放副本')
  }
  delete() {
    const o = this.current
    if (!o) return no('先选择物体')
    this.record({ label: '删除', index: this.w.objects.indexOf(o), old: { ...o } })
    this.w.objects.splice(this.w.objects.indexOf(o), 1)
    this.select('')
    return yes('已删除，可撤销')
  }
  back(redo = false): Result {
    this.end()
    const from = redo ? this.history.redo : this.history.undo,
      to = redo ? this.history.undo : this.history.redo
    const h = from.pop()
    if (!h) return no(redo ? '没有可重做的操作' : '没有可撤销的操作')
    const g = this.w.ground
    if (h.cells) {
      for (const c of h.cells) {
        g.height[c.i] = redo ? c.after : c.before
        g.paint[c.i] = redo ? c.newSoil : c.soil
      }
      g.revision++
    }
    if (h.sea) {
      g.sea = h.sea[redo ? 1 : 0]
      g.revision++
    }
    const item = redo ? h.now : h.old
    const id = h.old?.id ?? h.now?.id
    if (id) {
      const i = this.w.objects.findIndex((x) => x.id === id)
      if (!item) {
        if (i >= 0) this.w.objects.splice(i, 1)
      } else if (i >= 0) this.w.objects[i] = { ...item }
      else this.w.objects.splice(h.index ?? this.w.objects.length, 0, { ...item })
      this.select(item?.id ?? '')
    }
    to.push(h)
    return yes(`${redo ? '重做' : '撤销'} · ${h.label}`)
  }
}
