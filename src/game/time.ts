import { clamp, dist, nextRandom, point, smooth } from '../core/math'
import {
  vitals,
  items,
  itemName,
  add,
  bagText,
  type Bag,
  type Vitals,
  type Stat,
  type Use,
} from '../data/catalog'
import { tides } from '../data/journey'
import { charts } from '../data/charts'
import { hazardAt, waterLoss } from './climate'
import { immersion, inWater } from './navigation'
import { home, regions, regionAt } from '../data/regions'
import { tune, weatherNames, weatherOffset, nodes } from '../data/world'
import { origin, atCamp, minute, day, enemy, level, log, type World, type Placed } from './state'
import { noop, type Send } from './events'
export type Activity =
  | '游泳'
  | '浅潜'
  | '脱险'
  | '调查'
  | '静息'
  | '走动'
  | '奔跑'
  | '休息'
  | '采集'
  | '建造'
  | '制作'
  | '航行'
  | '修复'
  | '守夜'
  | '照料'
export function deltaText(before: Vitals, after: Vitals) {
  const result: string[] = []
  for (const s of Object.keys(vitals) as Stat[]) {
    const value = Math.round(10 * (after[s] - before[s])) / 10
    if (value) result.push(vitals[s] + (value > 0 ? '+' : '') + value + (s === 'temp' ? '℃' : ''))
  }
  return result.join('，')
}
export function applyState(w: World, use: Use, why: string) {
  if (w.mode === 'creative') return
  const now = w.player.stats,
    old = { ...now }
  for (const s of Object.keys(use) as Stat[]) {
    now[s] = clamp(now[s] + (use[s] ?? 0), s === 'temp' ? 29 : 0, s === 'temp' ? 43 : 100)
  }
  const diff = deltaText(old, now)
  if (diff) log(w, `${why} · ${diff}`, '状态')
}
export function wear(w: World, id: string, send: Send, amount = 1) {
  const p = w.player
  if (w.mode === 'creative' || !p.tools[id]) return
  p.tools[id] -= amount
  if (p.tools[id] <= 0) {
    delete p.tools[id]
    if (p.weapon === id) p.weapon = 'hand'
    const text = `${itemName(id)}用坏了，可重新制作`
    log(w, text)
    send({ type: 'notice', text, cue: 'warn' })
  } else {
    const remaining = p.tools[id]
    const warnAt = Math.max(3, Math.ceil((items[id].life ?? 0) * 0.2))
    if ([warnAt, 2].some((n) => remaining <= n && remaining + amount > n)) {
      const text = `${itemName(id)}耐久仅剩 ${remaining} · 回营后在背包修理`
      log(w, text)
      send({ type: 'notice', text, cue: 'warn' })
    }
  }
}
export function dark(w: World) {
  const t = minute(w)
  return t < 345 || t >= 1160
}
export function biome(w: World) {
  if (w.atlas.current) {
    const t = charts[w.atlas.current].coast
    return t === '矿脊' || hazardAt(w) === '黑潮'
      ? 4
      : t === '冰川'
        ? 5
        : t === '山林'
          ? 3
          : t === '盐泽'
            ? 2
            : 1
  }
  return regionAt(w.player)
}
export function thermals(w: World, sleeping = false) {
  const area = biome(w),
    heat = weatherOffset[w.weather]
  const h = hazardAt(w)
  const mood =
    (w.atlas.current ? charts[w.atlas.current].temp : regions[area].climate) +
    (h === '寒风' ? -6 : h === '湍流' ? -4 : h === '晒滩' && !dark(w) ? 5 : 0)
  const outside = 20 + 8 * Math.cos(((minute(w) - 810) * Math.PI) / 720) + mood + heat
  const protection = w.player.tools.coat ? 8 : 0
  let fire = 0
  for (const o of w.objects)
    if (o.kind === 'fire' && ((sleeping && atCamp(w)) || dist(w.player, o) < (o.level === 2 ? 5.43 : 3.68)))
      fire = Math.max(fire, o.level === 2 ? 12 : 8)
  const meal = w.player.warmUntil > w.clock ? 6 : 0
  const bed = sleeping && level(w, 'bed') === 2 ? 4 : 0
  const felt = outside + Math.min(Math.max(0, 19 - outside), protection + fire + meal + bed)
  // The heat load of an exposed shore falls away as the swimmer submerges.
  // Keep the air temperature, dehydration and cold response independent.
  const exposed = 1 - smooth(0, 0.55, immersion(w))
  const target =
    tune.bodyRest +
    Math.max(0, outside - 24 - (w.player.tools.hood && !dark(w) ? 3 : 0)) * tune.heatResponse * exposed -
    Math.max(0, 12 - felt) * tune.coldResponse
  return { outside, felt, fire, protection, meal, bed, target }
}
export function condition(w: World, sleeping = false, running = false) {
  const p = w.player,
    s = p.stats,
    b = sleeping ? tune.rest : tune.awake,
    env = thermals(w, sleeping)
  const comfort = sleeping ? [1, 1.36, 1.68][level(w, 'bed')] : 1
  const hungry = s.food < tune.lowFood,
    thirst = s.water < tune.lowWater,
    bleed = s.wound > tune.bleeding
  const freezing = s.temp < tune.cold,
    hot = s.temp > tune.hot
  const tide = tides[w.passage.level]
  const wind = (running ? tune.runCost : 1) * tide.hunger
  const critical = Number(freezing || hot) * tune.stress + Number(s.food < 5) * 3.9 + Number(bleed) * 2.6
  const loss =
    Number(bleed) * tune.woundLoss +
    Number(s.injury >= 16) * tune.internalLoss +
    Number(s.water < 3) * tune.thirstLoss
  const mind = sleeping
    ? -b.mind * comfort * (hungry || thirst ? 0.25 : 1)
    : -b.mind - (thirst ? 3 : 0) - (hungry ? 1.78 : 0) - (freezing || s.tired > 81 ? 1.9 : 0)
  const hp = loss > 0 ? -loss : sleeping && !hungry && !thirst ? 4.2 * comfort : 0
  const rate: Vitals = {
    food: -b.food * wind,
    water:
      -b.water * wind * (1 + Math.max(0, env.outside - 23 - (p.tools.hood && !dark(w) ? 5 : 0)) * 0.085),
    tired: b.tired * (sleeping ? comfort : running ? 1.63 : 1),
    mind,
    hp,
    wound: sleeping && s.wound > 0 ? -0.72 : 0,
    injury: critical,
    temp: (env.target - s.temp) * 1.41,
  }
  const h = hazardAt(w)
  if (h === '割礁' && !p.tools.coat && !p.tools.gaiters) rate.wound += 12 * tide.hazard
  if (h === '泥沼') rate.tired += (p.tools.gaiters ? 4 : 12) * tide.hazard
  if (h === '湍流') rate.tired += 8 * tide.hazard
  if (h === '黑潮' && !p.tools.lamp) rate.mind -= 18 * tide.hazard
  if (h === '硫雾') rate.injury += (p.tools.mask ? 1.8 : 9) * tide.hazard
  if (h === '晒滩' && !dark(w)) rate.water -= (p.tools.hood ? 1 : 5) * tide.hazard
  const why = [
    h ?? '',
    env.outside > 23 ? '暑热耗水' : '',
    s.tired > 81 ? '疲劳过度' : '',
    s.food < 5 ? '饥饿伤身' : '',
    s.water < 3 ? '脱水伤身' : '',
    freezing ? '失温' : hot ? '过热' : '',
    hungry ? '饥饿' : '',
    thirst ? '缺水' : '',
    bleed ? '外伤恶化' : '',
    s.injury >= 16 ? '内伤发作' : '',
    env.fire ? '篝火供暖' : '',
    env.meal ? '热食保暖' : '',
    env.protection ? '外衣保暖' : '',
  ].filter(Boolean)
  return { rate, why, env }
}
// For display only. The world already applies these losses in fixed steps.
export function idleCondition(w: World) {
  const estimate = condition(w)
  if (w.mode === 'survival' && inWater(w)) {
    const { cooling, fatigue } = waterLoss(w, immersion(w))
    const secondsPerHour = 60 / tune.minuteRate
    estimate.rate.temp -= cooling * secondsPerHour
    estimate.rate.tired += fatigue * secondsPerHour
    estimate.why.push(w.player.tools.wetsuit ? '潜水衣减缓散热' : '浸水散热')
  }
  return estimate
}

