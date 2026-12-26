import { expect, test } from './pilot'
import { dist } from '../../src/core/math'
import { extent } from '../../src/game/terrain'
import { explored, unlocked } from '../../src/game/voyage'
test.use({
  viewport: { width: 393, height: 681 },
  deviceScaleFactor: 2.75,
  hasTouch: true,
  isMobile: true,
  trace: 'off',
})
test('手机新生存档，仅触屏采集、制斧、战斗、解锁下一岛与刷新后重航', async ({ pilot: p, page }) => {
  test.setTimeout(220000)
  const tap = (act: string) => p.button(act).tap()
  await tap('new:survival')
  await page.locator('[data-field=seed]').fill('842719')
  await tap('create')
  for (const action of [
    'showMove',
    'travel:start-wood',
    'gather:start-wood',
    'axeHelp',
    'gather:start-stone',
    'axeHelp',
    'craft:axe',
    'back',
    'rest',
    'sleep:2',
    'book',
    'back',
    'map',
    'atlas',
  ])
    await tap(action)
  expect((await p.world()).player.bag.wood).toBeGreaterThan(0)
  await expect(p.button('inspect:2')).toHaveClass(/locked/)
  await tap('inspect:2')
  await expect(p.button('sail:2')).toBeDisabled()
  await tap('back')
  const sail = async (id: number) => {
    await tap(`inspect:${id}`)
    await tap(`sail:${id}`)
    await page.waitForFunction(
      (n) => window.tide.expedition().chart === n && !window.tide.expedition().crossing,
      id,
    )
    await p.frames()
    expect((await p.world()).atlas.current).toBe(id)
  }
  await sail(1)
  let attacks = 0
  async function fight() {
    for (let turn = 0; turn < 115; turn++) {
      const state = await p.state()
      if (!state.threat) return
      if (state.screen) {
        await tap('back')
        continue
      }
      const w = await p.world()
      const foe = w.enemies.find((e) => e.hp > 0)
      if (!foe) return
      if (!state.player!.cool && dist(foe, w.player) < 1.97) {
        await tap('attack')
        attacks++
      }
      await p.frames(5)
    }
    throw Error('未能脱离战斗')
  }
  for (let j = 0; j < 3; j++) {
    if (j === 2) {
      // The buoy is reachable without combat. First take the side trip to
      // the crab's nest via the island map so this run always tests touch combat.
      const enemy = (await p.world()).enemies[0]
      await tap('map')
      const chart = page.locator('[data-chart]')
      const position = await chart.evaluate(
        (el, { x, z, span }) => ({
          x: el.clientLeft + (x / span + 0.5) * el.clientWidth,
          y: el.clientTop + (z / span + 0.5) * el.clientHeight,
        }),
        { x: enemy.nest.x, z: enemy.nest.z, span: 2 * extent },
      )
      await chart.tap({ position })
      await p.menu('')
      await page.waitForFunction(() => window.tide.state().threat, undefined, { timeout: 25000 })
      await fight()
      expect((await p.world()).enemies[0].hp).toBeLessThan(enemy.hp)
      expect(attacks).toBeGreaterThan(0)
    }
    for (let attempts = 0; attempts < 6; attempts++) {
      await fight()
      if ((await p.state()).screen === 'interact') break
      await tap('map')
      await tap(`travel:target-${j}`)
      await p.walk()
      await p.frames(4)
    }
    await p.menu('interact')
    await tap(`survey:target-${j}`)
    expect((await p.world()).atlas.steps[1]).toBe(j + 1)
  }
  await p.menu('landfall')
  const w = await p.world()
  expect(unlocked(w, 2)).toBe(true)
  expect(unlocked(w, 3)).toBe(false)
  expect(explored(w, 1)).toBe(75)
  await p.snap('36-touch-checkpoint')
  await tap('back')
  await tap('pause')
  await tap('save')
  await page.reload()
  await p.ready()
  await tap('resume')
  await tap('atlas')
  await expect(p.button('inspect:2')).not.toHaveClass(/locked/)
  await expect(p.button('inspect:3')).toHaveClass(/locked/)
  await sail(2)
  await p.noOverflow()
  await p.snap('37-touch-delta')
  const v = await p.world()
  expect(v.atlas.visited).toEqual([0, 1, 2])
  expect(explored(v, 1)).toBe(75)
  expect(attacks).toBeGreaterThan(0)
  console.log('触摸出航与恢复', v.atlas.visited, '攻击', attacks, '生命', v.player.stats.hp)
})
