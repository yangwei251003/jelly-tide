// Independent preflight for a rare WebKit launch failure. All three pages share
// one process within a round. Each new round starts a fresh browser profile.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { webkit } from 'playwright'
import { preview } from 'vite'

const root = '.local/webkit-full-frame'
mkdirSync(root, { recursive: true })
const title = '窗格与画布'
const plain = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>${title}</title>
<body style="margin:0;background:#234955;color:#fff3bc;font:bold 21px system-ui">
<main style="height:100vh;display:grid;place-content:center;text-align:center">
<button style="font:inherit;background:#80462b;color:inherit;border:3px solid;padding:30px">${title}</button>
</main></body></html>`
const port = 4453
const origin = `http://127.0.0.1:${port}/`
const server = await preview({ preview: { host: '127.0.0.1', port, strictPort: true, open: false } })
const expected = readFileSync('dist/index.html', 'utf-8').replaceAll('\r\n', '\n')
const entry = /src="[^"]*\/(index-[^"]+\.js)"/.exec(expected)[1]
const order = [
  ['game', 'plain', 'clear'],
  ['plain', 'clear', 'game'],
  ['clear', 'game', 'plain'],
  ['game', 'clear', 'plain'],
  ['clear', 'plain', 'game'],
  ['plain', 'game', 'clear'],
]
const data = {
  platform: process.platform,
  physicalDevice: false,
  viewport: [1440, 900],
  bootDeadlineMs: 24000,
  entry,
  cases: [],
}
const flush = () => writeFileSync(`${root}/results.json`, `${JSON.stringify(data, null, 2)}\n`)

function pixels(file, compareBlue) {
  const rgb = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-threads', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'],
    { windowsHide: true, maxBuffer: 8_000_000 },
  )
  assert.equal(rgb.length, 1440 * 900 * 3)
  let black = 0,
    different = 0,
    bright = 0,
    dark = 0
  const examples = []
  for (let i = 0; i < rgb.length; i += 3) {
    const r = rgb[i],
      g = rgb[i + 1],
      b = rgb[i + 2]
    if (!(r | g | b)) black++
    if (r + g + b >= 525) bright++
    if (r + g + b <= 288) dark++
    if (compareBlue && (Math.abs(r - 25.5) > 3 || Math.abs(g - 89.25) > 3 || Math.abs(b - 153) > 3)) {
      different++
      if (examples.length < 3) examples.push({ x: (i / 3) % 1440, y: Math.floor(i / 4320), rgb: [r, g, b] })
    }
  }
  return {
    black,
    bright,
    dark,
    pixels: rgb.length / 3,
    first: [...rgb.subarray(0, 3)],
    ...(compareBlue ? { different, examples } : {}),
    sha256: createHash('sha256').update(readFileSync(file)).digest('hex'),
  }
}
async function clear(page) {
  await page.setContent(
    '<!doctype html><body style="margin:0;background:#fc0"><canvas width="1440" height="900"></canvas></body>',
  )
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    })
    if (!gl) return { context: false }
    const vertex = Boolean(gl.getShaderPrecisionFormat(gl.VERTEX_SHADER, gl.HIGH_FLOAT))
    const fragment = Boolean(gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT))
    const pixel = new Uint8Array(4)
    gl.clearColor(0.1, 0.35, 0.6, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    return { context: true, vertex, fragment, lost: gl.isContextLost(), pixel: [...pixel] }
  })
}
async function main(page, row) {
  const start = performance.now()
  const request = await page.goto(origin, { waitUntil: 'load', timeout: 45000 })
  row.loadMs = Math.round(performance.now() - start)
  assert.equal(request.status(), 200)
  assert.equal((await request.text()).replaceAll('\r\n', '\n'), expected)
  row.title = await page
    .locator('#boot')
    .waitFor({ state: 'detached', timeout: 24000 })
    .then(
      () => true,
      () => false,
    )
  const screen = await page.evaluate(() => ({
    notices: document.querySelector('#boot')?.textContent.trim().slice(0, 110) ?? '',
    production: !('tide' in window),
    available: Boolean(document.querySelector('[data-act="new:creative"]')),
    scripts: [...document.scripts].filter((s) => s.src).map((s) => s.src.split('/').at(-1)),
  }))
  Object.assign(row, screen)
}
try {
  for (let i = 0; i < order.length; i++) {
    const visit = { round: i + 1, start: new Date().toISOString(), stages: [] }
    data.cases.push(visit)
    const browser = await webkit.launch()
    data.engine = `WebKit ${browser.version()}`
    let target
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' })
      const error = (s) => target?.issues.push(s.slice(0, 116))
      page.on('console', (msg) => {
        if (['warning', 'error'].includes(msg.type())) error(msg.text())
      })
      page.on('pageerror', (e) => error(e.message))
      page.on('crash', () => error('renderer crash'))
      for (const name of [...order[i], 'after']) {
        const start = performance.now()
        const row = { name, issues: [] }
        visit.stages.push(row)
        target = row
        try {
          if (visit.stages.length > 1) await page.goto('about:blank')
          if (name === 'game') await main(page, row)
          else if (name === 'clear') row.gl = await clear(page)
          else {
            await page.setContent(plain)
            assert.equal(await page.locator('script, canvas').count(), 0)
            assert.equal(await page.locator('button').innerText(), title)
          }
          row.readyMs = Math.round(performance.now() - start)
          const path = `${root}/${i + 1}-${name}.png`
          await page.screenshot({ path, timeout: 45000 })
          row.shot = pixels(path, name === 'clear')
          assert(row.shot.black < row.shot.pixels / 2, 'missing image')
          if (name !== 'clear') assert(row.shot.dark > 100 && row.shot.bright > 100, 'expected contrast')
          if (name === 'game') {
            assert(row.title && row.production && row.available, 'title missing')
            assert.deepEqual(row.scripts, [entry])
          } else if (name === 'clear') {
            // Record outliers. A corner alone is not a reliable screenshot oracle.
            assert(row.shot.different <= 1, 'unexpected image in clear screen')
            const g = row.gl
            assert(g.context && g.vertex && g.fragment && !g.lost, 'no graphics context')
            for (const [j, v] of [25.5, 89.25, 153].entries()) {
              assert(Math.abs(g.pixel[j] - v) <= 2, 'readPixels failed')
            }
          }
        } catch (e) {
          error(e.message.split('\n')[0])
        } finally {
          row.ms = Math.round(performance.now() - start)
          console.log(visit.round, name, row.readyMs, row.shot?.black, row.issues)
          flush()
        }
      }
    } finally {
      await browser.close()
      flush()
    }
  }
} finally {
  await server.close()
}
assert.equal(data.cases.length, order.length)
assert(data.cases.every((r) => r.stages.length === 4 && r.stages.every((s) => !s.issues.length)))
