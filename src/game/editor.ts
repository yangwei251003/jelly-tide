import { clamp, dist, lerp, round3, smooth, type Point } from '../core/math'
import { library, tune, assetName, builds, radius, nodes } from '../data/world'
import { findBy, object, type Edit, type PainterChange, type World, type Placed } from './state'
import { ElasticBed, surfaceY } from './elastic'
import { chartTerrain, profileOf } from './islands'
import { N, half, spacing, groundY, rootRadius, slope, soils, type Ground } from './terrain'
import { siteError } from './navigation'
import { no, yes, type Result } from './events'
export const brushes = [
  'raise',
  'lower',
  'smooth',
  'flatten',
  'paint',
  'drag',
  'channel',
  'ridge',
  'terrace',
  'stamp',
  'restore',
] as const
export type Brush = (typeof brushes)[number]
export type Tool = Brush | 'select' | 'place' | 'move' | 'orbit'
export const toolNames: Record<Tool, string> = {
  raise: '抬高',
  lower: '降低',
  flatten: '整平',
  smooth: '平滑',
  paint: '绘制',
  drag: '推土',
  channel: '开渠',
  ridge: '筑堤',
  terrace: '梯田',
  stamp: '拓印',
  restore: '还原',
  select: '选择',
  place: '摆放',
  move: '移动',
  orbit: '镜头',
}
export const isBrush = (t: Tool): t is Brush => (brushes as readonly Tool[]).includes(t)
const floatKinds = ['boat', 'bridge', 'dock', 'shoal']
import { bridgePose, pierY } from './structures'
export { bridgePose } from './structures'
export function baseY(w: World, o: Placed) {
  const y = surfaceY(w.ground, o.x, o.z)
  if (o.kind === 'dock') return pierY(w, o)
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
  if (nodes[o.kind]?.marine || floatKinds.includes(o.kind) || o.kind === 'coral' || o.id.startsWith('reef'))
    return ''
  // Shore arches have pilings, and shrubs anchor with a narrow root, unlike a floor slab.
  const broad = builds[o.kind] || o.kind === 'hut' || o.kind === 'signal'
  const footprint = broad ? radius(o.kind) * 0.74 : rootRadius
  const f = slope(w.ground, o.x, o.z, o.scale * footprint)
  if (f.lo < w.ground.sea - 0.013) return '被海水覆盖'
  if (f.range > (broad ? 0.53 : 0.43)) return '地面过陡'
  return ''
}
export class Editor {
  tool: Tool = 'orbit'
  folded = false
  size = 2.2
  strength = 0.45
  soil = 2
  asset = 'palm'
  variant = 1
  angle = 0
  scale = 1
  selected = ''
  changes = new Map<number, PainterChange>()
  readonly bed: ElasticBed
  hardness = 0.22
  terrace = 0.66
  stamp?: { p: Point; ground: Ground }
  private natural?: Ground
  private sampling = false
  private wait = 0
  private dose = 0
  // Keep sub-millimetre contributions while holding. Persistent samples still
  // use three decimals, independent of touch sampling and presentation rate.
  private remainder = new Map<number, number>()
  private anchor: Point | null = null
  private onset = true
  private traced = false
  private flattenLevel = 0
  private last: Point | null = null
  private seaStart: number | null = null
  constructor(public w: World) {
    this.bed = new ElasticBed(w.ground)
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
  begin(p: Point, pressure = 0.5) {
    if (!isBrush(this.tool) || !Number.isFinite(p.x + p.z)) return
    this.end()
    this.wait = this.tool === 'raise' || this.tool === 'lower' ? 0.216 : 0.24
    this.dose = 0
    this.remainder.clear()
    this.onset = true
    this.traced = false
    this.anchor = this.last = { ...p }
    this.flattenLevel = groundY(this.w.ground, p.x, p.z)
    this.sampling = this.tool === 'stamp' && !this.stamp
    if (this.sampling) this.stamp = { p: { ...p }, ground: structuredClone(this.w.ground) }
    if (this.tool === 'restore')
      this.natural ??= chartTerrain(
        this.w.seed,
        this.w.atlas.current,
        profileOf(this.w, this.w.atlas.current),
      )
    this.bed.press(p, this.size, pressure)
  }
  advance(seconds: number, reduced = false) {
    if (this.last && !this.sampling && this.tool !== 'drag' && this.tool !== 'stamp') {
      const dt = clamp(seconds, 0, 0.11)
      this.wait -= dt
      if (this.tool === 'raise' || this.tool === 'lower') {
        const elapsed = Math.min(dt, -this.wait)
        if (elapsed > 1e-9) {
          this.dose += elapsed / 0.108
          this.paint(this.last, 0, 0, elapsed / 0.108)
          this.onset = false
        }
      } else {
        while (this.wait <= 0) {
          this.paint(this.last)
          this.onset = false
          this.wait += 0.108
        }
      }
    }
    return this.bed.update(seconds, reduced)
  }
  drag(p: Point, pressure = 0.5) {
    if (!this.last || !this.anchor || !isBrush(this.tool) || !Number.isFinite(p.x + p.z)) return
    if (dist(this.last, p) < 0.048) return
    this.bed.press(p, this.size, pressure)
    this.last = { ...p }
    if (this.sampling) return
    this.wait = 0.22
    this.dose = 0
    const interval = clamp(this.size * 0.245, 0.195, 0.89)
    const d = dist(this.anchor, p)
    if (d < interval) return
    this.traced = true
    const from = this.anchor
    if (this.onset && this.tool !== 'drag') this.paint(from)
    this.onset = false
    const n = Math.min(450, Math.floor(d / interval))
    for (let k = 1; k <= n; k++) {
      const t = (k * interval) / d,
        q = { x: lerp(from.x, p.x, t), z: lerp(from.z, p.z, t) }
      this.paint(q, q.x - this.anchor.x, q.z - this.anchor.z)
      this.anchor = q
    }
  }
  private paint(p: Point, dx = 0, dz = 0, dose = 1) {
    const g = this.w.ground
    const u = p.x / spacing + half,
      v = p.z / spacing + half
    const r = clamp(this.size, 0.72, 11) / spacing,
      b = clamp(this.strength, 0.05, 1)
    const h = this.tool === 'smooth' || this.tool === 'drag' ? g.height.slice() : g.height
    const beforePaint = this.tool === 'drag' ? g.paint.slice() : g.paint
    let changed = false
    const hard = clamp(this.hardness, 0, 0.9)
    for (let j = Math.max(1, Math.floor(v - r)); j <= Math.min(N - 2, Math.ceil(v + r)); j++) {
      for (let i = Math.max(1, Math.floor(u - r)); i <= Math.min(N - 2, Math.ceil(u + r)); i++) {
        const t = Math.hypot(i - u, j - v) / r
        if (t > 1) continue
        const k = j * N + i,
          weight = (1 - smooth(hard, 1, t)) * b
        const change = this.changes.get(k) ?? {
          i: k,
          before: h[k],
          after: h[k],
          soil: g.paint[k],
          newSoil: g.paint[k],
        }
        let result = h[k]
        if (this.tool === 'drag') {
          const x = (i - half) * spacing,
            z = (j - half) * spacing
          const a = clamp(i - Math.round((dx * 1.9) / spacing), 1, N - 2),
            q = clamp(j - Math.round((dz * 1.9) / spacing), 1, N - 2)
          const nx = clamp(x - dx * 1.9, (1 - half) * spacing, (half - 1) * spacing)
          const nz = clamp(z - dz * 1.9, (1 - half) * spacing, (half - 1) * spacing)
          result = lerp(h[k], groundY({ ...g, height: h }, nx, nz), clamp(weight * 1.7))
          if (weight > 0.32) change.newSoil = beforePaint[a + q * N]
        } else if (this.tool === 'channel') {
          const level = g.sea - 0.56 + 1.64 * smooth(0.26, 0.76, t)
          const bed = t < 0.66 ? Math.min(level, h[k]) : Math.max(level, h[k])
          result = lerp(h[k], bed, clamp(weight * 1.95))
          if (t < 0.37) change.newSoil = 11
        } else if (this.tool === 'ridge') {
          const level = Math.max(g.sea + 0.63, this.flattenLevel) + 1.36 * (1 - smooth(0.2, 1, t))
          result = lerp(h[k], Math.max(level, h[k]), clamp(weight * 1.93))
          if (t < 0.26) change.newSoil = 9
        } else if (this.tool === 'terrace') {
          const rise = clamp(this.terrace, 0.25, 1.4)
          result = lerp(h[k], Math.round(h[k] / rise) * rise, clamp(weight * 2.25))
        } else if (this.tool === 'stamp' && this.stamp) {
          const src = this.stamp,
            x = src.p.x + (i - u) * spacing,
            z = src.p.z + (j - v) * spacing
          const a = Math.round(x / spacing + half),
            q = Math.round(z / spacing + half)
          if (a < 1 || q < 1 || a > N - 2 || q > N - 2) continue
          result = lerp(h[k], groundY(src.ground, x, z), clamp(weight * 2.35))
          if (t < 0.85) change.newSoil = src.ground.paint[q * N + a]
        } else if (this.tool === 'restore' && this.natural) {
          result = lerp(h[k], this.natural.height[k], clamp(weight * 2.38))
          if (t < 0.89) change.newSoil = this.natural.paint[k]
        } else if (this.tool === 'paint') {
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
        else {
          result += (this.tool === 'raise' ? 1 : -1) * 0.62 * weight * dose + (this.remainder.get(k) ?? 0)
        }
        const capped = clamp(result, -3.65, 6.75)
        const height = round3(capped)
        if ((this.tool === 'raise' || this.tool === 'lower') && (dose !== 1 || this.remainder.size > 0))
          this.remainder.set(k, capped - height)
        if (height === g.height[k] && change.newSoil === g.paint[k]) continue
        change.after = height
        g.height[k] = height
        g.paint[k] = change.newSoil
        this.changes.set(k, change)
        changed = true
      }
    }
    // Sub-millimetre doses still accumulate in remainder. Keep the committed
    // height map, shoreline and object positions cached until a cell changes.
    if (changed) g.revision++
  }
  // A slow pinch can arrive after a stationary brush has already painted.
  // Roll back just that contact, without consuming a redo or erasing a real line.
  finishGesture() {
    if (!this.last || (this.traced && this.changes.size)) {
      this.end()
      return
    }
    if (this.changes.size) {
      const g = this.w.ground
      for (const c of this.changes.values()) {
        g.height[c.i] = c.before
        g.paint[c.i] = c.soil
      }
      g.revision++
      this.changes.clear()
    }
    this.remainder.clear()
    if (this.sampling) this.stamp = undefined
    this.sampling = false
    this.bed.release()
    this.anchor = null
    this.last = null
  }
  end() {
    if (this.last) {
      const anchor = this.anchor ?? this.last
      const d = dist(anchor, this.last)
      if (this.dose > 0 && this.dose < 1 && d < 0.048) this.paint(this.last, 0, 0, 1 - this.dose)
      if (
        !this.sampling &&
        ((this.onset && this.tool !== 'drag') || d > clamp(this.size * 0.095, 0.11, 0.45))
      )
        this.paint(this.last, this.last.x - anchor.x, this.last.z - anchor.z)
      this.sampling = false
      this.bed.release()
      this.anchor = null
      const cells = Array.from(this.changes.values()).filter(
        (c) => c.before !== c.after || c.soil !== c.newSoil,
      )
      if (cells.length) this.record({ label: toolNames[this.tool], cells })
      this.changes.clear()
      this.last = null
    }
    this.remainder.clear()
    const s = this.seaStart
    if (s !== null && s !== this.w.ground.sea) this.record({ label: '潮位', sea: [s, this.w.ground.sea] })
    this.seaStart = null
  }
  sea(value: number) {
    const ground = this.w.ground
    const sea = round3(clamp(value, -1.8, 2.6))
    if (sea === ground.sea) return
    this.seaStart ??= ground.sea
    ground.sea = sea
    ground.revision++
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
    if (!library.includes(o.kind)) return no('航标只可移动，不能复制调查事件')
    this.choose(o.kind)
    this.variant = o.level
    this.scale = o.scale
    this.angle = o.angle
    return yes('点击空地摆放副本')
  }
  delete() {
    const o = this.current
    if (!o) return no('先选择物体')
    if (!this.w.atlas.current && (['tower', 'wreck', 'obelisk'].includes(o.id) || o.id.startsWith('chime')))
      return no('此处保留着离岛事件，可以移动到别处')
    this.record({ label: '删除', index: this.w.objects.indexOf(o), old: { ...o } })
    this.w.objects.splice(this.w.objects.indexOf(o), 1)
    this.select('')
    if (o.id.startsWith('target-') || o.id === 'field-note' || o.id === 'landing')
      return yes('已移除地标外观，仍可从本岛地图前往原址')
    return yes('已删除，可撤销')
  }
  back(redo = false): Result {
    this.end()
    this.bed.clear()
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
