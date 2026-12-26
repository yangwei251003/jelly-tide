import * as T from 'three'
import { clamp, stream, lerp, smooth } from '../core/math'
import { type Ground, N, half, spacing, groundY } from '../game/terrain'
import type { Palette } from './materials'

const tones = ['#ffdb96', '#9ddf81', '#6ee2c1', '#a299ee', '#ffb4ca', '#44c991'].map((c) => new T.Color(c))
const coast = new T.Color('#ffca90'),
  cream = new T.Color('#ffefd1')
export class Landscape {
  geometry = new T.BufferGeometry()
  positions = new Float32Array(N * N * 3)
  colours = new Float32Array(N * N * 3)
  lacquer = new Float32Array(N * N * 2)
  texels = new Uint8Array(N * N * 4)
  field = new T.DataTexture(this.texels, N, N, T.RGBAFormat, T.UnsignedByteType)
  land: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  sea: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>
  last = -1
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
    this.geometry.setAttribute('position', new T.BufferAttribute(this.positions, 3))
    this.geometry.setAttribute('color', new T.BufferAttribute(this.colours, 3))
    this.geometry.setAttribute('coat', new T.BufferAttribute(this.lacquer, 2))
    this.field.magFilter = T.LinearFilter
    this.field.minFilter = T.LinearFilter
    this.land = new T.Mesh(this.geometry, palette.solid('land'))
    this.sea = new T.Mesh(new T.PlaneGeometry(440, 440).rotateX(-Math.PI / 2), palette.water(this.field))
    this.sea.material.uniforms.title.value = Number(title)
    this.update()
  }
  update() {
    const g = this.g
    if (g.revision === this.last) return false
    const rand = stream(182)
    const c = new T.Color()
    for (let i = 0; i < N * N; i++) {
      const y = g.height[i],
        s = g.paint[i]
      this.positions[i * 3 + 1] = y
      this.texels[i * 4] = clamp(Math.round(((y + 4) * 255) / 12), 0, 255)
      c.copy(tones[s]).multiplyScalar(0.94 + rand() * 0.08)
      const depth = y - g.sea
      c.lerp(coast, 1 - smooth(0.14, 0.49, depth))
      c.lerp(cream, (1 - smooth(0.0, 0.24, depth)) * 0.9)
      c.toArray(this.colours, 3 * i)
      this.lacquer[2 * i] = lerp(0.27, 0.8, 1 - smooth(0.1, 0.54, depth))
      this.lacquer[2 * i + 1] = 0.23
    }
    // Smooth the painted vertex colours only. Surface heights and collisions stay exact.
    const original = this.colours.slice()
    for (let i = N + 1; i < N * N - N - 1; i++) {
      if (i % N === 0 || i % N === N - 1) continue
      for (let j = 0; j < 3; j++) {
        const a = i * 3 + j,
          n = N * 3
        this.colours[a] =
          (original[a] * 4 +
            2 * (original[a - 3] + original[a + 3] + original[a + n] + original[a - n]) +
            original[a - n - 3] +
            original[a - n + 3] +
            original[a + n - 3] +
            original[a + n + 3]) /
          16
      }
    }
    for (const key of ['position', 'color', 'coat']) this.geometry.getAttribute(key).needsUpdate = true
    this.geometry.computeVertexNormals()
    this.geometry.computeBoundingSphere()
    this.field.needsUpdate = true
    this.sea.position.y = g.sea
    this.palette.shared.sea.value = g.sea
    this.last = g.revision
    return true
  }
  at(x: number, z: number) {
    return groundY(this.g, x, z)
  }
  dispose() {
    this.field.dispose()
    for (const m of [this.sea, this.land]) {
      m.geometry.dispose()
      m.material.dispose()
    }
  }
}
