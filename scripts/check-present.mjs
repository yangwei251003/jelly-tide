// Lose the context *inside* the first real draw, before the DOM loss event.
// Test transient recovery, delayed restoration and a user-requested reload.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'
const engine = process.env.TIDE_ENGINE ?? 'chromium'
const site = process.env.TIDE_PAGE
const out = `.local/present/${engine}${site ? '-site' : ''}`
const url = site || 'http://127.0.0.1:17583/'
const entry = (await readFile('dist/index.html', 'utf8')).match(/index-[\w-]+\.js/)[0]
const report = { engine, entry, physicalDevice: false, live: !!site, cases: [], issues: [] }
await mkdir(out, { recursive: true })
const server = site
  ? null
  : await preview({
      configFile: false,
      build: { outDir: 'dist' },
      preview: { host: '127.0.0.1', port: 17583, strictPort: true, open: false },
    })
try {
  for (const method of ['prompt-then-restore', 'early-restore', 'prompt-then-reload']) {
    const b = await { chromium, firefox, webkit }[engine].launch(
      engine === 'chromium'
        ? {
            args: [
              '--enable-webgl',
              '--ignore-gpu-blocklist',
              ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
            ],
          }
        : {},
    )
    try {
      report.browser = b.version()
      const p = await b.newPage({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        locale: 'zh-CN',
        ...(engine === 'firefox' ? {} : { isMobile: true }),
      })
      p.setDefaultTimeout(65000)
      p.on('pageerror', (e) => report.issues.push(e.message.slice(0, 122)))
      const row = { method, warnings: [] }
      report.cases.push(row)
      p.on('console', (m) => {
        if (m.type() === 'error') report.issues.push(m.text().slice(0, 122))
        if (m.type() === 'warning') {
          const note = m.text().replace(/0x[0-9a-f]+/gi, 'GL')
          row.warnings.push(note.slice(0, 165))
          if (!/context was lost|WebGL: context lost|GPU stall due to ReadPixels/i.test(note))
            report.issues.push(note.slice(0, 165))
        }
      })
      await p.addInitScript(() => {
        if (sessionStorage.getItem('test-interrupt')) return
        const state = { injected: 0, lost: 0, restored: 0, initiallyVisible: false, disappeared: false }
        const proto = WebGL2RenderingContext.prototype
        const draw = proto.drawElements
        window.presentTest = state
        proto.drawElements = function (...args) {
          const value = draw.apply(this, args)
          if (this.canvas.id !== 'sea' || state.injected) return value
          proto.drawElements = draw
          const ext = this.getExtension('WEBGL_lose_context')
          if (!ext) throw new Error('Missing WEBGL_lose_context')
          sessionStorage.setItem('test-interrupt', '1')
          const cover = document.getElementById('boot')
          state.injected++
          state.initiallyVisible = !!cover
          const watch = new MutationObserver(() => {
            if (!cover?.isConnected && !state.restored) state.disappeared = true
          })
          watch.observe(document.body, { childList: true, subtree: true })
          this.canvas.addEventListener(
            'webglcontextlost',
            () => {
              state.lost++
              state.lostAt = Math.round(performance.now())
            },
            { once: true },
          )
          this.canvas.addEventListener(
            'webglcontextrestored',
            () => {
              state.restored++
              watch.disconnect()
            },
            { once: true },
          )
          window.continuePresent = () => ext.restoreContext()
          ext.loseContext()
          return value
        }
      })
      const checkEntry = async () => {
        assert.equal(
          await p
            .locator('script[src]')
            .first()
            .evaluate((el) => el.src.split('/').at(-1)),
          entry,
        )
        assert.equal(await p.evaluate(() => 'tide' in window), false)
      }
      assert.equal((await p.goto(url, { timeout: 90000 })).status(), 200)
      await checkEntry()
      await p.waitForFunction(() => window.presentTest.lost === 1)
      await p.waitForTimeout(300)
      const idle = await p.evaluate(() => ({
        ...window.presentTest,
        overlay: !!document.getElementById('boot'),
        disabled: document.querySelector('#ui').inert,
      }))
      row.idle = idle
      assert(idle.overlay && idle.disabled && !idle.disappeared && idle.initiallyVisible)
      assert.equal(idle.injected, 1)
      const retry = p.locator('#boot button')
      if (method.startsWith('prompt')) {
        await retry.waitFor()
        row.offeredAfterMs = await p.evaluate(
          () => Math.round(performance.now()) - window.presentTest.lostAt,
        )
        assert.equal(await retry.count(), 1)
        assert.equal(await retry.innerText(), '重新加载')
        row.prompt = await p.locator('#boot p').innerText()
        await p.screenshot({ path: `${out}/${method}.png`, scale: 'css' })
      }
      if (method.endsWith('reload')) {
        await Promise.all([p.waitForEvent('domcontentloaded'), retry.tap()])
        await checkEntry()
      } else {
        await p.evaluate(() => window.continuePresent())
        await p.waitForFunction(() => window.presentTest.restored === 1)
        assert.equal(await p.evaluate(() => window.presentTest.disappeared), false)
      }
      await p.locator('#boot').waitFor({ state: 'detached' })
      const button = (key) => p.locator(`[data-act="${key}"]:not([inert] *)`).first()
      await button('new:creative').tap()
      assert.equal(await p.locator('[data-field=chart] option:enabled').count(), 19)
      await p.locator('[data-field=chart]').selectOption('4')
      await button('create').tap()
      if (await p.locator('#ui[data-lens=intro]').count()) await button('land').tap()
      await button('tool:raise').waitFor()
      assert.equal(await p.locator('canvas#sea').count(), 1)
      row.island = await p.locator('.world-name b').innerText()
      assert.equal(row.island, '残阳盐田')
      assert.equal(await p.locator('#sea').evaluate((c) => c.getContext('webgl2').isContextLost()), false)
      await p.screenshot({ path: `${out}/${method}-ready.png`, scale: 'css' })
      console.log(engine, method, row.island, row.offeredAfterMs ?? 'no wait')
    } finally {
      await b.close()
    }
  }
  assert.deepEqual(report.issues, [])
} finally {
  await writeFile(`${out}/report.json`, `${JSON.stringify(report, null, 2)}\n`)
  await server?.close()
}
