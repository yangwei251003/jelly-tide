// Use the compiled style sheet directly on a minimal HUD. The game is
// tested separately with real context loss. Seek every 10 ms, including
// the animation's final frame, instead of depending on machine speed.
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { chromium, firefox, webkit } from 'playwright'
import { createHash } from 'node:crypto'

const id = process.env.TIDE_ENGINE || 'chromium'
assert(['chromium', 'webkit', 'firefox'].includes(id))
const folder = '.local/notice'
mkdirSync(folder, { recursive: true })
const index = readFileSync('dist/index.html', 'utf8')
const path = index.match(/href="\.\/(assets\/index-[\w-]+\.css)"/)[1]
const css = readFileSync(`dist/${path}`, 'utf8')
const dims = [
  [320, 480],
  [360, 720],
  [375, 812],
  [393, 681],
  [430, 932],
  [480, 320],
  [568, 320],
  [620, 296],
  [754, 296],
  [844, 390],
  [901, 844],
  [1440, 900],
]
const messages = [
  '画面连接中断，游戏已暂停。正在等图形设备恢复…',
  '画面已恢复，可以继续游戏',
  '脱战后才能保存',
]
const browser = await { chromium, webkit, firefox }[id].launch(
  id === 'chromium' ? { args: ['--disable-gpu'] } : {},
)
const rec = {
  fixture:
    'Rendered #notice with release CSS only. Before, during and after entry in 10 ms steps. No game logic.',
  physicalDevice: false,
  engine: id,
  version: browser.version(),
  style: path,
  sha256: createHash('sha256').update(css).digest('hex'),
  messages,
  measures: [],
  errors: [],
}
try {
  const page = await browser.newPage({
    locale: 'zh-CN',
    viewport: { width: 393, height: 681 },
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  })
  page.on('pageerror', (err) => rec.errors.push(err.message.slice(0, 100)))
  await page.setContent(
    '<!doctype html><meta charset="utf-8"><html lang="zh-CN"><style>' +
      css +
      '</style><body style="background:#173438"><main id="ui"><div id="base"></div><div id="dialogs"></div></main><div id="notice" role="status" aria-live="polite"></div></body></html>',
  )
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of dims) {
    await page.setViewportSize({ width, height })
    const checks = await page.evaluate(
      ({ width, height, messages }) => {
        const rows = []
        const notice = document.getElementById('notice')
        const round = (n) => Math.round(n * 100) / 100
        for (const mode of ['open', 'paused', 'combat'])
          for (const display of ['default', 'large', 'reduced']) {
            document.documentElement.className = display === 'default' ? '' : display
            document.getElementById('base').className = mode === 'combat' ? 'in-combat' : ''
            document.getElementById('dialogs').className = mode === 'paused' ? 'veil' : ''
            for (const [message, txt] of messages.entries()) {
              notice.textContent = ''
              notice.getBoundingClientRect()
              notice.textContent = txt
              notice.getBoundingClientRect()
              const anim = notice.getAnimations().find((a) => a.animationName === 'enter')
              const anchor = parseFloat(getComputedStyle(notice).left)
              if (anim) anim.pause()
              let x = 0,
                left = Infinity,
                right = Infinity,
                top = Infinity,
                bottom = Infinity,
                n = 0
              for (let t = 0; t <= 220; t += 10) {
                if (anim) anim.currentTime = t
                const r = notice.getBoundingClientRect()
                left = Math.min(left, r.left)
                right = Math.min(right, width - r.right)
                top = Math.min(top, r.top)
                bottom = Math.min(bottom, height - r.bottom)
                x = Math.max(x, Math.abs((r.left + r.right) * 0.5 - anchor))
                n++
                if (!anim) break
              }
              rows.push({
                width,
                height,
                mode,
                display,
                message,
                frames: n,
                drift: round(x),
                edge: round(Math.min(left, right, top, bottom)),
                overflow: Math.max(0, notice.scrollWidth - notice.clientWidth),
              })
            }
          }
        return rows
      },
      { width, height, messages },
    )
    rec.measures.push(...checks)
  }
  const bad = rec.measures.filter(
    (c) =>
      c.drift > 1 || c.edge < -0.5 || c.overflow > 1 || c.frames !== (c.display === 'reduced' ? 1 : 23),
  )
  rec.checked = rec.measures.reduce((n, m) => n + m.frames, 0)
  rec.bad = bad.length
  rec.worstDrift = Math.max(...rec.measures.map((c) => c.drift))
  rec.minEdge = Math.min(...rec.measures.map((c) => c.edge))
  rec.clipped = rec.measures.filter((c) => c.edge < -0.5).length
  console.log(
    rec.engine,
    rec.checked,
    'frames',
    rec.bad,
    'bad cases',
    rec.clipped,
    'clipped',
    'drift',
    rec.worstDrift,
    'edge',
    rec.minEdge,
  )
  if (bad.length) console.log(JSON.stringify(bad.slice(0, 4)))
  assert.equal(rec.bad, 0)
  assert.deepEqual(rec.errors, [])
} finally {
  writeFileSync(process.env.TIDE_RESULT || `${folder}/${id}.json`, `${JSON.stringify(rec, null, 2)}\n`)
  await browser.close()
}
