import { clamp } from '../core/math'
import { enemies } from '../data/world'
import { tides } from '../data/journey'
import { rushMove } from '../data/fauna'
import type { Enemy, World } from './state'

// Combat and rendering share timing, hit widths and the locked heading. No
// retargeting while winding up, even if the player dodges behind the attacker.
export const impact = {
  rushSeconds: 0.463,
  rushSpeed: 9.76,
  rushRadius: 1.08,
  range: 7.48,
  boltSpeed: 5.763,
  boltRadius: 0.47,
  playerRadius: 0.55,
  fan: [-0.43, 0, 0.43],
  straight: [0],
  arcDot: 0.27,
  reachPad: 0.054,
} as const
export const scatter = (e: Enemy) => e.kind === 'warden' && e.pattern % 2 === 0
export const shot = (e: Enemy) => enemies[e.kind].move === 'throw' || scatter(e)
export function hesitant(w: World, e: Enemy) {
  return e.kind === 'warden' && w.friends.some((f) => f.id === 'pearl' && f.bond >= 4)
}
export function windup(w: World, e: Enemy) {
  return (enemies[e.kind].lead * (hesitant(w, e) ? 1.31 : 1)) / Math.sqrt(tides[w.passage.level].pace)
}
export function warning(w: World, e: Enemy) {
  const data = enemies[e.kind]
  const lead = windup(w, e)
  const progress = clamp(1 - e.timer / lead)
  if (shot(e) || rushMove(data.move)) {
    const far = shot(e)
    return {
      kind: 'line',
      progress,
      angles: scatter(e) ? impact.fan : impact.straight,
      radius: far ? impact.boltRadius : impact.rushRadius,
      length: far ? impact.range : impact.rushSpeed * tides[w.passage.level].pace * impact.rushSeconds,
      hint: scatter(e) ? '避开三道' : '侧闪',
    } as const
  }
  return {
    kind: 'arc',
    progress,
    radius: data.reach + impact.reachPad,
    half: data.move === 'sweep' ? Math.PI : Math.acos(impact.arcDot),
    hint: data.move === 'sweep' ? '退出红圈' : data.move === 'venom' ? '躲开毒牙' : '后退',
  } as const
}
