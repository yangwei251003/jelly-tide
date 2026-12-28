import { clamp, dist, lerp, point, type Point } from '../core/math'
import { Frontier } from './frontier'
import { builds, nodes, radius, tune } from '../data/world'
import { deckHeight } from './structures'
import { home } from '../data/regions'
import { near, activeFriends, type World, type Placed } from './state'
import { groundY, slope, extent, spacing } from './terrain'
export const crossings = [
  [point(-11.5, 2.953), point(-11.5, -2.35)],
  [point(11, 2.938), point(11, -2.376)],
  [point(6.791, -9.265), point(2.76, -14.645)],
]
export function segment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  const along = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))
  return { off: Math.hypot(a.x + dx * along - p.x, a.z + dz * along - p.z), along }
}
export function floorAt(w: World, p: Point, seabed = false) {
  const h = groundY(w.ground, p.x, p.z)
  const y = w.mode === 'creative' ? deckHeight(w, p, seabed ? h : Math.max(w.ground.sea + 0.087, h)) : h
  if (w.atlas.current) return y
  for (let i = 0; i < 3; i++) {
    if (!w.gates[i]) continue
    const [a, b] = crossings[i],
      { off, along } = segment(p, a, b)
    if (off < 0.886)
      return Math.max(y, lerp(groundY(w.ground, a.x, a.z), groundY(w.ground, b.x, b.z), along) + 0.137)
  }
  return y
}
function solidSize(o: Placed) {
  if (o.id.startsWith('lock') || o.id === 'jetty' || o.kind === 'shoal') return 0
  if (o.kind === 'hut') return 1.38 * o.scale
  if (
    o.kind === 'palm' ||
    o.kind === 'cedar' ||
    o.kind === 'sap' ||
    o.kind === 'berry' ||
    o.kind === 'crystal'
  )
    return 0.45 * o.scale
  if (o.kind === 'signal' || o.kind === 'obelisk' || o.kind === 'boat') return 0.885 * o.scale
  if (builds[o.kind]) return (builds[o.kind].radius * 0.74 + 0.113) * o.scale
  return 0
}
const walkLevel = 0.073
// Positive below the surface. A bridge or pier remains dry above the same bed.
export function immersion(w: World, p: Point = w.player) {
  return w.ground.sea - floorAt(w, p, true)
}
export const inWater = (w: World, p: Point = w.player) => immersion(w, p) > -walkLevel
export function undertow(w: World, p: Point) {
  // The northern passes on the first island are tidal races. Repairing each
  // structure opens that channel. This stops swimming around a story gate.
  if (w.atlas.current || w.mode === 'creative' || w.gates[2] || p.z > 0.42) return false
  if (p.z < -10.2) return true
  if (p.x < -3.4) return !w.gates[0]
  return !w.gates[1]
}
export function pass(w: World, p: Point, objects = w.objects, margin = 0, water = false) {
  if (Math.abs(p.x) > 27.4 || Math.abs(p.z) > 27.4) return false
  if (w.mode === 'survival') {
    const limit = w.ground.sea + walkLevel
    if (floorAt(w, p) < limit && (!water || undertow(w, p))) return false
    // A dry grid vertex can straddle a submerged triangle between two samples.
    // Route the centreline inland, retaining the ordinary threshold for manual steps.
    if (
      !water &&
      margin > 0 &&
      (w.atlas.current || (p.z < 3.6 && p.z > -15.8 && groundY(w.ground, p.x, p.z) < w.ground.sea + 0.3))
    ) {
      const pad = margin * (w.atlas.current ? 2.67 : 1.36)
      if (
        floorAt(w, { x: p.x + pad, z: p.z }) < limit ||
        floorAt(w, { x: p.x - pad, z: p.z }) < limit ||
        floorAt(w, { x: p.x, z: p.z + pad }) < limit ||
        floorAt(w, { x: p.x, z: p.z - pad }) < limit
      )
        return false
      const r = 0.74 * pad
      if (
        floorAt(w, { x: p.x + r, z: p.z + r }) < limit ||
        floorAt(w, { x: p.x + r, z: p.z - r }) < limit ||
        floorAt(w, { x: p.x - r, z: p.z + r }) < limit ||
        floorAt(w, { x: p.x - r, z: p.z - r }) < limit
      )
        return false
    }
  }
  for (const o of objects) {
    const broad = Math.max(1.85, 1.45 * o.scale + margin)
    if (Math.abs(o.x - p.x) > broad || Math.abs(o.z - p.z) > broad) continue
    const r = solidSize(o)
    if (r && dist(p, o) < r + margin) return false
  }
  return true
}
// Within a triangle the walkable height is linear. Test all breakpoints
// along the segment, including the diagonal x+z edges used by terrain.sample.
function crossesWater(w: World, a: Point, b: Point, first: number, last: number) {
  const lo = Math.min(first, last)
  const hi = Math.max(first, last)
  for (let line = Math.floor(lo / spacing) + 1; line * spacing < hi; line++) {
    const t = (line * spacing - first) / (last - first)
    if (
      t > 0 &&
      t < 1 &&
      groundY(w.ground, lerp(a.x, b.x, t), lerp(a.z, b.z, t)) < w.ground.sea + walkLevel
    )
      return true
  }
  return false
}
// The bridge deck is a capsule on top of the shoreline. The two banks
// can be dry and the middle of the step submerged, even if both endpoints
// are inside the route grid. Certify the whole step either on terrain or
// on one convex deck. Only subdivide at the join between the two.
function dryDeck(w: World, p: Point, k: number) {
  const [u, v] = crossings[k],
    r = segment(p, u, v)
  return (
    r.off < 0.886 &&
    lerp(groundY(w.ground, u.x, u.z), groundY(w.ground, v.x, v.z), r.along) + 0.137 >=
      w.ground.sea + walkLevel
  )
}
export function onRepairedDeck(w: World, p: Point, gate: number) {
  return !w.atlas.current && !!w.gates[gate] && dryDeck(w, p, gate)
}
function dryJoin(w: World, a: Point, b: Point, remaining = 10): boolean {
  const h = w.ground.sea + walkLevel
  if (groundY(w.ground, a.x, a.z) >= h && groundY(w.ground, b.x, b.z) >= h && cleanTriangle(w, a, b))
    return true
  let joined = false
  for (let k = 0; k < crossings.length; k++) {
    if (!w.gates[k]) continue
    const start = dryDeck(w, a, k),
      end = dryDeck(w, b, k)
    if (start && end) return true
    if (start || end) joined = true
  }
  if (!joined || !remaining) return false
  const m = point((a.x + b.x) * 0.5, (a.z + b.z) * 0.5)
  return floorAt(w, m) >= h && dryJoin(w, a, m, remaining - 1) && dryJoin(w, m, b, remaining - 1)
}
function cleanTriangle(w: World, a: Point, b: Point) {
  return (
    !crossesWater(w, a, b, a.x, b.x) &&
    !crossesWater(w, a, b, a.z, b.z) &&
    !crossesWater(w, a, b, a.x + a.z, b.x + b.z)
  )
}
function clearShore(w: World, a: Point, b: Point) {
  return w.mode !== 'survival' || (w.atlas.current ? cleanTriangle(w, a, b) : dryJoin(w, a, b))
}
function canStep(w: World, p: Point, to: Point, water: boolean) {
  return pass(w, to, w.objects, 0, water) && (water || clearShore(w, p, to))
}
export function stepTo(w: World, p: Point, dx: number, dz: number, water = false) {
  const x = p.x,
    z = p.z
  if (canStep(w, p, { x: x + dx, z: z + dz }, water)) {
    p.x += dx
    p.z += dz
  } else if (canStep(w, p, { x: x + dx, z }, water)) p.x += dx
  else if (canStep(w, p, { x, z: z + dz }, water)) p.z += dz
  return x !== p.x || z !== p.z
}
export function siteError(w: World, o: Placed, ignore = '', checkAccess = true) {
  const r = radius(o.kind) * o.scale
  if (!Number.isFinite(o.x + o.z + r) || Math.max(Math.abs(o.x), Math.abs(o.z)) + r >= extent - 0.61)
    return '超出地图边界'
  const water =
    w.mode === 'creative' &&
    (nodes[o.kind]?.marine || ['boat', 'dock', 'bridge', 'shoal', 'coral', 'kelp'].includes(o.kind))
  const f = slope(w.ground, o.x, o.z, r * 0.83)
  if (!water && f.lo < w.ground.sea + 0.072) return '地面靠水太近，请向岛内移动'
  if (!water && f.range > Math.max(0.31, 0.43 * r)) return '坡度太大，先把地面整平'
  if (w.mode === 'survival') {
    if (dist(o, home) + r > tune.safe + 0.7) return '请在营地的虚线范围内建造'
    if (Math.abs(o.x) < 0.74 + r || Math.abs(o.z - 10) < 0.45 + r) return '留出中央通道，方便回营和出海'
    if (dist(w.player, o) < r + 0.5 || w.friends.some((a) => dist(o, a) < r + 0.42))
      return '这里站着伙伴，请稍微挪开'
  }
  for (const other of w.objects) {
    if (other.id === ignore) continue
    const add = w.mode === 'survival' ? 0.105 : 0.045
    const otherR =
      other.id.startsWith('camp-') && ['flowers', 'bush'].includes(other.kind)
        ? 0.245
        : radius(other.kind) * other.scale
    const gap = r + otherR + add
    if (dist(o, other) < gap) return '和已有物体太近'
  }
  if (w.mode === 'survival' && checkAccess && !routesOpen(w, o)) return '这里会堵住营地通路，请换一个位置'
  return ''
}

