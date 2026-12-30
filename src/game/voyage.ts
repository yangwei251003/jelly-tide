import { charts, cacheId, goalId, site, permit, type Chart } from '../data/charts'
import { add, canPay, missing, bagText, itemName, items, type Bag } from '../data/catalog'
import { assetName, tune } from '../data/world'
import { dist, point, type Point } from '../core/math'
import { regions, regionAt, onSlipway } from '../data/regions'
import { learn, log, origin, near, findBy, atCamp, type World, type Route, makeWorld } from './state'
import { advance, ecology } from './time'
import { reachedBuoy, swimLanding } from './swimming'
import { pass, inWater } from './navigation'
import { refreshDecks } from './structures'
import { threat, room } from './actions'
import { type Send, noop, no, yes, type Result } from './events'
import { chartTerrain, generateIsland, parkIsland, residents, profileOf } from './islands'

export const currentChart = (w: World) => charts[w.atlas.current]
export function currentName(w: World, p: Point = w.player) {
  if (w.atlas.current) return currentChart(w).name
  if (inWater(w, p)) return '泊舟近海'
  if (onSlipway(p)) return '泊舟南滩'
  return regions[regionAt(p)].name
}
export const currentIndex = (w: World) => w.atlas.steps[w.atlas.current]
export const currentTask = (w: World) => currentChart(w).jobs[currentIndex(w)]
export const cleared = (w: World, id: number) =>
  id === 0 ? w.atlas.homeZones.length === regions.length : w.atlas.steps[id] === charts[id].jobs.length
export function explored(w: World, id: number) {
  const a = w.atlas
  if (!a.visited.includes(id)) return 0
  if (!id) return Math.round((100 * a.homeZones.length) / regions.length)
  return Math.round((100 * (a.steps[id] + Number(a.found.includes(id)))) / (charts[id].jobs.length + 1))
}
export const totalExplored = (w: World) =>
  Math.round(charts.reduce((sum, c) => sum + explored(w, c.id), 0) / charts.length)
