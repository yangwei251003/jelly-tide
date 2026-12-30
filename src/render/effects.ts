import * as T from 'three'
import { clamp, lerp, pi, Spring, step, stream, tau, type Point } from '../core/math'
import type { Cue } from '../game/events'
import type { Stage } from './scene'
import { beanGeometry } from './sculpt'
import { Halos } from './glow'
import { moorings } from '../game/swimming'
import { exploring } from '../game/state'
import { nodes, tune } from '../data/world'
import type { World } from '../game/state'
import { floorAt } from '../game/navigation'
import { dark } from '../game/time'
import { Fronts } from './fronts'
import { AttackTraces } from './attacks'
const dotGeo = beanGeometry(1, 0, 8, 6)
const markerGeo = new T.RingGeometry(0.91, 1, 64).rotateX(-pi / 2)
const diskGeo = new T.CircleGeometry(1, 48).rotateX(-pi / 2)
const dashGeo = new T.PlaneGeometry(1, 1).rotateX(-pi / 2)
const white = '#fff7ce',
  aqua = '#8efff4',
  cherry = '#ff5477'
const strength: Partial<Record<Cue, number>> = {
  pickup: 2.78,
  build: 4.29,
  hurt: 4.48,
  hit: 4.12,
  dash: 2.56,
  bubble: 1.86,
  make: 2.3,
  chime: 3.12,
  friend: 2.53,
  wake: 2.94,
  warn: 1.96,
}
const coord = new T.Object3D(),
  col = new T.Color()
