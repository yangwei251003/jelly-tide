import { populate, localFinds } from './foraging'
import { firstDive, gearNames, surveyCredits } from '../data/reefs'
import { freshPosts } from '../data/tideposts'
import { freshPassage } from '../data/journey'
import { expand, maxFile, maxSamples, retrieve, stageSnapshot, snapshotKeys, type Store } from './snapshots'
import { items, vitals, weaponStats, type Bag } from '../data/catalog'
import { formerFauna } from '../data/fauna'
import { builds, library, tune, nodes, enemies, spirits } from '../data/world'
import { pass } from './navigation'
import { charts, cacheId, goalId } from '../data/charts'
import { N, extent, soils } from './terrain'
import {
  type Archive,
  type World,
  type Placed,
  type Book,
  blankAtlas,
  newArchive,
  makeWorld,
  learn,
} from './state'
import { clamp } from '../core/math'
export const prefix = 'jelly.tide.v2.'
export const slots = 6
export interface Options {
  volume: number
  music: number
  effects: number
  muted: boolean
  reduced: boolean
  quality: 'low' | 'medium' | 'high'
  large: boolean
  touch: boolean
  haptic: boolean
  saver: boolean
}
export const defaults: Options = {
  volume: 0.63,
  music: 0.42,
  effects: 0.78,
  muted: false,
  reduced: false,
  quality: 'high',
  large: false,
  touch: false,
  haptic: true,
  saver: false,
}
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
function ensure(test: unknown, msg = '数据字段无效'): asserts test {
  if (!test) throw new Error(msg)
}
const plain = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x)
const bounded = (n: number, lo: number, hi: number) => Number.isFinite(n) && n >= lo && n <= hi
const integer = (n: number, lo = 0, hi = 1000000000) => Number.isInteger(n) && bounded(n, lo, hi)
const key = (s: string, table: object) => typeof s === 'string' && Object.hasOwn(table, s)
const idOK = (s: string) => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(s)
const coordinate = (p: { x: number; z: number }) =>
  !!p && bounded(p.x, -extent, extent) && bounded(p.z, -extent, extent)
