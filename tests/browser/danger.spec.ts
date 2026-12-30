import { test, expect, slowHost } from './pilot'
import { dist } from '../../src/core/math'
import { weaponStats } from '../../src/data/catalog'
import { home } from '../../src/data/regions'
import { tune } from '../../src/data/world'

test('武器射程、攻击冷却、战斗中禁止保存、受伤、闪避、撤回营地', async ({ page, pilot: p }) => {
  await p.newGame()
  await p.tutorial()
  await p.press('f')
  const first = (await p.state()).player!
  expect(first.cool).toBeGreaterThan(0)
  for (let i = 0; i < 5; i++) await p.press('f')
  await page.waitForFunction(() => window.tide.state().player!.attack === 0)
  const w = await p.world()
  expect(w.player.tools.axe).toBe(25)
  expect(w.enemies.find((e) => e.id === 'red1')?.hp).toBe(43)
  await p.chart({ x: -9.1, z: 9.74 })
  await page.waitForFunction(() => !!window.tide.state().threat && window.tide.state().path === 0)
  await p.press('Escape')
  await p.menu('pause')
  await expect(p.button('save')).toBeDisabled()
  await p.press('Escape')
  await page.waitForFunction(() => window.tide.world()!.enemies.some((e) => e.intent === 'aim'))
  await p.snap('15-battle')
  await page.waitForFunction(() => window.tide.state().player!.stats.hp < 100)
  const before = await p.world()
  expect(before.player.stats.wound).toBeGreaterThan(0)
  // The axe winds up for 220 ms. Act in the same telegraph we observed.
  // Reading all island and terrain arrays between the frame and F can take
  // hundreds of ms, by which time the crab has already knocked us back.
  const aiming = await page.waitForFunction(
    () => {
      const w = window.tide.world()!,
        e = w.enemies.find((e) => e.id === 'red1')!
      const range = Math.hypot(w.player.x - e.x, w.player.z - e.z)
      return e.intent === 'aim' && e.timer > 0.44 && range < 1.68 ? { range, enemy: e.id } : null
    },
    undefined,
    { timeout: slowHost ? 45000 : 12500 },
  )
  await p.press('f')
  const { range, enemy } = (await aiming.jsonValue())!
  expect(enemy).toBe('red1')
  expect(range).toBeLessThan(weaponStats.axe.range)
  await page.waitForFunction(() => window.tide.world()!.enemies.some((e) => e.id === 'red1' && e.hp < 43))
  const hit = await p.world()
  console.log(
    '反击前距离',
    range,
    '受击后生命',
    before.player.stats.hp,
    '反击后礁岸蟹生命',
    hit.enemies.find((e) => e.id === 'red1')!.hp,
  )
  await page.keyboard.down('d')
  await p.press('Space')
  const afterDodge = (await p.state()).player!
  expect(afterDodge.evadeCd).toBeGreaterThan(0)
  expect(afterDodge.invuln).toBeGreaterThan(0)
  await page.keyboard.up('d')
  await p.press('m')
  await p.click('zone:0')
  await page.waitForFunction(() => !window.tide.state().threat && window.tide.state().path === 0)
  expect(dist((await p.world()).player, home)).toBeLessThan(tune.safe)
  await p.press('Escape')
  await expect(p.button('save')).toBeEnabled()
})
test('真实战败、潮团救援与小继承，开新岛保留旧档', async ({ page, pilot: p }) => {
  await p.newGame()
  await p.click('skip')
  await p.chart({ x: -10.67, z: 9.74 })
  await page.waitForFunction(() => window.tide.state().screen === 'rescue', undefined, {
    timeout: slowHost ? 310000 : 65000,
  })
  const rescued = await p.world()
  expect(rescued.rescueCount).toBe(1)
  expect(rescued.player.stats.hp).toBe(65)
  expect(dist(home, rescued.player)).toBeLessThan(0.01)
  await p.snap('19-rescue')
  await p.click('revive')
  await p.press('Escape')
  await p.click('home')
  await p.click('new:survival')
  const legacy = page.locator('[data-field=legacy]')
  await legacy.selectOption('2')
  await p.snap('20-legacy')
  await p.click('create')
  expect((await p.state()).slot).toBe(2)
  const next = await p.world()
  expect(next.rescueCount).toBe(0)
  expect(next.follower).toBe('tuan')
  expect(next.friends[0].bond).toBe(2)
  expect(next.legacy).toBe(2)
  expect(next.boat).toBe(0)
})
