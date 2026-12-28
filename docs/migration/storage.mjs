// Run the real Shelf in a temporary Playwright context. All navigation is
// intercepted in this test. No game page, account or user profile is opened.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium, firefox, webkit } from 'playwright'
import { build } from 'vite'

const engine = process.argv[2]
assert(['chromium', 'firefox', 'webkit'].includes(engine))
const driver = { chromium, firefox, webkit }[engine]
const { original, expected } = JSON.parse(readFileSync('.local/replay-input.json', 'utf8'))
assert.equal(Object.keys(expected).length, 6)
const lib = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  build: {
    write: false,
    target: 'es2022',
    lib: { entry: 'src/game/save.ts', name: 'MigrationTest', formats: ['iife'] },
  },
})
const code = (Array.isArray(lib) ? lib[0] : lib).output.find((o) => o.type === 'chunk').code
const url = 'https://migration.invalid/jelly-tide/'
const browser = await driver.launch({ headless: true })
const result = {
  engine,
  version: browser.version(),
  method:
    'Headless, isolated and non-persistent context, mocked page origin. Actual browser localStorage for six generated saves. No WebGL or game UI. No browser settings changed.',
  errors: [],
  steps: [],
}
try {
  const ctx = await browser.newContext({ locale: 'zh-CN' })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => result.errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') result.errors.push(m.text().slice(0, 150))
  })
  await p.route('**/*', async (route) => {
    if (route.request().url() === url) {
      return route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!DOCTYPE html><meta charset="utf-8"><link rel="icon" href="data:,"><title>Migration test</title>',
      })
    }
    result.errors.push('Unplanned request')
    return route.abort()
  })
  const open = async (initial) => {
    if (initial) await p.goto(url)
    else await p.reload({ waitUntil: 'load' })
    await p.addScriptTag({ content: code })
    assert.equal(await p.evaluate(() => typeof globalThis.MigrationTest?.Shelf), 'function')
  }
  const check = async (step) => {
    const snapshots = {}
    for (let slot = 1; slot <= 6; slot++) {
      const { raw, mode, version, seed } = await p.evaluate((slot) => {
        const s = new globalThis.MigrationTest.Shelf(localStorage)
        const { world, issue } = s.read(slot)
        if (!world || issue) throw Error(`slot ${slot} ${issue}`)
        return {
          raw: JSON.stringify(world),
          mode: world.mode,
          version: world.saveVersion,
          seed: world.seed,
        }
      }, slot)
      const sha256 = createHash('sha256').update(raw).digest('hex')
      assert.equal(version, 4)
      assert.equal(sha256, expected[slot], `${engine} ${step} / ${slot}`)
      snapshots[slot] = { mode, version, seed, sha256 }
    }
    const usage = await p.evaluate(() => {
      const rows = Object.entries(localStorage)
      return {
        keys: rows.length,
        characters: rows.reduce((n, [k, v]) => n + k.length + v.length, 0),
        pending: rows.filter(([k]) => k.endsWith('.pending')).length,
      }
    })
    console.log(step, usage)
    assert.equal(usage.pending, 0)
    result.steps.push({ step, usage, snapshots })
  }
  const migrate = async () => {
    return p.evaluate(() => {
      const { Shelf } = globalThis.MigrationTest
      const save = new Shelf(localStorage)
      for (let i = 6; i >= 1; i--) {
        const { world, issue } = save.read(i)
        if (issue || !world) throw Error('slot unreadable')
        save.write(i, world)
      }
      return save.last()
    })
  }
  await open(true)
  await p.evaluate((rows) => {
    if (localStorage.length) throw Error('Expected an empty profile')
    for (const [key, value] of rows) localStorage.setItem(key, value)
  }, original)
  await open(false)
  await check('v2 after reload and in-memory migration')
  // Deliberately exhaust only the throwaway test origin. Bound the probe at
  // 12 Mi characters. Find the quota to within 1 Ki of padding.
  const probe = await p.evaluate(() => {
    const db = localStorage
    const before = () => JSON.stringify(Object.entries(db).sort(([a], [b]) => a.localeCompare(b)))
    const initial = before()
    const { Shelf } = globalThis.MigrationTest
    const save = new Shelf(db)
    const { world, issue } = save.read(2)
    if (issue || !world) throw Error('slot 2')
    let gap = 1024 * 1024,
      pad = 0,
      error = '',
      status = '',
      attempted = false
    const marker = 'capacity-test'
    try {
      while (gap >= 1024 && pad + gap <= 12 * 1024 * 1024) {
        try {
          db.setItem(marker, 'x'.repeat(pad + gap))
          pad += gap
        } catch (e) {
          if (e.name !== 'QuotaExceededError') throw e
          error = e.name
          gap = Math.floor(gap / 2)
        }
      }
      if (error) {
        attempted = true
        try {
          save.write(2, world)
        } catch (e) {
          status = e.message
        }
      }
    } finally {
      db.removeItem(marker)
    }
    return { pad, attempted, error, status, unchanged: initial === before() }
  })
  console.log('Probe', probe)
  result.probe = probe
  assert.equal(probe.error, 'QuotaExceededError')
  assert(probe.unchanged && probe.attempted && probe.status.includes('空间不足'))
  await open(false)
  await check('read again after quota failure')
  assert.equal(await migrate(), 1)
  await open(false)
  await check('all six slots migrated and reloaded')
  assert.equal(await migrate(), 1)
  await open(false)
  await check('second save and reload')
  assert.deepEqual(result.errors, [])
  await ctx.close()
  console.log(engine, 'PASS')
} finally {
  writeFileSync(`.local/replay-${engine}.json`, `${JSON.stringify(result, null, 2)}\n`)
  await browser.close()
}
