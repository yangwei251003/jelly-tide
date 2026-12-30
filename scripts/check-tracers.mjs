// Read back the buffer actually bound at draw time, not just the CPU-side
// matrices. The walking route and the signal ending append after the weather.
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({
  server: { host: '127.0.0.1', port: 17587, open: false, strictPort: false, watch: null, hmr: false },
  logLevel: 'error',
})
await server.listen()
let browser
try {
  browser = await chromium.launch({
    args: [
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
        ? ['--use-angle=d3d11']
        : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    ],
  })
  const page = await browser.newPage({
    viewport: { width: 393, height: 681 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2.75,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.route('**/points-check', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><canvas></canvas>',
    }),
  )
  await page.goto(`${server.resolvedUrls.local[0]}points-check`)
  const rows = await page.evaluate(async () => {
    const mod = (name) => import(`/src/${name}.ts`)
    const { Stage } = await mod('render/scene'),
      { WorldView } = await mod('render/world'),
      { makeWorld } = await mod('game/state'),
      { Game } = await mod('game/game')
    const s = new Stage(document.querySelector('canvas'), 'medium')
    const v = new WorldView(s)
    const w = makeWorld('survival', 842719)
    const game = new Game(w)
    v.start(game)
    const gl = s.renderer.getContext(),
      points = v.fx.beads
    const rows = []
    let capture
    const inspect = (key, data) => {
      const program = gl.getParameter(gl.CURRENT_PROGRAM)
      const loc = gl.getAttribLocation(program, key)
      if (loc < 0) throw Error(`No ${key} attribute on draw`)
      const buf = gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING)
      if (!buf) throw Error(`No buffer for ${key}`)
      const saved = gl.getParameter(gl.COPY_READ_BUFFER_BINDING)
      const seen = new Float32Array(points.count * data.itemSize)
      try {
        gl.bindBuffer(gl.COPY_READ_BUFFER, buf)
        gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, seen)
      } finally {
        gl.bindBuffer(gl.COPY_READ_BUFFER, saved)
      }
      let wrong = 0
      for (let i = 0; i < seen.length; i += data.itemSize) {
        for (let j = 0; j < data.itemSize; j++)
          if (seen[i + j] !== data.array[i + j]) {
            wrong++
            break
          }
      }
      return wrong
    }
    points.onAfterRender = () => {
      if (!points.count) return
      capture = {
        count: points.count,
        wrongMatrix: inspect('instanceMatrix', points.instanceMatrix),
        wrongColour: inspect('instanceColor', points.instanceColor),
      }
    }
    function frame(test, extra) {
      capture = null
      v.draw(1 / 60, 1)
      if (!capture || capture.count < extra || gl.getError() !== gl.NO_ERROR)
        throw Error(`Missing points at ${test}`)
      rows.push({ quality: s.quality, test, extra, ...capture })
    }
    for (const q of ['low', 'medium', 'high']) {
      s.setQuality(q)
      w.ending = ''
      s.reduced = false
      w.weather = 0
      game.path = []
      frame('warm', 0)
      for (const [length, weather] of [
        [40, 0],
        [10, 3],
        [61, 0],
        [4, 1],
      ]) {
        w.weather = weather
        game.path = Array.from({ length }, (_, i) => ({
          x: -1 + i * 0.085,
          z: 9 + Math.sin(i * 0.34) * 1.43,
        }))
        frame(`trail-${length}`, Math.floor((length + 1) / 3))
      }
      game.path = []
      w.weather = 0
      w.ending = 'signal'
      frame('signal', 26)
      s.reduced = true
      frame('signal-reduced', 8)
    }
    return rows
  })
  assert.deepEqual(errors, [])
  await mkdir('.local', { recursive: true })
  await writeFile(
    '.local/tracers.json',
    `${JSON.stringify({ browser: browser.version(), physicalDevice: false, rows }, null, 2)}\n`,
  )
  const bad = rows.filter((r) => r.wrongMatrix || r.wrongColour)
  console.log(
    rows.length,
    'frames',
    rows.reduce((n, r) => n + r.count, 0),
    'instances',
    bad.length,
    'mismatched frames',
    bad.slice(0, 2),
  )
  assert.equal(bad.length, 0)
} finally {
  await browser?.close()
  await server.close()
}
