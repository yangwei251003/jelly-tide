import { type Point, point, dist, step, clamp, nextRandom } from '../core/math'
import { enemies, tune } from '../data/world'
import { weaponStats, add, bagText } from '../data/catalog'
import { regionAt } from '../data/regions'
import { type World, type Enemy, protectedAt, log, learn } from './state'
import { stepTo, segment } from './navigation'
import { room } from './actions'
import { applyState, rescue, wear, dark } from './time'
import { type Send, yes, no } from './events'

export function unit(a: Point, b: Point): Point {
  const d = dist(a, b) || 1
  return { x: (b.x - a.x) / d, z: (b.z - a.z) / d }
}
const around = (a: Point, d: Point, r: number) => point(a.x + d.x * r, a.z + d.z * r)
export const facing = (dir: Point) => Math.atan2(dir.x, dir.z)
export function forward(angle: number) {
  return point(Math.sin(angle), Math.cos(angle))
}
export function attack(w: World, send: Send, aim?: Point) {
  const p = w.player
  if (p.cool > 0 || p.dodge > 0 || p.attack > 0) return no('')
  if (p.weapon !== 'hand' && !p.tools[p.weapon]) p.weapon = 'hand'
  const k = p.weapon,
    g = weaponStats[k]
  if (k === 'bow' && !p.bag.ammo) return no('没有石箭，制作弹药或切换武器')
  let target: Point | undefined = aim
  if (!target) {
    const closest = w.enemies
      .filter((e) => e.hp > 0 && dist(e, p) < g.range + 1.05)
      .sort((a, b) => dist(a, p) - dist(b, p))[0]
    if (closest) target = closest
  }
  const dir = target && dist(target, p) > 0.01 ? unit(p, target) : forward(p.facing)
  if (k === 'bow' && w.mode === 'survival') add(p.bag, { ammo: 1 }, -1)
  p.facing = facing(dir)
  p.target = point(dir.x, dir.z)
  p.attack = g.windup
  p.cool = g.cd
  p.armed = k
  applyState(w, { tired: k === 'hand' ? 0.23 : 0.43 }, `${g.name}起手`)
  send({ type: 'effect', at: p, cue: 'swing', id: 'player' })
  return yes()
}
export function evade(w: World, d: Point, send: Send) {
  const p = w.player
  if (p.evadeCd > 0 || p.attack > 0) return no('')
  const v = Math.hypot(d.x, d.z) > 0.08 ? unit(point(0, 0), d) : forward(p.facing)
  p.evadeDir = v
  p.dodge = tune.dodgeTime
  p.evadeCd = tune.dodgeCooldown + Math.max(0, 48 - p.stats.mind) * 0.018
  p.invuln = 0.343 + clamp(p.stats.mind / 100) * 0.105
  applyState(w, { tired: 1.34 }, '闪避')
  send({ type: 'effect', at: p, id: 'player', cue: 'dash' })
  return yes()
}
function push(w: World, p: Point, dir: Point, k: number) {
  const count = Math.ceil(k / 0.126)
  for (let i = 0; i < count; i++) stepTo(w, p, (dir.x * k) / count, (dir.z * k) / count)
}
function strike(w: World, e: Enemy, damage: number, dir: Point, k: number, send: Send) {
  if (e.hp <= 0) return
  e.hp = Math.max(0, e.hp - damage)
  e.intent = e.hp ? 'hurt' : 'dead'
  e.timer = 0.265
  push(w, e, dir, k * (e.kind === 'warden' ? 0.31 : 1))
  const name = enemies[e.kind].name
  log(
    w,
    w.player.armed === 'bow'
      ? `石箭击中${name} · −${damage}`
      : `${weaponStats[w.player.armed].name}击中${name} · −${damage}`,
    '战斗',
  )
  send({ type: 'effect', at: e, id: e.id, cue: 'hit', text: `−${damage}`, from: w.player })
  if (e.hp === 0) {
    e.again = e.kind === 'warden' || e.raid ? 0 : w.clock + 660
    if (e.raid) w.raidWon = true
    const goods = enemies[e.kind].loot,
      ok = room(w, goods)
    if (ok) add(w.player.bag, goods)
    const text = `击退${name}${ok ? ` · ${bagText(goods)}` : ' · 背包已满'}`
    log(w, text, '战斗')
    send({ type: 'notice', text, cue: 'guard' })
    if (e.kind === 'warden') send({ type: 'auto', why: w.atlas.current ? '击败海岛守卫' : '铃塔安静下来' })
  }
}
function damage(w: World, e: Enemy, amount: number, send: Send) {
  const p = w.player
  if (w.mode === 'creative' || p.invuln > 0 || p.dodge > 0 || (!e.raid && protectedAt(w, p))) return
  const direction = unit(e, p)
  applyState(
    w,
    { hp: -amount, wound: Math.round(amount * 0.46), mind: -1.7 },
    `${enemies[e.kind].name}袭击`,
  )
  p.invuln = 0.72
  push(w, p, direction, e.kind === 'warden' ? 0.92 : 0.44)
  send({ type: 'effect', at: p, id: 'player', from: e, cue: 'hurt', text: `−${amount}` })
  rescue(w, send)
}
function shoot(
  w: World,
  source: Point,
  d: Point,
  foe: boolean,
  id: string,
  force: number,
  range: number,
  knock = 0,
) {
  const speed = foe ? 5.763 : 13.56
  w.bolts.push({
    ...around(source, d, 0.31),
    dx: d.x * speed,
    dz: d.z * speed,
    foe,
    owner: id,
    power: force,
    remaining: range - 0.31,
    push: knock,
  })
}
function resolveAttack(w: World, send: Send) {
  const p = w.player,
    k = p.armed,
    g = weaponStats[k]
  const bad = Math.max(0, 44 - p.stats.mind) / 165
  const miss = bad > 0 && nextRandom(w) < bad
  const dir = p.target
  if (k !== 'hand') wear(w, k, send)
  if (miss) {
    send({ type: 'notice', text: '精神不足，没能瞄准。喝点薄荷饮吧。' })
    return
  }
  if (k === 'bow') {
    shoot(w, p, dir, false, 'player', g.power, g.range, g.push)
    send({ type: 'effect', cue: 'arrow', at: p })
  } else {
    const inCone = w.enemies
      .filter((e) => {
        if (e.hp <= 0 || dist(p, e) > g.range || (!e.raid && protectedAt(w, p))) return false
        const d = unit(p, e)
        return d.x * dir.x + d.z * dir.z > (k === 'spear' ? 0.75 : 0.28)
      })
      .sort((a, b) => dist(a, p) - dist(b, p))
    if (inCone[0]) strike(w, inCone[0], g.power, dir, g.push, send)
    else send({ type: 'effect', at: around(p, dir, g.range * 0.65), cue: 'swing' })
  }
}
function fly(w: World, send: Send) {
  for (let i = w.bolts.length - 1; i >= 0; i--) {
    const b = w.bolts[i]
    if (!b) continue
    const old = { x: b.x, z: b.z },
      dir = unit(point(0, 0), point(b.dx, b.dz))
    const moved = Math.min(b.remaining, Math.hypot(b.dx, b.dz) * step)
    b.x += dir.x * moved
    b.z += dir.z * moved
    b.remaining -= moved
    if (b.foe) {
      if (segment(w.player, old, b).off <= 0.47) {
        const source = w.enemies.find((e) => e.id === b.owner)
        if (source) damage(w, source, b.power, send)
        b.remaining = 0
      }
    } else {
      const e = w.enemies.find((o) => o.hp > 0 && segment(o, old, b).off < 0.55)
      if (e) {
        strike(w, e, b.power, dir, b.push, send)
        b.remaining = 0
      }
    }
    if (b.remaining < 0.001 || Math.abs(b.x) > 27.9 || Math.abs(b.z) > 27.9) w.bolts.splice(i, 1)
  }
}
function walk(w: World, e: Enemy, v: Point, s: number) {
  if (!e.raid && protectedAt(w, around(e, v, s * step))) return false
  e.facing = facing(v)
  return stepTo(w, e, v.x * s * step, v.z * s * step)
}
function brain(w: World, e: Enemy, send: Send) {
  if (e.hp <= 0) return
  const p = w.player,
    data = enemies[e.kind],
    d = dist(e, p),
    v = unit(e, p)
  const elite = e.kind === 'warden',
    range = e.kind === 'puff',
    dash = e.kind === 'thorn'
  const wind = w.weather === 3 ? 1.15 : w.weather === 2 ? 0.89 : 1
  const afraid = elite && w.friends.some((f) => f.id === 'pearl' && f.bond >= 4)
  const notice = data.sight * (dark(w) ? 1.12 : 1) * wind
  const safe =
    !e.raid &&
    (protectedAt(w, p) ||
      dist(e, e.nest) > 7.75 ||
      (!w.atlas.current && regionAt(p) !== regionAt(e.nest) && Math.abs(p.z - e.nest.z) > 5))
  e.timer = Math.max(0, e.timer - step)
  if (e.intent === 'idle') {
    if (d > notice || safe) return
    learn(w.book.creatures, e.kind)
    e.intent = 'chase'
    send({ type: 'effect', at: e, cue: 'warn', id: e.id, text: '!' })
  }
  if (e.intent !== 'return' && (safe || d > notice + 3.47)) {
    e.intent = 'return'
    e.timer = 3.1
  }
  if (e.intent === 'return') {
    if (dist(e, e.nest) < 0.1 || e.timer <= 0) {
      e.x = e.nest.x
      e.z = e.nest.z
      e.intent = 'idle'
      e.hp = data.hp
    } else walk(w, e, unit(e, e.nest), 3.11)
    return
  }
  if (e.intent === 'hurt' || e.intent === 'rest') {
    if (e.timer <= 0) e.intent = 'chase'
    else if (range && d < 3.29) walk(w, e, { x: -v.x, z: -v.z }, data.speed)
    return
  }
  if (e.intent === 'rush') {
    const dir = forward(e.facing)
    if (d < 1.08) {
      damage(w, e, data.power, send)
      e.timer = 0
    }
    if (!e.timer || !walk(w, e, dir, 9.76)) {
      e.intent = 'rest'
      e.timer = data.pause
    }
    return
  }
  if (e.intent === 'aim') {
    if (e.timer > 0) return
    e.intent = 'rest'
    e.timer = (data.pause * (afraid ? 1.27 : 1)) / wind
    const dir = unit(e, e.aim)
    if (dash) {
      e.facing = facing(dir)
      e.timer = 0.463
      e.intent = 'rush'
    } else if (range || (elite && e.pattern % 2 === 0)) {
      for (const off of elite ? [-0.43, 0, 0.43] : [0])
        shoot(w, e, forward(facing(dir) + off), true, e.id, elite ? 16 : data.power, 7.48)
      send({ type: 'effect', at: e, id: e.id, cue: 'arrow' })
    } else if (d <= data.reach + 0.054 && (elite || dir.x * v.x + dir.z * v.z > 0.27))
      damage(w, e, data.power, send)
    return
  }
  const reach = elite && e.pattern % 2 === 1 ? 6.36 : data.reach
  if (d <= reach) {
    e.intent = 'aim'
    e.aim = point(p.x, p.z)
    e.facing = facing(v)
    e.timer = data.lead * (afraid ? 1.31 : 1)
    e.pattern++
    return
  }
  const angle = e.kind === 'crab' ? Math.sin(w.clock * 0.134 + w.fraction * 0.134 + e.id.length) * 0.61 : 0
  const dir = forward(facing(v) + angle)
  if (!walk(w, e, dir, data.speed * wind)) walk(w, e, point(dir.z, -dir.x), data.speed)
}
export function battleTick(w: World, send: Send) {
  const p = w.player
  p.invuln = Math.max(0, p.invuln - step)
  p.cool = Math.max(0, p.cool - step)
  p.evadeCd = Math.max(0, p.evadeCd - step)
  if (p.attack > 0) {
    p.attack = Math.max(0, p.attack - step)
    if (p.attack === 0) resolveAttack(w, send)
  }
  const before = w.rescueCount
  fly(w, send)
  if (before !== w.rescueCount) return
  for (const e of w.enemies) {
    brain(w, e, send)
    if (before !== w.rescueCount) break
  }
}