export function unlocked(w: World, id: number) {
  const c = charts[id]
  return !!c && (w.mode === 'creative' || c.from === 0 || cleared(w, c.from))
}
export function permitNeeded(w: World, route: Route) {
  return w.mode === 'survival' && !w.atlas.legacy && !cleared(w, permit[route])
}
export function onward(w: World, route: Route = w.track) {
  return charts.find(
    (c) =>
      c.id > 0 &&
      (c.sector === '探路' || c.sector === (route === 'boat' ? '远航' : '呼救')) &&
      !cleared(w, c.id),
  )
}
export function packingList(w: World, c: Chart) {
  const gear = new Set<string>(),
    goods: Bag = {}
  for (const j of c.jobs.slice(w.atlas.steps[c.id])) {
    if (j.gear) gear.add(j.gear)
    if (j.guard) gear.add(j.guard === 'warden' ? 'bow' : 'spear')
    for (const [k, n] of Object.entries(j.cost ?? {})) {
      if (['hard', 'resin'].includes(k)) gear.add('axe')
      if (['ore', 'piece', 'star'].includes(k)) gear.add('pick')
      goods[k] = (goods[k] ?? 0) + n
    }
  }
  if (c.weather === 2 || c.risk === '寒风') gear.add('coat')
  if (c.risk === '黑潮') gear.add('lamp')
  const packed = [...gear]
  const low = packed
    .filter(
      (k) => w.player.tools[k] && w.player.tools[k] <= Math.max(3, Math.ceil((items[k].life ?? 0) * 0.2)),
    )
    .map((k) => `${itemName(k)} ${w.player.tools[k]}/${items[k].life}`)
  return { goods, gear: packed, low, missing: packed.filter((k) => !w.player.tools[k]).map(itemName) }
}
// A charted current on either side helps only on a direct mooring-to-mooring
// trip. It never grants access. The free route home and swimming are separate.
export function passageMinutes(w: World, id: number) {
  const c = charts[id],
    from = charts[w.atlas.current]
  if (!c || !from || id === from.id || !(c.from === from.id || from.from === id)) return c?.passage ?? 0
  const known = w.passage.fairways
  const legs = Number(known.includes(id)) + Number(known.includes(from.id))
  return Math.ceil(c.passage * [1, 0.6, 0.35][legs])
}
export function travelError(w: World, id: number) {
  const c = charts[id]
  if (!c || !Number.isInteger(id)) return '未知海域'
  if (w.ending) return '先返回岛上'
  if (id === w.atlas.current) return '已经抵达'
  if (!unlocked(w, id)) return `先完成${charts[c.from].name}`
  if (w.mode === 'survival' && threat(w)) return '先脱离战斗'
  return ''
}
export function travel(w: World, id: number, send: Send = noop, swimming = false): Result {
  const error = travelError(w, id)
  if (error) return no(error)
  const c = charts[id],
    a = w.atlas,
    p = w.player
  const from = a.current
  if (swimming && !reachedBuoy(w, id)) return no('先游到航标旁')
  const saved = a.maps.find((f) => f.id === id)
  const next = saved ?? generateIsland(w.seed, id, w.passage.level)
  const ground = next.ground ?? chartTerrain(w.seed, id, profileOf(w, id))
  const sailing = swimming ? 0 : passageMinutes(w, id)
  if (w.mode === 'survival') {
    if (w.lesson < 5) w.lesson = 5
    if (sailing && !advance(w, sailing, '航行', send)) return no('途中失去意识，已送回出发地')
  }
  if (!a.current) a.baseWeather = w.weather
  const parked = parkIsland(w)
  a.maps = a.maps.filter((m) => m.id !== id)
  a.maps.push(parked)
  a.current = id
  a.carryUntil = 0
  learn(a.visited, id)
  w.weather = id ? c.weather : a.baseWeather
  if (w.mode === 'creative') {
    const { time, weather, sky, active } = next.sky ?? {
      time: 630,
      weather: w.weather,
      sky: 0,
      active: true,
    }
    w.weather = weather
    Object.assign(w.editor, { time, sky, active })
  }
  w.objects = next.objects
  w.enemies = next.enemies
  w.known = next.known
  w.ground = ground
  w.editor.undo = next.undo
  w.editor.redo = next.redo
  w.raid = 0
  w.raidWon = false
  w.bolts = []
  if (w.mode === 'creative' && !w.enemies.length && w.editor.exploring) w.enemies = residents(id)
  Object.assign(p, { ...origin(w), cool: 0, dodge: 0, attack: 0, evadeCd: 0, invuln: 1.5, facing: Math.PI })
  if (w.mode === 'creative' && w.editor.exploring) clearLanding(w)
  if (swimming) {
    learn(w.passage.crossed, id)
    swimLanding(w, from)
  } else {
    w.passage.stamina = 100
    w.passage.wet = 0
  }
  if (w.follower) {
    const friend = w.friends.find((f) => f.id === w.follower)
    if (friend) Object.assign(friend, { x: p.x + 0.71, z: p.z + 0.74 })
  }
  if (w.mode === 'survival') ecology(w, send)
  if (id === 0) learn(a.homeZones, 0)
  if (w.mode === 'survival' && !swimming && sailing < c.passage)
    log(w, `顺潮航线 · 本次航行 ${sailing} 分钟，节省 ${c.passage - sailing} 分钟。`)
  log(w, `${swimming ? '游抵' : '靠岸'} · ${c.name}。${c.brief}`)
  send({ type: 'change', what: 'world' })
  send({ type: 'auto', why: `靠岸 · ${c.name}` })
  return yes(`${c.name} · ${w.mode === 'creative' ? '自由创造' : c.coast}`)
}
// On a direct creative launch the base is available but has never been visited.
export function startAt(w: World, id: number) {
  if (w.mode !== 'creative' || !id) return w
  const r = travel(w, id)
  if (!r.ok) throw new Error(r.message)
  w.atlas.visited = [id]
  w.atlas.homeZones = []
  return w
}
// A remodel may put a wall or a tree on the paused avatar or the landing point.
// Keep the chosen world intact and move only the walker, to the closest clear ring.
function clearLanding(w: World) {
  refreshDecks(w)
  const p = w.player
  if (pass(w, p)) return
  const solids = w.objects.filter((o) => Math.abs(o.x - p.x) < 13 && Math.abs(o.z - p.z) < 13)
  for (let ring = 1; ring <= 32; ring++) {
    const pieces = ring * 7
    for (let i = 0; i < pieces; i++) {
      const a = (2 * Math.PI * i) / pieces
      const q = point(p.x + 0.25 * ring * Math.cos(a), p.z + 0.25 * ring * Math.sin(a))
      if (pass(w, q, solids, 0.11)) {
        Object.assign(p, q)
        return
      }
    }
  }
}
export function setExploring(w: World, walking: boolean) {
  if (w.mode !== 'creative') return false
  w.editor.exploring = walking
  w.bolts = []
  if (walking) {
    clearLanding(w)
    if (!w.enemies.length) w.enemies = residents(w.atlas.current)
    if (!w.friends.length) w.friends = makeWorld('survival', w.seed).friends
    Object.assign(w.player.stats, {
      hp: 100,
      food: 100,
      water: 100,
      tired: 0,
      wound: 0,
      injury: 0,
      mind: 100,
      temp: 36.6,
    })
    for (const [key, meta] of Object.entries(items)) if (meta.life) w.player.tools[key] = meta.life
    w.player.bag.ammo = 32
  }
  return true
}
export function missionAt(w: World, id: string) {
  const c = currentChart(w)
  if (!c.id) return
  const job = c.jobs.find((_, i) => id === goalId(i))
  if (!job && id !== cacheId && id !== 'landing') return
  const at = job?.at ?? (id === cacheId ? c.find[0] : 0)
  return findBy(w, id) ?? { id, kind: job?.kind ?? 'tarn', ...site(c, at) }
}
export function missionTitle(w: World, id: string) {
  if (id === 'landing') return '返航点'
  if (id === cacheId) return currentChart(w).find[1]
  return currentChart(w).jobs.find((_, i) => id === goalId(i))?.action ?? '岛上记录'
}
export function missionStatus(w: World, id: string) {
  const c = currentChart(w),
    n = currentIndex(w),
    i = c.jobs.findIndex((_, j) => id === goalId(j)),
    job = c.jobs[i],
    p = w.player
  const o = missionAt(w, id),
    free = w.mode === 'creative'
  if (!o) return '找不到记录'
  if (!near(w, o, tune.reach + 0.001)) return '请先靠近'
  if (id === 'landing') return ''
  if (id === cacheId) return w.atlas.found.includes(c.id) ? '已收录' : ''
  if (!job) return '未找到任务'
  const late = expired(w)
  if (late && i === n - 1) return ''
  if (i < n) return '已完成'
  if (i > n) return `先${c.jobs[n].action}`
  if (late && !free) return '火种或电力已耗尽，返回上一站补充'
  if (free) return ''
  if (job.gear && !p.tools[job.gear]) return `需要${itemName(job.gear)}`
  if (job.cost && !canPay(p.bag, job.cost)) return `缺少 ${missing(p.bag, job.cost)}`
  if (job.guard && w.enemies.some((e) => e.kind === job.guard && e.hp > 0 && dist(e.nest, o) < 3.4))
    return `先击退${assetName(job.guard)}`
  if (threat(w)) return '先脱离战斗'
  return ''
}
export const expired = (w: World) =>
  w.mode === 'survival' && !!currentTask(w)?.carry && w.atlas.carryUntil <= w.clock
