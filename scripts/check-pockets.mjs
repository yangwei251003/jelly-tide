// Overfilled synthetic bag exercises every item and a worn copy of each tool.
// A separate starting kit exposes missing ingredients for the entire recipe list.
import { createServer, preview } from 'vite'
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const s = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: 'error',
})
const { makeWorld } = await s.ssrLoadModule('/src/game/state.ts')
const { prefix, defaults } = await s.ssrLoadModule('/src/game/save.ts')
const { items, recipes } = await s.ssrLoadModule('/src/data/catalog.ts')
const bag = makeWorld('survival', 739215),
  craft = structuredClone(bag)
craft.lesson = 5
bag.lesson = 5
for (const [id, it] of Object.entries(items)) {
  if (it.life) bag.player.tools[id] = Math.max(1, it.life - 2)
  else bag.player.bag[id] = 3
}
await s.close()
const port = 4338,
  home = `http://127.0.0.1:${port}/`
const server = await preview({ preview: { host: '127.0.0.1', port, strictPort: true, open: false } })
const b = await chromium.launch({
  args: [
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
      ? ['--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
  ],
})
const dir = '.local/pockets'
await mkdir(dir, { recursive: true })
const report = {
  browser: b.version(),
  physicalDevice: false,
  fixture: true,
  method:
    'All tiles measured geometrically. Independent taps checked by selected state, detail name, controls and hit tests.',
  build: null,
  items: Object.keys(items).length,
  recipes: recipes.length,
  checks: [],
  trials: [],
  issues: [],
}
const views = [
  [320, 480],
  [320, 568],
  [355, 650],
  [360, 740],
  [375, 670],
  [376, 648],
  [390, 844],
  [393, 681],
  [412, 892],
  [430, 780],
  [449, 640],
  [450, 320],
  [480, 320],
  [516, 376],
  [525, 337],
  [530, 365],
  [568, 320],
  [625, 375],
  [644, 360],
  [740, 360],
  [754, 296],
  [760, 530],
  [844, 390],
  [901, 844],
  [1024, 768],
  [1440, 900],
]
try {
  for (const [mode, world] of [
    ['bag', bag],
    ['craft', craft],
  ]) {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      locale: 'zh-CN',
      deviceScaleFactor: 1,
    })
    p.on('pageerror', (e) => report.issues.push(e.message))
    p.setDefaultTimeout(14000)
    await p.addInitScript(
      ({ prefix, w, options }) => {
        localStorage.setItem(`${prefix}1`, w)
        localStorage.setItem(`${prefix}settings`, JSON.stringify(options))
      },
      { prefix, w: JSON.stringify(world), options: { ...defaults, muted: true, quality: 'medium' } },
    )
    const btn = (k) => p.locator(`[data-act="${k}"]:not([inert] *)`).first()
    const tap = (k) => btn(k).tap()
    await p.goto(home)
    await p.locator('#boot').waitFor({ state: 'detached' })
    const build = await p.evaluate(() =>
      [...document.scripts]
        .find((t) => t.src)
        ?.src.split('/')
        .at(-1),
    )
    if (report.build === null) report.build = build
    assert.equal(build, report.build)
    assert.equal(await p.evaluate(() => 'tide' in window), false)
    await tap('slots')
    await tap('load:1')
    await tap(mode)
    await p.locator('.satchel').waitFor()
    await p.waitForTimeout(900)
    const cells = p.locator('.satchel .item-cell')
    const count = mode === 'bag' ? report.items : report.recipes
    const keys = await cells.evaluateAll((xs) => xs.map((e) => e.dataset.act.slice(7)))
    assert.deepEqual(
      [...keys].sort(),
      (mode === 'bag' ? Object.keys(items) : recipes.map((r) => r.out)).sort(),
    )
    const shot = (n) => p.screenshot({ path: `${dir}/${mode}-${n}.png` })
    const single = async () =>
      p.evaluate(() => {
        const sel = document.querySelector('.satchel .is-selected.item-cell')
        const name = document.querySelector('.satchel .item-name h3')
        const state = { id: sel.dataset.act.slice(7), name: name.textContent, issues: [] }
        const detail = document.querySelector('.satchel .split .detail').getBoundingClientRect()
        const badge = name.querySelector('.badge')
        if (badge) {
          const r = badge.getBoundingClientRect()
          if (
            getComputedStyle(badge).position === 'absolute' ||
            r.left < detail.left - 1 ||
            r.top < detail.top - 1 ||
            r.right > detail.right + 1 ||
            r.bottom > detail.bottom + 1 ||
            r.width <= 0 ||
            r.height <= 0 ||
            getComputedStyle(badge, '::before').content === '"N"'
          )
            state.issues.push('misplaced category')
        }
        const list = document.querySelector('.satchel .item-list').getBoundingClientRect()
        const box = sel.getBoundingClientRect()
        if (Math.min(box.bottom, list.bottom) - Math.max(box.top, list.top) < 40)
          state.issues.push('not in view')
        const buttons = document.querySelectorAll('.satchel .detail-actions button')
        state.buttons = buttons.length
        if (state.id === 'pack') {
          const pin = document.querySelector('.satchel [data-act="pinItem:pack"]')
          const r = pin.getBoundingClientRect()
          state.passive =
            document.querySelector('.satchel .inspection').textContent.includes('已生效 · 负重上限 +24') &&
            document.querySelector('.satchel .pack-load').textContent.trim().endsWith('/ 68') &&
            pin.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) &&
            !document.querySelector('.satchel [data-act="repair:pack"]')
        }
        for (const btn of buttons) {
          const r = btn.getBoundingClientRect()
          const pad = 2
          if (
            r.left < detail.left - pad ||
            r.right > detail.right + pad ||
            r.top < detail.top - pad ||
            r.bottom > detail.bottom + pad ||
            btn.scrollWidth > btn.clientWidth + 2 ||
            btn.scrollHeight > btn.clientHeight + 2
          )
            state.issues.push([
              'action',
              btn.dataset.act,
              btn.textContent,
              [r.width, btn.clientWidth, btn.scrollWidth, r.left, r.right, detail.right].map(Math.round),
            ])
          if (
            !btn.disabled &&
            !btn.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          )
            state.issues.push(`miss ${btn.dataset.act}`)
        }
        return state
      })
    for (const [width, height] of views) {
      await p.setViewportSize({ width, height })
      await p.evaluate(async () => {
        for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame)
      })
      const result = await p.evaluate(() => {
        const query = (s) => document.querySelector(s)
        const all = (s) => [...document.querySelectorAll(s)]
        const b = (x) => x.getBoundingClientRect()
        const area = b(query('.satchel .item-list'))
        const res = {
          visible: 0,
          whole: 0,
          hits: 0,
          minTile: 1000,
          minIcon: 1000,
          minTab: 1000,
          issues: [],
        }
        for (const cell of all('.satchel .item-cell')) {
          const rect = b(cell),
            circle = b(cell.querySelector('[data-picture]')),
            name = cell.querySelector('strong')
          for (const tag of cell.querySelectorAll('small,i')) {
            const dim = b(tag)
            if (
              dim.left < rect.left - 1 ||
              dim.right > rect.right + 1 ||
              dim.top < rect.top - 1 ||
              dim.bottom > rect.bottom + 1 ||
              tag.scrollWidth > tag.clientWidth + 1
            )
              res.issues.push([
                'mark',
                cell.dataset.act,
                tag.tagName,
                Math.round(dim.width),
                Math.round(dim.height),
              ])
          }
          res.minTile = Math.min(res.minTile, rect.width, rect.height)
          res.minIcon = Math.min(res.minIcon, circle.width, circle.height)
          const range = document.createRange()
          range.selectNodeContents(name)
          const words = range.getBoundingClientRect()
          if (
            words.left < rect.left - 1 ||
            words.right > rect.right + 1 ||
            words.bottom > rect.bottom + 1 ||
            words.top < rect.top - 1
          )
            res.issues.push([
              'label',
              name.textContent,
              Math.round(words.width),
              Math.round(rect.width),
              Math.round(words.right - rect.right),
            ])
          if (Math.min(rect.bottom, area.bottom) - Math.max(rect.top, area.top) >= 40) {
            res.visible++
            if (rect.top >= area.top - 1 && rect.bottom <= area.bottom + 1) res.whole++
            if (cell.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)))
              res.hits++
          }
        }
        for (const e of all('.satchel .bind-tab,.satchel header button,.satchel .pack-line button')) {
          const r = b(e)
          res.minTab = Math.min(res.minTab, r.width, r.height)
          if (!e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
            res.issues.push(['miss', e.dataset.act])
          if (e.scrollWidth > e.clientWidth + 2)
            res.issues.push(['overflow', e.dataset.act, e.scrollWidth, e.clientWidth])
        }
        for (const selector of [
          '.stash-main',
          '.split',
          '.item-list',
          '.detail',
          '.inspection',
          '.detail-actions',
          '.pack-line',
          '.inventory-grid',
        ]) {
          const x = query(`.satchel ${selector}`)
          if (x && x.scrollWidth > x.clientWidth + 2)
            res.issues.push(['overflow', selector, x.scrollWidth, x.clientWidth])
        }
        return res
      })
      if (
        result.issues.length ||
        result.whole === 0 ||
        !result.hits ||
        result.minTab < 39.5 ||
        result.minTile < 55 ||
        result.minIcon < 37
      )
        report.issues.push({ mode, width, height, ...result })
      if (result.issues.length || [320, 375, 390, 450, 480, 754, 844, 1440].includes(width))
        await shot(`${width}x${height}`)
      const { issues, ...reading } = result
      report.checks.push({ mode, width, height, ...reading, count })
    }
    console.log('measured', mode, report.checks.length, 'failures', report.issues.length)
    for (const [width, height] of process.env.TIDE_FAST
      ? [[480, 320]]
      : [
          [320, 480],
          [480, 320],
          [390, 844],
        ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(260)
      const tested = [],
        failures = []
      const set = process.env.TIDE_FAST
        ? keys.filter((id, i) => i % 8 === 0 || [...items[id].name].length >= 5)
        : keys
      for (const id of set) {
        // Only tap a visible slot. A clipped slot's centre can be behind the fixed
        // inspection card and the browser's automatic scroll may choose that point.
        const target = btn(`choose:${id}`)
        const hit = await target.evaluate(async (el) => {
          const scroller = el.closest('.item-list')
          const list = scroller.getBoundingClientRect()
          const r = el.getBoundingClientRect()
          if (r.top < list.top + 1 || r.bottom > list.bottom - 1) {
            scroller.scrollTop += r.top - list.top + (r.height - list.height) / 2
            await new Promise(requestAnimationFrame)
            await new Promise(requestAnimationFrame)
          }
          const q = el.getBoundingClientRect()
          return (
            q.top >= list.top - 1 &&
            q.bottom <= list.bottom + 1 &&
            el.contains(document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2))
          )
        })
        if (!hit) {
          await shot(`${width}-miss-${id}`)
          throw new Error(`Cannot reach ${mode} ${width} ${id}`)
        }
        await tap(`choose:${id}`)
        await p.waitForFunction(
          (id) => document.querySelector('.item-cell.is-selected')?.dataset.act === `choose:${id}`,
          id,
        )
        const detail = await single()
        if (
          detail.id !== id ||
          !detail.name.includes(items[id].name) ||
          !(detail.buttons || (mode === 'bag' && id === 'pack' && detail.passive)) ||
          detail.issues.length
        ) {
          failures.push([id, items[id].name, detail])
          if (failures.length <= 3) await shot(`${width}-${id}`)
        }
        tested.push(id)
      }
      report.trials.push({ mode, width, height, tested, failures })
      if (failures.length) report.issues.push({ mode, width, height, failures })
      console.log('tapped', mode, width, height, tested.length, 'failures', failures.length)
    }
    await p.close()
  }
} finally {
  const file =
    report.trials.length !== 6 || report.issues.length || process.env.TIDE_FAST
      ? `${dir}/results.json`
      : 'docs/pockets.json'
  await writeFile(file, `${JSON.stringify(report, null, 2)}\n`)
  await b.close()
  await server.close()
}
assert.equal(report.issues.length, 0)
