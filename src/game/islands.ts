import { populate } from './foraging'
import { spurs } from '../data/headlands'
import { tides, type Difficulty } from '../data/journey'
import { clamp, dist, lerp, point, round3, smooth, stream, type Point } from '../core/math'
import { cacheId, charts, goalId, site, type Chart, type Coast } from '../data/charts'
import { nodes, radius } from '../data/world'
import { groundY, half, spacing, N, terrain, type Ground, rootRadius, slope } from './terrain'
import { object, enemy, makeWorld, type World, type Placed, type IslandSave } from './state'

export function edges(c: Chart) {
  return c.trails.flatMap((t) => t.slice(1).map((b, i) => [c.shore[t[i]], c.shore[b]] as const))
}
const ecos: Record<Coast, [number, number, number, string[]]> = {
  沙湾: [0, 1, 9, ['bush', 'palm', 'rock', 'flowers', 'reed']],
  盐泽: [10, 2, 4, ['reed', 'bush', 'flowers', 'rock', 'reed']],
  山林: [5, 1, 9, ['pine', 'bush', 'pine', 'rock', 'pine', 'flowers']],
  峡谷: [3, 4, 9, ['column', 'pine', 'rock', 'bush', 'reed']],
  矿脊: [3, 8, 11, ['column', 'geode', 'rock', 'column', 'ashTree']],
  冰川: [7, 3, 11, ['ice', 'rock', 'pine', 'column', 'ice']],
  灰烬: [8, 4, 9, ['ashTree', 'column', 'rock', 'ashTree', 'rock']],
  灯港: [4, 10, 9, ['skeleton', 'rock', 'bush', 'reed', 'ashTree']],
  礁群: [11, 0, 6, ['column', 'rock', 'starfish', 'bush', 'reed']],
}
// Blend neighbouring cross sections instead of snapping at nearest-edge bisectors.
export const profileOf = (w: World, id: number) =>
  w.passage.oldShores.includes(id) ? null : w.passage.level
