// Physics probes, deliberately isolated from the full-story runs. These
// synthetic worlds start with route permits so all directions are testable.
import { createServer } from 'vite'
import { writeFile, readFile } from 'node:fs/promises'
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
  const { makeWorld, origin, findBy, protectedAt } = await get('game/state')
  const { chartTerrain, generateIsland, parkIsland } = await get('game/islands')
  const { Game } = await get('game/game')
  const { travel } = await get('game/voyage')
  const { charts } = await get('data/charts')
  const { nodes, enemies, library } = await get('data/world')
  const { items, recipes } = await get('data/catalog')
  const { immersion, inWater, pass, pathTo } = await get('game/navigation')
  const { moorings, neighbours, reachedBuoy } = await get('game/swimming')
  const { localFinds } = await get('game/foraging')
  const { adjustment } = await get('game/editor')
  const { spacing } = await get('game/terrain')
  const old = JSON.parse(await readFile('tests/fixtures/shores.json', 'utf8'))
  const levels = [0, 1, 2]
  const seeds = [1, 2, 3, 93, 100, 842719, 472046, 4294967295, 657, 81261]
  const area = old.ref.map((row) => {
    const samples = levels.map((level) =>
      old.seeds.map((seed) => chartTerrain(seed, row.id, level).height.filter((y) => y >= 0.073).length),
    )
    const mean = samples.map(
      (a) => +((a.reduce((a, b) => a + b) * spacing ** 2) / old.seeds.length).toFixed(2),
    )
    const min = samples.map((a) =>
      Math.min(...a.map((n, i) => Math.round((n / row.dry[i] - 1) * 1000) / 10)),
    )
    assert(
      min.every((v) => v > 0),
      row.name,
    )
    return {
      id: row.id,
      name: row.name,
      old: row.mean,
      mean,
      min,
      increase: Math.round((mean[1] / row.mean - 1) * 1000) / 10,
    }
  })
  const gain = levels.map(
    (i) =>
      +(
        (area.reduce((a, r) => a + r.mean[i], 0) / area.reduce((a, r) => a + r.old, 0)) * 100 -
        100
      ).toFixed(3),
  )
  const coverage = {},
    links = [],
    spawns = new Set()
  let maps = 0,
    placed = 0,
    buoys = 0,
    repairs = 0
  for (const level of levels)
    for (const seed of seeds) {
      const w = makeWorld('survival', seed, 0, '', level)
      for (const [i, id] of ['cedar0', 'obelisk', 'tower'].entries()) {
        const target = findBy(w, id)
        assert(!pathTo(w, target, 1.78, w.player, true).length, `swam past gate ${i}`)
        assert(!pathTo(w, target, 1.78).length, `walked past gate ${i}`)
        w.gates[i] = true
        assert(pathTo(w, target, 1.78).length, `cannot cross repaired gate ${i}`)
        repairs++
      }
      w.gates = [false, false, false]
      w.lesson = 5
      w.atlas.steps = charts.map((u) => u.jobs.length)
      const port = parkIsland(w)
      for (const c of charts) {
        if (c.id) {
          const m = generateIsland(seed, c.id, level)
          Object.assign(w, { objects: m.objects, enemies: m.enemies, ground: m.ground, weather: c.weather })
          w.atlas.current = c.id
        }
        maps++
        spawns.add(
          w.enemies
            .map((o) => o.kind)
            .sort()
            .join('/'),
        )
        for (const foe of w.enemies) {
          assert(pass(w, foe) && !protectedAt(w, foe), JSON.stringify({ seed, level, id: c.id, foe }))
          placed++
        }
        for (const [i, k] of localFinds(c.id).entries()) {
          const o = findBy(w, `wild-${i}`)
          assert(o && o.kind === k, JSON.stringify({ seed, level, id: c.id, i, k }))
          assert(!adjustment(w, o), o.id)
          coverage[k] = (coverage[k] ?? 0) + 1
        }
        const anchor = moorings(w)
        assert.equal(anchor.length, neighbours(c.id).length)
        for (const b of anchor) {
          const q = structuredClone(w)
          Object.assign(q.player, origin(q))
          const g = new Game(q),
            r = g.swimTo(b.id)
          assert(r.ok, r.message)
          let frames = 0,
            wet = 0,
            active = 0
          while (g.path.length && frames < 1500) {
            g.tick()
            if (immersion(q) > 0.55) wet++
            if (q.enemies.some((e) => !['dead', 'idle', 'return'].includes(e.intent))) active++
            frames++
          }
          const values = {
            level,
            seed,
            from: c.id,
            to: b.id,
            wet,
            frames,
            active,
            stamina: Math.round(q.passage.stamina),
          }
          assert(reachedBuoy(q, b.id) && wet >= 42 && g.arrived && !q.rescueCount, JSON.stringify(values))
          if (!b.id) q.atlas.maps.push(structuredClone(port))
          const sail = travel(q, b.id, g.send, true)
          assert(sail.ok, JSON.stringify({ values, sail }))
          const onArrival = new Game(q)
          onArrival.approachShore()
          let ashore = 0
          while (onArrival.path.length && ashore < 720) {
            onArrival.tick()
            ashore++
          }
          Object.assign(values, { ashore: ashore, energy: Math.round(q.passage.stamina) })
          assert(
            !inWater(q) &&
              !onArrival.path.length &&
              !q.rescueCount &&
              q.passage.stamina > 0 &&
              !onArrival.flush().some((e) => e.type === 'auto' && e.why === '海上脱险'),
            JSON.stringify(values),
          )
          links.push(values)
          buoys++
        }
      }
      console.log(level, seed, 'maps', maps, 'links', buoys)
    }
  assert.equal(maps, charts.length * seeds.length * levels.length)
  assert.equal(buoys, 2 * (charts.length - 1) * seeds.length * levels.length)
  assert.equal(spawns.size, charts.length)
  const statistics = levels.map((level) => {
    const rows = links.filter((r) => r.level === level)
    const bounds = (k) => [Math.min(...rows.map((r) => r[k])), Math.max(...rows.map((r) => r[k]))]
    return {
      level,
      trips: rows.length,
      frames: bounds('frames'),
      swimmingFrames: bounds('wet'),
      stamina: bounds('stamina'),
      toLandFrames: bounds('ashore'),
      staminaAshore: bounds('energy'),
      combat: rows.filter((r) => r.active).length,
    }
  })
  const result = {
    areaSeeds: old.seeds,
    base: old.base,
    area,
    gain,
    seeds,
    levels,
    maps,
    repairs,
    placed,
    coverage,
    buoys,
    statistics,
    content: {
      items: Object.keys(items).length,
      recipes: recipes.length,
      food: Object.values(items).filter((i) => i.type === '饮食').length,
      resources: Object.keys(nodes).length,
      marine: Object.values(nodes).filter((n) => n.marine).length,
      fauna: Object.keys(enemies).length,
      assemblages: spawns.size,
      library: library.length,
    },
  }
  console.log(result.content, statistics)
  await writeFile(process.env.TIDE_SEAS ?? 'docs/seas.json', `${JSON.stringify(result, null, 2)}\n`)
} finally {
  await vite.close()
}
