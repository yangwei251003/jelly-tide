// A fresh profile per run. Use only the release UI to create a real save.
// A missing precision value exercises the boot retry without exhausting GPU resources.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, webkit } from 'playwright'
import { preview } from 'vite'

const name = process.env.TIDE_ENGINE ?? 'webkit'
assert(['webkit', 'chromium'].includes(name))
const home = 'http://127.0.0.1:4341/'
const folder = '.local/restart'
const server = await preview({ preview: { host: '127.0.0.1', port: 4341, strictPort: true, open: false } })
const report = {
  engine: name,
  physicalDevice: false,
  fault: 'Three unavailable vertex precision responses on one navigation before controls are bound',
  runs: [],
}
const digest = (x) => createHash('sha256').update(x).digest('hex')
await mkdir(folder, { recursive: true })
try {
  for (const mobile of [false, true]) {
    const browser = await { chromium, webkit }[name].launch(
      name === 'chromium' && process.platform === 'win32'
        ? { args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11'] }
        : {},
    )
    const viewport = mobile ? { width: 393, height: 681 } : { width: 1440, height: 900 }
    const label = name + (mobile ? '-touch' : '-desktop')
    const observations = { version: browser.version(), viewport, mobile, pictures: {}, issues: [] }
    report.runs.push(observations)
    try {
      const p = await browser.newPage({
        viewport,
        deviceScaleFactor: mobile ? 2 : 1,
        hasTouch: mobile,
        isMobile: mobile,
        locale: 'zh-CN',
      })
      const button = (key) => p.locator(`[data-act="${key}"]:not([inert] *)`).first()
      const press = (el) => (mobile ? el.tap() : el.click())
      const tap = (key) => press(button(key))
      p.setDefaultTimeout(20000)
      p.on('pageerror', (e) => observations.issues.push(e.message))
      p.on('response', (r) => {
        if (r.status() >= 400) observations.issues.push([r.status(), new URL(r.url()).pathname])
      })
      p.on('console', (m) => {
        if (['warning', 'error'].includes(m.type())) observations.issues.push(m.text().slice(0, 150))
      })
      // Check screenshot pixels in addition to DOM state. A system GPU failure
      // can leave text in the DOM but a black image in the compositor.
      async function capture(tag) {
        const file = `${folder}/${label}-${tag}.png`
        const bytes = await p.screenshot({ path: file, timeout: 20000 })
        const check = await p.evaluate(
          async (uri) => {
            const img = new Image()
            img.src = uri
            await img.decode()
            const canvas = document.createElement('canvas')
            canvas.width = 128
            canvas.height = 128
            const ctx = canvas.getContext('2d')
            ctx.drawImage(img, 0, 0, 128, 128)
            const pixels = ctx.getImageData(0, 0, 128, 128).data
            let bright = 0,
              nonBlack = 0
            const tones = new Set()
            for (let i = 0; i < pixels.length; i += 4) {
              const value = Math.max(pixels[i], pixels[i + 1], pixels[i + 2])
              if (value >= 110) bright++
              if (value >= 16) nonBlack++
              tones.add(value)
            }
            return { bright, nonBlack, tones: tones.size, points: 128 * 128 }
          },
          `data:image/png;base64,${bytes.toString('base64')}`,
        )
        observations.pictures[tag] = { ...check, sha256: digest(bytes) }
        console.log(label, tag, check)
        assert(
          check.nonBlack > 8000 && check.bright >= 10 && check.tones > 15,
          `${tag} missing visible pixels`,
        )
      }
      await p.addInitScript(() => {
        if (location.hash !== '#fail-precision') return
        const proto = WebGL2RenderingContext.prototype
        const original = proto.getShaderPrecisionFormat
        let n = 0
        proto.getShaderPrecisionFormat = function (shader, level) {
          if (this.canvas?.id === 'sea' && shader === this.VERTEX_SHADER && level === this.HIGH_FLOAT) {
            document.body.dataset.losses = String(++n)
            return null
          }
          return original.call(this, shader, level)
        }
      })
      async function ready() {
        await p.locator('#boot').waitFor({ state: 'detached', timeout: 35000 })
        assert.equal(await p.evaluate(() => 'tide' in window), false)
        await button('new:survival').waitFor()
        const active = await p.evaluate(() => {
          const gl = document.querySelector('canvas#sea')?.getContext('webgl2')
          return gl && !gl.isContextLost() && gl.drawingBufferWidth > 0 && gl.drawingBufferHeight > 0
        })
        assert.equal(active, true)
        assert.equal(await p.locator('canvas#sea').count(), 1)
      }
      async function store() {
        const entries = await p.evaluate(() =>
          Object.keys(localStorage)
            .filter((k) => k.startsWith('jelly.tide.v2.1'))
            .sort()
            .map((k) => [k, localStorage.getItem(k)]),
        )
        assert(entries.some(([k, v]) => k === 'jelly.tide.v2.1' && v.length > 500))
        return digest(JSON.stringify(entries))
      }
      await p.goto(home)
      await ready()
      observations.build = await p.locator('script[src]').getAttribute('src')
      await tap('new:survival')
      await p.locator('[data-field=seed]').fill('842719')
      await tap('create')
      if (await p.locator('#ui[data-lens=intro]').count()) await tap('land')
      for (const action of [
        'showMove',
        'travel:start-wood',
        'gather:start-wood',
        'axeHelp',
        'gather:start-stone',
        'axeHelp',
        'craft:axe',
        'back',
        'pause',
        'save',
      ])
        await tap(action)
      assert.match(await p.locator('#notice').innerText(), /已保存/)
      await tap('home')
      await button('resume').waitFor()
      const baseline = await store()
      // A query string makes this a real top-level reload even when the path is the same.
      await p.goto(`${home}?boot=check#fail-precision`)
      const reload = p.getByRole('button', { name: '重新加载' })
      await reload.waitFor()
      assert.match(await p.locator('#boot p').innerText(), /暂时无法启动/)
      observations.failureCount = Number(await p.locator('body').getAttribute('data-losses'))
      assert.equal(observations.failureCount, 3)
      await capture('prompt')
      const stopped = await store()
      assert.equal(stopped, baseline)
      // Remove only the injected fault selector. The actual retry is a click or tap.
      await p.evaluate(() => history.replaceState(null, '', location.pathname))
      const navigated = p.waitForEvent('load')
      await press(reload)
      await navigated
      await ready()
      const restored = await store()
      assert.equal(restored, baseline)
      observations.worldSlotHashes = { baseline, stopped, restored }
      await capture('title')
      await tap('resume')
      await button('cycle').waitFor()
      observations.gear = await button('cycle').innerText()
      assert.match(observations.gear, /石刃斧/)
      await capture('camp')
      assert.deepEqual(observations.issues, [])
      console.log(label, 'save unchanged, axe equipped, visible after reload')
    } finally {
      await browser.close()
    }
  }
  await writeFile(`docs/restart-${name}.json`, `${JSON.stringify(report, null, 2)}\n`)
} finally {
  await server.close()
}
