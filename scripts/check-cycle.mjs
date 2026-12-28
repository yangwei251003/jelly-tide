// Count WebGL allocations minus explicit deletes in a fresh browser executing
// the bundled game. Counters are handles, not VRAM bytes. No game globals.
import { strict as assert } from 'node:assert'
import { writeFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 4312, strictPort: true, open: false } })
const browser = await chromium.launch({
  args: [
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
      ? ['--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
  ],
})
try {
  const report = {
    date: new Date().toISOString(),
    browser: browser.version(),
    viewport: { width: 390, height: 844 },
    rounds: [],
    issues: [],
  }
  const page = await browser.newPage({
    viewport: report.viewport,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  })
  page.on('pageerror', (e) => report.issues.push(e.message))
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) report.issues.push(m.text().slice(0, 150))
  })
  page.on('response', (r) => {
    if (r.status() >= 400) report.issues.push(String(r.status()))
  })
  await page.addInitScript(() => {
    const counters = {}
    const gl = WebGL2RenderingContext.prototype
    for (const kind of ['Buffer', 'Texture', 'Program', 'VertexArray', 'Framebuffer', 'Renderbuffer']) {
      const create = gl[`create${kind}`],
        del = gl[`delete${kind}`]
      const handles = new WeakSet()
      counters[kind] = 0
      gl[`create${kind}`] = function (...params) {
        const obj = create.apply(this, params)
        if (obj) {
          handles.add(obj)
          counters[kind]++
        }
        return obj
      }
      gl[`delete${kind}`] = function (obj) {
        if (handles.delete(obj)) counters[kind]--
        return del.call(this, obj)
      }
    }
    window.resources = () => ({ ...counters })
  })
  const client = await page.context().newCDPSession(page)
  const tap = (act) => page.locator(`[data-act="${act}"]:not([inert] *)`).first().tap({ timeout: 14000 })
  const name = () => page.locator('.edit-head .world-name b')
  const turn = async (id, expected) => {
    await tap('atlas')
    await tap(`inspect:${id}`)
    await tap(`sail:${id}`)
    await page.locator('#ui[data-lens=sail]').waitFor({ state: 'detached', timeout: 14000 })
    await page.locator('.cloud-pass').waitFor({ state: 'detached', timeout: 15000 })
    await name().waitFor({ state: 'visible' })
    assert.equal(await name().innerText(), expected)
  }
  await page.goto('http://127.0.0.1:4312/')
  await page.locator('#boot').waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => 'tide' in window), false)
  await tap('new:creative')
  await page.locator('[data-field=seed]').fill('842719')
  const names = await page.locator('[data-field=chart] option:enabled').allTextContents()
  assert.equal(names.length, 19)
  await tap('create')
  if (await page.locator('#ui[data-lens=intro]').count()) await tap('land')
  const home = await name().innerText()
  assert(names[0].includes(home))
  for (let lap = 1; lap <= 3; lap++) {
    const seen = new Set()
    for (let step = 1; step <= names.length; step++) {
      const id = step % names.length
      await turn(id, names[id].split(' · ').at(-1).trim())
      const place = await name().innerText()
      assert(names[id].includes(place))
      seen.add(place)
    }
    assert.equal(seen.size, names.length)
    assert.equal(await name().innerText(), home)
    await page.waitForTimeout(1750)
    await client.send('HeapProfiler.collectGarbage')
    const { usedSize, backingStorageSize } = await client.send('Runtime.getHeapUsage')
    const dom = await client.send('Memory.getDOMCounters')
    const samples = await page.evaluate(() => ({
      gl: window.resources(),
      activeNodes: document.querySelectorAll('*').length,
      animations: document.getAnimations().length,
      localCharacters: Object.entries(localStorage).reduce((n, [k, v]) => n + k.length + v.length, 0),
      webglLost: document.querySelector('canvas').getContext('webgl2').isContextLost(),
      page: document.querySelector('.world-name b').textContent,
    }))
    assert.equal(samples.webglLost, false)
    const record = { lap, transitions: lap * names.length, usedSize, backingStorageSize, dom, ...samples }
    report.rounds.push(record)
    console.log(record)
  }
  await mkdir('.local', { recursive: true })
  await writeFile(process.env.TIDE_CYCLE ?? '.local/cycle.json', `${JSON.stringify(report, null, 2)}\n`)
  assert.deepEqual(report.issues, [])
  const first = report.rounds[0],
    last = report.rounds.at(-1)
  assert(first.gl.Buffer > 0 && first.gl.Texture > 0)
  assert(last.activeNodes <= first.activeNodes + 5)
  assert(last.usedSize - first.usedSize < 6 * 1024 * 1024)
  assert(last.gl.Texture - first.gl.Texture <= 2)
  assert(last.gl.Buffer - first.gl.Buffer <= 12)
} finally {
  await browser.close()
  await server.close()
}
