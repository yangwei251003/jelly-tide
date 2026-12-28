// Use a disposable headless window and its private pipes so Chromium itself
// controls tab visibility. Never attach to another browser or the user's data.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { dirname, basename, resolve } from 'node:path'
import { chromium } from 'playwright'
import { createServer, preview } from 'vite'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const folder = resolve('.local/standby')
await mkdir(folder, { recursive: true })
const site = await preview({ preview: { host: '127.0.0.1', port: 17399, strictPort: true, open: false } })
const source = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: 'error',
})
const record = {
  actualHardware: false,
  seed: 842719,
  manualSaves: 0,
  viewport: { width: 393, height: 681 },
  dpr: 2.75,
  events: [],
  issues: [],
  navigation: 0,
  storage: [],
}
const dir = await mkdtemp(resolve(folder, 'temporary-profile-'))
const browser = spawn(
  chromium.executablePath(),
  [
    '--headless=new',
    '--disable-background-networking',
    '--no-first-run',
    '--disable-extensions',
    '--no-default-browser-check',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--remote-debugging-pipe',
    `--user-data-dir=${dir}`,
    ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
      ? ['--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true },
)
const exited = once(browser, 'exit')
const pending = new Map()
let seq = 0,
  buffer = ''
const rpc = (method, params = {}, sessionId) =>
  new Promise((ok, fail) => {
    const id = ++seq
    const timeout = setTimeout(() => {
      pending.delete(id)
      fail(Error(`No answer to ${method}`))
    }, 30000)
    pending.set(id, { ok, fail, timeout })
    browser.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`)
  })
browser.stdio[4].setEncoding('utf8')
browser.stdio[4].on('data', (chunk) => {
  const lines = (buffer + chunk).split('\0')
  buffer = lines.pop()
  for (const line of lines) {
    if (!line) continue
    const { id, result, error, method, params } = JSON.parse(line)
    if (method === 'Runtime.exceptionThrown') record.issues.push(params.exceptionDetails.text)
    if (method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(params.type))
      record.issues.push(params.type)
    if (method === 'Page.frameNavigated' && params.frame.url.startsWith('http:') && !params.frame.parentId)
      record.navigation++
    if (method === 'Network.webSocketCreated') record.issues.push('Unexpected websocket')
    if (method === 'Network.responseReceived' && params.response.status >= 400)
      record.issues.push(params.response.status)
    if (!pending.has(id)) continue
    const call = pending.get(id)
    clearTimeout(call.timeout)
    pending.delete(id)
    if (error) call.fail(Error(error.message))
    else call.ok(result)
  }
})
const short = process.argv.includes('--short')
try {
  const { Shelf } = await source.ssrLoadModule('/src/game/save.ts')
  const { targetInfos } = await rpc('Target.getTargets')
  const { targetId } = targetInfos.find((t) => t.type === 'page')
  const { sessionId } = await rpc('Target.attachToTarget', { targetId, flatten: true })
  const send = (method, params) => rpc(method, params, sessionId)
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  const until = async (expression) => {
    for (let i = 0; i < 240; i++) {
      if (await evaluate(expression)) return
      await wait(85)
    }
    throw Error(`Not ready: ${expression}`)
  }
  const shot = async (n) =>
    writeFile(
      `${folder}/active-${n}.png`,
      Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
    )
  const button = (key) => `document.querySelector('[data-act="${key}"]:not([inert] *)')`
  const tap = async (key) => {
    const node = button(key)
    await until(`!!${node} && !${node}.disabled`)
    await evaluate(`${node}.scrollIntoView({block:'center',behavior:'instant'})`)
    await wait(300)
    const pt = await evaluate(
      `(()=>{const el=${node},r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,visible:el.contains(document.elementFromPoint(x,y))}})()`,
    )
    assert(pt.visible, key)
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pt.x, y: pt.y }] })
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await wait(160)
  }
  const state = async (when) => {
    const all = await evaluate(
      "Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('jelly.tide.')))",
    )
    const { issue, world: w } = new Shelf({ getItem: (k) => all[k] ?? null }).read(1)
    if (!w && when === 'before' && !all['jelly.tide.v2.1']) {
      record.storage.push({ when, empty: true })
      return null
    }
    assert(w && !issue, issue)
    assert.equal(w.seed, record.seed)
    const item = {
      when,
      clock: w.clock,
      axe: w.player.tools.axe ?? 0,
      hp: w.player.stats.hp,
      main: createHash('sha256').update(all['jelly.tide.v2.1']).digest('hex'),
    }
    record.storage.push(item)
    return item
  }
  record.browser = (await rpc('Browser.getVersion')).product
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Network.enable')
  await send('Emulation.setDeviceMetricsOverride', {
    ...record.viewport,
    deviceScaleFactor: record.dpr,
    mobile: true,
  })
  await send('Emulation.setTouchEmulationEnabled', { enabled: true })
  await send('Page.navigate', { url: 'http://127.0.0.1:17399/' })
  await until(`!!${button('new:survival')} && !document.getElementById('boot')`)
  record.entry = await evaluate('document.querySelector("script[src]").getAttribute("src")')
  assert.equal(await evaluate("'tide' in window"), false)
  await tap('new:survival')
  await until("!!document.querySelector('[data-field=seed]')")
  await evaluate(
    `(()=>{const el=document.querySelector('[data-field=seed]');el.value='${record.seed}';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))})()`,
  )
  await tap('create')
  if (await evaluate(`!!${button('land')}`)) await tap('land')
  for (const id of [
    'showMove',
    'travel:start-wood',
    'gather:start-wood',
    'axeHelp',
    'gather:start-stone',
    'axeHelp',
    'craft:axe',
    'back',
  ])
    await tap(id)
  await until(`${button('cycle')}?.innerText.includes('石刃斧') && !${button('home')} && !document.hidden`)
  await wait(650)
  await shot('before')
  const before = await state('before')
  assert(!before || before.axe === 0, 'Expected unsaved changes')
  await evaluate(`(()=>{
  window.backgroundQA=[]
  for(const type of ['visibilitychange','freeze','resume','pagehide','pageshow']){
   window.addEventListener(type,e=>window.backgroundQA.push({type,hidden:document.hidden,trusted:e.isTrusted,clock:document.querySelector('#clock b')?.textContent}),true)
  }
 })()`)
  const network = (offline) =>
    send('Network.emulateNetworkConditions', {
      offline,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    })
  await network(true)
  await rpc('Target.createTarget', { url: 'about:blank', newWindow: false })
  await until(`document.hidden && !!${button('home')}`)
  const hidden = await state('hidden')
  assert.equal(hidden.axe, 26)
  const start = Date.now()
  await send('Page.setWebLifecycleState', { state: 'frozen' })
  await wait(short ? 3000 : 100000)
  await send('Page.setWebLifecycleState', { state: 'active' })
  record.frozenMs = Date.now() - start
  await network(false)
  await rpc('Target.activateTarget', { targetId })
  await until('!document.hidden')
  await wait(1100)
  record.events = await evaluate('window.backgroundQA')
  console.log(record.events)
  assert(record.events.some((v) => v.trusted && v.type === 'visibilitychange' && v.hidden))
  assert(record.events.some((v) => v.trusted && v.type === 'visibilitychange' && !v.hidden))
  assert(record.events.some((v) => v.trusted && v.type === 'freeze'))
  assert(record.events.some((v) => v.trusted && v.type === 'resume'))
  await until(`!!${button('home')}`)
  assert.equal(record.navigation, 1)
  const after = await state('after')
  assert.equal(after.axe, 26)
  assert.equal(after.hp, 100)
  assert.equal(after.main, hidden.main)
  await shot('after')
  await wait(2500)
  assert.equal((await state('paused')).main, after.main)
  await send('Page.reload')
  await wait(750)
  await until(`!!${button('resume')} && !document.getElementById('boot')`)
  assert.equal((await state('reload')).main, after.main)
  await tap('resume')
  await until(`!!${button('cycle')}`)
  record.gear = await evaluate(`${button('cycle')}.innerText`)
  assert.match(record.gear, /石刃斧/)
  await wait(550)
  await shot('reloaded')
  assert.equal((await state('continued')).main, after.main)
  assert.equal(record.navigation, 2)
  assert.deepEqual(record.issues, [])
  console.log('freeze ms', record.frozenMs, 'saved', after.clock, record.gear)
  record.passed = true
} finally {
  await writeFile(`${folder}/active${short ? '-short' : ''}.json`, `${JSON.stringify(record, null, 2)}\n`)
  if (browser.exitCode === null) {
    await rpc('Browser.close').catch(() => {})
    await exited
  }
  await source.close()
  await site.close()
  const target = resolve(dir)
  if (dirname(target) === folder && basename(target).startsWith('temporary-profile-'))
    await rm(target, { recursive: true, force: true, maxRetries: 4 })
}