// A reserved cross keeps the main route clear. Also check the proposed
// building against the real pathfinder so bends, doors and return paths stay open.
function routesOpen(w: World, o: Placed) {
  const proposed = { ...w, objects: [...w.objects, o] }
  const reachable = (target: Point, r: number) =>
    dist(home, target) <= r || pathTo(proposed, target, r, home).length > 0
  if (!reachable(w.player, 0.56)) return false
  for (const item of proposed.objects) {
    if (
      builds[item.kind] ||
      item.id === 'wreck' ||
      item.id === 'camp-hut' ||
      item.id === 'lock0' ||
      item.id === 'lock1' ||
      item.id.startsWith('start-')
    ) {
      if (!reachable(item, tune.reach - 0.06)) return false
    }
  }
  return true
}
export function findSite(w: World, kind: string): Point | null {
  const choices: Point[] = []
  for (let x = -6; x <= 6; x += 0.5)
    for (let z = 4; z <= 16; z += 0.5) {
      const o = { kind, x, z, scale: 1, angle: 0, level: 1, id: '', stock: 0, next: 0 }
      if (!siteError(w, o, '', false)) choices.push({ x, z })
    }
  return (
    choices
      .sort((a, b) => dist(a, w.player) - dist(b, w.player))
      .find((p) =>
        routesOpen(w, { ...p, kind, scale: 1, angle: 0, level: 1, id: '', stock: 0, next: 0 }),
      ) ?? null
  )
}
// Tap routes use the whole grid. Wildlife uses a bounded search only when its course is obstructed.
const grid = 0.375,
  side = 149,
  mid = 74
