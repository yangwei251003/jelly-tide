import * as T from 'three'
import { Spring, clamp, stream, tau, pi } from '../core/math'
import { type V, at } from './sculpt'
import { Kit, sin, cos, brass } from './field-kit'
import { Ranger } from './ranger'
import { wildModel } from './wildlife'
import { native, species } from '../data/fauna'
import type { Palette } from './materials'

export const types = [
  'ruan',
  'tuan',
  'sprig',
  'pearl',
  'crab',
  'puff',
  'thorn',
  'warden',
  ...species,
] as const
export type Creature = (typeof types)[number]
const bodyCache = new Map<Creature, T.BufferGeometry[]>()
export function jelly(type: Creature) {
  return type === 'ruan' || type === 'tuan' || type === 'sprig' || type === 'pearl' || type === 'puff'
}
// A wild moon jelly has a low, wide umbrella. Its four crescent lobes and
// thin trailing oral arms remain legible next to Tuan at inventory scale.
function moon(shell: Kit, trim: Kit, core: Kit) {
  const rim = (a: number, v: number): V => {
    const angle = pi * 0.5 * v
    const r = (0.83 + 0.026 * cos(a * 16) * (1 - v) ** 3) * cos(angle)
    return [sin(a) * r, 0.38 + 0.408 * sin(angle) + 0.04 * sin(a * 8) * (1 - v) ** 3, cos(a) * r]
  }
  shell.cloth('#739aa1', 48, 13, (u, v) => rim(-u * tau, v), 0.69)
  shell.bean('#7eabae', [0, 0.4, 0], [0.785, 0.098, 0.785], [0, 0, 0], 0.56, 0, 0.95, 28)
  for (let j = 0; j < 16; j++) {
    const a = (tau * j) / 16
    const b = 0.7 + 0.058 * sin(3 * a),
      y = 0.18 + 0.083 * sin(5 * a)
    shell.wire(
      '#81b5bc',
      [
        rim(a, 0.01),
        [sin(a + 0.06) * b, 0.249, cos(a + 0.06) * b],
        [sin(a + 0.19) * (0.9 * b), y, cos(a + 0.19) * (0.9 * b)],
      ],
      0.014,
      0.56,
      4,
    )
    if (j % 2 === 0)
      trim.wire(
        '#d7d8bc',
        Array.from({ length: 6 }, (_, i) => rim(a, 0.01 + 0.152 * i)),
        0.009,
        0.51,
        4,
      )
  }
  for (let j = 0; j < 4; j++) {
    const a = j * pi * 0.5 + 0.08
    const radial = (r: number, y: number, t: number): V => [
      r * sin(a) + t * cos(a),
      y,
      r * cos(a) - t * sin(a),
    ]
    const curl = Array.from({ length: 9 }, (_, i) => {
      const k = 0.21 * pi + 0.196 * i * pi
      const r = 0.299 - 0.138 * cos(k)
      return radial(r, 0.808 - 0.32 * r * r, 0.119 * sin(k))
    })
    trim.wire('#d6b395', curl, 0.033, 0.39, 6)
    core.bean('#bca78e', radial(0.282, 0.56, 0), [0.122, 0.074, 0.174], [0.2, a, 0], 0.59, 0.16, 0.91, 10)
    for (const side of [-1, 1]) {
      shell.cloth(
        side > 0 ? '#a0c4bc' : '#89b2b8',
        2,
        8,
        (u, v) =>
          radial(
            0.13 + 0.24 * v + 0.081 * sin(tau * v + u * 2 + side),
            0.43 - 0.39 * v + 0.015 * cos(tau * u * 2),
            side * (u * 0.165 + 0.05 * sin(6 * v)),
          ),
        0.62,
      )
    }
  }
  const random = stream(371)
  for (let i = 0; i < 21; i++) {
    const a = random() * tau
    core.dot('#d0e5db', rim(a, 0.15 + random() * 0.675), 0.009 + random() * 0.011, 0.57)
  }
}
function bell(shell: Kit, trim: Kit, core: Kit, kind: Creature) {
  const tint =
    kind === 'sprig' ? '#92a776' : kind === 'pearl' ? '#92aec5' : kind === 'puff' ? '#af8b79' : '#7fb4a7'
  const rand = stream(8972)
  const diffuse = kind === 'puff' ? '#b56d35' : '#a0cbbb'
  // Scalloped lower lip around the mantle, short irregular oral arms beneath it.
  const round = (a: number, y: number): V => {
    const rad = y * pi * 0.5
    const lip = (0.038 * cos(12 * a) - 0.026) * (1 - y) ** 4
    const r = (0.675 + lip) * cos(rad) * (1 + 0.06 * sin(rad * 3))
    return [r * sin(a), 0.435 + 0.746 * sin(rad) + lip, r * cos(a)]
  }
  shell.cloth(tint, 48, 17, (u, v) => round(-tau * u, v), 0.68)
  shell.bean(tint, [0, 0.43, 0], [0.667, 0.117, 0.667], [0, 0, 0], 0.46, 0, 0.94, 36)
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12,
      b = 0.419 + 0.042 * cos(j * 5.83)
    const top: V = [b * sin(a), 0.478, b * cos(a)],
      k = 0.54 + 0.076 * sin(a * 7.62)
    const tip: V = [k * sin(a + 0.19), 0.044 + rand() * 0.084, k * cos(a + 0.19)]
    shell.wire(
      tint,
      [top, [b * sin(a - 0.071), 0.248, b * cos(a - 0.071)], tip],
      j % 2 ? 0.052 : 0.073,
      0.48,
      7,
    )
    shell.bean(tint, tip, [0.074, 0.076, 0.091], [0.2, a, 0], 0.561)
  }
  for (let j = 0; j < 8; j++) {
    const a = (j * pi) / 4
    const ribs = Array.from({ length: 8 }, (_, k) => round(a + k * 0.016, 0.85 - k * 0.116))
    core.wire(diffuse, ribs, 0.008, 0.61, 4)
    const r = 0.19
    core.bean(diffuse, [r * sin(a), 0.695, r * cos(a)], [0.103, 0.107, 0.212], [0.41, a, 0], 0.42, 0.06)
  }
  for (let j = 0; j < 27; j++) {
    const a = rand() * tau,
      h = 0.478 + 0.595 * rand(),
      r = (0.34 + 0.25 * rand()) * Math.sqrt(1 - ((h - 0.427) / 0.752) ** 2)
    const p: V = [r * sin(a), h, r * cos(a)]
    core.dot('#c9e4cc', p, 0.009 + 0.017 * rand(), 0.66)
  }
  for (let j = 0; j < 3; j++) {
    const a = j * 2.4
    trim.dot('#d8eadd', [0.583 * sin(a), 0.763, 0.583 * cos(a)], 0.022, 0.63)
  }
  if (kind === 'sprig')
    for (const k of [-1, 1])
      trim.leaf('#859452', [0, 1.156, 0], 0.37, 0.078, 0.152, 0.012, [-0.5, k * 1.57, 0], 0.4)
  if (kind === 'pearl') {
    // Wind-chime beads hang from the skirt in three distinct lengths.
    trim.dot('#f3e2bc', [0, 1.184, 0], 0.123, 0.83)
    for (let j = 0; j < 5; j++) {
      const a = (tau * j) / 5
      const b = 0.81 + 0.057 * cos(3 * a)
      const p: V = [b * sin(a), 0.341 + 0.093 * sin(2 * a), b * cos(a)]
      trim.wire(brass, [round(a, 0.28), [0.744 * sin(a), 0.595, 0.744 * cos(a)], p], 0.017, 0.69, 5)
      trim.dot('#e7dfbd', p, 0.084, 0.83)
      trim.rod(brass, [p[0], p[1] - 0.031, p[2]], [p[0], p[1] - 0.145, p[2]], 0.042, 0.072, 0.65, 8)
    }
  }
  if (kind === 'puff')
    for (let i = 0; i < 9; i++) {
      const a = (tau * i) / 9
      trim.rod(
        '#ad6941',
        [0.51 * sin(a), 0.759, 0.51 * cos(a)],
        [0.831 * sin(a), 1.24, 0.831 * cos(a)],
        0.099,
        0.009,
      )
    }
}
function crab(shell: Kit, trim: Kit, core: Kit, large: boolean) {
  const red = large ? '#515550' : '#96482d',
    rust = large ? '#6f6953' : '#b95e35',
    joint = '#592e22'
  shell.bean(red, [0, 0.517, 0], [0.753, 0.392, 0.546], [0, 0, 0], 0.54, 0.02, 0.91, 24)
  core.bean('#a98466', [0, 0.362, 0.062], [0.548, 0.286, 0.413], [0, 0, 0], 0.21)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z = -0.537 + 0.251 * i,
        x = 0.83 + 0.206 * sin(i)
      const knee: V = [x * s, 0.47 + 0.15 * sin(i * 2), z]
      trim.rod(red, [0.43 * s, 0.326, z * 0.7], knee, 0.098, 0.057)
      trim.rod(rust, knee, [(x + 0.235) * s, 0.024, z * 1.38], 0.066, 0.018)
      trim.dot(joint, knee, 0.083, 0.41)
    }
    trim.rod(joint, [s * 0.431, 0.355, 0.39], [s * 0.855, 0.439, 0.752], 0.139, 0.085)
    trim.bean(rust, [s * 0.787, 0.536, 0.881], [0.248, 0.224, 0.277], [0, s * 0.28, 0], 0.35)
    trim.rod(rust, [s * 0.714, 0.49, 0.943], [s * 0.421, 0.452, 1.276], 0.136, 0.024)
    trim.rod(rust, [s * 0.799, 0.621, 0.921], [s * 0.449, 0.786, 1.24], 0.149, 0.021)
    trim.rod(joint, [s * 0.28, 0.55, 0.42], [s * 0.28, 0.803, 0.487], 0.049, 0.038)
    trim.dot('#191c19', [s * 0.28, 0.814, 0.49], 0.066, 0.68)
    for (let i = 0; i < 4; i++)
      trim.rod(
        rust,
        [s * 0.526, 0.671, 0.348 - 0.246 * i],
        [s * 0.794, 0.816, 0.291 - 0.246 * i],
        0.103,
        0.007,
      )
  }
  if (large) {
    for (let j = 0; j < 7; j++) {
      const a = j * 2.39
      trim.stone(
        [0.34 * sin(a), 0.883, 0.23 * cos(a)],
        [0.231, 0.376, 0.243],
        j % 2 ? '#616258' : '#777569',
      )
      trim.rod(
        '#7d9991',
        [0.45 * sin(a), 0.68, 0.34 * cos(a)],
        [0.86 * sin(a), 1.21, 0.65 * cos(a)],
        0.15,
        0.012,
        0.61,
        5,
      )
    }
    trim.ring(brass, [0, 0.985, 0], 0.56, 0.03, [pi / 2, 0, 0])
  }
}
function boar(shell: Kit, trim: Kit, core: Kit) {
  shell.bean('#564334', [0, 0.712, -0.101], [0.43, 0.516, 0.754], [-0.19, 0, 0], 0.13, -0.02, 0.96, 19)
  shell.bean('#574334', [0, 0.719, 0.492], [0.387, 0.419, 0.502], [0.16, 0, 0], 0.17)
  core.bean('#7b6653', [0, 0.521, 0.836], [0.238, 0.226, 0.322], [0.47, 0, 0], 0.24)
  trim.bean('#3f332b', [0, 0.464, 1.11], [0.185, 0.133, 0.089], [0.51, 0, 0], 0.29)
  for (const x of [-1, 1]) {
    for (const z of [-0.51, 0.457]) {
      trim.rod('#4f4132', [x * 0.226, 0.725, z], [x * 0.241, 0.117, z + 0.041], 0.158, 0.071)
      trim.rod('#24201d', [x * 0.241, 0.148, z + 0.042], [x * 0.248, 0.007, z + 0.082], 0.067, 0.081)
    }
    trim.dot('#191b1d', [x * 0.25, 0.762, 0.797], 0.042)
    trim.rod('#402f26', [x * 0.237, 0.941, 0.631], [x * 0.368, 1.24, 0.468], 0.126, 0.016)
    trim.rod('#dbc89f', [x * 0.135, 0.44, 0.862], [x * 0.316, 0.686, 1.014], 0.047, 0.011)
  }
  for (let j = 0; j < 14; j++)
    trim.rod(
      j % 2 ? '#493b2e' : '#655343',
      [sin(j) * 0.096, 1.042, 0.483 - j * 0.065],
      [sin(j) * 0.093, 1.353 - 0.019 * j, 0.267 - j * 0.065],
      0.086,
      0.009,
    )
}
export function shape(type: Creature) {
  const old = bodyCache.get(type)
  if (old) return old
  if (native(type)) {
    const shapes = [wildModel(type)]
    bodyCache.set(type, shapes)
    return shapes
  }
  const shell = new Kit(),
    trim = new Kit(),
    core = new Kit()
  if (type === 'ruan') moon(shell, trim, core)
  else if (jelly(type)) bell(shell, trim, core, type)
  else if (type === 'thorn') boar(shell, trim, core)
  else crab(shell, trim, core, type === 'warden')
  const shapes = [shell.complete(), trim.complete(), core.complete()]
  bodyCache.set(type, shapes)
  return shapes
}
export class Body {
  ranger?: Ranger
  root = new T.Group()
  pivot = new T.Group()
  squish = new Spring(205, 13)
  dent = new Spring(218, 15)
  pull = [new Spring(129, 11), new Spring(129, 11), new Spring(129, 11)]
  mats: T.ShaderMaterial[]
  skin: T.Mesh
  centre = new T.Vector3(0, 1, 0)
  held = false
  phase = 0
  moving = 0
  speed = 0
  flash = 0
  private wild = false
  constructor(
    public type: Creature,
    palette: Palette,
    human = false,
  ) {
    if (human) {
      this.mats = [palette.solid('plain')]
      this.ranger = new Ranger(this.pivot, this.mats[0])
      this.skin = this.ranger.torso
      this.root.add(this.pivot)
      return
    }
    const [outer, face, bubbles] = shape(type)
    if (native(type)) {
      this.wild = true
      const skin = palette.solid('fur')
      this.mats = [skin]
      this.skin = new T.Mesh(outer, skin)
      this.skin.layers.set(1)
      this.pivot.add(this.skin)
      this.root.add(this.pivot)
      return
    }
    const soft = palette.solid(jelly(type) ? 'gel' : 'face'),
      top = palette.solid('face')
    this.mats = [soft, top]
    this.skin = new T.Mesh(outer, soft)
    const features = new T.Mesh(face, top),
      foam = new T.Mesh(bubbles, top)
    // Bubbles are included in the refracted opaque pass just behind the outer skin.
    this.skin.layers.set(1)
    features.layers.set(1)
    this.skin.renderOrder = 1
    features.renderOrder = 2
    this.pivot.add(this.skin, features, foam)
    this.root.add(this.pivot)
  }
  down(hit: T.Vector3) {
    this.held = true
    this.centre.copy(this.pivot.worldToLocal(hit.clone()))
    this.dent.target = 0.285
    this.squish.target = -0.096
    this.squish.hit(-1.21)
  }
  drag(delta: T.Vector3) {
    const q = this.pivot.getWorldQuaternion(new T.Quaternion()).invert()
    const v = delta
      .clone()
      .applyQuaternion(q)
      .multiplyScalar(1 / this.root.scale.x)
      .clampLength(0, 0.64)
    this.pull.forEach((s, i) => {
      s.target = v.getComponent(i)
    })
    this.dent.target = 0.23 - v.length() * 0.46
  }
  release() {
    this.held = false
    this.squish.target = this.dent.target = 0
    for (const s of this.pull) s.target = 0
    this.squish.hit(1.47)
  }
  impact(strength: number, from: V = at(0, 0.65, 0.67)) {
    this.centre.set(...from)
    this.squish.hit(-strength)
    this.dent.hit(strength * 1.48)
    this.flash = strength > 3 ? 0.18 : 0
  }
  tick(speed: number, reduce: boolean) {
    this.ranger?.step(speed)
    this.moving += 0.19 * (clamp(speed * 0.45) - this.moving)
    const last = this.phase
    this.phase = (this.phase + 0.16 * this.moving) % tau
    if (this.phase < last) this.squish.hit(reduce ? -0.29 : -1.1)
    this.squish.tick()
    this.dent.tick()
    for (const s of this.pull) s.tick()
    this.flash = Math.max(0, this.flash - 0.017)
  }
  update(time: number, reduce = false) {
    if (this.ranger) {
      this.ranger.pose(time)
      this.mats[0].uniforms.flash.value.setRGB(this.flash * 1.38, this.flash * 0.18, this.flash * 0.07)
      return
    }
    if (this.wild) {
      const m = this.mats[0].uniforms
      const q = reduce ? 0.238 : 1
      const aim = clamp(-this.squish.value * 4),
        push = clamp(this.squish.value * 4)
      m.stride.value.set(this.phase, this.moving, aim, push)
      m.flash.value.setRGB(this.flash * 1.66, this.flash * 0.29, this.flash * 0.115)
      this.pivot.position.y =
        q * (0.012 * Math.sin(time * 2.71) + 0.037 * this.moving * Math.abs(Math.cos(this.phase)))
      this.pivot.rotation.z = 0.021 * Math.sin(this.phase) * this.moving * q
      this.pivot.scale.y = 1 - 0.063 * aim + 0.018 * push
      return
    }
    const lift = 0.5 - 0.5 * Math.cos(this.phase)
    const amp = reduce ? 0.28 : 1
    const k = clamp(
      1 +
        this.squish.value * (this.held ? 1 : amp) +
        (0.013 * Math.sin(time * 2.35 + this.root.id) + lift * this.moving * 0.113) * amp,
      0.54,
      1.45,
    )
    this.pivot.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k))
    this.pivot.position.y = lift * this.moving * 0.17 * amp
    this.pivot.rotation.z = Math.sin(this.phase) * this.moving * 0.059 * amp
    const blink = clamp((Math.cos(time * 1.239 + this.root.id * 41) - 0.997) * 340)
    this.mats[1].uniforms.blink.value = blink
    for (const m of this.mats) {
      m.uniforms.dent.value.set(this.centre.x, this.centre.y, this.centre.z, this.dent.value)
      m.uniforms.drag.value.set(this.pull[0].value, this.pull[1].value, this.pull[2].value)
      m.uniforms.flash.value.setRGB(this.flash * 2.3, this.flash * 0.37, this.flash * 0.23)
    }
  }
  dispose() {
    for (const m of this.mats) m.dispose()
  }
}