export function efficiency(w: World) {
  const s = w.player.stats
  return (
    1 + Math.max(0, 55 - s.mind) * 0.008 + Math.max(0, s.tired - 56) * 0.013 + Number(s.water < 17) * 0.13
  )
}
export const duration = (w: World, base: number) => Math.max(1, Math.round(base * efficiency(w)))
export function rescue(w: World, send: Send) {
  if (w.mode !== 'survival' || w.player.stats.hp > 0) return false
  const p = w.player,
    lost: Bag = {}
  for (const k of ['wood', 'stone', 'dew', 'vine', 'mint', 'shell', 'root', 'fish']) {
    if (p.bag[k] > 1) lost[k] = 1
    if (Object.keys(lost).length >= 3) break
  }
  add(p.bag, lost, -1)
  Object.assign(p, { ...origin(w), cool: 0, dodge: 0, attack: 0, evadeCd: 0, invuln: 6, facing: 0 })
  const previous = p.stats
  p.stats = { hp: 65, water: 59, food: 58, tired: 37, mind: 63, temp: 36.3, wound: 4, injury: 4 }
  w.bolts = []
  w.passage.stamina = 62
  w.passage.wet = 0
  w.rescueCount++
  for (const e of w.enemies)
    if (e.intent !== 'dead') {
      e.intent = 'idle'
      e.x = e.nest.x
      e.z = e.nest.z
      e.timer = 0
    }
  for (const f of w.friends)
    if (f.id === w.follower) {
      f.x = p.x + 1.08
      f.z = p.z + 1.03
    }
  const text = Object.keys(lost).length ? `浪带走了 ${bagText(lost)}。` : '行囊里的东西都还在。'
  log(
    w,
    `潮团把你背回${w.atlas.current ? '靠岸点' : '火堆旁'}。${text} ${deltaText(previous, p.stats)}`,
    '营地',
  )
  send({ type: 'rescue', text })
  send({ type: 'auto', why: '回营休养' })
  return true
}
export const cropMinutes = (o: Placed) =>
  o.kind === 'dewpot' ? (o.level > 1 ? 120 : 240) : o.level > 1 ? 300 : 480
