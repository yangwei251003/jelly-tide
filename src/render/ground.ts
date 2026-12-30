import * as T from 'three'
import { clamp, stream, lerp, smooth } from '../core/math'
import { type Ground, N, half, spacing } from '../game/terrain'
import { elastic, surfaceY } from '../game/elastic'
import type { Palette } from './materials'

export const landTones = [
  '#cfb588',
  '#7e8950',
  '#a4985f',
  '#858888',
  '#ac7147',
  '#4f6541',
  '#d3cead',
  '#d2dcdc',
  '#514f50',
  '#b69972',
  '#655849',
  '#a5a18c',
]
const tones = landTones.map((c) => new T.Color(c))
const tile = [0, 1, 1, 2, 3, 1, 0, 2, 2, 3, 3, 0]
const coast = new T.Color('#ae9b76'),
  cream = new T.Color('#bfb594')
const randomTone = stream(182)
const brightness = Float64Array.from({ length: N * N }, () => 0.94 + randomTone() * 0.08)

// The grid uses (a,b,c) and (c,b,d). Accumulate area-weighted face normals
// in the same order as BufferGeometry.computeVertexNormals(), including the
// faces that straddle a boundary of the changed rectangle. Read one face
// beyond every edge, but never accumulate into a clean neighbouring vertex.
export function refreshNormals(
  p: Float32Array,
  out: Float32Array,
  first: number,
  last: number,
  left = 0,
  right = N - 1,
) {
  const row = 3 * N
  for (let z = first; z <= last; z++) out.fill(0, z * row + 3 * left, z * row + 3 * (right + 1))
  for (let z = Math.max(first - 1, 0); z <= Math.min(last, N - 2); z++) {
    const front = z >= first,
      back = z < last
    const start = Math.max(left - 1, 0),
      end = Math.min(right, N - 2)
    for (let x = start; x <= end; x++) {
      const a = z * row + 3 * x,
        b = a + row,
        c = a + 3,
        d = b + 3
      const dx = p[c] - p[a],
        dz = p[b + 2] - p[a + 2],
        area = dx * dz
      const ax = (p[a + 1] - p[c + 1]) * dz,
        az = (p[a + 1] - p[b + 1]) * dx
      const bx = (p[b + 1] - p[d + 1]) * dz,
        bz = (p[c + 1] - p[d + 1]) * dx
      if (front && x >= left) accumulate(out, a, ax, area, az)
      if (front && x < right) {
        accumulate(out, c, ax, area, az)
        accumulate(out, c, bx, area, bz)
      }
      if (back && x >= left) {
        accumulate(out, b, ax, area, az)
        accumulate(out, b, bx, area, bz)
      }
      if (back && x < right) accumulate(out, d, bx, area, bz)
    }
  }
  for (let r = first; r <= last; r++) {
    for (let i = r * row + 3 * left; i <= r * row + 3 * right; i += 3) {
      const x = out[i],
        y = out[i + 1],
        z = out[i + 2]
      const inv = 1 / Math.sqrt(x * x + y * y + z * z)
      out[i] = x * inv
      out[i + 1] = y * inv
      out[i + 2] = z * inv
    }
  }
}
function accumulate(a: Float32Array, i: number, x: number, y: number, z: number) {
  a[i] += x
  a[i + 1] += y
  a[i + 2] += z
}

