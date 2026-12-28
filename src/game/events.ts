import type { Point } from '../core/math'
import type { Route } from './state'
export type Cue =
  | 'tap'
  | 'bubble'
  | 'splash'
  | 'pickup'
  | 'make'
  | 'sleep'
  | 'guard'
  | 'hurt'
  | 'hit'
  | 'dash'
  | 'swing'
  | 'arrow'
  | 'chime'
  | 'error'
  | 'wake'
  | 'save'
  | 'friend'
  | 'build'
  | 'warn'
export type Event =
  | { type: 'notice'; text: string; cue?: Cue }
  | { type: 'effect'; cue: Cue; at: Point; id?: string; text?: string; from?: Point }
  | { type: 'alarm' }
  | { type: 'auto'; why: string }
  | { type: 'scene'; id: string }
  | { type: 'finish'; route: Route }
  | { type: 'rescue'; text: string }
  | { type: 'change'; what: 'hud' | 'world' | 'book' | 'terrain' }
export type Send = (event: Event) => void
export const noop: Send = () => {}
export interface Result {
  ok: boolean
  message: string
}
export const yes = (message = ''): Result => ({ ok: true, message })
export const no = (message: string): Result => ({ ok: false, message })