export function chartTerrain(seed: number, id: number, level: Difficulty | null = 1): Ground {
  if (!id) return terrain(seed, false, level)
  const c = charts[id],
    links = level === null ? edges(c) : [...edges(c), ...spurs(c)],
    tide = level === null ? undefined : tides[level],
    [main, alt, path] = ecos[c.coast]
  const phase = (seed % 101) + id * 17,
    height: number[] = [],
    paint: number[] = []
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = (i - half) * spacing,
        z = (j - half) * spacing
      let inside = -100,
        track = 60,
        top = 0,
        w = 0
      for (const [a, b] of links) {
        const dx = b[0] - a[0],
          dz = b[1] - a[1],
          t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))
        const u = x - a[0] - dx * t,
          v = z - a[1] - dz * t,
          off = Math.sqrt(u * u + v * v)
        const r = lerp(a[2], b[2], t) * (tide?.shelf ?? 1),
          m = r - off
        inside = Math.max(m, inside)
        track = Math.min(track, off)
        if (m > -2) {
          const weight = smooth(-2, 0.2, m) / (off * off + 0.24)
          top += weight * lerp(a[3], b[3], t)
          w += weight
        }
      }
      const broad = 0.53 * Math.sin(0.88 * x + 0.53 * z + phase) + 0.47 * Math.cos(0.6 * z - 0.72 * x)
      const noise =
        0.46 * Math.sin(1.85 * x + 1.16 * z + phase) +
        0.36 * Math.sin(1.5 * z - 1.18 * x) +
        0.18 * Math.cos(4 * z + x * 2)
      const rift = smooth(0.68, 2.8, track),
        rocks = c.coast === '峡谷' || c.coast === '矿脊' || c.coast === '灰烬'
      const fluting = tide
        ? Math.sin(1.32 * x - 0.8 * z + phase) * Math.sin(1.04 * z + 0.41 * x) * tide.rough
        : 0
      const channels = level === 2 ? 0.95 * smooth(1.72, 3.9, track) * smooth(0.45, 1.17, fluting) : 0
      const rim = inside + rift * (0.55 * broad + 0.45 * noise + 0.29 * fluting) - channels
      const floor =
        top / (w || 1) +
        rift * ((0.27 * broad + 0.12 * noise) * (rocks ? 2 : 1) + (rocks ? 0.33 : 0.02)) +
        0.04 * noise +
        (tide ? rift * (0.36 * fluting - 0.79 * channels) : 0)
      const ocean = -0.47 - clamp(-rim * 0.32, 0, 2.62) + 0.09 * noise + 0.09 * broad
      const y = lerp(ocean, Math.max(0.31, floor), smooth(-0.84, Math.min(1.15, 0.8 + 0.09 * floor), rim))
      height.push(round3(clamp(y, -3.62, 6.65)))
      let soil = broad + 0.41 * noise > 0.4 ? alt : main
      if (c.id === 4) soil = broad > 0.19 ? 6 : 4
      if (track < 0.91 + 0.23 * noise) soil = path
      if (rim < 0.51) soil = c.coast === '冰川' ? 7 : rocks ? 8 : c.coast === '礁群' ? 11 : 0
      paint.push(soil)
    }
  return { height, paint, sea: 0, revision: 0 }
}
export function residents(id: number) {
  if (id === 0) return makeWorld('survival', 12).enemies
  const c = charts[id]
  return c.creatures.map(([at, k], i) => {
    const p = site(c, at)
    return enemy(k, `sentry-${i}`, p.x + 1.23, p.z + 0.32)
  })
}
export function generateIsland(
  seed: number,
  id: number,
  level: Difficulty = 1,
): IslandSave & { ground: Ground } {
  if (!id) {
    const w = makeWorld('survival', seed, 0, '', level)
    return { id, ground: w.ground, objects: w.objects, enemies: w.enemies, undo: [], redo: [], known: [] }
  }
  const c = charts[id],
    g = chartTerrain(seed, id, level),
    rng = stream((seed ^ Math.imul(id + 1, 0x9e3779b9)) >>> 0)
  const objects: Placed[] = [],
    enemies = residents(id),
    dressing = ecos[c.coast][3]
  function plant(uid: string, kind: string, p: Point, size = 1, angle = rng() * 6.28) {
    const o = object(kind, uid, round3(p.x), round3(p.z), round3(size), round3(angle))
    objects.push(o)
    return o
  }
  const spawn = site(c, 0),
    links = [...edges(c), ...spurs(c)]
  const distanceToTrail = (p: Point) => {
    let best = 1000
    for (const [a, b] of links) {
      const x = b[0] - a[0],
        z = b[1] - a[1],
        along = clamp(((p.x - a[0]) * x + (p.z - a[1]) * z) / (x * x + z * z))
      best = Math.min(best, Math.hypot(p.x - a[0] - along * x, p.z - a[1] - along * z))
    }
    return best
  }
  for (const [i, job] of c.jobs.entries())
    plant(goalId(i), job.kind, site(c, job.at), 1, (rng() - 0.5) * 1.35)
  plant(cacheId, 'tarn', site(c, c.find[0]), 0.96)
  plant('landing', 'post', point(spawn.x - 1.55, spawn.z + 0.38), 0.73)
  // Leave a walkable strip along each surveyed route. Even the supply points are
  // generated from their local cross sections instead of a rectangular scatter.
  function free(p: Point, r: number) {
    return (
      dist(p, spawn) > 1.42 + r &&
      enemies.every((e) => dist(p, e) > r + 0.57) &&
      objects.every((o) => dist(p, o) > r + Math.min(1, radius(o.kind)) * o.scale + 0.33)
    )
  }
  function bank() {
    const [a, b] = links[Math.floor(rng() * links.length)]
    const t = rng(),
      l = lerp(a[2], b[2], t) * tides[level].shelf
    const r = 1.15 + rng() * (l - 0.94)
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]) + (rng() > 0.5 ? 1 : -1) * 1.57
    return point(lerp(a[0], b[0], t) + r * Math.cos(angle), lerp(a[1], b[1], t) + r * Math.sin(angle))
  }
  for (let i = 0; i < c.sources.length * 4; i++) {
    const k = c.sources[i % c.sources.length],
      r = nodes[k].radius
    for (let a = 0; a < 80; a++) {
      const p = bank()
      if (groundY(g, p.x, p.z) < 0.34 || distanceToTrail(p) < 1.2 || !free(p, r)) continue
      if (slope(g, p.x, p.z, r * 0.58).range > 0.47) continue
      plant(`supply-${i}`, k, p, 0.83 + rng() * 0.28)
      break
    }
  }
  populate(id, seed, g, objects, enemies, distanceToTrail)
  for (let i = 0; i < 490; i++) {
    const p = bank()
    const y = groundY(g, p.x, p.z)
    if (y < 0.12 || !free(p, 0.24) || distanceToTrail(p) < 1.13) continue
    let kind = dressing[Math.floor(rng() * dressing.length)]
    if (nodes[kind]) kind = 'bush'
    const size = 0.56 + rng() * 0.67
    if (slope(g, p.x, p.z, 0.21 * size).range > 0.5) continue
    plant(`flora${i}`, kind, p, size)
  }
  for (let i = 0; i < 470; i++) {
    const p = point(rng() * 52 - 26, rng() * 52 - 26),
      y = groundY(g, p.x, p.z)
    if (y > -0.19 || y < -1.79 || !free(p, 0.34)) continue
    const kind = c.coast === '冰川' ? 'ice' : i % 3 ? 'rock' : c.coast === '礁群' ? 'coral' : 'kelp'
    const o = plant(`reef${i}`, kind, p, 0.66 + rng() * 0.84)
    if (kind === 'ice') o.fixedY = -0.08
  }
  return {
    id,
    ground: g,
    // A dry centre can hide a partly submerged root on concave shorelines.
    // Check the rounded coordinates after generation so a rejected decoration
    // never changes the seeded placement of another plant, reef or supply.
    objects: objects.filter((o) => {
      if (!o.id.startsWith('flora')) return true
      const foot = slope(g, o.x, o.z, o.scale * rootRadius)
      return foot.lo >= g.sea && foot.range <= 0.43
    }),
    enemies,
    known: objects.filter((o) => o.id.startsWith('target-') || o.id === 'landing').map((o) => o.id),
    undo: [],
    redo: [],
  }
}
export function parkIsland(w: World): IslandSave {
  // Store sculpted samples only. An unmodified shore can be reproduced exactly.
  const id = w.atlas.current
  const { time, sky, active } = w.editor
  const climate = w.mode === 'creative' ? { time, sky, active, weather: w.weather } : undefined
  return {
    id,
    sky: climate,
    ground: !id || w.ground.revision || w.ground.sea ? w.ground : undefined,
    objects: w.objects,
    known: w.known,
    enemies: w.enemies.filter((e) => !e.raid),
    undo: w.editor.undo,
    redo: w.editor.redo,
  }
}
