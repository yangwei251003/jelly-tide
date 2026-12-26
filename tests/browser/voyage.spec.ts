import { test, expect, type Pilot } from './pilot'
import { amount, recipes, weaponStats, type Bag } from '../../src/data/catalog'
import { beaconCost, boatSteps, builds, chargeCost, gateCosts, nodes, tune } from '../../src/data/world'
import { type Route, day, findBy, minute, atCamp } from '../../src/game/state'
import { dist } from '../../src/core/math'
import { home } from '../../src/data/regions'
import { pathTo } from '../../src/game/navigation'
import { threat, load } from '../../src/game/actions'

// A route guide using only clicks and keyboard events. The QA reader locates the
// desired materials and inspects progress. Simulation speed and save data are untouched.
async function voyage(p: Pilot, route: Route) {
  const { page } = p
  const world = () => p.world()
  const click = (a: string) => p.click(a)
  let count = 0,
    battles = 0
  async function report(text: string) {
    const w = await world(),
      s = w.player.stats
    console.log(
      text,
      `D${day(w)}`,
      minute(w),
      'min',
      w.weather,
      'HP',
      Math.round(s.hp),
      'TIRED',
      Math.round(s.tired),
      'load',
      Math.round(load(w)),
      count,
      JSON.stringify(w.player.bag),
    )
  }
  async function bagUse(action: string, id: string) {
    await p.clear()
    await p.press('Tab')
    await click(`choose:${id}`)
    await click(`${action}:${id}`)
    count++
    await p.clear()
  }
  const eat = (id: string) => bagUse('eat', id)
  async function care() {
    const { player } = await world(),
      s = player.stats,
      b = player.bag
    if (s.water < 43 && b.water) await eat('water')
    if ((s.food < 57 || s.water < 32) && b.roast) await eat('roast')
    if (s.food < 40 && b.fruit) await eat('fruit')
    if (s.water < 28 && b.dew) await eat('dew')
    if ((s.wound >= 16 || s.hp < 55) && b.wrap) await eat('wrap')
  }
  async function fight() {
    if (!(await p.state()).threat) return
    battles++
    await p.clear()
    const held = new Set<string>()
    const setMove = async (want: string[]) => {
      for (const k of held)
        if (!want.includes(k)) {
          await page.keyboard.up(k)
          held.delete(k)
        }
      for (const k of want)
        if (!held.has(k)) {
          await page.keyboard.down(k)
          held.add(k)
        }
    }
    try {
      for (let i = 0; i < 460; i++) {
        const { state, targets, wound } = await page.evaluate(() => {
          const w = window.tide.world()!
          return {
            state: window.tide.state(),
            targets: w.enemies.filter((e) => e.hp && e.intent !== 'idle' && e.intent !== 'return'),
            wound: w.player.stats.wound,
          }
        })
        expect(state.screen).not.toBe('rescue')
        if (!state.threat) break
        const a = state.player!
        if (wound > 18 && a.bag.wrap) {
          await setMove([])
          await eat('wrap')
          continue
        }
        const enemy = targets.sort((u, v) => dist(a, u) - dist(a, v))[0]
        if (!enemy) {
          await p.frames(4)
          continue
        }
        const weapon =
          a.bag.ammo && a.tools.bow ? 'bow' : a.tools.spear ? 'spear' : a.tools.axe ? 'axe' : 'hand'
        if (weapon !== a.weapon && !a.attack) {
          await setMove([])
          await bagUse('equip', weapon)
          continue
        }
        const d = dist(a, enemy),
          r = weaponStats[weapon].range
        if (d >= r - 0.31) {
          const direction = []
          if (Math.abs(enemy.x - a.x) > 0.57) direction.push(enemy.x > a.x ? 'd' : 'a')
          if (Math.abs(enemy.z - a.z) > 0.57) direction.push(enemy.z > a.z ? 's' : 'w')
          await setMove(direction)
        } else {
          await setMove([])
          if (state.path) await p.press('s')
          if (!a.cool && !a.attack && !a.dodge) {
            await p.press('f')
            count++
          }
        }
        await p.frames(4)
      }
    } finally {
      await setMove([])
    }
    if ((await p.state()).threat) throw Error('战斗未结束')
  }
  async function camp() {
    await p.clear()
    await fight()
    for (let i = 0; i < 6; i++) {
      const w = await world()
      if (atCamp(w)) return
      await p.press('m')
      await click('zone:0')
      await p.walk()
      await fight()
    }
    throw Error('未回到营地')
  }
  async function visit(id: string) {
    for (let attempt = 0; attempt < 10; attempt++) {
      await p.clear()
      await fight()
      const w = await world(),
        where = findBy(w, id)!
      expect(w.rescueCount).toBe(0)
      if (dist(w.player, where) <= tune.reach) {
        await p.press('e')
        if ((await p.state()).screen === 'near') await click(`interact:${id}`)
      } else {
        if (nodes[where.kind] && w.known.includes(id)) {
          await p.press('m')
          await click('tab:1')
          await click(`travel:${id}`)
        } else if (id === 'wreck' || id === 'camp-bench') {
          await p.press('m')
          await click('tab:2')
          await click(`travel:${id}`)
        } else {
          await p.press('m')
          if (await p.button(`travel:${id}`).count()) await click(`travel:${id}`)
          else {
            await p.clear()
            const path = pathTo(w, where, 1.75)
            if (!path.length) throw Error(`暂时没有路线 ${id}`)
            await p.chart(path.at(-1)!)
          }
        }
        await p.walk()
      }
      if ((await p.state()).screen === 'interact') {
        const act = nodes[where.kind]
          ? `gather:${id}`
          : id === 'wreck'
            ? 'ship'
            : id === 'camp-bench'
              ? `upgrade:${id}`
              : id === 'tower'
                ? 'signal'
                : id === 'obelisk'
                  ? `read:${id}`
                  : id.startsWith('lock')
                    ? `gate:${id.at(-1)}`
                    : `ring:${id}`
        if (await p.button(act).count()) return
      }
    }
    throw Error(`反复尝试无法接近 ${id}`)
  }
  async function rest(hours = 8) {
    await camp()
    await care()
    await p.press('h')
    await click(`sleep:${hours}`)
    count++
    await fight()
    await care()
  }
  async function need(resources: Bag) {
    for (const [id, n] of Object.entries(resources)) {
      for (let i = 0; i < 19; i++) {
        const w = await world(),
          a = w.player
        if (amount(a.bag, id) >= n) break
        if (i === 18) throw Error(`无法取得 ${id}`)
        const recipe = recipes.find((r) => r.out === id)
        if (recipe) {
          await craft(id)
          continue
        }
        if (a.stats.tired > 84) {
          await rest()
          continue
        }
        if (a.stats.food < 27 || a.stats.water < 36) {
          await care()
          if (!a.bag.roast && !a.bag.dew && id !== 'dew') {
            await need({ dew: 3 })
            await craft('roast')
            await care()
            continue
          }
        }
        const targets = w.objects
          .filter(
            (o) =>
              nodes[o.kind]?.yield[id] &&
              o.stock &&
              (o.z >= 0 || (w.gates[0] && o.x < 0) || (w.gates[1] && o.x > 0)),
          )
          .sort((u, v) => dist(a, u) - dist(a, v))
        const site = targets[0]
        if (!site) {
          await rest(4)
          continue
        }
        const tool = nodes[site.kind].tool
        if (tool && !a.tools[tool]) {
          await craft(tool)
          continue
        }
        await visit(site.id)
        if (await p.button(`gather:${site.id}`).isDisabled())
          throw Error(`无法采集 ${site.id} ${await page.locator('#dialogs').innerText()}`)
        await click(`gather:${site.id}`)
        count++
      }
    }
  }
  async function craft(id: string) {
    const r = recipes.find((r) => r.out === id)!
    await need(r.cost)
    if (r.place !== '随身') await camp()
    await fight()
    await p.press('c')
    await click(`choose:${id}`)
    if (await p.button(`craft:${id}`).isDisabled())
      throw Error(`无法制作 ${id} ${await page.locator('.detail').innerText()}`)
    await click(`craft:${id}`)
    count++
    await p.clear()
  }
  async function construct(id: string) {
    await need(builds[id].cost)
    await camp()
    await p.press('b')
    await click(`choose:${id}`)
    await click(`build:${id}`)
    await click('confirmBuild')
    count++
  }
  async function gate(i: number) {
    await need(gateCosts[i])
    await visit(`lock${i}`)
    await click(`gate:${i}`)
    expect((await world()).gates[i]).toBe(true)
    await report(`门 ${i}`)
  }
  async function shed() {
    await camp()
    const w = await world()
    for (const [id, n] of Object.entries(w.player.bag)) {
      if (!nodes[id] || n <= 4) continue
      await p.press('Tab')
      await click(`choose:${id}`)
      for (let i = 3; i < n; i++) {
        await click(`drop:${id}`)
        await click('accept')
      }
      await p.clear()
    }
  }
  try {
    const seed = route === 'boat' ? 842719 : 472046
    await p.newGame('survival', seed)
    await p.tutorial()
    await p.press('j')
    await click(`track:${route}`)
    await p.clear()
    await craft('roast')
    await construct('bed')
    await craft('spear')
    await craft('pack')
    await report('出营')
    await gate(0)
    await craft('roast')
    await craft('water')
    await craft('wrap')
    if (route === 'boat') {
      await construct('slip')
      for (const [i, task] of boatSteps.entries()) {
        await shed()
        await need(task.cost)
        await visit('wreck')
        await click('ship')
        expect((await world()).boat).toBe(i + 1)
        await report(task.name)
        await care()
      }
      for (let i = 0; i < 14; i++) {
        const w = await world()
        if (w.weather < 2 && minute(w) >= 360 && minute(w) < 1045) break
        await rest(8)
      }
      await visit('wreck')
      await click('ship')
    } else {
      await craft('pick')
      await craft('lamp')
      await craft('bow')
      await craft('ammo')
      await craft('ammo')
      await need(builds.bench.upgrade!)
      await visit('camp-bench')
      await click('upgrade:camp-bench')
      await p.clear()
      await gate(1)
      await visit('obelisk')
      await click('read:obelisk')
      await p.snap('17-cave')
      await craft('coat')
      await gate(2)
      await need(beaconCost)
      await need(chargeCost)
      if ((await world()).player.stats.tired > 62) await rest()
      await visit('tower')
      await click('signal')
      for (const id of ['chime2', 'chime3', 'chime1']) {
        await visit(id)
        await click(`ring:${id}`)
      }
      await visit('tower')
      await click('signal')
      await visit('tower')
      await click('signal')
    }
    await p.menu('end')
    const w = await world()
    expect(w.seed).toBe(seed)
    expect(w.book.endings).toEqual([route])
    expect(w.rescueCount).toBe(0)
    await report(`结局 ${route} · 战斗 ${battles}`)
    await p.frames(208)
    await p.snap(route === 'boat' ? '16-boat' : '18-signal')
    await click('new:survival')
    await expect(page.locator('select[data-field=legacy] option[value="3"]')).toHaveCount(1)
    await p.press('Escape')
    await click('continue')
    expect((await world()).ending).toBeNull()
    expect((await world()).book.endings).toEqual([route])
  } catch (error) {
    await report('中断')
    const w = await world()
    console.log(
      '位置',
      w.player.x,
      w.player.z,
      dist(w.player, home),
      w.player.tools,
      '战斗',
      threat(w),
      '最后日志',
      w.journal.slice(0, 3),
    )
    console.log(
      '面板',
      await page.locator('#dialogs').innerText(),
      '消息',
      await page.locator('#notice').innerText(),
    )
    throw error
  }
}
test.use({ trace: 'off' })
test.describe('从零开始的远航', () => {
  for (const route of ['boat', 'signal'] as const) {
    test(`只用页面操作达成 ${route}`, async ({ pilot }) => {
      test.setTimeout(1200000)
      await voyage(pilot, route)
    })
  }
})
