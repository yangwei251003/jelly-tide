import { clamp, dist, point, smooth, step, type Point } from '../core/math'
import { tune } from '../data/world'
import { charts } from '../data/charts'
import { tides } from '../data/journey'
import { waterLoss } from './climate'
import { immersion, inWater, pass, pathTo, undertow } from './navigation'
import { log, origin, type World } from './state'
import { applyState, advance, wear } from './time'
import { no, yes, type Send } from './events'

export const swimming = (w: World, p: Point = w.player) => immersion(w, p) > 0.55
export function waterPace(w: World, run: boolean) {
  const depth = immersion(w)
  const flow =
    (run ? 3.48 : 2.42) *
    (w.player.tools.flippers ? 1.29 : 1) *
    (0.72 + 0.28 * clamp(w.passage.stamina / 36))
  const land = run ? tune.sprint : tune.walk
  return land + (flow - land) * smooth(0, 0.56, depth)
}
export function exert(w: World, moving: boolean, running: boolean, send: Send) {
  const v = w.passage,
    p = w.player,
    s = p.stats,
    k = p.tools,
    d = immersion(w)
  if (w.mode === 'creative') {
    v.stamina = 100
    v.wet = 0
    return true
  }
  const immersed = d > -0.073
  const active = immersed ? moving && running : running && moving && v.stamina > 0
  // Even treading water consumes a small amount of energy. Start and end
  // swimming continuously, including during a wade over a submerged shelf.
  const tide = tides[v.level]
  const before = v.stamina
  if (immersed) {
    const { stroke, seaState, cooling, fatigue } = waterLoss(w, d)
    v.wet = Math.min(120, v.wet + step)
    const cost = (moving ? (active ? 5.35 : 3.16) : 1.12) * (k.buoybelt ? 0.59 : 1) * seaState * tide.effort
    v.stamina = clamp(before - step * (stroke * cost - (1 - stroke) * (active ? -1.52 : 4.2)), 0, 100)
    s.temp = clamp(s.temp - step * cooling, 29, 43)
    s.tired = clamp(s.tired + step * fatigue * (active ? 1.35 : 1), 0, 100)
    v.strokes += step * stroke * (moving ? 1 : 0.31)
    if (v.strokes >= 9) {
      v.strokes -= 9
      for (const id of ['buoybelt', 'flippers', 'wetsuit']) wear(w, id, send)
      log(w, `泅水 · 余力 ${Math.round(v.stamina)}，体温 ${s.temp.toFixed(1)}℃`, '状态')
    }
    if (before > 28 && v.stamina <= 28)
      send({ type: 'notice', text: '泳力不足三成，尽快上岸或从航图返航', cue: 'warn' })
    if (v.stamina <= 0 && stroke > 0.17) {
      Object.assign(p, origin(w), { invuln: 4, dodge: 0, attack: 0, cool: 0 })
      w.bolts = []
      v.stamina = 35
      v.wet = 0
      applyState(w, { hp: -Math.min(8, Math.max(0, s.hp - 1)), temp: 0.4, tired: 8 }, '海上脱险')
      advance(w, 18, '脱险', send)
      log(w, '泳力耗尽，被回流推到了靠岸点。上岸休息再出发。')
      send({ type: 'notice', text: '泳力耗尽，回流把你送到岸边。休息后再试。', cue: 'warn' })
      send({ type: 'auto', why: '海上脱险' })
      return false
    }
  } else {
    v.wet = Math.max(0, v.wet - step * 2)
    const effort = active ? -5.2 * tide.effort : moving ? 5.6 : 11.2
    v.stamina = clamp(before + step * effort, 0, 100)
  }
  return true
}
// A mooring is a physical point in the water off the current landing, never
// a button that instantaneously changes the island. Regenerate on sea edits.
export function neighbours(id: number) {
  return charts.filter((c) => c.id !== id && (c.from === id || charts[id].from === c.id)).map((c) => c.id)
}
type Anchorage = { id: number; p: Point }
const cached = new WeakMap<World, { key: string; items: World['objects']; list: Anchorage[] }>()
export function moorings(w: World) {
  const key = [
    w.mode,
    w.atlas.current,
    w.ground.revision,
    w.ground.sea,
    w.gates.join(),
    w.objects.length,
  ].join('/')
  const old = cached.get(w)
  if (old?.key === key && old.items === w.objects) return old.list
  const id = w.atlas.current,
    start = origin(w),
    out: { id: number; p: Point }[] = []
  const links = neighbours(id)
  for (const [i, next] of links.entries()) {
    const shift = (i - (links.length - 1) / 2) * 0.8
    const bearing = (id ? Math.atan2(start.x, start.z) : 0.36) + shift
    let best = -Infinity,
      p: Point | undefined,
      maxOpen = 0
    for (let j = 0; j < 92 && best < 1.28 - j * 0.044; j++) {
      const phi = bearing + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.069
      for (let r = 8; r <= 25; r += 0.62) {
        const q = point(start.x + r * Math.sin(phi), start.z + r * Math.cos(phi))
        if (Math.max(Math.abs(q.x), Math.abs(q.z)) > 26.65) break
        const depth = immersion(w, q)
        const score = -j * 0.044 - Math.abs(r - 14) * 0.16 + 0.68 * Math.min(depth, 1.86)
        if (depth < 0.95 || score <= best || undertow(w, q) || out.some((b) => dist(b.p, q) < 3.8)) continue
        // Reward open water. Test the entire ring, including the course an
        // on-foot traveller would take to approach the buoy from the beach.
        let open = 0
        for (const d of [1.05, 2.25, 3.45, 4.85, 6.1]) {
          let free = true
          for (let k = 0; k < 16; k++) {
            const a = phi + (k * Math.PI) / 8
            const near = point(q.x + d * Math.sin(a), q.z + d * Math.cos(a))
            if (immersion(w, near) < 0.67) {
              free = false
              break
            }
          }
          if (!free) break
          open = d
        }
        const rating = score - (6.1 - open) * 1.48
        if (
          open + 1.25 < maxOpen ||
          rating <= best ||
          !pass(w, q, w.objects, 0.22, true) ||
          w.objects.some((o) => dist(o, q) < 1.03)
        )
          continue
        p = q
        best = rating
        maxOpen = Math.max(maxOpen, open)
      }
    }
    if (p) out.push({ id: next, p })
  }
  cached.set(w, { key, items: w.objects, list: out })
  return out
}
export function nearestBuoy(w: World) {
  return moorings(w).find((b) => dist(b.p, w.player) < 1.54)
}
export function reachedBuoy(w: World, id: number) {
  const b = moorings(w).find((b) => b.id === id)
  return !!b && dist(b.p, w.player) < 0.83 && inWater(w)
}
export function swimLanding(w: World, from: number) {
  const next = moorings(w).find((b) => b.id === from)
  const p = w.player
  if (!next) return
  const beach = pathTo(w, next.p, 0.56, p, true).find(
    (q) =>
      immersion(w, q) > 0.55 &&
      dist(origin(w), q) < 10 &&
      w.enemies.every((e) => e.hp <= 0 || dist(e, q) > 5),
  )
  if (!beach || w.passage.stamina < 17) return
  Object.assign(p, beach)
  p.facing = Math.atan2(origin(w).x - p.x, origin(w).z - p.z)
  p.invuln = 3
  w.passage.wet = Math.max(1, w.passage.wet)
}
export function swimmingRoute(w: World, id: number) {
  const b = moorings(w).find((b) => b.id === id)
  if (!b) return { result: no('没有可用的水道，乘船可到更远的岛。'), path: [] }
  if (!inWater(w) && w.mode === 'survival' && w.passage.stamina < 33)
    return { result: no('先在岸上恢复泳力'), path: [] }
  const path = pathTo(w, b.p, 0.54, w.player, true)
  if (!path.length && dist(w.player, b.p) > 0.6)
    return { result: no('请从靠岸点找一段开阔水面再试'), path: [] }
  return { result: yes(`游向${charts[id].name} · 推动摇杆可改道`), path, buoy: b.p }
}
