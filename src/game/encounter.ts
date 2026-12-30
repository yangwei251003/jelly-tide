import { dist } from '../core/math'
import { enemies } from '../data/world'
import { learn, log, origin, type World } from './state'
import { resetPursuit } from './pursuit'
import type { Send } from './events'

export const titles: Record<number, string> = { 0: '铃塔守卫', 10: '鲸骨守卫', 15: '守夜者' }
// The journal persists across crossings, so resolve the local name at the
// instant of the encounter instead of substituting it when the log opens.
export function enemyName(w: World, kind: string) {
  const base = enemies[kind].name
  return kind === 'warden' ? (titles[w.atlas.current] ?? base) : base
}
export function alarmAt(w: World) {
  if (w.mode !== 'survival' || w.passage.frights.includes(w.atlas.current) || !titles[w.atlas.current])
    return false
  return w.enemies.some(
    (e) =>
      e.kind === 'warden' &&
      e.hp > 0 &&
      dist(e, w.player) < 8.97 &&
      !['idle', 'dead', 'return'].includes(e.intent),
  )
}
// The prompt is a transient interruption. Only a deliberate answer is
// persisted. Leaving freely costs some stamina but cannot kill the player
// or count as a victory, and resets a wounded guardian to full strength.
export function answer(w: World, fight: boolean, send: Send) {
  const p = w.player,
    name = enemyName(w, 'warden')
  learn(w.passage.frights, w.atlas.current)
  if (fight) {
    p.invuln = Math.max(p.invuln, 0.84)
    log(w, `迎战·${name}。等它出手，横向闪避。`, '战斗')
    return
  }
  const start = origin(w)
  Object.assign(p, start, { attack: 0, cool: 0, evadeCd: 0, dodge: 0, invuln: 3, facing: Math.PI })
  w.passage.wet = 0
  w.passage.stamina = Math.max(0, w.passage.stamina - 12)
  w.bolts = []
  for (const e of w.enemies) {
    if (e.hp <= 0 || e.raid) continue
    if (e.kind === 'warden') {
      e.hp = enemies[e.kind].hp
      e.pattern = 0
    }
    Object.assign(e, e.nest, { intent: 'idle', timer: 0 })
    resetPursuit(e)
  }
  const f = w.friends.find((f) => f.id === w.follower)
  if (f) Object.assign(f, { x: p.x + 0.76, z: p.z + 0.68 })
  const text = `撤回${w.atlas.current ? '靠岸点' : '营地'}，${name}仍守在原地。`
  log(w, text, '战斗')
  send({ type: 'notice', text })
  send({ type: 'auto', why: '脱离首领战' })
}
