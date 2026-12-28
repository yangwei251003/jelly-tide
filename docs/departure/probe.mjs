// Firefox console control with a single button, no game or external HTTP requests.
// Start with node docs/departure/probe.mjs from the project root.
import { createServer } from 'node:http'
import { writeFile, mkdir } from 'node:fs/promises'
import { firefox } from 'playwright'
import assert from 'node:assert/strict'
const trace = process.argv[2] || 'ffBenchLocal'
assert.match(trace, /^ffBench\w+$/)
await mkdir('.local/v3/' + trace, { recursive: true })
const server = createServer((req, res) => {
  res.setHeader('cache-control', 'no-store')
  if (req.url === '/favicon.ico') {
    res.writeHead(204)
    res.end()
    return
  }
  if (req.url === '/loader.js') {
    res.setHeader('content-type', 'text/javascript')
    setTimeout(() => res.end("document.querySelector('button').disabled=false"), 12000)
    return
  }
  res.setHeader('content-type', 'text/html; charset=utf-8')
  const p = new URL(req.url, 'http://127.0.0.1:4475')
  res.end(`<!doctype html><html><head><title>Temporary local storage probe</title></head><body>
 <button onclick="this.textContent='done'">Ready</button>
 <script>localStorage.setItem('sample-only','ok')</script>
 ${p.pathname === '/delayed' ? '<script defer src="/loader.js"></script>' : ''}</body></html>`)
})
await new Promise((ok) => server.listen(4475, '127.0.0.1', ok))
const out = { records: [], device: 'temporary Playwright context' }
const browser = await firefox.launch()
try {
  out.version = browser.version()
  for (const [path, source, method] of [
    ['direct', 'blank', 'late'],
    ['delayed', 'blank', 'late'],
    ['delayed', 'blank', 'early'],
    ['direct', 'blank', 'early'],
  ]) {
    const ctx = await browser.newContext()
    const page = await ctx.newPage()
    const row = { path, source, method, events: [] }
    out.records.push(row)
    const start = Date.now()
    const note = (what) => row.events.push({ ms: Date.now() - start, what })
    page.on('pageerror', (e) => note('error ' + e.message))
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) note(m.type() + ' ' + m.text().slice(0, 215))
    })
    page.on('load', () => note('load'))
    page.on('framenavigated', (f) => note('navigation ' + new URL(f.url()).pathname))
    page.on('response', (r) => {
      if (r.status() !== 200) note(r.status())
    })
    const response = await page.goto('http://127.0.0.1:4475/' + path, {
      waitUntil: 'commit',
      timeout: 60000,
    })
    assert(!response.request().redirectedFrom())
    if (method === 'late') await page.waitForTimeout(17500)
    await page.locator('button').click()
    assert.equal(await page.locator('button').innerText(), 'done')
    note('activated')
    if (method === 'early') await page.waitForTimeout(17600)
    await page.waitForTimeout(2000)
    assert.equal(await page.evaluate(() => localStorage.getItem('sample-only')), 'ok')
    note('retained')
    await ctx.close()
    console.log(row.path, row.method, row.events.map((e) => e.ms + ' ' + e.what.slice(0, 24)).join(' | '))
  }
} finally {
  await browser.close()
  server.close()
  await writeFile('.local/v3/' + trace + '/timing.json', JSON.stringify(out, null, 2) + '\n')
}