export const raidDay = (w: World) => day(w) >= 2 && (day(w) % 3 === 2 || w.weather === 3)
function raidCheck(w: World, send: Send) {
  const m = minute(w)
  if (raidDay(w) && m === tune.warning) {
    const text = '脚印通向营地。今晚 21 时有夜袭，围栏、守夜或击退礁岸蟹都能保护物资。'
    log(w, text, '营地')
    send({ type: 'notice', text, cue: 'warn' })
  }
  if (raidDay(w) && m === tune.raidStart && w.raid !== day(w)) {
    w.raid = day(w)
    w.raidWon = false
    w.enemies.push(enemy('crab', `raid${day(w)}`, -4.34, 12.317, true))
    send({ type: 'change', what: 'world' })
    log(w, '夜袭开始，营火挡不住馋嘴的礁岸蟹。', '战斗')
    send({ type: 'notice', text: '礁岸蟹闯入营地，守住它或在屋里安排守夜。', cue: 'warn' })
  }
  if (w.raid > 0 && m === tune.raidEnd) {
    const shield = w.objects.filter((o) => o.kind === 'fence').length
    const lost: Bag = {}
    if (!w.raidWon)
      for (const k of ['wood', 'dew', 'stone', 'mint', 'vine', 'shell']) {
        if (Object.keys(lost).length >= Math.max(0, 3 - shield)) break
        if (w.player.bag[k] > 1) lost[k] = 1
      }
    add(w.player.bag, lost, -1)
    const text = w.raidWon
      ? '你守住了营地。'
      : Object.keys(lost).length
        ? `夜袭损失 ${bagText(lost)}，箱内物资完好。`
        : '潮团和围栏守住了物资。'
    log(w, text, '营地')
    send({ type: 'notice', text, cue: 'guard' })
    w.raid = 0
    w.enemies = w.enemies.filter((e) => !e.raid)
    send({ type: 'change', what: 'world' })
  }
}
function rollWeather(w: World) {
  const d = day(w) + 1
  if (d === 2) return 1
  if (d === 3) return 2
  if (d === 4) return 0
  if (d === 5) return 3
  const t = nextRandom(w)
  return t < 0.43 ? 0 : t < 0.71 ? 1 : t < 0.87 ? 2 : 3
}
function hour(w: World, send: Send) {
  const p = w.player,
    m = minute(w)
  if (m === 0) {
    w.atlas.baseWeather = w.forecast
    w.weather = w.atlas.current ? charts[w.atlas.current].weather : w.forecast
    w.forecast = rollWeather(w)
    const text = `第 ${day(w)} 天 · ${weatherNames[w.weather]}，${w.atlas.current ? '泊舟岛' : ''}明日${weatherNames[w.forecast]}${w.forecast === 2 ? '。请备好热食、外衣和营火。' : '。'}`
    log(w, text)
    send({ type: 'notice', text, cue: w.forecast === 2 ? 'warn' : 'bubble' })
  }
  const risk = hazardAt(w)
  if (risk === '割礁' || risk === '泥沼') wear(w, 'gaiters', send)
  if (risk === '硫雾') wear(w, 'mask', send)
  if (!dark(w) && (risk === '晒滩' || thermals(w).outside > 23)) wear(w, 'hood', send)
  if (p.tools.coat && thermals(w).outside < 12) wear(w, 'coat', send)
  if (p.tools.lamp && (dark(w) || biome(w) === 4)) wear(w, 'lamp', send)
  if (!w.atlas.current) raidCheck(w, send)
  if (m === 360 && w.friends.some((s) => s.id === 'sprig' && s.bond >= 4)) {
    for (const o of w.objects) if (o.kind === 'planter') o.stock = Math.min(3, o.stock + 1)
    log(w, '绒芽在清晨照料了种植盆。', '岛灵')
  }
}
export function ecology(w: World, send: Send) {
  for (const o of w.objects) {
    if (!o.next || w.clock < o.next) continue
    const n = nodes[o.kind]
    const max = n?.stock ?? (o.kind === 'dewpot' ? o.level * 4 : 3)
    const delay = n?.regen ?? cropMinutes(o)
    const old = o.stock
    while (o.stock < max && w.clock >= o.next) {
      o.stock = Math.min(
        max,
        o.stock + (w.weather === 1 && ['palm', 'dewpot', 'herb', 'mint'].includes(o.kind) ? 2 : 1),
      )
      o.next += delay
    }
    if (o.stock >= max) o.next = 0
    if (!old && o.stock) send({ type: 'change', what: 'world' })
  }
  for (const e of w.enemies)
    if (!e.raid && e.intent === 'dead' && e.again && w.clock >= e.again && dist(e.nest, w.player) > 4.5) {
      Object.assign(e, enemy(e.kind, e.id, e.nest.x, e.nest.z))
    }
}
// Coalesce consecutive natural minutes only while their causes stay the same.
// Immediate events always keep their own log entry and end the segment.
const ongoing = new WeakMap<
  World,
  { from: number; start: Vitals; reason: string; entry: World['journal'][number] }