function list<T>(a: T[], max: number, test: (e: T) => boolean) {
  return Array.isArray(a) && a.length <= max && a.every(test)
}
function inventory(bag: Bag, gear = false) {
  return (
    plain(bag) &&
    Object.entries(bag).every(
      ([k, n]) => key(k, items) && !!items[k].life === gear && integer(n, 1, gear ? items[k].life : 10000),
    )
  )
}
function book(b: Book) {
  return (
    !!b &&
    list(b.areas, 6, (n) => integer(n, 0, 5)) &&
    list(b.nodes, 100, (s) => key(s, nodes)) &&
    list(b.creatures, 100, (s) => key(s, enemies) || key(s, spirits) || s === 'ruan') &&
    list(b.recipes, 100, (s) => key(s, items)) &&
    list(b.endings, 2, (s) => ['boat', 'signal'].includes(s))
  )
}
function placement(o: Placed) {
  if (!coordinate(o) || !idOK(o.id) || !library.includes(o.kind)) return false
  const maximum = builds[o.kind]
    ? 2
    : ['boat', 'signal', 'bell'].includes(o.kind)
      ? 3
      : o.kind === 'arch'
        ? 2
        : 1
  if (o.id.startsWith('chime') && (!/^chime[123]$/.test(o.id) || o.kind !== 'bell')) return false
  if (o.id.startsWith('lock') && !/^lock[012]$/.test(o.id)) return false
  if (o.id === 'player' || key(o.id, spirits)) return false
  return (
    bounded(o.scale, 0.16, 4.5) &&
    bounded(o.angle, -1000, 1000) &&
    integer(o.level, 1, maximum) &&
    integer(o.stock, 0, 50) &&
    integer(o.next) &&
    (o.fixedY === undefined || bounded(o.fixedY, -4, 7))
  )
}
function checkNumbers(obj: unknown, depth = 0) {
  ensure(depth < 18, '文件结构过深')
  if (typeof obj === 'number') ensure(Number.isFinite(obj) && Math.abs(obj) < 1e15)
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      ensure(!['__proto__', 'constructor', 'prototype'].includes(k))
      if (typeof v === 'string') ensure(v.length <= 1600)
      if ((v && typeof v === 'object') || typeof v === 'number') checkNumbers(v, depth + 1)
    }
  }
}
let example: World | undefined
function shape(obj: unknown, reference: unknown): boolean {
  if (Array.isArray(reference)) return Array.isArray(obj)
  if (plain(reference)) {
    if (!plain(obj)) return false
    return Object.keys(reference).every(
      (k) => ['bag', 'tools', 'ending', 'store'].includes(k) || shape(obj[k], reference[k]),
    )
  }
  return typeof obj === typeof reference
}
export function migrate(value: unknown) {
  ensure(plain(value) && typeof value.saveVersion === 'number', '这个文件没有可识别的存档版本')
  if (value.saveVersion === 1) {
    if (!Array.isArray(value.scenes)) value.scenes = []
    if (!Array.isArray(value.tones)) value.tones = []
    value.serialDay ??= -1
    if (plain(value.editor)) value.editor.redo ??= []
    value.saveVersion = 2
  }
  if (value.saveVersion === 2) {
    if (!value.atlas) {
      const a = blankAtlas(value.mode === 'survival')
      if (value.mode === 'survival' && plain(value.book) && Array.isArray(value.book.areas))
        a.homeZones = [...value.book.areas]
      a.baseWeather = Number(value.weather)
      value.atlas = a
    }
    if (plain(value.editor)) value.editor.exploring ??= false
    value.saveVersion = 3
  }
  if (value.saveVersion === 3) {
    // Parked, untouched islands in 2.x store their seed only. Never
    // reconstruct those from the enlarged 3.x coast (including Restore).
    if (!value.passage) {
      const flags = freshPassage()
      if (plain(value.atlas) && Array.isArray(value.atlas.maps)) {
        const atlas = value.atlas
        flags.oldShores = [
          Number(atlas.current),
          ...value.atlas.maps.map((m) => (plain(m) ? Number(m.id) : -1)),
        ]
      }
      flags.guide = value.mode === 'survival' && Number(value.lesson) < 5
      value.passage = flags
    }
    value.saveVersion = 4
  }
  if (value.saveVersion === 4 && plain(value.passage)) {
    value.passage.frights ??= []
    if (!Object.hasOwn(value.passage, 'fairways')) value.passage.fairways = []
    if (!Object.hasOwn(value.passage, 'posts')) value.passage.posts = freshPosts()
    if (!Object.hasOwn(value.passage, 'diving')) value.passage.diving = firstDive()
  }
  if (Array.isArray(value.objects)) {
    // The first island plans marked broken piers with a single bell.
    for (const o of value.objects) {
      if (!plain(o) || o.kind !== 'bell') continue
      if (o.id === 'lock0') o.kind = 'broken'
      if (o.id === 'lock2') {
        o.kind = 'lift'
        o.angle = 0.654
      }
    }
  }
  ensure(
    value.saveVersion === tune.saveVersion,
    Number(value.saveVersion) > tune.saveVersion
      ? '这个存档来自更新的版本，请先更新游戏'
      : '这个存档版本过旧，无法安全载入',
  )
  return value as unknown as World
}
function validAtlas(w: World) {
  const a = w.atlas
  const available = (id: number) => integer(id, 0, charts.length - 1)
  const unique = (s: number[]) => Array.isArray(s) && s.length === new Set(s).size
  ensure(
    available(a.current) && integer(a.baseWeather, 0, 3) && integer(a.carryUntil) && inventory(a.supplies),
    '航线参数无效',
  )
  ensure(
    list(a.visited, charts.length, available) && a.visited.includes(a.current) && unique(a.visited),
    '到访记录无效',
  )
  ensure(list(a.homeZones, 6, (i) => integer(i, 0, 5)) && unique(a.homeZones), '营地探索记录无效')
  ensure(
    list(a.found, charts.length, (i) => available(i) && i > 0 && a.visited.includes(i)) && unique(a.found),
    '遗物记录无效',
  )
  ensure(
    Array.isArray(a.steps) &&
      a.steps.length === charts.length &&
      a.steps.every((n, i) => integer(n, 0, charts[i].jobs.length) && (!n || a.visited.includes(i))),
    '航行任务无效',
  )
  const ids = a.maps.map((m) => m.id)
  let samples = 0
  for (const island of [w.editor, ...a.maps]) {
    for (const edits of [island.undo, island.redo]) {
      ensure(Array.isArray(edits) && edits.length <= tune.history, '编辑记录无效')
      for (const edit of edits) samples += edit.cells?.length ?? 0
    }
  }
  ensure(samples <= maxSamples, '地图的编辑历史过长，请先导出备份')
  ensure(
    unique(ids) &&
      !ids.includes(a.current) &&
      ids.every(available) &&
      a.visited.every((i) => i === a.current || ids.includes(i)),
    '分岛缓存和当前位置冲突',
  )
  if (w.mode === 'survival') {
    ensure(
      !w.editor.exploring &&
        a.visited.every((i) => {
          const f = charts[i].from
          return !f || a.steps[f] === charts[f].jobs.length
        }),
      '航线前置记录无效',
    )
  }
  for (const m of a.maps) {
    if (m.sky !== undefined)
      ensure(
        w.mode === 'creative' &&
          m.sky &&
          integer(m.sky.weather, 0, 3) &&
          bounded(m.sky.time, 0, 1439) &&
          integer(m.sky.sky, 0, 3) &&
          typeof m.sky.active === 'boolean',
        '分岛天气参数无效',
      )
    ensure(
      Array.isArray(m.undo) &&
        Array.isArray(m.redo) &&
        Array.isArray(m.known) &&
        (!m.ground || typeof m.ground === 'object'),
      '分岛缓存无效',
    )
    // The actor and global story are shared. Validate each island's own ID space,
    // geometry and command history; an unedited grid is deterministic on landing.
    validateWorld(
      {
        ...w,
        objects: m.objects,
        enemies: m.enemies,
        known: m.known,
        ground: m.ground ?? w.ground,
        atlas: { ...a, maps: [], current: m.id },
        editor: { ...w.editor, undo: m.undo, redo: m.redo },
      },
      true,
    )
  }
}
export function validate(w: World) {
  return validateWorld(w, false)
}
function validateWorld(w: World, parked: boolean) {
  example ??= makeWorld('survival', 562)
  ensure(shape(w, example), '存档缺少必要的世界或角色字段')
  ensure(
    ['survival', 'creative'].includes(w.mode) &&
      w.name.length <= 20 &&
      w.name.trim() &&
      integer(w.seed, 1, 4294967295) &&
      integer(w.rng, 1, 4294967295),
    '世界名称、模式或种子无效',
  )
  ensure(
    integer(w.clock) &&
      bounded(w.fraction, 0, 1) &&
      integer(w.weather, 0, 3) &&
      integer(w.forecast, 0, 3) &&
      integer(w.serial, 1) &&
      integer(w.lesson, 0, 5),
    '时间或天气无效',
  )
  if (!parked) {
    validAtlas(w)
    const t = w.passage
    const unique = (a: (string | number)[]) => a.length === new Set(a).size
    ensure(
      Array.isArray(t.posts) &&
        t.posts.length === charts.length &&
        t.posts.every(
          (v, i) =>
            integer(v, -1, 1 + Math.floor(w.clock / 1440)) && (v === 0 || w.atlas.found.includes(i)),
        ),
      '外岛修复或补给记录无效',
    )
    const { finds, kit, daily } = t.diving
    ensure(
      kit.length === gearNames.length &&
        list(kit, gearNames.length, (n) => integer(n, 0, 3)) &&
        list(
          finds,
          3 * charts.length,
          (i) =>
            integer(i, 0, 3 * charts.length - 1) &&
            w.atlas.visited.includes(Math.floor(i / 3)) &&
            (i % 3 !== 2 || finds.includes(i - 1)),
        ) &&
        unique(finds) &&
        (w.mode === 'creative' || surveyCredits(t.diving) >= 0) &&
        daily.length === charts.length &&
        daily.every(
          (stamp, i) =>
            integer(stamp, 0, 1 + Math.floor(w.clock / 1440)) &&
            (!stamp || (w.mode === 'survival' && finds.includes(i * 3))),
        ),
      '浅潜记录、勘探点或潜具等级无效',
    )
    ensure(
      list(
        t.fairways,
        charts.length,
        (id) => integer(id, 0, charts.length - 1) && finds.includes(id * 3 + 2),
      ) && unique(t.fairways),
      '顺潮航线缺少札记或存在重复记录',
    )
    ensure(
      typeof t.guide === 'boolean' &&
        typeof t.byWeight === 'boolean' &&
        integer(t.level, 0, 2) &&
        bounded(t.stamina, 0, 100) &&
        bounded(t.wet, 0, 120) &&
        bounded(t.strokes, 0, 60) &&
        list(t.pinned, 12, (k) => key(k, items)) &&
        unique(t.pinned) &&
        list(
          t.frights,
          3,
          (i) => [0, 10, 15].includes(i) && w.mode === 'survival' && w.atlas.visited.includes(i),
        ) &&
        unique(t.frights) &&
        list(
          t.crossed,
          charts.length,
          (i) => integer(i, 0, charts.length - 1) && w.atlas.visited.includes(i),
        ) &&
        unique(t.crossed) &&
        list(
          t.oldShores,
          charts.length,
          (i) =>
            integer(i, 0, charts.length - 1) &&
            (i === w.atlas.current || w.atlas.maps.some((m) => m.id === i)),
        ) &&
        unique(t.oldShores),
      '航行、难度或行囊记录无效',
    )
  }
  const p = w.player
  ensure(
    coordinate(p) &&
      coordinate(p.target) &&
      coordinate(p.evadeDir) &&
      inventory(p.tools, true) &&
      inventory(p.bag) &&
      inventory(w.store) &&
      key(p.weapon, weaponStats) &&
      key(p.armed, weaponStats),
    '角色或行囊数据有误',
  )
  ensure(
    integer(w.rescueCount) &&
      integer(w.raid) &&
      integer(w.serialDay, -1) &&
      integer(p.warmUntil) &&
      Number.isFinite(p.facing),
    '角色或营地计时无效',
  )
  ensure(
    ['cool', 'evadeCd', 'dodge', 'attack', 'invuln'].every((k) =>
      bounded(p[k as keyof typeof p] as number, 0, 20),
    ),
  )
  ensure(
    Object.entries(p.stats).every(
      ([k, v]) => key(k, vitals) && bounded(v, k === 'temp' ? 29 : 0, k === 'temp' ? 43 : 100),
    ),
    '角色状态超出范围',
  )
  const { ground: g, editor: e } = w
  ensure(
    g.paint.length === N * N &&
      g.height.length === N * N &&
      g.paint.every((v) => integer(v, 0, soils.length - 1)) &&
      g.height.every((v) => bounded(v, -4, 7)) &&
      bounded(g.sea, -2, 3) &&
      integer(g.revision),
    '地形的高度或地表数据有误',
  )
  ensure(
    list(w.objects, 2000, placement) && new Set(w.objects.map((o) => o.id)).size === w.objects.length,
    '摆放物的数据无效或编号重复',
  )
  ensure(
    list(
      w.enemies,
      60,
      (b) =>
        coordinate(b) &&
        coordinate(b.nest) &&
        coordinate(b.aim) &&
        idOK(b.id) &&
        key(b.kind, enemies) &&
        bounded(b.hp, 0, enemies[b.kind].hp) &&
        ['idle', 'chase', 'aim', 'rush', 'rest', 'hurt', 'return', 'dead'].includes(b.intent) &&
        bounded(b.timer, -1, 60) &&
        integer(b.again) &&
        integer(b.pattern) &&
        Number.isFinite(b.facing) &&
        typeof b.raid === 'boolean',
    ),
    '敌人数据有误',
  )
  ensure(
    list(
      w.bolts,
      200,
      (b) =>
        coordinate(b) &&
        idOK(b.owner) &&
        typeof b.foe === 'boolean' &&
        bounded(b.dx, -30, 30) &&
        bounded(b.dz, -30, 30) &&
        bounded(b.power, 0, 100) &&
        bounded(b.remaining, 0, 30) &&
        bounded(b.push, 0, 15),
    ),
  )
  ensure(
    list(
      w.friends,
      3,
      (f) =>
        coordinate(f) &&
        key(f.id, spirits) &&
        integer(f.bond, 0, 6) &&
        integer(f.fed, -9999) &&
        integer(f.helped, -1) &&
        integer(f.requestAt) &&
        Number.isFinite(f.facing) &&
        typeof f.met === 'boolean' &&
        typeof f.rewarded === 'boolean',
    ),
    '岛灵记录有误',
  )
  ensure(
    book(w.book) &&
      list(w.known, 2000, idOK) &&
      list(w.scenes, 200, idOK) &&
      w.gates.length === 3 &&
      w.gates.every((f) => typeof f === 'boolean') &&
      integer(w.boat, 0, 4) &&
      integer(w.beacon, 0, 3) &&
      list(w.tones, 3, (v) => integer(v, 0, 2)),
    '手记或路线进度有误',
  )
  ensure(
    ['boat', 'signal', null].includes(w.ending) &&
      ['boat', 'signal'].includes(w.track) &&
      (!w.follower || key(w.follower, spirits)) &&
      integer(w.legacy, 0, 3),
  )
  ensure(
    list(
      w.journal,
      160,
      (l) => !!l && typeof l.text === 'string' && typeof l.category === 'string' && integer(l.at),
    ),
    '日志数据有误',
  )
  const ids = new Set(w.objects.map((o) => o.id))
  for (const b of [...w.enemies, ...w.friends]) {
    ensure(b.id !== 'player' && !ids.has(b.id), '角色编号发生冲突')
    ids.add(b.id)
  }
  for (const o of w.objects) {
    if (/^[bc]\d+$/.test(o.id)) ensure(Number(o.id.slice(1)) < w.serial, '下一个物件编号冲突')
  }
  if (w.mode === 'survival') {
    const map = new Map(w.objects.map((o) => [o.id, o.kind]))
    if (w.atlas.current) {
      const c = charts[w.atlas.current]
      ensure(
        map.get('landing') === 'post' &&
          map.get(cacheId) === 'tarn' &&
          c.jobs.every((j, n) => map.get(goalId(n)) === j.kind),
        '外岛地标缺失',
      )
      ensure(
        c.creatures.every(([, k], n) =>
          w.enemies.some(
            (e) =>
              e.id === `sentry-${n}` &&
              e.kind === (w.passage.oldShores.includes(c.id) ? formerFauna[c.id][n] : k),
          ),
        ) && w.friends.length === 3,
        '外岛生物缺失',
      )
    } else {
      for (const o of example.objects) {
        if (o.id.startsWith('reef') || o.id.startsWith('flora') || o.id.startsWith('wild-')) continue
        ensure(map.get(o.id) === o.kind, '关键地标或资源点缺失')
      }
      ensure(
        w.friends.length === 3 &&
          example.enemies.every((a) =>
            w.enemies.some(
              (e) =>
                e.id === a.id &&
                e.kind ===
                  (w.passage.oldShores.includes(0)
                    ? a.id === 'red3'
                      ? 'crab'
                      : a.id === 'thorn2'
                        ? 'thorn'
                        : a.kind
                    : a.kind),
            ),
          ),
        '缺少关键生物',
      )
    }
    ensure(
      w.objects.every((o) => !nodes[o.kind] || o.stock > 0 || o.next > 0),
      '有资源点缺少再生时间',
    )
    ensure(
      (parked || pass(w, w.player, w.objects, 0, w.passage.wet > 0)) && p.stats.hp > 0,
      '角色位置不可达或生命数据无效',
    )
    ensure(!w.ending || w.book.endings.includes(w.ending), '结局记录不一致')
    ensure(!w.gates[2] || (w.gates[1] && w.read), '高地的解锁记录不完整')
    ensure(!w.gates[1] || w.gates[0], '洞窟的解锁记录不完整')
    ensure(!w.beacon || w.gates[2], '缺少通往信标的记录')
    ensure(e.undo.length + e.redo.length === 0, '生存档不能包含地形编辑历史')
  } else
    ensure(
      (!w.ending || w.book.endings.includes(w.ending)) &&
        w.enemies.every((e) => !e.raid) &&
        [0, 3].includes(w.friends.length),
      '创造模式的生物或结局记录异常',
    )
  ensure(
    integer(e.sky, 0, 3) && bounded(e.time, 0, 1439) && e.undo.length + e.redo.length <= tune.history,
    '编辑历史过长或场景数据有误',
  )
  for (const h of [...e.undo, ...e.redo]) {
    ensure(h && typeof h.label === 'string' && (h.old || h.now || h.cells || h.sea))
    ensure(Number(!!h.cells) + Number(!!h.sea) + Number(!!(h.old || h.now)) === 1, '编辑历史类型冲突')
    if (h.old && h.now)
      ensure(h.old.id === h.now.id && h.old.kind === h.now.kind, '编辑历史的物件编号不一致')
    if (h.index !== undefined) ensure(integer(h.index, 0, 2000))
    if (h.old) ensure(placement(h.old))
    if (h.now) ensure(placement(h.now))
    if (h.cells)
      ensure(
        list(
          h.cells,
          N * N,
          (c) =>
            !!c &&
            integer(c.i, 0, N * N - 1) &&
            bounded(c.before, -4, 7) &&
            bounded(c.after, -4, 7) &&
            integer(c.soil, 0, soils.length - 1) &&
            integer(c.newSoil, 0, soils.length - 1),
        ),
      )
    if (h.sea) ensure(h.sea.length === 2 && list(h.sea, 2, (n) => bounded(n, -2, 3)))
  }
  // Walk both reversible stacks without touching the live world.
  for (const history of [e.undo, e.redo]) {
    if (!history.length) continue
    const occupied = new Set(w.objects.map((o) => o.id))
    for (let j = history.length - 1; j >= 0; j--) {
      const h = history[j]
      const prev = history === e.undo ? h.now : h.old
      const next = history === e.undo ? h.old : h.now
      if (prev) ensure(occupied.delete(prev.id), '编辑记录中找不到待修改的物体')
      if (next) {
        ensure(!occupied.has(next.id), '编辑记录中存在重复物体')
        occupied.add(next.id)
      }
    }
  }
  return w
}
export function decode(json: string) {
  ensure(json.length < maxFile, '地图文件过大')
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    throw new Error('无法读取 JSON，文件可能已损坏')
  }
  expand(data as World)
  checkNumbers(data)
  const w = validate(migrate(data))
  // A veteran who has landed everywhere would have no source for new
  // recipes. Enrich only unoccupied sites on the survival home coast.
  // Do not regenerate the saved shoreline, rewrite the player's structures,
  // touch off-shore collections, or add anything to an edited world.
  if (w.mode === 'survival' && w.passage.oldShores.includes(0)) {
    const home = w.atlas.current ? w.atlas.maps.find((m) => !m.id) : w
    if (
      home?.ground &&
      home.objects.length + localFinds(0).length <= 2000 &&
      ![...home.objects, ...home.enemies, ...w.friends].some((o) => o.id.startsWith('wild-'))
    ) {
      populate(0, w.seed, home.ground, home.objects, [...home.enemies, ...w.friends, w.player])
      validate(w)
    }
  }
  return w
}
export class Shelf {
  private latest?: { id: string; raw: string; pieces: [string, string | null][] }
  constructor(private db: Store) {}
  private remember(id: string, raw: string) {
    this.latest = { id, raw, pieces: snapshotKeys(id, raw).map((k) => [k, this.db.getItem(k)]) }
  }
  private matches(id: string, raw: string) {
    const saved = this.latest
    return (
      saved?.id === id &&
      saved.raw === raw &&
      saved.pieces.every(([k, v]) => v != null && this.db.getItem(k) === v)
    )
  }
  read(slot: number) {
    const id = prefix + slot
    let issue = ''
    for (const suffix of ['', '.bak', '.pending']) {
      try {
        const raw = this.db.getItem(id + suffix)
        if (!raw) continue
        const world = decode(retrieve(this.db, id, raw))
        if (!suffix) this.remember(id, raw)
        return { world, issue: suffix ? '主存档异常，已从最近有效副本恢复。' : '' }
      } catch (e) {
        issue = errorText(e)
      }
    }
    return { world: null, issue: issue ? `无法载入。${issue}` : '' }
  }
  write(slot: number, w: World) {
    ensure(integer(slot, 1, slots), '槽位无效')
    validate(w)
    const id = prefix + slot,
      pending = `${id}.pending`,
      copy = `${id}.bak`
    const old = this.db.getItem(id),
      backup = this.db.getItem(copy)
    let staged: ReturnType<typeof stageSnapshot> | undefined
    let committed = false
    try {
      staged = stageSnapshot(this.db, id, w, old, backup)
      const { raw } = staged
      this.db.setItem(pending, raw)
      ensure(this.db.getItem(pending) === raw, '临时写入失败')
      let good = false
      if (old && old !== raw)
        try {
          if (!this.matches(id, old)) decode(retrieve(this.db, id, old))
          good = true
        } catch {
          good = false
        }
      if (good) this.db.setItem(copy, old!)
      else if (!backup) this.db.setItem(copy, raw)
      this.db.setItem(id, raw)
      committed = true
      this.remember(id, raw)
      staged.clean(raw, this.db.getItem(copy))
      this.db.setItem(`${prefix}last`, String(slot))
    } catch {
      if (!committed) {
        if (!backup && staged && this.db.getItem(copy) === staged.raw) this.db.removeItem(copy)
        staged?.rollback()
      }
      throw new Error('本机空间不足或浏览器禁止保存，请导出 JSON 备份')
    } finally {
      this.db.removeItem(pending)
    }
  }
  putJSON(slot: number, raw: string) {
    const world = decode(raw)
    this.write(slot, world)
    return world
  }
  last() {
    const n = Number(this.db.getItem(`${prefix}last`))
    return integer(n, 1, slots) ? n : 0
  }
  options(): Options {
    try {
      const o = JSON.parse(this.db.getItem(`${prefix}settings`) || 'null')
      if (plain(o)) {
        if (o.haptic === undefined) o.haptic = true
        if (o.saver === undefined) o.saver = false
      }
      if (!shape(o, defaults) || !['low', 'medium', 'high'].includes(o.quality)) return { ...defaults }
      return { ...o, volume: clamp(o.volume), music: clamp(o.music), effects: clamp(o.effects) }
    } catch {
      return { ...defaults }
    }
  }
  settings(o: Options) {
    this.db.setItem(`${prefix}settings`, JSON.stringify(o))
  }
  archive(): Archive {
    try {
      const a: Archive = JSON.parse(this.db.getItem(`${prefix}book`) || 'null')
      if (
        a &&
        book(a.book) &&
        integer(a.tokens) &&
        list(a.legacy, 4, (n) => integer(n, 0, 3)) &&
        list(a.stamps, 8192, (n) => typeof n === 'string')
      )
        return a
    } catch {
      return newArchive()
    }
    return newArchive()
  }
  register(w: World) {
    const a = this.archive()
    if (w.mode !== 'survival') return a
    for (const s of w.book.areas) learn(a.book.areas, s)
    for (const s of w.book.nodes) learn(a.book.nodes, s)
    for (const s of w.book.creatures) learn(a.book.creatures, s)
    for (const s of w.book.recipes) learn(a.book.recipes, s)
    for (const s of w.book.endings) learn(a.book.endings, s)
    const awards = [...w.book.endings, ...(w.rescueCount ? ['rescue'] : [])]
    for (const id of awards) {
      const stamp = `${w.seed}-${id}`
      if (a.stamps.includes(stamp)) continue
      learn(a.stamps, stamp)
      a.tokens++
      learn(a.legacy, 1)
      if (w.friends.some((f) => f.bond >= 2) || id === 'rescue') learn(a.legacy, 2)
      if (id !== 'rescue') learn(a.legacy, 3)
    }
    this.db.setItem(`${prefix}book`, JSON.stringify(a))
    return a
  }
}
