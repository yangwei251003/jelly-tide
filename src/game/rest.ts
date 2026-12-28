import { home } from '../data/regions'
import { tune } from '../data/world'
import { atCamp, type World } from './state'
import { advance, condition } from './time'

export const sleepHours = [2, 4, 8, 12] as const
export type SleepOption = { hours: number; hp: number; collapse: boolean }

// One night on a copy. Simulate the same minute ticks as sleep, including
// changes in weather, food, clothing and injuries. Parked islands are not used.
export function sleepPlan(w: World) {
  if (w.mode !== 'survival' || !atCamp(w)) return
  const copy = structuredClone({ ...w, atlas: { ...w.atlas, maps: [] } })
  Object.assign(copy.player, home)
  const rate = condition(copy, true).rate
  let elapsed = 0
  let interrupted = false
  const options: SleepOption[] = []
  for (const hours of sleepHours) {
    if (!interrupted) {
      interrupted = !advance(copy, hours * 60 - elapsed, '休息')
      elapsed = copy.clock - w.clock
    }
    options.push({ hours, hp: interrupted ? 0 : copy.player.stats.hp, collapse: interrupted })
  }
  const atRisk = options.some((o) => o.collapse || o.hp < w.player.stats.hp - 0.05) || rate.hp < 0
  return { rate, options, atRisk, interruptedAfter: interrupted ? elapsed : null }
}

// Prefer remedies actually in the backpack. Opening a suggestion never
// consumes an item. A missing remedy opens its recipe and supply sources.
export function bedsideCare(w: World) {
  const { stats: s, bag } = w.player
  const entries: { reason: string; id: string; held: boolean }[] = []
  function offer(reason: string, options: string[], fallback = options[0]) {
    const held = options.find((id) => (bag[id] ?? 0) > 0)
    const id = held ?? fallback
    const same = entries.find((entry) => entry.id === id)
    if (same) same.reason += `、${reason}`
    else entries.push({ reason, id, held: !!held })
  }
  if (s.injury >= 16) offer('内伤发作', ['broth', 'tonic'])
  if (s.wound > tune.bleeding)
    offer('失血', s.wound > 42 ? ['dressing', 'wrap', 'salve'] : ['wrap', 'dressing', 'salve'], 'wrap')
  if (s.water < 29)
    offer(
      '缺水',
      s.temp < tune.cold
        ? ['roast', 'gingerTea', 'clamSoup', 'water', 'dew', 'honeyWater']
        : ['water', 'dew', 'citrusWater', 'honeyWater', 'roast', 'clamSoup'],
      'water',
    )
  if (s.food < 27)
    offer('饥饿', ['roast', 'stew', 'fruit', 'cereal', 'crabRice', 'trailMix', 'shrimpPorridge'])
  if (s.temp < tune.cold) offer('失温', ['roast', 'gingerTea', 'stew', 'forestSoup', 'clamSoup'])
  if (s.temp > tune.hot) offer('过热', ['tea', 'citrusWater'])
  return entries
}
