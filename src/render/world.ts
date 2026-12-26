import * as T from 'three'
import { clamp, dist, lerp, point, pi, type Point } from '../core/math'
import { biome } from '../game/time'
import { surfaceY } from '../game/elastic'
import { charts, site } from '../data/charts'
import { targetId, missionAt } from '../game/voyage'
import { weaponStats } from '../data/catalog'
import { nodes, tune } from '../data/world'
import type { Game } from '../game/game'
import { crossings, floorAt } from '../game/navigation'
import { baseY, bridgePose, isBrush, type Editor } from '../game/editor'
import { type Placed, type World, minute, exploring, activeFriends } from '../game/state'
import { groundY } from '../game/terrain'
import { islandFrame, islandYaw, islandPitch } from './framing'
import type { Stage, ModelPoint } from './scene'
import { shape, types, type Creature } from './critters'
import { asset } from './props'
import { detailShore } from './strand'
import { Effects, illumination } from './effects'
import { Finale } from './finale'

export const companion = (kind: string): kind is Creature => types.includes(kind as Creature)
const spiritSize = (id: string) => (id === 'tuan' ? 0.69 : 0.819)
export interface Preview {
  item: Placed
  error: string
}
export class WorldView {
  fx: Effects
  ending: Finale
  game: Game | null = null
  tool?: T.Mesh
  lastTool = ''
  brushPoint: Point | null = null
  preview: Preview | null = null
  overview = false
  cinematic = 0
  fade = 0
  chase = new T.Vector3()
  hour = 0
  lastGround = -1
  private active = new Set<string>()
  constructor(public stage: Stage) {
    this.fx = new Effects(stage)
    this.ending = new Finale(stage)
  }
  start(g: Game) {
    const { w } = g,
      s = this.stage
    this.game = g
    this.overview = false
    this.cinematic = 0
    this.fx.reset()
    this.lastTool = ''
    this.tool?.removeFromParent()
    this.tool = undefined
    for (const key of s.bodies.keys()) s.removeBody(key)
    s.fly = 0
    s.changeGround(w.ground)
    s.groundAt = (x, z) => (exploring(w) ? floorAt(w, { x, z }) : surfaceY(w.ground, x, z))
    this.hour = minute(w)
    this.fade = 0
    this.sync()
    if (!exploring(w)) {
      this.fitIsland()
    } else {
      s.focus.set(w.player.x, floorAt(w, w.player) + 0.6, w.player.z)
      s.zoom = s.width / s.height < 0.83 ? 18.5 : 11.6
      s.yaw = 0.113
      s.pitch = 0.713
    }
    this.animate(g, 1, 0)
    s.positionCamera()
  }
  menu() {
    this.game = null
    this.fx.reset()
    this.ending.hide()
    this.preview = null
    this.brushPoint = null
    this.stage.menu()
  }
  sync() {
    if (!this.game) return
    const w = this.game.w,
      stage = this.stage
    this.lastGround = w.ground.revision
    stage.ground.update()
    const list: ModelPoint[] = []
    this.active.clear()
    for (const o of w.objects) {
      if (companion(o.kind)) {
        this.active.add(o.id)
        stage.placeBody(o.id, o.kind, o.x, o.z, o.scale, o.angle)
        continue
      }
      const m: ModelPoint = { ...o, fixedY: baseY(w, o) }
      if (w.mode === 'survival' && nodes[o.kind] && !o.stock) m.scale *= 0.52
      if (w.mode === 'creative' && o.kind === 'bridge') Object.assign(m, bridgePose(w, o))
      if (o.id.startsWith('chime')) m.level = Number(o.id.slice(-1))
      if (o.id.startsWith('lock') && w.gates[Number(o.id.at(-1))]) {
        if (o.kind === 'arch') m.level = 2
        else continue
      }
      list.push(m)
    }
    for (let i = 0; i < 3; i++)
      if (!w.atlas.current && w.gates[i]) {
        const [a, b] = crossings[i],
          g = w.ground
        const ya = groundY(g, a.x, a.z),
          yb = groundY(g, b.x, b.z)
        const span = dist(a, b)
        list.push({
          id: `span${i}`,
          kind: 'bridge',
          angle: Math.atan2(b.x - a.x, b.z - a.z),
          x: (a.x + b.x) / 2,
          z: (a.z + b.z) / 2,
          scale: 1,
          level: 1,
          pitch: -Math.atan2(yb - ya, span),
          stretch: Math.hypot(span, yb - ya) / 5.06,
          fixedY: (ya + yb) * 0.5 + 0.137,
        })
      }
    if (exploring(w)) {
      detailShore(list, w.ground, charts[w.atlas.current].coast, w.seed + w.atlas.current * 709)
      this.active.add('player')
      for (const b of [...activeFriends(w), ...w.enemies]) this.active.add(b.id)
    }
    for (const id of stage.bodies.keys()) if (!this.active.has(id)) stage.removeBody(id)
    stage.setModels(list)
  }
  // A brush changes support heights, never the membership of model batches.
  // Creation, deletion, rotation and loading still go through the full sync.
  private resettle(w: World) {
    const s = this.stage
    s.ground.update()
    this.lastGround = w.ground.revision
    for (const o of w.objects) {
      if (companion(o.kind)) {
        s.placeBody(o.id, o.kind, o.x, o.z, o.scale, o.angle)
        continue
      }
      if (o.kind === 'bridge') {
        const pose = bridgePose(w, o)
        s.lift(o.id, pose.fixedY, pose.pitch, pose.stretch)
      } else s.lift(o.id, baseY(w, o))
    }
    s.shadowDirty = true
  }
  private fitted?: { x: number; z: number; span: number }
  fitIsland() {
    const w = this.game?.w,
      s = this.stage
    if (!w || exploring(w) || s.title) return
    const view = islandFrame(w.ground, s.width / s.height)
    this.fitted = view
    s.focus.set(view.x, 0.81, view.z)
    s.fly = 0
    s.zoom = view.span
    s.yaw = islandYaw
    s.pitch = islandPitch
    s.positionCamera()
  }
  reframeIfCentered() {
    const s = this.stage,
      fit = this.fitted
    if (
      fit &&
      fit.span === s.zoom &&
      s.yaw === islandYaw &&
      s.pitch === islandPitch &&
      s.focus.x === fit.x &&
      s.focus.z === fit.z &&
      !s.fly
    )
      this.fitIsland()
  }
  zoomBy(factor: number) {
    const s = this.stage
    if (s.title) return
    if (this.game && exploring(this.game.w))
      s.zoom = clamp(s.zoom * factor, 5.45, Math.max(40, (51 * s.height) / s.width))
    else s.zoom = clamp(s.zoom * factor, 4, Math.max(76, (79 * s.height) / s.width))
  }
  pan(dx: number, dz: number, fly = 0) {
    const s = this.stage,
      d = s.unrotate(dx, dz)
    s.focus.x = clamp(s.focus.x + d.x, -27.2, 27.2)
    s.focus.z = clamp(s.focus.z + d.z, -27.2, 27.2)
    s.fly = clamp(s.fly + fly, -4, 16)
  }
  highlight(p: Point, r: number, good: boolean) {
    this.fx.mark(p, r, good ? '#effff6' : '#ff3263', 0.93)
    this.fx.mark(p, r, good ? '#1ee6ab' : '#f94d76', 0.144, 'fill')
  }
  private animate(game: Game, alpha: number, dt: number) {
    const s = this.stage,
      w = game.w,
      p = w.player,
      U = s.colours.shared
    const creative = !exploring(w)
    const t = minute(w),
      diff = ((t - this.hour + 2160) % 1440) - 720
    this.hour = (this.hour + (s.reduced || Math.abs(diff) < 3 ? diff : diff * clamp(dt * 5)) + 1440) % 1440
    this.fade = lerp(this.fade, !creative && biome(w) === 4 ? 0.872 : 0, s.reduced ? 1 : clamp(dt * 3.6))
    illumination(s, w, this.hour, this.fade)
    if (creative) {
      for (const o of w.objects) {
        if (!companion(o.kind)) continue
        const b = s.bodies.get(o.id)
        if (!b) continue
        const active = w.editor.active && !s.reduced
        const phase = s.time * 0.78 + o.z
        b.root.rotation.y = o.angle + (active ? Math.sin(phase) * 0.52 : 0)
        b.root.position.y = baseY(w, o) + 0.025 + (active ? Math.max(0, Math.cos(phase * 3)) * 0.064 : 0)
        b.speed = active ? 0.4 : 0
      }
      U.lampPower.value = 0
      return
    }
    const x = lerp(game.prev.x, p.x, alpha),
      z = lerp(game.prev.z, p.z, alpha)
    const hero = s.placeBody('player', 'ruan', x, z, 1.056, p.facing)
    hero.speed = game.speed
    const rig = hero.ranger!
    rig.aim = Number(p.weapon !== 'hand')
    rig.crouch = p.dodge > 0 ? Math.sin((pi * p.dodge) / tune.dodgeTime) : 0
    for (const [i, leg] of rig.legs.entries()) {
      const foot = leg.ankle.getWorldPosition(new T.Vector3())
      const y = floorAt(w, { x: foot.x, z: foot.z }) - hero.root.position.y
      rig.footHeights[i] += clamp(dt * 18) * (clamp(y, -0.107, 0.19) - rig.footHeights[i])
    }
    hero.root.rotation.x = rig.crouch * 0.202
    hero.root.position.y += p.dodge > 0 ? 0.29 * Math.sin((p.dodge / tune.dodgeTime) * pi) : 0
    if (this.lastTool !== p.weapon) {
      this.tool?.removeFromParent()
      this.lastTool = p.weapon
      this.tool = undefined
      if (p.weapon !== 'hand') {
        this.tool = new T.Mesh(asset(p.weapon), s.staticMat)
        this.tool.layers.set(1)
        rig.legs[1].hand.add(this.tool)
      }
    }
    if (this.tool) {
      const g = weaponStats[p.weapon]
      const wind = p.attack / g.windup
      const swing = p.cool > 0 && p.attack <= 0 ? clamp((p.cool - (g.cd - g.windup - 0.237)) / 0.237) : 0
      rig.windup = wind
      rig.swing = swing
      this.tool.position.set(0, 0, 0)
      this.tool.rotation.set(
        (p.weapon === 'bow' ? 1.37 : p.weapon === 'spear' ? 2.89 : 1.89) - wind * 0.43 + swing * 0.51,
        0.303 - 0.431 * swing,
        0.09,
      )
    }
    const h = floorAt(w, p)
    U.lampPos.value.set(x, h + 1, z)
    U.lampPower.value = p.tools.lamp ? Math.max(this.fade, U.darkness.value) * 0.847 : 0
    for (const f of activeFriends(w)) {
      const id = f.id as Creature,
        following = w.follower === id
      const active = following && dist(f, p) > 1.38
      const b = s.placeBody(
        id,
        id,
        f.x,
        f.z,
        spiritSize(id),
        active ? f.facing : s.yaw + 0.26 * Math.sin(s.time * 0.93 + f.z),
      )
      b.speed = active ? 3.42 : 0
      if (!s.reduced && dist(f, p) < 2.4 && f.requestAt <= w.clock)
        b.root.position.y += Math.max(0, Math.sin(s.time * 4.8)) ** 3 * 0.123
    }
    U.heroClear.value.set(x, hero.root.position.y + 0.586, z, w.ending || this.preview ? 0 : 1.043)
    U.rivalClear.value.w = 0
    let closest = 5.68
    for (const e of w.enemies) {
      const size = e.kind === 'warden' ? 1.189 : e.kind === 'crab' ? 0.77 : 0.908
      const b = s.placeBody(e.id, e.kind as Creature, e.x, e.z, size, e.facing)
      b.root.visible = e.hp > 0
      const spot = s.bodySpots.get(e.id)
      if (spot) spot.visible = b.root.visible
      if (!b.root.visible) continue
      if (e.kind === 'puff')
        b.root.position.y += 0.582 + (s.reduced ? 0 : 0.153 * Math.sin(e.z + s.time * 2.321))
      const d = dist(e, p)
      if (d < closest) {
        closest = d
        U.rivalClear.value.set(e.x, b.root.position.y + size * 0.64, e.z, size * 1.21)
      }
      b.speed = e.intent === 'chase' || e.intent === 'rush' || e.intent === 'return' ? 2.81 : 0
      b.squish.target = e.intent === 'aim' ? -0.218 : e.intent === 'rush' ? 0.184 : 0
      b.root.rotation.x = e.intent === 'aim' ? 0.244 : 0
    }
    if (this.preview) {
      this.chase.set(0, 0.82, 10)
    } else if (this.overview) {
      this.chase.set(0, 0.72, -2)
    } else {
      const start = Math.max(17, (12 * s.height) / s.width)
      const y = clamp((s.zoom - start) / (Math.max(40, (51 * s.height) / s.width) - start))
      this.chase.set(lerp(p.x, 0, y), lerp(h + 0.697, 0.83, y), lerp(p.z, -2, y))
    }
    if (w.ending) {
      const boat = w.ending === 'boat'
      this.cinematic += dt
      const k = clamp(this.cinematic / 4)
      const focus = boat ? { x: -2.264, z: 17.62 } : { x: 0, z: -19.778 }
      const ship = s.overrides.get('wreck')
      if (boat && ship) {
        const pose = new T.Object3D()
        pose.position.set(focus.x - 4.16 * k, 0.09 + 0.045 * Math.sin(s.time * 3), focus.z + 6.46 * k)
        pose.rotation.y = -0.61
        pose.updateMatrix()
        ship.mesh.setMatrixAt(ship.index, pose.matrix)
        ship.mesh.instanceMatrix.needsUpdate = true
        this.chase.copy(pose.position)
        hero.root.position.copy(pose.position).add(new T.Vector3(-0.206, 0.78, 0.556))
        hero.root.scale.setScalar(0.579)
        hero.root.rotation.y = s.yaw
        const disc = s.bodySpots.get('player')
        if (disc) disc.visible = false
      } else {
        this.chase.set(focus.x, 5.04, focus.z)
      }
      if (this.tool) this.tool.visible = false
      const mobile = s.width / s.height < 0.82
      this.chase.x -= mobile ? 0 : 1.896
      this.chase.z += mobile ? 3.57 : 0.046
    } else this.cinematic = 0
    const factor = clamp(1 - Math.exp(-dt * (s.reduced ? 27 : 9)))
    s.focus.lerp(this.chase, s.reduced && !w.ending ? 1 : factor)
  }
  private finale(w: World) {
    const { fx } = this
    if (w.ending === 'signal') this.ending.signal(w, fx, this.cinematic)
    else {
      this.ending.hide()
      if (w.ending === 'boat') this.ending.boat(fx, this.cinematic)
      else if (this.tool) this.tool.visible = true
    }
  }
  draw(dt: number, alpha: number, editor?: Editor | null) {
    const s = this.stage,
      w = this.game?.w
    const wave = editor?.advance(dt, s.reduced)
    if (w && (w.ground.revision !== this.lastGround || wave)) {
      if (editor && !exploring(w) && (w.atlas.current || !w.gates.some(Boolean))) this.resettle(w)
      else this.sync()
    }
    if (this.game) this.animate(this.game, alpha, dt)
    this.fx.update(w ?? null, dt)
    if (w && this.game) {
      if (this.preview) {
        const o = this.preview.item
        const base = companion(o.kind) ? shape(o.kind)[0] : asset(o.kind, o.level)
        s.ghost(base, o, baseY(w, o), o.angle, o.scale, !this.preview.error)
        if (s.preview && o.kind === 'bridge') {
          const pose = bridgePose(w, o)
          s.preview.rotation.set(pose.pitch, o.angle, 0, 'YXZ')
          s.preview.scale.z *= pose.stretch
        }
        this.highlight(o, Math.max(0.55, o.scale * 0.91), !this.preview.error)
        if (!editor) {
          this.fx.mark({ x: 0, z: 10 }, tune.safe + 0.06, '#fff5b1', 0.49, 'ring', 0, 1, 0.873)
          for (let i = -6; i <= 6; i++) {
            const len = Math.sqrt(tune.safe * tune.safe - i * i) * 2
            this.fx.mark({ x: i, z: 10 }, 0.022, '#fffcee', 0.35, 'line', 0, len, 0.854)
            this.fx.mark({ x: 0, z: 10 + i }, 0.022, '#fffcee', 0.35, 'line', pi / 2, len, 0.854)
          }
        }
      } else s.removePreview()
      if (editor && isBrush(editor.tool) && this.brushPoint)
        this.highlight(this.brushPoint, editor.size, true)
      if (editor?.current && !this.preview)
        this.fx.mark(editor.current, editor.current.scale * 0.96, '#fff793', 0.89)
      if (w.atlas.current && exploring(w)) {
        const c = charts[w.atlas.current]
        const target = missionAt(w, targetId(w))
        if (target) this.fx.mark(target, 0.99, '#ffd380', 0.88)
        for (const [i, r] of c.danger) {
          const at = site(c, i)
          if (dist(at, w.player) > s.zoom + r) continue
          this.fx.mark(at, r, '#c87136', 0.115, 'fill')
          this.fx.mark(at, r, '#ffc490', 0.46)
        }
      }
      const path = this.game.path
      for (let i = 1; i < path.length; i += 3) {
        const p = path[i]
        this.fx.bead(p.x, floorAt(w, p) + 0.119, p.z, 0.071, '#ffffc2')
      }
      if (path.length) this.fx.mark(path[path.length - 1], 0.412, '#fff4ab')
      this.finale(w)
    }
    s.draw(dt)
  }
}
export const noPoint = () => point(0, 0)
