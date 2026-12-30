// Serve the actual guide with the short sample held back past a normal click.
// The visitor must request playback. Stop it on navigation or a fresh action.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'

const old = process.env.TIDE_SAMPLE_BASE === '1'
const engine = process.env.TIDE_ENGINE ?? 'chromium'
const presses = Number(process.env.TIDE_SOUND_PRESSES ?? 2)
assert(Number.isInteger(presses) && presses >= 2 && presses <= 12)
const live = process.env.TIDE_GUIDE
const root = '.local/handbook-sound'
const out = `${root}/${engine}-${old ? 'original' : 'revised'}${live ? '-site' : ''}`
const data = { old, engine, live, physicalDevice: false, issues: [], phases: [] }
await mkdir(root, { recursive: true })
let unlock
let pending = new Promise((ok) => {
  unlock = ok
})
let requests = 0
const server = live
  ? null
  : await preview({
      configFile: false,
      build: { outDir: 'releases/guide' },
      preview: { host: '127.0.0.1', port: 4436, strictPort: true },
      plugins: [
        {
          name: 'wait-for-sample',
          configurePreviewServer(s) {
            s.middlewares.use(async (req, _res, next) => {
              if (req.url?.split('?')[0] === '/music/gel.mp3') {
                requests++
                await pending
              }
              next()
            })
          },
        },
      ],
    })
const b = await { chromium, firefox, webkit }[engine].launch()
data.version = b.version()
try {
  const run = async (leave) => {
    const delay = !live
    const p = await b.newPage({
      locale: 'zh-CN',
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      ...(engine === 'firefox' ? {} : { isMobile: true }),
    })
    p.setDefaultTimeout(70000)
    p.on('pageerror', (e) => data.issues.push(e.message))
    await p.addInitScript(() => {
      const events = []
      window.sampleEvents = events
      if (typeof AudioContext === 'function')
        Object.defineProperty(window, 'AudioContext', { value: undefined, configurable: true })
      const proto = HTMLMediaElement.prototype,
        play = proto.play,
        pause = proto.pause
      const stamp = (name) => events.push([name, Math.round(performance.now())])
      proto.play = function (...args) {
        if (this.src.endsWith('/gel.mp3')) {
          stamp('play')
          this.addEventListener('playing', () => stamp(this.paused ? 'late' : 'playing'), { once: true })
          this.addEventListener('ended', () => stamp('ended'), { once: true })
          this.addEventListener('error', () => stamp('error'), { once: true })
        }
        return play.apply(this, args)
      }
      proto.pause = function (...args) {
        if (this.src.endsWith('/gel.mp3')) stamp('pause')
        return pause.apply(this, args)
      }
    })
    const url = live ?? 'http://127.0.0.1:4436/'
    const res = await p.goto(`${url}#fieldbook`, { waitUntil: 'domcontentloaded', timeout: 180000 })
    assert.equal(res.status(), 200)
    const btn = p.locator('#tapGel')
    await btn.scrollIntoViewIfNeeded()
    const record = async () =>
      p.evaluate(() => ({
        events: window.sampleEvents.slice(),
        label: document.getElementById('tapExplain').textContent,
      }))
    assert.equal((await record()).events.length, 0)
    await btn.tap()
    const first = await record()
    assert.equal(first.events[0]?.[0], 'play')
    const row = { leave, first }
    data.phases.push(row)
    if (delay) {
      await p.waitForTimeout(1320)
      if (leave) await p.evaluate(() => window.dispatchEvent(new Event('pagehide')))
      row.hold = await record()
      unlock()
    }
    if (!leave && !old) {
      await p.waitForFunction(() => window.sampleEvents.some(([k]) => k === 'ended'))
    } else await p.waitForTimeout(2050)
    row.end = await record()
    console.log(engine, leave, row.end)
    const names = row.end.events.map((e) => e[0])
    assert.equal(names.includes('playing'), !old && !leave)
    if (old || leave) assert(names.includes('pause'))
    if (!old && !leave) assert(names.includes('ended'))
    if (delay && !old && !leave) assert.match(row.hold.label, /加载双响/)
    if (delay && !old && leave) assert(!row.hold.label.includes('加载双响'))
    if (!old && !leave) {
      row.touches = []
      for (let n = 2; n <= presses; n++) {
        await btn.tap()
        row.touches.push(await record())
        try {
          await p.waitForFunction(
            (total) => window.sampleEvents.filter(([k]) => k === 'ended').length === total,
            n,
          )
        } finally {
          row.repeated = await record()
        }
        const names = row.repeated.events.map(([kind]) => kind)
        assert.equal(names.filter((k) => k === 'play').length, n)
        assert(!names.includes('late') && !names.includes('error'))
      }
    }
    await p.close()
  }
  await run(false)
  if (!live && !old) {
    pending = new Promise((ok) => {
      unlock = ok
    })
    await run(true)
  }
  data.requests = requests
  if (!live) assert(requests > 0)
  assert.deepEqual(data.issues, [])
  data.ok = true
} finally {
  unlock()
  await writeFile(`${out}.json`, `${JSON.stringify(data, null, 2)}\n`)
  await b.close()
  await server?.close()
}
