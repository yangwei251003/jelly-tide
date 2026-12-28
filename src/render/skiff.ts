import * as T from 'three'
import { arm } from './hands'
import { clamp, pi, stream, tau } from '../core/math'
import { Kit, brass, burnt, cos, hemp, iron, lumber, sin } from './field-kit'
import { Ranger } from './ranger'
import type { Stage } from './scene'
import type { Effects } from './effects'
import type { V } from './sculpt'
import { asset } from './props'

const ochre = '#b94122',
  mustard = '#e89f42',
  birch = '#dec7a1'
function carve() {
  const m = new Kit(3352)
  // The last inch of each clinker plank overlaps the one below.
  const hull = (u: number, v: number, side: number): V => {
    const w = (0.76 + 0.243 * sin(pi * u)) * (1 - u ** 4) ** 0.69
    return [
      side * (0.32 + 0.531 * Math.sin(1.328 * v)) * w,
      -0.293 + v * 0.723 + 0.137 * (u * 2 - 1) ** 2 + 0.204 * u ** 5,
      (u - 0.5) * 3.944,
    ]
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const col = [burnt, '#542c1c', '#6b3b2d', ochre, ochre, '#dcad66'][j]
      m.cloth(col, 18, 1, (u, v) => hull(u, (j + v) / 6, side))
      const edge = Array.from({ length: 18 }, (_, i) => hull(i / 17, (j + 1) / 6, side))
      m.wire(j === 5 ? birch : '#542d23', edge, j === 5 ? 0.035 : 0.009, 0.32, 4)
    }
    m.cloth('#976240', 18, 1, (u, v) => {
      const p = hull(u, 0.394 + 0.571 * v, side)
      p[0] *= 0.957
      return p
    })
    for (let j = 1; j < 10; j++) {
      const p = hull(j / 10, 0.96, side)
      m.rod('#6b4e37', [p[0] * 0.54, 0.02, p[2]], p, 0.049, 0.044, 0.18, 6)
      m.dot(iron, p, 0.023)
    }
    m.rod('#774428', [side * 0.611, 0.314, -0.31], [side * 0.794, 0.457, -0.31], 0.06, 0.072)
    m.ring(brass, [side * 0.783, 0.473, -0.31], 0.071, 0.023, [0, pi / 2, 0], 0.77, 14)
  }
  for (let j = 0; j < 12; j++) {
    const k = (j + 0.5) / 12,
      w = hull(k, 0.54, 1)[0] * 1.94
    m.slab(lumber[j % 5], [0, 0.012, (k - 0.5) * 3.83], [w, 0.069, 0.319])
  }
  for (const j of [0.19, 0.54, 0.785]) {
    const p = hull(j, 0.921, 1)
    m.slab('#57381f', [0, p[1] - 0.072, p[2]], [p[0] * 2, 0.068, 0.321])
    m.slab('#c59a63', [0, p[1] - 0.028, p[2]], [p[0] * 2, 0.057, 0.313])
    for (const a of [-1, 1]) m.dot(iron, [p[0] * 0.91 * a, p[1], p[2]], 0.016)
  }
  m.slab(burnt, [0, -0.043, -0.32], [1.016, 0.047, 3.152])
  m.slab(ochre, [0, 0.262, -1.932], [1.206, 0.584, 0.115])
  m.slab(birch, [0, 0.559, -1.94], [1.216, 0.053, 0.117])
  m.slab(ochre, [0, 0.421, 1.924], [0.104, 0.862, 0.134], [-0.105, 0, 0])
  m.rod('#814e2a', [0, 0.13, 1.413], [0, 1.47, 1.413], 0.033, 0.024)
  m.dot(brass, [0, 1.485, 1.413], 0.041)
  m.light([0.301, 0.461, -1.241], 0.106)
  m.box([-0.243, 0.041, -1.57], 0.464, 0.351, 0.318, true)
  for (let i = 0; i < 5; i++)
    m.ring(hemp, [-0.189, 0.077 + i * 0.053, 0.743], 0.197, 0.033, [pi / 2, 0.49 * i, 0.07], 0.16, 14)
  m.wire(
    hemp,
    [
      [-0.281, 0.166, 0.677],
      [-0.14, 0.197, 0.96],
      [-0.042, 0.45, 1.166],
      [0.064, 0.47, 1.366],
      [0.012, 0.782, 1.945],
    ],
    0.024,
  )
  m.rod(mustard, [0.175, 0.164, 0.491], [0.381, 0.161, 0.91], 0.146, 0.146)
  m.rod(iron, [0.195, 0.164, 0.526], [0.216, 0.164, 0.571], 0.153)
  return m.complete()
}

