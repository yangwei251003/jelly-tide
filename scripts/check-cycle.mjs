// Count WebGL allocations minus explicit deletes in a fresh browser executing
// the bundled game. Counters are handles, not VRAM bytes. No game globals.
import { strict as assert } from 'node:assert'
import { writeFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const complete = process.argv.includes('--salvage') || process.env.TIDE_RELICS === '1'
const submerged = complete || process.argv.includes('--dives') || process.env.TIDE_SUBSEA === '1'
const laps = Number(process.env.TIDE_CYCLE_LAPS || 3)
assert(Number.isSafeInteger(laps) && laps >= 1 && laps <= 30)
const folder = (submerged ? '.local/reef-cycle' : '.local/cycle') + (laps === 3 ? '' : `-${laps}`)
await mkdir(folder, { recursive: true })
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
    soundings: [],
    physicalDevice: false,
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
    // Track detached UI without keeping it alive. Only read the weak
    // references after returning ashore and collecting garbage in a new task.
    const panels = new Set()
    let observed = 0
    window.watchPanel = () => {
      const panel = document.querySelector('.submerged')
      if (!panel) throw new Error('Missing dive panel')
      panels.add(new WeakRef(panel))
      observed++
    }
    window.panelCount = () => {
      for (const ref of panels) if (!ref.deref()) panels.delete(ref)
      return { observed, remaining: panels.size }
    }
  })
  const client = await page.context().newCDPSession(page)
  const tap = (act) => page.locator(`[data-act="${act}"]:not([inert] *)`).first().tap({ timeout: 14000 })
  const traceDive = async (id, lap) => {
    await tap('toggleWalk')
    await tap('map')
    await tap('reef')
    const panel = page.locator('.reef-plate')
    await panel.waitFor()
    const profile = await panel.locator('svg').getAttribute('aria-label')
    const relic = page.locator(`.reef-index [data-picture="relic-${id}"] .relic-art`)
    await relic.waitFor()
    await page.waitForFunction(() => document.querySelector('[data-sheet="soundings"]'))
    const info = await relic.evaluate(async (el) => {
      const url = getComputedStyle(el).backgroundImage.slice(5, -2)
      const img = new Image()
      img.src = url
      await img.decode()
      return {
        sheet: [img.width, img.height],
        w: el.offsetWidth,
        h: el.offsetHeight,
        position: getComputedStyle(el).backgroundPosition,
      }
    })
    assert(info.w > 16 && info.h > 20)
    assert.deepEqual(info.sheet, [928, 742])
    if (lap === 1)
      await page.locator('.reef-index').screenshot({ path: `${folder}/${id}-legend.png`, scale: 'css' })
    await tap('submerge')
    await page.locator('.submerged').waitFor()
    await page.evaluate(() => window.watchPanel())
    assert.equal(await page.locator('.air-label').innerText(), '无限潜息')
    await page.waitForTimeout(530)
    if (lap === 1) await page.screenshot({ path: `${folder}/${id}-water.png`, scale: 'css' })
    if (lap === 1) {
      const steer = async (index) => {
        const marker = page.locator('.echo-pin').nth(index)
        for (let attempt = 0; attempt < 3; attempt++) {
          if ((await marker.getAttribute('class')).includes('within')) return
          await tap('aimDive')
          await page.waitForFunction(
            (i) =>
              document.querySelectorAll('.echo-pin')[i].classList.contains('within') ||
              document.querySelector('.dive-target')?.getAttribute('aria-pressed') === 'true',
            index,
            { timeout: 5000 },
          )
          await page.locator('.dive-target[aria-pressed="false"]').waitFor({ timeout: 28000 })
          if ((await marker.getAttribute('class')).includes('within')) return
        }
        throw Error(`Cannot approach ${profile} target ${index}`)
      }
      await steer(0)
      assert.equal(await page.locator('.haul-label').innerText(), '0 / 3')
      await tap('takeDive')
      await page.waitForFunction(() => document.querySelector('.haul-label')?.textContent === '1 / 3')
      await steer(1)
      assert.equal(await page.locator('.haul-label').innerText(), '1 / 3')
      const target = page.locator('.echo-pin').nth(1)
      const pos = await target.boundingBox()
      assert(
        pos &&
          pos.x > 0 &&
          pos.y > 0 &&
          pos.x + pos.width <= report.viewport.width &&
          pos.y + pos.height <= report.viewport.height,
      )
      await page.waitForTimeout(110)
      await page.screenshot({ path: `${folder}/${id}-find.png` })
      if (complete) {
        // Follow only the public instrument readouts. Operate each distinct
        // mechanism, collect the note and touch the optional route marker.
        const word = page.locator('.lift-catch b')
        await steer(1)
        const method = await word.innerText()
        const count = page.locator('.haul-label')
        if (method === '挂钩') {
          await tap('takeDive')
          await page.locator('.dive-target:has-text("提起遗物")').waitFor()
          const stick = await page.locator('.dive-stick').boundingBox()
          const contact = { x: stick.x + stick.width / 2, y: stick.y + stick.height * 0.15, id: 2 }
          await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [contact] })
          try {
            await page.waitForFunction(
              () => document.querySelector('.haul-label').textContent === '2 / 3',
              undefined,
              { timeout: 12000 },
            )
          } finally {
            await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
          }
        } else if (method.startsWith('剪绳')) {
          for (let cut = 1; cut <= 3; cut++) {
            await steer(1)
            assert.equal(await word.innerText(), `剪绳 ${cut}/3`)
            await tap('takeDive')
            await page.waitForTimeout(360)
          }
        } else if (method === '静听' || method === '收录') {
          await page.locator('.lift-catch:has-text("收录")').waitFor({ timeout: 9500 })
          await tap('takeDive')
        } else {
          assert.equal(method, '校准')
          for (let i = 0; i < 4 && (await count.innerText()) === '1 / 3'; i++) {
            await steer(1)
            await page.waitForFunction(
              () => {
                const pointer = document.querySelector('.listening.dial i')
                return pointer && parseFloat(pointer.style.left) > 78
              },
              undefined,
              { timeout: 12500 },
            )
            await tap('takeDive')
            await page.waitForTimeout(380)
          }
        }
        await page.waitForFunction(() => document.querySelector('.haul-label').textContent === '2 / 3')
        await steer(2)
        await tap('takeDive')
        await page.waitForFunction(() => document.querySelector('.haul-label').textContent === '3 / 3')
        const buoy = page.locator('.flow-buoy')
        assert(await buoy.isVisible(), profile)
        for (let i = 0; i < 4 && (await buoy.isVisible()); i++) {
          await tap('aimDive')
          await page.waitForFunction(
            () =>
              document.querySelector('.flow-buoy').hidden ||
              document.querySelector('.dive-target').getAttribute('aria-pressed') === 'true',
          )
          await page.locator('.dive-target[aria-pressed="false"]').waitFor({ timeout: 28000 })
        }
        assert(await buoy.isHidden(), profile)
        info.operation = method
      }
    }
    const live = await page.evaluate(() => window.resources())
    // Pause and resume in the same WebGL context before following the ascent.
    if (lap === 2) {
      await tap('holdDive')
      await tap('resumeDive')
    }
    await tap('riseDive')
    await panel.waitFor()
    assert.equal(await page.locator('.submerged').count(), 0)
    if (complete && lap === 1) {
      const saved = await page.locator('.reef-result').innerText()
      assert.match(saved, /勘探点 \+3/)
      assert.match(saved, /顺潮航线已绘制/)
      info.broughtAshore = true
    }
    await tap('back')
    await tap('toggleWalk')
    await name().waitFor()
    const after = await page.evaluate(() => window.resources())
    assert(after.Buffer < live.Buffer)
    const row = { lap, id, profile, info, live, after }
    report.soundings.push(row)
    console.log('shoal', lap, id, profile, after.Buffer, after.Texture)
    await writeFile(`${folder}/progress.json`, JSON.stringify(report, null, 2))
  }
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
  for (let lap = 1; lap <= laps; lap++) {
    const seen = new Set()
    for (let step = 1; step <= names.length; step++) {
      const id = step % names.length
      await turn(id, names[id].split(' · ').at(-1).trim())
      const place = await name().innerText()
      assert(names[id].includes(place))
      seen.add(place)
      if (submerged) await traceDive(id, lap)
    }
    if (submerged) {
      const sounds = report.soundings.filter((s) => s.lap === lap)
      assert.equal(new Set(sounds.map((s) => s.profile)).size, names.length)
      assert.equal(new Set(sounds.map((s) => s.info.position)).size, names.length)
    }
    assert.equal(seen.size, names.length)
    assert.equal(await name().innerText(), home)
    await page.waitForTimeout(1750)
    await client.send('HeapProfiler.collectGarbage')
    const { usedSize, backingStorageSize } = await client.send('Runtime.getHeapUsage')
    const dom = await client.send('Memory.getDOMCounters')
    const samples = await page.evaluate(() => ({
      gl: window.resources(),
      divePanels: window.panelCount(),
      activeNodes: document.querySelectorAll('*').length,
      animations: document.getAnimations().length,
      localCharacters: Object.entries(localStorage).reduce((n, [k, v]) => n + k.length + v.length, 0),
      webglLost: document.querySelector('canvas').getContext('webgl2').isContextLost(),
      page: document.querySelector('.world-name b').textContent,
    }))
    assert.equal(samples.webglLost, false)
    assert.equal(samples.divePanels.observed, submerged ? lap * names.length : 0)
    const record = { lap, transitions: lap * names.length, usedSize, backingStorageSize, dom, ...samples }
    report.rounds.push(record)
    console.log(record)
  }
  await mkdir('.local', { recursive: true })
  await writeFile(
    process.env.TIDE_CYCLE ?? (submerged || laps !== 3 ? `${folder}/report.json` : '.local/cycle.json'),
    `${JSON.stringify(report, null, 2)}\n`,
  )
  assert.deepEqual(report.issues, [])
  const first = report.rounds[0],
    last = report.rounds.at(-1)
  assert(first.gl.Buffer > 0 && first.gl.Texture > 0)
  assert(last.divePanels.remaining <= first.divePanels.remaining + 1)
  assert(last.activeNodes <= first.activeNodes + 5)
  assert(last.usedSize - first.usedSize < 6 * 1024 * 1024)
  assert(last.gl.Texture - first.gl.Texture <= 2)
  assert(last.gl.Buffer - first.gl.Buffer <= 12)
} finally {
  await browser.close()
  await server.close()
}
