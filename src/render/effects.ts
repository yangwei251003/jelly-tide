import * as T from 'three'
import { clamp, lerp, pi, Spring, step, stream, tau, type Point } from '../core/math'
import type { Cue } from '../game/events'
import type { Stage } from './scene'
import { beanGeometry } from './sculpt'
import { Halos } from './glow'
import { enemies } from '../data/world'
import type { World } from '../game/state'
import { floorAt } from '../game/navigation'
import { dark } from '../game/time'
import { forward } from '../game/combat'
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
export class Effects {
  group = new T.Group()
  glow = new Halos(this.group)
  disks: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>[] = []
  count = 0
  beads = new T.InstancedMesh(dotGeo, new T.MeshBasicMaterial(), 256)
  drops = new T.InstancedMesh(
    dotGeo,
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.55 }),
    556,
  )
  pool = Array.from({ length: 128 }, () => new Motes())
  rand = stream(616)
  springs = new Map<string, Spring>()
  index = 0
  fraction = 0
  weather = Array.from({ length: 556 }, () => [this.rand(), this.rand(), this.rand()])
  constructor(public view: Stage) {
    this.group.add(this.beads, this.drops)
    this.beads.frustumCulled = this.drops.frustumCulled = false
    this.beads.count = this.drops.count = 0
    view.scene.add(this.group)
    view.dynamic.add(this.group)
  }
  reset() {
    this.index = 0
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
    this.drops.count = 0
    if (w) {
      for (const b of w.bolts) {
        const h = Math.max(0.33, floorAt(w, b)) + 0.84
        this.bead(b.x, h, b.z, b.foe ? 0.208 : 0.158, b.foe ? '#ff4177' : '#abfffd')
        this.bead(b.x - b.dx * 0.015, h, b.z - b.dz * 0.015, 0.085, white)
      }
      for (const o of w.enemies) {
        if (o.intent !== 'aim') continue
        const data = enemies[o.kind],
          t = 1 - clamp(o.timer / data.lead)
        const shot = o.kind === 'puff' || (o.kind === 'warden' && o.pattern % 2 === 0)
        if (o.kind === 'thorn' || shot) {
          const len = shot ? 7.5 : 4.5,
            vec = forward(o.facing)
          const centre = { x: o.x + vec.x * len * 0.5, z: o.z + vec.z * len * 0.5 }
          this.mark(
            centre,
            shot ? 0.184 : 0.86,
            cherry,
            0.24 + t * 0.398,
            'line',
            o.facing,
            len,
            floorAt(w, o) + 0.134,
          )
          this.mark(o.aim, 0.54, cherry, 0.92, 'ring', 0, 1, floorAt(w, o.aim) + 0.134)
        } else {
          this.mark(o, data.reach, cherry, 0.78, 'ring', 0, 1, floorAt(w, o) + 0.145)
          this.mark(
            o,
            data.reach * (0.1 + 0.9 * t),
            cherry,
            0.143 + 0.17 * t,
            'fill',
            0,
            1,
            floorAt(w, o) + 0.129,
          )
        }
      }
      const cave = w.mode === 'survival' && view.colours.shared.cave.value > 0.43
      const rain = !cave && (w.weather === 1 || w.weather === 3),
        frost = !cave && w.weather === 2
      for (const o of w.objects) {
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
        const spread = Math.max(20, view.zoom * 1.92),
          v = storm ? 1.16 : 1
        const drift = storm ? 6.33 + Math.sin(time * 1.35) * 0.89 : rain ? 2.13 : 1.735
        for (let i = 0; i < count; i++) {
          const [a, b, c] = this.weather[i],
            life = (c + time * (rain ? 0.957 : 0.167) * v) % 1
          const x = view.focus.x + (a - 0.5) * spread + (life - 0.5) * drift
          const z = view.focus.z + (b - 0.5) * spread
          coord.position.set(x, 11 - 11 * life, z)
          const r = rain ? Math.min(0.049, 0.016 + view.scaleScreen * 0.36) : 0.043 * (c + 0.4)
          coord.scale.set(r, rain ? (storm ? 0.36 : 0.23) + view.scaleScreen * 2.4 : r, r)
          coord.rotation.set(0, 0, rain ? Math.atan(drift / 11) : 0)
          coord.updateMatrix()
          this.drops.setMatrixAt(i, coord.matrix)
        }
        this.drops.count = count
        this.drops.material.opacity = storm ? 0.73 : 0.55
        this.drops.material.color.set(rain ? '#cdf3ff' : '#ffffff')
        this.drops.instanceMatrix.needsUpdate = true
      }
      if (dark(w) && !reduced) {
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
    this.beads.instanceMatrix.needsUpdate = true
    if (this.beads.instanceColor) this.beads.instanceColor.needsUpdate = true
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
  const caution = w.mode === 'survival' && minutes > 1075 && w.forecast >= 2
  u.cave.value = dimmer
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
