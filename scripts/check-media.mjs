// Test the production player through its ordinary controls. This only observes
// HTML media elements created by the game. No microphone or system audio.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFile, mkdir } from 'node:fs/promises'
import { chromium, webkit, firefox } from 'playwright'
import { createServer, preview } from 'vite'
async function nearTower() {
  const ssr = await createServer({
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true },
  })
  try {
    const { makeWorld } = await ssr.ssrLoadModule('/src/game/state.ts')
    const { fileJSON } = await ssr.ssrLoadModule('/src/game/snapshots.ts')
    const w = makeWorld('survival', 842719)
    w.lesson = 5
    w.clock = 1195
    w.weather = 1
    w.read = true
    w.gates = [true, true, true]
    const boss = w.enemies.find((e) => e.id === 'guard')
    Object.assign(w.player, { x: boss.x + 0.58, z: boss.z + 3.79, facing: 3.36 })
    return Buffer.from(fileJSON(w))
  } finally {
    await ssr.close()
  }
}

const remote = process.env.TIDE_PAGE
const browser = process.env.TIDE_ENGINE ?? 'chromium'
const portable = !!process.env.TIDE_FILE
const native = !!process.env.TIDE_NATIVE
const server =
  remote || portable
    ? null
    : await preview({ preview: { host: '127.0.0.1', port: 4771, strictPort: true, open: false } })
const url = portable
  ? pathToFileURL(resolve('releases/果冻屿-孤岛求生.html')).href
  : (remote ?? 'http://127.0.0.1:4771/')
const b = await { chromium, webkit, firefox }[browser].launch(
  browser === 'chromium'
    ? {
        args: [
          '--enable-webgl',
          '--ignore-gpu-blocklist',
          ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
            ? ['--use-angle=d3d11']
            : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
        ],
      }
    : {},
)
const issues = [],
  urls = new Set(),
  report = {
    browser,
    version: b.version(),
    physicalDevice: false,
    portable,
    deployed: !!remote,
    native,
    checks: [],
    issues,
  }
const base =
  (remote ? '.local/online-audio-' : 'docs/audio-') +
  browser +
  (portable ? '-file' : '') +
  (native ? '-native' : '')