>()
function recordNatural(w: World, action: Activity, why: string[], start: Vitals, rate: Vitals) {
  const conditions = why.length ? ` · ${why.join('、')}` : ''
  const reason = `${action} · ${w.atlas.current ? charts[w.atlas.current].name : regions[biome(w)].name} · ${weatherNames[w.weather]}${conditions}`
  let last = ongoing.get(w)
  if (!last || w.journal[0] !== last.entry || w.clock - last.from > 30 || last.reason !== reason) {
    log(w, reason, '状态')
    last = { from: w.clock - 1, start, reason, entry: w.journal[0] }
    ongoing.set(w, last)
    w.serialDay = Math.floor(last.from / 30)
  }
  const n = w.clock - last.from
  last.entry.at = w.clock
  const risks = (['injury', 'hp'] as const)
    .filter((k) => (k === 'hp' ? rate[k] < 0 : rate[k] > 0))
    .map((k) => `${vitals[k] + (rate[k] > 0 ? '+' : '') + rate[k].toFixed(1)}/时`)
  const diff = deltaText(last.start, w.player.stats)
  last.entry.text = `${reason} · ${n} 分钟${diff ? ` · ${diff}` : ''}${risks.length ? `（${risks.join('，')}）` : ''}`
}
export function advance(w: World, minutes: number, action: Activity, send: Send = noop) {
  if (w.mode !== 'survival') return true
  const rest = action === '休息',
    normal = action === '走动' || action === '奔跑' || action === '静息' || action === '游泳'
  const p = w.player,
    start = { ...p.stats }
  const causes = new Set<string>()
  for (let i = 0; i < minutes; i++) {
    const { rate, why } = condition(w, rest, action === '奔跑')
    for (const reason of why) causes.add(reason)
    const before = normal ? { ...p.stats } : null
    for (const s of Object.keys(vitals) as Stat[]) {
      p.stats[s] = clamp(p.stats[s] + rate[s] / 60, s === 'temp' ? 29 : 0, s === 'temp' ? 43 : 100)
    }
    w.clock++
    if (w.clock % 60 === 0) hour(w, send)
    if (w.clock % 5 === 0 || i === minutes - 1) ecology(w, send)
    if (before) recordNatural(w, action, why, before, rate)
    if (!normal && p.stats.hp <= 0)
      log(w, `${action}中断 · ${Array.from(causes).join('、')} · ${deltaText(start, p.stats)}`, '状态')
    if (rescue(w, send)) return false
  }
  if (!normal && minutes > 0) {
    const effects = deltaText(start, p.stats)
    log(
      w,
      `${action} ${minutes} 分钟${causes.size ? ` · ${Array.from(causes).join('、')}` : ''}${effects ? ` · ${effects}` : ''}`,
      '状态',
    )
  }
  send({ type: 'change', what: 'hud' })
  return true
}
export function advanceNatural(
  w: World,
  running: boolean,
  dt: number,
  send: Send,
  moving = true,
  swim = false,
) {
  w.fraction += dt * tune.minuteRate
  if (w.fraction >= 1) {
    const n = Math.floor(w.fraction)
    w.fraction -= n
    return advance(w, n, swim ? '游泳' : running ? '奔跑' : moving ? '走动' : '静息', send)
  }
  return true
}
export const spawnPoint = () => point(home.x, home.z)
