import { strict as assert } from 'node:assert'
import { writeFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const out = process.env.TIDE_DISTANCE ?? 'docs/distance'
await mkdir(out, { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 17595, open: false, strictPort: false, watch: null, hmr: false },
  logLevel: 'error',
})
await server.listen()
const args =
  process.platform === 'win32' && !process.env.SOFTWARE_GL
    ? ['--use-angle=d3d11']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const browser = await chromium.launch({ args: ['--enable-webgl', '--ignore-gpu-blocklist', ...args] })
try {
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
  await page.route('**/distance-test', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;overflow:hidden"><canvas style="width:100vw;height:100vh;display:block"></canvas>',
    }),
  )
  await page.goto(`${server.resolvedUrls.local[0]}distance-test`)
  await page.evaluate(async () => {
    const mod = (s) => import(`/src/${s}.ts`)
    const { Stage } = await mod('render/scene'),
      { WorldView } = await mod('render/world')
    const { makeWorld } = await mod('game/state'),
      { startAt } = await mod('game/voyage')
    const { Game } = await mod('game/game'),
      { Editor } = await mod('game/editor')
    const c = document.querySelector('canvas'),
      s = new Stage(c, 'medium'),
      v = new WorldView(s)
    const gl = s.renderer.getContext()
    const shot = (save) => {
      const b = new Uint8Array(c.width * c.height * 4)
      gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, b)
      const value = {
        triangles: s.renderer.info.render.triangles,
        draws: s.renderer.info.render.calls,
        pixels: b,
      }
      if (save) value.url = c.toDataURL('image/png')
      return value
    }
    const restored = () => [...s.batches.values()].every(({ mesh, full }) => mesh.geometry === full)
    window.compare = (id, save) => {
      const w = startAt(makeWorld('creative', 842719), id)
      const e = new Editor(w)
      v.start(new Game(w))
      s.time = 32
      v.draw(0, 1, e)
      const far = s.distant
      const short = shot(save)
      if (!far || !restored()) throw Error('distant geometry or restoration')
      const original = () => {
        s.shadowDirty = true
        s.renderer.info.reset()
        s.renderLayers()
        return shot(save)
      }
      // Freeze camera, uniforms, per-instance matrices and simulation time.
      const full = original()
      const a = short.pixels,
        b = full.pixels
      let total = 0,
        changed = 0,
        significant = 0
      for (let i = 0; i < a.length; i += 4) {
        const r = Math.abs(a[i] - b[i]),
          g = Math.abs(a[i + 1] - b[i + 1]),
          f = Math.abs(a[i + 2] - b[i + 2])
        total += r + g + f
        if (r + g + f > 0) changed++
        if (Math.max(r, g, f) > 18) significant++
      }
      // Re-approach through the normal camera path and compare the complete
      // framebuffer of that close-up with a full-detail redraw.
      const zoom = s.zoom
      s.zoom = 16
      s.draw(0)
      if (s.distant || !restored()) throw Error('close-up')
      const near = shot(false)
      const again = original()
      let closeDiff = 0
      for (let i = 0; i < near.pixels.length; i++) if (near.pixels[i] !== again.pixels[i]) closeDiff++
      if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('WebGL')
      return {
        id,
        frame: [c.width, c.height],
        zoom: +zoom.toFixed(2),
        short: short.triangles,
        full: full.triangles,
        meanChannelDelta: +((total * 4) / (a.length * 3)).toFixed(4),
        changed,
        significant,
        closeDiff,
        images: save ? [full.url, short.url] : [],
      }
    }
  })
  const records = []
  for (let i = 0; i < 19; i++) {
    const { images, ...r } = await page.evaluate((id) => window.compare(id, [0, 3, 13].includes(id)), i)
    console.log(i, r.frame, r.full, r.short, r.meanChannelDelta, r.significant, r.closeDiff)
    for (const [j, url] of images.entries())
      await writeFile(`${out}/${i + 1}-${j ? 'far' : 'full'}.png`, Buffer.from(url.split(',')[1], 'base64'))
    records.push(r)
  }
  assert.deepEqual(errors, [])
  assert(
    records.every((r) => r.full > r.short && r.closeDiff === 0 && r.frame[0] === 479 && r.frame[1] === 830),
  )
  await writeFile(
    `${out}/results.json`,
    JSON.stringify({ seed: 842719, viewport: [393, 681], version: browser.version(), records }, null, 2) +
      '\n',
  )
} finally {
  await browser.close()
  await server.close()
}