export class Landscape {
  private normals = new Float32Array(N * N * 3)
  private raw = new Float32Array(N * N * 3)
  private previousSoil = new Uint8Array(N * N)
  private wet = new Float64Array(N * N)
  // A height change smaller than a float vertex can still cross a shoreline
  // texel threshold. Test against the original value before skipping a point.
  private previousHeight = new Float64Array(N * N)
  private temp = new T.Color()
  geometry = new T.BufferGeometry()
  positions = new Float32Array(N * N * 3)
  colours = new Float32Array(N * N * 3)
  mix = new Float32Array(N * N * 4)
  lacquer = new Float32Array(N * N * 2)
  texels = new Uint8Array(N * N * 4)
  field = new T.DataTexture(this.texels, N, N, T.RGBAFormat, T.UnsignedByteType)
  land: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  sea: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  last = -1
  private waveEpoch = -1
  lastWave = -1
  constructor(
    public palette: Palette,
    public g: Ground,
    public title = false,
  ) {
    const indices: number[] = []
    for (let i = 0; i < N * N; i++) {
      const x = i % N,
        z = Math.floor(i / N)
      this.positions[i * 3] = (x - half) * spacing
      this.positions[i * 3 + 2] = (z - half) * spacing
      if (x < N - 1 && z < N - 1) indices.push(i, i + N, i + 1, i + 1, i + N, i + N + 1)
    }
    this.geometry.setIndex(indices)
    // Bounds include the entire height range and elastic displacement.
    this.geometry.boundingSphere = new T.Sphere(
      new T.Vector3(),
      Math.hypot(half * spacing, half * spacing, 8),
    )
    this.geometry.setAttribute('normal', new T.BufferAttribute(this.normals, 3))
    this.geometry.setAttribute('position', new T.BufferAttribute(this.positions, 3))
    this.geometry.setAttribute('color', new T.BufferAttribute(this.colours, 3))
    this.geometry.setAttribute('weave', new T.BufferAttribute(this.mix, 4))
    this.geometry.setAttribute('coat', new T.BufferAttribute(this.lacquer, 2))
    this.field.magFilter = T.LinearFilter
    this.field.minFilter = T.LinearFilter
    this.land = new T.Mesh(this.geometry, palette.solid('land'))
    this.sea = new T.Mesh(new T.PlaneGeometry(1120, 1120).rotateX(-Math.PI / 2), palette.water(this.field))
    // The first pass is a true submerged view. Both glass and water use its
    // colour buffer; the shelf can include real pebbles, plants and hulls.
    this.sea.layers.set(1)
    this.sea.material.uniforms.title.value = Number(title)
    this.update()
  }
  private upload(name: string, lo: number, hi: number) {
    const data = this.geometry.getAttribute(name) as T.BufferAttribute
    if (this.last >= 0) data.addUpdateRange(lo * data.itemSize, (hi - lo + 1) * data.itemSize)
    data.needsUpdate = true
  }
  update() {
    const g = this.g
    const bed = elastic(g)
    const first = this.last < 0
    if (g.revision === this.last && this.lastWave === (bed?.revision ?? 0)) return false
    // Persisted edits invalidate the full range. A decaying wave only
    // changes its live rows. Always include the final zero-displacement frame.
    const crop = bed?.moving && this.last === g.revision && this.waveEpoch === bed.epoch
    const from = crop ? bed.firstRow * N : 0,
      endRow = crop ? (bed.lastRow + 1) * N : N * N
    this.waveEpoch = bed?.epoch ?? -1
    this.lastWave = bed?.revision ?? 0
    const raw = this.raw,
      colour = this.temp,
      sameTide = !first && this.sea.position.y === g.sea,
      previous = this.previousHeight,
      displacement = bed?.y
    let top = N * N,
      bottom = -1,
      left = N,
      right = -1,
      tintStart = N * N,
      tintEnd = -1
    let mapDirty = false,
      paintDirty = false
    for (let i = from; i < endRow; i++) {
      const y = g.height[i] + (displacement ? displacement[i] : 0)
      const s = g.paint[i]
      if (sameTide && y === previous[i] && s === this.previousSoil[i]) continue
      previous[i] = y
      const pos = i * 3 + 1
      if (first || this.positions[pos] !== Math.fround(y)) {
        this.positions[pos] = y
        if (i < top) top = i
        bottom = i
        const x = i % N
        if (x < left) left = x
        if (x > right) right = x
      }
      const height = clamp(Math.round(((y + 4) * 255) / 12), 0, 255)
      if (this.texels[i * 4] !== height) {
        this.texels[i * 4] = height
        mapDirty = true
      }
      // The wet band is clamped outside this interval. Refreshing it on
      // release keeps temporary dents from permanently staining the shore.
      const depth = clamp(y - g.sea, -0.07, 0.54)
      if (!first && s === this.previousSoil[i] && depth === this.wet[i]) continue
      if (i < tintStart) tintStart = i
      tintEnd = i
      if (first || s !== this.previousSoil[i]) {
        this.previousSoil[i] = s
        for (let t = 0; t < 4; t++) this.mix[i * 4 + t] = Number(t === tile[s])
        paintDirty = true
      }
      this.wet[i] = depth
      colour.copy(tones[s]).multiplyScalar(brightness[i])
      colour.lerp(coast, (1 - smooth(0.07, 0.49, depth)) * 0.39)
      colour.lerp(cream, (1 - smooth(-0.07, 0.26, depth)) * 0.34)
      colour.toArray(raw, i * 3)
      this.lacquer[2 * i] = lerp(0.27, 0.8, 1 - smooth(0.1, 0.54, depth))
      this.lacquer[2 * i + 1] = 0.23
    }
    if (bottom >= top) {
      const start = Math.max(0, Math.floor(top / N) - 1),
        end = Math.min(N - 1, Math.floor(bottom / N) + 1)
      left = Math.max(left - 1, 0)
      right = Math.min(right + 1, N - 1)
      refreshNormals(this.positions, this.normals, start, end, left, right)
      this.upload('position', top, bottom)
      this.upload('normal', start * N + left, end * N + right)
    }
    if (tintEnd >= tintStart) {
      // Smooth the painted colours one sample beyond the modified strip.
      const end = Math.min(N * N - 1, tintEnd + N + 1),
        n = N * 3
      for (let i = Math.max(0, tintStart - N - 1); i <= end; i++) {
        const edge = i < N || i >= N * N - N || i % N === 0 || i % N === N - 1
        for (let a = i * 3; a < i * 3 + 3; a++) {
          this.colours[a] = edge
            ? raw[a]
            : (raw[a] * 4 +
                2 * (raw[a - 3] + raw[a + 3] + raw[a + n] + raw[a - n]) +
                raw[a - n - 3] +
                raw[a - n + 3] +
                raw[a + n - 3] +
                raw[a + n + 3]) /
              16
        }
      }
      this.upload('color', Math.max(0, tintStart - N - 1), end)
      this.upload('coat', tintStart, tintEnd)
    }
    if (paintDirty) this.upload('weave', tintStart, tintEnd)
    if (mapDirty) this.field.needsUpdate = true
    this.sea.position.y = g.sea
    this.palette.shared.sea.value = g.sea
    this.last = g.revision
    return true
  }
  at(x: number, z: number) {
    return surfaceY(this.g, x, z)
  }
  dispose() {
    this.field.dispose()
    for (const m of [this.sea, this.land]) {
      m.geometry.dispose()
      m.material.dispose()
    }
  }
}

