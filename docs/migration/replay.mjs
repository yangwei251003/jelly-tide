// Run from the 3.0.0 checkout. No browser or existing save is involved.
// Only read TypeScript sources from the exact previous public Git revision.
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { unzipSync } from 'fflate'
import { createServer } from 'vite'

const prev = 'c7d37c8adf4cb1858b46116d6b6ec0f3b7ffb521'
const files = unzipSync(
  execFileSync('git', ['archive', '--format=zip', prev, 'src/core', 'src/data', 'src/game'], {
    windowsHide: true,
    maxBuffer: 8e6,
  }),
)
mkdirSync('.local', { recursive: true })
const root = mkdtempSync('.local/history-')
for (const [name, bytes] of Object.entries(files)) {
  if (name.endsWith('/')) continue
  assert(/^src\/(core|data|game)\/[a-zA-Z0-9_-]+\.ts$/.test(name), name)
  const file = `${root}/${name}`
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, bytes, { flag: 'wx' })
}
const vite = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
})
const moduleSet = async (base) => {
  const api = {}
  for (const key of [
    'data/charts',
    'game/game',
    'game/state',
    'game/voyage',
    'game/editor',
    'game/islands',
    'game/save',
    'game/snapshots',
  ]) {
    Object.assign(api, await vite.ssrLoadModule(`${base}/src/${key}.ts`))
  }
  return api
}
const clean = (v) => JSON.parse(JSON.stringify(v))
function check(a, b, reason) {
  assert.deepEqual(clean(a), clean(b), reason)
}
const digest = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex')
function simulatedStore() {
  const records = new Map()
  return {
    getItem: (key) => records.get(key) ?? null,
    setItem: (key, s) => records.set(key, String(s)),
    removeItem: (key) => records.delete(key),
    values: () => [...records.entries()].sort(([a], [b]) => a.localeCompare(b)),
    total: () => [...records].reduce((t, [k, v]) => t + k.length + v.length, 0),
  }
}
function act(api, w, key, x, z) {
  const brush = new api.Editor(w)
  brush.size = 4
  brush.soil = 4
  brush.setTool(key)
  if (key === 'stamp') {
    brush.begin({ x: x + 11, z: z - 4 })
    brush.end()
  }
  brush.begin({ x, z }, 0.75)
  brush.drag({ x: x + 6, z: z + 2 }, 0.8)
  brush.end()
}
// In slot 5, change only objects on even-numbered map IDs. The 2.0 save
// should keep the original seed for unmodified terrain even with pending edits.
function addFlowers(old, w) {
  const e = new old.Editor(w)
  function move(x0, d) {
    for (let x = x0; Math.abs(x) <= 22; x += d) {
      for (let z = -18; z <= 18; z++)
        if (!e.check({ x, z })) {
          assert(e.place({ x, z }).ok)
          return
        }
    }
    throw Error('No position for flowers')
  }
  e.choose('flowers')
  assert.equal(e.tool, 'place')
  move(-18, 1)
  assert(e.transform(1.24, 0.72).ok)
  e.setTool('move')
  move(18, -1)
  assert(e.delete().ok)
  assert(e.back().ok)
  assert.equal(w.editor.redo.at(-1).label, '删除')
}
function create(old, slot, seed) {
  const mode = slot === 1 || slot === 2 ? 'survival' : 'creative'
  const w = old.makeWorld(mode, seed)
  new old.Game(w)
  const order = old.charts.map((c) => c.id)
  if (slot === 1) order.length = 2
  if (slot === 3) order.length = 1
  if (slot > 3) order.sort((a, b) => ((a * (slot + 1)) % 19) - ((b * (slot + 1)) % 19))
  for (const id of order) {
    if (id) {
      const go = old.travel(w, id)
      assert(go.ok, `${slot}/${id} ${go.text}`)
    }
    // Synthetic progress only, for testing migration of a full survival atlas.
    if (slot === 2 && id) w.atlas.steps[id] = old.charts[id].jobs.length
    if (slot === 6 || (slot === 5 && id % 2 === 1)) {
      const editor = new old.Editor(w)
      editor.lighting('time', (987 + id * 71) % 1440)
      editor.lighting('active', id % 2)
      editor.lighting('weather', (id + 3) % 4)
      editor.lighting('sky', (id + 1) % 4)
      editor.sea((id + 1) / 100)
      editor.end()
      const brushes = slot === 6 ? old.brushes : ['ridge', 'paint', 'channel']
      for (const [i, brush] of brushes.entries()) act(old, w, brush, -6 + i * 0.61, -3 + i * 0.29)
      for (let i = 0; i < (slot === 5 ? 1 : 3); i++) assert(editor.back().ok)
    }
    if (slot === 5 && id % 2 === 0) addFlowers(old, w)
    old.validate(w)
  }
  return w
}
function view(api, w, id) {
  const bank = id === w.atlas.current ? api.parkIsland(w) : w.atlas.maps.find((v) => v.id === id)
  const ground =
    bank.ground ??
    (api.profileOf ? api.chartTerrain(w.seed, id, api.profileOf(w, id)) : api.chartTerrain(w.seed, id))
  return { ...bank, ground }
}
const compare = (old, now, a, b) => {
  assert.equal(a.saveVersion, 3)
  assert.equal(b.saveVersion, 4)
  for (const k of Object.keys(a).filter((k) => !['saveVersion', 'atlas', 'objects'].includes(k))) {
    if (a[k] === undefined) assert.equal(b[k], undefined, k)
    else check(a[k], b[k], k)
  }
  const { maps: oldMaps, ...prior } = a.atlas
  const { maps: newMaps, ...updated } = b.atlas
  check(prior, updated, 'reached islands and investigation records')
  check(
    oldMaps.map((m) => m.id),
    newMaps.map((m) => m.id),
    'parked maps',
  )
  check([...a.atlas.visited].sort(), [...b.passage.oldShores].sort(), 'old coast flags')
  const results = []
  for (const id of a.atlas.visited) {
    const u = view(old, a, id),
      v = view(now, b, id)
    const extras = v.objects.slice(u.objects.length)
    if (id || a.mode !== 'survival') assert.equal(extras.length, 0)
    else assert(extras.length && extras.every((x) => x.id.startsWith('wild-')))
    const preserved = { ...v, objects: v.objects.slice(0, u.objects.length) }
    check(u, preserved, `retained island ${id}`)
    const fixed = u.ground
    assert.equal(fixed.height.length, 9409)
    assert.equal(fixed.paint.length, 9409)
    results.push({
      id,
      ground: digest([fixed.height, fixed.paint, fixed.sea]),
      seedOnly: a.atlas.maps.some((m) => m.id === id && !m.ground),
      objects: u.objects.length,
      added: extras.length,
      enemies: u.enemies.length,
      undo: u.undo.length,
      redo: u.redo.length,
    })
  }
  return results
}
function sail(old, now, a, b) {
  let moved = 0,
    backsteps = 0,
    restore = 0
  if (a.mode === 'creative') {
    for (const id of [...a.atlas.visited].reverse()) {
      if (a.atlas.current !== id) {
        assert(old.travel(a, id).ok)
        assert(now.travel(b, id).ok)
        moved++
      }
      const checkNow = () => {
        for (const k of ['editor', 'weather', 'ground', 'known', 'objects', 'enemies'])
          check(a[k], b[k], `${k} / island ${id}`)
      }
      checkNow()
      const editors = [new old.Editor(a), new now.Editor(b)]
      for (const redo of [true, false, true]) {
        while ((redo ? a.editor.redo : a.editor.undo).length) {
          for (const e of editors) assert(e.back(redo).ok)
          backsteps++
          checkNow()
        }
      }
      for (const [api, w] of [
        [old, a],
        [now, b],
      ]) {
        act(api, w, 'raise', -3, -2)
        act(api, w, 'restore', -3, -2)
      }
      restore++
      checkNow()
    }
  }
  return { moved, backsteps, restore }
}
function otherSlots(db, prefix, slot) {
  return digest(db.values().filter(([k]) => !k.startsWith(prefix + slot) && k !== `${prefix}last`))
}
function load(shelf, slot) {
  const { world, issue } = shelf.read(slot)
  assert(world && !issue, `slot ${slot} ${issue}`)
  return world
}
const sum = (list, key) => list.reduce((n, v) => n + Number(v[key]), 0)
try {
  const old = await moduleSet(`/${root}`),
    now = await moduleSet('')
  const runs = []
  const db = simulatedStore(),
    shelf = new old.Shelf(db)
  assert.equal(old.prefix, now.prefix)
  assert.equal(now.slots, 6)
  const seeds = [842719, 472046, 86404, 76411, 44187, 63234]
  for (const [k, seed] of seeds.entries()) {
    const slot = k + 1
    const w = create(old, slot, seed)
    shelf.write(slot, w)
    console.log('2.0 slot', slot, w.atlas.current, w.atlas.visited.length, db.total())
  }
  const charactersBefore = db.total()
  const original = db.values()
  const faces = []
  const storage = new now.Shelf(db)
  const worlds = new Map()
  for (let slot = 6; slot >= 1; slot--) {
    const a = load(shelf, slot)
    const untouched = otherSlots(db, old.prefix, slot)
    const b = load(storage, slot)
    const file = old.fileJSON(a)
    const uploaded = now.decode(file)
    check(uploaded, b, 'import vs local shelf')
    const shores = compare(old, now, a, b)
    for (let i = 0; i < 2; i++) {
      storage.write(slot, b)
      const copy = load(new now.Shelf(db), slot)
      check(copy, b, 'save/load stability')
      check(now.decode(now.fileJSON(copy)), b, 'JSON export/reimport')
    }
    worlds.set(slot, digest(clean(b)))
    assert.equal(untouched, otherSlots(db, old.prefix, slot))
    const journey = sail(old, now, a, b)
    const item = {
      slot,
      mode: b.mode,
      seed: b.seed,
      coasts: shores.length,
      originalBytes: Buffer.byteLength(file),
      ...journey,
      shores,
    }
    faces.push(...shores)
    runs.push(item)
    console.log(slot, journey)
  }
  for (const [slot, sha] of worlds) {
    assert.equal(digest(clean(load(new now.Shelf(db), slot))), sha)
  }
  assert(!db.values().some(([k]) => k.endsWith('.pending')))
  const stats = {
    slots: runs.length,
    coasts: faces.length,
    seedOnly: sum(faces, 'seedOnly'),
    heightValues: 9409 * faces.length,
    paintValues: 9409 * faces.length,
    objects: sum(faces, 'objects'),
    extras: sum(faces, 'added'),
    enemies: sum(faces, 'enemies'),
    undo: sum(faces, 'undo'),
    redo: sum(faces, 'redo'),
    moved: sum(runs, 'moved'),
    history: sum(runs, 'backsteps'),
    restore: sum(runs, 'restore'),
    charactersBefore,
    charactersAfter: db.total(),
  }
  assert.equal(stats.coasts, 79)
  assert.equal(stats.seedOnly, 43)
  assert.equal(stats.restore, 58)
  assert.equal(stats.moved, 54)
  assert.equal(stats.history, 684)
  const report = {
    source: prev,
    target: '3.0.0',
    from: 3,
    to: 4,
    notes:
      'Old and new modules under Vite in Node.js. Generated in memory, not browser storage. Slot 2 has artificial progress to unlock all coastlines. Each migrated world is saved twice before replaying any edits. Slot 5 alternates between terrain and object edits. Counts of compared grid positions are per coast at the point of upgrade.',
    stats,
    runs,
  }
  if (process.argv.includes('--browser-input')) {
    writeFileSync(
      '.local/replay-input.json',
      JSON.stringify({ original, expected: Object.fromEntries(worlds) }),
    )
  }
  console.log(stats)
  writeFileSync('.local/replay-result.json', `${JSON.stringify(report, null, 2)}\n`)
} finally {
  await vite.close()
}
