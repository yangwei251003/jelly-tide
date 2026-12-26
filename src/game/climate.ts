import { dist, type Point } from '../core/math'
import { charts, site, hazardHelp, type Hazard } from '../data/charts'
import { minute, type World } from './state'

export function hazardAt(w: World, p: Point = w.player): Hazard | undefined {
  const c = charts[w.atlas.current]
  for (const [i, r] of c.danger) if (dist(site(c, i), p) < r) return c.risk
}
export function riskStatus(w: World) {
  const h = hazardAt(w),
    { tools, stats: s } = w.player
  if (w.mode === 'creative') return h ? `${h} · 创造无伤` : ''
  if (s.hp < 32) return s.wound >= 10 ? '失血危险 · 使用绷带' : '生命垂危 · 用药或回营休养'
  if (s.water < 17) return '缺水 · 立即补水'
  if (s.food < 16) return '饥饿 · 先吃点东西'
  if (s.temp < 35) return '正在失温 · 热食或靠近营火'
  if (s.temp > 38.55) return '过热 · 饮用薄荷饮'
  if (s.wound >= 22) return '外伤加重 · 使用绷带'
  if (s.injury >= 16) return '内伤发作 · 服用药汤'
  if (h === '割礁' && tools.coat) return '割礁 · 防寒衣挡住了划伤'
  if (h === '黑潮' && tools.lamp) return '黑潮 · 提灯抵消了黑暗'
  if (h === '晒滩' && (minute(w) < 360 || minute(w) > 1140)) return '晒滩 · 夜间暂时降温'
  if (h) return `${h} · ${hazardHelp[h]}`
  if (s.tired > 81) return '疲劳过度 · 回营睡一觉'
  if (w.weather === 3) return '风暴 · 行走减慢，野兽更警觉'
  if (w.weather === 1) return '降雨降温 5°C · 留意体温'
  if (w.weather === 2) return tools.coat ? '寒潮 · 外衣保暖中' : '寒潮降温 13°C · 备好外衣和热食'
  if ((minute(w) < 345 || minute(w) >= 1160) && !tools.lamp) return '入夜 · 带灯防止视野受限'
  return ''
}
