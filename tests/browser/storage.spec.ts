import { readFile } from 'node:fs/promises'
import { test, expect } from './pilot'
import { makeWorld } from '../../src/game/state'
import { travel } from '../../src/game/voyage'
import { Editor } from '../../src/game/editor'
import { charts } from '../../src/data/charts'
import { decode, prefix } from '../../src/game/save'
import { fileJSON } from '../../src/game/snapshots'

test.use({
  viewport: { width: 393, height: 681 },
  deviceScaleFactor: 2.75,
  hasTouch: true,
  isMobile: true,
  trace: 'off',
})

test('19 岛各 20 道大型笔迹，移动端本地存储、刷新、跨岛、文件导出和再次导入', async ({
  page,
  pilot: p,
}) => {
  test.setTimeout(128000)
  const tap = (s: string) => p.button(s).tap()
  const w = makeWorld('creative', 98734)
  const brushes = ['raise', 'ridge', 'channel', 'smooth', 'lower', 'paint'] as const
  for (const c of charts) {
    if (c.id) expect(travel(w, c.id).ok).toBe(true)
    const e = new Editor(w)
    e.size = 8
    for (let i = 0; i < 20; i++) {
      const q = { x: -8 + Math.cos(i * 3) * 5, z: Math.sin(i * 5) * 7 }
      e.setTool(brushes[i % brushes.length])
      e.begin(q)
      e.drag({ x: q.x + 16, z: q.z + 8 })
      e.end()
    }
  }
  const initial = fileJSON(w)
  const store = () =>
    page.evaluate((key) => {
      const keys = Object.keys(localStorage).filter((k) => k.startsWith(key))
      return {
        keys: keys.length,
        chars: keys.reduce((sum, k) => sum + k.length + localStorage.getItem(k)!.length, 0),
        pending: keys.filter((k) => k.endsWith('.pending')).length,
      }
    }, prefix)
  async function load(data: Buffer) {
    const chooser = page.waitForEvent('filechooser')
    await tap('import')
    await (await chooser).setFiles({ name: '19座岛.json', mimeType: 'application/json', buffer: data })
    await p.button('to:1').waitFor({ timeout: 20000 })
    await tap('to:1')
    await p.menu('')
    await page.waitForFunction(() => window.tide.expedition().chart !== undefined, undefined, {
      timeout: 20000,
    })
    await p.frames(3)
  }
  await tap('slots')
  await load(Buffer.from(initial))
  const usage = await store()
  expect(usage.chars).toBeLessThan(4_000_000)
  expect(usage.pending).toBe(0)
  expect(usage.keys).toBeGreaterThan(18)
  await page.reload()
  await p.ready()
  await tap('resume')
  expect(await page.evaluate(() => window.tide.expedition().chart)).toBe(18)
  expect((await p.state()).undo).toBe(w.editor.undo.length)
  await tap('atlas')
  await tap('inspect:0')
  await tap('sail:0')
  await page.waitForFunction(
    () => window.tide.expedition().chart === 0 && !window.tide.expedition().crossing,
    undefined,
    { timeout: 15000 },
  )
  expect(travel(w, 0).ok).toBeTruthy()
  await tap('save')
  expect((await store()).pending).toBe(0)
  await tap('pause')
  await tap('slots')
  const saved = page.waitForEvent('download')
  await tap('export:1')
  const json = await readFile(await (await saved).path())
  const exported = decode(json.toString())
  const surfaces = (world: typeof w) => [
    ...world.atlas.maps.map((m) => [m.id, m.ground, m.undo, m.redo]),
    [world.atlas.current, world.ground, world.editor.undo, world.editor.redo],
  ]
  expect(JSON.stringify(surfaces(exported)) === JSON.stringify(surfaces(w))).toBe(true)
  const cells = [exported.editor, ...exported.atlas.maps].reduce(
    (total, m) => total + m.undo.reduce((n, h) => n + (h.cells?.length || 0), 0),
    0,
  )
  console.log('19 岛存档', usage, await store(), '导出字节', json.length, '笔迹格次', cells)
  // Model importing the downloaded file into another browser, using this
  // disposable context only. No live profile or personal save is accessed.
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await p.ready()
  await tap('slots')
  await load(json)
  expect(await page.evaluate(() => window.tide.expedition().chart)).toBe(0)
  await tap('undo')
  await tap('redo')
  await tap('save')
  expect((await p.state()).undo).toBe(w.editor.undo.length)
})
