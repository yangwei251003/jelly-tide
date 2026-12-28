import { dist, smooth, type Point } from '../core/math'
import { tides } from '../data/journey'
import { immersion } from './navigation'
import { charts, site, hazardHelp, type Hazard } from '../data/charts'
import { minute, type World } from './state'

// Swimming is continuous even between game minutes. The status panel uses
// these same per-second rates for its estimate while treading water.
export function waterLoss(w: World, depth: number) {
  const stroke = smooth(0.02, 0.62, depth)
  const seaState = w.weather === 3 ? 1.38 : w.weather === 2 ? 1.24 : w.weather === 1 ? 1.11 : 1
  const tide = tides[w.passage.level]
  const exposure = (0.18 + 0.82 * stroke) * (w.player.tools.wetsuit ? 0.3 : 1) * seaState * tide.hazard
  return { stroke, seaState, cooling: 0.064 * exposure, fatigue: 0.227 * stroke * tide.effort }
}

export function hazardAt(w: World, p: Point = w.player): Hazard | undefined {
  const c = charts[w.atlas.current]
  for (const [i, r] of c.danger) if (dist(site(c, i), p) < r) return c.risk
}
export function riskStatus(w: World) {
  const h = hazardAt(w),
    { tools, stats: s } = w.player
  if (w.mode === 'creative') return h ? `${h} · 创造无伤` : ''
  if (s.hp < 32) return s.wound >= 10 ? '失血危险 · 使用绷带' : '生命垂危 · 用药或回营休养'
  const swimming = immersion(w) > 0.55
  if (swimming && w.passage.stamina <= 28) return '泳力将尽 · 尽快上岸'
  if (s.water < 17) return '缺水 · 立即补水'
  if (s.food < 16) return '饥饿 · 先吃点东西'
  if (s.temp < 35) return swimming ? '正在失温 · 先上岸取暖' : '正在失温 · 热食或靠近营火'
  if (s.temp > 38.55) return '过热 · 饮用薄荷饮'
  if (s.wound >= 22) return '外伤加重 · 使用绷带'
  if (s.injury >= 16) return '内伤发作 · 服用药汤'
  if (h === '硫雾' && tools.mask) return '硫雾 · 面罩已减轻八成内伤'
  if (h === '割礁' && tools.gaiters) return '割礁 · 防割靴护住了双脚'
  if (h === '泥沼' && tools.gaiters) return '泥沼 · 靴子减轻了负担'
  if (h === '割礁' && tools.coat) return '割礁 · 防寒衣挡住了划伤'
  if (h === '黑潮' && tools.lamp) return '黑潮 · 提灯抵消了黑暗'
  if (h === '晒滩' && (minute(w) < 360 || minute(w) > 1140)) return '晒滩 · 夜间暂时降温'
  if (h === '晒滩' && tools.hood) return '晒滩 · 斗笠遮阳，仍要补水'
  if (h) return `${h} · ${hazardHelp[h]}`
  if (s.tired > 81) return '疲劳过度 · 回营睡一觉'
  if (swimming && w.weather === 3) return '风暴 · 游泳更费体力'
  if (w.weather === 3) return '风暴 · 行走减慢，野兽更警觉'
  if (w.weather === 1) return '降雨降温 5°C · 留意体温'
  if (w.weather === 2) return tools.coat ? '寒潮 · 外衣保暖中' : '寒潮降温 13°C · 备好外衣和热食'
  if ((minute(w) < 345 || minute(w) >= 1160) && !tools.lamp) return '入夜 · 带灯防止视野受限'
  return ''
}
