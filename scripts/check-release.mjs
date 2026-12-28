import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFile, mkdir } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'

const engine = process.env.TIDE_ENGINE ?? 'chromium'
if (!['chromium', 'webkit', 'firefox'].includes(engine)) throw Error('Expected chromium, firefox or webkit')
const remote = process.env.TIDE_PAGE
const local = pathToFileURL(resolve('releases/果冻屿-孤岛求生.html')).href
const server = remote
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4308, strictPort: true, open: false } })
const urls = remote
  ? [remote]
  : engine === 'chromium'
    ? [local, 'http://127.0.0.1:4308/']
    : ['http://127.0.0.1:4308/']
const extra =
  process.platform === 'win32' && !process.env.SOFTWARE_GL
    ? ['--use-angle=d3d11']
    : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
const browser = await { chromium, firefox, webkit }[engine].launch(
  engine === 'chromium' ? { args: ['--enable-webgl', '--ignore-gpu-blocklist', ...extra] } : {},
)
console.log(engine, browser.version())
await mkdir('.local', { recursive: true })
try {
  for (const url of urls) {
    const file = url === local,
      label = file ? 'portable' : remote ? 'online' : engine === 'chromium' ? 'dist' : engine
    const issues = [],
      requests = [],
      origin = new URL(url).origin
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      locale: 'zh-CN',
      offline: file,
    })
    page.on('request', (r) => {
      const u = new URL(r.url())
      if (u.protocol === 'blob:' || u.protocol === 'data:') return
      requests.push(u.pathname)
      if (file ? u.href !== url : u.origin !== origin) issues.push(`external ${u.origin}`)
    })
    page.on('pageerror', (e) => issues.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) issues.push(`${r.status()} ${r.url()}`)
    })
    page.on('console', (m) => {
      if (['warning', 'error'].includes(m.type())) issues.push(m.text().slice(0, 300))
    })
    const btn = (a) => page.locator(`[data-act="${a}"]:not([inert] *)`).first()
    const click = (a) => btn(a).click({ timeout: 12000 })
    const ready = async () => {
      await page.waitForSelector('#boot', { state: 'detached', timeout: 24000 })
      assert.equal(await page.evaluate(() => 'tide' in window), false)
      assert.equal(
        await page.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0)),
        true,
      )
      assert.equal(await page.locator('canvas').count(), 1)
    }
    try {
      const response = await page.goto(url, { waitUntil: 'load', timeout: 45000 })
      await ready()
      if (!file) {
        assert.equal(response.status(), 200)
        const html = await readFile('dist/index.html', 'utf8')
        assert.equal((await response.text()).replaceAll('\r', ''), html.replaceAll('\r', ''))
      }
      await page.screenshot({ path: `.local/${label}-home.png` })
      await click('new:survival')
      await page.locator('[data-field=seed]').fill('842719')
      await click('create')
      if (await page.locator('#ui[data-lens=intro]').count()) await click('land')
      for (const a of [
        'showMove',
        'travel:start-wood',
        'gather:start-wood',
        'axeHelp',
        'gather:start-stone',
        'axeHelp',
        'craft:axe',
        'back',
        'rest',
        'sleep:2',
        'book',
        'back',
        'pause',
        'save',
      ])
        await click(a)
      assert.match(await page.locator('#notice').innerText(), /已保存/)
      await page.reload()
      await ready()
      await click('resume')
      await btn('cycle').waitFor()
      assert.match(await btn('cycle').innerText(), /石刃斧/)
      await page.screenshot({ path: `.local/${label}-camp.png` })
      await click('pause')
      await click('home')
      await click('new:creative')
      assert.equal(await page.locator('[data-field=chart] option:enabled').count(), 19)
      await page.locator('[data-field=chart]').selectOption('13')
      await click('create')
      if (await page.locator('#ui[data-lens=intro]').count()) await click('land')
      await click('tool:raise')
      await page.mouse.click(739, 512)
      assert.equal(await btn('undo').isEnabled(), true)
      await click('undo')
      await click('redo')
      await click('save')
      assert.match(await page.locator('#notice').innerText(), /已保存/)
      await page.reload()
      await ready()
      await click('resume')
      await click('undo')
      assert.equal(await btn('redo').isEnabled(), true)
      await click('world')
      await click('weather:1')
      await click('time:2')
      await click('back')
      await page.screenshot({ path: `.local/${label}-creative.png` })
      await click('toggleWalk')
      await btn('map').waitFor()
      assert.match(await page.locator('#clock').innerText(), /雪线驿道/)
      await click('map')
      await click('atlas')
      await click('inspect:8')
      await click('sail:8')
      await page.locator('.cloud-pass').waitFor({ state: 'detached' })
      await page.waitForFunction(() => document.getElementById('clock')?.textContent.includes('赤松炭谷'))
      await page.screenshot({ path: `.local/${label}-ash.png` })
      await page.reload()
      await ready()
      await click('resume')
      await page.waitForFunction(() => document.getElementById('clock')?.textContent.includes('赤松炭谷'))
      await click('map')
      await click('atlas')
      await click('inspect:13')
      await click('sail:13')
      await page.locator('.cloud-pass').waitFor({ state: 'detached' })
      await page.waitForFunction(() => document.getElementById('clock')?.textContent.includes('雪线驿道'))
      await click('toggleWalk')
      assert.equal(await btn('redo').isEnabled(), true)
      await page.close()
      assert.deepEqual(issues, [])
      console.log(
        label,
        'PASS | survival tutorial, axe retained, brush history, weather, 19 global entries, per-island saves and clouds, no QA API | resources',
        new Set(requests).size,
        'issues',
        issues.length,
      )
    } catch (error) {
      console.log(label, issues)
      if (!page.isClosed()) {
        await page.screenshot({ path: `.local/${label}-error.png` })
        console.log((await page.locator('body').innerText()).slice(0, 350))
      }
      throw error
    }
  }
} finally {
  await browser.close()
  if (server) await server.close()
}
