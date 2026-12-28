import * as T from 'three'
import { clamp, dist, lerp, smooth, stream, tau } from '../core/math'
import { charts, site, type Hazard } from '../data/charts'
import { exploring, type World } from '../game/state'
import type { Stage } from './scene'

const { sin, cos } = Math
const moods: Record<Hazard, { mist: string; fleck: string; speed: number; density: number }> = {
  硫雾: { mist: '#cdb845', fleck: '#ff8641', speed: 0.118, density: 0.279 },
  黑潮: { mist: '#4f8d99', fleck: '#a3e5e2', speed: 0.085, density: 0.314 },
  寒风: { mist: '#cceff4', fleck: '#f9ffff', speed: 0.42, density: 0.24 },
  泥沼: { mist: '#627443', fleck: '#d1e586', speed: 0.091, density: 0.199 },
  晒滩: { mist: '#fde0b3', fleck: '#fff5af', speed: 0.103, density: 0.127 },
  割礁: { mist: '#916044', fleck: '#f5b57c', speed: 0.159, density: 0.146 },
  湍流: { mist: '#94d4d8', fleck: '#d7fafa', speed: 0.264, density: 0.216 },
}
// Tiled value noise baked once into a single-channel steam profile. The
// shader only has to move and overlap the shapes in world space.
function vapor() {
  const n = 96,
    rng = stream(6521)
  const data = new Uint8Array(n * n * 4)
  const layers = [3, 6, 12, 24, 36].map((k) => {
    const g = Array.from({ length: k * k }, rng)
    return (x: number, y: number) => {
      const a = x * k,
        b = y * k,
        i = Math.floor(a),
        j = Math.floor(b)
      const t = smooth(0, 1, a - i),
        u = smooth(0, 1, b - j)
      const row = (r: number) => lerp(g[(r % k) * k + i], g[(r % k) * k + ((i + 1) % k)], t)
      return lerp(row(j), row(j + 1), u)
    }
  })
  for (let i = 0; i < n * n; i++) {
    const x = (i % n) / n,
      y = Math.floor(i / n) / n
    const cloud = layers.reduce((a, f, j) => a + (f(x, y) - 0.5) / (j + 1), 0.57)
    const falloff = clamp(1 - ((x - 0.5) * 2) ** 2 - ((y - 0.5) * 2) ** 2)
    data[4 * i] = data[4 * i + 1] = data[4 * i + 2] = 255
    data[4 * i + 3] = Math.round(255 * falloff * falloff * clamp(cloud))
  }
  const stamp = new T.DataTexture(data, n, n)
  stamp.magFilter = stamp.minFilter = T.LinearFilter
  stamp.needsUpdate = true
  return stamp
}
const mistStamp = vapor()
const width = 112
export class Fronts {
  private contour = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.55,
      color: '#fec37e',
      depthWrite: false,
    }),
    width * 5,
  )
  private plumes = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      transparent: true,
      map: mistStamp,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    128,
  )
  private dust = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
    128,
  )
  private aux = new T.Object3D()
  private which = -1
  private revision = -1
  private source?: World['ground']
  private seed = stream(154)
  private drift = Array.from({ length: 128 }, () => [this.seed(), this.seed(), this.seed()])
  private time = 0
  constructor(group: T.Group) {
    this.plumes.material.forceSinglePass = true
    for (const batch of [this.contour, this.plumes, this.dust]) {
      batch.layers.set(1)
      batch.count = 0
      batch.frustumCulled = false
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
      group.add(batch)
    }
  }
  // Short broken marks sit against the slope. Their midpoint follows the
  // exact radius in hazardAt. They have no fill and write no depth.
  private edge(w: World, v: Stage) {
    const e = this.contour,
      g = w.ground
    this.source = g
    this.which = w.atlas.current
    this.revision = g.revision
    e.count = 0
    const c = charts[this.which]
    const o = this.aux
    for (const [key, r] of c.danger) {
      const h = site(c, key)
      for (let j = 0; j < width; j++) {
        if (j % 4 >= 2) continue
        const angle = (tau * j) / width
        const x = h.x + sin(angle) * r,
          z = h.z + cos(angle) * r
        const y = Math.max(v.ground.at(x, z), g.sea)
        const a = cos(angle) * 0.09,
          b = sin(angle) * 0.09
        const dy = Math.max(g.sea, v.ground.at(x + a, z - b)) - Math.max(g.sea, v.ground.at(x - a, z + b))
        o.position.set(x, y + 0.049, z)
        o.rotation.set(0, angle, Math.atan(dy / 0.18), 'YXZ')
        o.scale.set(((tau * r) / width) * Math.hypot(1, dy / 0.18) * 0.94, 0.027, j % 8 ? 0.049 : 0.101)
        o.updateMatrix()
        if (e.count < e.instanceMatrix.count) e.setMatrixAt(e.count++, o.matrix)
      }
    }
    e.instanceMatrix.needsUpdate = true
  }

  update(w: World | null, v: Stage, dt: number) {
    const a = this.plumes,
      b = this.dust
    const visible = !!w && !!w.atlas.current && exploring(w) && !w.ending
    this.contour.visible = visible
    a.count = b.count = 0
    if (!w || !visible) return
    if (this.source !== w.ground || this.which !== w.atlas.current || this.revision !== w.ground.revision)
      this.edge(w, v)
    const c = charts[w.atlas.current],
      s = moods[c.risk]
    this.time += dt * (v.reduced ? 0.16 : 1)
    const t = this.time,
      o = this.aux
    a.material.color.set(s.mist)
    a.material.opacity = s.density * (v.reduced ? 0.48 : 1)
    b.material.color.set(s.fleck)
    const count = v.quality === 'low' ? 11 : 20
    for (const [i, r] of c.danger) {
      const p = site(c, i)
      if (dist(p, v.focus) > v.zoom * 1.24 + r) continue
      for (let j = 0; j < count; j++) {
        const [m, n, h] = this.drift[(j + 13 * i) % this.drift.length]
        const f = (n + t * s.speed * (0.72 + 0.53 * h)) % 1
        const z = p.z + (m - 0.5) * r * 1.69 + sin(t + h * 6) * 0.23
        const x = p.x + (f - 0.5) * r * 1.88
        const y = Math.max(w.ground.sea, v.ground.at(x, z))
        const wind = c.risk === '寒风' || c.risk === '湍流'
        const size = sin(Math.PI * f) * (0.6 + 0.67 * h)
        o.position.set(x, y + 0.316 + (0.17 + 0.49 * m) * f, z)
        o.rotation.set(-v.pitch * 0.79, v.yaw, 0.23 * (n - 0.5), 'YXZ')
        o.scale.set((wind ? 1.23 : 0.84) * r * size, r * 0.415 * size, 1)
        o.updateMatrix()
        if (a.count < a.instanceMatrix.count) a.setMatrixAt(a.count++, o.matrix)
        if (v.reduced) continue
        const d = (h + t * (wind ? 0.42 : 0.32)) % 1
        const length = 0.037 * sin(Math.PI * d) * size
        o.position.set(x + 0.13 * cos(t + m), y + 0.14 + d * (0.55 + 1.1 * h), z - 0.16 * sin(t + h))
        o.rotation.set(0, 0, wind ? 0.21 : -0.458)
        o.scale.set(wind ? 0.23 * length : length, length, length)
        o.updateMatrix()
        if (b.count < b.instanceMatrix.count) b.setMatrixAt(b.count++, o.matrix)
      }
    }
    for (const mesh of [a, b]) {
      const matrix = mesh.instanceMatrix
      if (!mesh.count) continue
      matrix.clearUpdateRanges()
      matrix.addUpdateRange(0, mesh.count * 16)
      matrix.needsUpdate = true
    }
  }
}
