import { cacheId } from '../data/charts'
import { add, bagText, canPay, missing, vitals, type Stat, type Use } from '../data/catalog'
import { posts } from '../data/tideposts'
import { tune } from '../data/world'
import { threat } from './actions'
import { type Send, noop, yes, no } from './events'
import { day, exploring, log, near, type World } from './state'
import { advance, applyState } from './time'
import { award, missionAt } from './voyage'

export type PostAction = 'repair' | 'strip' | 'visit' | 'reset'
export const thisPost = (w: World) => posts[w.atlas.current - 1]
export const studied = (w: World) => w.passage.diving.finds.includes(w.atlas.current * 3 + 2)
export const postTime = (w: World, choice: PostAction) =>
  w.mode === 'creative' ? 0 : choice === 'visit' ? 3 : choice === 'repair' ? (studied(w) ? 9 : 18) : 7
export function dueStores(w: World, id: number) {
  const stamp = w.passage.posts[id]
  return w.mode === 'survival' && stamp > 0 && stamp < day(w)
}
export function postLabel(w: World, id = w.atlas.current) {
  if (!id || !w.atlas.found.includes(id)) return ''
  const value = w.passage.posts[id]
  return value === 0
    ? '待抉择'
    : value < 0
      ? '已拆取'
      : w.mode === 'creative'
        ? '已修复'
        : dueStores(w, id)
          ? '可补给'
          : '今日已领'
}
export function relief(use: Use) {
  return (Object.keys(use) as Stat[])
    .map((key) => {
      const n = use[key]!
      return vitals[key] + (n > 0 ? '+' : '') + n + (key === 'temp' ? '℃' : '')
    })
    .join(' · ')
}
export function postQuestion(w: World, choice: PostAction) {
  const p = thisPost(w)
  const repair = choice === 'repair'
  const effect = repair
    ? `立刻领取，以后每天可回这里补给一次。将无法拆取。`
    : '只取这一次，之后无法修复或在此补给。'
  if (w.mode === 'creative') return '在创造航志中留下这次选择，随时可以复原。'
  const cost = repair ? `，消耗${bagText(p.cost)}` : ''
  return `用时 ${postTime(w, choice)} 分钟${cost}。获得${bagText(repair ? p.stores : p.salvage)}。${effect}`
}
export function postIssue(w: World, choice: PostAction) {
  const id = w.atlas.current,
    p = thisPost(w),
    value = w.passage.posts[id]
  if (!exploring(w) || w.ending || !p || !w.atlas.found.includes(id)) return '先找到并读完当地的记录'
  const o = missionAt(w, cacheId)
  if (!o || !near(w, o, tune.reach + 0.001)) return '请先回到记录旁'
  const free = w.mode === 'creative'
  if (choice === 'reset') return free && value !== 0 ? '' : '这里无法复原'
  if (!free && threat(w)) return '先脱离战斗'
  if (choice === 'visit') {
    if (free || value < 1) return '这里没有补给'
    return value >= day(w) ? '今天已经领过，明天再来' : ''
  }
  if (choice !== 'strip' && choice !== 'repair') return '无法这样处理'
  if (value !== 0) return '已经做过选择'
  if (choice === 'repair' && !free && !canPay(w.player.bag, p.cost))
    return `缺少 ${missing(w.player.bag, p.cost)}`
  return ''
}
export function resolvePost(w: World, choice: PostAction, send: Send = noop) {
  const why = postIssue(w, choice)
  if (why) return no(why)
  const id = w.atlas.current,
    p = thisPost(w),
    free = w.mode === 'creative'
  const take = choice === 'strip',
    repair = choice === 'repair',
    reset = choice === 'reset'
  const minutes = postTime(w, choice)
  // Keep the choice and cost uncommitted when the elapsed time causes a rescue.
  if (!free && !advance(w, minutes, '调查', send)) return no('行动中断，未消耗材料')
  if (!free && repair) add(w.player.bag, p.cost, -1)
  w.passage.posts[id] = reset ? 0 : take ? -1 : day(w)
  if (!reset && !take && !free) {
    const use = { ...p.use }
    if (use.temp) use.temp = Math.max(0, Math.min(use.temp, 37 - w.player.stats.temp))
    applyState(w, use, p.name)
  }
  const action = repair ? '修复' : take ? '拆取' : reset ? '复原' : '补给'
  const result = reset ? '已复原' : award(w, take ? p.salvage : p.stores)
  const text = `${action + p.name} · ${result}`
  log(w, text)
  const o = missionAt(w, cacheId)!
  send({
    type: 'effect',
    at: { x: o.x, z: o.z },
    id: cacheId,
    cue: repair ? 'build' : take ? 'make' : 'pickup',
    text: action + p.name,
  })
  send({ type: 'change', what: 'hud' })
  send({ type: 'auto', why: action + p.name })
  return yes(text)
}
