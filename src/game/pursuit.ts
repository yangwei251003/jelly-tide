import { clamp, dist, point, step, type Point } from '../core/math'
import { tides } from '../data/journey'
import { rushMove, type Beast } from '../data/fauna'
import { impact, windup } from './attacks'
import { pass, pathTo, stepTo } from './navigation'
import { protectedAt, type World, type Enemy } from './state'

interface Trail {
  next: number
  cursor: number
  stale: number
  path: Point[]
  mark: Point
  side: number
  returning: boolean
}
// A route is a disposable cache. No navigation array or frame counter goes
// in a save, and changing island never mutates a parked creature.
const trails = new WeakMap<Enemy, Trail>()
const velocities = new WeakMap<World, Point>()
export function observe(w: World, prior?: Point) {
  let v = velocities.get(w)
  if (!v) {
    v = point(0, 0)
    velocities.set(w, v)
  }
  const k = prior && dist(w.player, prior) < 0.225 ? 0.19 / step : 0
  v.x = v.x * 0.81 + k * (w.player.x - (prior?.x ?? w.player.x))
  v.z = v.z * 0.81 + k * (w.player.z - (prior?.z ?? w.player.z))
}
export function anticipate(w: World, e: Enemy, data: Beast) {
  const p = w.player,
    profile = tides[w.passage.level],
    v = velocities.get(w) ?? point(0, 0)
  const range = dist(e, p)
  const shooting = data.move === 'throw' || (e.kind === 'warden' && e.pattern % 2 === 1)
  const travel = shooting
    ? range / impact.boltSpeed
    : rushMove(data.move)
      ? range / (impact.rushSpeed * profile.pace)
      : 0
  // Only the lead-up to an attack can track. Once the red marker appears,
  // both the heading and impact location are locked until recovery.
  const seconds = (windup(w, e) + travel) * profile.aim
  const k = Math.min(seconds, Math.min(range * 0.52, 1.72) / (Math.hypot(v.x, v.z) || 1))
  const q = point(p.x + v.x * k, p.z + v.z * k)
  return !e.raid && protectedAt(w, q) ? point(p.x, p.z) : q
}
function trail(e: Enemy) {
  const old = trails.get(e)
  if (old) return old
  const t: Trail = {
    next: 0,
    cursor: 0,
    stale: 0,
    path: [],
    mark: point(0, 0),
    side: Math.round(e.nest.z * 3 + e.nest.x * 2) & 1 ? 1 : -1,
    returning: false,
  }
  trails.set(e, t)
  return t
}
export function resetPursuit(e: Enemy) {
  trails.delete(e)
}
function clear(w: World, e: Enemy, p: Point) {
  const n = Math.ceil(dist(e, p) / 0.34)
  for (let i = 1; i <= n; i++) {
    const q = point(e.x + ((p.x - e.x) * i) / n, e.z + ((p.z - e.z) * i) / n)
    if ((!e.raid && protectedAt(w, q)) || !pass(w, q)) return false
  }
  return true
}
function turn(w: World, e: Enemy, t: Trail, target: Point, speed: number, retreat = false) {
  const d = dist(e, target)
  if (d < 0.002) return true
  const theta = Math.atan2(target.x - e.x, target.z - e.z)
  const length = Math.min(d, speed * step)
  const original = e.facing
  for (const a of [0, 0.48, -0.49, 1.03, -1.13, 1.52, -1.6]) {
    const angle = theta + t.side * a,
      dx = Math.sin(angle) * length,
      dz = Math.cos(angle) * length
    if (!e.raid && protectedAt(w, point(e.x + dx, e.z + dz))) continue
    const before = point(e.x, e.z)
    if (!stepTo(w, e, dx, dz)) continue
    if (dist(e, before) < length * 0.15) {
      Object.assign(e, before)
      continue
    }
    e.facing = retreat ? original : Math.atan2(e.x - before.x, e.z - before.z)
    return true
  }
  return false
}
export function retreat(w: World, e: Enemy, v: Point, speed: number) {
  const t = trail(e)
  return turn(w, e, t, point(e.x - v.x - v.z * 0.29 * t.side, e.z - v.z + v.x * 0.29 * t.side), speed, true)
}
export function pursue(w: World, e: Enemy, data: Beast, speed: number, home = false) {
  const t = trail(e),
    level = w.passage.level,
    p = w.player,
    profile = tides[level]
  const d = dist(e, p)
  t.next -= step
  if (t.returning !== home) {
    t.returning = home
    t.next = 0
    t.stale = 0
  }
  let target = home ? e.nest : anticipate(w, e, data)
  if (!home && d > data.reach + 0.4) {
    // A diagonal approach keeps a pair from stacking on the same line.
    // The extra offset is dropped near the target to preserve a safe sidestep.
    const pack = w.enemies.find((m) => m !== e && m.hp > 0 && dist(m, e) < 1.38 && m.intent === 'chase')
    const flanker = data.move === 'pounce' || data.move === 'feint' || data.move === 'swoop'
    const side = pack ? (pack.id < e.id ? 1 : -1) : t.side
    const k = (flanker ? 0.92 : 0.187) * (level * 0.44) + (pack ? 0.735 : 0)
    const off = k * clamp((d - data.reach - 0.4) * 0.71) * side
    const q = point(target.x + ((e.z - p.z) * off) / d, target.z - ((e.x - p.x) * off) / d)
    if (!protectedAt(w, q) && pass(w, q)) target = q
  }
  if (t.next <= 0) {
    const stale = t.stale > 0.205
    if (stale) t.side *= -1
    if (!stale && clear(w, e, target)) {
      t.path = []
      t.cursor = 0
    } else if (stale || t.cursor >= t.path.length || dist(target, t.mark) > 0.91) {
      t.path = pathTo(w, target, home ? 0.27 : clamp(data.reach * 0.66, 0.49, 1.32), e, false, 968)
      t.cursor = 0
      t.mark = point(target.x, target.z)
    }
    t.next = t.path.length ? 0.818 : 0.27
    if (stale) t.stale = 0
  }
  while (t.cursor < t.path.length && dist(e, t.path[t.cursor]) < 0.107) t.cursor++
  const goal = t.path[t.cursor] ?? target
  const before = dist(e, goal)
  const moved = turn(w, e, t, goal, speed * (home ? 1 : profile.pace))
  if (!moved || before - dist(e, goal) < speed * step * 0.083) t.stale += step
  else t.stale = Math.max(0, t.stale - step * 0.5)
  return moved
}
