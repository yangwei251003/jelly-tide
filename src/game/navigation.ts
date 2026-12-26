import { clamp, dist, lerp, point, type Point } from '../core/math'
import { builds, nodes, radius, tune } from '../data/world'
import { deckHeight } from './structures'
import { home } from '../data/regions'
import { activeFriends, type World, type Placed } from './state'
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
export function floorAt(w: World, p: Point) {
  const h = groundY(w.ground, p.x, p.z)
  const y = w.mode === 'creative' ? deckHeight(w, p, Math.max(w.ground.sea + 0.087, h)) : h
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
export function pass(w: World, p: Point, objects = w.objects, margin = 0) {
  if (Math.abs(p.x) > 27.4 || Math.abs(p.z) > 27.4) return false
  if (w.mode === 'survival') {
    const limit = w.ground.sea + walkLevel
    if (floorAt(w, p) < limit) return false
    // A dry grid vertex can straddle a submerged triangle between two samples.
    // Route the centreline inland, retaining the ordinary threshold for manual steps.
    if (margin > 0 && w.atlas.current) {
      const pad = margin * 2.67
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
function clearShore(w: World, a: Point, b: Point) {
  // The home island uses raised bridge decks. Creative mode allows water travel.
  if (!w.atlas.current || w.mode !== 'survival') return true
  return (
    !crossesWater(w, a, b, a.x, b.x) &&
    !crossesWater(w, a, b, a.z, b.z) &&
    !crossesWater(w, a, b, a.x + a.z, b.x + b.z)
  )
}
function canStep(w: World, p: Point, to: Point) {
  return pass(w, to) && clearShore(w, p, to)
}
export function stepTo(w: World, p: Point, dx: number, dz: number) {
  const x = p.x,
    z = p.z
  if (canStep(w, p, { x: x + dx, z: z + dz })) {
    p.x += dx
    p.z += dz
  } else if (canStep(w, p, { x: x + dx, z })) p.x += dx
  else if (canStep(w, p, { x, z: z + dz })) p.z += dz
  return x !== p.x || z !== p.z
}
export function siteError(w: World, o: Placed, ignore = '', checkAccess = true) {
  const r = radius(o.kind) * o.scale
  if (!Number.isFinite(o.x + o.z + r) || Math.max(Math.abs(o.x), Math.abs(o.z)) + r >= extent - 0.61)
    return '超出地图边界'
  const water = w.mode === 'creative' && ['boat', 'dock', 'bridge', 'shoal', 'coral'].includes(o.kind)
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
// Eight-way flood fill used only when a player taps a destination, never every frame.
const grid = 0.375,
  side = 149,
  mid = 74
const index = (p: Point) => Math.round(p.x / grid) + mid + (Math.round(p.z / grid) + mid) * side
const pos = (i: number) => point(((i % side) - mid) * grid, (Math.floor(i / side) - mid) * grid)
export function pathTo(w: World, target: Point, range = 0.285, from: Point = w.player): Point[] {
  if (dist(from, target) <= range) return []
  const start = index(from),
    visited = new Int32Array(side * side).fill(-1),
    queue = new Int32Array(side * side)
  let head = 0,
    tail = 1
  queue[0] = start
  visited[start] = start
  const blocks = w.objects.filter((o) => solidSize(o) > 0)
  const legal = new Int8Array(side * side)
  const ok = (i: number) => {
    if (i < 0 || i >= visited.length) return false
    if (!legal[i]) legal[i] = pass(w, pos(i), blocks, 0.105) ? 1 : -1
    return legal[i] === 1
  }
  let best = -1
  while (head < tail) {
    const i = queue[head++]
    if (dist(pos(i), target) <= range) {
      best = i
      break
    }
    for (const dir of [-1, 1, side, -side, side + 1, side - 1, -side - 1, 1 - side]) {
      const j = i + dir
      if (visited[j] !== -1 || !ok(j)) continue
      if (Math.abs(dir) !== 1 && Math.abs(dir) !== side) {
        const dz = Math.sign(dir) * side
        if (!ok(i + dz) || !ok(j - dz)) continue
      }
      if (w.atlas.current && w.mode === 'survival') {
        const a = i === start ? from : pos(i),
          b = pos(j)
        if (!pass(w, point((a.x + b.x) * 0.5, (a.z + b.z) * 0.5), blocks, 0.032) || !clearShore(w, a, b))
          continue
      }
      visited[j] = i
      queue[tail++] = j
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
    .filter((o) => dist(o, w.player) <= range)
    .sort((a, b) => dist(a, w.player) - dist(b, w.player))
}