try {
  const p = await b.newPage({ viewport: { width: 985, height: 695 }, locale: 'zh-CN', offline: portable })
  p.setDefaultTimeout(22000)
  p.on('pageerror', (e) => issues.push(e.message))
  p.on('request', (r) => {
    const u = new URL(r.url())
    if (u.protocol === 'blob:' || u.protocol === 'data:') return
    if ((portable && u.href !== url) || u.origin !== new URL(url).origin) issues.push('external resource')
    if (u.pathname.endsWith('.mp3')) urls.add(u.pathname.split('/').at(-1))
  })
  p.on('response', (r) => {
    if (r.status() >= 400) issues.push(`HTTP ${r.status()}`)
  })
  await p.addInitScript((native) => {
    const test = {
      webAudio: typeof AudioContext === 'function',
      plays: [],
      errors: [],
      nodes: [],
    }
    window.observeSound = test
    if (!native && test.webAudio)
      Object.defineProperty(window, 'AudioContext', { value: undefined, configurable: true })
    const Original = window.Audio
    window.Audio = new Proxy(Original, {
      construct(target, args) {
        const el = Reflect.construct(target, args)
        const key = () => (el.src.startsWith('data:') ? 'inline' : el.src.split('/').at(-1))
        test.nodes.push(el)
        el.addEventListener('playing', () =>
          test.plays.push({
            name: key(),
            music: el.loop && !el.dataset.layer,
            air: el.dataset.air || undefined,
            level: el.volume,
          }),
        )
        el.addEventListener('error', () => test.errors.push({ name: key(), error: el.error?.code }))
        return el
      },
    })
  }, native)
  const btn = (k) => p.locator(`[data-act="${k}"]:not([inert] *)`).first()
  const click = (k) => btn(k).click()
  const quiet = async () => {
    await p.waitForFunction(() => window.observeSound.nodes.every((n) => n.paused))
    return true
  }
  const song = async (id) => {
    await p.waitForFunction(
      (id) =>
        window.observeSound.nodes.some(
          (n) =>
            n.loop &&
            !n.dataset.layer &&
            !n.paused &&
            n.currentTime > 0.14 &&
            n.volume > 0 &&
            n.readyState >= 2 &&
            (n.src.startsWith('data:') || n.src.includes(`isle-${id}-`)),
        ),
      id,
    )
  }
  const air = async (name) => {
    if (native) return
    await p.waitForFunction(
      (name) =>
        window.observeSound.nodes.some(
          (n) =>
            n.loop &&
            n.dataset.air === name &&
            n.dataset.clip === `air-${name}` &&
            !n.paused &&
            n.volume > 0 &&
            n.currentTime > 0.21 &&
            n.readyState >= 2 &&
            (n.src.startsWith('data:') || n.currentSrc.includes(`air-${name}-`)),
        ),
      name,
    )
  }
  const read = async (key) => {
    const state = await p.evaluate(() => {
      const { nodes, plays, errors } = window.observeSound
      const t = nodes.filter((n) => n.loop && !n.dataset.layer && !n.paused)
      const ambient = nodes
        .filter((n) => n.loop && n.dataset.layer && !n.paused)
        .map((n) => ({ key: n.dataset.air, seconds: n.currentTime, level: n.volume }))
      return {
        loops: t.length,
        ambient,
        seconds: t.map((n) => n.currentTime),
        levels: t.map((n) => n.volume),
        plays: plays.length,
        fx: plays.filter((n) => !n.music && !n.air).length,
        errors,
      }
    })
    report.checks.push({ key, ...state })
    console.log(key, state.loops, state.seconds[0], state.fx)
    assert(state.loops <= 1)
    assert(state.ambient.length <= 1)
    assert.deepEqual(state.errors, [])
    return state
  }
  try {
    await p.goto(url, { timeout: 50000, waitUntil: 'load' })
    await p.locator('#boot').waitFor({ state: 'detached' })
    report.originalWebAudio = await p.evaluate(() => window.observeSound.webAudio)
    report.build = await p.evaluate(
      () =>
        [...document.scripts]
          .find((n) => n.src)
          ?.src.split('/')
          .at(-1) ?? 'inline',
    )
    assert.equal((await read('beforeGesture')).plays, 0)
    assert.equal(urls.size, 0)
    await click('new:creative')
    if (!native) {
      await song('00')
      await p.waitForFunction(() =>
        window.observeSound.plays.some(
          (a) => !a.music && (a.name === 'inline' || a.name.startsWith('gel-deep-')),
        ),
      )
    }
    await read('firstGesture')
    await click('back')
    await click('settings')
    const silence = p.locator('[data-toggle=muted]')
    await silence.check()
    await quiet()
    const muted = await read('muted')
    await click('back')
    await click('settings')
    assert.equal((await read('mutedInputs')).plays, muted.plays)
    await silence.uncheck()
    if (!native) await song('00')
    const volume = p.locator('[data-range=volume]'),
      music = p.locator('[data-range=music]'),
      fx = p.locator('[data-range=effects]')
    const set = async (el, val) =>
      el.evaluate((e, v) => {
        e.value = String(v)
        e.dispatchEvent(new Event('input', { bubbles: true }))
      }, val)
    await set(volume, 0)
    await quiet()
    await read('zeroMaster')
    await set(volume, 0.63)
    await set(music, 0)
    await quiet()
    await read('zeroMusic')
    await set(music, 0.42)
    await set(fx, 0)
    if (!native) await song('00')
    const fxOff = await read('zeroFX')
    await click('back')
    await click('settings')
    assert.equal((await read('zeroFXInputs')).fx, fxOff.fx)
    await set(fx, 0.78)
    await click('back')
    await click('new:creative')
    await p.locator('[data-field=chart]').selectOption('13')
    await click('create')
    if (await p.locator('#ui[data-lens=intro]').count()) await click('land')
    await btn('toggleWalk').waitFor()
    if (!native) await song('13')
    await click('world')
    await click('weather:0')
    await click('time:1')
    await air('night')
    await read('snow')
    await click('weather:3')
    await air('rain')
    await read('thunder')
    await click('weather:0')
    await air('night')
    await click('back')
    await click('toggleWalk')
    await click('map')
    await click('atlas')
    await click('inspect:8')
    await click('sail:8')
    await p.waitForFunction(() => document.getElementById('clock')?.textContent.includes('赤松炭谷'))
    await p.locator('.cloud-pass').waitFor({ state: 'detached' })
    if (!native) await song('08')
    await click('toggleWalk')
    await click('world')
    await click('weather:0')
    await click('time:1')
    await air('surf')
    const day = await read('pine')
    await click('time:3')
    await air('night')
    const night = await read('darkPine')
    if (!native) assert(day.levels[0] > night.levels[0])
    await click('time:1')
    await air('surf')
    await click('back')
    await click('toggleWalk')
    // Reproduce the page lifecycle notification without closing the browser.
    await p.evaluate(() => window.dispatchEvent(new Event('pagehide')))
    await quiet()
    await read('pagehide')
    await p.evaluate(() => window.dispatchEvent(new Event('pageshow')))
    await click('back')
    if (!native) await song('08')
    await air('surf')
    await read('returned')
    // Background and resume inside the same cloud. The game still has to pause
    // before the first active frame on the far shore.
    await click('map')
    await click('atlas')
    await click('inspect:13')
    await click('sail:13')
    await p.locator('.cloud-pass').waitFor({ state: 'attached' })
    const inside = await p.evaluate(() => {
      if (!document.querySelector('.cloud-pass')) return false
      window.dispatchEvent(new Event('pagehide'))
      window.dispatchEvent(new Event('pageshow'))
      return true
    })
    assert(inside)
    await p.locator('.cloud-pass').waitFor({ state: 'detached' })
    await btn('back').waitFor()
    assert.equal(await p.locator('#panelTitle').innerText(), '稍作休息')
    await quiet()
    await read('cloudPause')
    await click('back')
    if (!native) await song('13')
    await air('night')
    await read('landed')
    await click('map')
    await click('atlas')
    await click('inspect:11')
    await click('sail:11')
    await p.waitForFunction(() => document.getElementById('clock')?.textContent.includes('石耳采坑'))
    await p.locator('.cloud-pass').waitFor({ state: 'detached' })
    if (!native) await song('11')
    await air('cavern')
    await read('quarry')
    await click('pause')
    await click('settings')
    await set(fx, 0)
    if (!native) await song('11')
    assert.deepEqual((await read('airMuted')).ambient, [])
    await set(fx, 0.78)
    await air('cavern')
    await read('airResumed')
    await click('back')
    await click('home')
    await p.waitForFunction(() => window.observeSound.nodes.every((n) => !n.dataset.layer || n.paused))
    await read('menuAgain')
    const save = await nearTower()
    await click('slots')
    const picker = p.waitForEvent('filechooser')
    await click('import')
    await (await picker).setFiles({ name: 'tower.json', mimeType: 'application/json', buffer: save })
    await click('to:2')
    await p.getByRole('alertdialog').waitFor()
    await air('pulse')
    if (!native) await song('00')
    await read('tower')
    await click('flee')
    await air('rain')
    await read('retreated')
    report.plays = await p.evaluate(() => window.observeSound.plays)
    if (native) {
      assert(report.originalWebAudio)
      assert.equal(urls.size, 0)
      assert.equal(report.plays.length, 0)
    }
    if (!native && !portable) {
      // On Windows, WebKit may send media over the OS media stack. Validate
      // the actual media element's playing events independently of the network log.
      const tracks = [...new Set(report.plays.filter((a) => a.music).map((a) => a.name.slice(0, 7)))].sort()
      assert.deepEqual(tracks, ['isle-00', 'isle-08', 'isle-11', 'isle-13'])
      const observed = [...urls].filter((x) => x.startsWith('isle-'))
      if (browser !== 'webkit') assert.equal(observed.length, 4)
      const beds = [...new Set(report.plays.filter((a) => a.air).map((a) => a.air))].sort()
      assert.deepEqual(beds, ['cavern', 'night', 'pulse', 'rain', 'surf'])
      report.tracks = tracks
    }
    report.files = [...urls].sort()
    assert.deepEqual(issues, [])
    await mkdir('.local', { recursive: true })
    await writeFile(`${base}.json`, `${JSON.stringify(report, null, 2)}\n`)
  } catch (e) {
    console.log(
      await p.evaluate(() => {
        const { nodes, plays, errors } = window.observeSound
        return {
          plays: plays.slice(-4),
          errors,
          visibility: document.visibilityState,
          nodes: nodes.slice(-6).map((n) => ({
            loop: n.loop,
            layer: n.dataset.layer,
            ready: n.readyState,
            network: n.networkState,
            paused: n.paused,
            muted: n.muted,
            ended: n.ended,
            volume: n.volume,
            seconds: n.currentTime,
            duration: n.duration,
            error: n.error?.code,
          })),
        }
      }),
    )
    console.log(issues, [...urls])
    throw e
  }
} finally {
  await b.close()
  if (server) await server.close()
}
