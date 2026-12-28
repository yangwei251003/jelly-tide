import { chromium } from 'playwright'
import { preview } from 'vite'
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'

// Measure each phase while the unmodified build is steering the character.
// Tag only complete intervals spent within the same phase. Report the
// transition stalls separately so a fast still frame cannot hide them.
async function crossSea(page, mobile, results) {
  const click = async (a) => {
    const b = page.locator(`[data-act="${a}"]:not([inert] *)`).first()
    await (mobile ? b.tap() : b.click())
  }
  const start = async () => {
    await page.evaluate(() => {
      const log = { last: 0, label: '', data: [], handle: 0 }
      window.captureSwim = log
      const frame = (t) => {
        const lens = document.getElementById('ui')?.dataset.lens
        const stride = document.getElementById('stride')?.textContent ?? ''
        const label = document.querySelector('.cloud-pass')
          ? 'cloud'
          : lens === 'sail'
            ? 'rowing'
            : stride.includes('游泳')
              ? 'swim'
              : stride.includes('涉水')
                ? 'wade'
                : 'other'
        const width = document.getElementById('sea').width
        if (log.last) log.data.push([label, t - log.last, width, log.label])
        log.last = t
        log.label = label
        log.handle = requestAnimationFrame(frame)
      }
      log.handle = requestAnimationFrame(frame)
    })
  }
  const stop = () =>
    page.evaluate(() => {
      const log = window.captureSwim
      cancelAnimationFrame(log.handle)
      delete window.captureSwim
      return log.data
    })
  const arrived = async (name) => {
    await page.waitForFunction(
      (text) =>
        document.getElementById('clock')?.textContent.includes(text) &&
        !document.querySelector('.cloud-pass') &&
        !document.getElementById('ui')?.dataset.lens,
      name,
      { timeout: 40000 },
    )
  }
  for (const id of [1, 0]) {
    await click('map')
    await click('atlas')
    if (id) await click('plot:1')
    await start()
    await click(id ? 'swim:1' : 'sail:0')
    await arrived(id ? '白沫浅湾' : '泊舟营地')
    const values = await stop()
    const target = id ? 'swim' : 'rowing'
    if (values.filter(([tag, , , from]) => tag === target && from === target).length < 6)
      throw Error(`Not enough frames for ${target}`)
    for (const [tag, name] of [
      [target, target],
      ['cloud', `cloud after ${target}`],
    ]) {
      const row = values.filter(([phase, , , from]) => phase === tag && from === tag)
      if (!row.length) throw Error(`Missing ${name}`)
      const widths = row.map(([, , width]) => width)
      const ms = row.map(([, delta]) => delta).sort((a, b) => a - b)
      const n = ms.length
      const total = ms.reduce((x, y) => x + y, 0)
      const item = {
        scene: name,
        frames: n,
        duration: Math.round(total),
        minWidth: Math.min(...widths),
        maxWidth: Math.max(...widths),
        fps: +((1000 * n) / total).toFixed(2),
        median: +ms[Math.floor(n * 0.5)].toFixed(2),
        p95: +ms[Math.floor(n * 0.95)].toFixed(2),
        over50ms: ms.filter((t) => t > 50).length,
        maxIncludingBoundary: +Math.max(
          ...values.filter(([phase, , , from]) => phase === tag || from === tag).map(([, dt]) => dt),
        ).toFixed(2),
      }
      results.push(item)
      console.log(item)
    }
  }
}