// Pick against the uploaded triangles, including transient compression. Only rows
// the ray crosses inside the valid elevation slab can contain a hit. At the grid
// seams include both neighbours, even when the vertex was rounded to Float32.
const a0 = new T.Vector3(),
  a1 = new T.Vector3(),
  a2 = new T.Vector3(),
  hit = new T.Vector3()
export function pickSurface(surface: Landscape, cast: T.Raycaster, water = true) {
  const { land, sea, positions } = surface
  const { ray, near, far } = cast
  const { origin: o, direction: d } = ray
  if (d.y >= -0.00001 || land.material.side !== T.FrontSide || !land.layers.test(cast.layers)) {
    const h = cast.intersectObjects(water ? [land, sea] : [land], false)[0]
    return h ? { x: h.point.x, z: h.point.z } : null
  }
  const ocean = water ? cast.intersectObject(sea, false)[0] : undefined
  let closest = ocean?.distance ?? far
  let result = ocean ? { x: ocean.point.x, z: ocean.point.z } : null
  // Save validation permits [-4, 7], the spring adds at most [-0.43, 0.18].
  const start = Math.max(near, (8 - o.y) / d.y)
  const end = Math.min(closest, (-5 - o.y) / d.y)
  if (start > end) return result
  const oz = o.z / spacing + half,
    dz = d.z / spacing
  const ox = o.x / spacing + half,
    dx = d.x / spacing
  const pad = 0.0001
  const z0 = oz + start * dz,
    z1 = oz + end * dz
  const last = Math.min(N - 2, Math.floor(Math.max(z0, z1) + pad))
  for (let row = Math.max(0, Math.floor(Math.min(z0, z1) - pad)); row <= last; row++) {
    let t0 = start,
      t1 = end
    if (Math.abs(dz) > 1e-8) {
      const u = (row - oz - pad) / dz,
        v = (row + 1 - oz + pad) / dz
      t0 = Math.max(t0, Math.min(u, v))
      t1 = Math.min(t1, Math.max(u, v))
    }
    if (t0 > t1) continue
    const x0 = ox + t0 * dx,
      x1 = ox + t1 * dx
    const max = Math.min(N - 2, Math.floor(Math.max(x0, x1) + pad))
    for (let col = Math.max(0, Math.floor(Math.min(x0, x1) - pad)); col <= max; col++) {
      const i = (row * N + col) * 3
      a0.fromArray(positions, i)
      a1.fromArray(positions, i + N * 3)
      a2.fromArray(positions, i + 3)
      if (ray.intersectTriangle(a0, a1, a2, true, hit)) record()
      a0.fromArray(positions, i + (N + 1) * 3)
      if (ray.intersectTriangle(a2, a1, a0, true, hit)) record()
    }
  }
  return result
  function record() {
    const dist = o.distanceTo(hit)
    if (dist < near || dist > closest) return
    closest = dist
    result = { x: hit.x, z: hit.z }
  }
}
