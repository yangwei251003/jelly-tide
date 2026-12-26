import { clamp, dist, lerp, point, type Point } from '../core/math'
import { builds, nodes, radius, tune } from '../data/world'
import { home } from '../data/regions'
import type { World, Placed } from './state'
import { groundY, slope, extent } from './terrain'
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
  const y = groundY(w.ground, p.x, p.z)
  if (w.mode === 'creative') return y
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
export function pass(w: World, p: Point, objects = w.objects, margin = 0) {
  if (floorAt(w, p) < w.ground.sea + 0.073) return false
  for (const o of objects) {
    if (Math.abs(o.x - p.x) > 1.85 || Math.abs(o.z - p.z) > 1.85) continue
    const r = solidSize(o)
    if (r && dist(p, o) < r + margin) return false
  }
  return true
}
export function stepTo(w: World, p: Point, dx: number, dz: number) {
  const x = p.x,
    z = p.z
  if (pass(w, { x: x + dx, z: z + dz })) {
    p.x += dx
    p.z += dz
  } else if (pass(w, { x: x + dx, z })) p.x += dx
  else if (pass(w, { x, z: z + dz })) p.z += dz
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
      !!nodes[o.kind] ||
      !!builds[o.kind] ||
      ['wreck', 'camp-hut', 'tower', 'obelisk', 'camp-bell'].includes(o.id) ||
      o.id.startsWith('chime') ||
      (o.id.startsWith('lock') && !w.gates[Number(o.id.slice(-1))]),
  )
}
export function nearest(w: World, range = tune.reach) {
  return [...interactable(w), ...w.friends]
    .filter((o) => dist(o, w.player) <= range)
    .sort((a, b) => dist(a, w.player) - dist(b, w.player))
}
