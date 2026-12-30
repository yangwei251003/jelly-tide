import { test, expect, slowHost, type Pilot } from './pilot'
import { makeWorld, type World } from '../../src/game/state'
import { moorings, swimming } from '../../src/game/swimming'
import { idleCondition } from '../../src/game/time'
import { makeSpace } from './camp'
import { fileJSON } from '../../src/game/snapshots'

test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })

// Start at hard-to-reach conditions using the same JSON import as a player.
// Never write a hidden command, a save key or a setter into the production game.
async function openFixture(p: Pilot, w: World) {
  const tap = (a: string) => p.button(a).tap()
  await tap('slots')
  const file = p.page.waitForEvent('filechooser')
  await tap('import')
  await (await file).setFiles({
    name: '海岛日记.json',
    mimeType: 'application/json',
    buffer: Buffer.from(fileJSON(w)),
  })
  await tap('to:1')
  await p.page.waitForFunction(() => window.tide.state().mode === 'survival')
}

test('修船前采藤丝差 0.25 负重，保留修理用料，腾出一条鱼的空间后继续', async ({ page, pilot: p }) => {
  const w = makeWorld('survival', 842719)
  w.lesson = 5
  w.player.x = 4.37
  w.player.z = 10.95
  w.player.tools.axe = 2
  w.player.bag = { fish: 4, stone: 37, ammo: 6 }
  await openFixture(p, w)
  await p.frames(22)
  const loc = await p.id('start-vine', 0.27)
  await page.touchscreen.tap(loc.x, loc.y)
  await p.menu('interact')
  await expect(page.getByText(/背包满了，请腾出 0.25 点负重/)).toBeVisible()
  const tap = (a: string) => p.button(a).tap()
  expect(await makeSpace(p, 'start-vine', { wood: 6, stone: 4, vine: 2 }, tap)).toBe(1)
  await tap('gather:start-vine')
  const now = await p.world()
  expect(now.player.bag).toMatchObject({ fish: 3, stone: 37, ammo: 6, vine: 5 })
  expect(now.player.tools.axe).toBe(1)
})

