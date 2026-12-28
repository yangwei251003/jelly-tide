import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
})
try {
  const get = (file) => server.ssrLoadModule(`/src/${file}.ts`)
  const { makeWorld } = await get('game/state')
  const { Game } = await get('game/game')
  const { pass, inWater, crossings } = await get('game/navigation')
  const { dist } = await get('core/math')
  const seeds = Array.from({ length: 83 }, (_, i) => 842719 + i * 101)
  assert.equal(new Set(seeds.map((s) => s % 83)).size, 83)
  const rows = crossings.map((_, i) => ({ gate: i, trips: 0, ticks: 0, max: 0 }))
  const faults = []
  for (const level of [0, 1, 2]) {
    for (const seed of seeds) {
      const w = makeWorld('survival', seed, 0, '', level)
      w.gates = [true, true, true]
      w.enemies = []
      w.lesson = 3
      for (const [gate, cross] of crossings.entries())
        for (const start of [0, 1])
          for (const edge of [-0.76, 0, 0.76]) {
            const a = cross[start],
              b = cross[1 - start],
              width = dist(a, b),
              p = w.player
            p.x = a.x + ((a.z - b.z) * edge) / width
            p.z = a.z + ((b.x - a.x) * edge) / width
            w.passage.stamina = 100
            const g = new Game(w),
              row = rows[gate]
            const pos = { x: p.x, z: p.z }
            g.sprint = (seed + start + gate) % 2 === 0
            const out = g.walkTo(b)
            let n = 0,
              problem =
                !pass(w, p) || inWater(w, p) ? 'bad start' : !out.ok || g.waterPath ? 'no dry route' : ''
            while (!problem && g.path.length && n < 720) {
              g.tick()
              n++
              if (!pass(w, p) || inWater(w, p)) problem = 'bad footing'
            }
            if (!problem && dist(p, b) > 0.43) problem = 'stalled'
            if (problem) {
              faults.push({ problem, seed, level, gate, start, edge, pos, end: [p.x, p.z], n })
              if (faults.length <= 4) console.log(faults.at(-1))
            }
            row.trips++
            row.ticks += n
            row.max = Math.max(n, row.max)
          }
    }
    console.log(
      'checked',
      level,
      rows.reduce((n, v) => n + v.trips, 0),
      'faults',
      faults.length,
    )
  }
  const data = { seeds, rows, faults }
  await writeFile(process.env.TIDE_BRIDGES ?? 'docs/bridges.json', `${JSON.stringify(data, null, 2)}\n`)
  assert.equal(faults.length, 0)
} finally {
  await server.close()
}
