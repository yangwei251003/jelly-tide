import * as T from 'three'
import { clamp, lerp, pi, stream } from '../core/math'
import type { Dive } from '../game/diving'
import { minute } from '../game/state'
import { Ranger } from './ranger'
import { windSpectrum } from './capillary'
import { transect, shoal, waterTypes } from './transect'
import { offshore, reefMaterial, plankton } from './subsea'

const colour = (hex: string) => new T.Color(hex).convertLinearToSRGB()

// This view owns its scenery, shaders and particle geometry. It borrows the
// character meshes and the surface WebGL context, never an additional canvas.
export class WaterColumn {
  private readonly scene = new T.Scene()
  private readonly camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.05, 65)
  private readonly hero = new T.Group()
  private readonly pivot = new T.Group()
  private readonly kit: T.BufferGeometry[] = []
  private readonly programs: T.Material[] = []
  private readonly swells = windSpectrum()
  private readonly frame = new T.Vector4()
  private readonly loc = new T.Vector2()
  private readonly time = { value: 0 }
  private readonly scale = { value: 30 }
  private readonly school: T.Mesh[] = []
  private readonly diver: Ranger
  private eye = 0
  private bottom = 0
  private width = 0
  private height = 0
  private readonly buffer = new T.Vector2()
  private readonly active: T.Vector2[] = []
  private add(g: T.BufferGeometry, m: T.Material) {
    const mesh = new T.Mesh(g, m)
    this.scene.add(mesh)
    if (!this.kit.includes(g)) this.kit.push(g)
    return mesh
  }
  constructor(private readonly d: Dive) {
    const pal = waterTypes[d.reef.biome]
    const minutes = minute(d.w)
    const daylight =
      clamp(0.37 + 0.7 * Math.cos(((minutes - 747) * pi) / 676), 0.09, 1) * (d.w.weather === 2 ? 0.74 : 1)
    const uniforms = {
      uDiver: { value: this.loc },
      uRect: { value: this.frame },
      uScale: this.scale,
      uTime: this.time,
      uSwells: { value: this.swells },
      uSun: { value: daylight },
      uSurface: { value: colour(pal[0]) },
      uMiddle: { value: colour(pal[1]) },
      uDeep: { value: colour(pal[2]) },
    }
    const paint = (program: T.ShaderMaterialParameters, options: T.ShaderMaterialParameters = {}) => {
      const m = new T.ShaderMaterial({ ...program, uniforms, side: T.DoubleSide, ...options })
      this.programs.push(m)
      return m
    }
    const backdrop = this.add(
      new T.PlaneGeometry(2, 2),
      paint(offshore, { depthWrite: false, depthTest: false }),
    )
    backdrop.frustumCulled = false
    backdrop.renderOrder = -200
    this.camera.layers.enable(1)
    const [bed, weeds] = transect(d.reef, d.id)
    this.add(bed, paint(reefMaterial, { defines: { BOTTOM: 1 } }))
    this.add(weeds, paint(reefMaterial, { defines: { KELP: 1 } }))
    const fish = shoal(25976 + d.id)
    const pigment = paint(reefMaterial, { defines: { SCHOOL: 1 } })
    for (let i = 0; i < 3; i++) this.school.push(this.add(fish, pigment))
    this.scene.add(this.hero)
    this.hero.add(this.pivot)
    const body = new T.Group()
    this.pivot.add(body)
    body.position.y = -0.91
    this.diver = new Ranger(body, paint(reefMaterial, { defines: { DIVER: 1 } }))
    const rig = this.diver
    rig.water = 1
    rig.belt.visible = !!d.w.player.tools.buoybelt
    rig.lenses.visible = !!d.w.player.tools.goggles
    rig.pack.visible = false
    for (const fin of rig.fins) fin.visible = !!d.w.player.tools.flippers
    const dust = new T.BufferGeometry(),
      seed = stream(8521101 + d.id)
    const pts: number[] = [],
      salt: number[] = []
    for (let n = 0; n < 322; n++) {
      pts.push(seed() * (d.reef.span + 6) - 3, -seed() * 18, seed() * 4 - 3)
      salt.push(seed())
    }
    for (const [x, y] of [...d.vents, [0, 0]])
      for (let n = 0; n < 24; n++) {
        pts.push(x + (seed() - 0.5) * 0.73, -y - 0.56, x ? 1.5 : 4.6)
        salt.push(seed() * 0.92 + 0.07)
      }
    dust.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    dust.setAttribute('salt', new T.Float32BufferAttribute(salt, 1))
    this.kit.push(dust)
    const sparkles = new T.Points(dust, paint(plankton, { transparent: true, depthWrite: false }))
    sparkles.frustumCulled = false
    this.scene.add(sparkles)
    for (let n = 0; n < 12; n++) this.active.push(new T.Vector2())
  }

  // Screenspace helpers are shared with touch-to-steer and the marker plates.
  project(x: number, depth: number, i = 0) {
    const f = this.frame
    return this.active[i].set(
      this.width * (0.5 + (0.5 * (x - f.x)) / f.z),
      this.height * (0.5 + (0.5 * (depth + f.y)) / f.w),
    )
  }
  get pixels() {
    return (0.5 * this.width) / this.frame.z
  }
  draw(renderer: T.WebGLRenderer, dt: number, reduced: boolean) {
    const d = this.d,
      r = d.reef
    const w = renderer.domElement.clientWidth || innerWidth,
      h = renderer.domElement.clientHeight || innerHeight
    const refit = this.width !== w || this.height !== h
    this.width = w
    this.height = h
    const metre = clamp(Math.min(w / 8.1, h / (w < h ? 12.4 : 9.65)), 18, 78)
    const halfWidth = w / (2 * metre),
      halfHeight = h / (2 * metre)
    const target =
      r.span < halfWidth * 1.78
        ? r.span / 2
        : clamp(d.x + clamp(d.vx * 0.38, -1.46, 1.46), 0.69 * halfWidth, r.span - 0.69 * halfWidth)
    // Reserve the depth instrument's height at the surface. Keep the diver
    // away from the fixed readout in a narrow phone viewport.
    const freeboard = w < h ? clamp(155 / h, 0.2, 0.32) : h < 330 ? 0.235 : 0.18
    const height = Math.max((1 - 2 * freeboard) * halfHeight, d.depth + 0.07 * halfHeight)
    const interp = refit || reduced ? 1 : 1 - Math.exp(-dt * 6.79)
    this.eye = lerp(this.eye, target, interp)
    this.bottom = lerp(this.bottom, height, interp)
    this.frame.set(this.eye, -this.bottom, halfWidth, halfHeight)
    this.loc.set(d.x, -d.depth)
    renderer.getDrawingBufferSize(this.buffer)
    this.scale.value = (metre * this.buffer.x) / w
    const c = this.camera
    c.position.set(this.eye, -this.bottom, 16)
    c.left = -halfWidth
    c.right = halfWidth
    c.top = halfHeight
    c.bottom = -halfHeight
    c.updateProjectionMatrix()
    const rig = this.diver
    const speed = Math.hypot(d.vx, d.vd),
      t = d.age
    this.time.value = reduced ? t * 0.31 : t
    rig.move = lerp(rig.move, clamp(speed / d.speed), 1 - Math.exp(-dt * 9.3))
    rig.stroke = (rig.stroke + dt * (0.26 + 0.69 * rig.move)) % 1
    rig.pose(t)
    rig.head.rotation.x -= 0.67 * rig.move
    rig.head.rotation.y = -0.22 * d.heading
    // Turn the shoulders first; incline the spine around the floating pelvis.
    // Feet trail a descent, the spine becomes upright on the surface.
    const pitch = 0.57 + rig.move * (0.76 + 0.89 * clamp(d.vd / (speed + 0.16), -1, 1))
    this.pivot.rotation.x = lerp(this.pivot.rotation.x, pitch, 1 - Math.exp(-dt * 9.23))
    this.hero.rotation.y = lerp(this.hero.rotation.y, d.heading * 1.315, refit ? 1 : 1 - Math.exp(-dt * 12))
    this.hero.position.set(d.x, -d.depth + 0.048 * Math.sin(2.38 * t), 2.9)
    this.hero.scale.setScalar(clamp(1.12 - Math.max(0, metre - 49) * 0.004, 0.96, 1.12))
    for (let i = 0; i < this.school.length; i++) {
      const school = this.school[i]
      const dir = i === 1 ? -1 : 1
      const x = (t * (0.53 + 0.12 * i) + (r.span + 6) * (0.21 + 0.31 * i)) % (r.span + 6)
      school.scale.x = dir
      school.position.set(
        (dir === 1 ? x : r.span + 6 - x) - 3,
        -3.6 - i * 1.66 + 0.53 * Math.cos(t * 0.41 + i),
        -2.3 - 1.2 * i,
      )
    }
    renderer.info.reset()
    renderer.setRenderTarget(null)
    renderer.render(this.scene, c)
  }
  dispose() {
    this.scene.clear()
    for (const g of this.kit) g.dispose()
    for (const m of this.programs) m.dispose()
    this.swells.dispose()
  }
}
