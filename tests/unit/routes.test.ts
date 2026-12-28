import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { fileJSON } from '../../src/game/snapshots'
import { dist, type Point } from '../../src/core/math'
import { type Bag, amount, bagText, recipes, weaponStats } from '../../src/data/catalog'
import { tune, nodes, gateCosts, beaconCost, chargeCost, builds, boatSteps } from '../../src/data/world'
import { home } from '../../src/data/regions'
import { makeWorld, day, minute, findBy, atCamp, type Route } from '../../src/game/state'
import { Game, type Command } from '../../src/game/game'
import { findSite } from '../../src/game/navigation'
import { threat, load, room, collectPlan } from '../../src/game/actions'
import { charts, goalId } from '../../src/data/charts'
import { travel, cleared, unlocked, explored, packingList } from '../../src/game/voyage'
import { validate } from '../../src/game/save'

// A headless player. Only movement, attacks and normal player commands change the world.
function journey(route: Route, seed: number, difficulty: 0 | 1 | 2 = 1) {
  const w = makeWorld('survival', seed, 0, '', difficulty)
  let g = new Game(w)
  const p = w.player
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
    if ((s.wound > 16 || s.hp < 55) && p.bag.wrap) eat('wrap')
    if ((s.injury >= 14 || s.hp < 65) && p.bag.broth) eat('broth')
  }
  function fight() {
    for (let i = 0; i < 1800 && threat(w); i++) {
      if (g.alarm) act({ cmd: 'face' })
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
        // Make space using the same commands as a player, before removing
        // anything from the node. Never increase capacity or inject stock.
        const harvest = collectPlan(w, site).goods
        for (const key of ['fruit', 'water', 'tea', 'roast']) {
          if (room(w, harvest)) break
          if (amount(p.bag, key) > (bag[key] ?? 0)) eat(key)
        }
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
  function embark(id: number) {
    if (threat(w)) fight()
    const res = travel(w, id)
    if (!res.ok) throw new Error(`${res.message} ${summary()}`)
    g = new Game(w)
    validate(w)
    history.push(res.message)
  }
  function expeditions() {
    const path = charts.filter(
      (c) =>
        c.sector === '探路' ||
        c.sector === (route === 'boat' ? '远航' : '呼救') ||
        (c.sector === '支线' && (c.id !== 18 ? route === 'boat' : route === 'signal')),
    )
    for (const c of path) {
      expect(unlocked(w, c.id)).toBe(true)
      shed()
      for (const [id, n] of Object.entries(p.bag)) {
        const max = id === 'ammo' ? 24 : ['plank', 'piece', 'lens', 'ration'].includes(id) ? 4 : 3
        if (n > max) act({ cmd: 'transfer', to: 'drop', id, n: n - max })
      }
      if (!p.tools.axe) craft('axe')
      if (!p.tools.bow) craft('bow')
      if ((p.tools.bow ?? 0) < 14) {
        need({ hard: 1, vine: 1 })
        camp()
        act({ cmd: 'repair', id: 'bow' })
      }
      for (const id of packingList(w, c).gear) {
        if (!p.tools[id]) craft(id)
      }
      if (p.tools.coat && p.tools.coat < 6) {
        need({ cloth: 1, herb: 1 })
        camp()
        act({ cmd: 'repair', id: 'coat' })
      }
      if (p.tools.lamp && p.tools.lamp < 6) {
        need({ shell: 1, resin: 1 })
        camp()
        act({ cmd: 'repair', id: 'lamp' })
      }
      need({ roast: 3, water: 2, wrap: 2, ammo: 16 })
      need(packingList(w, c).goods)
      if (p.stats.tired > 38 || p.stats.hp < 84) rest(8)
      care()
      if (p.stats.food < 66 || p.stats.temp < 36) eat('roast')
      camp()
      embark(c.id)
      for (const [j, job] of c.jobs.entries()) {
        care()
        if (p.stats.temp < 35.8 && p.bag.roast) eat('roast')
        const id = goalId(j)
        visit(id)
        fight()
        visit(id)
        act({ cmd: 'survey', id, answer: job.test?.answer })
      }
      expect(cleared(w, c.id)).toBe(true)
      visit('field-note')
      fight()
      visit('field-note')
      act({ cmd: 'survey', id: 'field-note' })
      expect(explored(w, c.id)).toBe(100)
      embark(0)
      if (p.stats.hp < 80) rest()
      care()
    }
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
    expeditions()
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
    expeditions()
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
  // Optional portable checkpoints for the independent production UI reload test.
  if (process.env.TIDE_CHECKPOINTS === '1') {
    mkdirSync('.local/endings', { recursive: true })
    writeFileSync(`.local/endings/${route}.json`, fileJSON(w))
  }
  act({ cmd: 'continue' })
  expect(w.ending).toBe(null)
  expect(g.act({ cmd: route === 'boat' ? 'ship' : 'signal' }).ok).toBe(false)
  expect(w.book.endings).toEqual([route])
  expect(w.rescueCount).toBe(0)
  console.log(
    route,
    seed,
    '难度',
    difficulty,
    '第',
    day(w),
    '天，行动',
    history.length,
    '，剩余',
    bagText(p.bag),
    '遭遇首领',
    w.passage.frights.join(','),
  )
  if (process.env.TIDE_MATRIX) {
    mkdirSync('.local/matrix', { recursive: true })
    writeFileSync(
      `.local/matrix/${difficulty}-${seed}-${route}.json`,
      JSON.stringify({
        difficulty,
        seed,
        route,
        day: day(w),
        clock: w.clock,
        commands: history.length,
        visited: w.atlas.visited,
        steps: w.atlas.steps,
        guardians: w.passage.frights,
        rescues: w.rescueCount,
        ending: w.book.endings,
        stats: p.stats,
      }),
    )
  }
}
it('从漂流新档一步步重建帆船并驶离', () => journey('boat', 842719), 120000)
it('从漂流新档逐步进入洞窟、高地，点亮信标', () => journey('signal', 472046), 120000)

if (process.env.TIDE_MATRIX) {
  const seeds = process.env.TIDE_MATRIX.split(',').map((n) => Number(n))
  for (const seed of seeds)
    for (const difficulty of [0, 1, 2] as const)
      for (const route of ['boat', 'signal'] as const) {
        it(
          `全程零昏迷 / ${seed} / ${difficulty} / ${route}`,
          () => journey(route, seed, difficulty),
          120000,
        )
      }
}