test('背包超重给出确切缺口，临时排序、减重和再次采集', async ({ page, pilot: p }) => {
  const w = makeWorld('survival', 842719)
  w.lesson = 5
  w.player.x = -0.9
  w.player.z = 10.4
  w.player.bag = { water: 2, roast: 3, stone: 31, shell: 2, wood: 5 }
  await openFixture(p, w)
  await p.frames(22)
  const tap = (a: string) => p.button(a).tap()
  const loc = await p.id('start-wood', 0.27)
  await page.touchscreen.tap(loc.x, loc.y)
  await p.menu('interact')
  await expect(p.button('gather:start-wood')).toBeDisabled()
  await expect(page.getByText(/背包满了，请腾出 1 点负重/)).toBeVisible()
  await p.snap('46-capacity')
  await tap('lighten')
  await p.menu('bag')
  await expect(p.button('weightSort')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.button('choose:stone')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.pack-load')).toContainText('42 / 44')
  await p.noOverflow()
  await tap('drop:stone')
  await tap('back')
  expect((await p.world()).player.bag.stone).toBe(31)
  await tap('drop:stone')
  await tap('accept')
  expect((await p.world()).player.bag.stone).toBe(30)
  await tap('back')
  await p.menu('interact')
  await expect(p.button('gather:start-wood')).toBeEnabled()
  await tap('gather:start-wood')
  await tap('bag')
  await expect(p.button('weightSort')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.pack-load')).toContainText('44 / 44')
  expect((await p.world()).player.bag.wood).toBe(8)
  await p.snap('47-pack')
})

test('首领惊惧只触发一次，战退决定前暂停，撤退记录随存档恢复', async ({ page, pilot: p }) => {
  const w = makeWorld('survival', 842719)
  w.lesson = 5
  w.clock = 1195
  w.weather = 1
  w.read = true
  w.gates = [true, true, true]
  const boss = w.enemies.find((e) => e.id === 'guard')!
  Object.assign(w.player, { x: boss.x + 0.58, z: boss.z + 3.79, facing: 3.36 })
  // The portrait is replaced by the choice after 1.18 s. Start watching before
  // import so transferring a full world to the runner cannot hide a short frame.
  const [face] = await Promise.all([
    page.waitForFunction(
      () => {
        const img = document.querySelector<HTMLImageElement>('.ambush img')
        if (!img?.complete || !img.naturalWidth) return false
        const box = img.getBoundingClientRect()
        const style = getComputedStyle(img)
        if (style.visibility !== 'visible' || Number(style.opacity) === 0) return false
        if (Math.min(box.right, innerWidth) <= Math.max(box.left, 0)) return false
        if (Math.min(box.bottom, innerHeight) <= Math.max(box.top, 0)) return false
        const { alarm, clock, playing } = window.tide.state()
        return { alarm, clock, playing, width: img.naturalWidth, height: img.naturalHeight }
      },
      undefined,
      { polling: 'raf', timeout: slowHost ? 180000 : 30000 },
    ),
    openFixture(p, w),
  ])
  if (process.env.TIDE_SHOTS) await page.screenshot({ path: 'docs/screenshots/48-cry.png' })
  const first = await face.jsonValue()
  await face.dispose()
  if (!first) throw new Error('No visible portrait')
  expect(first.alarm).toBe(true)
  expect(first.playing).toBe(false)
  expect(first.height).toBeGreaterThan(0)
  const a = await p.world()
  expect(a.clock).toBe(first.clock)
  await expect(page.getByRole('alertdialog')).toBeVisible()
  console.log('首领出场', first, '读取世界后仍在特写', await page.locator('.ambush img').isVisible())
  await p.press('Tab')
  await p.press('j')
  await expect(p.button('flee')).toBeVisible()
  await page.waitForTimeout(600)
  await p.snap('49-alarm')
  const b = await p.world()
  expect(b.player).toEqual(a.player)
  expect(b.clock).toBe(a.clock)
  expect(b.passage.frights).toEqual([])
  expect((await p.state()).playing).toBe(false)
  await page.evaluate(() => {
    window.dispatchEvent(new Event('pagehide'))
    window.dispatchEvent(new Event('pageshow'))
  })
  await p.button('flee').tap()
  expect((await p.state()).alarm).toBe(false)
  expect((await p.state()).threat).toBe(false)
  expect((await p.state()).playing).toBe(true)
  expect((await p.world()).passage.frights).toEqual([0])
  await page.reload()
  await p.ready()
  await p.button('resume').tap()
  await p.frames()
  expect((await p.world()).passage.frights).toEqual([0])
  expect((await p.world()).rescueCount).toBe(0)
  expect((await p.state()).threat).toBe(false)
})

test('正午海里提示余力、散热与疲劳，触控查看体征后脱险，重载回到岸边', async ({ page, pilot: p }) => {
  const w = makeWorld('survival', 842719)
  w.lesson = 5
  w.passage.guide = false
  w.passage.stamina = 14
  w.passage.wet = 9
  w.passage.strokes = 8.999
  w.clock = 810
  w.weather = 0
  Object.assign(w.player, moorings(w)[0].p)
  Object.assign(w.player.tools, { flippers: 1, wetsuit: 1, buoybelt: 1 })
  await openFixture(p, w)
  const alert = page.locator('#weather-note button')
  await expect(alert).toContainText('泳力将尽')
  await p.snap('50-water-warning')
  await alert.tap()
  await p.menu('status')
  const paused = await p.world()
  expect(swimming(paused)).toBe(true)
  expect(paused.player.tools).toEqual({})
  const { rate } = idleCondition(paused)
  expect(rate.temp).toBeLessThan(0)
  expect(rate.tired).toBeGreaterThan(0)
  const modal = page.locator('.wellness')
  await expect(modal).toContainText('浸水散热')
  await expect(modal).toContainText('原地踩水')
  await expect(
    modal.locator('.measure').filter({ hasText: '体温' }).first().locator('small'),
  ).toContainText(`${Math.round(rate.temp * 10) / 10} / 时`)
  await expect(
    modal.locator('.measure').filter({ hasText: '疲劳' }).first().locator('small'),
  ).toContainText(`+${Math.round(rate.tired * 10) / 10} / 时`)
  await p.noOverflow()
  await p.snap('51-water-readings')
  expect((await p.world()).passage.stamina).toBe(paused.passage.stamina)
  await p.button('back').tap()
  await page.waitForFunction(() => window.tide.world()!.passage.stamina >= 35, undefined, {
    timeout: 30000,
  })
  await expect(page.locator('#stride')).toContainText('步行')
  const landed = await p.world()
  expect(swimming(landed)).toBe(false)
  expect(landed.player.stats.hp).toBe(92)
  expect(landed.rescueCount).toBe(0)
  expect(landed.atlas.visited).toEqual([0])
  await p.button('pause').tap()
  await p.button('save').tap()
  await p.frames(16)
  await page.reload()
  await p.ready()
  await p.button('slots').tap()
  await p.button('load:1').tap()
  await p.button('pause').waitFor()
  const after = await p.world()
  expect(after.player.tools).toEqual({})
  expect(after.player.bag).toEqual(w.player.bag)
  expect(after.atlas.visited).toEqual([0])
  expect(swimming(after)).toBe(false)
  await p.snap('52-water-safe')
})
