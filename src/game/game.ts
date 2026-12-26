import { clamp, step, dist, point, FixedClock, type Point } from '../core/math'
import { hazardAt } from './climate'
import { investigate, claim } from './voyage'
import {
  exploring,
  activeFriends,
  type Placed,
  type World,
  log,
  near,
  learn,
  atCamp,
  findBy,
} from './state'
import { regions, regionAt, home, postcards } from '../data/regions'
import { assetName, nodes, tune, spirits } from '../data/world'
import { type Event, type Send, type Result, no, yes } from './events'
import { advanceNatural } from './time'
import { attack, battleTick, evade, facing, unit } from './combat'
import { barrierError, friendAction, readStone, repairGate, ring, ship, signal } from './journey'
import { stepTo, pathTo, nearest, interactable, pass } from './navigation'
import {
  collect,
  craft,
  consume,
  equip,
  build,
  sleep,
  transfer,
  service,
  upgrade,
  watch,
  repair,
  salvage,
  threat,
} from './actions'

export type Command =
  | { cmd: 'survey'; id: string; answer?: number }
  | { cmd: 'claim' }
  | {
      cmd:
        | 'collect'
        | 'upgrade'
        | 'craft'
        | 'eat'
        | 'equip'
        | 'service'
        | 'salvage'
        | 'repair'
        | 'read'
        | 'ring'
      id: string
    }
  | { cmd: 'attack'; target?: Point }
  | { cmd: 'gesture'; id: string; action: 'feed' | 'help' | 'follow' | 'pet' }
  | { cmd: 'dodge'; dir: Point }
  | { cmd: 'build'; kind: string; x: number; z: number; angle: number }
  | { cmd: 'transfer'; id: string; n: number; to: 'bag' | 'store' | 'drop' }
  | { cmd: 'gate'; index: number }
  | { cmd: 'ship' | 'signal' | 'watch' | 'skip' | 'review' | 'journal' | 'continue' }
  | { cmd: 'track'; route: 'boat' | 'signal' }
  | { cmd: 'sleep'; hours: number }