function oar() {
  const m = new Kit()
  m.rod('#b77a41', [-0.658, 0, 0], [1.332, 0, 0], 0.037, 0.046, 0.28, 10)
  m.rod('#eed1a1', [-0.668, 0, 0], [-0.427, 0, 0], 0.046, 0.045)
  m.rod('#533821', [-0.123, 0, 0], [0.121, 0, 0], 0.052)
  for (let j = 0; j < 5; j++) m.rod(hemp, [j * 0.025, 0, 0], [j * 0.025 + 0.018, 0, 0], 0.053)
  m.cloth('#ce9558', 9, 4, (u, v) => [
    1.019 + 0.726 * u,
    (v - 0.5) * (0.087 + 0.182 * sin(pi * 0.71 * u)),
    0.018 * cos(pi * u) + 0.035 * sin(v * pi),
  ])
  m.slab(ochre, [1.621, 0, 0.011], [0.27, 0.24, 0.044], [0, -0.007, 0.023])
  m.slab(birch, [1.481, 0, 0.011], [0.048, 0.239, 0.044])
  return m.complete()
}
// Transform the moving grip on the rowing pin into the helmsman's frame.
export function pullOar(r: Ranger, i: number, target: T.Vector3) {
  arm(r, i, r.torso.worldToLocal(target))
}
export function strokePose(r: Ranger, arms: T.Mesh[], t: number) {
  const angle = (t * 0.761 + 0.045) * tau
  const lean = 0.197 + 0.311 * cos(angle - 0.131)
  r.torso.position.set(0, 0.91 * (1 - cos(lean)), -0.91 * sin(lean))
  r.torso.rotation.set(lean, 0, 0.017 * sin(angle))
  for (const [i, arm] of arms.entries()) {
    const leg = r.legs[i],
      side = -leg.side
    leg.hip.rotation.set(-1.694, -side * 0.094, side * 0.056)
    leg.knee.rotation.x = 1.774
    leg.ankle.rotation.x = -0.08
    const sweep = 0.445 * cos(angle)
    const plunge = 0.278 + 0.184 * sin(angle)
    const feather = 1.348 * clamp(-sin(angle) * 1.74)
    arm.rotation.set(feather, side > 0 ? -sweep : pi + sweep, -plunge, 'YZX')
    const grip = arm.localToWorld(new T.Vector3(-0.602, 0, 0))
    pullOar(r, i, grip)
  }
}
export function manSkiff(craft: T.Group, material: T.Material) {
  const pilot = new T.Group()
  craft.add(pilot)
  pilot.position.set(0, -0.374, 0.154)
  pilot.rotation.y = pi
  const captain = new Ranger(pilot, material)
  const arms: T.Mesh[] = []
  const paddle = oar()
  for (const side of [1, -1]) {
    const m = new T.Mesh(paddle, material)
    m.position.set(0.783 * side, 0.473, -0.31)
    craft.add(m)
    arms.push(m)
  }
  return { captain, arms }
}

