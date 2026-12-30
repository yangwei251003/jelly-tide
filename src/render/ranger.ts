import * as T from 'three'
import { grip } from './hands'
import { Kit, brass, iron, hemp, steel, cos, sin } from './field-kit'
import { clamp, lerp, pi, tau, smooth } from '../core/math'
import type { V } from './sculpt'

const jacket = '#b66b2c',
  fold = '#754225',
  cut = '#d99c56',
  pants = '#485148',
  stitch = '#bd9c69',
  boot = '#422e20',
  rubber = '#221f1a',
  leather = '#58341e',
  cloth = '#6e7052',
  skin = '#b57b5c'
// Heights in metres, pivot at ground. Knee, ankle, elbow and wrist pivots
// are independent; each limb mesh shares the same baked cloth detail.
function trunk() {
  const m = new Kit()
  const profile = [
    [0.817, 0.226, 0.156],
    [0.852, 0.234, 0.162],
    [0.966, 0.238, 0.177],
    [1.05, 0.211, 0.158],
    [1.147, 0.194, 0.146],
    [1.23, 0.22, 0.169],
    [1.368, 0.231, 0.162],
    [1.44, 0.243, 0.15],
    [1.504, 0.166, 0.124],
    [1.558, 0.137, 0.126],
  ]
  const ring = (u: number, j: number): V => {
    const [y, s, t] = profile[j],
      a = u * tau,
      tension = 0.032 + 0.055 * Math.exp(-((j - 4) ** 2) * 0.56),
      f = 1 + tension * sin(a * 6 + y * 19) + 0.018 * cos(a * 10 - y * 14) + 0.024 * sin(a * 3 + j * 2.18)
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
  // Torn storm flap, a stitched field patch, map pocket and zip pull.
  for (const side of [-1, 1]) {
    m.slab(
      '#995627',
      [side * 0.09, 1.271, 0.174],
      [0.106, 0.151, 0.032],
      [0.016, side * 0.24, side * 0.052],
    )
    m.slab(
      '#bf8143',
      [side * 0.089, 1.324, 0.191],
      [0.111, 0.043, 0.015],
      [0.018, side * 0.23, side * 0.052],
    )
    m.slab(
      '#d0aa6e',
      [side * 0.089, 1.342, 0.199],
      [0.104, 0.004, 0.009],
      [0.018, side * 0.23, side * 0.052],
    )
    m.rod('#71502e', [side * 0.09, 1.32, 0.193], [side * 0.09, 1.32, 0.208], 0.011, 0.009, 0.38, 5)
    m.rod('#524531', [side * 0.148, 1.225, 0.17], [side * 0.158, 1.425, 0.164], 0.017, 0.019, 0.16, 6)
    m.slab('#6a5134', [side * 0.149, 0.991, 0.193], [0.028, 0.093, 0.026], [0, side * 0.4, 0])
  }
  m.slab('#564732', [-0.104, 1.18, 0.169], [0.087, 0.034, 0.024], [-0.02, -0.29, 0.02])
  m.slab('#bbaa7c', [-0.105, 1.184, 0.181], [0.049, 0.008, 0.008], [0, -0.29, 0.02])
  m.rod('#ceb584', [0.012, 1.313, 0.207], [0.025, 1.388, 0.199], 0.006, 0.009, 0.24, 5)
  m.rod('#52463c', [0, 1.437, 0], [0, 1.63, 0], 0.143, 0.103)
  // Neck gaiter sits inside the rain shell. Keep its folds on the torso.
  m.rod('#464938', [0, 1.461, 0.037], [0, 1.555, 0.035], 0.159, 0.129, 0.16, 13)
  m.wire(
    '#74755c',
    [
      [-0.15, 1.518, 0.074],
      [-0.044, 1.467, 0.19],
      [0.127, 1.522, 0.156],
    ],
    0.02,
    0.16,
    5,
  )
  return m.complete()
}

function head() {
  const m = new Kit()
  m.bean('#88543e', [0, 1.66, 0.052], [0.107, 0.142, 0.113], [0, 0, 0], 0.136, 0)
  m.bean(skin, [0, 1.651, 0.086], [0.096, 0.122, 0.104], [0.033, 0, 0], 0.15, 0.04)
  m.bean('#92593e', [0, 1.595, 0.144], [0.074, 0.063, 0.044], [0.08, 0, 0], 0.16, 0.036, 0.83, 11)
  m.bean('#51352a', [0, 1.563, 0.137], [0.068, 0.041, 0.047], [0.124, 0, 0], 0.12, -0.06, 0.79, 10)
  m.bean('#a7674a', [0, 1.665, 0.182], [0.017, 0.041, 0.022], [0.25, 0, 0], 0.17, 0.01, 0.91, 9)
  m.bean('#b6754f', [0, 1.636, 0.198], [0.019, 0.013, 0.016], [0, 0, 0], 0.21, 0, 0.78, 8)
  m.rod('#4e2d23', [-0.031, 1.603, 0.189], [0.028, 1.602, 0.189], 0.0045, 0.003, 0.18, 5)
  for (const side of [-1, 1]) {
    m.rod('#442f23', [side * 0.014, 1.696, 0.181], [side * 0.067, 1.704, 0.16], 0.008, 0.006, 0.08, 6)
    m.rod('#633c2b', [side * 0.021, 1.677, 0.187], [side * 0.059, 1.679, 0.172], 0.009, 0.007, 0.11, 6)
    m.rod('#d7bd9c', [side * 0.022, 1.675, 0.189], [side * 0.056, 1.678, 0.174], 0.004, 0.003, 0.18, 5)
    m.bean('#29211d', [side * 0.039, 1.677, 0.186], [0.007, 0.006, 0.006], [0, 0, 0], 0.22, 0, 0.92, 7)
    m.rod('#513628', [side * 0.079, 1.618, 0.149], [side * 0.056, 1.559, 0.161], 0.012, 0.018, 0.08, 6)
    m.rod('#644430', [side * 0.01, 1.616, 0.19], [side * 0.04, 1.608, 0.182], 0.006, 0.004, 0.15, 5)
    // Folded dark lining between cheek and waxed outer hood.
    m.wire(
      '#493829',
      [
        [side * 0.061, 1.551, 0.138],
        [side * 0.11, 1.68, 0.128],
        [side * 0.069, 1.778, 0.15],
      ],
      0.025,
      0.13,
      5,
    )
  }
  for (let i = 0; i < 6; i++) {
    const x = -0.067 + i * 0.027
    m.rod(
      '#493225',
      [x - 0.01, 1.774, 0.15],
      [x + 0.018, 1.724 + 0.008 * cos(i), 0.166 - 0.14 * Math.abs(x)],
      0.019,
      0.004,
      0.16,
      6,
    )
  }
  // A broad weather hood shelters the brow without enlarging the skull.
  m.cloth(
    jacket,
    24,
    9,
    (u, v) => {
      const a = u * tau,
        r = 0.146 * (1 - 0.1 * v + 0.14 * sin(v * pi) + 0.033 * sin(5 * a + v * 4) * v)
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
  return m.complete().translate(0, -1.512, 0)
}

function knapsack() {
  const m = new Kit()
  // Framed pack, bedroll, pockets, webbing, brass catches and enamel flask.
  m.block(cloth, [0, 1.219, -0.245], [0.473, 0.624, 0.268], 0.063, [0.084, 0, 0], 0.093)
  m.block('#53593e', [0, 1.103, -0.398], [0.375, 0.241, 0.118], 0.043, [0.084, 0, 0], 0.08)
  m.block('#83805c', [0, 1.404, -0.347], [0.476, 0.182, 0.151], 0.047, [0.094, 0, 0], 0.13)
  m.rod('#877657', [-0.296, 1.533, -0.312], [0.296, 1.533, -0.312], 0.099, 0.099, 0.19, 14)
  for (const side of [-1, 1]) {
    m.rod(leather, [0.167 * side, 1.533, -0.312], [0.202 * side, 1.533, -0.312], 0.107)
    m.slab('#4c3927', [0.146 * side, 1.211, -0.465], [0.036, 0.493, 0.019], [0.043, 0, 0])
    m.slab('#af854f', [0.146 * side, 1.308, -0.482], [0.058, 0.052, 0.024])
    m.slab(leather, [0.146 * side, 1.31, -0.496], [0.034, 0.029, 0.01])
    m.slab(stitch, [0.146 * side, 1.288, -0.503], [0.008, 0.053, 0.008])
    m.slab('#4a462c', [side * 0.116, 1.394, -0.43], [0.032, 0.145, 0.024], [0, side * 0.064, 0])
    m.slab('#877e58', [side * 0.17, 1.038, -0.457], [0.044, 0.052, 0.032], [0, side * 0.05, side * 0.2])
    // The rolled oilskin is tied down with two leather straps.
    m.rod(leather, [side * 0.154, 1.534, -0.312], [side * 0.18, 1.534, -0.312], 0.111, 0.111, 0.15, 15)
    m.rod('#a48656', [side * 0.262, 1.534, -0.312], [side * 0.299, 1.534, -0.312], 0.079, 0.079, 0.12, 14)
    m.rod('#514734', [side * 0.298, 1.534, -0.312], [side * 0.302, 1.534, -0.312], 0.045, 0.045, 0.09, 10)
    m.slab(stitch, [side * 0.222, 1.283, -0.354], [0.015, 0.312, 0.013])
  }
  m.rod('#75817e', [-0.292, 1.003, -0.21], [-0.292, 1.243, -0.21], 0.076, 0.071, 0.52, 11)
  m.rod(iron, [-0.292, 1.216, -0.21], [-0.292, 1.264, -0.21], 0.047)
  m.rod(hemp, [0.256, 0.876, -0.239], [0.272, 1.437, -0.23], 0.022)
  m.slab('#96875e', [0, 1.167, -0.464], [0.252, 0.043, 0.021], [0.069, 0, 0.014])
  m.slab('#534c34', [0, 1.148, -0.473], [0.246, 0.008, 0.006])
  m.slab('#b7ab7c', [-0.053, 1.076, -0.467], [0.077, 0.049, 0.013], [0.068, 0, -0.06])
  for (let i = -4; i <= 4; i++) m.slab('#c9b887', [0.024 * i, 1.178, -0.477], [0.014, 0.003, 0.009])
  return m.complete().translate(0, -1.431, 0.18)
}

// Pinch the sleeve at the joint, alternating folds along the inner arm.
// These rings remain attached to the elbow as the two arm bones turn.
function sleeveFold(m: Kit, colour: string, start: number, length: number, a: number, b: number) {
  m.cloth(
    colour,
    13,
    8,
    (u, v) => {
      const t = u * tau
      const cuff = Math.sin(v * pi)
      const crease = 0.0064 * sin(6 * t + v * 7) + (0.0095 * cuff + 0.002) * sin(t * 2 + v * 18)
      const r = lerp(a, b, v) + crease
      return [r * sin(t), start - length * v + 0.01 * cuff * cos(3 * t + v * 7), r * cos(t)]
    },
    0.15,
  )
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
  sleeveFold(sleeve, jacket, -0.051, 0.237, 0.102, 0.089)
  sleeveFold(wrist, '#ab6227', 0.0, 0.243, 0.09, 0.076)
  sleeveFold(upper, pants, -0.086, 0.303, 0.117, 0.089)
  sleeveFold(lower, '#455044', 0.0, 0.226, 0.096, 0.083)
  lower.slab('#5b5844', [0, -0.049, 0.098], [0.09, 0.046, 0.01], [0.12, 0, 0.13])
  sleeve.rod('#7d4727', [0, -0.227, 0], [0, -0.242, 0], 0.099, 0.097, 0.17, 10)
  wrist.rod('#5f4c31', [0, -0.222, 0], [0, -0.235, 0], 0.081, 0.08, 0.09, 10)
  for (let j = 0; j < 4; j++) {
    const y = -0.398 + 0.041 * j
    const sign = j % 2 ? 1 : -1
    lower.rod('#947558', [-sign * 0.041, y, 0.082], [sign * 0.041, y + 0.039, 0.082], 0.006, 0.005, 0.17, 4)
    upper.slab('#8c8766', [-0.048 + 0.03 * j, -0.183, 0.132], [0.014, 0.004, 0.01])
    wrist.rod(
      '#392e24',
      [-0.038, -0.346 + 0.016 * j, 0.053],
      [0.039, -0.346 + 0.016 * j, 0.049],
      0.006,
      0.007,
      0.17,
      5,
    )
    foot.rod(
      '#8e735b',
      [-0.05, 0.025 - j * 0.008, 0.071 + j * 0.022],
      [0.05, 0.026 - j * 0.008, 0.083 + j * 0.022],
      0.005,
      0.004,
      0.16,
      5,
    )
  }
  foot.rod('#362a1f', [-0.064, -0.046, 0.188], [0.064, -0.046, 0.188], 0.013, 0.009, 0.17, 6)
  const fin = new Kit(),
    lenses = new Kit(),
    belt = new Kit()
  fin.cloth('#314f5d', 5, 5, (u, v) => [
    (u - 0.5) * (0.168 + 0.145 * v),
    -0.111 + 0.06 * v * v - 0.025 * sin(u * pi),
    0.084 + v * 0.44,
  ])
  for (const side of [-1, 1]) {
    fin.rod('#528599', [side * 0.083, -0.108, 0.076], [side * 0.15, -0.047, 0.535], 0.021, 0.009)
    lenses.rod(brass, [side * 0.052, 1.685, 0.154], [side * 0.052, 1.685, 0.204], 0.058, 0.052, 0.5, 12)
    lenses.rod(
      '#6498a5',
      [side * 0.052, 1.685, 0.205],
      [side * 0.052, 1.685, 0.223],
      0.044,
      0.042,
      0.96,
      12,
    )
  }
  for (let i = 0; i < 10; i++)
    belt.block(
      i % 3 ? '#b48447' : '#e5a64a',
      [0.236 * sin((i * tau) / 10), 1.051, 0.232 * cos((i * tau) / 10)],
      [0.132, 0.124, 0.092],
      0.018,
      [0, (i * tau) / 10, 0],
    )
  return {
    fin: fin.complete(),
    lenses: lenses.complete(),
    belt: belt.complete(),
    trunk: trunk(),
    head: head(),
    pack: knapsack(),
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
  head: T.Mesh
  pack: T.Mesh
  lenses: T.Mesh
  belt: T.Mesh
  fins: T.Mesh[] = []
  depth = 0
  water = 0
  run = 0
  running = false
  stroke = 0
  private lastDistance = 0
  private hasDistance = false
  pitch = 0
  floatY = 0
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
  held = 'hand'
  elapsed = 1
  windup = 0
  swing = 0
  crouch = 0
  footHeights = [0, 0]
  private pad = new T.Vector3()
  private previousLift = 0
  private finsOut = [0, 0]
  // Terrain probes are attached to the boot, not to the belly of the
  // character. Retract a fin when there is no room even at half extension.
  settle(root: T.Group, floor: (p: T.Vector3) => number, dt: number) {
    root.updateMatrixWorld(true)
    const pad = this.pad
    let gap = 0
    for (const [i, leg] of this.legs.entries()) {
      const clearance = (x: number, y: number, z: number) => {
        pad.set(x, y, z).applyMatrix4(leg.ankle.matrixWorld)
        return floor(pad) - pad.y
      }
      for (const side of [-0.089, 0.089]) {
        gap = Math.max(gap, clearance(side, -0.131, -0.101), clearance(side, -0.131, 0.211))
        // Near the end of the kick the toe can point straight down. The
        // top of the boot now leads the sole on an uphill exit.
        if (this.water > 0.08)
          gap = Math.max(gap, clearance(side, 0.043, 0.211), clearance(side, 0.043, -0.101))
      }
      const fin = this.fins[i]
      if (fin.visible) {
        let stretch = Math.min(smooth(0.71, 1.27, this.depth), Math.max(0.4, this.finsOut[i] + dt * 2.38))
        while (stretch > 0.38) {
          const need = Math.max(
            clearance(0.156, -0.082, stretch * 0.551),
            clearance(-0.156, -0.082, stretch * 0.551),
            clearance(0, -0.137, stretch * 0.32),
          )
          if (need <= gap - 0.016) break
          stretch -= 0.09
        }
        this.finsOut[i] = stretch
        fin.visible = stretch > 0.38
        fin.scale.z = stretch || 1
      } else this.finsOut[i] = 0
    }
    const lift = Math.min(0.51, Math.max(gap, this.previousLift - 3.46 * dt))
    this.previousLift = lift
    root.position.y += lift
    if (lift > 0) root.updateMatrixWorld(true)
    return lift
  }
  constructor(parent: T.Group, material: T.Material) {
    cached ??= parts()
    const g = cached
    this.torso = link(parent, g.trunk, material, [0, 0, 0])
    this.head = link(this.torso, g.head, material, [0, 1.512, 0])
    this.pack = link(this.torso, g.pack, material, [0, 1.431, -0.18])
    this.lenses = link(this.head, g.lenses, material, [0, -1.512, 0])
    this.lenses.visible = false
    this.belt = link(this.torso, g.belt, material, [0, 0, 0])
    this.belt.visible = false
    for (const side of [-1, 1]) {
      const hip = link(parent, g.upper, material, [0.116 * side, 0.92, 0])
      const knee = link(hip, g.lower, material, [0, -0.421, 0])
      const ankle = link(knee, g.foot, material, [0, -0.421, 0])
      const fin = link(ankle, g.fin, material, [0, 0, 0])
      fin.visible = false
      this.fins.push(fin)
      const shoulder = link(this.torso, g.sleeve, material, [side * 0.242, 1.397, 0.025])
      const elbow = link(shoulder, g.wrist, material, [0, -0.307, 0])
      const hand = new T.Group()
      hand.position.set(0, -0.322, 0)
      elbow.add(hand)
      this.legs.push({ hip, knee, ankle, shoulder, elbow, hand, side })
    }
  }
  follow(
    root: T.Group,
    pivot: T.Group,
    sea: number,
    dt: number,
    flippers: boolean,
    floor: (p: T.Vector3) => number,
  ) {
    const swim = this.water
    pivot.rotation.x = this.pitch
    pivot.position.set(0, 0.9 * (1 - Math.cos(this.pitch)), -0.9 * Math.sin(this.pitch))
    const hipWater = 0.164 + 0.321 * (1 - this.move)
    const bottom = sea - this.depth + 0.022
    const waterY = Math.max(bottom - 0.09, sea - 0.95 - hipWater + this.floatY)
    root.position.y = lerp(bottom, waterY, swim)
    for (const f of this.fins) f.visible = flippers && this.depth > 0.73
    for (const [i, leg] of this.legs.entries()) {
      const y = (floor(leg.ankle.getWorldPosition(this.pad)) - root.position.y) * (1 - swim)
      this.footHeights[i] += clamp(dt * 18) * (clamp(y, -0.107, 0.19) - this.footHeights[i])
    }
  }
  step(v: number) {
    this.move += (clamp(v / 1.61) - this.move) * (v < 0.14 ? 0.29 : 0.24)
    this.run += (Number(this.running && v > 3.1) - this.run) * 0.161
    this.stroke = (this.stroke + (v * 0.182 + 0.264) / 60) % 1
  }
  // Measured distance, not elapsed time, advances the supporting foot.
  // Terrain height comes from the same triangles used for player collision.
  drive(distance: number, depth: number, run: boolean, t: number) {
    this.running = run
    this.depth = depth
    this.water = smooth(0.42, 1.1, depth)
    const advance = this.hasDistance ? Math.max(0, distance - this.lastDistance) : 0
    this.lastDistance = distance
    this.hasDistance = true
    this.phase = (this.phase + advance / (1.056 * lerp(1.54, 2.62, this.run))) % 1
    const breathe = 0.5 - 0.5 * cos(this.stroke * tau)
    this.pitch = this.water * lerp(0.355, 1.062 - 0.223 * breathe, this.move)
    this.floatY = this.water * (0.024 * sin(t * 3) + 0.032 * breathe)
  }
  pose(t: number) {
    const swim = this.water,
      run = this.run
    // A breaststroke is a closed joint cycle. The arms catch the water,
    // the knees fold, then the feet kick as the hands reach and glide.
    // Avoid wrapping a shoulder through pi at partial immersion.
    const stroke = this.stroke
    const draw = smooth(0.093, 0.466, stroke) * (1 - smooth(0.523, 0.832, stroke))
    const fan = smooth(0.052, 0.296, stroke) * (1 - smooth(0.339, 0.59, stroke))
    const tuck = smooth(0.23, 0.514, stroke) * (1 - smooth(0.56, 0.776, stroke))
    const frog = smooth(0.287, 0.57, stroke) * (1 - smooth(0.605, 0.797, stroke))
    const snap = smooth(0.42, 0.631, stroke) * (1 - smooth(0.655, 0.882, stroke))
    const walking = this.move * (1 - swim),
      turn = cos(tau * this.phase)
    let lift =
      0.011 * sin(t * 2.8) +
      walking * (0.006 + lerp(0.033, 0.064, run) * sin(tau * (2 * this.phase - 0.19) - run * 1.81)) -
      this.crouch * 0.16
    // A loaded leg cannot stretch beyond hip-to-ankle length. Lower
    // the pelvis slightly at heel strike before solving both knees.
    const stance = lerp(0.52, 0.302, run),
      reach = stance * lerp(1.54, 2.62, run) * 0.5
    for (let i = 0; i < 2; i++) {
      const u = (this.phase + i * 0.5) % 1
      if (u > stance) continue
      const z = walking * reach * (1 - (2 * u) / stance)
      const room = Math.sqrt(0.842 ** 2 - z * z) - 0.764 + clamp(this.footHeights[i], -0.11, 0.24)
      lift = Math.min(lift, room + 0.17 * swim)
    }
    const tilt =
      0.026 + 0.058 * walking + 0.128 * run * (1 - swim) + 0.011 * sin(t * 3.16) + 0.36 * this.crouch
    this.torso.position.set(0, lift, -tilt * 0.932)
    this.torso.rotation.set(
      tilt,
      0.118 * walking * turn + this.swing * 0.359 + swim * 0.103 * sin(this.stroke * tau),
      -0.052 * walking * sin(tau * this.phase) - swim * 0.086 * cos(this.stroke * tau),
    )
    const idleLook = (1 - walking) * (1 - swim) * (this.aim ? 0 : 1)
    this.head.rotation.set(
      -0.46 * tilt - 0.154 * swim + 0.026 * idleLook * sin(t * 1.64),
      0.173 * idleLook * sin(0.85 * t) * cos(0.39 * t) - 0.077 * walking * turn - 0.197 * this.swing,
      0.019 * walking * sin(tau * this.phase) - 0.013 * idleLook * cos(t * 1.12),
    )
    this.pack.rotation.set(
      -0.025 * walking * sin(2 * tau * this.phase - 0.8),
      0,
      0.034 * walking * sin(tau * this.phase - 0.7),
    )
    this.pack.position.y = 1.431 + 0.012 * walking * sin(2 * tau * this.phase - 1.15)
    for (const [i, { hip, knee, ankle, shoulder, elbow, side }] of this.legs.entries()) {
      const u = (this.phase + i * 0.5) % 1,
        s = clamp((u - stance) / (1 - stance))
      const z = walking * reach * (u < stance ? 1 - (2 * u) / stance : 2 * s * s * (3 - 2 * s) - 1)
      const stepY =
        walking *
        (0.146 + 0.179 * run + clamp(this.depth) * 0.17) *
        sin(pi * s) *
        (1 + run * 0.23 * cos(pi * s))
      const y = 0.897 + lift
      hip.position.y = y
      const below = y - 0.133 - stepY - clamp(this.footHeights[i], -0.11, 0.24)
      const d = Math.sqrt(below * below + z * z)
      const bend = Math.acos(clamp(d / 0.842, 0.14, 1))
      const leg = -Math.atan2(z, below) - bend
      const kneeAngle = 2 * bend
      const kick = sin(tau * this.stroke * 2 + t * 0.76) * side,
        idle = 1 - this.move
      hip.rotation.x = lerp(leg, lerp(-0.45 - 0.19 * kick, 0.164 - 0.745 * frog, this.move), swim)
      hip.rotation.z = side * swim * (0.079 + 0.44 * snap * this.move + idle * (0.257 + 0.14 * sin(t * 4)))
      knee.rotation.x = lerp(kneeAngle, lerp(0.771 + 0.256 * kick, 0.169 + 1.12 * frog, this.move), swim)
      ankle.rotation.x = lerp(
        -leg - kneeAngle + (0.27 + 0.23 * run) * sin(pi * 2 * s) * walking,
        1.056 - 0.802 * frog,
        swim,
      )
      const armed = this.aim && side === 1
      const swing = armed ? -0.49 + this.windup * 0.53 - this.swing * 0.78 : z * (1.41 + 0.42 * run) - 0.11
      const scull = -0.67 + 0.16 * sin(t * 3.37 + side)
      const sweep = lerp(scull, -2.516 + 1.248 * draw, this.move)
      const spread = lerp(
        0.74 + 0.219 * sin(t * 2.39 + side),
        0.092 + 1.125 * fan + 0.324 * tuck,
        this.move,
      )
      shoulder.rotation.set(
        lerp(swing, sweep, swim),
        side * (0.071 + 0.165 * swim * fan),
        side * lerp(0.106 + (armed ? 0.227 : 0), spread, swim),
        'XZY',
      )
      elbow.rotation.set(
        lerp(
          armed ? -0.96 + this.swing * 0.79 : -0.243 - (0.32 + 0.684 * run) * walking,
          lerp(-0.587, -0.186 - 1.342 * tuck, this.move),
          swim,
        ),
        0,
        -side * swim * (0.27 + 0.53 * tuck + 0.11 * idle),
        'XZY',
      )
    }
    grip(this)
  }
}
