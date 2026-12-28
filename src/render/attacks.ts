import * as T from 'three'
import { clamp, lerp, pi, tau, type Point } from '../core/math'
import { weaponStats } from '../data/catalog'
import { enemies } from '../data/world'
import { warning } from '../game/attacks'
import type { Enemy, World } from '../game/state'
import { floorAt } from '../game/navigation'
import { Kit } from './field-kit'
import type { Stage } from './scene'

const budget = 8192
const danger = new T.Color('#ff3925'),
  lip = new T.Color('#ff9966'),
  venom = new T.Color('#fed049')
const edge = new T.Color('#fff5be'),
  core = new T.Color('#fffdea'),
  steel = new T.Color('#88e7ed')
const { sin, cos } = Math
function arrow() {
  const m = new Kit()
  m.rod('#efd690', [0, 0, -0.63], [0, 0, 0.19], 0.026, 0.03)
  m.rod('#a3c4c4', [0, 0, 0.14], [0, 0, 0.34], 0.088, 0.005, 0.46, 4)
  m.rod('#694337', [0, 0, 0.087], [0, 0, 0.15], 0.044)
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3
    m.cloth(i === 1 ? '#e97626' : '#f9eee3', 2, 1, (u, v) => [
      sin(a) * v * 0.092,
      cos(a) * v * 0.092,
      -0.56 + u * 0.167 - v * 0.086,
    ])
  }
  return m.complete()
}
type Spark = { x: number; y: number; z: number; t: number; yaw: number; hurt: boolean }

