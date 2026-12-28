import * as T from 'three'
import { clamp, smooth, stream, tau } from '../core/math'
import { groundY, type Ground } from '../game/terrain'
import { Kit, cos, sin } from './field-kit'
import type { Palette } from './materials'
import type { Coast } from '../data/charts'

function fry() {
  const m = new Kit(703, true)
  // Tangent points along +Z. The narrow peduncle separates the two
  // lobes of the fin. Thin dorsal and pelvic fins read from above.
  m.cloth(
    '#e6ebd2',
    9,
    6,
    (u, v) => {
      const r = 0.034 + 0.966 * sin(v * Math.PI) ** 0.72
      return [0.078 * r * sin(tau * u), 0.103 * r * cos(tau * u), -0.237 + 0.508 * v]
    },
    0.53,
  )
  m.rod('#e6bf76', [0, 0, -0.14], [0, 0.007, -0.239], 0.06, 0.031, 0.65, 6)
  for (const side of [-1, 1]) {
    m.cloth(
      '#ffd78c',
      1,
      2,
      (u, v) => [
        side * (0.014 + v * 0.105) * (0.48 + u * 0.52),
        0.012 + side * 0.122 * v * (0.34 + 0.66 * u),
        -0.196 - v * (0.085 + 0.094 * u),
      ],
      0.55,
    )
    m.cloth(
      '#f8d28d',
      1,
      1,
      (u, v) => [
        side * (0.063 + 0.082 * v),
        0.004 + v * 0.015,
        0.087 - 0.109 * v - 0.076 * u * (1 - v * 0.63),
      ],
      0.64,
    )
    m.dot('#0e1618', [side * 0.062, 0.041, 0.161], 0.018, 0.27)
  }
  m.cloth('#b1733e', 1, 2, (u, v) => [0.004 * u, 0.066 + 0.075 * sin(v * Math.PI) * u, -0.135 + v * 0.243])
  return m.complete()
}