export function targetId(w: World) {
  const c = currentChart(w),
    n = currentIndex(w)
  if (!c.id) return ''
  if (n < c.jobs.length) return goalId(n - Number(expired(w)))
  return w.atlas.found.includes(c.id) ? 'landing' : cacheId
}
export function award(w: World, goods: Bag) {
  if (w.mode === 'creative') return '已记入创造航志'
  if (room(w, goods)) {
    add(w.player.bag, goods)
    return `获得 ${bagText(goods)}`
  }
  add(w.atlas.supplies, goods)
  return `背包已满，补给留在营地 · ${bagText(goods)}`
}
export function claim(w: World) {
  if (!atCamp(w)) return no('回到泊舟营地领取')
  let count = 0
  for (const [k, n] of Object.entries(w.atlas.supplies))
    for (let i = 0; i < n; i++) {
      if (!room(w, { [k]: 1 })) break
      add(w.player.bag, { [k]: 1 })
      add(w.atlas.supplies, { [k]: 1 }, -1)
      count++
    }
  return count ? yes(`取回 ${count} 件补给`) : no('腾出背包空间再来领取')
}
export function investigate(w: World, id: string, answer: number | undefined, send: Send = noop): Result {
  const c = currentChart(w),
    n = currentIndex(w),
    a = w.atlas,
    o = missionAt(w, id)
  const why = missionStatus(w, id)
  if (!o || why) return no(why || '尚未发现')
  const free = w.mode === 'creative'
  let title = missionTitle(w, id),
    note = ''
  if (id === 'landing') return no('打开航图选择目的地')
  if (id === cacheId) {
    learn(a.found, c.id)
    note = c.find[2]
  } else if (expired(w) && id === goalId(n - 1)) {
    a.carryUntil = w.clock + (c.jobs[n].carry ?? 0)
    title = '重新补充'
    note = '计时开始，奔向下一站'
  } else {
    const j = c.jobs[n]
    if (j.test && answer !== j.test.answer) {
      if (answer === undefined) return no('请选择答案')
      if (!free) advance(w, 5, '调查', send)
      return no((free ? '再试一次。' : '耗时 5 分钟。') + j.test.hint)
    }
    if (!free && !advance(w, j.minutes, '调查', send)) return no('调查中断，未消耗材料')
    if (!free && j.cost) add(w.player.bag, j.cost, -1)
    a.steps[c.id]++
    a.carryUntil = c.jobs[n + 1]?.carry && !free ? w.clock + c.jobs[n + 1].carry! : 0
    if (c.id === 13 && j.kind === 'kiln' && !free) {
      w.player.warmUntil = w.clock + 155
      w.player.stats.temp = Math.min(37, w.player.stats.temp + 1.9)
    }
    note = j.text
    if (cleared(w, c.id)) {
      const next = charts.filter((q) => q.from === c.id).map((q) => q.name)
      if (!free && c.id === 1 && w.passage.guide) {
        w.passage.guide = false
        log(w, '首航完成。以后去哪里，由我自己决定。', '行程')
      }
      const prize = award(w, c.reward)
      title = `${c.name} · 完成`
      note = `${prize}${!free && next.length ? `。新航线 ${next.join('、')}` : ''}`
      log(w, j.text)
    }
  }
  learn(w.known, id)
  const text = `${title} · ${note}`
  log(w, text)
  send({ type: 'effect', at: point(o.x, o.z), id: o.id, cue: 'chime', text: title })
  send({ type: 'change', what: 'hud' })
  send({ type: 'auto', why: title })
  return yes(text)
}
export function activeGoal(w: World) {
  const id = targetId(w),
    o = missionAt(w, id),
    j = currentTask(w)
  return {
    id,
    name: expired(w) ? '回上一站补充' : missionTitle(w, id),
    detail: expired(w)
      ? '沿原路回去，可免费重新开始计时。'
      : (j?.text ?? '本岛主线已完成。可以寻找遗物或从航图出发。'),
    target: o ?? origin(w),
    cost: w.mode === 'creative' ? {} : (j?.cost ?? {}),
  }
}