// A single dense dynamic mesh for ground warnings, weapon trails and
// tapered sparks. Red is reserved for enemies, ivory for the player's arc.
export class AttackTraces {
  private geometry = new T.BufferGeometry()
  private positions = new T.BufferAttribute(new Float32Array(budget * 3), 3).setUsage(T.DynamicDrawUsage)
  private colors = new T.BufferAttribute(new Float32Array(budget * 4), 4).setUsage(T.DynamicDrawUsage)
  private indices = new T.BufferAttribute(new Uint16Array(budget * 3), 1).setUsage(T.DynamicDrawUsage)
  private count = 0
  private size = 0
  private marks = new T.Mesh(
    this.geometry,
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
    }),
  )
  private darts: T.InstancedMesh
  private frame = new T.Object3D()
  private sparks: Spark[] = Array.from({ length: 8 }, () => ({
    x: 0,
    y: 0,
    z: 0,
    t: 1,
    yaw: 0,
    hurt: false,
  }))
  private cursor = 0
  constructor(group: T.Group, stage: Stage) {
    this.geometry.setAttribute('position', this.positions)
    this.geometry.setAttribute('color', this.colors)
    this.geometry.setIndex(this.indices)
    this.darts = new T.InstancedMesh(arrow(), stage.staticMat, 20)
    this.darts.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.marks.material.forceSinglePass = true
    this.marks.renderOrder = 7
    for (const o of [this.marks, this.darts]) {
      o.layers.set(1)
      o.frustumCulled = false
      group.add(o)
    }
    this.reset()
  }
  reset() {
    this.marks.visible = false
    this.darts.count = 0
    for (const s of this.sparks) s.t = 1
  }
  hit(p: Point, y: number, from?: Point, hurt = false) {
    const burst = this.sparks[this.cursor++ % this.sparks.length]
    Object.assign(burst, {
      x: p.x,
      z: p.z,
      y,
      t: 0,
      yaw: from ? Math.atan2(p.x - from.x, p.z - from.z) : 0,
      hurt,
    })
  }
  private pair(
    join: boolean,
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    w: number,
    c: T.Color,
    a: number,
    b = a,
  ) {
    if (this.count + 2 > budget) return
    const i = this.count,
      j = this.size
    this.positions.setXYZ(i, x, y, z)
    this.positions.setXYZ(i + 1, u, v, w)
    this.colors.setXYZW(i, c.r, c.g, c.b, a)
    this.colors.setXYZW(i + 1, c.r, c.g, c.b, b)
    if (join) {
      this.indices.array[j] = i - 2
      this.indices.array[j + 1] = i - 1
      this.indices.array[j + 2] = i
      this.indices.array[j + 3] = i
      this.indices.array[j + 4] = i - 1
      this.indices.array[j + 5] = i + 1
      this.size += 6
    }
    this.count += 2
  }
  private floor(w: World, x: number, z: number) {
    return Math.max(w.ground.sea, floorAt(w, { x, z })) + 0.107
  }
  private sector(
    w: World,
    o: Point,
    yaw: number,
    half: number,
    inner: number,
    outer: number,
    c: T.Color,
    a: number,
    b = a,
  ) {
    const n = Math.ceil(half * 14)
    for (let i = 0; i <= n; i++) {
      const f = yaw + half * ((2 * i) / n - 1),
        s = sin(f),
        d = cos(f)
      const x = o.x + inner * s,
        z = o.z + inner * d,
        u = o.x + outer * s,
        v = o.z + outer * d
      this.pair(!!i, x, this.floor(w, x, z), z, u, this.floor(w, u, v), v, c, a, b)
    }
  }
  private lane(
    w: World,
    o: Point,
    yaw: number,
    l: number,
    start: number,
    end: number,
    c: T.Color,
    a: number,
  ) {
    const n = Math.ceil(l * 2.1),
      s = sin(yaw),
      d = cos(yaw)
    for (let i = 0; i <= n; i++) {
      const f = (i / n) * l,
        m = o.x + f * s,
        k = o.z + f * d
      const x = m + start * d,
        z = k - start * s,
        u = m + end * d,
        v = k - end * s
      this.pair(!!i, x, this.floor(w, x, z), z, u, this.floor(w, u, v), v, c, a)
    }
  }
  private alert(w: World, o: Enemy) {
    const g = warning(w, o),
      r = g.radius,
      t = g.progress
    if (g.kind === 'line') {
      for (const offset of g.angles) {
        const a = o.facing + offset,
          l = g.length
        this.lane(w, o, a, l, -r, r, danger, 0.12 + 0.13 * t)
        this.lane(w, o, a, l, -r, -r + 0.056, lip, 0.77)
        this.lane(w, o, a, l, r - 0.056, r, lip, 0.77)
        this.lane(w, o, a, l * (0.06 + 0.94 * t), -0.069, 0.069, danger, 0.94)
        this.sector(w, { x: o.x + l * sin(a), z: o.z + l * cos(a) }, a, pi / 2, r - 0.059, r, lip, 0.92)
      }
      this.sector(w, o.aim, 0, pi, 0.36, 0.442, danger, 0.95)
    } else {
      const tone = enemies[o.kind].move === 'venom' ? venom : lip
      this.sector(w, o, o.facing, g.half, 0.11, r, danger, 0.04, 0.21)
      this.sector(w, o, o.facing, g.half, r - 0.098, r, tone, 0.96)
      this.sector(w, o, o.facing, g.half, 0.12, r * (0.16 + 0.84 * t), danger, 0.021, 0.57)
    }
  }
  private player(w: World, reduced: boolean) {
    const p = w.player,
      k = p.armed,
      g = weaponStats[k]
    if (!p.cool || !g || k === 'crossbow' || k === 'bow') return
    const dt = g.cd - g.windup - p.cool
    if (dt < -0.088 || dt > 0.234) return
    const t = clamp((dt + 0.088) / 0.322),
      light = (1 - t ** 1.55) * clamp(t * 12) * (reduced ? 0.41 : 1)
    const d = p.target,
      heading = Math.atan2(d.x, d.z),
      r = g.range
    const y = this.floor(w, p.x, p.z) + 0.904
    if (k === 'spear') {
      const reach = r * (0.64 + 0.36 * Math.sin(t * pi))
      for (const f of [1, 0.31]) {
        for (let i = 0; i <= 10; i++) {
          const u = i * 0.1,
            m = 0.28 + (reach - 0.28) * u
          const x = p.x + m * d.x,
            z = p.z + m * d.z
          const width = 0.186 * sin(pi * u) * f
          this.pair(
            !!i,
            x + d.z * width,
            y,
            z - d.x * width,
            x - d.z * width,
            y,
            z + d.x * width,
            f === 1 ? steel : core,
            light * (f === 1 ? 0.39 : 0.95),
          )
        }
      }
    } else {
      const fist = k === 'hand'
      const front = lerp(1.26, -1.32, clamp(t * 1.64))
      for (const f of [1, 0.23]) {
        for (let j = 0; j <= 21; j++) {
          const u = j / 21
          const a = heading + front + (1 - u) * (fist ? 1.17 : 2.16) * Math.sqrt(t)
          const width = sin(pi * u) * f * (fist ? 0.154 : 0.364)
          const rim = r * (0.69 + 0.26 * u),
            h = y + 0.39 - u * 0.514
          this.pair(
            !!j,
            p.x + sin(a) * (rim - width),
            h + 0.05,
            p.z + cos(a) * (rim - width),
            p.x + sin(a) * rim,
            h,
            p.z + cos(a) * rim,
            f === 1 ? (k === 'cleaver' ? steel : edge) : core,
            light * (f === 1 ? 0.025 : 0.88),
            light * (f === 1 ? 0.51 : 1),
          )
        }
      }
    }
  }
  private fragments(s: Spark, reduced: boolean) {
    const t = s.t / 0.307
    for (let i = 0; i < (reduced ? 3 : 8); i++) {
      const a = s.yaw + 2.4 * i,
        r = (0.37 + (i % 4) * 0.24) * t
      const lift = 1.05 * sin(4.24 * i + 0.51) * t - 0.64 * t * t
      const width = 0.051 * (1 - t),
        h = s.y + lift
      const x = s.x + sin(a) * r,
        z = s.z + cos(a) * r
      const c = s.hurt ? lip : i % 2 ? core : edge,
        k = (1 - t) * 0.94
      this.pair(false, x, h, z, x, h, z, c, k)
      this.pair(
        true,
        x + cos(a) * width,
        h + width,
        z - sin(a) * width,
        x - cos(a) * width,
        h - width,
        z + sin(a) * width,
        c,
        k,
      )
      this.pair(
        true,
        x + sin(a) * 0.306,
        h + 0.211,
        z + cos(a) * 0.306,
        x + sin(a) * 0.306,
        h + 0.211,
        z + cos(a) * 0.306,
        c,
        0,
      )
    }
  }
  update(w: World | null, dt: number, reduced: boolean) {
    this.count = this.size = this.darts.count = 0
    if (w) {
      for (const e of w.enemies) if (e.intent === 'aim' && e.hp > 0) this.alert(w, e)
      this.player(w, reduced)
      for (const b of w.bolts) {
        const i = this.darts.count
        if (b.foe || i >= this.darts.instanceMatrix.count) continue
        const a = this.frame
        a.position.set(b.x, this.floor(w, b.x, b.z) + 0.762, b.z)
        a.rotation.set(0, Math.atan2(b.dx, b.dz), 0)
        a.updateMatrix()
        this.darts.setMatrixAt(i, a.matrix)
        this.darts.count++
      }
      if (this.darts.count) this.darts.instanceMatrix.needsUpdate = true
      for (const s of this.sparks)
        if (s.t < 0.307) {
          this.fragments(s, reduced)
          s.t += dt
        }
    }
    this.marks.visible = this.size > 0
    if (!this.size) return
    for (const a of [this.indices, this.positions, this.colors]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, a === this.indices ? this.size : this.count * a.itemSize)
      a.needsUpdate = true
    }
    this.geometry.setDrawRange(0, this.size)
  }
}
