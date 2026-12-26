import { createServer } from 'vite'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const vite = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
})
try {
  const get = (name) => vite.ssrLoadModule(`/src/${name}.ts`)
  const { makeWorld } = await get('game/state')
  const { adjustment } = await get('game/editor')
  const { generateIsland } = await get('game/islands')
  const { charts } = await get('data/charts')
  const seeds = [1, 842719, 472046, 4294967295, ...Array.from({ length: 97 }, (_, i) => 7654345 + i * 809)]
  const report = { seeds, islands: charts.length, maps: 0, objects: 0, issues: [] }
  for (const seed of seeds) {
    for (const { id, name } of charts) {
      const w = id ? generateIsland(seed, id) : makeWorld('creative', seed)
      report.maps++
      report.objects += w.objects.length
      for (const item of w.objects) {
        const problem = adjustment(w, item)
        if (problem) report.issues.push({ seed, name, id: item.id, problem })
      }
    }
  }
  console.log(report.maps, 'maps', report.objects, 'initial placements', report.issues.length, 'issues')
  await writeFile(
    process.env.TIDE_PLACEMENTS ?? 'docs/placements.json',
    `${JSON.stringify(report, null, 2)}\n`,
  )
  assert.equal(report.issues.length, 0)
} finally {
  await vite.close()
}
