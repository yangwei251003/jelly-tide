import * as T from 'three'
import { Spring, clamp, stream, tau } from '../core/math'
import { type V, Sculpt, at } from './sculpt'
import type { Palette } from './materials'

export const types = ['ruan', 'tuan', 'sprig', 'pearl', 'crab', 'puff', 'thorn', 'warden'] as const
export type Creature = (typeof types)[number]
const tints: Record<Creature, string> = {
  ruan: '#1ee9ac',
  tuan: '#ffad30',
  sprig: '#66c9ff',
  pearl: '#ff82c2',
  crab: '#fa5d5d',
  puff: '#9873ff',
  thorn: '#ed76c8',
  warden: '#7144cb',
}
const ink = '#273852',
  milk = '#fff8dd'
const bodyCache = new Map<string, T.BufferGeometry[]>()
export function shape(type: Creature) {
  const prior = bodyCache.get(type)
  if (prior) return prior
  const shell = new Sculpt(),
    face = new Sculpt(),
    foam = new Sculpt()
  const c = tints[type],
    hero = type === 'ruan',
    pet = type === 'tuan'
  const foe = types.indexOf(type) >= 4
  const sx = hero ? 0.77 : type === 'crab' ? 0.81 : 0.67,
    sy = hero ? 0.7 : pet ? 0.62 : 0.65,
    sz = sx * 0.92
  shell.bean(c, [0, sy, 0], [sx, sy, sz], [0, 0, 0], 1, pet ? 0.12 : 0.235, pet ? 0.94 : 0.87, 48)
  const random = stream(156)
  for (let i = 0; i < 24; i++) {
    const a = tau * random(),
      y = 0.19 + random() * 0.88,
      rad = (0.73 + random() * 0.19) * Math.sqrt(1 - ((y - sy) / sy) ** 2)
    const x = Math.sin(a) * sx * rad,
      z = Math.cos(a) * sz * rad
    if (z > 0 && Math.abs(x) < 0.46 && y > 0.48) continue
    const size = 0.011 + 0.032 * random()
    foam.ring('#b9fffa', [x, y, z], size, size * 0.2, [-0.33, 0, 0], 0.94, 9)
    foam.dot('#ffffff', [x - size * 0.45, y + size * 0.58, z], size * 0.41, 1.1)
  }
  if (hero) {
    shell.tube(
      '#0bc18a',
      [
        [0, 1.32, 0],
        [0.04, 1.56, 0],
        [0.01, 1.7, 0],
      ],
      0.044,
    )
    shell.bean('#83ed48', [-0.17, 1.65, 0], [0.26, 0.128, 0.13], [0, 0, -0.54], 0.92, 0.04)
    shell.bean('#33da67', [0.24, 1.72, 0], [0.31, 0.16, 0.16], [0, 0, 0.57], 0.88, 0.04)
    face.tube(
      '#e5ff85',
      [
        [0.04, 1.61, 0.107],
        [0.22, 1.735, 0.157],
        [0.35, 1.805, 0.142],
      ],
      0.014,
    )
  }
  for (const k of [-1, 1]) {
    if (pet) {
      shell.bean('#ff9e2c', [k * 0.41, 1.21, 0], [0.159, 0.344, 0.18], [0, 0, -k * 0.36], 0.94, 0.04, 1, 22)
      face.bean('#ffe5a2', [k * 0.414, 1.24, 0.14], [0.085, 0.195, 0.049], [0, 0, -k * 0.36], 0.44)
    }
    if (type === 'sprig' || type === 'pearl') {
      shell.bean(
        type === 'pearl' ? '#ffc3dc' : '#83f5fa',
        [k * 0.51, 0.84, -0.12],
        [0.25, 0.42, 0.25],
        [0.12, 0, -k * 0.93],
        0.85,
      )
      if (type === 'pearl') shell.ring('#ffdc59', [0, 1.38, 0], 0.25, 0.038, [Math.PI / 2, 0, 0])
    }
    if (foe) {
      face.tube(
        ink,
        [
          [k * 0.1, 0.98, 0.575],
          [k * 0.38, 1.11, 0.45],
        ],
        0.052,
      )
      if (type === 'crab') {
        shell.bean(c, [k * 0.96, 0.51, 0.1], [0.3, 0.32, 0.23], [0, 0, k * 0.44])
        shell.bean('#ff9d55', [k * 1.08, 0.73, 0.13], [0.11, 0.19, 0.15])
        for (let i = 0; i < 3; i++)
          face.tube(
            '#e74b51',
            [
              [k * 0.6, 0.45, 0.37 - i * 0.35],
              [k * 0.82, 0.24, 0.37 - i * 0.35],
              [k * 0.84, 0.08, 0.41 - i * 0.35],
            ],
            0.077,
          )
      }
      if (type === 'thorn' || type === 'warden')
        shell.bean('#ffb744', [k * 0.41, 1.3, -0.1], [0.16, 0.45, 0.17], [0.1, 0, -k * 0.44], 0.83, 0.52)
      if (type === 'puff') shell.bean('#da95ff', [k * 0.58, 0.8, 0], [0.39, 0.15, 0.27], [0.45, 0, k * 0.5])
    }
    if (type !== 'crab')
      shell.bean(c, [k * (sx - 0.02), 0.405, 0.06], [0.145, 0.195, 0.16], [0.1, 0, k * 0.73], 0.86)
    shell.bean(c, [k * 0.34, 0.102, 0.255], [0.238, 0.101, 0.242], [0, k * 0.18, 0], 0.84)
    const ex = k * sx * 0.355,
      ey = sy * 1.18,
      ez = sz * 0.914
    face.bean(ink, [ex, ey, ez], [0.067, 0.101, 0.049], [-0.27, k * 0.32, 0], 0.53, 0, 0.98, 20)
    face.dot('#ffffff', [ex - 0.014, ey + 0.039, ez + 0.039], 0.023, 1.18)
    if (!foe)
      face.bean(
        '#ff8799',
        [k * sx * 0.59, ey - 0.104, sz * 0.833],
        [0.1, 0.048, 0.041],
        [-0.2, k * 0.47, 0],
        0.56,
        0,
        1,
      )
    else face.bean('#ffe6ac', [ex, 0.58, ez + 0.016], [0.048, 0.096, 0.045], [0, 0, 0], 0.38, -0.42)
  }
  if (type === 'warden') {
    face.ring('#ffc850', [0, 1.17, 0], 0.52, 0.077, [Math.PI / 2, 0, 0])
    face.star('#ffed62', [0, 1.34, 0.52], 0.29)
  }
  if (type === 'puff' || type === 'pearl') {
    for (let i = -2; i <= 2; i++) shell.bean(c, [i * 0.225, 0.095, 0.03], [0.129, 0.202, 0.193])
  }
  const my = sy * 1.104
  if (!foe)
    face.tube(
      ink,
      [
        [-0.087, my, sz * 1.01],
        [0, my - 0.052, sz * 1.023],
        [0.087, my, sz * 1.01],
      ],
      0.022,
      0.26,
      9,
      12,
    )
  else
    face.tube(
      ink,
      [
        [-0.1, 0.63, sz * 1.035],
        [0, 0.685, sz * 1.043],
        [0.1, 0.63, sz * 1.035],
      ],
      0.021,
    )
  // Wet crescent on the upper left, hugging the skin.
  face.bean(
    '#f1fffa',
    [-0.342 * sx, sy * 1.77, sz * 0.525],
    [0.133, 0.054, 0.027],
    [-0.92, -0.42, 0.37],
    1.18,
    0,
    1,
    20,
  )
  face.dot('#e8fffa', [-0.565 * sx, sy * 1.624, sz * 0.556], 0.036, 1.12)
  if (type === 'sprig') face.star('#ffe479', [0, 1.21, 0.35], 0.137)
  if (pet) face.bean(milk, [0, 1.165, 0.24], [0.15, 0.086, 0.114], [-0.8, 0, 0])
  const geos = [shell.complete(), face.complete(), foam.complete()]
  bodyCache.set(type, geos)
  return geos
}
export class Body {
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
  constructor(
    public type: Creature,
    palette: Palette,
  ) {
    const [outer, face, bubbles] = shape(type)
    const soft = palette.solid('gel'),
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
