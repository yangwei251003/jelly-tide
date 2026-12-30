import { clamp, lerp, smooth, step } from '../core/math'
import { type Bag, itemName } from '../data/catalog'
import { tides } from '../data/journey'
import {
  type Reef,
  type Mark,
  type Cell,
  reefs,
  gearNames,
  surveyCredits,
  upgradeCost,
} from '../data/reefs'
import { type World, day, learn, log, exploring, protectedAt } from './state'
import { inWater } from './navigation'
import { threat } from './actions'
import { noop, no, yes, type Send, type Result, type Cue } from './events'
import { advance, applyState, rescue, wear } from './time'
import { award } from './voyage'

export function bottom(r: Reef, x: number) {
  const u = clamp(x / r.span) * (r.depths.length - 1)
  const i = Math.min(r.depths.length - 2, Math.floor(u))
  return lerp(r.depths[i], r.depths[i + 1], smooth(0, 1, u - i))
}
export const atDepth = (r: Reef, [x, above]: Mark): Mark => [x, bottom(r, x) - above]
export const swell = (t: number, i: number) => 0.5 + 0.5 * Math.cos(t * 1.68 + i * 2.4)
export const seen = (w: World, id: number, k: number) => w.passage.diving.finds.includes(3 * id + k)
export const diveCount = (w: World, id: number) => [0, 1, 2].filter((k) => seen(w, id, k)).length
export const actionTips = {
  解网: '靠近渔网，连续点三次剪开绳结。',
  听音: '靠近声源，松开摇杆静听片刻，再收录。',
  牵引: '扣住缆钩后向上游，把遗物提离海床。',
  校阀: '等指针进入金色区，点一下校准。',
} as const
export function divingError(w: World) {
  if (w.ending || !exploring(w)) return '进入探索后再下水'
  if (w.mode === 'creative') return ''
  if (threat(w)) return '先脱离战斗'
  if (!inWater(w) && !protectedAt(w, w.player)) return '请到水中或返回靠岸点'
  if (w.passage.stamina < 25) return '上岸歇一会，泳力需达到 25'
  const s = w.player.stats
  if (s.hp <= 15 || s.temp < 33 || s.tired > 94 || s.water < 5) return '先保暖、补水和休息，再下水'
  return ''
}
export function upgradeDiveKit(w: World, n: number): Result {
  const d = w.passage.diving
  if (!Number.isInteger(n) || n < 0 || n >= gearNames.length) return no('没有这件潜具')
  if (d.kit[n] >= 3) return no('已经改到最高级')
  const need = upgradeCost(d.kit[n])
  if (w.mode === 'survival' && surveyCredits(d) < need) return no('勘探点不足，首次带回一处发现得 1 点')
  const s = `${gearNames[n]} · ${++d.kit[n]} 级`
  log(w, `改装潜具 · ${s}`)
  return yes(s)
}
const rangeTo = (p: Mark, x: number, d: number) => Math.hypot(x - p[0], d - p[1])

