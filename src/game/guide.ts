import { dist } from '../core/math'
import { add, type Bag, itemName, recipes } from '../data/catalog'
import { charts, goalId } from '../data/charts'
import { gateCosts, nodes } from '../data/world'
import { collectPlan, room } from './actions'
import { type World, atCamp, findBy, level } from './state'
import { cleared } from './voyage'

export const guideLength = 8 + charts[1].jobs.length
export type Hint = {
  stage: number
  title: string
  text: string
  action: string
  target?: string
}
function hint(stage: number, title: string, text: string, action: string, target?: string): Hint {
  return { stage, title, text, action, target }
}

// Enough for a spear, repairs and the cable. Always use the *remaining*
// jobs and current inventory, including after a detour, save or shipwreck.
export function provisions(w: World) {
  const needed: Bag = {}
  if (!w.atlas.current) {
    if (!w.gates[0]) add(needed, gateCosts[0])
    if (!w.gates[0] && !w.player.tools.spear && level(w, 'bench'))
      add(needed, recipes.find((r) => r.out === 'spear')!.cost)
  }
  for (const j of charts[1].jobs.slice(w.atlas.steps[1])) if (j.cost) add(needed, j.cost)
  return needed
}
export function supplyHint(w: World, cost: Bag, stage: number) {
  for (const [key, n] of Object.entries(cost)) {
    const have = w.player.bag[key] ?? 0
    if (have >= n) continue
    const kind = key === 'wood' ? 'drift' : key
    const camp = findBy(w, `start-${key}`)
    const target =
      (camp?.stock ? camp : null) ??
      w.objects
        .filter((o) => o.kind === kind && o.stock > 0)
        .sort((a, b) => dist(w.player, a) - dist(w.player, b))[0]
    const title = `${itemName(key)} ${have}/${n}`
    if (!target)
      return hint(
        stage,
        title,
        w.atlas.current ? '回营补给后再来。' : '休息，等采集点再生。',
        w.atlas.current || !atCamp(w) ? 'camp' : 'rest',
      )
    if (!room(w, collectPlan(w, target).goods))
      return hint(stage, '行囊已满', '吃点东西或整理材料。', 'bag')
    return hint(stage, title, `点此去采${nodes[kind].name}。`, `travel:${target.id}`, target.id)
  }
}
export const canGuide = (w: World) => w.mode === 'survival' && !cleared(w, 1)
export function firstSail(w: World): Hint | undefined {
  if (!canGuide(w) || !w.passage.guide) return
  const next = w.atlas.steps[1]
  if (w.atlas.current === 1) {
    const stage = 9 + next
    const j = charts[1].jobs[next]
    const supply = j.cost && supplyHint(w, j.cost, stage)
    return (
      supply ??
      hint(
        stage,
        j.action,
        ['沿西岸走，点此找水尺。', '到北岸交一截木料。', '绕开蟹钳，点此去浮标。'][next],
        `travel:${goalId(next)}`,
        goalId(next),
      )
    )
  }
  if (!w.atlas.current) {
    if (w.lesson < 5) return
    const missing = supplyHint(w, provisions(w), !w.gates[0] ? 6 : 8)
    if (missing) return missing
    if (!w.gates[0]) {
      if (!w.player.tools.spear && level(w, 'bench')) {
        const bench = w.objects.find((o) => o.kind === 'bench')
        if (bench) return hint(6, '制石尖长矛', '点此到工作台，防身用。', `travel:${bench.id}`, bench.id)
      }
      return hint(7, '修漂木断桥', '点此去桥头，通往雨林。', 'travel:lock0', 'lock0')
    }
  }
  return hint(8, '去白沫浅湾', !w.atlas.current ? '点此选乘船或游泳。' : '点此选择航线。', 'inspect:1')
}
