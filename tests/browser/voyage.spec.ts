import { test, expect, slowHost, type Pilot } from './pilot'
import { PhonePilot } from './phone-pilot'
import { campPanel, makeSpace } from './camp'
import { amount, recipes, weaponStats, type Bag } from '../../src/data/catalog'
import { beaconCost, boatSteps, builds, chargeCost, enemies, gateCosts, nodes } from '../../src/data/world'
import { type Route, day, findBy, minute, atCamp, near } from '../../src/game/state'
import { dist } from '../../src/core/math'
import { home } from '../../src/data/regions'
import { inWater, pathTo } from '../../src/game/navigation'
import { threat, load, repairCost } from '../../src/game/actions'
import { charts, goalId, cacheId } from '../../src/data/charts'
import { cleared, unlocked, packingList, explored } from '../../src/game/voyage'

// A route guide using the desktop controls or touch HUD. The QA reader locates the
// desired materials and inspects progress. Simulation speed and save data are untouched.
async function voyage(p: Pilot, route: Route) {
  const { page } = p
  const character = async () => (await p.state()).player!
  // Inspect only the island we are in. Avoid transferring all previous maps
  // on every tick. The read-only probe always returns a clone.
  const world = () =>
    page.evaluate(() => {
      const w = window.tide.world()!
      return { ...w, atlas: { ...w.atlas, maps: [] } }
    })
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
    const player = await character(),
      s = player.stats,
      b = player.bag
    if (s.water < 43 && b.water) await eat('water')
    if ((s.food < 57 || s.water < 32) && b.roast) await eat('roast')
    if (s.food < 40 && b.fruit) await eat('fruit')
    if (s.water < 28 && b.dew) await eat('dew')
    if ((s.wound >= 16 || s.hp < 55) && b.wrap) await eat('wrap')
    // Heavy internal injury keeps depleting HP during sleep. Use an actual
    // remedy with the same inventory controls as food and bandages.
    if (s.injury >= 14 && (b.broth || b.tonic)) {
      const id = b.broth ? 'broth' : 'tonic'
      await eat(id)
      const after = await world()
      expect(after.player.stats.injury).toBeLessThan(s.injury)
      console.log('服药', id, +s.injury.toFixed(1), '→', +after.player.stats.injury.toFixed(1))
    }
  }
  async function fight() {
    if (!(await p.state()).threat) return
    battles++
    await p.clear()
    const held = new Set<string>()
    const setMove = async (want: string[]) => {
      if (p instanceof PhonePilot) return p.direction(want)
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
        if (state.alarm) {
          await setMove([])
          await click('face')
          continue
        }
        if (!state.threat) break
        const a = state.player!
        if ((wound > 15 || a.stats.hp < 40) && a.bag.wrap) {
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
        // A running animal will cover the final step during the wind-up.
        // Don't also push the stick towards it, particularly on a slow display.
        const closing = enemy.intent === 'chase' || enemy.intent === 'rush'
        const reserve = closing && weapon === 'spear' ? 0.17 : -0.31
        if (d >= r + reserve) {
          const direction = []
          if (Math.abs(enemy.x - a.x) > 0.57) direction.push(enemy.x > a.x ? 'd' : 'a')
          if (Math.abs(enemy.z - a.z) > 0.57) direction.push(enemy.z > a.z ? 's' : 'w')
          await setMove(direction)
        } else {
          await setMove([])
          // Press attack to stop following the map at the current position.
          // Pulling the stick south is a retreat, not a stop command.
          if (!a.cool && !a.attack && !a.dodge) {
            await p.press('f')
            count++
          }
        }
        await p.frames(slowHost ? 1 : 4)
      }
    } finally {
      await setMove([])
    }
    const after = await p.state()
    if (after.threat) throw Error('战斗未结束')
    expect(after.screen).not.toBe('rescue')
    if (after.player && (after.player.stats.hp < 65 || after.player.stats.wound >= 16)) await care()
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
      if (near(w, where)) {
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
            const marine = !!nodes[where.kind]?.marine
            const range = marine ? (w.player.tools.goggles ? 1.19 : 0.73) : 1.75
            const path = pathTo(w, where, range, w.player, marine || inWater(w))
            if (!path.length) throw Error(`暂时没有路线 ${id}`)
            await p.chart(path.at(-1)!)
          }
        }
        const began = performance.now()
        try {
          await p.walk()
        } finally {
          if (id.startsWith('lock')) console.log('关口寻路等待', id, Math.round(performance.now() - began))
        }
      }
      if (id === 'camp-bench' && (await p.state()).screen === 'craft') await click(`benchManage:${id}`)
      if ((await p.state()).screen === 'interact') {
        if (id.startsWith('target-') || id === cacheId) {
          if (await page.locator(`#dialogs [data-act^="survey:${id}"]:enabled`).count()) return
          throw new Error(`无法调查 ${id} · ${await page.locator('#dialogs').innerText()}`)
        }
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
    await campPanel(p, 'rest', async () => {
      await camp()
      await care()
    })
    // Do not waive the zero-rescue assertion by confirming a dangerous sleep.
    await expect(p.button(`sleep:${hours}`)).not.toHaveAttribute('data-collapse', 'true')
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
        if (a.stats.tired > 84 || (!w.atlas.current && a.stats.hp < 72)) {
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
        const targets = w.objects.filter(
          (o) =>
            nodes[o.kind]?.yield[id] &&
            o.stock &&
            (o.z >= 0 || (w.gates[0] && o.x < 0) || (w.gates[1] && o.x > 0)),
        )
        if (!w.atlas.current && (id === 'hard' || id === 'resin')) {
          // Prefer a short walk across the bridge over a detour that
          // wakes a second hunter. This only selects a map destination.
          const danger = new Map(
            targets.map((o) => {
              const path = pathTo(w, o, 1.75)
              const risk = w.enemies
                .filter((e) => e.hp && path.some((v) => dist(e, v) < enemies[e.kind].sight + 0.45))
                .reduce((sum, e) => sum + enemies[e.kind].power, 0)
              return [o.id, risk] as const
            }),
          )
          targets.sort((u, v) => danger.get(u.id)! - danger.get(v.id)! || dist(a, u) - dist(a, v))
        } else {
          // A nearer crab reef may involve a long swim in the middle of a storm.
          // Use a salt pan on land when available, then compare distances.
          const wet = (kind: string) => Number(id === 'seaSalt' && !!nodes[kind].marine)
          targets.sort((u, v) => wet(u.kind) - wet(v.kind) || dist(a, u) - dist(a, v))
        }
        const site = targets[0]
        if (!site) {
          await rest(4)
          continue
        }
        if (id === 'seaSalt') console.log('取盐', nodes[site.kind].name, site.id)
        const tool = nodes[site.kind].tool
        if (tool && !a.tools[tool]) {
          await craft(tool)
          continue
        }
        await visit(site.id)
        await makeSpace(p, site.id, resources)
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
    await campPanel(p, 'build', camp)
    await click(`choose:${id}`)
    await click(`build:${id}`)
    await click('confirmBuild')
    count++
  }
  // A supply run between the bridge and the cave can use up every
  // bandage. Treat injuries and sleep before entering the next fight.
  async function recoverBeforeTrip() {
    await p.clear()
    await fight()
    await care()
    for (let night = 0; night < 2; night++) {
      const a = await character()
      if (a.stats.hp >= 79 && a.stats.tired < 69 && a.stats.wound < 17) break
      if (a.stats.wound >= 17 && !a.bag.wrap && a.bag.vine && a.bag.herb) {
        await craft('wrap')
        await care()
      }
      await rest(8)
    }
  }
  async function gate(i: number) {
    await need(gateCosts[i])
    const start = performance.now()
    await visit(`lock${i}`)
    const atDoor = performance.now()
    await click(`gate:${i}`)
    expect((await world()).gates[i]).toBe(true)
    console.log(
      '关口计时',
      JSON.stringify({
        i,
        visitMs: Math.round(atDoor - start),
        openMs: Math.round(performance.now() - atDoor),
      }),
    )
    await report(`门 ${i}`)
  }
  async function shed(voyage = false) {
    await camp()
    const w = await world()
    for (const [id, n] of Object.entries(w.player.bag)) {
      const keep = voyage
        ? id === 'ammo'
          ? 24
          : ['plank', 'piece', 'lens', 'ration'].includes(id)
            ? 4
            : 3
        : 3
      if (voyage ? n <= keep : !nodes[id] || n <= 4) continue
      await p.press('Tab')
      await click(`choose:${id}`)
      for (let i = keep; i < n; i++) {
        await click(`drop:${id}`)
        await click('accept')
      }
      await p.clear()
    }
  }
  async function sail(id: number) {
    await p.clear()
    await fight()
    await p.press('g')
    if (id) await click(`inspect:${id}`)
    await click(`sail:${id}`)
    await page.waitForFunction(
      (to) => {
        const state = window.tide.expedition()
        return state.chart === to && !state.crossing && window.tide.state().playing
      },
      id,
      { timeout: slowHost ? 60000 : 11000 },
    )
    count++
  }
  async function prepare(id: string, limit = 1) {
    const w = await world()
    if (!w.player.tools[id]) {
      await craft(id)
      return
    }
    if (w.player.tools[id] < limit) {
      await need(repairCost(id))
      await camp()
      // Collecting repair materials can trigger another fight or an hourly wear tick.
      if (!(await character()).tools[id]) {
        await craft(id)
        return
      }
      await bagUse('repair', id)
    }
  }
  async function expeditions() {
    const path = charts.filter(
      (c) =>
        c.sector === '探路' ||
        c.sector === (route === 'boat' ? '远航' : '呼救') ||
        (c.sector === '支线' && (c.id !== 18 ? route === 'boat' : route === 'signal')),
    )
    for (const c of path) {
      expect(unlocked(await world(), c.id)).toBe(true)
      await recoverBeforeTrip()
      await shed(true)
      await prepare('axe')
      await prepare('bow', 19)
      const pack = packingList(await world(), c)
      for (const id of pack.gear) await prepare(id)
      const tools = (await character()).tools
      for (const k of ['coat', 'lamp']) if (tools[k]) await prepare(k, 6)
      // A bandage stops bleeding, but does nothing for prolonged sulphur
      // exposure. Pack medicine before the crossing, even if the route has a
      // later cache. Gather and cook it using normal UI and time costs.
      if (c.risk === '硫雾') {
        await need({ broth: 1 })
        const stock = (await character()).bag
        expect(amount(stock, 'broth')).toBeGreaterThan(0)
        console.log('硫雾前备药', c.name, amount(stock, 'broth'))
      }
      // The sea gate has two approaches before the final warden. Sail with a
      // crafted bracer, plus enough arrows and dressings for all three fights.
      if (c.id === 10) {
        await prepare('shield', 16)
        await need({ wrap: 4, ammo: 21, broth: 1 })
      }
      await need({ roast: 3, water: 2, wrap: 2, ammo: 16 })
      await need(pack.goods)
      if (!(await character()).tools.bow) await prepare('bow')
      await need(pack.goods)
      const stats = (await character()).stats
      if (stats.tired > 38 || stats.hp < 84) await rest(8)
      if ((await character()).stats.hp < 70) await recoverBeforeTrip()
      await care()
      const player = await character()
      if ((player.stats.food < 66 || player.stats.temp < 36) && player.bag.roast) await eat('roast')
      await camp()
      if (c.id === 10) {
        const brace = (await character()).tools.shield
        expect(brace).toBeGreaterThan(0)
        console.log('护臂耐久', c.name, '起航', brace)
      }
      await report(`起航 ${c.name}`)
      await sail(c.id)
      for (const [j, job] of c.jobs.entries()) {
        await fight()
        await care()
        const a = await character()
        if (a.stats.temp < 35.8 && a.bag.roast) await eat('roast')
        const id = goalId(j)
        await visit(id)
        await click(`survey:${id}${job.test ? `:${job.test.answer}` : ''}`)
        count++
        expect((await world()).atlas.steps[c.id]).toBe(j + 1)
      }
      await p.menu('landfall')
      expect(cleared(await world(), c.id)).toBe(true)
      if (c.id === 1 && route === 'boat') await p.snap('31-first-isle')
      await visit(cacheId)
      await click(`survey:${cacheId}`)
      count++
      expect(explored(await world(), c.id)).toBe(100)
      await report(`完成 ${c.name}`)
      if (c.id === 10) console.log('护臂耐久', c.name, '完成', (await character()).tools.shield ?? 0)
      await sail(0)
      if ((await character()).stats.hp < 80) await rest()
      await care()
    }
    const w = await world()
    expect(path.every((c) => explored(w, c.id) === 100)).toBe(true)
  }
  try {
    const seed = route === 'boat' ? 842719 : 472046
    // Use the exposed reduced-motion setting for the repeated scouting loops.
    await click('settings')
    await page.locator('select[data-field=quality]').selectOption('medium')
    const reduced = page.locator('label:has(input[data-toggle=reduced])')
    if (p instanceof PhonePilot) await reduced.tap()
    else await reduced.click()
    await p.clear()
    await p.newGame('survival', seed)
    await p.tutorial()
    if (p instanceof PhonePilot) {
      // Take a few steps at the safe campsite before relying on map routes.
      const start = await character()
      await p.press('s')
      expect(dist(start, await character())).toBeGreaterThan(0)
    }
    await p.press('j')
    await click(`track:${route}`)
    await p.clear()
    await craft('roast')
    await construct('bed')
    await craft('spear')
    await craft('pack')
    await report('出营')
    await gate(0)
    await recoverBeforeTrip()
    await craft('roast')
    await craft('water')
    // Stock medical supplies, cordage and ammunition on the near shore.
    // The first trip across the bridge can supply both ingredients for a bow.
    await need({ wrap: 3, vine: 4, ammo: 16 })
    await recoverBeforeTrip()
    await report('入林前')
    await craft('bow')
    await recoverBeforeTrip()
    await report('初制猎弓')
    if (route === 'boat') {
      await expeditions()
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
      await need({ ammo: 16 })
      await need(builds.bench.upgrade!)
      await visit('camp-bench')
      await click('upgrade:camp-bench')
      await p.clear()
      await recoverBeforeTrip()
      await need({ wrap: 2, ammo: 14 })
      await gate(1)
      await recoverBeforeTrip()
      await report('进洞前')
      await visit('obelisk')
      await click('read:obelisk')
      await p.snap('17-cave')
      await craft('coat')
      await expeditions()
      // The last journey can exhaust arrows and the bow. Prepare for both the
      // stingers in the cave and the keeper, including after the ore run.
      await prepare('bow', 21)
      await need({ ammo: 20, wrap: 3, water: 2, roast: 2 })
      if ((await character()).stats.hp < 85) await rest(8)
      await recoverBeforeTrip()
      await gate(2)
      await need(beaconCost)
      await need(chargeCost)
      await prepare('bow', 14)
      await need({ ammo: 12, wrap: 2 })
      const beforeSummit = (await character()).stats
      if (beforeSummit.tired > 52 || beforeSummit.hp < 80) await rest(8)
      await care()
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
    // A navigation or closed tab may have removed the world itself. Keep the
    // first exception even if gathering extra context is no longer possible.
    try {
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
        w.journal.slice(0, 12),
      )
      console.log(
        '面板',
        await page.locator('#dialogs').innerText(),
        '消息',
        await page.locator('#notice').innerText(),
      )
    } catch {
      console.log('中断时无法读取现场，保留最初的失败信息')
    }
    throw error
  }
}
const touch = process.env.TIDE_PHONE === '1'
test.use({
  trace: 'off',
  ...(touch
    ? { viewport: { width: 393, height: 681 }, deviceScaleFactor: 2.75, hasTouch: true, isMobile: true }
    : {}),
})
test.describe('从零开始的远航', () => {
  for (const route of ['signal', 'boat'] as const) {
    test(`只用页面操作达成 ${route}`, async ({ pilot }) => {
      test.setTimeout(slowHost ? 10800000 : touch ? 3300000 : 2200000)
      if (!touch) return voyage(pilot, route)
      const phone = new PhonePilot(pilot.page)
      const verifyInput = await phone.instrument()
      await voyage(phone, route)
      await verifyInput()
    })
  }
})
