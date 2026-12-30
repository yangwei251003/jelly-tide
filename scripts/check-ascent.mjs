// Swim to each column under the same rules as a bare-handed player. No
// position, time, health, velocity, or air edits once a dive begins.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'

const vite = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
})
const rates = [15, 30, 60, 120]
const responseSeconds = 0.85
const summaries = []
const issues = []
try {
  const get = (file) => vite.ssrLoadModule(`/src/${file}.ts`)
  const { makeWorld } = await get('game/state')
  const { reefs } = await get('data/reefs')
  const { tides } = await get('data/journey')
  const { Dive, bottom } = await get('game/diving')
  const { clamp } = await get('core/math')
  const w = makeWorld('survival', 842719, 0, '测潜', 0)
  function swim(target, mode, pass) {
    let warning
    let alerts = 0
    const d = new Dive(w, (_, sound) => {
      if (sound !== 'warn') return
      alerts++
      warning ??= { depth: d.depth, air: d.air }
    })
    const hz = rates[pass]
    const dt = 1 / hz
    const steer = () => clamp((target - d.x) * 1.8 - d.force / d.speed, -1, 1)
    const wait = (s, y = 0) => {
      for (let i = 0; i < Math.round(s * hz) && !d.ended; i++) d.update(dt, 0, y)
    }
    // Stagger the arrivals to vary the phase of the current.
    wait(pass * 0.93)
    while (Math.abs(d.x - target) > 0.15 && d.age < 35) d.update(dt, steer(), 0)
    assert(Math.abs(d.x - target) <= 0.15)
    if (mode === 'late') {
      // Spend some air just below the surface before the final descent.
      while (d.age < 64 && d.air > 9.8 && !d.ended && !warning)
        d.update(dt, steer(), clamp(1.48 - d.depth, -1, 1))
    }
    while (!d.ended && !warning && d.age < 100) {
      d.update(dt, steer(), 1)
      assert(d.depth <= bottom(d.reef, d.x) - 0.619)
    }
    assert(warning && d.lowAir && !d.ended)
    wait(responseSeconds, mode === 'stop' ? 0 : 1)
    d.ascend()
    wait(12)
    assert(d.ended)
    return { hz, alerts, depth: warning.depth, left: d.air, failed: d.failed, surfaced: d.depth <= 0.62 }
  }
  for (const mode of ['stop', 'hold', 'late']) {
    for (let level = 0; level < tides.length; level++) {
      w.passage.level = level
      const rows = []
      for (const [id, reef] of reefs.entries()) {
        w.atlas.current = id
        const stations = new Dive(w).sites.map(([x]) => x)
        const deepest =
          (reef.depths.indexOf(Math.max(...reef.depths)) * reef.span) / (reef.depths.length - 1)
        const probes = [...stations, deepest, ...reef.streams.map(([x]) => x)]
        const samples = []
        for (const target of probes) {
          for (let pass = 0; pass < rates.length; pass++) {
            const result = swim(clamp(target, 0.66, reef.span - 0.66), mode, pass)
            if (result.failed || !result.surfaced || result.alerts !== 1)
              issues.push({ mode, level, id, target, ...result })
            samples.push(result)
          }
        }
        rows.push({
          id,
          name: reef.name,
          count: samples.length,
          deepestWarning: +Math.max(...samples.map((v) => v.depth)).toFixed(3),
          leastRemaining: +Math.min(...samples.map((v) => v.left)).toFixed(3),
        })
      }
      const summary = {
        mode,
        level: tides[level].name,
        count: rows.reduce((n, r) => n + r.count, 0),
        leastRemaining: Math.min(...rows.map((r) => r.leastRemaining)),
      }
      console.log(summary.mode, summary.level, summary.count, summary.leastRemaining)
      summaries.push({ ...summary, rows })
    }
  }
  const report = {
    simulation: true,
    seed: 842719,
    rates,
    responseSeconds,
    nearestFrame: true,
    summaries,
    issues,
  }
  await mkdir('.local', { recursive: true })
  await writeFile(process.env.TIDE_ASCENT ?? '.local/ascent.json', `${JSON.stringify(report, null, 2)}\n`)
  assert.deepEqual(issues, [])
} finally {
  await vite.close()
}
