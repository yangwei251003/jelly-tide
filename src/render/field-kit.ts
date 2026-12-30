import * as T from 'three'
import { Sculpt, type V, vec } from './sculpt'
import { pi, stream, tau } from '../core/math'

const octa = new T.OctahedronGeometry(),
  ico = new T.IcosahedronGeometry(),
  cube = new T.BoxGeometry(),
  Y = new T.Vector3(0, 1, 0),
  zero: V = [0, 0, 0]
export const { sin, cos } = Math
export const lumber = ['#876346', '#a17e56', '#62462f', '#79604a', '#ad906e']
export const rockColors = ['#565b58', '#505357', '#706b62', '#424a4a', '#665f51']
export const hemp = '#b19a6c',
  iron = '#444846',
  steel = '#94a2a0',
  brass = '#bd8c44',
  canvas = '#a29d75',
  burnt = '#42382d',
  ochre = '#bd6126'
export const tint = (c: string, light: number) => `#${new T.Color(c).multiplyScalar(light).getHexString()}`

// All pieces of a static landmark are baked into one mesh. Beams have their own
// material orientation; no per-nail draw calls or per-leaf scene nodes.
export class Kit extends Sculpt {
  random = stream(1729)
  constructor(
    seed = 1729,
    readonly far = false,
  ) {
    super()
    this.random = stream(seed)
  }
  override dot(c: string, p: V, size: number, shine = 0.85) {
    return this.far
      ? this.part(octa, c, p, [size, size, size], zero, shine, 0.55)
      : super.dot(c, p, size, shine)
  }
  override bean(c: string, p: V, s: V, r: V = zero, shine = 0.66, drop = 0.12, shape = 0.87, n = 16) {
    return this.far
      ? this.part(ico, c, p, s, r, shine, 0.44)
      : super.bean(c, p, s, r, shine, drop, shape, n)
  }
  slab(c: string, p: V, size: V, r: V = zero, k = 0.12) {
    return this.part(cube, c, p, size, r, k, 0)
  }
  rod(c: string, a: V, b: V, r: number, r2 = r, k = 0.22, n = 7) {
    const d = vec(b).sub(vec(a)),
      h = d.length()
    if (h < 1e-5) return this
    const mid = vec(a).addScaledVector(d, 0.5)
    const g = new T.CylinderGeometry(
      r2,
      r,
      h,
      this.far ? Math.max(3, Math.ceil(n / 2)) : n,
      1,
      this.far && Math.max(r, r2) < 0.13,
    )
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y, d.normalize()))
    return this.part(g, c, mid.toArray() as V, [1, 1, 1], zero, k, 0.022)
  }
  wire(c: string, pts: V[], r: number, k = 0.27, n = 6) {
    const path = new T.CatmullRomCurve3(pts.map(vec))
    return this.part(
      new T.TubeGeometry(path, Math.max(5, pts.length * 2), r, n, false),
      c,
      zero,
      [1, 1, 1],
      zero,
      k,
      0.02,
    )
  }
  cloth(c: string, u: number, v: number, fn: (x: number, y: number) => V, polish = 0.15) {
    const xyz: number[] = [],
      faces: number[] = []
    for (let j = 0; j <= v; j++)
      for (let i = 0; i <= u; i++) {
        xyz.push(...fn(i / u, j / v))
        const a = j * (u + 1) + i
        if (i < u && j < v) faces.push(a, a + u + 1, a + 1, a + 1, a + u + 1, a + u + 2)
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    g.setIndex(faces)
    g.computeVertexNormals()
    this.part(g, c, zero, [1, 1, 1], zero, polish, 0.02)
    const normals = g.getAttribute('normal')
    for (let i = 0; i < normals.count; i++)
      normals.setXYZ(i, -normals.getX(i), -normals.getY(i), -normals.getZ(i))
    g.setIndex(faces.reverse())
    return this.part(g, tint(c, 0.76), zero, [1, 1, 1], zero, polish, 0.016)
  }
  flag(p: V, size = 0.6, color = ochre) {
    this.cloth(color, 7, 2, (u, v) => [
      p[0] + u * size,
      p[1] - v * size * (0.47 - 0.09 * u) - u * 0.065 + sin(u * 8) * 0.023,
      p[2] + u * sin(7 * u) * 0.108,
    ])
    this.wire(
      hemp,
      [p, [p[0] + size * 0.55, p[1] - 0.054, p[2] - 0.014], [p[0] + size, p[1] - 0.043, p[2] + 0.077]],
      0.009,
    )
    return this
  }
  // Pebbles project to a handful of pixels. Reuse two faceted hulls with
  // the same scale, centre and two seed draws as their larger neighbours.
  pebble(p: V, s: V, c: string, tilt: number, large: boolean) {
    const phase = this.random() * 10
    return this.part(large ? ico : octa, c, p, s, [tilt * (this.random() - 0.5), phase, tilt], 0.11, 0.012)
  }
  stone(p: V, s: V, c = rockColors[Math.floor(this.random() * 5)], tilt = 0.11, detail = 0) {
    const g = new T.DodecahedronGeometry(1, this.far ? 0 : detail),
      v = g.attributes.position
    const phase = this.random() * 10
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i),
        y = v.getY(i),
        z = v.getZ(i)
      const m = 1 + sin(phase + x * 4 + y * 2 + z * 1.8) * 0.16 + 0.084 * cos(phase + z * 7 - x * 6)
      v.setXYZ(i, x * m + y * 0.16, Math.max(-0.91, Math.min(0.8, y * m)) + x * 0.085, z * m)
    }
    g.computeVertexNormals()
    return this.part(g, c, p, s, [tilt * (this.random() - 0.5), phase, tilt], 0.11, 0.012)
  }
  ringWood(p: V, r = 0.6, h = 0.34) {
    for (let i = 0; i < 13; i++) {
      const a = (tau * i) / 13,
        x = p[0] + sin(a) * r,
        z = p[2] + cos(a) * r
      this.slab(lumber[i % 4], [x, p[1] + h * 0.5, z], [r * 0.455, h, 0.095], [0, a, 0])
    }
    this.ring(iron, [p[0], p[1] + h * 0.69, p[2]], r + 0.055, 0.025, [pi / 2, 0, 0], 0.24, 14)
    return this
  }
  box(p: V, w: number, h: number, d: number, lock = false) {
    const [x, y, z] = p
    for (let j = 0; j < 5; j++)
      this.slab(lumber[(j + 3) % 5], [x + (0.2 * j - 0.4) * w, y + h * 0.51, z], [0.196 * w, h, d])
    for (const side of [-1, 1]) {
      const a = x + side * w * 0.37
      this.slab(iron, [a, y + h * 0.51, z], [0.07, h + 0.021, d + 0.032])
      for (const yOff of [0.17, 0.84])
        this.rod(steel, [a, y + yOff * h, z + d / 2], [a, y + yOff * h, z + d / 2 + 0.028], 0.018)
      this.slab('#937456', [x, y + h * (side * 0.41 + 0.5), z], [w + 0.037, 0.099, d + 0.025])
    }
    if (lock) this.slab(brass, [x, y + 0.57 * h, z + 0.504 * d], [0.146, 0.135, 0.046])
    return this
  }
  light(p: V, r = 0.12, lit = true) {
    const [x, y, z] = p
    this.rod(iron, [x, y, z], [x, y + r * 0.47, z], r, r * 0.79)
    this.rod(
      lit ? '#ffbe5b' : '#808f88',
      [x, y + r * 0.47, z],
      [x, y + 1.82 * r, z],
      r * 0.68,
      r * 0.64,
      lit ? 2.48 : 0.72,
      12,
    )
    this.rod(brass, [x, y + 1.82 * r, z], [x, y + 2.44 * r, z], r, r * 0.34)
    for (const side of [-1, 1])
      this.rod(iron, [x + side * r * 0.72, y, z], [x + side * r * 0.72, y + 1.88 * r, z], 0.012)
    this.wire(
      iron,
      [
        [x - r * 0.56, y + 2 * r, z],
        [x, y + 3.18 * r, z],
        [x + r * 0.56, y + 2 * r, z],
      ],
      0.012,
    )
    return this
  }
}