class Motes {
  p = new T.Vector3()
  v = new T.Vector3()
  life = 0
  max = 0
  tint = white
  size = 0
}
// Each frame writes a dense prefix. Empty or unused rain and spray slots
// need no upload, including the large pool kept in reserve during snowfall.
function activeRange(data: T.InstancedBufferAttribute | null, count: number) {
  if (!data || !count) return
  data.clearUpdateRanges()
  data.addUpdateRange(0, count * data.itemSize)
  data.needsUpdate = true
}
export class Effects {
  group = new T.Group()
  glow = new Halos(this.group)
  disks: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[] = []
  count = 0
  beads = new T.InstancedMesh(dotGeo, new T.MeshBasicMaterial(), 256)
  impacts = 0
  rings = new T.InstancedMesh(
    new T.RingGeometry(0.86, 1, 16).rotateX(-pi / 2),
    new T.MeshBasicMaterial({
      color: '#e0eef2',
      transparent: true,
      depthWrite: false,
      opacity: 0.235,
      side: T.FrontSide,
    }),
    556,
  )
  sparks = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({ color: '#daebef', transparent: true, depthWrite: false, opacity: 0.62 }),
    1112,
  )
  drops = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.55 }),
    556,
  )
  pool = Array.from({ length: 128 }, () => new Motes())
  rand = stream(616)
  springs = new Map<string, Spring>()
  private bubbles: { x: number; z: number; time: number; size: number }[] = Array.from(
    { length: 18 },
    () => ({ x: 0, z: 0, time: 1, size: 0 }),
  )
  private nextBubble = 0
  private waterPoint = new T.Vector3()
  private contact = [false, false]
  private splashTime = -1
  onStroke?: () => void
  spray(x: number, z: number, size: number) {
    if (this.view.reduced) return
    const m = this.bubbles[this.nextBubble++ % this.bubbles.length]
    m.x = x
    m.z = z
    m.time = 0
    m.size = size
    for (let i = 0; i < 6; i++) {
      const drop = this.pool[this.index++ % this.pool.length]
      const a = this.rand() * tau,
        k = size * (0.63 + this.rand() * 0.91)
      drop.p.set(x, this.view.ground.g.sea + 0.028, z)
      drop.v.set(Math.sin(a) * k, 0.56 + this.rand() * 1.23 * size, Math.cos(a) * k)
      drop.max = drop.life = 0.195 + this.rand() * 0.177
      drop.size = 0.014 + this.rand() * 0.026 * size
      drop.tint = i % 2 ? '#def8ed' : '#9de2df'
    }
  }
  index = 0
  fraction = 0
  weather = Array.from({ length: 556 }, () => [this.rand(), this.rand(), this.rand()])
  fronts = new Fronts(this.group)
  traces: AttackTraces
  constructor(public view: Stage) {
    this.traces = new AttackTraces(this.group, view)
    this.group.add(this.beads, this.drops, this.rings, this.sparks)
    for (const set of [this.drops, this.rings, this.sparks]) {
      set.layers.set(1)
      set.frustumCulled = false
      set.count = 0
      set.instanceMatrix.setUsage(T.DynamicDrawUsage)
    }
    this.beads.frustumCulled = this.drops.frustumCulled = false
    this.beads.count = this.drops.count = 0
    view.scene.add(this.group)
    view.dynamic.add(this.group)
  }
  reset() {
    this.traces.reset()
    this.index = 0
    this.contact.fill(false)
    for (const b of this.bubbles) b.time = 1
    this.springs.clear()
    this.count = this.beads.count = this.drops.count = 0
    for (const p of this.pool) p.life = 0
    for (const o of this.disks) o.visible = false
  }
  effect(cue: Cue, p: Point, id?: string, from?: Point) {
    const k = strength[cue] ?? 0.96
    if (id) {
      const b = this.view.bodies.get(id)
      if (b && from) {
        const x = from.x - p.x,
          z = from.z - p.z
        const a = Math.atan2(x, z) - b.root.rotation.y
        b.impact(k, [0.66 * Math.sin(a), 0.58, 0.66 * Math.cos(a)])
      } else if (b) b.impact(k)
      else {
        const s = this.springs.get(id) ?? new Spring(169, 13)
        s.hit(-k)
        this.springs.set(id, s)
      }
    }
    const y = this.view.groundAt?.(p.x, p.z) ?? this.view.ground.at(p.x, p.z)
    if (cue === 'hit' || cue === 'hurt') this.traces.hit(p, y + 0.76, from, cue === 'hurt')
    const n = Math.min(18, Math.ceil((this.view.reduced ? 0.78 : 3.4) * k))
    for (let i = 0; i < n; i++) {
      const mote = this.pool[this.index++ % this.pool.length]
      const a = this.rand() * tau,
        r = 0.58 + this.rand() * 1.78
      mote.p.set(p.x, y + 0.64, p.z)
      mote.v.set(Math.sin(a) * r, this.rand() * 2.71 + 1.07, Math.cos(a) * r)
      mote.max = mote.life = 0.32 + this.rand() * 0.48
      mote.size = 0.033 + 0.061 * this.rand()
      mote.tint = [
        white,
        cue === 'hit' || cue === 'hurt' ? cherry : cue === 'build' ? '#9afe89' : aqua,
        '#ffca54',
      ][i % 3]
    }
  }
  mark(
    p: Point,
    radius: number,
    c: string,
    alpha = 0.89,
    shape: 'ring' | 'fill' | 'line' = 'ring',
    angle = 0,
    depth = 1,
    alt?: number,
  ) {
    const i = this.count++
    let mesh = this.disks[i]
    if (!mesh) {
      mesh = new T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>(
        markerGeo,
        new T.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          depthTest: false,
          side: T.DoubleSide,
        }),
      )
      mesh.renderOrder = 4
      this.disks.push(mesh)
      this.group.add(mesh)
    }
    mesh.visible = true
    mesh.material.depthTest = alt !== undefined
    mesh.geometry = shape === 'fill' ? diskGeo : shape === 'line' ? dashGeo : markerGeo
    mesh.position.set(
      p.x,
      alt ??
        Math.max(this.view.ground.g.sea, this.view.groundAt?.(p.x, p.z) ?? this.view.ground.at(p.x, p.z)) +
          0.073,
      p.z,
    )
    mesh.scale.set(radius, 1, shape === 'line' ? depth : radius)
    mesh.rotation.y = angle
    mesh.material.opacity = alpha
    mesh.material.color.set(c)
  }
  bead(x: number, y: number, z: number, size: number, tint: string, scale = 1) {
    const i = this.beads.count
    if (i >= this.beads.instanceMatrix.count) return
    coord.position.set(x, y, z)
    coord.scale.set(size, size * scale, size)
    coord.rotation.set(0, 0, 0)
    coord.updateMatrix()
    this.beads.setMatrixAt(i, coord.matrix)
    this.beads.setColorAt(i, col.set(tint))
    this.beads.count++
  }
  update(w: World | null, dt: number) {
    const view = this.view,
      time = view.time
    this.count = 0
    this.glow.begin()
    this.traces.update(w, dt, view.reduced)
    this.fronts.update(w, view, dt)
    this.beads.count = 0
    for (const disk of this.disks) disk.visible = false
    this.fraction += dt
    while (this.fraction >= step) {
      this.fraction -= step
      for (const [id, s] of this.springs) {
        s.tick()
        if (Math.abs(s.velocity) + Math.abs(s.value) < 0.002) {
          view.flex(id, 0, 0)
          this.springs.delete(id)
        } else view.flex(id, s.value * (view.reduced ? 0.32 : 1), s.value * 0.24)
      }
      for (const m of this.pool) {
        if (m.life <= 0) continue
        m.p.addScaledVector(m.v, step)
        m.v.y -= 8 * step
        m.life -= step
      }
    }
    for (const m of this.pool)
      if (m.life > 0) this.bead(m.p.x, m.p.y, m.p.z, m.size * clamp((m.life / m.max) * 1.7), m.tint)
    const u = view.colours.shared,
      reduced = view.reduced
    if (view.fires.length > 4)
      view.fires.sort(
        (a, b) => a.position.distanceToSquared(view.focus) - b.position.distanceToSquared(view.focus),
      )
    u.fireCount.value = Math.min(4, view.fires.length)
    for (let j = 0; j < Math.min(12, view.fires.length); j++) {
      const { id, position: fire, scale } = view.fires[j]
      if (j < 4) u.firePos.value[j].copy(fire)
      const beat = time + Math.abs(fire.x * 0.31 + fire.z * 0.19)
      if (!this.springs.has(id))
        view.flex(
          id,
          reduced ? 0 : 0.028 * Math.sin(beat * 8.6),
          reduced ? 0 : 0.018 * Math.sin(beat * 3.5),
        )
      this.glow.add(
        fire.x,
        fire.y + 0.381 * scale,
        fire.z + 0.115,
        3.26 * scale,
        '#ff8e41',
        0.17 + 0.37 * u.firePower.value,
      )
      for (let i = 0; i < (reduced ? 2 : j < 4 ? 8 : 3); i++) {
        const life = (beat * 0.643 + i / 8) % 1
        this.bead(
          fire.x + 0.203 * Math.sin(i * 31 + beat * 2) * scale,
          fire.y + (0.12 + 1.187 * life) * scale,
          fire.z + 0.168 * Math.cos(i) * scale,
          0.052 * (1 - life) * scale,
          i % 3 ? '#ffcb4d' : '#fffacf',
          1.28,
        )
      }
    }
    this.drops.count = this.rings.count = this.sparks.count = 0
    if (w) {
      for (const b of w.bolts) {
        const h = Math.max(w.ground.sea, floorAt(w, b)) + 0.872
        if (b.foe) {
          const stone = ['tern', 'owl'].includes(w.enemies.find((o) => o.id === b.owner)?.kind ?? '')
          this.bead(b.x, h, b.z, stone ? 0.156 : 0.203, stone ? '#955235' : '#fc5332')
          this.bead(b.x - b.dx * 0.023, h + 0.031, b.z - b.dz * 0.023, 0.114, white)
          this.glow.add(b.x, h, b.z, 1.37, '#ff5b12', 0.46)
        }
        if (!reduced)
          for (let i = 1; i <= 4; i++)
            this.bead(
              b.x - b.dx * i * 0.018,
              h,
              b.z - b.dz * i * 0.018,
              0.077 - i * 0.014,
              b.foe ? '#ffae5c' : '#b7f2e5',
            )
      }
      const cave = w.mode === 'survival' && view.colours.shared.cave.value > 0.43
      const rain = !cave && (w.weather === 1 || w.weather === 3),
        frost = !cave && w.weather === 2
      const roaming = exploring(w)
      const body = view.bodies.get('player')
      if (roaming && body?.ranger && body.root.visible && !w.ending) {
        const rig = body.ranger
        for (const [i, leg] of rig.legs.entries()) {
          if (rig.depth < 0.025 || rig.move < 0.41 || u.keel.value.w > 0.01) {
            this.contact[i] = false
            continue
          }
          const swimming = rig.water > 0.56
          const point = (swimming ? leg.hand : leg.ankle).getWorldPosition(this.waterPoint)
          const wet = point.y < w.ground.sea + 0.023
          if (wet && !this.contact[i] && view.ground.at(point.x, point.z) < w.ground.sea) {
            this.spray(point.x, point.z, swimming ? 0.86 : 0.59)
            if (time - this.splashTime > 0.373) {
              this.splashTime = time
              this.onStroke?.()
            }
          }
          this.contact[i] = wet
        }
      }
      for (const b of this.bubbles) {
        if (b.time >= 1) continue
        b.time = Math.min(1, b.time + dt * 1.39)
        this.mark(
          b,
          0.122 + b.size * 0.49 * Math.sqrt(b.time),
          '#e3fffd',
          0.59 * (1 - b.time),
          'ring',
          0,
          1,
          w.ground.sea + 0.027,
        )
      }
      if (roaming)
        for (const b of moorings(w)) {
          const a = b.p.x * 0.43 + b.p.z + time * 1.97
          const id = `swim-${b.id}`
          const cold = view.overrides.get(id)?.item.kind === 'buoy-locked'
          if (!reduced) {
            view.lift(id, w.ground.sea + 0.052 * Math.sin(a))
            view.flex(id, 0, 0.073 * Math.cos(a))
          }
          if (!cold)
            this.glow.add(
              b.p.x,
              w.ground.sea + 0.65,
              b.p.z,
              1.12,
              '#f9cc66',
              reduced ? 0.32 : 0.42 + 0.1 * Math.sin(a),
            )
        }
      for (const o of w.objects) {
        const meta = nodes[o.kind],
          bench = o.kind === 'bench'
        if (roaming && (bench || (meta && o.stock > 0)) && Math.abs(o.x - w.player.x) < 4) {
          const d = Math.hypot(o.x - w.player.x, o.z - w.player.z)
          const radius = meta?.marine ? (w.player.tools.goggles ? 1.45 : 0.93) : tune.reach
          const proximity = clamp((radius + 1.34 - d) / 1.34)
          if (proximity > 0) {
            const y = Math.max(w.ground.sea + 0.06, view.ground.at(o.x, o.z))
            const t = reduced ? 0 : time * 3.17 + o.z
            const hue = bench ? '#ffca68' : meta?.marine ? '#94fff3' : '#ffe88c'
            const size = bench ? 1.04 : 0.28 + meta.radius
            const amount = proximity * (0.78 + 0.22 * Math.sin(t))
            this.glow.add(o.x, y + (bench ? 0.81 : 0.33), o.z, size * 2.16, hue, amount * 0.41)
            this.mark(o, size * (1 + 0.045 * Math.sin(t)), hue, amount * 0.74, 'ring', 0, 1, y + 0.076)
            for (let i = 0; i < 3; i++) {
              const a = t * 0.73 + (i * tau) / 3
              const h = (1 + Math.sin(t + i * 2)) * 0.3
              this.bead(
                o.x + Math.sin(a) * size * 0.89,
                y + 0.23 + h + (bench ? 0.57 : 0.06),
                o.z + Math.cos(a) * size * 0.89,
                0.037 * amount,
                hue,
                1.84,
              )
            }
          }
        }
        if (o.kind === 'crystal' && o.stock) {
          const y = view.ground.at(o.x, o.z) + 1.28 * o.scale
          this.glow.add(o.x, y, o.z + 0.12, 3 * o.scale, '#97dbff', cave ? 0.29 : 0.079)
          if (cave && !reduced) {
            for (let i = 0; i < 4; i++) {
              const phase = (time * 0.273 + i * 0.25 + Math.abs(o.x)) % 1
              const a = phase * 4.56 + o.z
              this.bead(
                o.x + Math.sin(a) * 0.714,
                y - 0.5 + phase * 1.678,
                o.z + Math.cos(a) * 0.714,
                0.039 * Math.sin(phase * pi),
                i % 2 ? '#c7f9ff' : '#f7b6ff',
              )
            }
          }
        }
        if (o.kind === 'signal' && o.level > 1) {
          this.glow.add(o.x, view.ground.at(o.x, o.z) + 3.04 * o.scale, o.z, 4.71, '#fff288', 0.314)
        }
      }
      if (w.player.tools.lamp && w.mode === 'survival') {
        const p = w.player
        this.glow.add(
          p.x,
          floorAt(w, p) + 1.23,
          p.z + 0.184,
          3.88,
          '#fff3a0',
          view.colours.shared.lampPower.value * 0.21,
        )
      }
      if (rain || frost) {
        const count = Math.floor(
          (view.quality === 'high' ? 515 : view.quality === 'medium' ? 314 : 175) * (reduced ? 0.35 : 1),
        )
        const storm = w.weather === 3
        const spread = Math.max(18, view.zoom * 1.83)
        const velocity = storm ? 1.21 : 1
        const drift = storm ? 4.47 + Math.sin(time * 1.35) * 0.31 : rain ? 1.77 : 1.035
        const pitch = view.pitch,
          scale = clamp(view.scaleScreen, 0.008, 0.16)
        const height = 10.5
        // A sample spends its last fifth at the point of impact, spreading a ring and
        // breaking into two short ballistic arcs. All samples share three draw calls.
        for (let i = 0; i < count; i++) {
          const [a, b, c] = this.weather[i],
            life = (c + time * (rain ? 0.96 : 0.166) * velocity) % 1
          const rainTime = rain ? 0.795 : 1
          const endX = view.focus.x + (a - 0.5) * spread + 0.45 * drift
          const z = view.focus.z + ((b - 0.5) * spread) / Math.max(0.69, Math.sin(pitch))
          const wet = view.ground.at(endX, z),
            level = Math.max(w.ground.sea, wet)
          if (life < rainTime) {
            const f = life / rainTime
            const x = endX - drift * (1 - f) + (frost ? 0.26 * Math.sin(time * 2.6 + i) : 0)
            const y = level + (1 - f) * height
            if (y < view.ground.at(x, z)) continue
            coord.position.set(x, y, z)
            const r = rain
              ? Math.min(0.044, 0.006 + scale * 0.36) * (0.75 + a * 0.6)
              : Math.min(0.085, 0.029 + scale * 0.46) * (0.68 + c * 0.8)
            coord.scale.set(
              r,
              rain ? Math.min(0.44, (storm ? 0.217 : 0.138) + scale * 1.47) * (0.84 + c * 0.34) : r,
              r,
            )
            coord.rotation.set(0, 0, rain ? Math.atan(drift / height) : 0)
            coord.updateMatrix()
            this.drops.setMatrixAt(this.drops.count++, coord.matrix)
          } else if (rain && view.zoom < 62) {
            const f = (life - rainTime) / (1 - rainTime),
              water = level > wet
            const radius = (0.018 + 0.147 * f) * (storm ? 1.13 : 1) * (water ? 1.32 : 0.83)
            coord.position.set(endX, level + 0.026, z)
            coord.scale.setScalar(radius)
            const dx = water ? 0 : view.ground.at(endX + 0.11, z) - view.ground.at(endX - 0.11, z)
            const dz = water ? 0 : view.ground.at(endX, z + 0.11) - view.ground.at(endX, z - 0.11)
            coord.rotation.set(-Math.atan(dz / 0.22), 0, Math.atan(dx / 0.22), 'ZXY')
            coord.updateMatrix()
            this.rings.setMatrixAt(this.rings.count++, coord.matrix)
            if (!reduced && f < 0.9) {
              const size = Math.min(0.037, 0.013 + scale * 0.425) * (1 - f * f)
              const theta = c * 19
              coord.scale.set(size, size * 1.7, size)
              for (let j = 0; j < 2; j++) {
                const arc = j ? 1 : -1,
                  d = arc * f * 0.21
                coord.position.set(
                  endX + d * Math.sin(theta),
                  level + 0.022 + f * (1 - f) * (0.36 + 0.31 * b) * (j ? 0.84 : 1),
                  z + d * Math.cos(theta),
                )
                coord.rotation.set(0.2, theta, -arc * 0.55)
                coord.updateMatrix()
                this.sparks.setMatrixAt(this.sparks.count++, coord.matrix)
              }
            }
          }
        }
        this.impacts += this.rings.count
        this.drops.material.opacity = storm ? 0.6 : 0.49
        this.drops.material.color.set(rain ? '#d0e7ef' : '#f6fdff')
        for (const layer of [this.drops, this.rings, this.sparks])
          activeRange(layer.instanceMatrix, layer.count)
      }
      if (dark(w) && !reduced && !rain && !frost) {
        for (let i = 0; i < 28; i++) {
          const [a, b, c] = this.weather[i]
          const x = (a - 0.5) * 32 + Math.cos(time * 0.36 + i),
            z = (b - 0.5) * 29 + 3
          this.bead(
            x,
            view.ground.at(x, z) + 1 + c + Math.cos(i + time) * 0.26,
            z,
            0.032 + 0.015 * Math.sin(time * 2 + i),
            '#fff287',
          )
        }
      }
    }
  }
  // Routes and signal flares append to the weather and camp particles.
  // Upload the final count before the first render pass, including those
  // late additions even on a frame with no ambient particles.
  commitBeads() {
    activeRange(this.beads.instanceMatrix, this.beads.count)
    activeRange(this.beads.instanceColor, this.beads.count)
  }
}
const lightDir = new T.Vector3()
export function illumination(view: Stage, w: World, minutes: number, dimmer: number) {
  const u = view.colours.shared
  const t = (minutes / 1440) * tau - pi / 2,
    alt = Math.sin(t)
  const day = clamp((alt + 0.23) * 2.28)
  const dusk = (1 - clamp(Math.abs(alt - 0.093) * 3.55)) * (1 - dimmer)
  const dawn = minutes < 720 ? dusk : 0
  lightDir.set(-0.885 * Math.cos(t), 0.82 + 0.39 * day, -0.45 - 0.083 * alt).normalize()
  if (lightDir.distanceToSquared(u.sunDir.value) > 0.00043) {
    u.sunDir.value.copy(lightDir)
    view.shadowDirty = true
  }
  const shade = w.weather === 3 ? 0.62 : w.weather === 1 ? 0.828 : w.weather === 2 ? 0.93 : 1
  const bright = day * (1 - dimmer)
  const preset = w.mode === 'creative' ? w.editor.sky : 0
  const warm = preset === 1 ? 0.19 : 0,
    cool = preset === 3 ? 0.18 : 0
  const a = lerp(0.235, 1, bright)
  const rain = w.weather === 3 ? 0.24 : w.weather === 1 ? 0.12 : 0
  u.lightTint.value.setRGB(
    (a + warm + dusk * 0.4 - cool) * shade,
    (a - dusk * 0.36 + dawn * 0.15) * shade,
    (a + 0.37 * (1 - bright) - dusk * 0.58 + dawn * 0.34 + cool) * shade,
  )
  u.skyTint.value.setRGB(
    0.183 + 0.805 * bright + warm - rain * 0.36,
    0.318 + 0.69 * bright + (preset === 2 ? 0.166 : 0) - rain * 0.43,
    0.66 + 0.32 * bright + cool - dusk * 0.24,
  )
  if (w.weather === 2) {
    u.skyTint.value.g += 0.111
    u.skyTint.value.b += 0.21
    u.lightTint.value.r *= 0.77
  }
  if (w.weather === 3) {
    u.skyTint.value.r *= 0.59
    u.skyTint.value.g *= 0.742
    u.skyTint.value.b *= 0.91
    u.lightTint.value.r *= 0.68
    u.lightTint.value.g *= 0.81
  }
  if (preset === 3) u.lightTint.value.g *= 0.83
  // Cool work light on the model table. It fades towards daylight and
  // disappears completely when walking, including in invincible exploration.
  if (!exploring(w)) {
    const edge = (1 - bright) * (0.55 + 0.45 * clamp((view.zoom - 14) / 26)) * (1 + rain * 1.7)
    u.lightTint.value.r += edge * 0.186
    u.lightTint.value.g += edge * 0.19
    u.lightTint.value.b += edge * 0.128
    u.skyTint.value.r += edge * 0.071
    u.skyTint.value.g += edge * 0.085
    u.skyTint.value.b += edge * 0.05
  }
  const caution = w.mode === 'survival' && minutes > 1075 && w.forecast >= 2
  u.cave.value = dimmer
  u.settingSun.value = dusk * (minutes < 720 ? 0.74 : 1)
  u.mist.value = (w.weather === 2 ? 0.278 : 0.046) + rain + (caution ? 0.085 : 0) + dimmer * 0.136
  u.haze.value.set(
    dimmer > 0.32
      ? '#241e53'
      : w.weather === 2
        ? '#e1ebff'
        : bright < 0.36
          ? '#425785'
          : w.weather === 3
            ? '#708bb3'
            : dawn > 0.38
              ? '#ffddd2'
              : dusk > 0.38
                ? '#ffb284'
                : '#a9dff6',
  )
  u.roughSea.value = rain * 5
  u.darkness.value = 1 - bright
  u.firePower.value = (1 - bright) * (0.891 + 0.096 * Math.sin(view.time * 6)) + 0.06
}