// Passing rocks are actual geometry in the linear colour and depth buffer.
// Keep exactly one set per renderer, reused for both directions of passage.
export class Skiff {
  readonly group = new T.Group()
  private craft = new T.Group()
  private captain: Ranger
  private arms: T.Mesh[]
  private inWater = [false, false]
  private pennant: T.Mesh
  private frames: T.BufferAttribute
  private local: Float32Array
  private tip = new T.Vector3()
  private recall?: { zoom: number; yaw: number; pitch: number; fly: number; focus: T.Vector3 }
  private splash = -1
  private elapsed = 0
  active = false
  constructor(
    private s: Stage,
    private fx: Effects,
  ) {
    const boat = new T.Mesh(carve(), s.staticMat)
    this.craft.add(boat)
    const { captain, arms } = manSkiff(this.craft, s.staticMat)
    this.captain = captain
    this.arms = arms
    const pennant = new Kit()
    pennant.cloth(
      '#d64920',
      11,
      3,
      (u, v) => [0.03 * sin(u * pi), 1.432 - v * 0.308 * (1 - 0.94 * u), 1.415 - u * 0.641],
      0.17,
    )
    this.pennant = new T.Mesh(pennant.complete(), s.staticMat)
    this.frames = this.pennant.geometry.getAttribute('position') as T.BufferAttribute
    this.frames.setUsage(T.DynamicDrawUsage)
    this.local = new Float32Array(this.frames.array)
    this.craft.add(this.pennant)
    this.craft.traverse((obj) => {
      if (obj instanceof T.Mesh) obj.layers.mask = 3
    })
    this.group.add(this.craft)
    const rng = stream(265179)
    const temp = new T.Object3D()
    for (const [id, n] of [
      ['reef', 41],
      ['laminaria', 43],
      ['fan', 12],
      ['horns', 14],
      ['scallop', 9],
    ] as const) {
      const mesh = new T.InstancedMesh(asset(`detail-${id}`), s.staticMat, n)
      for (let i = 0; i < n; i++) {
        const x = (rng() - 0.5) * 16,
          z = (rng() - 0.5) * 14
        const channel = Math.abs(0.764 * z + 0.646 * x)
        const size = (id === 'reef' ? 0.81 : 0.71) + rng() * (id === 'reef' ? 1.25 : 0.84)
        temp.position.set(x, -0.48 - size * 0.84 - 1.236 * clamp(1 - channel * 0.436), 53 + z)
        temp.rotation.y = rng() * tau
        temp.scale.setScalar(size)
        temp.updateMatrix()
        mesh.setMatrixAt(i, temp.matrix)
      }
      this.group.add(mesh)
    }
    this.group.visible = false
    s.dynamic.add(this.group)
    s.scene.add(this.group)
  }
  begin() {
    const s = this.s
    this.recall = { zoom: s.zoom, yaw: s.yaw, pitch: s.pitch, fly: s.fly, focus: s.focus.clone() }
    this.active = this.group.visible = true
    this.elapsed = 0
    this.splash = -1
    this.inWater = [false, false]
    this.group.position.y = s.ground.g.sea
    this.row(0)
  }
  end() {
    if (!this.recall) return
    this.active = this.group.visible = false
    const s = this.s
    s.colours.shared.keel.value.set(0, 0, 0, 0)
    s.yaw = this.recall.yaw
    s.pitch = this.recall.pitch
    s.fly = this.recall.fly
    s.zoom = this.recall.zoom
    s.focus.copy(this.recall.focus)
    s.positionCamera()
    this.recall = undefined
  }
  row(dt: number) {
    const s = this.s,
      sea = s.ground.g.sea
    this.elapsed += dt
    const t = this.elapsed
    const phase = t * tau * 0.761
    const angle = 2.246 + 0.023 * sin(phase + 0.3)
    const distance = (t - 1.397) * 2.07 - 0.114 * sin(phase)
    const x = sin(2.246) * distance,
      z = 53 + cos(2.246) * distance
    this.craft.position.set(x, 0.028 * sin(t * 3.61) + 0.014 * cos(phase), z)
    this.craft.rotation.set(0.025 * sin(phase + 0.471), angle, 0.046 * cos(t * 3.21), 'YXZ')
    strokePose(this.captain, this.arms, t)
    for (let i = 0; i < this.frames.count; i++) {
      const z = this.local[3 * i + 2],
        u = (1.415 - z) / 0.641
      this.frames.setXYZ(
        i,
        u * (0.087 * sin(t * 9 - u * 7) - 0.046),
        this.local[3 * i + 1] + 0.032 * u * sin(t * 6 - u * 5),
        z + 0.04 * u * sin(t * 7 - u * 11),
      )
    }
    this.frames.needsUpdate = true
    s.focus.set(x + 0.2, sea + 0.305, z - 0.19)
    s.fly = 0
    s.yaw = 0.264 - 0.112 * t
    s.pitch = 0.677 + 0.083 * cos(0.79 * t)
    s.zoom = Math.max(6.85, (6.586 * s.height) / s.width) * (1 - 0.124 * sin(pi * clamp(t / 3.64)))
    s.colours.shared.keel.value.set(x, z, angle, 0.77 + 0.18 * sin(phase))
    s.colours.shared.current.value.w = 0
    for (const [i, m] of this.arms.entries()) {
      const tip = m.localToWorld(this.tip.set(1.71, 0, 0))
      const immersed = tip.y < sea
      if (this.inWater[i] !== immersed) {
        this.fx.spray(tip.x, tip.z, immersed ? 1.33 : 1.06)
        if (t - this.splash > 0.338) {
          this.splash = t
          this.fx.onStroke?.()
        }
        this.inWater[i] = immersed
      }
    }
  }
}
