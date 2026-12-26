import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { clamp, pi, tau } from '../core/math'

export type V = [number, number, number]
export const vec = ([x, y, z]: V) => new T.Vector3(x, y, z)
export const at = (x: number, y: number, z: number): V => [x, y, z]
const zero: V = [0, 0, 0]
const unit: V = [1, 1, 1]
const cubeCache = new Map<string, T.BufferGeometry>()
const beanCache = new Map<string, T.BufferGeometry>()
const make = (points: number[], idx: number[]) => {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}
function sp(v: number, p: number) {
  return Math.sign(v) * Math.abs(v) ** p
}
export function beanGeometry(shape = 0.84, drop = 0.18, n = 16, lat = 10) {
  const key = [shape, drop, n, lat].join('-')
  const found = beanCache.get(key)
  if (found) return found
  const vertices: number[] = [],
    indices: number[] = []
  for (let i = 0; i <= lat; i++) {
    const a = pi * (i / lat - 0.5),
      y = sp(Math.sin(a), shape)
    const radius = sp(Math.cos(a), shape) * (1 - drop * y)
    for (let j = 0; j < n; j++) {
      const b = (j * tau) / n
      vertices.push(radius * Math.sin(b), y, radius * Math.cos(b))
      const k = i * n + j,
        next = i * n + ((j + 1) % n)
      if (i) indices.push(k - n, next - n, k, next - n, next, k)
    }
  }
  const geo = make(vertices, indices)
  const normals = geo.getAttribute('normal')
  for (let j = 0; j < n; j++) {
    normals.setXYZ(j, 0, -1, 0)
    normals.setXYZ(n * lat + j, 0, 1, 0)
  }
  beanCache.set(key, geo)
  return geo
}
export function curvedLeaf(length: number, width: number, arch: number, dip: number, notches = 0) {
  const points: number[] = [],
    idx: number[] = []
  const m = 20,
    n = 8
  for (let i = 0; i <= m; i++) {
    const t = i / m
    const rise = arch * (1 - (2 * t - 1) ** 2) - dip * t * t
    const spread = (0.012 + Math.sin(pi * t) ** 0.63) * width
    for (let j = 0; j < n; j++) {
      const u = Math.cos((j * tau) / n),
        v = Math.sin((j * tau) / n)
      const lip = j % 4 === 0 && notches > 0 && i % 4 === 0 && i > 1 && i < m - 1 ? 1 - notches : 1
      points.push(u * spread * lip, rise + spread * (v * 0.21 - u * u * 0.23), length * t)
      const k = i * n + j,
        l = i * n + ((j + 1) % n)
      if (i) idx.push(k - n, l - n, k, l - n, l, k)
    }
  }
  return make(points, idx)
}
// One indexed, vertex-coloured buffer per asset. Parts retain individual lacquer and translucency.
export class Sculpt {
  xyz: number[] = []
  normals: number[] = []
  colors: number[] = []
  coat: number[] = []
  indices: number[] = []
  part(
    base: T.BufferGeometry,
    c: string,
    p: V = zero,
    s: V = unit,
    r: V = zero,
    shine = 0.56,
    glow = 0.25,
  ) {
    const attr = base.getAttribute('position'),
      normal = base.getAttribute('normal')
    const offset = this.xyz.length / 3,
      col = new T.Color(c)
    const mat = new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(...r, 'YXZ'))
      .scale(vec(s))
      .setPosition(...p)
    const nmat = new T.Matrix3().getNormalMatrix(mat)
    const v = new T.Vector3()
    for (let i = 0; i < attr.count; i++) {
      v.fromBufferAttribute(attr, i).applyMatrix4(mat)
      this.xyz.push(v.x, v.y, v.z)
      v.fromBufferAttribute(normal, i).applyNormalMatrix(nmat)
      this.normals.push(v.x, v.y, v.z)
      this.colors.push(col.r, col.g, col.b)
      this.coat.push(shine, glow)
    }
    if (base.index) for (const k of base.index.array) this.indices.push(k + offset)
    else for (let i = 0; i < attr.count; i++) this.indices.push(i + offset)
    return this
  }
  bean(c: string, p: V, s: V, r: V = zero, shine = 0.66, drop = 0.12, shape = 0.87, n = 16) {
    return this.part(
      beanGeometry(shape, drop, n, Math.max(7, Math.ceil(n * 0.66))),
      c,
      p,
      s,
      r,
      shine,
      0.44,
    )
  }
  dot(c: string, p: V, size: number, shine = 0.85) {
    return this.part(beanGeometry(1, 0, 10, 7), c, p, [size, size, size], zero, shine, 0.55)
  }
  block(c: string, p: V, s: V, round = 0.1, r: V = zero, shine = 0.34) {
    const key = [...s, round].join(',')
    let g = cubeCache.get(key)
    if (!g) {
      g = new RoundedBoxGeometry(...s, 2, Math.min(round, Math.min(...s) / 2))
      cubeCache.set(key, g)
    }
    return this.part(g, c, p, unit, r, shine, 0.24)
  }
  tube(c: string, points: V[], radius: number, shine = 0.43, radial = 9, steps = 0) {
    const path = new T.CatmullRomCurve3(points.map(vec))
    const g = new T.TubeGeometry(path, steps || Math.max(2, points.length * 3), radius, radial, false)
    this.part(g, c, zero, unit, zero, shine, 0.32)
    this.dot(c, points[0], radius, shine)
    this.dot(c, points[points.length - 1], radius, shine)
    return this
  }
  ring(c: string, p: V, radius: number, thick: number, r: V = zero, shine = 0.55, segments = 24) {
    return this.part(new T.TorusGeometry(radius, thick, 8, segments), c, p, unit, r, shine, 0.44)
  }
  leaf(c: string, p: V, len: number, w: number, h: number, dip: number, r: V, notches = 0) {
    return this.part(curvedLeaf(len, w, h, dip, notches), c, p, unit, r, 0.66, 0.54)
  }
  star(c: string, p: V, rad: number, r: V = zero, tips = 5) {
    const outline = new T.Shape()
    for (let i = 0; i <= tips * 2; i++) {
      const a = (i * pi) / tips,
        k = rad * (i % 2 ? 0.5 : 0.91)
      if (!i) outline.moveTo(0, k)
      else outline.lineTo(Math.sin(a) * k, Math.cos(a) * k)
    }
    const g = new T.ExtrudeGeometry(outline, {
      depth: rad * 0.17,
      bevelSegments: 3,
      bevelSize: rad * 0.115,
      bevelThickness: rad * 0.115,
      steps: 1,
    })
    return this.part(g, c, p, unit, r, 0.65, 0.55)
  }
  complete() {
    const g = make(this.xyz, this.indices)
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('coat', new T.Float32BufferAttribute(this.coat, 2))
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  }
}
export function petalFlower(
  m: Sculpt,
  x: number,
  y: number,
  z: number,
  size: number,
  c: string,
  lean = -1.1,
) {
  for (let j = 0; j < 5; j++) {
    const a = (tau * j) / 5,
      v = Math.cos(a) * 0.56 * size
    m.bean(
      c,
      [x + Math.sin(a) * 0.56 * size, y + v * Math.cos(lean), z + v * Math.sin(lean)],
      [0.43 * size, 0.49 * size, 0.25 * size],
      [lean, 0, -a],
      0.44,
      0,
      1,
      9,
    )
  }
  m.dot('#ffc132', [x, y - Math.sin(lean) * size * 0.18, z + Math.cos(lean) * size * 0.18], size * 0.36)
}
export function lathe(profile: [number, number][], segments = 30) {
  const path = new T.SplineCurve(profile.map(([x, y]) => new T.Vector2(x, y)))
  const pts = path.getPoints(profile.length * 4)
  for (const v of pts) v.x = clamp(v.x, 0.0001, 30)
  return new T.LatheGeometry(pts, segments)
}
