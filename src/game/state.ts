import { freshPassage, type Difficulty, type Passage } from '../data/journey'
import { crossings } from './navigation'
import { charts } from '../data/charts'
import { point, dist, stream, type Point } from '../core/math'
import { type Bag, type Vitals, items } from '../data/catalog'
import { home, gates, regionAt } from '../data/regions'
import { enemies, nodes, tune, spirits, radius } from '../data/world'
import { type Ground, groundY, terrain, slope } from './terrain'

export type Mode = 'survival' | 'creative'
export type Route = 'boat' | 'signal'
export interface Placed extends Point {
  id: string
  kind: string
  angle: number
  level: number
  scale: number
  stock: number
  next: number
  fixedY?: number
}
export interface Friend extends Point {
  id: string
  bond: number
  fed: number
  rewarded: boolean
  met: boolean
  requestAt: number
  helped: number
  facing: number
}
export type Intent = 'idle' | 'chase' | 'aim' | 'rush' | 'rest' | 'hurt' | 'return' | 'dead'
export interface Enemy extends Point {
  id: string
  kind: string
  hp: number
  nest: Point
  intent: Intent
  timer: number
  aim: Point
  facing: number
  again: number
  pattern: number
  raid: boolean
}
export interface Bolt extends Point {
  dx: number
  dz: number
  power: number
  remaining: number
  foe: boolean
  push: number
  owner: string
}
export interface PainterChange {
  i: number
  before: number
  after: number
  soil: number
  newSoil: number
}
export interface Edit {
  label: string
  index?: number
  cells?: PainterChange[]
  old?: Placed
  now?: Placed
  sea?: [number, number]
}
export type Book = {
  areas: number[]
  nodes: string[]
  creatures: string[]
  recipes: string[]
  endings: Route[]
}
export type Archive = { book: Book; tokens: number; legacy: number[]; stamps: string[] }
export type LogEntry = { at: number; text: string; category: '行程' | '状态' | '营地' | '战斗' | '岛灵' }
export interface IslandSave {
  id: number
  sky?: { weather: number; time: number; sky: number; active: boolean }
  ground?: Ground
  objects: Placed[]
  enemies: Enemy[]
  known: string[]
  undo: Edit[]
  redo: Edit[]
}
export const blankAtlas = (legacy = false) => ({
  current: 0,
  visited: [0],
  homeZones: [] as number[],
  steps: charts.map(() => 0),
  found: [] as number[],
  maps: [] as IslandSave[],
  baseWeather: 0,
  legacy,
  carryUntil: 0,
  supplies: {} as Bag,
})
export type Atlas = ReturnType<typeof blankAtlas>
export interface World {
  atlas: Atlas
  passage: Passage
  saveVersion: number
  mode: Mode
  seed: number
  rng: number
  name: string
  clock: number
  fraction: number
  weather: number
  forecast: number
  ground: Ground
  objects: Placed[]
  serial: number
  player: Point & {
    stats: Vitals
    bag: Bag
    tools: Bag
    weapon: string
    facing: number
    warmUntil: number
    cool: number
    dodge: number
    evadeCd: number
    evadeDir: Point
    invuln: number
    attack: number
    armed: string
    target: Point
  }
  store: Bag
  enemies: Enemy[]
  bolts: Bolt[]
  friends: Friend[]
  book: Book
  known: string[]
  gates: boolean[]
  boat: number
  beacon: number
  tones: number[]
  read: boolean
  ending: Route | null
  track: Route
  follower: string
  raid: number
  raidWon: boolean
  journal: LogEntry[]
  serialDay: number
  rescueCount: number
  legacy: number
  lesson: number
  scenes: string[]
  editor: { exploring: boolean; time: number; sky: number; active: boolean; undo: Edit[]; redo: Edit[] }
}
export function emptyBook(): Book {
  return { areas: [], nodes: [], creatures: [], recipes: [], endings: [] }
}
export function newArchive(): Archive {
  return { book: emptyBook(), legacy: [0], tokens: 0, stamps: [] }
}
export function learn<T>(array: T[], value: T) {
  if (!array.includes(value)) array.push(value)
}
export function log(w: World, text: string, category: LogEntry['category'] = '行程') {
  w.journal.unshift({ at: w.clock, text, category })
  if (w.journal.length > 150) w.journal.length = 150
}
export function object(kind: string, id: string, x: number, z: number, scale = 1, angle = 0): Placed {
  return { id, kind, x, z, scale, angle, stock: nodes[kind]?.stock ?? 0, next: 0, level: 1 }
}
export function enemy(kind: string, id: string, x: number, z: number, raid = false): Enemy {
  return {
    kind,
    id,
    x,
    z,
    nest: point(x, z),
    hp: enemies[kind].hp,
    intent: 'idle',
    timer: 0,
    aim: point(x, z),
    again: 0,
    facing: 0,
    pattern: 0,
    raid,
  }
}
import { populate } from './foraging'
export function makeWorld(mode: Mode, seed: number, legacy = 0, name = '', level: Difficulty = 1): World {
  seed = seed >>> 0 || 1
  const rng = stream(seed)
  const g = terrain(seed, false, level)
  const objects: Placed[] = []
  const put = (id: string, kind: string, x: number, z: number, scale = 1, angle = 0) => {
    const a = object(kind, id, x, z, scale, angle)
    objects.push(a)
    return a
  }
  // Fixed silhouettes keep each landmark recognisable across seeds.
  put('camp-hut', 'hut', -2.71, 7.39, 0.93, 0.41)
  put('camp-fire', 'fire', 1.97, 10.36, 0.974)
  put('camp-bench', 'bench', 2.68, 7.49, 1.065, -0.36)
  put('wreck', 'boat', -2.264, 17.62, 1.038, -0.61).fixedY = 0.118
  put('jetty', 'dock', -0.212, 16.57, 1.024, 0.08).fixedY = 0.532
  put('start-wood', 'drift', -2.15, 10.576, 1.019, -0.24)
  put('start-stone', 'stone', -4.68, 10.857, 0.862)
  put('start-dew', 'palm', -5.156, 9.37, 1.07, -1.8)
  put('start-vine', 'vine', 4.506, 9.959, 0.944)
  put('start-shell', 'shell', 1.106, 14.806, 1.15)
  put('camp-flower', 'flowers', -1.106, 7.796, 0.822)
  put('camp-bush', 'bush', -4.22, 7.838, 1.292)
  put('camp-flower2', 'flowers', 3.584, 8.01, 1)
  put('camp-flower3', 'flowers', -2.739, 9.138, 0.826)
  put('camp-palm', 'palm', 4.56, 6.33, 0.982, 0.363)
  put('camp-star', 'starfish', 4.846, 14.989, 0.788)
  put('camp-bell', 'bell', -6.44, 6.047, 0.912)
  const spreads: Record<string, number[][]> = {
    drift: [
      [-7.6, 9.41],
      [-14.54, 13.12],
      [-10.8, 5.52],
      [-17.36, 9.825],
      [6.7, 13.68],
    ],
    stone: [
      [-7.6, 13.81],
      [-15.77, 5.58],
      [8.72, 5.69],
      [17.494, 9.64],
      [-13.5, -3.46],
    ],
    palm: [
      [-8.23, 6.62],
      [-9.6, 11.46],
      [-13.525, 6.3],
      [-17.588, 8.65],
      [-14.26, 14.6],
      [6.08, 11.697],
      [14.88, 13.958],
    ],
    shell: [
      [-9.87, 14.874],
      [-18.199, 11.656],
      [-5.718, 13.27],
      [11.841, 14.889],
    ],
    shoal: [
      [-12.912, 16.391],
      [-18.952, 7.695],
      [-7.456, 15.693],
    ],
    mint: [
      [7.21, 8.436],
      [12.32, 11.745],
      [17.684, 8.249],
      [13.256, 4.888],
    ],
    root: [
      [8.496, 11.419],
      [15.349, 7.769],
      [11.348, 5.827],
      [12.156, 13.656],
    ],
    herb: [
      [6.424, 6.34],
      [9.716, 9.04],
      [15.818, 11.41],
      [14.63, 5.413],
    ],
    vine: [
      [8.773, 13.212],
      [13.487, 9.2],
      [9.77, 4.582],
      [-15.148, -5.537],
      [-9.128, -5.68],
      [-8.125, -9.086],
    ],
    cedar: [
      [-11.458, -4.367],
      [-7.1, -6.416],
      [-16.87, -8.792],
      [-13.032, -10.64],
      [-9.391, -11.887],
      [-15.427, -11.032],
    ],
    sap: [
      [-14.313, -4.652],
      [-10.53, -7.77],
      [-6.217, -9.423],
      [-16.811, -6.761],
    ],
    berry: [
      [-8.691, -4.16],
      [-14.948, -8.533],
      [-10.745, -10.329],
    ],
    crystal: [
      [9.332, -3.526],
      [15.346, -7.824],
      [11.134, -10.49],
      [7.558, -8.257],
      [-3.581, -18.45],
    ],
    ore: [
      [12.826, -4.815],
      [6.726, -5.578],
      [14.273, -9.281],
      [10.129, -7.231],
    ],
    relic: [
      [8.763, -6.254],
      [12.861, -10.93],
      [16.392, -5.565],
    ],
  }
  for (const [kind, points] of Object.entries(spreads))
    for (const [i, [x, z]] of points.entries()) {
      let px = x,
        pz = z
      if (kind === 'shoal') {
        // Keep shallow fishing sites reachable even when a seeded ripple changes the beach.
        for (let n = 0; n < 40 && groundY(g, px, pz) > -0.19; n++) {
          px += (px + 12) * 0.018
          pz += (pz - 9) * 0.018
        }
        for (let n = 0; n < 40 && groundY(g, px, pz) < -0.31; n++) {
          px += (-12 - px) * 0.016
          pz += (9 - pz) * 0.016
        }
      }
      const a = put(kind + i, kind, px, pz, 0.87 + rng() * 0.29, (rng() - 0.5) * 1.8)
      if (kind === 'shoal') {
        a.fixedY = Math.max(groundY(g, px, pz), 0.012)
        a.scale = 1.12
      }
    }
  for (const [i, p] of gates.entries()) {
    put(`lock${i}`, ['broken', 'arch', 'lift'][i], p.x, p.z, i === 1 ? 1.025 : 1.034, i === 2 ? 0.654 : 0)
  }
  for (let i = 0; i < 12; i++) {
    const a = -1.593 + i * 0.283
    const x = 11 + Math.sin(a) * 6.919,
      z = -7.336 - Math.cos(a) * 5.43
    if (x < 7 && z > -11.783) continue
    put(`pillar${i}`, 'geode', x, z, 0.796 + 0.223 * Math.cos(4 * i), -a)
  }
  put('obelisk', 'obelisk', 12.256, -7.618, 1.103, -0.32)
  put('tower', 'signal', 0, -19.778, 1.15)
  put('chime1', 'bell', -2.34, -17.298, 1.06, 0.414)
  put('chime2', 'bell', 2.37, -17.298, 1.06, -0.414)
  put('chime3', 'bell', 0, -15.874, 1.06)
  populate(0, seed, g, objects)
  // Small, instanced dressing is generated once and stored so creative edits persist.
  for (let i = 0; i < 286; i++) {
    const x = rng() * 43 - 21.5,
      z = rng() * 42 - 24,
      pc = point(x, z),
      h = groundY(g, x, z)
    if (
      dist(pc, home) < 6.47 ||
      objects.some((o) => dist(o, pc) < radius(o.kind) * 0.85 + 0.31) ||
      gates.some((a) => dist(a, pc) < 2.2)
    )
      continue
    const area = regionAt(pc)
    if (h > 0.21) {
      let kind = ['bush', 'flowers', 'rock', 'bush', 'flowers', 'bush'][i % 6]
      if (area === 1 && i % 3 === 0) kind = 'starfish'
      if (area === 4 && i % 3 === 1) kind = 'rock'
      const scale = 0.35 + rng() * 0.703,
        angle = rng() * 6
      if (slope(g, x, z, 0.13 * scale).range < 0.41) put(`flora${i}`, kind, x, z, scale, angle)
    } else if (h > -0.99 && h < -0.12 && i % 2 === 0) {
      put(`reef${i}`, i % 4 === 0 ? 'rock' : 'coral', x, z, 0.58 + rng() * 0.62, rng() * 3).fixedY = -0.281
    }
  }
  const pals: Friend[] = Object.keys(spirits).map((id, i) => ({
    id,
    x: [1.05, 11.8, 6.32][i],
    z: [11.24, 8.411, -7.43][i],
    bond: 0,
    fed: -9999,
    requestAt: 0,
    rewarded: false,
    met: i === 0,
    helped: -1,
    facing: 0,
  }))
  const bag: Bag = { water: 3, roast: 2, wrap: 1 }
  const tools: Bag = {}
  if (legacy === 1) {
    bag.water += 2
    bag.stew = 1
  }
  if (legacy === 2) {
    pals[0].bond = 2
    pals[0].rewarded = true
  }
  if (legacy === 3) tools.pack = items.pack.life ?? 1
  const w: World = {
    atlas: blankAtlas(),
    passage: freshPassage(level),
    saveVersion: tune.saveVersion,
    mode,
    seed,
    rng: seed,
    name: name.trim().slice(0, 20) || (mode === 'survival' ? '初醒海湾' : '无人群岛'),
    clock: tune.start,
    fraction: 0,
    weather: 0,
    forecast: 1,
    ground: g,
    objects,
    serial: 1,
    player: {
      x: 0,
      z: 10,
      stats: { hp: 100, food: 94, water: 92, mind: 90, tired: 9, temp: 36.6, wound: 0, injury: 0 },
      bag,
      tools,
      weapon: 'hand',
      facing: 0.24,
      warmUntil: 0,
      cool: 0,
      dodge: 0,
      evadeCd: 0,
      evadeDir: point(0, 1),
      invuln: 0,
      attack: 0,
      armed: 'hand',
      target: point(0, 0),
    },
    store: {},
    enemies: [
      enemy('crab', 'red1', -10.91, 9.04),
      enemy('crab', 'red2', -14.741, 10.676),
      enemy('viper', 'red3', 13.88, 9.881),
      enemy('thorn', 'thorn1', -12.327, -6.21),
      enemy('tiger', 'thorn2', -8.727, -9.568),
      enemy('puff', 'puff1', 11.263, -5.72),
      enemy('puff', 'puff2', 13.217, -8.216),
      enemy('warden', 'guard', 1.256, -18.245),
    ],
    bolts: [],
    friends: pals,
    book: { ...emptyBook(), areas: [0], creatures: ['ruan', 'tuan'] },
    known: [],
    gates: [false, false, false],
    boat: 0,
    beacon: 0,
    tones: [],
    read: false,
    ending: null,
    track: 'boat',
    follower: legacy === 2 ? 'tuan' : '',
    raid: 0,
    raidWon: false,
    journal: [],
    serialDay: -1,
    rescueCount: 0,
    legacy,
    lesson: 0,
    scenes: [],
    editor: { exploring: false, time: 630, sky: 0, active: true, undo: [], redo: [] },
  }
  log(w, '浪把你送到岛上，潮团留下了半张湿漉漉的海图。先找找身旁的漂流木吧。')
  if (mode === 'creative') return toCreative(w, w.name)
  return w
}
export function toCreative(source: World, name: string): World {
  const w = structuredClone(source)
  w.mode = 'creative'
  w.passage = { ...freshPassage(w.passage.level), oldShores: w.passage.oldShores, guide: false }
  w.name = name.trim().slice(0, 20) || '我的群岛'
  const { current, maps } = w.atlas
  w.atlas = { ...blankAtlas(), current, maps, visited: [current] }
  for (const map of maps) {
    map.enemies = []
    map.known = []
    map.undo = []
    map.redo = []
  }
  w.editor = {
    exploring: false,
    active: true,
    sky: 0,
    time: source.mode === 'survival' ? source.clock % 1440 : source.editor.time,
    undo: [],
    redo: [],
  }
  w.ending = null
  w.bolts = []
  w.enemies = []
  w.raid = 0
  w.lesson = 5
  w.follower = ''
  w.known = []
  w.player.stats = { hp: 100, water: 100, food: 100, mind: 100, tired: 0, temp: 36.6, wound: 0, injury: 0 }
  w.player.weapon = 'spear'
  for (const [id, info] of Object.entries(items)) if (info.life) w.player.tools[id] = info.life
  w.player.bag.ammo = 32
  // The copy owns each rebuilt span, even when the player copied from offshore.
  const base = current ? maps.find((m) => m.id === 0)?.objects : w.objects
  if (base)
    for (let i = 0; i < 3; i++)
      if (w.gates[i]) {
        const [a, b] = crossings[i],
          lock = base.findIndex((o) => o.id === `lock${i}`)
        if (lock >= 0) {
          if (i === 1) base[lock].level = 2
          else base.splice(lock, 1)
        }
        base.push(
          object(
            'bridge',
            `span${i}`,
            (a.x + b.x) / 2,
            (a.z + b.z) / 2,
            dist(a, b) / 5.06,
            Math.atan2(b.x - a.x, b.z - a.z),
          ),
        )
        w.gates[i] = false
      }
  for (const o of w.objects) if (o.id.startsWith('chime')) o.level = Number(o.id.at(-1))
  for (const o of w.objects) {
    if (nodes[o.kind]) o.stock = nodes[o.kind].stock
  }
  return w
}
export const day = (w: World) => 1 + Math.floor(w.clock / 1440)
export const minute = (w: World) => (w.mode === 'creative' ? w.editor.time : w.clock % 1440)
export const exploring = (w: World) => w.mode === 'survival' || w.editor.exploring
export const origin = (w: World) => {
  const [x, z] = charts[w.atlas.current].shore[0]
  return point(x, z)
}
export const shelterRadius = (w: World) => (w.atlas.current ? 2.8 : tune.safe)
export const atCamp = (w: World) => !w.atlas.current && dist(home, w.player) <= tune.safe
export const protectedAt = (w: World, p: Point) => dist(origin(w), p) <= shelterRadius(w)
export const activeFriends = (w: World) =>
  w.atlas.current ? w.friends.filter((f) => f.id === w.follower) : w.friends
export const near = (w: World, o: Point, r = tune.reach) =>
  dist(w.player, o) <=
  (r === tune.reach && 'kind' in o && nodes[String(o.kind)]?.marine
    ? Math.min(r, w.player.tools.goggles ? 1.45 : 0.93)
    : r)
export const findBy = (w: World, id: string) => w.objects.find((o) => o.id === id)
export const located = (w: World, kind: string) => w.objects.filter((o) => o.kind === kind)
export const level = (w: World, kind: string) =>
  w.objects.reduce((n, o) => (o.kind === kind ? Math.max(n, o.level) : n), 0)
export function formatTime(minutes: number) {
  const m = Math.floor(minutes) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
export function capacity(w: World) {
  return tune.capacity + (w.player.tools.pack ? tune.extraPack : 0)
}
