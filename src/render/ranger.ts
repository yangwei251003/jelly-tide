import * as T from 'three'
import { Kit, brass, iron, hemp, steel, cos, sin } from './field-kit'
import { clamp, pi, tau } from '../core/math'
import type { V } from './sculpt'

const jacket = '#bd782d',
  fold = '#93521e',
  cut = '#db9f47',
  pants = '#485148',
  stitch = '#bd9c69',
  boot = '#422e20',
  rubber = '#221f1a',
  leather = '#58341e',
  cloth = '#6e7052',
  skin = '#9f6747'
// Heights in metres, pivot at ground. Knee, ankle, elbow and wrist pivots
// are independent; each limb mesh shares the same baked cloth detail.
function trunk() {
  const m = new Kit()
  const profile = [
    [0.805, 0.242, 0.162],
    [0.852, 0.25, 0.159],
    [0.966, 0.238, 0.177],
    [1.05, 0.211, 0.158],
    [1.147, 0.194, 0.146],
    [1.23, 0.22, 0.169],
    [1.368, 0.251, 0.174],
    [1.44, 0.258, 0.152],
    [1.504, 0.166, 0.124],
    [1.558, 0.137, 0.126],
  ]
  const ring = (u: number, j: number): V => {
    const [y, s, t] = profile[j],
      a = u * tau,
      f = 1 + 0.028 * sin(a * 8 + y * 12) + 0.013 * cos(a * 14 - y * 9)
    return [sin(a) * s * f, y + 0.014 * sin(a * 6 + j * 1.16), cos(a) * t * f + 0.018]
  }
  m.cloth(jacket, 23, profile.length - 1, (u, v) => ring(u, Math.round(v * (profile.length - 1))), 0.29)
  for (const j of [1, 3, 7])
    m.wire(
      j === 3 ? fold : cut,
      Array.from({ length: 18 }, (_, i) => ring(i / 17, j)),
      0.008,
    )
  m.wire(
    fold,
    profile.map((_, j) => ring(0, j)),
    0.018,
  )
  for (let j = 0; j < 6; j++) m.dot('#a3834a', [0.033, 0.919 + 0.097 * j, j === 5 ? 0.164 : 0.183], 0.012)
  m.rod(leather, [0, 0.967, 0.019], [0, 1.039, 0.019], 0.228, 0.217, 0.12, 14)
  m.slab(brass, [0, 1, 0.238], [0.096, 0.058, 0.02])
  for (const side of [-1, 1]) {
    m.block(
      '#8b592e',
      [side * 0.228, 0.954, 0.027],
      [0.143, 0.187, 0.174],
      0.034,
      [0, 0.21 * side, -0.052 * side],
      0.11,
    )
    m.slab(leather, [side * 0.238, 0.998, 0.125], [0.148, 0.054, 0.028], [0, 0.21 * side, 0])
    m.wire(
      '#4c3927',
      [
        [side * 0.172, 1.03, 0.111],
        [side * 0.164, 1.261, 0.157],
        [side * 0.147, 1.452, 0.155],
        [side * 0.164, 1.511, 0.012],
        [side * 0.17, 1.432, -0.196],
      ],
      0.032,
      0.161,
    )
    m.slab(steel, [side * 0.156, 1.329, 0.186], [0.062, 0.046, 0.029], [0, 0.235 * side, 0])
  }
  m.rod('#52463c', [0, 1.437, 0], [0, 1.63, 0], 0.143, 0.103)
  m.bean('#805136', [0, 1.663, 0.048], [0.104, 0.142, 0.103], [0, 0, 0], 0.136, 0)
  m.bean(skin, [0, 1.635, 0.088], [0.095, 0.116, 0.093], [0.02, 0, 0], 0.15, 0.04)
  m.rod('#282527', [0, 1.545, 0.098], [0, 1.61, 0.119], 0.081, 0.079)
  m.bean('#966244', [0, 1.662, 0.17], [0.024, 0.038, 0.031], [0.27, 0, 0], 0.21)
  for (const side of [-1, 1]) {
    m.slab('#302c24', [side * 0.044, 1.703, 0.169], [0.051, 0.008, 0.019], [0, 0.22 * side, -0.048 * side])
    m.dot('#211916', [side * 0.041, 1.686, 0.169], 0.009)
  }
  // A broad weather hood shelters the brow without enlarging the skull.
  m.cloth(
    jacket,
    24,
    9,
    (u, v) => {
      const a = u * tau,
        r = 0.146 * (1 - 0.17 * v + 0.093 * sin(v * pi))
      return [r * sin(a), 1.673 + r * 1.194 * cos(a) - 0.062 * v ** 6, 0.167 - v * 0.29 + 0.033 * cos(a)]
    },
    0.21,
  )
  m.bean(fold, [0, 1.647, -0.084], [0.152, 0.165, 0.094], [0, 0, 0], 0.21, 0.042)
  m.wire(
    '#e1a84f',
    Array.from({ length: 25 }, (_, i) => {
      const a = (i * tau) / 24
      return [0.146 * sin(a), 1.673 + 0.174 * cos(a), 0.167 + 0.033 * cos(a)] as V
    }),
    0.011,
  )
  m.wire(
    '#794320',
    [
      [0, 1.84, 0.201],
      [0, 1.847, 0.109],
      [0, 1.826, -0.006],
      [0, 1.776, -0.151],
      [0, 1.59, -0.163],
    ],
    0.006,
  )
  m.wire(
    '#505849',
    [
      [-0.124, 1.549, 0.047],
      [0, 1.516, 0.192],
      [0.147, 1.543, 0.026],
    ],
    0.048,
  )
  // Framed pack, bedroll, pockets, webbing, brass catches and enamel flask.
  m.block(cloth, [0, 1.219, -0.245], [0.473, 0.624, 0.268], 0.063, [0.084, 0, 0], 0.093)
  m.block('#53593e', [0, 1.103, -0.398], [0.375, 0.241, 0.118], 0.043, [0.084, 0, 0], 0.08)
  m.block('#83805c', [0, 1.404, -0.347], [0.476, 0.182, 0.151], 0.047, [0.094, 0, 0], 0.13)
  m.rod('#877657', [-0.296, 1.533, -0.312], [0.296, 1.533, -0.312], 0.099, 0.099, 0.19, 14)
  for (const side of [-1, 1]) {
    m.rod(leather, [0.167 * side, 1.533, -0.312], [0.202 * side, 1.533, -0.312], 0.107)
    m.slab('#4c3927', [0.146 * side, 1.211, -0.465], [0.036, 0.493, 0.019], [0.043, 0, 0])
    m.slab('#af854f', [0.146 * side, 1.308, -0.482], [0.058, 0.052, 0.024])
    m.slab(stitch, [side * 0.222, 1.283, -0.354], [0.015, 0.312, 0.013])
  }
  m.rod('#75817e', [-0.292, 1.003, -0.21], [-0.292, 1.243, -0.21], 0.076, 0.071, 0.52, 11)
  m.rod(iron, [-0.292, 1.216, -0.21], [-0.292, 1.264, -0.21], 0.047)
  m.rod(hemp, [0.256, 0.876, -0.239], [0.272, 1.437, -0.23], 0.022)
  return m.complete()
}
function parts() {
  const upper = new Kit(),
    lower = new Kit(),
    foot = new Kit(),
    sleeve = new Kit(),
    wrist = new Kit()
  upper.rod(pants, [0, 0.038, 0], [0, -0.418, 0], 0.118, 0.087, 0.092, 11)
  upper.bean(pants, [0, -0.057, 0], [0.122, 0.153, 0.135], [0, 0, 0], 0.082)
  upper.block('#515845', [0, -0.233, 0.088], [0.16, 0.131, 0.06], 0.02)
  upper.slab('#6d715a', [0, -0.201, 0.12], [0.153, 0.041, 0.015])
  lower.bean('#353c32', [0, 0.015, 0.016], [0.091, 0.096, 0.103], [0, 0, 0], 0.173)
  lower.rod(pants, [0, 0, 0], [0, -0.421, 0], 0.092, 0.071, 0.132, 10)
  lower.rod('#3b3329', [0, -0.252, 0], [0, -0.443, 0], 0.086, 0.084)
  for (let i = 0; i < 3; i++)
    lower.rod(boot, [0, -0.24 - i * 0.052, 0], [0, -0.264 - i * 0.052, 0], 0.092, 0.089)
  foot.block(boot, [0, -0.035, 0.047], [0.164, 0.146, 0.289], 0.046, undefined, 0.15)
  foot.block(rubber, [0, -0.109, 0.055], [0.176, 0.044, 0.31], 0.013)
  foot.slab('#70503a', [0, 0.013, 0.113], [0.12, 0.021, 0.085], [-0.24, 0, 0])
  sleeve.bean(jacket, [0, -0.119, 0], [0.093, 0.203, 0.101], [0, 0, 0], 0.17, -0.04)
  sleeve.rod(fold, [0, -0.245, 0], [0, -0.326, 0], 0.088, 0.081)
  sleeve.rod(cut, [0, -0.13, 0], [0, -0.151, 0], 0.098)
  wrist.rod(jacket, [0, 0.009, 0], [0, -0.268, 0], 0.087, 0.067)
  wrist.rod(leather, [0, -0.237, 0], [0, -0.284, 0], 0.075)
  wrist.bean('#42382f', [0, -0.321, 0.002], [0.062, 0.092, 0.068], [0, 0, 0], 0.214)
  wrist.dot(boot, [0.045, -0.322, 0.051], 0.029)
  return {
    trunk: trunk(),
    upper: upper.complete(),
    lower: lower.complete(),
    foot: foot.complete(),
    sleeve: sleeve.complete(),
    wrist: wrist.complete(),
  }
}
let cached: ReturnType<typeof parts> | undefined
function link(parent: T.Object3D, g: T.BufferGeometry, m: T.Material, p: V) {
  const mesh = new T.Mesh(g, m)
  mesh.position.set(...p)
  mesh.layers.set(1)
  parent.add(mesh)
  return mesh
}
export class Ranger {
  torso: T.Mesh
  legs: {
    hip: T.Mesh
    knee: T.Mesh
    ankle: T.Mesh
    shoulder: T.Mesh
    elbow: T.Mesh
    hand: T.Group
    side: number
  }[] = []
  phase = 0
  move = 0
  aim = 0
  windup = 0
  swing = 0
  crouch = 0
  footHeights = [0, 0]
  constructor(parent: T.Group, material: T.Material) {
    cached ??= parts()
    const g = cached
    this.torso = link(parent, g.trunk, material, [0, 0, 0])
    for (const side of [-1, 1]) {
      const hip = link(parent, g.upper, material, [0.116 * side, 0.92, 0])
      const knee = link(hip, g.lower, material, [0, -0.421, 0])
      const ankle = link(knee, g.foot, material, [0, -0.421, 0])
      const shoulder = link(this.torso, g.sleeve, material, [side * 0.267, 1.397, 0.025])
      const elbow = link(shoulder, g.wrist, material, [0, -0.307, 0])
      const hand = new T.Group()
      hand.position.set(0, -0.322, 0)
      elbow.add(hand)
      this.legs.push({ hip, knee, ankle, shoulder, elbow, hand, side })
    }
  }
  step(v: number) {
    this.move += (clamp(v / 2.2) - this.move) * 0.205
    this.phase = (this.phase + v / 60 / 1.42) % 1
  }
  pose(t: number) {
    const walking = this.move
    const lift =
      0.012 * sin(t * 2.8) +
      walking * (0.015 + 0.034 * sin(tau * (2 * this.phase - 0.19))) -
      this.crouch * 0.259
    const tilt = 0.033 + 0.058 * walking + 0.025 * sin(t * 3.16) + 0.16 * this.crouch
    this.torso.position.set(0, lift, -tilt * 0.932)
    this.torso.rotation.set(
      tilt,
      0.071 * walking * cos(tau * this.phase) + this.swing * 0.359,
      -0.031 * walking * sin(tau * this.phase),
    )
    for (const [i, { hip, knee, ankle, shoulder, elbow, side }] of this.legs.entries()) {
      const u = (this.phase + i * 0.5) % 1,
        s = clamp((u - 0.5) * 2)
      const z = walking * (u < 0.5 ? 0.355 - 1.42 * u : -0.355 + 0.71 * s * s * (3 - 2 * s))
      const stepY = walking * 0.207 * sin(pi * s)
      const y = 0.901 + lift
      hip.position.y = y
      const below = y - 0.133 - stepY - clamp(this.footHeights[i], -0.11, 0.24)
      const d = Math.sqrt(below * below + z * z)
      const bend = Math.acos(clamp(d / 0.842, 0.14, 1))
      hip.rotation.x = -Math.atan2(z, below) - bend
      knee.rotation.x = 2 * bend
      ankle.rotation.x = -hip.rotation.x - knee.rotation.x + 0.235 * sin(pi * 2 * s) * walking
      const armed = this.aim && side === 1
      shoulder.rotation.set(
        armed ? -0.49 + this.windup * 0.53 - this.swing * 0.78 : z * 1.09 - 0.11,
        0.06 * side,
        side * (0.102 + (armed ? 0.227 : 0)),
      )
      elbow.rotation.x = armed ? -0.96 + this.swing * 0.79 : -0.235 - 0.31 * walking
    }
  }
}
