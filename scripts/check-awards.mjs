// The two playable endings and touch flows are tested elsewhere. Here we isolate
// inventory accounting and mission idempotence, including the save boundary.
import { strict as assert } from 'node:assert'
import { writeFile } from 'node:fs/promises'
import { createServer } from 'vite'

const loader = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
})
const get = (path) => loader.ssrLoadModule(`/src/${path}.ts`)
try {
  const { makeWorld, capacity } = await get('game/state')
  const { charts, goalId, cacheId } = await get('data/charts')
  const { add, items, mass } = await get('data/catalog')
  const { travel, investigate, missionAt, missionStatus, setExploring, explored, claim } =
    await get('game/voyage')
  const { fileJSON } = await get('game/snapshots')
  const { decode } = await get('game/save')
  const { pathTo, pass } = await get('game/navigation')
  const reload = (w) => decode(fileJSON(w))
  const ok = (r) => assert.equal(r.ok, true, r.message)
  const report = []
  function rejected(w, act) {
    const before = JSON.stringify(w)
    const result = act(w)
    assert.equal(result.ok, false, result.message)
    assert.equal(JSON.stringify(w) === before, true, 'A rejected operation mutated the world')
  }
  for (const kind of ['survival', 'overflow', 'creative']) {
    const creative = kind === 'creative',
      full = kind === 'overflow'
    const summary = {
      kind,
      worlds: 0,
      objectives: 0,
      finds: 0,
      rejected: 0,
      timed: 0,
      partialClaims: 0,
      closedClaims: 0,
    }
    for (const c of charts.slice(1)) {
      let w = makeWorld(creative ? 'creative' : 'survival', 842719 + c.id)
      const visit = (chart) => {
        if (!creative && chart.from) {
          const previous = charts[chart.from]
          visit(previous)
          w.atlas.steps[previous.id] = previous.jobs.length
        }
        ok(travel(w, chart.id))
      }
      visit(c)
      if (creative) setExploring(w, true)
      for (const e of w.enemies) Object.assign(e, { hp: 0, intent: 'dead', again: w.clock + 660 })
      Object.assign(w.player.stats, { food: 100, water: 100, tired: 0, hp: 100, temp: 36.6 })
      // Supply only the objectives' input. The overload case adds ordinary stones
      // before the final interaction, without exceeding the carrying limit.
      if (!creative) {
        w.player.bag = {}
        for (const j of c.jobs) {
          if (j.cost) add(w.player.bag, j.cost)
          if (j.gear) w.player.tools[j.gear] = items[j.gear].life
        }
      }
      const repeat = (id, answer) => {
        const attempt = (world) => investigate(world, id, answer)
        const reject = () => {
          assert.equal(missionStatus(w, id), id === cacheId ? '已收录' : '已完成')
          rejected(w, attempt)
          summary.rejected++
        }
        reject()
        const before = JSON.stringify([
          w.player.bag,
          w.atlas.supplies,
          w.atlas.steps,
          w.atlas.found,
          w.atlas.carryUntil,
        ])
        w = reload(w)
        assert.equal(
          JSON.stringify([
            w.player.bag,
            w.atlas.supplies,
            w.atlas.steps,
            w.atlas.found,
            w.atlas.carryUntil,
          ]),
          before,
        )
        reject()
      }
      const approach = (id) => {
        const dest = missionAt(w, id)
        const end = pathTo(w, dest, 1.62).at(-1) ?? w.player
        assert(pass(w, end), c.name + id)
        Object.assign(w.player, { x: end.x, z: end.z })
        assert.equal(missionStatus(w, id), '', `${c.name} ${id}`)
      }
      for (const [i, j] of c.jobs.entries()) {
        const id = goalId(i),
          last = i === c.jobs.length - 1
        approach(id)
        if (full && last) {
          const filler = Math.floor(capacity(w) - mass(w.player.bag))
          add(w.player.bag, { stone: filler })
          assert(mass(w.player.bag) <= capacity(w))
        }
        const expected = { ...w.player.bag }
        if (!creative) {
          if (j.cost) add(expected, j.cost, -1)
          if (last && !full) add(expected, c.reward)
        }
        ok(investigate(w, id, j.test?.answer))
        assert.equal(w.atlas.steps[c.id], i + 1)
        assert.deepEqual(w.player.bag, expected)
        assert.deepEqual(w.atlas.supplies, full && last ? c.reward : {})
        repeat(id, j.test?.answer)
        if (j.carry) summary.timed++
        summary.objectives++
      }
      approach(cacheId)
      ok(investigate(w, cacheId))
      repeat(cacheId)
      assert.equal(explored(w, c.id), 100)
      summary.finds++
      summary.worlds++
      if (full) {
        rejected(w, claim)
        ok(travel(w, 0))
        w = reload(w)
        assert.deepEqual(w.atlas.supplies, c.reward)
        // Vary free capacity in two steps and verify that the total is conserved.
        w.player.bag = { stone: capacity(w) - 1 }
        ok(claim(w))
        assert(Object.keys(w.atlas.supplies).length > 0, c.name)
        const got = { ...w.player.bag }
        delete got.stone
        const total = { ...got }
        add(total, w.atlas.supplies)
        assert.deepEqual(total, c.reward)
        summary.partialClaims++
        w = reload(w)
        delete w.player.bag.stone
        ok(claim(w))
        assert.deepEqual(w.player.bag, c.reward)
        assert.deepEqual(w.atlas.supplies, {})
        rejected(w, claim)
        w = reload(w)
        assert.deepEqual(w.player.bag, c.reward)
        rejected(w, claim)
        summary.closedClaims++
      }
    }
    assert.equal(summary.objectives, 69)
    assert.equal(summary.finds, 18)
    assert.equal(summary.rejected, 2 * (69 + 18))
    assert.equal(summary.timed, 2)
    report.push(summary)
    console.log(summary)
  }
  await writeFile(
    'docs/awards.json',
    `${JSON.stringify(
      {
        method: 'game modules, isolated inventory and route fixtures, no combat, file export and import',
        results: report,
      },
      null,
      2,
    )}\n`,
  )
} finally {
  await loader.close()
}
