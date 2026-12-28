// Compare a placed object's foot to the render geometry independently, using
// Three's Raycaster on the live indexed triangles. No WebGL context is required.
import { strict as assert } from 'node:assert'
import { writeFile } from 'node:fs/promises'
import { Raycaster, ShaderMaterial, Vector3 } from 'three'
import { createServer } from 'vite'

const loader = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: 'error',
})
const get = (path) => loader.ssrLoadModule(`/src/${path}.ts`)
try {
  const { makeWorld, object } = await get('game/state')
  const { Editor, brushes, baseY, toolNames } = await get('game/editor')
  const { Landscape } = await get('render/ground')
  const { charts } = await get('data/charts')
  const { startAt } = await get('game/voyage')
  const { fileJSON } = await get('game/snapshots')
  const { decode } = await get('game/save')
  const { N } = await get('game/terrain')
  const palette = {
    shared: { sea: { value: 0 } },
    solid: () => new ShaderMaterial(),
    water: () => new ShaderMaterial({ uniforms: { title: { value: 0 } } }),
  }
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const skin = (w) => JSON.stringify([w.ground.height, w.ground.paint, w.ground.sea])
  const pin = object('post', 'qa', 0, 0)
  const point = (x, z) => ({ x, z })
  const cases = []
  const schedules = [
    { seed: 842719, hz: 60, size: 2.2, strength: 0.48, reduced: false, stall: 0 },
    { seed: 472046, hz: 30, size: 7.7, strength: 0.97, reduced: false, stall: 0.24 },
    { seed: 93, hz: 120, size: 1.21, strength: 0.75, reduced: true, stall: 0.09 },
  ]
  for (const schedule of schedules) {
    const { seed, hz, size, strength, reduced, stall } = schedule
    const sample = {
      ...schedule,
      counts: {},
      gestures: 0,
      points: 0,
      frames: 0,
      maxGap: 0,
      maxBuried: 0,
      low: 0,
      high: 0,
      velocity: 0,
      movingChecks: 0,
      settled: 0,
      worlds: 0,
      undo: 0,
      redo: 0,
      identicalAfterReload: 0,
    }
    for (const c of charts) {
      const w = startAt(makeWorld('creative', seed), c.id)
      const e = new Editor(w),
        mesh = new Landscape(palette, w.ground)
      const before = skin(w),
        z = Math.sin(1.3 * c.id) * 11.308,
        edge = Math.cos(2.31 * c.id) * 0.583
      const check = (p) => {
        mesh.update()
        sample.frames++
        if (e.bed.moving) sample.movingChecks++
        for (let i = 0; i < N * N; i++) {
          const y = e.bed.y[i],
            v = e.bed.velocity[i]
          if (!(Number.isFinite(v) && y >= -0.43001 && y <= 0.18001 && Number.isFinite(w.ground.height[i])))
            throw Error(`invalid vertex ${i} on ${c.name}`)
          if (mesh.positions[3 * i + 1] !== Math.fround(w.ground.height[i] + y))
            throw Error(`stale render geometry at ${i} on ${c.name}`)
          if (y < sample.low) sample.low = y
          if (y > sample.high) sample.high = y
          if (Math.abs(v) > sample.velocity) sample.velocity = Math.abs(v)
        }
        // The second probe sits off the stroke and away from grid vertices.
        for (const q of [p, point(p.x + 0.2617, p.z - 0.3713)]) {
          ray.ray.origin.set(q.x, 20, q.z)
          const hits = ray.intersectObject(mesh.land, false)
          assert(hits.length && hits[0].face.normal.y > 0, c.name)
          Object.assign(pin, q)
          const gap = baseY(w, pin) - hits[0].point.y
          assert(Math.abs(gap) < 0.00005, `${c.name} ${e.tool} ${gap}`)
          sample.maxGap = Math.max(sample.maxGap, gap)
          sample.maxBuried = Math.max(sample.maxBuried, -gap)
          sample.points++
        }
      }
      const advance = (p, dt) => {
        e.advance(dt, reduced)
        check(p)
      }
      const a = point(-21.19 + edge, z)
      const b = point(20.17 + edge, z + 2.94)
      const turn = point(-6.86 + edge, z - 2.23)
      Object.assign(e, { size, strength, soil: 8, hardness: 0.41 })
      for (const [i, tool] of brushes.entries()) {
        const label = toolNames[tool]
        const from = i % 2 ? a : b,
          to = i % 2 ? b : a
        const prior = e.history.undo.length
        e.setTool(tool)
        if (tool === 'stamp') {
          e.begin(point(1.31, 8.2))
          e.end()
          assert.equal(e.history.undo.length, prior)
        }
        e.begin(from, 0.86)
        for (let f = 0; f < Math.ceil(0.32 * hz); f++) {
          e.advance(1 / hz, reduced)
          if (!(f % Math.ceil(hz / 15))) check(from)
        }
        e.drag(to, 0.63)
        advance(to, 1 / hz)
        e.drag(turn, 0.99)
        advance(turn, stall || 1 / hz)
        e.end()
        const fixed = skin(w)
        check(turn)
        if (e.history.undo.length > prior) {
          assert.equal(e.history.undo.at(-1).label, label)
          sample.counts[label] = (sample.counts[label] ?? 0) + 1
        }
        sample.gestures++
        for (let f = 1; f <= Math.ceil(2.55 * hz) && e.bed.moving; f++) {
          e.advance(1 / hz, reduced)
          if (!(f % Math.ceil(hz / 8))) check(turn)
        }
        check(turn)
        assert(!e.bed.moving && e.bed.y.every((v) => v === 0) && e.bed.velocity.every((v) => v === 0))
        assert.equal(skin(w) === fixed, true)
        sample.settled++
      }
      const complete = skin(w)
      assert(before !== complete)
      while (e.history.undo.length) {
        assert(e.back().ok)
        sample.undo++
      }
      assert.equal(skin(w) === before, true, c.name)
      while (e.history.redo.length) {
        assert(e.back(true).ok)
        sample.redo++
      }
      assert.equal(skin(w) === complete, true, c.name)
      check(b)
      const copy = decode(fileJSON(w)),
        fresh = new Landscape(palette, copy.ground)
      assert.equal(skin(copy) === complete, true)
      assert.deepEqual(copy.editor.undo, w.editor.undo)
      for (const name of ['position', 'normal', 'coat', 'color', 'weave']) {
        const src = mesh.geometry.attributes[name].array,
          dst = fresh.geometry.attributes[name].array
        assert(
          src.length === dst.length && src.every((v, k) => Number.isFinite(v) && v === dst[k]),
          `${c.name} ${name}${seed}`,
        )
      }
      assert.deepEqual(mesh.texels, fresh.texels)
      sample.identicalAfterReload++
      sample.worlds++
      fresh.dispose()
      mesh.dispose()
    }
    assert.equal(Object.keys(sample.counts).length, 11)
    cases.push(sample)
    console.log(sample)
  }
  await writeFile(
    'docs/physics/mesh.json',
    `${JSON.stringify({ probe: 'Three.js Raycaster vs. post base height on CPU mesh. Signed vertical difference in world units. Press, cross, reverse, release, settle, undo, redo, reload.', cases }, null, 2)}\n`,
  )
} finally {
  await loader.close()
}
