import { webkit } from 'playwright'
import { preview } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

// Use a new WebKit process and an empty data store each time. No retry fallback.
const server = await preview({ preview: { host: '127.0.0.1', port: 4318, strictPort: true, open: false } })
const report = { physicalDevice: false, starts: [], issues: [] }
const path = process.env.TIDE_STARTUP ?? 'docs/startup.json'
await mkdir('.local', { recursive: true })
try {
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [393, 681],
    [390, 844],
  ]) {
    const browser = await webkit.launch()
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
      locale: 'zh-CN',
    })
    const i = report.starts.length + 1,
      log = { browser: browser.version(), width, height, title: false, landfall: false }
    report.starts.push(log)
    const issue = (message) => report.issues.push({ i, message })
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) issue(m.text().slice(0, 160))
    })
    page.on('pageerror', (e) => issue(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) issue(new URL(r.url()).pathname)
    })
    const button = (name) => page.locator(`[data-act="${name}"]:not([inert] *)`).first()
    try {
      const response = await page.goto('http://127.0.0.1:4318/', { timeout: 40000 })
      assert.equal(response.status(), 200)
      await page.locator('#boot').waitFor({ state: 'detached', timeout: 30000 })
      log.title = await button('new:creative').isVisible()
      assert(log.title)
      await button('new:creative').tap({ timeout: 12000 })
      await page.locator('[data-field=seed]').fill('1')
      await page.locator('[data-field=chart]').selectOption('4')
      await button('create').tap({ timeout: 12000 })
      await button('tool:raise').waitFor({ timeout: 12000 })
      assert.equal(await button('fix').count(), 0)
      const state = await page.evaluate(() => {
        const canvas = document.querySelector('#sea')
        const gl = canvas.getContext('webgl2')
        const lost = gl?.isContextLost() ?? true
        return {
          lost,
          css: canvas.getBoundingClientRect().width,
          land: document.querySelector('.world-name b')?.textContent,
          source: [...document.scripts]
            .find((s) => s.src)
            ?.src.split('/')
            .at(-1),
        }
      })
      assert.equal(state.lost, false)
      assert.equal(state.css, width)
      assert.equal(state.land, '残阳盐田')
      log.landfall = true
      log.build = state.source
      await page.screenshot({ path: `.local/boot-webkit-${i}.png` })
    } catch (e) {
      issue(e.message.split('\n')[0].substring(0, 145))
      log.notice = await page
        .locator('#boot p')
        .first()
        .textContent({ timeout: 1500 })
        .catch(() => null)
      await page.screenshot({ path: `.local/boot-webkit-failure-${i}.png`, timeout: 7000 }).catch(() => {})
    } finally {
      await browser.close()
    }
    console.log('WebKit', i, width, height, log.title, log.landfall, report.issues.length)
  }
  // Fault injection is reported separately from the five ordinary cold starts.
  // Simulate a context with unavailable precision data before the first frame.
  report.injected = []
  for (const permanent of [false, true]) {
    const browser = await webkit.launch()
    try {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
        locale: 'zh-CN',
      })
      const issue = (message) => report.issues.push({ permanent, message })
      page.on('console', (m) => {
        if (['warning', 'error'].includes(m.type())) issue(m.text().slice(0, 130))
      })
      page.on('pageerror', (e) => issue(e.message))
      page.on('response', (r) => {
        if (r.status() >= 400) issue(new URL(r.url()).pathname)
      })
      await page.addInitScript((always) => {
        const proto = WebGL2RenderingContext.prototype
        const precision = proto.getShaderPrecisionFormat
        let count = 0
        proto.getShaderPrecisionFormat = function (shader, level) {
          if (
            this.canvas?.id === 'sea' &&
            shader === this.VERTEX_SHADER &&
            level === this.HIGH_FLOAT &&
            (always || !count)
          ) {
            document.body.dataset.faults = String(++count)
            return null
          }
          return precision.call(this, shader, level)
        }
      }, permanent)
      await page.goto('http://127.0.0.1:4318/')
      const retry = page.getByRole('button', { name: '重新加载' })
      if (permanent) {
        await retry.waitFor({ timeout: 15000 })
        assert.match(await page.locator('#boot p').innerText(), /暂时无法启动/)
        await page.waitForTimeout(2400)
        await page.screenshot({ path: '.local/boot-webkit-notice.png' })
      } else {
        await page.locator('#boot').waitFor({ state: 'detached', timeout: 30000 })
        assert(await page.locator('[data-act="new:creative"]').isVisible())
        await page.screenshot({ path: '.local/boot-webkit-recovered.png' })
      }
      const faults = Number(await page.locator('body').getAttribute('data-faults'))
      assert.equal(faults, permanent ? 3 : 1)
      assert.equal(await page.locator('canvas#sea').count(), 1)
      assert.equal(await retry.isVisible(), permanent)
      const state = { faults, permanent, result: permanent ? 'reload prompt' : 'title' }
      report.injected.push(state)
      console.log('WebKit synthetic', state)
    } finally {
      await browser.close()
    }
  }
  if (report.issues.length === 0) await writeFile(path, `${JSON.stringify(report, null, 2)}\n`)
  assert.deepEqual(report.issues, [])
} finally {
  await server.close()
}
