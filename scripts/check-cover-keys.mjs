// Check the new title release path with real browser touch, mouse and keyboard.
// Test the public build at phone scale. No game globals, no saved world.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const port = 17546
const out = '.local/cover-keys.json'
const result = { physicalDevice: false, entry: '', checks: [], issues: [] }
await mkdir('.local', { recursive: true })
const server = await preview({
  configFile: false,
  build: { outDir: 'dist' },
  preview: { host: '127.0.0.1', port, strictPort: true, open: false },
})
let browser
try {
  browser = await chromium.launch({
    args: [
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
    ],
  })
  result.browser = browser.version()
  const p = await browser.newPage({
    viewport: { width: 360, height: 623 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  })
  p.setDefaultTimeout(40000)
  p.on('pageerror', (e) => result.issues.push(e.message.slice(0, 150)))
  await p.goto(`http://127.0.0.1:${port}/`)
  await p.locator('#boot').waitFor({ state: 'detached' })
  result.entry = await p
    .locator('script[src]')
    .first()
    .evaluate((s) => s.src.split('/').at(-1))
  assert.equal(await p.evaluate(() => 'tide' in window), false)
  const key = (k) => p.locator(`.cover button[data-act="${k}"]:not([inert] *)`).first()
  const dialog = p.locator('[role=dialog]')
  const close = async () => {
    await dialog.locator('button[data-act=back]').first().tap()
    await dialog.waitFor({ state: 'detached' })
    await key('new:creative').waitFor()
  }
  const tick = () =>
    p.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
  await p.evaluate(() => {
    const acts = []
    window.countCover = () => acts.slice()
    document.addEventListener('click', (e) => {
      const control = e
        .composedPath()
        .find((item) => item instanceof HTMLButtonElement && item.closest('.cover'))
      if (control) acts.push(control.dataset.act)
    })
  })
  const session = await p.context().newCDPSession(p)
  const send = (type, touchPoints = []) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
  const seen = () => p.evaluate(() => window.countCover())
  const center = async (k) => {
    const rect = await key(k).boundingBox()
    assert(rect && rect.width > 0 && rect.height > 0)
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, id: 3 }
  }
  for (const k of ['new:creative', 'new:survival', 'settings', 'album']) {
    const pt = await center(k)
    for (const path of ['cancel', 'move-out', 'move-back']) {
      await send('touchStart', [pt])
      if (path === 'cancel') await send('touchCancel')
      else {
        await send('touchMove', [{ ...pt, y: pt.y + (pt.y > 230 ? -38 : 38) }])
        if (path === 'move-back') await send('touchMove', [pt])
        await send('touchEnd')
      }
      await tick()
      assert.equal(await dialog.count(), 0, k)
      assert.deepEqual(await seen(), [])
      result.checks.push({ key: k, path })
    }
  }
  await session.detach()
  const expected = []
  for (const [k, path] of [
    ['mute', 'tap'],
    ['mute', 'tap'],
    ['new:survival', 'tap'],
    ['new:creative', 'tap'],
    ['help', 'tap'],
    ['settings', 'tap'],
    ['album', 'tap'],
    ['slots', 'tap'],
    ['new:creative', 'keyboard'],
    ['new:survival', 'mouse'],
  ]) {
    if (path === 'keyboard') await key(k).press('Enter')
    else if (path === 'mouse') await key(k).click()
    else await key(k).tap()
    await tick()
    expected.push(k)
    assert.deepEqual(await seen(), expected)
    if (k === 'mute') {
      const hint = await key(k).getAttribute('aria-label')
      assert.equal(hint, expected.length === 1 ? '打开声音' : '静音')
      result.checks.push({ key: k, path, hint })
      continue
    }
    await dialog.waitFor()
    const screen = await dialog.getAttribute('data-screen')
    assert.equal(screen, k.split(':')[0])
    if (k === 'new:creative') assert.equal(await p.locator('[data-field=chart] option:enabled').count(), 19)
    result.checks.push({ key: k, path, screen })
    await close()
  }
  assert.equal(result.checks.length, 22)
  assert.deepEqual(result.issues, [])
  console.log('Title checks', result.checks.length, result.entry)
} catch (e) {
  result.issues.push(e.name)
  throw e
} finally {
  await writeFile(out, `${JSON.stringify(result, null, 2)}\n`)
  await browser?.close()
  await server.close()
}
