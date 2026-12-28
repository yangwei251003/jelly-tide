import { createServer } from 'vite'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const vite = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
})
try {
  const get = (name) => vite.ssrLoadModule(`/src/${name}.ts`)
  const { makeWorld, findBy } = await get('game/state')
  const { Game } = await get('game/game')
  const { dist } = await get('core/math')
  const { tune } = await get('data/world')
  const { pass } = await get('game/navigation')
  // Deterministic regression for a bow fight at the cave end of a repaired bridge.
  // Repeated controls retain the same timing grid as the original investigation.
  const { threat } = await get('game/actions')
  const { regionAt } = await get('data/regions')
  const base = makeWorld('survival', 472046)
  base.gates = [true, true, false]
  base.lesson = 5
  base.weather = 1
  base.clock = 2009
  const p = base.player
  Object.assign(p, { x: 11.635, z: 0.85, weapon: 'bow', armed: 'bow' })
  Object.assign(p.tools, { axe: 11, spear: 28, pack: 1, pick: 22, lamp: 32, bow: 42 })
  p.bag.ammo = 16
  function drive(backLag, pressTime = 2, abort = 'back', trace = !!process.env.TIDE_TRACE) {
    const w = structuredClone(base),
      p = w.player,
      g = new Game(w),
      e = w.enemies.find((x) => x.id === 'puff1')
    const target = findBy(w, 'obelisk')
    let did = 0,
      tick = 0,
      returns = 0,
      hit = 0
    const track = []
    const mark = (key) => {
      if (!trace) return
      track.push(
        [
          tick,
          key,
          p.z.toFixed(2),
          regionAt(p),
          e.intent,
          e.hp,
          p.bag.ammo,
          p.stats.hp,
          g.path.length,
        ].join('/'),
      )
    }
    const run = (n) => {
      for (let i = 0; i < n; i++) {
        const before = e.intent,
          health = e.hp
        g.tick()
        tick++
        if (e.hp < health) hit++
        if (e.intent !== before && e.intent === 'return') {
          returns++
          mark('return')
        }
        if (e.intent === 'idle' && health !== e.hp) mark('reset')
      }
    }
    for (let i = 0; i < 10; i++) {
      if (i && threat(w)) {
        run(pressTime)
        for (let j = 0; threat(w) && j < 600; j++) {
          const en = w.enemies
            .filter((a) => a.hp && !['idle', 'return'].includes(a.intent))
            .sort((a, b) => dist(p, a) - dist(p, b))[0]
          if (en) {
            if (g.path.length && abort === 'back') {
              g.direction.z = 1
              run(backLag)
              g.direction.z = 0
              mark('back')
            }
            if (g.path.length && abort === 'stop') g.stop()
            if (!p.cool && !p.attack && p.bag.ammo) {
              const r = g.act({ cmd: 'attack' })
              if (r.ok) did++
              mark('shot')
            }
          }
          run(4)
        }
      }
      if (dist(p, target) <= tune.reach) break
      if (!g.walkTo(target, 'obelisk').ok) throw Error('blocked')
      for (let j = 0; j < 450 && !threat(w) && g.path.length; j++) run(1)
      mark('step')
    }
    const res = {
      abort,
      backLag,
      pressTime,
      returns,
      hit,
      did,
      hp: p.stats.hp,
      d: +dist(p, target).toFixed(2),
      reached: dist(p, target) <= tune.reach && w.rescueCount === 0,
    }
    if (trace) console.log(track.slice(0, 24).join(' '))
    return res
  }
  assert(pass(base, p))
  const rows = []
  const tests = ['back', 'stop', 'attack']
  for (const abort of tests)
    for (const pressTime of [1, 2, 4, 7, 10, 14, 20])
      for (const backLag of [2, 4, 6, 8, 12, 16]) rows.push(drive(backLag, pressTime, abort))
  for (const key of tests) {
    const selected = rows.filter((row) => row.abort === key)
    console.log(
      key,
      selected.filter((r) => r.reached).length,
      '/',
      selected.length,
      'reached, max arrows',
      Math.max(...selected.map((r) => r.did)),
      'max retreats',
      Math.max(...selected.map((r) => r.returns)),
    )
  }
  await writeFile(process.env.TIDE_CROSSFIRE ?? 'docs/crossfire.json', `${JSON.stringify(rows, null, 2)}\n`)
  assert.equal(rows.length, 126)
  assert.deepEqual(
    rows.filter((r) => !r.reached || r.returns || r.hit === 0 || r.hp <= 0 || r.did > 4),
    [],
  )
} finally {
  await vite.close()
}
