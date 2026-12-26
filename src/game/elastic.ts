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
  moving = false
  revision = 0
  constructor(g: Ground) {
    beds.set(g, this)
  }
  private contact(p: Point, r: number, fn: (i: number, profile: number) => void) {
    const u = half + p.x / spacing,
      v = half + p.z / spacing,
      h = (r * 1.48) / spacing
    for (let j = Math.max(1, Math.floor(v - h)); j <= Math.min(N - 2, v + h); j++)
      for (let i = Math.max(1, Math.floor(u - h)); i <= Math.min(N - 2, u + h); i++) {
        const d = (Math.sqrt((i - u) ** 2 + (j - v) ** 2) * spacing) / r
        if (d >= 1.48) continue
        const cup = smooth(1, 0, d),
          lip = Math.max(0, 1 - Math.abs(d - 0.93) / 0.55)
        fn(j * N + i, -cup + 0.28 * lip * lip)
      }
  }
  press(p: Point, r: number, pressure = 0.5) {
    const before = this.aim ?? p
    this.radius = clamp(r, 0.96, 11)
    this.depth = clamp((0.116 + 0.061 * this.radius) * (0.65 + 0.74 * pressure), 0.087, 0.37)
    const n = Math.max(1, Math.ceil(dist(p, before) / (0.31 * this.radius)))
    // Interpolate impulses too, including when the OS coalesces many pointer samples.
    for (let k = 1; k <= n; k++) {
      const q = { x: lerp(before.x, p.x, k / n), z: lerp(before.z, p.z, k / n) }
      this.contact(q, this.radius, (i, f) => {
        const v = this.velocity[i],
          impulse = f * this.depth * 5.2
        this.velocity[i] = clamp(v + impulse * (this.aim ? 0.18 : 0.7), -2.8, 2.8)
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
    this.aim = null
    this.force.fill(0)
  }
  clear() {
    this.release()
    this.y.fill(0)
    this.velocity.fill(0)
    this.rest = 0
    this.moving = false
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
      const damping = reduced ? 31 : 10.7
      let peak = 0
      for (let i = N + 1; i < count - N - 1; i++) {
        const x = i % N
        if (x === 0 || x === N - 1) continue
        const z = y[i],
          lap = y[i - 1] + y[i + 1] + y[i - N] + y[i + N] - 4 * z
        v[i] += dt * (242 * (F[i] * (reduced ? 0.36 : 1) - z) + 64 * lap - damping * v[i])
      }
      for (let i = N + 1; i < count - N - 1; i++) {
        const next = y[i] + dt * v[i]
        y[i] = clamp(next, -0.43, 0.18)
        if (next < -0.43 || next > 0.18) v[i] *= 0.15
        peak = Math.max(peak, Math.abs(y[i]), Math.abs(v[i]) * 0.058)
      }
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
