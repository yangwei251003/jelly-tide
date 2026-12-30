import * as T from 'three'
import { clamp, pi, step, type Point, stream } from '../core/math'
import { type Ground, terrain } from '../game/terrain'
import { explicitPCF, Palette } from './materials'
import { touchDevice } from '../core/device'
import { Composite } from './composite'
import { TouchResolution } from './resolution'
import { Bloom } from './glow'
import { Landscape, pickSurface } from './ground'
import { Body, type Creature } from './critters'
import { asset, distantAsset } from './props'
import { detailShore } from './strand'
import { Lagoon } from './lagoon'

export interface ModelPoint extends Point {
  id: string
  kind: string
  angle: number
  scale: number
  level: number
  fixedY?: number
  pitch?: number
  stretch?: number
}
export type Quality = 'high' | 'medium' | 'low'
const echo = new T.Object3D()
const forward = new T.Vector3()
function discTexture() {
  const data = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < 4096; i++) {
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 255
    const r = Math.hypot(((i % 64) - 31.5) / 32, (Math.floor(i / 64) - 31.5) / 32)
    data[i * 4 + 3] = Math.round(clamp(1 - r * r) ** 2.9 * 255)
  }
  const t = new T.DataTexture(data, 64, 64)
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}
const smudge = discTexture()
const contactTone = new T.Color('#50405e')
const baseDisc = new T.PlaneGeometry(1, 1).rotateX(-pi / 2)
export class Stage {
  renderer: T.WebGLRenderer
  bloom = new Bloom()
  scene = new T.Scene()
  camera = new T.OrthographicCamera(-10, 10, 10, -10, 0.1, 768)
  ray = new T.Raycaster()
  private frustum = new T.Frustum()
  private projectionView = new T.Matrix4()
  private culledView = new T.Matrix4()
  private boundsChanged = true
  private pose = new T.Matrix4()
  private swap = new T.Matrix4()
  private bounds = new T.Sphere()
  cursor = new T.Vector2()
  colours = new Palette()
  lagoon = new Lagoon(this.colours)
  ground: Landscape
  sun = new T.OrthographicCamera(-20, 20, 20, -20, 0.1, 125)
  depthMaterial = new T.MeshBasicMaterial({ colorWrite: false })
  atlas = new T.WebGLRenderTarget(1, 1)
  opaque = new T.WebGLRenderTarget(1, 1, { depthBuffer: true })
  private readonly budget = new TouchResolution()
  private readonly touch = touchDevice()
  private readonly composite = new Composite(this.opaque, this.bloom)
  shadowDirty = true
  private shadowTime = -Infinity
  private sculpting = false
  models = new T.Group()
  fires: { id: string; position: T.Vector3; scale: number }[] = []
  groundAt: ((x: number, z: number) => number) | null = null
  footing: ((p: T.Vector3) => number) | null = null
  dynamic = new Set<T.Object3D>()
  private dirtyContacts = false
  overrides = new Map<
    string,
    { mesh: T.InstancedMesh; index: number; item: ModelPoint; disc: number; flame?: T.Vector3 }
  >()
  preview: T.Mesh<T.BufferGeometry, T.ShaderMaterial> | null = null
  private distant = false
  batches = new Map<string, { mesh: T.InstancedMesh; items: ModelPoint[]; full: T.BufferGeometry }>()
  staticMat = this.colours.solid()
  sceneryMat = this.colours.solid('scenery')
  plantMat = this.colours.solid('plant')
  contact = new T.InstancedMesh(
    baseDisc,
    new T.MeshBasicMaterial({ map: smudge, transparent: true, depthWrite: false, opacity: 0.39 }),
    2048,
  )
  bodies = new Map<string, Body>()
  bodySpots = new Map<string, T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>>()
  pressed: Body | null = null
  start = new T.Vector2()
  focus = new T.Vector3(0, 0.7, 0)
  yaw = 0.23
  pitch = 0.591
  zoom = 15
  fly = 0
  time = 0
  accumulator = 0
  quality: Quality = 'high'
  reduced = false
  title = true
  private seaPrepared = false
  scaleScreen = 1
  width = 1
  height = 1
  constructor(
    public canvas: HTMLCanvasElement,
    quality: Quality,
  ) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    })
    this.renderer.info.autoReset = false
    this.renderer.toneMapping = T.NeutralToneMapping
    this.renderer.toneMappingExposure = 1
    this.renderer.setClearColor('#86dfed')
    this.opaque.texture.minFilter = T.LinearFilter
    this.opaque.texture.magFilter = T.LinearFilter
    this.colours.shared.glass.value = this.opaque.texture
    if (!this.opaque.depthTexture) this.opaque.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
    this.colours.shared.cameraDepth.value = this.opaque.depthTexture
    this.colours.shared.seaView.value.set(this.camera.far - this.camera.near, 1)
    this.colours.shared.isCover.value = 1
    this.ground = new Landscape(this.colours, terrain(771, true), true)
    this.contact.frustumCulled = false
    this.contact.count = 0
    // All three passes share the same world transforms. The root is fixed
    // at identity. Update its descendants once before drawing any layer.
    this.scene.matrixWorldAutoUpdate = false
    this.scene.add(this.models, this.ground.sea, this.ground.land, this.contact, this.lagoon.fish)
    this.dynamic.add(this.lagoon.fish)
    this.setQuality(quality)
    this.menu()

    // These objects outlive the WebGL context. Detach its disposal listeners
    // before a later resize or island change tries to free the old handles.
    // Three uploads the same CPU data again on the next render.
    canvas.addEventListener('webglcontextlost', () => {
      this.bloom.releaseTargets()
      this.opaque.dispose()
      this.atlas.dispose()
      this.colours.shared.soilAtlas.value.dispose()
      this.colours.shared.windField.value.dispose()
      this.colours.shared.slopes.value.dispose()
      this.ground.dispose()
      this.scene.traverse((node) => {
        if (node instanceof T.InstancedMesh) node.dispose()
      })
    })
    canvas.addEventListener('webglcontextrestored', () => {
      this.seaPrepared = false
    })
  }
  menu() {
    if (!this.title) this.changeGround(terrain(771, true), true)
    this.yaw = -0.104
    this.pitch = 0.633
    this.focus.set(0, 0.713, 0.962)
    const u = this.colours.shared
    u.mist.value = 0.153
    u.settingSun.value = 0.47
    u.haze.value.set('#bac6c6')
    u.firePower.value = 0.57
    u.skyTint.value.setRGB(0.721, 0.84, 0.923)
    u.lightTint.value.setRGB(1.08, 0.853, 0.642)
    u.sunDir.value.set(0.853, 0.76, -0.81).normalize()
    this.shadowDirty = true
    const arr: ModelPoint[] = []
    const put = (kind: string, x: number, z: number, scale = 1, angle = 0, level = 1, fixedY?: number) => {
      arr.push({ kind, x, z, scale, angle, level, id: `m${arr.length}`, fixedY })
    }
    put('hut', -2.54, -0.83, 1.09, 0.53)
    put('bench', -3.31, 0.902, 0.854, 0.716)
    put('fire', 0.795, 0.037, 0.832)
    put('boat', 3.14, 2.75, 0.9, -1.08, 1, 0.05)
    put('drift', -1.36, 2.26, 0.65, -0.42)
    put('shell', 0.176, 3.138, 0.53, 0.38)
    put('cache', -3.26, 1.975, 0.57, -0.341)
    put('post', 4.318, 0.193, 0.75, -0.83)
    put('ashTree', 1.33, -4.36, 1.22, 0.11)
    put('pine', -4.21, -2.33, 1.68, -0.5)
    put('pine', 5.231, -2.03, 1.32)
    put('mast', -6.62, 0.042, 0.72)
    const rand = stream(1162)
    for (let i = 0; i < 465; i++) {
      const x = rand() * 26 - 14,
        z = rand() * 18 - 9,
        y = this.ground.at(x, z)
      if (
        (x > -4.43 && x < 4.86 && z > -2.146 && z < 2.43) ||
        (z > 1.36 && z < 3.49 && x > 1.192 && x < 5.92)
      )
        continue
      if (y < -0.25) {
        if (y > -1.72) put(i % 3 ? 'rock' : 'kelp', x, z, 0.26 + rand() * 1.24, rand() * 6)
      } else if (z < -2.3 || x < -4.39 || x > 4.4) {
        const pine = z < -3.74 && i % 5 === 0
        const rock = i % 3 === 0
        put(
          pine ? 'pine' : rock ? 'rock' : i % 3 === 1 ? 'reed' : 'bush',
          x,
          z,
          pine ? 0.65 + rand() : rock ? 0.87 + rand() * 1.42 : 0.56 + rand(),
          rand() * 6,
        )
      } else if (z > 2.44) put('rock', x, z, 0.11 + rand() * 0.391, rand() * 6)
    }
    for (const [x, z, size] of [
      [-5.4, 2.8, 1.86],
      [5.17, -1.96, 2.35],
      [1.53, -3.26, 1.87],
      [3.04, -2.47, 1.71],
      [2.87, 5.16, 1.44],
      [-3.99, 5.44, 1.76],
      [5.82, 4.17, 1.88],
    ]) {
      put('rock', x, z, size, rand() * 6)
    }
    detailShore(arr, this.ground.g, '沙湾', 1093, true)
    this.lagoon.populate(this.ground.g, '沙湾', 1093, true)
    this.setModels(arr)
    this.placeBody('player', 'ruan', -0.464, 0.495, 1.21, 2.457)
    this.placeBody('tuan', 'tuan', -0.156, 1.72, 0.776, 0.03)
    this.resize()
  }
  changeGround(g: Ground, title = false) {
    this.release()
    this.title = title
    this.lagoon.clear()
    this.groundAt = null
    this.footing = null
    this.colours.shared.skyTint.value.setRGB(1, 1, 1)
    this.colours.shared.lightTint.value.setRGB(1, 1, 1)
    this.colours.shared.darkness.value = 0
    this.colours.shared.settingSun.value = title ? 0.52 : 0
    this.colours.shared.current.value.w = 0
    for (const hit of this.colours.shared.impacts.value) hit.w = 0
    this.colours.shared.keel.value.w = 0
    this.colours.shared.cave.value = 0
    this.colours.shared.unease.value = 0
    this.colours.shared.roughSea.value = 0
    this.colours.shared.mist.value = 0.03
    this.colours.shared.firePower.value = 0
    this.colours.shared.lampPower.value = 0
    this.colours.shared.haze.value.set('#c8f6ff')
    this.removePreview()
    this.colours.shared.isCover.value = Number(title)
    this.colours.shared.heroClear.value.w = 0
    this.colours.shared.rivalClear.value.w = 0
    for (const id of this.bodies.keys()) this.removeBody(id)
    this.scene.remove(this.ground.land, this.ground.sea)
    this.ground.dispose()
    this.ground = new Landscape(this.colours, g, title)
    this.scene.add(this.ground.land, this.ground.sea)
    this.yaw = 0
    this.pitch = 0.744
    this.zoom = 13.8
    this.fly = 0
    this.colours.shared.sunDir.value.set(-0.68, 1, -0.38).normalize()
    this.shadowDirty = true
  }
  setQuality(q: Quality) {
    this.boundsChanged = true
    this.quality = q
    this.budget.reset()
    this.atlas.dispose()
    const size = q === 'high' ? 2048 : q === 'medium' ? 1024 : 512
    // Use the GPU's comparison sampler. Each bilinear tap resolves four
    // depth comparisons without another texture, loop or CPU readback.
    const depthTexture = new T.DepthTexture(size, size, T.UnsignedIntType)
    depthTexture.compareFunction = T.LessEqualCompare
    depthTexture.minFilter = depthTexture.magFilter = explicitPCF ? T.NearestFilter : T.LinearFilter
    this.atlas = new T.WebGLRenderTarget(size, size, {
      depthTexture,
      generateMipmaps: false,
    })
    this.colours.shared.shadowStep.value = 1 / size
    this.colours.shared.depths.value = this.atlas.depthTexture
    this.shadowDirty = true
    this.resize()
  }
  resize(w = window.innerWidth, h = window.innerHeight) {
    this.width = w
    this.height = h
    const cap = this.quality === 'high' ? 1.65 : this.quality === 'medium' ? this.budget.limit : 0.8
    const scale = Math.min(window.devicePixelRatio || 1, cap)
    this.renderer.setDrawingBufferSize(w, h, scale)
    // Three floors the backing store, but rounds the default viewport on
    // return from offscreen passes. Align to the actual whole-pixel canvas.
    this.renderer.setViewport(0, 0, this.canvas.width / scale, this.canvas.height / scale)
    this.bloom.resize(this.canvas.width, this.canvas.height, this.budget.filter ? this.quality : 'low')
    // Keep one depth-aligned colour sample for every display pixel.
    this.opaque.setSize(this.canvas.width, this.canvas.height)
    this.positionCamera()
  }
  positionCamera() {
    const cam = this.camera,
      ratio = this.width / this.height
    const portrait = ratio < 0.91
    const yaw = this.yaw + (this.title && !this.reduced ? Math.sin(this.time * 0.22) * 0.051 : 0)
    const pitch = this.pitch
    forward.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    cam.position.copy(this.focus).addScaledVector(forward, 364)
    cam.position.y += this.fly
    cam.lookAt(this.focus.x, this.focus.y + this.fly, this.focus.z)
    this.colours.shared.eye.value.copy(forward)
    const span = this.title
      ? portrait
        ? Math.max(12.2, 9.66 / ratio)
        : Math.max(9.96, 16.89 / ratio)
      : this.zoom
    this.scaleScreen = span / this.height
    const dx = this.title ? (portrait ? 0 : -0.137) : 0,
      dy = this.title ? (portrait ? -0.035 : -0.042) : 0
    cam.left = span * ratio * (-0.5 + dx)
    cam.right = span * ratio * (0.5 + dx)
    cam.top = span * (0.5 + dy)
    cam.bottom = span * (-0.5 + dy)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  setModels(items: ModelPoint[]) {
    this.boundsChanged = true
    this.overrides.clear()
    this.fires.length = 0
    const sets = new Map<string, ModelPoint[]>()
    for (const item of items) {
      const key = item.kind + item.level
      if (!sets.has(key)) sets.set(key, [])
      sets.get(key)?.push(item)
    }
    for (const [key, { mesh }] of this.batches)
      if (!sets.has(key)) {
        mesh.removeFromParent()
        mesh.dispose()
        this.batches.delete(key)
      }
    let count = 0
    for (const [key, list] of sets) {
      const { kind, level } = list[0]
      const geo = asset(kind, level)
      let mesh = this.batches.get(key)?.mesh
      if (!mesh || mesh.instanceMatrix.count < list.length) {
        mesh?.removeFromParent()
        mesh?.dispose()
        const plant = [
          'millet',
          'bulrush',
          'cane',
          'limeTree',
          'rhizome',
          'seaGarden',
          'shrimpGrass',
          'hazel',
          'detail-sedge',
          'detail-fescue',
          'detail-laminaria',
          'palm',
          'cedar',
          'sap',
          'berry',
          'vine',
          'mint',
          'herb',
          'bush',
          'flowers',
          'reed',
          'pine',
        ].includes(kind)
        mesh = new T.InstancedMesh(
          geo,
          plant ? this.plantMat : this.sceneryMat,
          Math.max(4, Math.ceil(list.length * 1.25)),
        )
        if (kind.startsWith('detail-')) mesh.raycast = () => {}
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        this.models.add(mesh)
      }
      mesh.count = list.length
      mesh.boundingSphere = null
      const box = geo.boundingBox!
      const width = box.max.x - box.min.x,
        depth = box.max.z - box.min.z
      const size = kind === 'palm' ? 1.65 : Math.max(width, depth)
      for (const [i, item] of list.entries()) {
        const { x, z, scale, angle } = item
        const y = item.fixedY ?? this.ground.at(x, z)
        echo.position.set(x, y, z)
        echo.scale.set(scale, scale, scale * (item.stretch ?? 1))
        echo.rotation.set(item.pitch ?? 0, angle, 0, 'YXZ')
        echo.updateMatrix()
        mesh.setMatrixAt(i, echo.matrix)
        const disc = count
        if (
          !kind.startsWith('detail-') &&
          !['dock', 'bridge', 'boat', 'shoal', 'coral', 'swimBuoy', 'buoy-locked'].includes(kind) &&
          count < this.contact.instanceMatrix.count
        ) {
          echo.position.set(x + 0.091 * scale, y + 0.035, z - 0.061 * scale)
          echo.scale.set(size * 1.5 * scale, 1, size * 1.27 * scale)
          echo.updateMatrix()
          this.contact.setMatrixAt(count, echo.matrix)
          this.contact.setColorAt(count, contactTone)
          count++
        }
        const flame = kind === 'fire' ? new T.Vector3(x, y + 0.61 * scale, z) : undefined
        if (flame) this.fires.push({ id: item.id, position: flame, scale })
        this.overrides.set(item.id, { mesh, index: i, item, disc: count === disc ? -1 : disc, flame })
      }
      // Retain a full-batch bound for precise raycasts after the visible subset changes.
      mesh.computeBoundingSphere()
      mesh.frustumCulled = false
      mesh.instanceMatrix.needsUpdate = true
      this.batches.set(key, { mesh, items: list, full: geo })
    }
    this.contact.count = count
    this.dirtyContacts = true
    const color = this.contact.instanceColor
    if (color && count) {
      color.clearUpdateRanges()
      color.addUpdateRange(0, count * color.itemSize)
      color.needsUpdate = true
    }
    this.shadowDirty = true
  }
  placeBody(id: string, kind: Creature, x: number, z: number, size: number, yaw: number) {
    let body = this.bodies.get(id)
    if (!body) {
      body = new Body(kind, this.colours, id === 'player')
      this.bodies.set(id, body)
      body.root.userData.id = id
      const spot = new T.Mesh(
        baseDisc,
        new T.MeshBasicMaterial({
          map: smudge,
          color: '#30291e',
          transparent: true,
          opacity: 0.64,
          depthWrite: false,
        }),
      )
      this.bodySpots.set(id, spot)
      this.scene.add(body.root, spot)
    }
    const y = this.groundAt?.(x, z) ?? this.ground.at(x, z)
    body.root.position.set(x, y + 0.02, z)
    body.root.rotation.y = yaw
    body.root.scale.setScalar(size)
    const spot = this.bodySpots.get(id)!
    spot.position.set(x + 0.07, y + 0.03, z - 0.02)
    spot.scale.set((body.ranger ? 1.42 : 2.709) * size, 1, (body.ranger ? 1.228 : 2.335) * size)
    return body
  }
  removeBody(id: string) {
    const b = this.bodies.get(id),
      disc = this.bodySpots.get(id)
    if (!b || !disc) return
    if (b === this.pressed) this.release()
    this.scene.remove(b.root, disc)
    disc.material.dispose()
    b.dispose()
    this.bodies.delete(id)
    this.bodySpots.delete(id)
  }
  cast(x: number, y: number) {
    this.cursor.set((x / this.width) * 2 - 1, 1 - (y / this.height) * 2)
    this.ray.setFromCamera(this.cursor, this.camera)
    this.ray.layers.enableAll()
    return this.ray
  }
  pick(x: number, y: number) {
    const ray = this.cast(x, y)
    const hit = ray.intersectObjects(this.models.children, false)[0]
    if (!hit || hit.instanceId === undefined) return undefined
    for (const { mesh, items } of this.batches.values())
      if (mesh === hit.object) return items[hit.instanceId]
  }
  world(x: number, y: number, water = true): Point | null {
    return pickSurface(this.ground, this.cast(x, y), water)
  }
  project(p: Point, extra = 0, altitude?: number) {
    const h = altitude ?? this.groundAt?.(p.x, p.z) ?? this.ground.at(p.x, p.z)
    const v = new T.Vector3(p.x, h + extra, p.z).project(this.camera)
    return { x: (v.x + 1) * this.width * 0.5, y: (1 - v.y) * this.height * 0.5 }
  }
  unrotate(x: number, y: number) {
    return {
      x: x * Math.cos(this.yaw) + y * Math.sin(this.yaw),
      z: y * Math.cos(this.yaw) - x * Math.sin(this.yaw),
    }
  }
  removePreview() {
    if (!this.preview) return
    this.scene.remove(this.preview)
    this.preview.material.dispose()
    this.preview = null
    this.shadowDirty = true
  }
  ghost(geo: T.BufferGeometry, p: Point, y: number, angle: number, size: number, legal: boolean) {
    if (!this.preview) {
      this.preview = new T.Mesh(geo, this.colours.solid('preview'))
      this.preview.renderOrder = 10
      this.scene.add(this.preview)
    }
    this.preview.geometry = geo
    this.preview.position.set(p.x, y + 0.02, p.z)
    this.preview.rotation.y = angle
    this.preview.scale.setScalar(size)
    this.preview.material.uniforms.flash.value.setRGB(legal ? 0 : 0.74, legal ? 0.31 : 0, legal ? 0.19 : 0)
  }
  // The contact disk has a separate index. Frustum sorting changes the model
  // index but the object keeps its own shadow disk and lamp throughout a stroke.
  lift(id: string, y: number, pitch = 0, stretch = 1) {
    const entry = this.overrides.get(id)
    if (!entry) return
    const { item, mesh, index, disc, flame } = entry
    if (item.fixedY === y && (item.pitch ?? 0) === pitch && (item.stretch ?? 1) === stretch) return
    this.boundsChanged = true
    item.fixedY = y
    if (item.kind === 'bridge') {
      item.pitch = pitch
      item.stretch = stretch
      this.flex(id, 0, 0)
    } else {
      mesh.instanceMatrix.array[16 * index + 13] = y
      mesh.instanceMatrix.needsUpdate = true
    }
    mesh.boundingSphere = null
    if (disc >= 0) {
      this.contact.instanceMatrix.array[16 * disc + 13] = y + 0.035
      this.dirtyContacts = true
    }
    if (flame) flame.y = y + 0.61 * item.scale
  }
  flex(id: string, value: number, lean: number) {
    const o = this.overrides.get(id)
    if (!o) return
    this.boundsChanged = true
    const { item: i, index, mesh } = o
    const h = i.fixedY ?? this.ground.at(i.x, i.z)
    echo.position.set(i.x, h, i.z)
    const sy = clamp(1 + value, 0.61, 1.43),
      sx = i.scale / Math.sqrt(sy)
    echo.scale.set(sx, i.scale * sy, sx * (i.stretch ?? 1))
    echo.rotation.set(i.pitch ?? 0, i.angle, lean, 'YXZ')
    echo.updateMatrix()
    mesh.setMatrixAt(index, echo.matrix)
    mesh.instanceMatrix.needsUpdate = true
  }
  ripple(p: Point | null) {
    if (!p || this.reduced || this.ground.at(p.x, p.z) > this.ground.g.sea + 0.012) return
    const waves = this.colours.shared.impacts.value
    const last = waves[2]
    waves[2] = waves[1]
    waves[1] = waves[0]
    waves[0] = last.set(p.x, p.z, 0, 1)
  }
  press(x: number, y: number, pressure = 0.5) {
    const ray = this.cast(x, y)
    let d = Infinity,
      hit: T.Vector3 | undefined,
      chosen: Body | undefined
    for (const b of this.bodies.values()) {
      if (!b.root.visible || b.ranger) continue
      const h = ray.intersectObject(b.skin, false)[0]
      if (h && h.distance < d) {
        d = h.distance
        chosen = b
        hit = h.point
      }
    }
    if (chosen && hit) {
      this.pressed = chosen
      this.start.set(x, y)
      chosen.down(hit, pressure)
      return chosen.type
    }
  }
  pull(x: number, y: number, pressure = 0.5) {
    if (!this.pressed) return
    const delta = new T.Vector3(x - this.start.x, this.start.y - y, 0)
      .multiplyScalar(this.scaleScreen)
      .applyQuaternion(this.camera.quaternion)
    this.pressed.drag(delta, pressure)
  }
  release() {
    this.pressed?.release()
    this.pressed = null
  }
  private visibleInstances() {
    const { camera, frustum, pose, swap, bounds } = this
    this.projectionView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    // Idle hands, fish, foliage and the tide animate without changing the
    // camera or the model bounds. Keep the previous compacted draw ranges.
    if (!this.boundsChanged && this.projectionView.equals(this.culledView)) return
    this.boundsChanged = false
    this.culledView.copy(this.projectionView)
    frustum.setFromProjectionMatrix(this.projectionView)
    // Keep visible instances at the front of the same buffers. Only upload
    // when an instance actually crosses the boundary. Picking uses the same order.
    for (const { mesh, items } of this.batches.values()) {
      if (
        items[0].kind.startsWith('detail-') &&
        (this.zoom > 32 || this.quality === 'low' || this.budget.overloaded) &&
        !this.title
      ) {
        mesh.visible = false
        mesh.count = 0
        continue
      }
      const base = mesh.geometry.boundingSphere!
      let visible = 0,
        changed = false
      for (let i = 0; i < items.length; i++) {
        mesh.getMatrixAt(i, pose)
        bounds.copy(base).applyMatrix4(pose)
        if (mesh.material === this.plantMat) bounds.radius += 0.64
        if (!frustum.intersectsSphere(bounds)) continue
        if (i !== visible) {
          mesh.getMatrixAt(visible, swap)
          mesh.setMatrixAt(visible, pose)
          mesh.setMatrixAt(i, swap)
          const old = items[visible]
          items[visible] = items[i]
          items[i] = old
          this.overrides.get(old.id)!.index = i
          this.overrides.get(items[visible].id)!.index = visible
          changed = true
        }
        visible++
      }
      if (changed) mesh.instanceMatrix.needsUpdate = true
      mesh.count = visible
      mesh.visible = visible > 0
    }
  }
  terrainShadow(moving: boolean, pressed: boolean) {
    // Contact discs, support heights and surface normals still follow every
    // sample. Cache only the sun's atlas during the spring's intermediate
    // frames. Flush on both gesture edges and on the last settled frame.
    const period = this.quality === 'high' ? 1 / 30 : 1 / 12
    if (!moving || pressed !== this.sculpting || this.time - this.shadowTime >= period - 1e-6) {
      this.shadowDirty = true
      this.shadowTime = this.time
    }
    this.sculpting = pressed
  }
  shadow() {
    if (!this.shadowDirty) return
    this.shadowDirty = false
    this.boundsChanged = true
    const { renderer, scene, sun } = this
    const span = this.title ? 15 : 30
    sun.left = sun.bottom = -span
    sun.right = sun.top = span
    sun.position.copy(this.colours.shared.sunDir.value).multiplyScalar(59)
    sun.lookAt(0, 0, 0)
    sun.updateProjectionMatrix()
    sun.updateMatrixWorld()
    this.colours.shared.lightSpace.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse)
    this.ground.sea.visible = false
    this.contact.visible = false
    if (this.preview) this.preview.visible = false
    const visible = Array.from(this.dynamic, (d) => d.visible)
    for (const d of this.dynamic) d.visible = false
    for (const o of this.bodySpots.values()) o.visible = false
    for (const { mesh, items } of this.batches.values()) {
      mesh.count = items.length
      if (!mesh.boundingSphere) mesh.computeBoundingSphere()
      mesh.visible = !items[0].kind.startsWith('detail-')
    }
    scene.overrideMaterial = this.depthMaterial
    renderer.setRenderTarget(this.atlas)
    renderer.render(scene, sun)
    scene.overrideMaterial = null
    this.ground.sea.visible = true
    this.contact.visible = true
    if (this.preview) this.preview.visible = true
    let idx = 0
    for (const d of this.dynamic) d.visible = visible[idx++]
    for (const [id, o] of this.bodySpots) o.visible = this.bodies.get(id)?.root.visible ?? true
  }
  draw(dt: number) {
    this.renderer.info.reset()
    if (this.touch && this.quality === 'medium' && this.budget.sample(dt)) {
      this.boundsChanged = true
      this.resize(this.width, this.height)
    }
    this.time += dt
    this.accumulator += dt
    while (this.accumulator >= step) {
      for (const b of this.bodies.values()) b.tick(this.title ? 0 : b.speed, this.reduced)
      this.accumulator -= step
    }
    for (const w of this.colours.shared.impacts.value) {
      if (w.w <= 0) continue
      w.z += dt
      w.w = this.reduced ? 0 : Math.max(0, 1 - w.z * 0.89) ** 2
    }
    this.colours.shared.uTime.value = this.time
    this.colours.shared.marineTime.value += dt * (this.reduced ? 0.22 : 1)
    this.colours.shared.reflectShore.value =
      this.quality === 'high' ? 1 : this.quality === 'medium' && this.budget.filter ? 0.79 : 0
    this.colours.shared.seaView.value.y = this.reduced ? 0.32 : this.quality === 'low' ? 0.74 : 1
    this.colours.shared.breeze.value = this.reduced ? 0 : 0.046 + 0.681 * this.colours.shared.roughSea.value
    for (const b of this.bodies.values()) {
      b.update(this.time, this.reduced)
      if (b.ranger && this.footing && b.root.visible) b.ranger.settle(b.root, this.footing, dt)
    }
    this.positionCamera()
    const far =
      !this.title &&
      this.quality !== 'high' &&
      this.zoom > 30 &&
      this.canvas.height / this.zoom < (this.distant ? 14 : 12)
    if (far !== this.distant) {
      this.distant = far
      this.shadowDirty = true
    }
    if (!far) return this.renderLayers(dt)
    // Swap only while drawing. Input, contact supports and close-up inspection
    // always see the original meshes, even after a context interruption.
    try {
      for (const { mesh, items, full } of this.batches.values())
        mesh.geometry = distantAsset(items[0].kind, full)
      this.renderLayers(dt)
    } finally {
      for (const { mesh, full } of this.batches.values()) mesh.geometry = full
    }
  }
  private renderLayers(dt: number) {
    const { renderer, scene, camera } = this
    scene.updateMatrixWorld()
    this.shadow()
    this.visibleInstances()
    this.lagoon.draw(
      this.frustum,
      this.title ? 13 : this.zoom,
      this.quality === 'low' || this.budget.overloaded,
      dt,
    )
    if (this.dirtyContacts && this.contact.count) {
      const m = this.contact.instanceMatrix
      m.clearUpdateRanges()
      m.addUpdateRange(0, this.contact.count * m.itemSize)
      m.needsUpdate = true
      this.dirtyContacts = false
    }
    camera.layers.set(0)
    renderer.setRenderTarget(this.opaque)
    this.colours.shared.screen.value.set(this.opaque.width, this.opaque.height)
    // Link both refraction variants together with the first island. A ship
    // and a volley of arrows already cover the plain and instanced layouts.
    // Resolve uniforms only after the other cold programs have been submitted.
    if (!this.seaPrepared) {
      const programs = renderer.info.programs
      const count = programs?.length ?? 0
      scene.traverse((object) => {
        if (object instanceof T.Mesh && object.material === this.staticMat)
          renderer.compile(object, camera, scene)
      })
      const linked = programs?.slice(count)
      renderer.render(scene, camera)
      for (const program of linked ?? []) program.getUniforms()
      this.seaPrepared = true
    } else renderer.render(scene, camera)
    this.bloom.filter(renderer, this.opaque.texture)
    renderer.setRenderTarget(null)
    this.colours.shared.screen.value.set(this.canvas.width, this.canvas.height)
    this.composite.blit(renderer)
    renderer.autoClear = false
    try {
      camera.layers.set(1)
      renderer.render(scene, camera)
    } finally {
      renderer.autoClear = true
      camera.layers.enable(0)
    }
  }
}