// Nothing changes the save while below the surface. Returning commits elapsed
// time, wear and rewards once. Suspending a tab cannot drain the air reserve.
export class Dive {
  readonly reef: Reef
  readonly id: number
  readonly free: boolean
  readonly tank: number
  readonly reach: number
  readonly sites: Mark[]
  readonly vents: Mark[]
  readonly buoy: Mark
  readonly mapped: boolean
  charted = false
  readonly before: Set<number>
  readonly cold: boolean
  readonly speed: number
  readonly resistance: number
  readonly foodAgain: boolean
  x = 1.65
  depth = 0.36
  vx = 0
  vd = 0
  age = 0
  deep = 0
  current = 0
  air: number
  shelter = -1
  force = 0
  heading = 1
  steerX = 0
  steerD = 0
  actionAt = -1
  cuts = 0
  hearing = 0
  hauling = false
  comingUp = false
  ended = false
  failed = false
  touched = false
  readonly recovered = new Set<number>()
  readonly bag: Bag = {}
  private settled = false
  private rem = 0
  private inhibit = 0
  private warning = false
  constructor(
    readonly w: World,
    readonly feedback: (msg: string, sound: Cue) => void = () => {},
  ) {
    this.id = w.atlas.current
    this.reef = reefs[this.id]
    this.buoy = [this.reef.span - 1.36, 1.86]
    this.mapped = w.passage.fairways.includes(this.id)
    this.free = w.mode === 'creative'
    const { tools } = w.player,
      { kit, finds, daily } = w.passage.diving
    this.before = new Set(finds)
    this.foodAgain = !this.free && daily[this.id] < day(w)
    this.cold = this.reef.biome === '冰下' || w.weather === 2
    this.tank = (w.passage.level === 0 ? 28 : 21) + 5 * kit[0] + (tools.buoybelt ? 4 : 0)
    this.air = this.tank
    this.reach = tools.goggles ? 2.1 : 1.48
    this.speed = 3.21 * (tools.flippers ? 1.29 : 1) * (1 + 0.1 * kit[1])
    this.resistance = 1 - 0.2 * kit[2]
    this.sites = this.reef.sites.map((m) => atDepth(this.reef, m))
    this.vents = this.reef.vents.map((m) => atDepth(this.reef, m))
  }
  has(k: number) {
    return this.before.has(this.id * 3 + k) || this.recovered.has(k)
  }
  open(k: number) {
    return (
      !this.recovered.has(k) && (!this.has(k) || (k === 0 && this.foodAgain)) && (k !== 2 || this.has(1))
    )
  }
  // The outer reach is meant for picking things up in passing. When aiming
  // for a mark, swim past this boundary so a cross-current cannot break a
  // listening interval or push the diver back before the next tap.
  besideTarget(k: number) {
    if (k === 3) return !this.canChart
    return this.actionAt === k && rangeTo(this.sites[k], this.x, this.depth) < 1.06
  }
  get canChart() {
    return !this.mapped && !this.charted && this.has(2)
  }
  get next() {
    if (this.hauling) return 1
    if (this.open(0) && !this.has(0)) return 0
    if (this.open(1)) return 1
    return this.open(2) ? 2 : this.canChart ? 3 : this.open(0) ? 0 : -1
  }
  get credits() {
    return [...this.recovered].filter((k) => !this.before.has(this.id * 3 + k)).length
  }
  get dial() {
    return swell(this.age, 0)
  }
  get safe() {
    return this.depth <= 0.62 || this.shelter >= 0
  }
  get lowAir() {
    return this.warning
  }
  // Budget the trip back up, including a moment to read the gauge and
  // reverse a downward stroke. Estimate drag through each plume on the way
  // up, without assuming the player will hit a replenishing vent.
  get returnReserve() {
    const speed = this.speed * 1.05
    // While the warning is being read the thumb can still be pressing down.
    const turnDepth = this.depth + Math.max(0, this.vd) * 1.12
    const ascent = Math.max(0, turnDepth - 0.62) / speed
    const overhead = 1.85 + (this.hauling ? 0.38 : 0)
    let drag = 0
    for (const [x, depth, radius, velocity] of this.reef.streams) {
      if (Math.abs(x - this.x) > radius + 0.6) continue
      const through = Math.min(turnDepth, depth + radius) - Math.max(0.62, depth - radius)
      if (through > 0) drag += Math.abs(velocity) * (through / speed)
    }
    const cost = (ascent + overhead) * (1.05 + 0.006 * turnDepth) + 0.34 * drag * this.resistance
    return Math.max(6, cost * tides[this.w.passage.level].effort)
  }
  get available() {
    return this.actionAt >= 0 && !this.hauling && !this.comingUp && !this.ended
  }
  get verb() {
    if (this.hauling) return '向上提'
    if (this.actionAt === 0) return '采集'
    if (this.actionAt === 2) return '拾取'
    if (this.actionAt !== 1) return '打捞'
    switch (this.reef.method) {
      case '牵引':
        return '挂钩'
      case '解网':
        return `剪绳 ${this.cuts + 1}/3`
      case '听音':
        return this.hearing >= 1 ? '收录' : '静听'
      case '校阀':
        return '校准'
    }
    return '打捞'
  }
  label(k: number) {
    if (k === 3) return '顺潮标'
    return k === 0 ? itemName(this.reef.catchId) : k === 1 ? this.reef.salvage : '防水札记'
  }
  private recover(k: number) {
    this.recovered.add(k)
    if (!this.free) {
      const id = this.reef.catchId
      if (k === 0) {
        const plus = ['urchin', 'pearlGem'].includes(id)
          ? this.w.player.tools.goggles
          : ['prawn', 'laver', 'crabmeat'].includes(id)
            ? this.w.player.tools.handnet
            : 0
        this.bag[id] = (id === 'pearlGem' ? 1 : 2) + Number(!!plus)
      }
      if (k === 1) this.bag.pearlGem = (this.bag.pearlGem ?? 0) + 1
    }
    this.actionAt = -1
    this.feedback(this.label(k) + (k === 1 ? ' · 札记已显现' : k === 2 ? ' · 上浮后阅读' : ''), 'chime')
  }
  take() {
    if (!this.available || this.inhibit > 0) return
    const k = this.actionAt
    this.inhibit = 0.17
    if (k !== 1) {
      this.recover(k)
      return
    }
    switch (this.reef.method) {
      case '解网':
        if (++this.cuts < 3) return this.feedback(`剪开绳结 ${this.cuts} / 3`, 'pickup')
        break
      case '听音':
        if (this.hearing < 1) return this.feedback('松开摇杆，等声纹合拢', 'bubble')
        break
      case '校阀':
        if (this.dial < 0.59) return this.feedback('在金色区按下', 'tap')
        break
      case '牵引':
        this.hauling = true
        this.actionAt = -1
        return this.feedback('缆绳扣紧，向上游', 'pickup')
    }
    this.recover(k)
  }
  ascend() {
    if (this.ended) return
    this.comingUp = true
    if (this.depth <= 0.62) this.ended = true
  }
  // A forced return is intentionally never a teleport with free loot.
  private field([x, d, r, v]: Cell, i: number) {
    const u = 1 - smooth(0.38, 1, Math.hypot(this.x - x, this.depth - d) / r)
    return u * v * (0.23 + 0.77 * swell(this.age, i))
  }
  private tick() {
    this.age += step
    this.inhibit -= step
    const x = this.comingUp ? 0 : this.steerX,
      y = this.comingUp ? -1 : this.steerD
    const scale = 1 / Math.max(1, Math.hypot(x, y))
    if (Math.abs(x) > 0.09) this.heading = Math.sign(x)
    let flow = 0
    for (let i = 0; i < this.reef.streams.length; i++) flow += this.field(this.reef.streams[i], i)
    // Separate the response of a horizontal stroke from that of buoyancy.
    this.force = flow * this.resistance
    const drift = this.comingUp ? 0 : this.force
    const hold = this.hauling ? 0.76 : 1
    this.vx += (x * scale * this.speed * hold + drift - this.vx) * 0.116
    this.vd += (y * scale * this.speed * (y < 0 ? 1.05 : 0.87) * hold - this.vd) * 0.158
    if (Math.abs(this.force) > 0.4) this.current += Math.abs(this.force) * step
    const raw = this.x + step * this.vx
    this.x = clamp(raw, 0.65, this.reef.span - 0.65)
    if (this.x !== raw) this.vx = 0
    const wanted = this.depth + step * this.vd
    this.depth = clamp(wanted, 0.36, bottom(this.reef, this.x) - 0.62)
    if (wanted !== this.depth) this.vd = 0
    this.shelter = this.vents.findIndex((v) => rangeTo(v, this.x, this.depth) < 1.05)
    if (this.depth > 0.62) {
      this.deep += step
      this.touched = true
      if (!this.comingUp && this.canChart && rangeTo(this.buoy, this.x, this.depth) < 1.18) {
        this.charted = true
        this.feedback('已标出顺潮航线 · 上浮保存', 'chime')
      }
    }
    if (this.comingUp && this.depth <= 0.62) {
      this.ended = true
      return
    }
    if (!this.free) {
      const need =
        (0.84 +
          0.21 * Math.hypot(x * scale, y * scale) +
          0.34 * Math.abs(this.force) +
          this.depth * 0.012) *
        tides[this.w.passage.level].effort
      this.air = clamp(this.air + step * (this.safe ? 9 : -need), 0, this.tank)
      if (this.air <= 0) {
        this.failed = true
        this.ended = true
        return
      }
      const reserve = this.returnReserve
      if (!this.warning && !this.safe && this.air <= reserve) {
        this.warning = true
        if (!this.comingUp) this.feedback('潜息不足，点上浮或游向气泡', 'warn')
      }
      if (this.warning && this.safe && this.air > reserve + 2) this.warning = false
    }
    this.actionAt = this.sites.findIndex(
      (p, k) => this.open(k) && rangeTo(p, this.x, this.depth) <= this.reach,
    )
    if (this.hauling) {
      this.actionAt = -1
      if (this.depth <= Math.max(0.76, this.sites[1][1] - 2.25)) {
        this.hauling = false
        this.recover(1)
      }
    }
    const still = this.actionAt === 1 && Math.hypot(x, y) < 0.22
    this.hearing = clamp(this.hearing + step * (still ? 0.92 : -3))
  }
  update(dt: number, x: number, y: number) {
    if (this.ended || dt <= 0 || !Number.isFinite(dt)) return
    this.steerX = clamp(x, -1, 1)
    this.steerD = clamp(y, -1, 1)
    this.rem += Math.min(0.2, dt)
    while (this.rem >= step - 1e-9 && !this.ended) {
      this.tick()
      this.rem -= step
    }
  }
  get minutes() {
    return this.free || !this.touched
      ? 0
      : Math.ceil(3 + this.deep * 0.57 + this.current * 0.44 + this.age * 0.11)
  }
  get cooling() {
    return this.minutes * 0.033 * (this.w.player.tools.wetsuit ? 0.3 : 1) * (this.cold ? 1.65 : 1)
  }
  settle(send: Send = noop): Result {
    const w = this.w
    if (this.settled || !this.ended || this.id !== w.atlas.current) return no('这次浅潜无法重复结算')
    this.settled = true
    if (!this.touched) return yes('已收起潜具')
    if (!this.free) {
      const minutes = this.minutes
      if (!advance(w, minutes, '浅潜', send)) return no('失去意识，潮团把你带回了岸边')
      const hard = this.failed
      applyState(
        w,
        { temp: -this.cooling, tired: minutes * 0.22 + (hard ? 7 : 0), hp: hard ? -12 : 0 },
        hard ? '呛水获救' : '浸水散热',
      )
      if (rescue(w, send)) return no('潮团把你送回了岸边')
      const kit = ['flippers', 'wetsuit', 'buoybelt', 'goggles']
      if (this.recovered.has(0) && ['crabmeat', 'prawn', 'laver'].includes(this.reef.catchId))
        kit.push('handnet')
      for (const key of kit) wear(w, key, send)
      if (hard) return no('潜息耗尽 · 生命 −12，这次的发现留在海底')
    }
    const d = w.passage.diving
    for (const k of this.recovered) learn(d.finds, 3 * this.id + k)
    if (this.charted) learn(w.passage.fairways, this.id)
    if (!this.free && this.recovered.has(0)) d.daily[this.id] = day(w)
    const prize = Object.keys(this.bag).length ? award(w, this.bag) : ''
    if (this.recovered.has(2)) log(w, `${this.reef.name} · ${this.reef.memo}`)
    const summary = [
      prize,
      this.credits ? `勘探点 +${this.credits}` : '',
      this.charted ? '顺潮航线已绘制' : this.recovered.size ? '' : '平安上浮',
    ]
      .filter(Boolean)
      .join(' · ')
    log(w, `${this.reef.name} · ${summary}`)
    return yes(summary)
  }
}
