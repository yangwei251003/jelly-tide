import { zlibSync, unzlibSync, strToU8, strFromU8 } from 'fflate'
import { N } from './terrain'
import type { World, IslandSave, Edit, PainterChange } from './state'

// Store the island underfoot in the slot itself. Parked islands are immutable
// during play and can be shared by consecutive snapshots of the SAME slot.
// No state, history or map key is shared across two save slots.
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type Entry = [number, number]
interface Manifest {
  body: string
  refs: Entry[]
}
export const maxFile = 32_000_000
export const maxSamples = 2_700_000
const sites = N * N
function base64(data: Uint8Array) {
  let s = ''
  for (let i = 0; i < data.length; i += 8192) s += String.fromCharCode(...data.subarray(i, i + 8192))
  return btoa(s)
}
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const pack = (s: string) => `z${base64(zlibSync(strToU8(s), { level: 4 }))}`
function unpack(s: string) {
  if (!s.startsWith('z')) return s
  return strFromU8(unzlibSync(bytes(s.slice(1))))
}
const mm = (y: number) => Number.isFinite(y) && y >= -4 && y <= 7 && Math.round(1000 * y) / 1000 === y
// A stroke changes positions, heights, and soil. All three arrays are kept
// losslessly. Foreign files with finer precision keep their literal numbers.
function stroke(cells: PainterChange[]) {
  if (cells.length < 15 || !cells.every((c) => mm(c.before) && mm(c.after))) return cells
  const n = cells.length,
    b = new Uint8Array(7 * n),
    data = new DataView(b.buffer)
  let last = 0
  for (let i = 0; i < n; i++) {
    const c = cells[i]
    data.setInt16(2 * i, c.i - last, true)
    data.setInt16(2 * (i + n), Math.round(1000 * c.before), true)
    data.setInt16(2 * (i + 2 * n), Math.round(1000 * c.after), true)
    b[6 * n + i] = 16 * c.soil + c.newSoil
    last = c.i
  }
  return `~${base64(b)}`
}
function encodeHistory(h: Edit[]) {
  return h.map((o) => (o.cells ? { ...o, cells: stroke(o.cells) } : o))
}
function encodeHeight(h: number[]) {
  if (!h.every(mm)) return h
  const b = new Uint8Array(2 * h.length),
    data = new DataView(b.buffer)
  let last = 0
  for (let i = 0; i < h.length; i++) {
    const value = Math.round(h[i] * 1000)
    data.setInt16(2 * i, value - last, true)
    last = value
  }
  return `~${base64(b)}`
}
const encodeGround = (g: World['ground']) => ({
  ...g,
  height: encodeHeight(g.height),
  paint: `~${base64(Uint8Array.from(g.paint))}`,
})
function encodeParked(m: IslandSave) {
  return {
    ...m,
    ground: m.ground && encodeGround(m.ground),
    undo: encodeHistory(m.undo),
    redo: encodeHistory(m.redo),
  }
}
function encodeBase(w: World, maps: unknown[]) {
  return {
    ...w,
    ground: encodeGround(w.ground),
    editor: { ...w.editor, undo: encodeHistory(w.editor.undo), redo: encodeHistory(w.editor.redo) },
    atlas: { ...w.atlas, maps },
  }
}
export function fileJSON(w: World) {
  const count = [w.editor, ...w.atlas.maps].reduce(
    (n, h) => n + [...h.undo, ...h.redo].reduce((total, c) => total + (c.cells?.length ?? 0), 0),
    0,
  )
  const text =
    count > 130000 ? JSON.stringify(encodeBase(w, w.atlas.maps.map(encodeParked))) : JSON.stringify(w)
  if (strToU8(text).length >= maxFile) throw Error('文件超出导入上限，请减少最近的大范围笔迹后重试')
  return text
}
function compact(v: unknown): v is string {
  return typeof v === 'string' && v.startsWith('~')
}
function sized(s: string, max: number, stride: number) {
  if (s.length > max * stride * 2 + 5) throw Error('压缩地形超出范围')
  const b = bytes(s.slice(1))
  if (b.length % stride || b.length / stride > max) throw Error('压缩地形数据不完整')
  return b
}
export function expand(w: World) {
  let budget = maxSamples
  function history(h: Edit[]) {
    if (!Array.isArray(h)) return
    for (const e of h) {
      if (!compact(e?.cells)) {
        budget -= e?.cells?.length ?? 0
        continue
      }
      const b = sized(e.cells, sites, 7),
        n = b.length / 7
      budget -= n
      if (budget < 0) throw Error('地图编辑历史过长')
      const data = new DataView(b.buffer, b.byteOffset, b.byteLength)
      let pos = 0
      e.cells = Array.from({ length: n }, (_, i) => {
        pos += data.getInt16(2 * i, true)
        return {
          i: pos,
          before: data.getInt16(2 * (n + i), true) / 1000,
          after: data.getInt16(2 * (n * 2 + i), true) / 1000,
          soil: b[n * 6 + i] >> 4,
          newSoil: b[n * 6 + i] & 15,
        }
      })
    }
  }
  function island(g: World['ground'] | undefined, h: World['editor'] | IslandSave) {
    if (g && compact(g.height)) {
      const b = sized(g.height, sites, 2)
      const data = new DataView(b.buffer, b.byteOffset, b.byteLength)
      let value = 0
      g.height = Array.from({ length: b.length / 2 }, (_, i) => {
        value += data.getInt16(2 * i, true)
        return value / 1000
      })
    }
    if (g && compact(g.paint)) g.paint = Array.from(sized(g.paint, sites, 1))
    history(h?.undo)
    history(h?.redo)
  }
  island(w?.ground, w?.editor)
  if (Array.isArray(w?.atlas?.maps)) for (const m of w.atlas.maps) island(m?.ground, m)
  if (budget < 0) throw Error('地图编辑历史过长')
  return w
}
const name = (slot: string, [id, version]: Entry) => `${slot}.island.${id}.${version}`
function manifest(raw: string | null): Manifest | undefined {
  if (!raw?.startsWith('i')) return
  const o: Manifest = JSON.parse(raw.slice(1))
  if (
    typeof o.body !== 'string' ||
    !Array.isArray(o.refs) ||
    o.refs.length > 18 ||
    !o.refs.every(([id, v]) => Number.isInteger(id) && id >= 0 && id < 19 && [0, 1, 2].includes(v))
  )
    throw Error('岛屿索引异常')
  return o
}
export function snapshotKeys(slot: string, raw: string | null) {
  try {
    return manifest(raw)?.refs.map((e) => name(slot, e)) ?? []
  } catch {
    return []
  }
}
export function retrieve(db: Store, id: string, raw: string) {
  const m = manifest(raw)
  if (!m) return unpack(raw)
  const world = JSON.parse(unpack(m.body))
  if (world?.atlas?.maps?.length !== 0) throw Error('重复的岛屿索引')
  let budget = maxFile
  world.atlas.maps = m.refs.map((ref) => {
    const body = db.getItem(name(id, ref))
    if (!body) throw Error('岛屿副本缺失')
    const s = unpack(body)
    budget -= s.length
    if (budget < 0) throw Error('岛屿文件过大')
    const map = JSON.parse(s)
    if (map.id !== ref[0]) throw Error('岛屿编号不匹配')
    return map
  })
  return JSON.stringify(world)
}