const index = (p: Point) => Math.round(p.x / grid) + mid + (Math.round(p.z / grid) + mid) * side
const pos = (i: number) => point(((i % side) - mid) * grid, (Math.floor(i / side) - mid) * grid)
// Reused scratch storage, reset before each query. Results are fresh points,
// independent of the next query and of any saved world.
const cells = side * side
const open = new Frontier(cells)
const visited = new Int32Array(cells)
const legal = new Int8Array(cells)
const costs = new Float64Array(cells)
const depth = new Float32Array(cells)
const directions = [-1, 1, side, -side, side + 1, side - 1, -side - 1, 1 - side]
export function pathTo(
  w: World,
  target: Point,
  range = 0.285,
  from: Point = w.player,
  water = false,
  limit = side * side,
): Point[] {
  if (dist(from, target) <= range) return []
  const start = index(from)
  if (start < 0 || start >= cells || Math.max(Math.abs(from.x), Math.abs(from.z)) > 27.5) return []
  open.reset()
  visited.fill(-1)
  legal.fill(0)
  visited[start] = start
  open.lower(start, 0)
  costs[start] = 0
  const blocks = w.objects.filter((o) => solidSize(o) > 0)
  // A swimmer can finish on a sliver of dry land narrower than the
  // routing cushion. Ease the cushion only for the first few footprints
  // leading inland. Keep solid checks and exact triangle crossings below.
  const sandbar = !water && w.mode === 'survival' && !pass(w, from, blocks, 0.105)
  const ok = (i: number) => {
    if (i < 0 || i >= visited.length) return false
    if (!legal[i]) {
      const p = pos(i)
      const margin = sandbar && dist(p, from) < 1.32 ? 0.032 : 0.105
      legal[i] = pass(w, p, blocks, margin, water) ? 1 : -1
    }
    return legal[i] === 1
  }
  // Eight-neighbour A* with a distance bound to the interaction circle.
  // A wet crossing allows deep water, but a beach within reach can be
  // safer than a short diagonal swim. Islands and gates keep exact checks.
  const tidal = water && w.mode === 'survival'
  if (tidal) depth.fill(-1)
  const price = (j: number, p: Point) => {
    if (depth[j] < 0) depth[j] = 1 + 3.6 * clamp((immersion(w, p) + 0.025) / 0.605)
    return depth[j]
  }
  let best = -1
  for (let count = 0; count < limit; count++) {
    const i = open.next()
    if (i < 0) break
    const a = i === start ? from : pos(i)
    if (dist(a, target) <= range) {
      best = i
      break
    }
    for (const dir of directions) {
      const j = i + dir
      if (j < 0 || j >= cells || open.closed(j) || !ok(j)) continue
      const diagonal = Math.abs(dir) !== 1 && Math.abs(dir) !== side
      if (diagonal) {
        const dz = Math.sign(dir) * side
        if (!ok(i + dz) || !ok(j - dz)) continue
      }
      const b = pos(j)
      const stride = i === start ? dist(a, b) : diagonal ? grid * Math.SQRT2 : grid
      const cost = costs[i] + stride * (tidal ? price(j, b) : 1)
      if (visited[j] !== -1 && cost >= costs[j] - 1e-8) continue
      if (w.mode === 'survival') {
        if (
          !pass(w, point((a.x + b.x) * 0.5, (a.z + b.z) * 0.5), blocks, 0.032, water) ||
          (!water && !clearShore(w, a, b))
        )
          continue
      }
      visited[j] = i
      costs[j] = cost
      const dx = Math.abs(target.x - b.x),
        dz = Math.abs(target.z - b.z)
      const remain = Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz) - range * 1.082393
      open.lower(j, cost + Math.max(0, remain))
    }
  }
  const out: Point[] = []
  for (let i = best; i !== -1 && i !== start; i = visited[i]) out.push(pos(i))
  return out.reverse()
}
export function interactable(w: World) {
  return w.objects.filter(
    (o) =>
      o.id.startsWith('target-') ||
      o.id === 'field-note' ||
      o.id === 'landing' ||
      !!nodes[o.kind] ||
      !!builds[o.kind] ||
      ['wreck', 'camp-hut', 'tower', 'obelisk', 'camp-bell'].includes(o.id) ||
      o.id.startsWith('chime') ||
      (o.id.startsWith('lock') && !w.gates[Number(o.id.slice(-1))]),
  )
}
export function nearest(w: World, range = tune.reach) {
  return [...interactable(w), ...activeFriends(w)]
    .filter((o) => dist(o, w.player) <= range && near(w, o))
    .sort((a, b) => dist(a, w.player) - dist(b, w.player))
}
