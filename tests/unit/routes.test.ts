import { expect, it } from 'vitest'
import { dist, type Point } from '../../src/core/math'
import { type Bag, amount, bagText, recipes, weaponStats } from '../../src/data/catalog'
import { tune, nodes, gateCosts, beaconCost, chargeCost, builds, boatSteps } from '../../src/data/world'
import { home } from '../../src/data/regions'
import { makeWorld, day, minute, findBy, atCamp, type Route } from '../../src/game/state'
import { Game, type Command } from '../../src/game/game'
import { findSite } from '../../src/game/navigation'
import { threat, load } from '../../src/game/actions'
import { validate } from '../../src/game/save'

// A headless player. Only movement, attacks and normal player commands change the world.
function journey(route: Route, seed: number) {
  const w = makeWorld('survival', seed)
  const g = new Game(w),
    p = w.player
  const history: string[] = []
  const summary = () =>
    JSON.stringify({
      time: w.clock,
      area: [p.x, p.z],
      load: load(w),
      bag: p.bag,
      tools: p.tools,
      stats: p.stats,
      steps: history.slice(-8),
    })
  const act = (c: Command) => {
    const r = g.act(c)
    if (!r.ok) throw new Error(`${JSON.stringify(c)} · ${r.message} ${summary()}`)
    if (r.message) history.push(r.message)
    if (c.cmd !== 'attack') validate(w)
    g.flush()
  }
  const eat = (id: string) => act({ cmd: 'eat', id })
  const care = () => {
    const s = p.stats
    if (s.water < 44 && p.bag.water) eat('water')
    if ((s.food < 52 || s.water < 34) && p.bag.roast) eat('roast')
    if (s.food < 48 && p.bag.fruit) eat('fruit')
    if (s.water < 32 && p.bag.dew) eat('dew')
    if (s.wound > 16 && p.bag.wrap) eat('wrap')
  }
  function fight() {
    for (let i = 0; i < 1800 && threat(w); i++) {
      const enemy = w.enemies
        .filter((e) => !['return', 'idle', 'dead'].includes(e.intent))
        .sort((a, b) => dist(a, p) - dist(b, p))[0]
      if (enemy) {
        if (p.tools.bow && p.bag.ammo && p.weapon !== 'bow' && !p.attack) act({ cmd: 'equip', id: 'bow' })
        if ((!p.bag.ammo || !p.tools.bow) && p.tools.spear && p.weapon !== 'spear' && !p.attack)
          act({ cmd: 'equip', id: 'spear' })
        const range = weaponStats[p.weapon].range
        if (dist(p, enemy) > range - 0.3 && !g.path.length) g.walkTo(enemy, 'enemy')
        if (dist(p, enemy) < range - 0.12) {
          g.cancelPath()
          if (!p.dodge && !p.cool && !p.attack) act({ cmd: 'attack', target: enemy })
        }
      }
      g.tick()
      if (i % 30 === 0) care()
    }
    if (threat(w)) throw new Error(`战斗没有结束 ${summary()}`)
  }
  function go(pos: Point, id = '') {
    for (let tries = 0; tries < 7; tries++) {
      if (threat(w)) fight()
      if (dist(p, pos) < (id ? 2.1 : 0.53)) return
      const r = g.walkTo(pos, id)
      if (!r.ok) throw new Error(`寻路失败 ${id}${JSON.stringify(pos)} ${summary()}`)
      for (let i = 0; i < 1700 && g.path.length && !threat(w); i++) g.tick()
      if (w.rescueCount) throw new Error(`意外昏迷 ${summary()}`)
      g.flush()
    }
    throw new Error(`卡住 ${id} ${JSON.stringify(g.path.slice(0, 2))} ${summary()}`)
  }
  const visit = (id: string) => go(findBy(w, id)!, id)
  const camp = () => {
    if (!atCamp(w)) go(home)
  }
  function rest(n = 7) {
    camp()
    care()
    act({ cmd: 'sleep', hours: n })
    care()
  }
  function need(bag: Bag) {
    for (const [id, n] of Object.entries(bag)) {
      let attempts = 0
      while (amount(p.bag, id) < n) {
        if (++attempts > 16) throw new Error(`缺料 ${id} ${summary()}`)
        const recipe = recipes.find((r) => r.out === id)
        if (recipe) {
          craft(id)
          continue
        }
        const targets = w.objects
          .filter(
            (o) =>
              nodes[o.kind]?.yield[id] &&
              o.stock &&
              (o.z >= 0 || (w.gates[0] && o.x < 0) || (w.gates[1] && o.x > 0)),
          )
          .sort((a, b) => dist(a, p) - dist(b, p))
        const site = targets[0]
        if (!site) {
          rest()
          continue
        }
        const requirement = nodes[site.kind].tool
        if (requirement && !p.tools[requirement]) craft(requirement)
        if (p.stats.tired > 86) rest()
        if (p.stats.food < 28 || p.stats.water < 36) {
          care()
          if (!p.bag.roast && !p.bag.dew && id !== 'dew') {
            need({ dew: 4 })
            craft('roast')
            care()
          }
        }
        visit(site.id)
        fight()
        if (dist(site, p) > tune.reach) continue
        act({ cmd: 'collect', id: site.id })
      }
    }
  }
  function craft(id: string) {
    const r = recipes.find((r) => r.out === id)!
    need(r.cost)
    if (r.place !== '随身') camp()
    act({ cmd: 'craft', id })
  }
  function construct(kind: string) {
    need(builds[kind].cost)
    camp()
    const pos = findSite(w, kind)
    if (!pos) throw new Error(`缺地 ${kind}`)
    act({ cmd: 'build', kind, ...pos, angle: 0 })
  }
  function gate(n: number) {
    need(gateCosts[n])
    visit(`lock${n}`)
    act({ cmd: 'gate', index: n })
  }
  function shed() {
    camp()
    for (const [id, n] of Object.entries(p.bag))
      if (nodes[id] && n > 3) act({ cmd: 'transfer', to: 'drop', id, n: n - 3 })
  }
  craft('axe')
  if (w.lesson !== 3) throw new Error(`教学没有推进 ${w.lesson}`)
  craft('roast')
  construct('bed')
  rest(2)
  act({ cmd: 'journal' })
  expect(w.lesson).toBe(5)
  act({ cmd: 'track', route })
  craft('spear')
  craft('pack')
  gate(0)
  craft('roast')
  craft('water')
  craft('wrap')
  if (route === 'boat') {
    construct('slip')
    for (const task of boatSteps) {
      shed()
      need(task.cost)
      visit('wreck')
      act({ cmd: 'ship' })
      care()
    }
    for (let i = 0; i < 14 && (w.weather > 1 || minute(w) < 360 || minute(w) >= 1080); i++) rest(7)
    visit('wreck')
    act({ cmd: 'ship' })
  } else {
    craft('pick')
    craft('lamp')
    craft('bow')
    craft('ammo')
    craft('ammo')
    need(builds.bench.upgrade!)
    camp()
    act({ cmd: 'upgrade', id: 'camp-bench' })
    gate(1)
    visit('obelisk')
    act({ cmd: 'read', id: 'obelisk' })
    craft('coat')
    gate(2)
    need(beaconCost)
    need(chargeCost)
    // the costs do not share a resource at this stage
    if (p.stats.tired > 62) rest()
    visit('tower')
    act({ cmd: 'signal' })
    for (const id of ['chime2', 'chime3', 'chime1']) {
      visit(id)
      act({ cmd: 'ring', id })
    }
    visit('tower')
    act({ cmd: 'signal' })
    act({ cmd: 'signal' })
  }
  expect(w.ending).toBe(route)
  expect(w.book.endings).toEqual([route])
  act({ cmd: 'continue' })
  expect(w.ending).toBe(null)
  expect(g.act({ cmd: route === 'boat' ? 'ship' : 'signal' }).ok).toBe(false)
  expect(w.book.endings).toEqual([route])
  console.log(route, seed, '第', day(w), '天，行动', history.length, '，剩余', bagText(p.bag))
}
it('从漂流新档一步步重建帆船并驶离', () => journey('boat', 842719), 30000)
it('从漂流新档逐步进入洞窟、高地，点亮信标', () => journey('signal', 472046), 30000)