interface School {
  x: number
  z: number
  a: number
  b: number
  theta: number
  speed: number
  start: number
  depth: number
  count: number
  tint: number
  size: number
  dodge: number
}
const toColor = (s: string) => new T.Color(s).multiplyScalar(1.82)
const colors = ['#ff6220', '#ffac31', '#c1d9ce', '#55c1c1', '#ffc795', '#adc7db', '#60919a'].map(toColor)
const cap = 192
export class Lagoon {
  readonly fish: T.InstancedMesh
  private dummy = new T.Object3D()
  private ball = new T.Sphere()
  private schools: School[] = []
  private ground?: Ground
  private revision = -1
  private sea = 0
  private seed = -1
  constructor(private tones: Palette) {
    this.fish = new T.InstancedMesh(fry(), tones.solid('fry'), cap)
    this.fish.frustumCulled = false
    this.fish.raycast = () => {}
    this.fish.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.fish.setColorAt(0, colors[0])
    this.fish.instanceColor!.setUsage(T.DynamicDrawUsage)
    this.fish.count = 0
    this.fish.visible = false
  }
  clear() {
    this.schools.length = 0
    this.ground = undefined
    this.fish.count = 0
    this.fish.visible = false
  }
  populate(g: Ground, coast: Coast, seed: number, cover = false) {
    if (this.ground === g && this.revision === g.revision && this.sea === g.sea && this.seed === seed)
      return
    this.clear()
    this.ground = g
    this.revision = g.revision
    this.sea = g.sea
    this.seed = seed
    const rng = stream((seed ^ 0x649f593) >>> 0)
    for (let j = 0; j < 8; j++) {
      const a = (tau * j) / 8
      this.schools.push({
        x: cos(a) * 3.75,
        z: 53 + sin(a) * 2.65,
        a: 1.41,
        b: 0.88,
        theta: a,
        speed: 0.72,
        start: a * 3,
        depth: 0.326,
        count: 3 + (j % 3),
        tint: [0, 1, 4, 0, 3][j % 5],
        size: 0.739,
        dodge: 0,
      })
    }
    const cold = coast === '冰川' || coast === '灰烬'
    // Validate each orbit at sixteen points. Fish still test the actual
    // triangle under the head, centre and tail every frame near the camera.
    const spool = (x: number, z: number) => {
      const d = g.sea - groundY(g, x, z)
      if (d < 0.52 || d > 3.4 || this.schools.some((s) => (x - s.x) ** 2 + (z - s.z) ** 2 < 14.44)) return
      const a = 0.79 + rng() * 1.49,
        b = a * (0.44 + rng() * 0.51),
        theta = tau * rng()
      for (let i = 0; i < 16; i++) {
        const dx = sin((i * tau) / 16) * a,
          dz = cos((i * tau) / 16) * b
        if (
          g.sea - groundY(g, x + dx * cos(theta) - dz * sin(theta), z + dz * cos(theta) + dx * sin(theta)) <
          0.38
        )
          return
      }
      this.schools.push({
        x,
        z,
        a,
        b,
        theta,
        speed: ((rng() < 0.5 ? 1 : -1) * (0.4 + rng() * 0.32)) / Math.sqrt(a),
        start: tau * rng(),
        depth: 0.205 + 0.472 * rng(),
        count: 2 + Math.floor(4 * rng()),
        tint: cold ? 5 + Math.floor(2 * rng()) : Math.floor(rng() * 5),
        size: 0.62 + 0.56 * rng(),
        dodge: 0,
      })
    }
    if (cover) spool(-1.4, 4.98)
    else {
      spool(1.7, 21.65)
      spool(-3.24, 21.3)
    }
    for (let i = 0; i < (cover ? 44 : 710); i++)
      spool((rng() - 0.5) * (cover ? 14 : 49), (rng() - 0.5) * (cover ? 8 : 49) + (cover ? 3 : 0.7))
  }
  draw(frustum: T.Frustum, zoom: number, low: boolean, dt: number) {
    const { fish, ball, dummy, ground: g } = this
    if (!g || zoom > (low ? 22 : 35)) {
      fish.visible = false
      fish.count = 0
      return
    }
    let n = 0
    const { current, marineTime } = this.tones.shared
    const t = marineTime.value,
      stroke = current.value
    for (const s of this.schools) {
      ball.center.set(s.x, g.sea - 0.5, s.z)
      ball.radius = s.a + 2.23
      if (!frustum.intersectsSphere(ball)) continue
      const a0 = t * s.speed + s.start
      const ca = cos(s.theta),
        sa = sin(s.theta)
      const hx = s.x + s.a * sin(a0) * ca - s.b * cos(a0) * sa
      const hz = s.z + s.b * cos(a0) * ca + s.a * sin(a0) * sa
      const alert = stroke.w > 0.2 ? 1 - smooth(0.55, 2.59, Math.hypot(stroke.x - hx, stroke.y - hz)) : 0
      s.dodge += (alert - s.dodge) * clamp(dt * (alert > s.dodge ? 4 : 1.38))
      const count = low ? Math.min(3, s.count) : s.count
      for (let j = 0; j < count && n < cap; j++) {
        const side = j % 2 ? 1 : -1,
          sign = Math.sign(s.speed)
        const off = (0.118 + 0.179 * j) * (1 + 0.34 * s.dodge)
        const ph = a0 - (sign * off) / s.a + sign * s.dodge * 0.33
        const a = s.a + side * off * 0.73,
          b = s.b + side * off * 0.41
        const x = s.x + a * sin(ph) * ca - b * cos(ph) * sa,
          z = s.z + b * cos(ph) * ca + a * sin(ph) * sa
        const th = s.theta + Math.atan2(b * sin(ph), a * cos(ph))
        const dx = sign * cos(th),
          dz = sign * sin(th)
        const depth =
          z > 40
            ? 2
            : g.sea -
              Math.max(
                groundY(g, x, z),
                groundY(g, x + dx * 0.285, z + dz * 0.285),
                groundY(g, x - dx * 0.29, z - dz * 0.29),
              )
        if (depth < 0.33) continue
        const size = s.size * (0.82 + 0.22 * cos(4 * j + 0.62)) * smooth(0.33, 0.57, depth)
        const y = g.sea - Math.min(depth - 0.154, s.depth + 0.051 * sin(t * 2.18 + j) + s.dodge * 0.24)
        dummy.position.set(x, y, z)
        dummy.rotation.set(0.076 * cos(t * 2.18 + j), Math.atan2(dx, dz), 0.116 * sin(ph + t), 'YXZ')
        dummy.scale.setScalar(size)
        dummy.updateMatrix()
        fish.setMatrixAt(n, dummy.matrix)
        fish.setColorAt(n, colors[j === 3 ? 2 : s.tint])
        n++
      }
    }
    fish.count = n
    fish.visible = n > 0
    if (n)
      for (const attr of [fish.instanceMatrix, fish.instanceColor!]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, n * attr.itemSize)
        attr.needsUpdate = true
      }
  }
}