const compressed = new WeakMap<IslandSave, { original: string; raw: string }>()
function snapshot(m: IslandSave) {
  const saved = compressed.get(m)
  const original = JSON.stringify(m)
  if (saved?.original === original) return saved.raw
  const raw = pack(JSON.stringify(encodeParked(m)))
  compressed.set(m, { original, raw })
  return raw
}
// Write every changed island to a free third copy before publishing the manifest.
// A failed storage write therefore cannot invalidate either recovery generation.
export function stageSnapshot(db: Store, id: string, w: World, old: string | null, backup: string | null) {
  const protectedKeys = new Set([...snapshotKeys(id, old), ...snapshotKeys(id, backup)])
  const refs: Entry[] = [],
    dirty: string[] = []
  const clean = (current: string | null, prior: string | null) => {
    const keep = new Set([...snapshotKeys(id, current), ...snapshotKeys(id, prior)])
    for (const key of [...protectedKeys, ...dirty]) if (!keep.has(key)) db.removeItem(key)
  }
  const rollback = () => clean(old, backup)
  try {
    for (const m of w.atlas.maps) {
      const body = snapshot(m),
        candidates: Entry[] = [0, 1, 2].map((n) => [m.id, n])
      const same = candidates.find((ref) => db.getItem(name(id, ref)) === body)
      if (same) {
        refs.push(same)
        continue
      }
      const chosen = candidates.find((ref) => !protectedKeys.has(name(id, ref)))
      if (!chosen) throw Error('岛屿副本冲突')
      const key = name(id, chosen)
      db.setItem(key, body)
      dirty.push(key)
      if (db.getItem(key) !== body) throw Error('岛屿写入失败')
      refs.push(chosen)
    }
    const body = pack(JSON.stringify(encodeBase(w, [])))
    return { raw: refs.length ? `i${JSON.stringify({ body, refs })}` : body, rollback, clean }
  } catch (err) {
    rollback()
    throw err
  }
}
