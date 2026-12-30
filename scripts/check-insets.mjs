import { chromium } from 'playwright'
import { preview } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const server = await preview({ preview: { host: '127.0.0.1', port: 4319, strictPort: true, open: false } })
const layouts = [
  [390, 844, 47, 0, 34, 0],
  [844, 390, 0, 47, 21, 47],
  [393, 852, 59, 0, 34, 0],
  [852, 393, 0, 59, 21, 59],
  [375, 812, 44, 0, 34, 0],
  [812, 375, 0, 44, 21, 44],
]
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
  await mkdir('.local/insets', { recursive: true })
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    locale: 'zh-CN',
  })
  const cdp = await page.context().newCDPSession(page)
  const issues = [],
    checks = []
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) issues.push(m.text().slice(0, 160))
  })
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) issues.push(r.status())
  })
  page.setDefaultTimeout(15000)
  const insets = async ([width, height, top, right, bottom, left]) => {
    await page.setViewportSize({ width, height })
    await cdp.send('Emulation.setSafeAreaInsetsOverride', {
      insets: { top, right, bottom, left, topMax: top, rightMax: right, bottomMax: bottom, leftMax: left },
    })
  }
  await insets(layouts[0])
  await page.goto('http://127.0.0.1:4319/')
  await page.locator('#boot').waitFor({ state: 'detached' })
  const asset = await page.evaluate(() =>
    [...document.scripts]
      .find((s) => s.src)
      ?.src.split('/')
      .at(-1),
  )
  const button = (a) => page.locator(`[data-act="${a}"]:not([inert] *)`).first()
  const tap = (a) => button(a).tap()
  const inspect = async (name, controls) => {
    for (const layout of layouts) {
      const [width, height, top, right, bottom, left] = layout
      await insets(layout)
      // The form is longer than the landscape display; scroll the primary action into view.
      if (name === 'new')
        await button('create').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await page.evaluate(async () => {
        for (let n = 0; n < 6; n++) await new Promise((resolve) => requestAnimationFrame(resolve))
      })
      const state = await page.evaluate((tags) => {
        const probe = document.createElement('i')
        probe.style.cssText =
          'position:fixed;inset:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);pointer-events:none;visibility:hidden'
        document.body.appendChild(probe)
        const edge = probe.getBoundingClientRect()
        probe.remove()
        const bounds = [edge.top, innerWidth - edge.right, innerHeight - edge.bottom, edge.left].map(
          Math.round,
        )
        const sizes = [],
          bad = []
        for (const tag of tags) {
          const selector = tag.startsWith('.') ? tag : `[data-act="${tag}"]:not([inert] *)`
          const item = document.querySelector(selector)
          if (!item) {
            bad.push([tag, 'missing'])
            continue
          }
          const b = item.getBoundingClientRect()
          const fx = b.x + b.width / 2,
            fy = b.y + b.height / 2
          const hit = document.elementFromPoint(fx, fy)
          const rect = [b.x, b.y, b.width, b.height].map(Math.round)
          sizes.push([tag, ...rect])
          if (!b.height || !b.width || !item.contains(hit))
            bad.push([
              tag,
              'blocked',
              hit?.closest('[data-act]')?.dataset.act ?? hit?.className?.toString(),
              rect,
            ])
          if (
            b.top < edge.top - 1 ||
            b.right > edge.right + 1 ||
            b.bottom > edge.bottom + 1 ||
            b.left < edge.left - 1
          )
            bad.push([tag, 'edge', rect])
        }
        return { bounds, sizes, bad }
      }, controls.split(' '))
      assert.deepEqual(state.bounds, [top, right, bottom, left])
      if (state.bad.length || width === 393 || width === 852)
        await page.screenshot({ path: `.local/insets/${name}-${width}.png` })
      for (const issue of state.bad) issues.push([name, width, issue])
      checks.push({ name, width, height, insets: state.bounds, buttons: state.sizes })
      if (state.bad.length) console.warn(name, width, JSON.stringify(state.bad))
    }
    console.log(name, layouts.length, 'layouts', issues.length, 'issues so far')
    await insets(layouts[0])
  }
  await inspect('menu', 'new:creative new:survival slots')
  await tap('new:survival')
  await inspect('new', 'back create')
  await page.locator('[data-field=seed]').fill('842719')
  await tap('create')
  if (await page.locator('#ui[data-lens=intro]').count()) await tap('land')
  await tap('skip')
  await inspect('survival', 'pause .minimap .joystick dodge attack use bag craft .belt-item[data-act=map]')
  await tap('craft')
  // Wait for the clasp feedback to finish before rotating the workshop.
  await button('back').waitFor({ state: 'visible', timeout: 1500 })
  await inspect('workshop', 'back')
  await tap('back')
  await tap('pause')
  await tap('home')
  await inspect('resume', 'settings resume new:creative new:survival slots album')
  await tap('new:creative')
  await page.locator('[data-field=seed]').fill('472046')
  await page.locator('[data-field=chart]').selectOption('13')
  await tap('create')
  if (await page.locator('#ui[data-lens=intro]').count()) await tap('land')
  await button('tool:raise').waitFor()
  await inspect('sculpt', 'atlas toggleWalk world pause photo save catalog center tool:raise')
  await tap('tool:raise')
  await inspect('brush', 'pause undo redo foldBrush catalog toggleWalk')
  await tap('foldBrush')
  await tap('catalog')
  await inspect('catalog', 'back')
  await tap('back')
  await tap('toggleWalk')
  await inspect('roam', 'pause .minimap .joystick attack use toggleWalk atlas bag .belt-item[data-act=map]')
  const report = {
    browser: browser.version(),
    asset,
    physicalDevice: false,
    order: 'top,right,bottom,left',
    box: 'x,y,width,height in CSS pixels',
    checks,
    issues,
  }
  if (!issues.length)
    await writeFile(process.env.TIDE_INSETS ?? 'docs/insets.json', `${JSON.stringify(report, null, 2)}\n`)
  else await writeFile('.local/insets/failed.json', JSON.stringify(report))
  console.log(
    'checks',
    checks.length,
    'controls',
    checks.reduce((s, d) => s + d.buttons.length, 0),
  )
  assert.deepEqual(issues, [])
} finally {
  await browser.close()
  await server.close()
}
