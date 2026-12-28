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
  const { pass, immersion } = await get('game/navigation')
  const { dist } = await get('core/math')
  const seeds = Array.from({ length: 101 }, (_, i) => 7654345 + i * 809)
  const rows = charts.slice(1).map((c) => ({
    id: c.id,
    name: c.name,
    maps: 0,
    aims: 0,
    walks: 0,
    runs: 0,
    alreadyClose: 0,
    arrivals: 0,
    steps: 0,
    marine: 0,
    wetSteps: 0,
  }))
  const issues = []
  for (const seed of seeds) {
    for (const row of rows) {
      const c = charts[row.id],
        map = generateIsland(seed, c.id)
      // Keep survival collision, fatigue, weather, and terrain. Hold the clock and combat
      // still to isolate the real 60 Hz walking loop from supplies, knockback, and rescue.
      const w = makeWorld('survival', seed)
      Object.assign(w, {
        ground: map.ground,
        objects: map.objects,
        enemies: [],
        known: [],
        weather: c.weather,
        lesson: 3,
      })
      w.atlas.current = c.id
      Object.assign(w.player, origin(w))
      const g = new Game(w)
      row.maps++
      const points = w.objects.filter(
        (o) => nodes[o.kind] || o.id.startsWith('target-') || o.id === cacheId,
      )
      const landing = w.objects.find((o) => o.id === 'landing')
      // Visit all inland sites before returning to the pier. Each dive starts
      // with full stamina and includes the return leg. No teleport in transit.
      const dry = points.filter((o) => !nodes[o.kind]?.marine)
      const wet = points.filter((o) => nodes[o.kind]?.marine)
      const course = [...dry, landing, ...wet.flatMap((o) => [o, landing])]
      const p = w.player
      for (const [i, dst] of course.entries()) {
        row.aims++
        if (nodes[dst.kind]?.marine) {
          row.marine++
          w.passage.stamina = 100
        }
        if (near(w, dst)) {
          row.alreadyClose++
          continue
        }
        const at = [p.x, p.z]
        const report = (type) => {
          const fault = {
            seed,
            id: row.id,
            target: dst.id,
            type,
            at,
            end: [p.x, p.z],
            distance: dist(p, dst),
            sprint: g.sprint,
            remaining: g.path.length,
          }
          if (issues.length < 8) console.warn('motion', fault)
          issues.push(fault)
        }
        g.sprint = !!((seed + i) & 1)
        p.stats.tired = (seed + i) % 3 === 0 ? 87 : 0
        if (g.sprint) row.runs++
        else row.walks++
        const result = g.walkTo(dst, dst.id)
        if (!result.ok) {
          report('no path')
          break
        }
        let ticks = 0
        const water = g.waterPath
        while (g.path.length && ticks < 4600) {
          g.tick()
          row.steps++
          ticks++
          if (immersion(w) > 0.55) row.wetSteps++
          if (!pass(w, p, w.objects, 0, water)) {
            report('collision')
            break
          }
        }
        if (!near(w, dst) || g.arrived !== dst.id) {
          report('did not reach')
          break
        }
        row.arrivals++
        g.flush()
      }
    }
    if ((seed - seeds[0]) % (809 * 5) === 0)
      console.log('motion phases', rows[0].maps, 'of', seeds.length, 'issues', issues.length)
  }
  const totals = Object.fromEntries(
    Object.keys(rows[0])
      .slice(2)
      .map((k) => [k, rows.reduce((s, r) => s + r[k], 0)]),
  )
  console.log('motion', totals, 'issues', issues.length)
  await writeFile(
    process.env.TIDE_MARCH ?? 'docs/march.json',
    `${JSON.stringify({ seeds, rows, totals, issues }, null, 2)}\n`,
  )
  assert.equal(totals.maps, 18 * 101)
  assert.equal(issues.length, 0)
  assert.equal(totals.aims, totals.arrivals + totals.alreadyClose)
} finally {
  await vite.close()
}