export class Game {
  tickClock = new FixedClock()
  prev = point(0, 0)
  direction = point(0, 0)
  sprint = false
  speed = 0
  path: Point[] = []
  destination = ''
  arrived = ''
  events: Event[] = []
  private lastArea = 0
  private inCamp = true
  private since = 0
  private assistAt = -1
  private stuck = 0
  private rescues = 0
  private options: Placed[] = []
  private startedInTutorial = true
  constructor(public w: World) {
    this.prev.x = w.player.x
    this.prev.z = w.player.z
    this.lastArea = regionAt(w.player)
    this.inCamp = atCamp(w)
    this.rescues = w.rescueCount
    this.options = interactable(w)
    this.startedInTutorial = w.lesson < 5
    this.scan()
  }
  send: Send = (e) => {
    if (e.type === 'change' && e.what === 'world') this.options = interactable(this.w)
    if (e.type === 'finish' || e.type === 'rescue') this.stop()
    if (e.type === 'change' && this.events.some((a) => a.type === 'change' && a.what === e.what)) return
    this.events.push(e)
  }
  flush() {
    return this.events.splice(0)
  }
  lesson(n: number) {
    if (this.w.mode !== 'survival') return
    this.w.lesson = n
    this.send({ type: 'change', what: 'hud' })
    if (n >= 5 && this.startedInTutorial) {
      this.startedInTutorial = false
      this.send({ type: 'auto', why: '熟悉小岛' })
    }
  }
  act(c: Command): Result {
    const { w, send } = this
    if (!exploring(w) || (w.ending && c.cmd !== 'continue')) return no('现在不能这样做')
    const o = 'id' in c ? findBy(w, c.id) : null
    const enemyNearby = threat(w)
    if (
      enemyNearby &&
      [
        'sleep',
        'build',
        'craft',
        'upgrade',
        'gate',
        'ship',
        'service',
        'repair',
        'salvage',
        'gesture',
        'signal',
        'read',
        'ring',
        'collect',
      ].includes(c.cmd)
    )
      return no('先脱离战斗，再安心行动')
    if (
      w.atlas.current &&
      ['gate', 'ship', 'signal', 'read', 'ring', 'build', 'review', 'sleep', 'watch'].includes(c.cmd)
    )
      return no('先回到泊舟岛')
    if (
      w.mode === 'creative' &&
      ['build', 'upgrade', 'salvage', 'watch', 'review', 'sleep', 'service'].includes(c.cmd)
    )
      return no('切到造岛工具即可布置营地')
    switch (c.cmd) {
      case 'survey':
        return investigate(w, c.id, c.answer, send)
      case 'claim':
        return claim(w)
      case 'attack':
        return attack(w, send, c.target)
      case 'dodge':
        this.cancelPath()
        return evade(w, c.dir, send)
      case 'collect':
        return o ? collect(w, o, send) : no('未找到采集点')
      case 'craft':
        return craft(w, c.id, send)
      case 'eat':
        return consume(w, c.id, send)
      case 'repair':
        return repair(w, c.id, send)
      case 'equip':
        return equip(w, c.id)
      case 'build':
        return build(w, c.kind, c.x, c.z, c.angle, send)
      case 'service':
        return o ? service(w, o, send) : no('请检查设施')
      case 'upgrade':
        return o ? upgrade(w, o, send) : no('请检查设施')
      case 'salvage':
        return salvage(w, c.id, send)
      case 'sleep':
        return sleep(w, c.hours, send)
      case 'watch':
        return watch(w, send)
      case 'transfer':
        return transfer(w, c.id, c.n, c.to)
      case 'gesture': {
        const f = w.friends.find((f) => f.id === c.id)
        return f ? friendAction(w, f, c.action, send) : no('岛灵不在这里')
      }
      case 'track':
        w.track = c.route
        return yes(c.route === 'boat' ? '追踪帆船路线' : '追踪信标路线')
      case 'ship':
        return ship(w, send)
      case 'signal':
        return signal(w, send)
      case 'gate':
        return barrierError(w, c.index) ? no(barrierError(w, c.index)) : repairGate(w, c.index, send)
      case 'read':
        return o ? readStone(w, o, send) : no('找不到石碑')
      case 'ring':
        return o ? ring(w, o, send) : no('风铃在高地等你')
      case 'skip':
        this.lesson(5)
        return yes('可在帮助里重温教学')
      case 'review':
        this.startedInTutorial = true
        this.lesson(0)
        return yes()
      case 'journal':
        if (w.lesson === 4) this.lesson(5)
        return yes()
      case 'continue':
        w.ending = null
        send({ type: 'auto', why: '继续岛屿生活' })
        return yes()
    }
  }
  closest() {
    return nearest(this.w)[0]
  }
  cancelPath() {
    this.path = []
    this.destination = ''
    this.stuck = 0
    this.arrived = ''
  }
  stop() {
    this.cancelPath()
    this.direction = point(0, 0)
    this.sprint = false
    this.speed = 0
  }
  walkTo(target: Point, id = ''): Result {
    this.cancelPath()
    if (!exploring(this.w)) return no('')
    const range = id ? 1.78 : 0.38
    if (dist(target, this.w.player) <= range) {
      this.arrived = id
      return yes()
    }
    this.path = pathTo(this.w, target, range)
    if (!this.path.length && id) this.path = pathTo(this.w, target, tune.reach - 0.06)
    if (!this.path.length) return no('海水隔开了这段路，先找桥头或洞门吧')
    this.destination = id
    return yes()
  }
  private scan() {
    const { w } = this
    if (!exploring(w)) return
    const area = regionAt(w.player)
    if (!w.atlas.current) {
      learn(w.atlas.homeZones, area)
      const note = postcards[area]
      if (!w.scenes.includes(note.id)) {
        learn(w.scenes, note.id)
        log(w, `拾到一页手记 · ${note.title}。${note.text}`)
      }
      if (!w.book.areas.includes(area)) {
        learn(w.book.areas, area)
        log(w, `新发现 · ${regions[area].name}。${regions[area].summary}`)
        this.send({ type: 'notice', text: `${regions[area].name} · 手记里多了一页拾遗`, cue: 'bubble' })
      }
      if (this.lastArea !== area) {
        this.lastArea = area
        this.send({ type: 'change', what: 'hud' })
      }
    }
    for (const o of this.options)
      if (near(w, o, w.weather === 3 ? 3.54 : 5.28)) {
        learn(w.known, o.id)
        if (nodes[o.kind]) learn(w.book.nodes, o.kind)
      }
    for (const f of activeFriends(w))
      if (near(w, f, 3.81)) {
        f.met = true
        learn(w.book.creatures, f.id)
      }
    if (!this.inCamp && atCamp(w)) {
      this.send({ type: 'auto', why: '返回营地' })
      log(w, '看到营火了。营地会自动保存进度。', '营地')
    }
    this.inCamp = atCamp(w)
    const follower = w.friends.find((f) => f.id === w.follower)
    if (follower && this.assistAt <= w.clock) {
      const o = this.options.find(
        (o) =>
          nodes[o.kind] &&
          o.stock &&
          dist(w.player, o) > 5.31 &&
          dist(w.player, o) < 7.55 &&
          !w.known.includes(o.id),
      )
      if (o) {
        learn(w.known, o.id)
        learn(w.book.nodes, o.kind)
        const msg = `${spirits[follower.id].name}发现了${assetName(o.kind)}，已记在地图上。`
        this.send({ type: 'notice', text: msg, cue: 'friend' })
        log(w, msg, '岛灵')
        this.assistAt = w.clock + 24
      }
    }
  }
  private follow() {
    const { w } = this
    const f = w.friends.find((f) => f.id === w.follower)
    if (!f) return
    const d = dist(w.player, f)
    if (d > 1.37) {
      const dir = unit(f, w.player)
      const speed = clamp((d - 1.08) * 5, 1.26, 6.76)
      stepTo(w, f, dir.x * speed * step, dir.z * speed * step)
      f.facing = facing(dir)
      if (d > 5.83) {
        const target = { x: w.player.x - dir.x * 0.85, z: w.player.z - dir.z * 0.85 }
        f.x = pass(w, target) ? target.x : w.player.x
        f.z = pass(w, target) ? target.z : w.player.z
        this.send({ type: 'effect', cue: 'splash', at: f, id: f.id })
      }
    } else if (this.speed < 0.15) f.facing = 0
  }
  private move() {
    const { w } = this,
      p = w.player
    if (p.dodge > 0) {
      stepTo(w, p, p.evadeDir.x * tune.dodgeSpeed * step, p.evadeDir.z * tune.dodgeSpeed * step)
      p.dodge = Math.max(0, p.dodge - step)
      this.speed = 0
      return
    }
    let v = this.direction
    const l = Math.hypot(v.x, v.z)
    if (l > 0.065) {
      if (this.path.length) this.cancelPath()
      if (l > 1) v = point(v.x / l, v.z / l)
    } else if (this.path.length) {
      if (dist(p, this.path[0]) < 0.046) this.path.shift()
      if (!this.path.length) {
        this.arrived = this.destination
        this.destination = ''
        this.speed = 0
        return
      }
      v = unit(p, this.path[0])
    } else {
      this.speed = 0
      return
    }
    if (p.attack <= 0) p.facing = facing(v)
    const s = p.stats
    let speed =
      (this.sprint ? tune.sprint : tune.walk) *
      (p.attack > 0 ? 0.44 : 1) *
      (1 - clamp((s.tired - 66) / 90, 0, 0.385)) *
      (s.water < 17 ? 0.75 : 1) *
      (w.weather === 3 ? 0.91 : 1) *
      (w.mode === 'survival' && hazardAt(w) === '泥沼' ? 0.61 : 1)
    if (this.path.length) speed = Math.min(speed, dist(p, this.path[0]) / step)
    if (stepTo(w, p, v.x * speed * step, v.z * speed * step) && dist(p, this.prev) > 0.00012) {
      if (w.lesson === 0 && dist(p, home) > 0.355) this.lesson(1)
      this.speed = speed
      this.stuck = 0
    } else if (this.path.length) {
      this.stuck++
      if (this.stuck > 15) {
        const dest = this.path.at(-1)!,
          id = this.destination
        this.cancelPath()
        this.walkTo(findBy(w, id) ?? dest, id)
      }
    }
  }
  tick() {
    const { w } = this
    if (!exploring(w) || w.ending || this.rescues !== w.rescueCount) return
    this.prev.x = w.player.x
    this.prev.z = w.player.z
    this.move()
    this.follow()
    if (
      w.lesson >= 5 &&
      !advanceNatural(w, !!(this.speed && this.sprint), step, this.send, this.speed > 0.01)
    )
      return
    battleTick(w, this.send)
    if (++this.since % 8 === 0) this.scan()
  }
  resume() {
    this.rescues = this.w.rescueCount
    this.tickClock.rest = 0
  }
  update(dt: number, active = true) {
    return this.tickClock.update(dt, active && exploring(this.w), () => this.tick())
  }
}