const server = await preview({ preview: { host: '127.0.0.1', port: 4297, strictPort: true, open: false } })
const url = 'http://127.0.0.1:4297/'
const browser = await chromium.launch({
  headless: true,
  args: [
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
      ? ['--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader']),
  ],
})
const issues = []
const files = {}
const scenarios = []
const length = Number(process.env.TIDE_FRAMES) || 300
const output = process.env.TIDE_RESULT || '.local/performance.json'
try {
  for (const name of await readdir('dist', { recursive: true, withFileTypes: true })) {
    if (name.isDirectory()) continue
    const data = await readFile(`${name.parentPath}/${name.name}`)
    files[name.name] = { bytes: data.length, gzip: gzipSync(data, { level: 9 }).length }
  }
  const tabs = process.env.TIDE_QUICK ? [false] : [false, true]
  for (const mobile of tabs) {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1920, height: 1080 }
    const page = await browser.newPage({
      viewport,
      deviceScaleFactor: mobile ? 2 : 1,
      hasTouch: mobile,
      isMobile: mobile,
      locale: 'zh-CN',
    })
    const requested = new Set()
    page.on('console', (m) => {
      if (['warning', 'error'].includes(m.type())) issues.push(m.text().slice(0, 420))
    })
    page.on('pageerror', (e) => issues.push(e.message))
    page.on('response', (r) => {
      const u = new URL(r.url())
      if (r.status() >= 400 || u.origin !== new URL(url).origin) issues.push(`${u.pathname} ${r.status()}`)
      requested.add(u.pathname)
    })
    await page.goto(url)
    await page.waitForSelector('#boot', { state: 'detached' })
    const platform = await page.evaluate(() => {
      const canvas = document.querySelector('canvas')
      const gl = canvas.getContext('webgl2')
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      return {
        renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '未提供',
        size: [canvas.width, canvas.height],
        start: Math.round(performance.now()),
        resourceBytes: performance
          .getEntriesByType('resource')
          .reduce((sum, a) => sum + a.encodedBodySize, 0),
        qa: 'tide' in window,
      }
    })
    console.log(viewport, platform)
    const firstScreen = Array.from(requested)
    const results = []
    const sample = async (label, n = length) => {
      const summary = await page.evaluate(async (count) => {
        const raf = () => new Promise((r) => requestAnimationFrame(r))
        for (let i = 0; i < 55; i++) await raf()
        const values = []
        const canvas = document.querySelector('#sea')
        let minWidth = canvas.width,
          maxWidth = canvas.width
        const start = await raf()
        let last = start
        for (let i = 0; i < count; i++) {
          const now = await raf()
          values.push(now - last)
          minWidth = Math.min(minWidth, canvas.width)
          maxWidth = Math.max(maxWidth, canvas.width)
          last = now
        }
        const ms = last - start
        values.sort((a, b) => a - b)
        return {
          frames: count,
          duration: Math.round(ms),
          minWidth,
          maxWidth,
          fps: Number(((1000 * count) / ms).toFixed(2)),
          median: Number(values[Math.floor(count * 0.5)].toFixed(2)),
          p95: Number(values[Math.floor(count * 0.95)].toFixed(2)),
          over50ms: values.filter((n) => n > 50).length,
        }
      }, n)
      const entry = { scene: label, ...summary }
      results.push(entry)
      console.log(entry)
    }
    const click = async (a) =>
      page.locator(`[data-act="${a}"]:not([inert] *)`).first().click({ timeout: 10000 })
    const start = async (mode) => {
      await click(`new:${mode}`)
      await page.locator('[data-field=seed]').fill('842719')
      await click('create')
      if (await page.locator('#ui[data-lens=intro]').count()) await click('land')
    }
    await sample('title', Math.min(180, length))
    await start('survival')
    await click('skip')
    await sample('camp')
    await page.mouse.move(viewport.width * 0.29, viewport.height * 0.38)
    await page.mouse.down()
    const movement = sample('orbit')
    for (let i = 0; i < 59; i++)
      await page.mouse.move(
        viewport.width * (0.29 + i * 0.0071),
        viewport.height * (0.38 + 0.034 * Math.sin(i * 0.1)),
        { steps: 4 },
      )
    await page.mouse.up()
    await movement
    if (!process.env.TIDE_QUICK) {
      await crossSea(page, mobile, results)
      await click('pause')
      await click('home')
      await start('creative')
      await click('world')
      await click('time:3')
      await click('weather:3')
      await click('back')
      await sample('entire island, storm')
      await click('tool:raise')
      await page.mouse.move(viewport.width * 0.31, viewport.height * 0.45)
      await page.mouse.down()
      const strokes = sample('terrain stroke, storm', Math.min(240, length))
      for (let i = 0; i < 130; i++)
        await page.mouse.move(
          viewport.width * (0.445 + 0.17 * Math.sin(i * 0.07)),
          viewport.height * (0.465 + 0.075 * Math.sin(i * 0.17)),
          { steps: 2 },
        )
      await page.mouse.up()
      await strokes
      if (!(await page.locator('[data-act=undo]').first().isEnabled())) throw Error('missing brush edit')
      await click('toggleWalk')
      await click('map')
      await click('atlas')
      await click('inspect:9')
      await click('sail:9')
      await page.locator('.cloud-pass').waitFor({ state: 'detached' })
      await page.waitForFunction(() => document.getElementById('clock')?.textContent.includes('逆浪风槽'))
      await sample('on foot, offshore storm')
      await click('map')
      await click('atlas')
      await click('inspect:13')
      await click('sail:13')
      await page.locator('.cloud-pass').waitFor({ state: 'detached' })
      await page.waitForFunction(() => document.getElementById('clock')?.textContent.includes('雪线驿道'))
      await click('toggleWalk')
      await sample('snow ridge, entire island')
    }
    scenarios.push({ viewport, mobile, platform, firstScreen, results, requested: Array.from(requested) })
    await page.close()
  }
  const report = { browser: browser.version(), date: new Date().toISOString(), files, issues, scenarios }
  await mkdir('.local', { recursive: true })
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`)
  console.log('结果', output, issues)
  if (issues.length) process.exitCode = 1
} finally {
  await browser.close()
  await server.close()
}
