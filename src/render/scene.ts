import * as T from 'three'
import { clamp, pi, step, type Point, stream } from '../core/math'
import { type Ground, terrain } from '../game/terrain'
import { Palette } from './materials'
import { Bloom } from './glow'
import { Landscape } from './ground'
import { Body, type Creature } from './critters'
import { asset } from './props'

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
  camera = new T.OrthographicCamera(-10, 10, 10, -10, 0.1, 235)
  ray = new T.Raycaster()
  private frustum = new T.Frustum()
  private projectionView = new T.Matrix4()
  private pose = new T.Matrix4()
  private swap = new T.Matrix4()
  private bounds = new T.Sphere()
  cursor = new T.Vector2()
  colours = new Palette()
  ground: Landscape
  sun = new T.OrthographicCamera(-20, 20, 20, -20, 0.1, 125)
  depthMaterial = new T.MeshBasicMaterial({ colorWrite: false })
  atlas = new T.WebGLRenderTarget(1, 1)
  opaque = new T.WebGLRenderTarget(1, 1, { depthBuffer: true })
  shadowDirty = true
  models = new T.Group()
  fires: { id: string; position: T.Vector3; scale: number }[] = []
  groundAt: ((x: number, z: number) => number) | null = null
  dynamic = new Set<T.Object3D>()
  overrides = new Map<string, { mesh: T.InstancedMesh; index: number; item: ModelPoint }>()
  preview: T.Mesh<T.BufferGeometry, T.ShaderMaterial> | null = null
  batches = new Map<string, { mesh: T.InstancedMesh; items: ModelPoint[] }>()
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
  scaleScreen = 1
  width = 1
  height = 1
  constructor(
    public canvas: HTMLCanvasElement,
    quality: Quality,
  ) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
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
    this.colours.shared.isCover.value = 1
    this.ground = new Landscape(this.colours, terrain(771, true), true)
    this.contact.frustumCulled = false
    this.contact.count = 0
    this.scene.add(this.models, this.ground.sea, this.ground.land, this.contact)
    this.setQuality(quality)
    this.menu()
  }
  menu() {
    if (!this.title) this.changeGround(terrain(771, true), true)
    this.yaw = 0.206
    this.pitch = 0.555
    this.focus.set(0, 0.87, 0)
    const arr: ModelPoint[] = []
    const put = (kind: string, x: number, z: number, scale = 1, angle = 0, level = 1, fixedY?: number) => {
      arr.push({ kind, x, z, scale, angle, level, id: `m${arr.length}`, fixedY })
    }
    put('hut', -0.71, -1.577, 1.12, 0.47)
    put('palm', 2.36, -2.23, 1.38, 0.074)
    put('palm', 4.19, -0.77, 0.87, 1.43)
    put('palm', -3.88, -0.95, 0.947, -2.57)
    put('fire', 2.7, 1.33, 0.865)
    put('dock', -1.493, 3.54, 0.947, -0.27, 1, 0.067)
    put('boat', 0.299, 5.528, 0.771, 0.917, 3, 0.017)
    put('drift', -3.72, 1.53, 0.91, -0.233)
    put('starfish', -2.81, 2.81, 0.925)
    put('starfish', 3.47, 2.562, 0.88)
    put('shell', -4.54, 1.02, 0.86)
    put('shell', 1.81, 3.026, 0.699)
    put('fence', 1.644, -1.34, 0.916, -0.31)
    put('fence', 3.223, -1.07, 0.884, -0.14)
    put('bush', -2.81, -0.374, 1.32)
    put('flowers', -2.372, 0.058, 1.06)
    put('flowers', 1.253, -0.412, 1.09)
    put('bush', 3.87, -0.417, 1.49)
    put('flowers', 4.32, 0.183, 1.08)
    put('flowers', -3.685, -0.298, 0.84)
    put('rock', 4.952, 1.21, 0.96)
    put('stone', -4.538, -0.783, 0.692)
    for (const [x, z, size] of [
      [-5.751, 2.27, 0.95],
      [-6.75, 0.5, 0.7],
      [5.67, 2.878, 1],
      [6.14, 2.056, 0.62],
      [3.05, 4.78, 0.61],
      [-2.97, 4.236, 0.42],
      [-5.24, 3.51, 0.44],
      [4.712, -3.87, 0.624],
    ]) {
      put('rock', x, z, size, 0.26, 1, -0.345 * size)
      if (size > 0.9) put('coral', x - 0.27, z - 0.35, size, 0.24, 1, -0.19)
    }
    const rand = stream(841)
    for (let i = 0; i < 28; i++) {
      const x = rand() * 10 - 5,
        z = rand() * 6 - 3
      if (this.ground.at(x, z) > 0.34 && Math.hypot(x, z - 1.1) > 2.32)
        put(i % 4 ? 'bush' : 'flowers', x, z, 0.22 + rand() * 0.44, rand() * 3)
    }
    this.setModels(arr)
    this.placeBody('player', 'ruan', -0.987, 1.978, 1.54, 0.327)
    this.placeBody('tuan', 'tuan', 0.948, 2.104, 0.997, -0.12)
    this.resize()
  }
  changeGround(g: Ground, title = false) {
    this.release()
    this.title = title
    this.groundAt = null
    this.colours.shared.skyTint.value.setRGB(1, 1, 1)
    this.colours.shared.lightTint.value.setRGB(1, 1, 1)
    this.colours.shared.darkness.value = 0
    this.colours.shared.cave.value = 0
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
    this.quality = q
    this.atlas.dispose()
    const size = q === 'high' ? 2048 : q === 'medium' ? 1024 : 512
    this.atlas = new T.WebGLRenderTarget(size, size, {
      depthTexture: new T.DepthTexture(size, size, T.UnsignedIntType),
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
    const cap = this.quality === 'high' ? 1.65 : this.quality === 'medium' ? 1.22 : 0.8
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap))
    this.renderer.setSize(w, h, false)
    this.bloom.resize(this.canvas.width, this.canvas.height, this.quality)
    const d = this.quality === 'high' ? 0.746 : this.quality === 'medium' ? 0.515 : 0.344
    this.opaque.setSize(
      Math.max(1, Math.round(this.canvas.width * d)),
      Math.max(1, Math.round(this.canvas.height * d)),
    )
    this.positionCamera()
  }
  positionCamera() {
    const cam = this.camera,
      ratio = this.width / this.height
    const portrait = ratio < 0.91
    const yaw = this.yaw + (this.title && !this.reduced ? Math.sin(this.time * 0.22) * 0.051 : 0)
    const pitch = this.pitch
    forward.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    cam.position.copy(this.focus).addScaledVector(forward, 91)
    cam.position.y += this.fly
    cam.lookAt(this.focus.x, this.focus.y + this.fly, this.focus.z)
    this.colours.shared.eye.value.copy(forward)
    const span = this.title
      ? Math.max(portrait ? 11.23 : 12.91, (portrait ? 14.81 : 22.31) / ratio)
      : this.zoom
    this.scaleScreen = span / this.height
    const dx = this.title ? (portrait ? 0 : -0.174) : 0,
      dy = this.title ? (portrait ? 0.004 : 0.01) : 0
    cam.left = span * ratio * (-0.5 + dx)
    cam.right = span * ratio * (0.5 + dx)
    cam.top = span * (0.5 + dy)
    cam.bottom = span * (-0.5 + dy)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  setModels(items: ModelPoint[]) {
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
        const plant = ['palm', 'cedar', 'sap', 'berry', 'vine', 'mint', 'herb', 'bush', 'flowers'].includes(
          kind,
        )
        mesh = new T.InstancedMesh(
          geo,
          plant ? this.plantMat : this.sceneryMat,
          Math.max(4, Math.ceil(list.length * 1.25)),
        )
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
        this.overrides.set(item.id, { mesh, index: i, item })
        if (
          !['dock', 'bridge', 'boat', 'shoal', 'coral'].includes(kind) &&
          count < this.contact.instanceMatrix.count
        ) {
          echo.position.set(x + 0.091 * scale, y + 0.035, z - 0.061 * scale)
          echo.scale.set(size * 1.5 * scale, 1, size * 1.27 * scale)
          echo.updateMatrix()
          this.contact.setMatrixAt(count, echo.matrix)
          this.contact.setColorAt(count, contactTone)
          count++
        }
        if (kind === 'fire')
          this.fires.push({ id: item.id, position: new T.Vector3(x, y + 0.61 * scale, z), scale })
      }
      // Retain a full-batch bound for precise raycasts after the visible subset changes.
      mesh.computeBoundingSphere()
      mesh.frustumCulled = false
      mesh.instanceMatrix.needsUpdate = true
      this.batches.set(key, { mesh, items: list })
    }
    this.contact.count = count
    this.contact.instanceMatrix.needsUpdate = true
    if (this.contact.instanceColor) this.contact.instanceColor.needsUpdate = true
    this.shadowDirty = true
  }
  placeBody(id: string, kind: Creature, x: number, z: number, size: number, yaw: number) {
    let body = this.bodies.get(id)
    if (!body) {
      body = new Body(kind, this.colours)
      this.bodies.set(id, body)
      body.root.userData.id = id
      const spot = new T.Mesh(
        baseDisc,
        new T.MeshBasicMaterial({
          map: smudge,
          color: kind === 'ruan' ? '#219c7d' : '#bc7357',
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
    spot.scale.set(2.709 * size, 1, 2.335 * size)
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
    const ray = this.cast(x, y)
    const hits = ray.intersectObjects(
      water ? [this.ground.land, this.ground.sea] : [this.ground.land],
      false,
    )
    return hits[0] ? { x: hits[0].point.x, z: hits[0].point.z } : null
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
  flex(id: string, value: number, lean: number) {
    const o = this.overrides.get(id)
    if (!o) return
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
  press(x: number, y: number) {
    const ray = this.cast(x, y)
    let d = Infinity,
      hit: T.Vector3 | undefined,
      chosen: Body | undefined
    for (const b of this.bodies.values()) {
      if (!b.root.visible) continue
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
      chosen.down(hit)
      return chosen.type
    }
  }
  pull(x: number, y: number) {
    if (!this.pressed) return
    const delta = new T.Vector3(x - this.start.x, this.start.y - y, 0)
      .multiplyScalar(this.scaleScreen)
      .applyQuaternion(this.camera.quaternion)
    this.pressed.drag(delta)
  }
  release() {
    this.pressed?.release()
    this.pressed = null
  }
  private visibleInstances() {
    const { camera, frustum, pose, swap, bounds } = this
    frustum.setFromProjectionMatrix(
      this.projectionView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    // Keep visible instances at the front of the same buffers. Only upload
    // when an instance actually crosses the boundary. Picking uses the same order.
    for (const { mesh, items } of this.batches.values()) {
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
  shadow() {
    if (!this.shadowDirty) return
    this.shadowDirty = false
    const { renderer, scene, sun } = this
    const span = this.title ? 9 : 30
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
      mesh.visible = true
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
    const { renderer, scene, camera } = this
    renderer.info.reset()
    this.time += dt
    this.accumulator += dt
    while (this.accumulator >= step) {
      for (const b of this.bodies.values()) b.tick(this.title ? 0 : b.speed, this.reduced)
      this.accumulator -= step
    }
    this.colours.shared.uTime.value = this.time
    this.colours.shared.breeze.value = this.reduced ? 0 : 0.046 + 0.681 * this.colours.shared.roughSea.value
    for (const b of this.bodies.values()) b.update(this.time, this.reduced)
    this.positionCamera()
    this.shadow()
    this.visibleInstances()
    camera.layers.set(0)
    renderer.setRenderTarget(this.opaque)
    this.colours.shared.screen.value.set(this.opaque.width, this.opaque.height)
    renderer.render(scene, camera)
    this.bloom.filter(renderer, this.opaque.texture)
    renderer.setRenderTarget(null)
    camera.layers.enable(1)
    this.colours.shared.screen.value.set(this.canvas.width, this.canvas.height)
    renderer.render(scene, camera)
    this.bloom.composite(renderer)
  }
}
