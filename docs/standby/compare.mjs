// Compare a disconnected development socket with two static versions.
// Each trial uses a new browser context and a throwaway world on localhost.
import { chromium } from 'playwright'
import { createServer, preview, version } from 'vite'
import { join } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { serveLab } from './serve.mjs'

const port = 17397
const origin = `http://127.0.0.1:${port}`
const host = { port, host: '127.0.0.1', strictPort: true, open: false }
const folder = '.local/standby'
await mkdir(folder, { recursive: true })
const results = []
const args = [
  '--enable-webgl',
  '--ignore-gpu-blocklist',
  ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
    ? ['--use-angle=d3d11']
    : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
]
const browser = await chromium.launch({ args })
try {
  for (const kind of ['dev', 'lab', 'release']) {
    const dev = kind === 'dev'
    const site = dev
      ? await createServer({
          configFile: false,
          logLevel: 'error',
          cacheDir: '.local/standby/cache',
          server: { ...host, watch: null, hmr: false },
        })
      : kind === 'lab'
        ? await serveLab(port)
        : await preview({ preview: host, logLevel: 'error' })
    const context = await browser.newContext({
      viewport: { width: 393, height: 681 },
      deviceScaleFactor: 2.75,
      locale: 'zh-CN',
      hasTouch: true,
      isMobile: true,
    })
    const log = {
      kind,
      vite: version,
      browser: browser.version(),
      client: false,
      wsCount: 0,
      navigation: [],
      lost: 0,
      failures: [],
    }
    try {
      if (dev) await site.listen()
      const page = await context.newPage()
      const button = (name) => page.locator(`[data-act="${name}"]:not([inert] *)`).first()
      const tap = (name) => button(name).tap()
      const ready = () => page.locator('#boot').waitFor({ state: 'detached' })
      const mark = (tag) => page.screenshot({ path: join(folder, `${kind}-${tag}.png`) })
      const snapshot = async (label) => {
        const value = await page.evaluate(() =>
          Object.keys(localStorage)
            .filter((k) => /^jelly\.tide\.v2\.1(?:\.|$)/.test(k))
            .sort()
            .map((k) => [k, localStorage.getItem(k)]),
        )
        assert(value.some(([k, v]) => k === 'jelly.tide.v2.1' && v.length > 500))
        const sha = createHash('sha256').update(JSON.stringify(value)).digest('hex')
        log[label] = sha
        return sha
      }
      page.on('framenavigated', (f) => {
        if (f === page.mainFrame()) log.navigation.push(new URL(f.url()).pathname)
      })
      page.on('websocket', () => log.wsCount++)
      page.on('request', (r) => {
        if (new URL(r.url()).pathname === '/@vite/client') log.client = true
      })
      page.on('pageerror', (e) => log.failures.push(e.message.slice(0, 120)))
      page.on('console', (m) => {
        if (m.text().includes('[vite] server connection lost')) log.lost++
        if (['error', 'warning'].includes(m.type())) log.failures.push(m.text().split('?')[0].slice(0, 80))
      })
      page.setDefaultTimeout(24000)
      const res = await page.goto(`${origin}/?qa`)
      assert.equal(res.status(), 200)
      await ready()
      log.entry = await page.locator('script[src]').last().getAttribute('src')
      log.readers = await page.evaluate(() => 'tide' in window)
      assert.equal(log.readers, kind !== 'release')
      assert.equal(log.client, dev)
      await tap('new:survival')
      await page.locator('[data-field=seed]').fill('842719')
      await tap('create')
      if (await page.locator('#ui[data-lens=intro]').count()) await tap('land')
      for (const name of [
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
        await tap(name)
      assert.match(await page.locator('#notice').innerText(), /已保存/)
      const hash = await snapshot('before')
      await mark('before')
      assert.equal(log.navigation.length, 1)
      assert.equal(site.ws?.clients?.size ?? 0, dev ? 1 : 0)
      if (dev) {
        // Disconnect only the single test server's own development client.
        const nav = page.waitForEvent('load')
        for (const client of site.ws.clients) client.socket.terminate()
        await nav
        await ready()
        await button('resume').waitFor()
      } else {
        // The static builds do not have a websocket. Take this browser context
        // offline, suspend the page, resume it, and re-establish connectivity.
        const session = await context.newCDPSession(page)
        await context.setOffline(true)
        await session.send('Page.setWebLifecycleState', { state: 'frozen' })
        await new Promise((ok) => setTimeout(ok, 2500))
        await session.send('Page.setWebLifecycleState', { state: 'active' })
        await context.setOffline(false)
        await session.detach()
        await page.waitForTimeout(1800)
      }
      log.after = await page.evaluate(() => ({
        type: performance.getEntriesByType('navigation')[0]?.type,
        title: !!document.querySelector('[data-act=resume]'),
        pause: !!document.querySelector('[data-act=home]'),
      }))
      await mark('after')
      assert.equal(await snapshot('afterConnection'), hash)
      assert.equal(log.navigation.length, dev ? 2 : 1)
      assert.equal(log.after.title, dev)
      assert.equal(log.after.pause, !dev)
      assert.equal(log.lost, dev ? 1 : 0)
      if (!dev) assert.equal(log.wsCount, 0)
      await tap(dev ? 'resume' : 'back')
      log.gear = await button('cycle').innerText()
      assert.match(log.gear, /石刃斧/)
      await mark('played')
      assert.equal(await snapshot('afterContinue'), hash)
      assert.deepEqual(log.failures, [])
      results.push(log)
      console.log(kind, log.navigation.length, log.wsCount, log.gear)
    } finally {
      await writeFile(join(folder, `${kind}.json`), `${JSON.stringify(log, null, 2)}\n`)
      await context.close()
      await site.close()
    }
  }
  assert.equal(results.length, 3)
  await writeFile(join(folder, 'checks.json'), `${JSON.stringify(results, null, 2)}\n`)
} finally {
  await browser.close()
}
