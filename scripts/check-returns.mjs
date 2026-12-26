import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { preview } from 'vite'
import { chromium } from 'playwright'

execFileSync(
  process.execPath,
  ['node_modules/vitest/vitest.mjs', 'run', '--dir', 'tests/unit', 'tests/unit/routes.test.ts'],
  {
    stdio: 'inherit',
    windowsHide: true,
    env: { ...process.env, TIDE_CHECKPOINTS: '1' },
  },
)
const server = await preview({ preview: { host: '127.0.0.1', port: 4316, strictPort: true, open: false } })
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
  for (const [id, label] of [
    ['boat', '潮退时启航'],
    ['signal', '星光有回音'],
  ]) {
    const page = await browser.newPage({
      locale: 'zh-CN',
      viewport: { width: 393, height: 681 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
    })
    const issues = []
    page.setDefaultTimeout(15000)
    page.on('pageerror', (e) => issues.push(e.message))
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) issues.push(m.text().slice(0, 150))
    })
    page.on('response', (r) => {
      if (r.status() >= 400) issues.push(r.status())
    })
    const step = (act) => page.locator(`[data-act="${act}"]:not([inert] *)`).first()
    const tap = (act) => step(act).tap()
    const ready = async () => {
      await page.locator('#boot').waitFor({ state: 'detached' })
      assert.equal(await page.evaluate(() => 'tide' in window), false)
    }
    const official = async () => {
      const text = await page.locator('.outro h2').textContent()
      assert.equal(text.trim(), label)
      await page.waitForTimeout(1550)
    }
    try {
      await page.goto('http://127.0.0.1:4316/')
      await ready()
      await tap('slots')
      const chooser = page.waitForEvent('filechooser')
      await tap('import')
      const buffer = await readFile(`.local/endings/${id}.json`)
      const before = JSON.parse(buffer)
      assert.equal(before.ending, id)
      await (await chooser).setFiles({ name: `${id}.json`, mimeType: 'application/json', buffer })
      await tap('to:1')
      await official()
      await page.reload()
      await ready()
      await tap('resume')
      await official()
      await page.screenshot({ path: `.local/endings/${id}-reloaded.png` })
      await tap('continue')
      await step('map').waitFor()
      await page.waitForTimeout(700)
      await page.reload()
      await ready()
      await tap('resume')
      await step('map').waitFor()
      assert.equal(await page.locator('.outro').count(), 0)
      await tap('pause')
      await tap('slots')
      const download = page.waitForEvent('download')
      await tap('export:1')
      const after = JSON.parse(await readFile(await (await download).path(), 'utf8'))
      assert.equal(after.seed, before.seed)
      assert.equal(after.ending, null)
      assert.deepEqual(after.book.endings, [id])
      assert.deepEqual(after.atlas.steps, before.atlas.steps)
      assert.deepEqual(after.atlas.visited, before.atlas.visited)
      assert.deepEqual(after.atlas.found, before.atlas.found)
      assert.deepEqual(issues, [])
      console.log(
        label,
        'second reload keeps the ending, visits and objectives',
        after.atlas.visited.length,
        'islands',
      )
    } catch (e) {
      await page.screenshot({ path: `.local/endings/${id}-error.png` })
      console.log((await page.locator('body').textContent()).slice(0, 220), issues)
      throw e
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
  await server.close()
}
