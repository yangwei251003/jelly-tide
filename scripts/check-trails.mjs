import { createServer } from 'vite'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const vite = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
})
try {
  const get = (name) => vite.ssrLoadModule(`/src/${name}.ts`)
  const { makeWorld, origin, near } = await get('game/state')
  const { generateIsland } = await get('game/islands')
  const { charts, cacheId } = await get('data/charts')
  const { Game } = await get('game/game')
  const { nodes } = await get('data/world')
  const { localFinds } = await get('game/foraging')
  const { pass } = await get('game/navigation')
  const { dist } = await get('core/math')

  // Each of the 101 possible shoreline phases, with one deterministic sample of foliage and supplies.
  const seeds = Array.from({ length: 101 }, (_, i) => 7654345 + i * 809)
  assert.equal(new Set(seeds.map((s) => s % 101)).size, 101)
  const rows = charts.slice(1).map((c) => ({
    id: c.id,
    name: c.name,
    maps: 0,
    tasks: 0,
    notes: 0,
    supplies: 0,
    returns: 0,
    segments: 0,
    samples: 0,
    marine: 0,
    waterSegments: 0,
    missing: 0,
  }))
  const issues = []
  for (const seed of seeds) {
    const w = makeWorld('survival', seed)
    for (const row of rows) {
      const c = charts[row.id]
      const map = generateIsland(seed, row.id)
      Object.assign(w, {
        ground: map.ground,
        objects: map.objects,
        enemies: map.enemies,
        known: [],
        weather: c.weather,
        lesson: 5,
      })
      w.atlas.current = c.id
      const home = origin(w)
      Object.assign(w.player, home)
      const g = new Game(w)
      row.maps++
      const report = (where, type, p) => {
        issues.push({ seed, island: c.id, where, type, x: p.x, z: p.z })
        if (issues.length < 8) console.warn('route check', issues.at(-1))
      }
      if (!pass(w, home)) report('landing', 'spawn', home)
      for (const creature of w.enemies) if (!pass(w, creature)) report(creature.id, 'spawn', creature)
      for (const kind of [...c.sources, ...localFinds(c.id)])
        if (!w.objects.some((o) => o.kind === kind)) {
          row.missing++
          report(kind, 'missing resource', home)
        }
      const waypoints = w.objects.filter(
        (o) => nodes[o.kind] || o.id.startsWith('target-') || o.id === cacheId,
      )
      waypoints.push({ ...home, id: '' })
      for (const dst of waypoints) {
        const kind = !dst.id
          ? 'returns'
          : dst.id === cacheId
            ? 'notes'
            : dst.id.startsWith('target-')
              ? 'tasks'
              : 'supplies'
        row[kind]++
        if (nodes[dst.kind]?.marine) row.marine++
        const result = g.walkTo(dst, dst.id)
        if (!result.ok) {
          report(dst.id, 'no path', dst)
          break
        }
        // Check the segments the pathfinder returns. No timers, combat, or manual steering here.
        const p = w.player
        let blocked = false
        for (const to of g.path) {
          row.segments++
          if (g.waterPath) row.waterSegments++
          for (let i = 1; i <= 8; i++) {
            const q = { x: p.x + ((to.x - p.x) * i) / 8, z: p.z + ((to.z - p.z) * i) / 8 }
            row.samples++
            if (!pass(w, q, w.objects, 0, g.waterPath) && !blocked) {
              blocked = true
              report(dst.id, 'blocked segment', q)
            }
          }
          Object.assign(p, to)
        }
        if (dst.id ? !near(w, dst) : dist(dst, p) > 0.381) report(dst.id, 'out of reach', p)
      }
    }
    if ((seed - seeds[0]) % (809 * 5) === 0)
      console.log('phases', rows[0].maps, 'of', seeds.length, 'issues', issues.length)
  }
  const totals = Object.fromEntries(
    Object.keys(rows[0])
      .slice(2)
      .map((k) => [k, rows.reduce((s, r) => s + r[k], 0)]),
  )
  const data = { seeds, rows, totals, issues }
  console.log('trails', totals, 'issues', issues.length)
  await writeFile(process.env.TIDE_TRAILS ?? 'docs/trails.json', `${JSON.stringify(data, null, 2)}\n`)
  assert.equal(totals.tasks, 69 * seeds.length)
  assert.equal(totals.notes, 18 * seeds.length)
  assert.equal(totals.returns, 18 * seeds.length)
  assert.equal(issues.length, 0)
} finally {
  await vite.close()
}
