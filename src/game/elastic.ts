import { clamp, dist, lerp, smooth, type Point } from '../core/math'
import { N, half, spacing, sample, type Ground } from './terrain'

// Transient displacement lives outside serialised terrain. Semi-implicit integration
// and a separate velocity pass make neighbour coupling independent of scan order.
const count = N * N,
  dt = 1 / 120
const beds = new WeakMap<Ground, ElasticBed>()
export const elastic = (g: Ground) => beds.get(g)
export function surfaceY(g: Ground, x: number, z: number) {
  const bed = elastic(g)
  return sample(g.height, x, z) + (bed?.moving ? sample(bed.y, x, z, 0) : 0)
}
export class ElasticBed {
  readonly y = new Float32Array(count)
  readonly velocity = new Float32Array(count)
  private force = new Float32Array(count)
  private rest = 0
  private aim: Point | null = null
  private radius = 0
  private depth = 0
  private idle = 0
  private held = 0
  private loX = N
  private hiX = -1
  firstRow = N
  lastRow = -1
  // A frame can receive a release, a clear and a second contact before the
  // renderer consumes a new height. A new epoch invalidates the old bounds.
  epoch = 0
  moving = false
  revision = 0
  constructor(g: Ground) {
    beds.set(g, this)
  }
  private contact(p: Point, r: number, fn: (i: number, profile: number) => void) {
    const u = half + p.x / spacing,
      v = half + p.z / spacing,
      h = (r * 1.48) / spacing
    const x0 = Math.max(1, Math.floor(u - h)),
      x1 = Math.min(N - 2, Math.ceil(u + h))
    const z0 = Math.max(1, Math.floor(v - h)),
      z1 = Math.min(N - 2, Math.ceil(v + h))
    if (x1 < x0 || z1 < z0) return
    this.loX = Math.min(this.loX, x0)
    this.hiX = Math.max(this.hiX, x1)
    this.firstRow = Math.min(this.firstRow, z0)
    this.lastRow = Math.max(this.lastRow, z1)
    for (let j = z0; j <= z1; j++)
      for (let i = x0; i <= x1; i++) {
        const d = (Math.sqrt((i - u) ** 2 + (j - v) ** 2) * spacing) / r
        if (d >= 1.48) continue
        const cup = smooth(1, 0, d),
          lip = Math.max(0, 1 - Math.abs(d - 0.93) / 0.55)
        fn(j * N + i, -cup + 0.28 * lip * lip)
      }
  }
  press(p: Point, r: number, pressure = 0.5) {
    if (!Number.isFinite(p.x + p.z + r + pressure)) return
    const before = this.aim ?? p
    if (!this.aim) this.held = 0
    this.radius = clamp(r, 0.96, 11)
    this.depth = clamp((0.116 + 0.061 * this.radius) * (0.65 + 0.74 * pressure), 0.087, 0.37)
    const length = dist(p, before)
    const n = clamp(Math.ceil(length / (0.29 * this.radius)), 1, 512)
    // Scale by distance per sample. A high-frequency pen should not create
    // a deeper trough than a browser that batches the same line into one event.
    const gain = this.aim ? Math.min(0.29, (0.89 * length) / (this.radius * n)) : 0.86
    // Interpolate impulses too, including when the OS coalesces many pointer samples.
    for (let k = 1; k <= n; k++) {
      const q = { x: lerp(before.x, p.x, k / n), z: lerp(before.z, p.z, k / n) }
      this.contact(q, this.radius, (i, f) => {
        const v = this.velocity[i],
          impulse = f * this.depth * 5.2
        this.velocity[i] = clamp(v + impulse * gain, -2.8, 2.8)
      })
    }
    this.aim = { ...p }
    this.moving = true
    this.idle = 0
    this.force.fill(0)
    this.contact(p, this.radius, (i, f) => {
      this.force[i] = f * this.depth
    })
  }
  release() {
    if (this.aim && this.held < 0.048) {
      const tap = (1 - this.held / 0.048) * 3.8
      this.contact(this.aim, this.radius, (i, f) => {
        this.velocity[i] = clamp(this.velocity[i] + f * this.depth * tap, -2.8, 2.8)
      })
    }
    this.aim = null
    this.force.fill(0)
  }
  clear() {
    this.release()
    this.y.fill(0)
    this.velocity.fill(0)
    this.rest = 0
    this.moving = false
    this.loX = this.firstRow = N
    this.hiX = this.lastRow = -1
    this.epoch++
    this.revision++
  }
  update(seconds: number, reduced = false) {
    if (!this.moving) return false
    this.rest += clamp(seconds, 0, 0.125)
    let changed = false
    const y = this.y,
      v = this.velocity,
      F = this.force
    while (this.rest + 1e-10 >= dt) {
      this.rest -= dt
      if (this.aim) this.held += dt
      const damping = reduced ? 31 : 10.12
      let peak = 0
      // Keep the seam live. Only extend a side when a wave has reached it.
      // The fixed zero perimeter never receives impulses. Traversal order
      // remains immaterial since the two integration passes stay separate.
      const x0 = this.loX,
        x1 = this.hiX,
        z0 = this.firstRow,
        z1 = this.lastRow
      for (let r = z0; r <= z1; r++) {
        const end = r * N + x1
        for (let i = r * N + x0; i <= end; i++) {
          const z = y[i],
            lap = y[i - 1] + y[i + 1] + y[i - N] + y[i + N] - 4 * z
          v[i] += dt * (242 * (F[i] * (reduced ? 0.36 : 1) - z) + 73 * lap - damping * v[i])
        }
      }
      let left = false,
        right = false,
        top = false,
        bottom = false
      for (let r = z0; r <= z1; r++) {
        const begin = r * N + x0,
          end = r * N + x1
        for (let i = begin; i <= end; i++) {
          const next = y[i] + dt * v[i]
          y[i] = clamp(next, -0.43, 0.18)
          if (next < -0.43 || next > 0.18) v[i] *= 0.15
          peak = Math.max(peak, Math.abs(y[i]), Math.abs(v[i]) * 0.058)
        }
        if (Math.abs(y[begin]) > 1e-7) left = true
        if (Math.abs(y[end]) > 1e-7) right = true
        if (r === z0 || r === z1)
          for (let i = begin; i <= end; i++) {
            if (Math.abs(y[i]) <= 1e-7) continue
            if (r === z0) top = true
            if (r === z1) bottom = true
            break
          }
      }
      if (left && x0 > 1) this.loX--
      if (right && x1 < N - 2) this.hiX++
      if (top && z0 > 1) this.firstRow--
      if (bottom && z1 < N - 2) this.lastRow++
      changed = true
      if (!this.aim) {
        this.idle += dt
        if (peak < 0.00029 || this.idle > 2.3) {
          this.clear()
          break
        }
      }
    }
    if (changed) this.revision++
    return changed
  }
}
