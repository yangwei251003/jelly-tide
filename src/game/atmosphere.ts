import { clamp, dist, smooth } from '../core/math'
import { charts, site } from '../data/charts'
import { regionAt } from '../data/regions'
import { protectedAt, minute, type World } from './state'

// Both lighting and the audio mixer follow the same danger level. The
// inner camp and creative mode remain restful even on the darker maps.
export function tension(w: World) {
  if (w.mode === 'creative' || w.ending) return 0
  const c = charts[w.atlas.current],
    p = w.player,
    t = minute(w)
  const night = t < 347 || t > 1141
  const weak = clamp((45 - p.stats.hp) / 36)
  if (protectedAt(w, p) && !w.raid) return 0.24 * weak
  const zone = regionAt(p)
  let value = Math.max(weak * 0.89, w.weather === 3 ? 0.375 : 0, night ? 0.26 : 0)
  if (!c.id)
    value = Math.max(value, zone === 4 ? 0.66 : zone === 3 ? (night ? 0.62 : 0.34) : zone === 5 ? 0.52 : 0)
  else {
    const severe = ['黑潮', '硫雾'].includes(c.risk)
    if (severe) value = Math.max(value, 0.35)
    for (const [i, r] of c.danger) {
      const d = dist(p, site(c, i))
      value = Math.max(
        value,
        (1 - smooth(r * 0.58, r + 2.7, d)) * (severe ? 0.826 : c.risk === '晒滩' ? 0.31 : 0.545),
      )
    }
  }
  for (const e of w.enemies) {
    if (e.hp <= 0 || e.intent === 'return') continue
    const awake = e.intent !== 'idle'
    const boss = e.kind === 'warden'
    const level = boss ? (awake ? 1 : 0.8) : awake ? 0.89 : 0.37
    const distance = dist(p, e)
    value = Math.max(value, level * (1 - smooth(awake ? 6.84 : 3.5, boss ? 11.95 : 8.12, distance)))
  }
  return clamp(value)
}
