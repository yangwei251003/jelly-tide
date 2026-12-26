import { createServer } from 'vite'
import { ShaderMaterial } from 'three'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

// Time only the CPU work of refreshing the terrain geometry, independently of rAF,
// graphics drivers and WebGL submission. The real editor supplies the inputs.
const vite = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
})
try {
  const get = (n) => vite.ssrLoadModule(`/src/${n}.ts`)
  const { makeWorld } = await get('game/state')
  const { Landscape } = await get('render/ground')
  const { Editor } = await get('game/editor')
  const palette = {
    shared: { sea: { value: 0 } },
    solid: () => new ShaderMaterial(),
    water: () => new ShaderMaterial({ uniforms: { title: { value: 0 } } }),
  }
  const run = () => {
    const world = makeWorld('creative', 834)
    const e = new Editor(world),
      mesh = new Landscape(palette, world.ground)
    const moving = [],
      released = []
    e.size = 2.75
    for (const tool of ['raise', 'lower', 'ridge', 'channel', 'smooth', 'restore']) {
      e.setTool(tool)
      e.begin({ x: -16, z: 9.6 }, 0.75)
      for (let frame = 0; frame < 120; frame++) {
        if (frame === 60) e.end()
        if (frame > 0 && frame < 60)
          e.drag({ x: -16 + frame * 0.53, z: 9.6 + 6 * Math.sin(frame * 0.21) }, 0.75)
        e.advance(1 / 60)
        const start = performance.now()
        const moved = mesh.update()
        const end = performance.now()
        assert(moved)
        if (frame < 60) moving.push(end - start)
        else released.push(end - start)
      }
    }
    mesh.dispose()
    return { moving, released }
  }
  run()
  const samples = [run(), run(), run()]
  function summary(key) {
    const all = samples.flatMap((s) => s[key]).sort((a, b) => a - b)
    return {
      count: all.length,
      meanMs: all.reduce((a, b) => a + b) / all.length,
      medianMs: all[Math.floor(all.length * 0.5)],
      p95Ms: all[Math.ceil(all.length * 0.95) - 1],
    }
  }
  const report = {
    runtime: process.version,
    measurement: 'CPU time for Landscape.update only',
    moving: summary('moving'),
    released: summary('released'),
  }
  console.table({ moving: report.moving, released: report.released })
  await writeFile(process.env.TIDE_BRUSH ?? 'docs/brush-time.json', `${JSON.stringify(report, null, 2)}\n`)
} finally {
  await vite.close()
}
