// Force a worn set of gear at the last stroke. Time, equipment failure,
// warnings and the current that carries the swimmer home are real game rules.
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
  const { makeWorld, origin } = await get('game/state')
  const { charts } = await get('data/charts')
  const { idleCondition } = await get('game/time')
  const { riskStatus } = await get('game/climate')
  const { weatherNames } = await get('data/world')
  const { Game } = await get('game/game')
  const { swimming, moorings } = await get('game/swimming')
  const { pass, inWater } = await get('game/navigation')
  const { travel } = await get('game/voyage')
  const { decode } = await get('game/save')
  const { fileJSON } = await get('game/snapshots')
  const { step, dist } = await get('core/math')
  const gear = ['flippers', 'buoybelt', 'wetsuit']
  const seed = 842719,
    rows = []
  const stats = (w) => ({
    visited: w.atlas.visited,
    steps: w.atlas.steps,
    found: w.atlas.found,
    crossed: w.passage.crossed,
    bag: w.player.bag,
  })
  function setup(id, level) {
    const w = makeWorld('survival', seed, 0, '', level)
    const path = []
    w.lesson = 5
    for (let i = id; i; i = charts[i].from) path.unshift(i)
    for (const i of path) {
      if (w.atlas.current) w.atlas.steps[w.atlas.current] = charts[w.atlas.current].jobs.length
      const result = travel(w, i)
      assert(result.ok, result.message)
    }
    assert.equal(w.atlas.current, id)
    w.clock = 601
    w.fraction = 0
    Object.assign(w.player.stats, {
      hp: 100,
      food: 94,
      water: 92,
      temp: 36.6,
      mind: 90,
      tired: 9,
      wound: 0,
      injury: 0,
    })
    const mark = moorings(w)[0]
    Object.assign(w.player, mark.p)
    for (const name of gear) w.player.tools[name] = 1
    Object.assign(w.passage, { stamina: 28.001, strokes: 8.999 })
    assert(swimming(w))
    return { world: w, to: mark.id }
  }
  for (const level of [0, 1, 2]) {
    for (const { id } of charts) {
      const { world, to } = setup(id, level)
      for (const [weather] of weatherNames.entries()) {
        const w = structuredClone(world)
        w.weather = weather
        const game = new Game(w)
        game.tick()
        const messages = game.flush().filter((e) => e.type === 'notice')
        assert.equal(messages.filter((e) => e.text.includes('用坏了')).length, 3)
        assert.equal(messages.filter((e) => e.text.includes('泳力不足')).length, 1)
        const first = fileJSON(w)
        const r = decode(first)
        assert.equal(r.atlas.current, id)
        assert(swimming(r))
        assert(r.passage.stamina < 28)
        assert(gear.every((k) => !r.player.tools[k]))
        assert.deepEqual(stats(r), stats(world))
        const estimated = idleCondition(r).rate
        assert(estimated.temp < 0 && estimated.tired > 0)
        assert(riskStatus(r).includes('泳力将尽'))
        const g = new Game(r)
        let ticks = 0,
          returns = 0,
          lastTemp = r.player.stats.temp,
          minTemp = lastTemp,
          maxTemp = lastTemp
        while (swimming(r) && ticks < 60 / step) {
          lastTemp = r.player.stats.temp
          minTemp = Math.min(minTemp, lastTemp)
          maxTemp = Math.max(maxTemp, lastTemp)
          g.tick()
          ticks++
          for (const e of g.flush()) if (e.type === 'auto' && e.why === '海上脱险') returns++
        }
        assert(
          maxTemp <= 36.6 && lastTemp < 36.6,
          JSON.stringify({ level, id, weather, lastTemp, maxTemp }),
        )
        assert.equal(returns, 1, JSON.stringify({ level, id, weather, ticks }))
        assert.equal(r.rescueCount, 0)
        assert.equal(r.atlas.current, id)
        assert.equal(r.passage.stamina, 35)
        assert(!g.path.length && !g.arrived && !g.buoy)
        assert(!inWater(r) && pass(r, r.player))
        assert(dist(r.player, origin(r)) < 0.00001)
        assert.deepEqual(stats(r), stats(world))
        const landed = decode(fileJSON(r))
        assert.deepEqual(stats(landed), stats(world))
        assert(!inWater(landed) && pass(landed, landed.player))
        assert.equal(landed.atlas.current, id)
        const end = new Game(landed)
        let recovery = 0
        while (landed.passage.stamina < 100 && recovery < 10 / step) {
          end.tick()
          recovery++
        }
        assert.equal(landed.passage.stamina, 100)
        assert.equal(landed.rescueCount, 0)
        assert.deepEqual(stats(landed), stats(world))
        const out = end.swimTo(to)
        assert(out.ok, out.message)
        assert(end.path.length)
        rows.push({
          level,
          id,
          weather,
          to,
          ticks,
          recovery,
          waterLast: +lastTemp.toFixed(3),
          waterMin: +minTemp.toFixed(3),
          waterMax: +maxTemp.toFixed(3),
          hp: +r.player.stats.hp.toFixed(2),
          temp: +r.player.stats.temp.toFixed(2),
          elapsed: r.clock - w.clock,
        })
      }
    }
    console.log('difficulty', level, 'runs', rows.length)
  }
  assert.equal(rows.length, charts.length * 3 * 4)
  const groups = []
  for (const level of [0, 1, 2])
    for (const [weather, label] of weatherNames.entries()) {
      const subset = rows.filter((r) => r.level === level && r.weather === weather)
      const span = (key) => [Math.min(...subset.map((r) => r[key])), Math.max(...subset.map((r) => r[key]))]
      groups.push({
        level,
        weather,
        label,
        runs: subset.length,
        ticks: span('ticks'),
        recovery: span('recovery'),
        waterLast: span('waterLast'),
        temperature: span('temp'),
        hp: span('hp'),
        elapsed: span('elapsed'),
      })
    }
  console.table(groups)
  await writeFile(
    'docs/swimmer.json',
    `${JSON.stringify({ seed, step, gear, count: rows.length, groups, rows }, null, 2)}\n`,
  )
} finally {
  await vite.close()
}
