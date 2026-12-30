import { bagText, type Bag } from '../data/catalog'
import type { World } from '../game/state'
import { postLabel, thisPost, studied, postTime, relief, postIssue } from '../game/tideposts'
import { btn, badge } from './parts'
import { tile } from './icons'

const tokens = (items: Bag) =>
  `<span class="post-items">${Object.keys(items)
    .map((name) => tile(name, 26))
    .join('')}${bagText(items)}</span>`

export function outpost(w: World) {
  const p = thisPost(w),
    mark = w.passage.posts[w.atlas.current],
    free = w.mode === 'creative'
  const issue = postIssue(w, 'repair'),
    strip = postIssue(w, 'strip'),
    visit = postIssue(w, 'visit')
  const label = (verb: string, k: 'repair' | 'strip' | 'visit') =>
    free ? verb : `${verb} · ${postTime(w, k)} 分钟`
  const shared = `<div class="between"><h3>${p.name}</h3>${badge(postLabel(w))}</div>`
  const healing = free
    ? ''
    : `<div class="post-heal">${relief(p.use)}${p.use.temp ? ' · 最高回暖至 37℃' : ''}</div>`
  const again =
    mark > 0 && !free
      ? `
    <div class="post-bounty">${tokens(p.stores)}${healing}</div>
    ${visit ? `<p>${visit}</p>` : btn('post:visit', label('领取今日补给', 'visit'), 'bag', 'primary wide')}`
      : ''
  if (mark !== 0)
    return `<section class="tidepost">${shared}<p>${mark > 0 ? p.restored : p.taken}</p>
    ${again}${free ? btn('post:reset', '复原遗址', 'undo', 'soft wide') : ''}</section>`
  return `<section class="tidepost">${shared}
    <p>${p.text}</p>
    <div class="post-choice">
      <h4>留作补给点</h4>
      ${free ? '' : `<div>需要 ${bagText(p.cost)} · ${studied(w) ? '读过海底札记，工时减半' : '找到本岛海底札记可省一半工时'}</div>`}
      <div class="post-bounty"><b>${free ? '生存 · 每天一次' : '每天一次'}</b>${tokens(p.stores)}${healing}</div>
      ${btn('post:repair', issue || label(free ? '修复' : '修复并领取', 'repair'), 'hammer', 'primary wide', issue ? 'disabled' : '')}
    </div>
    <div class="post-choice"><h4>带走材料</h4>
      <div class="post-bounty"><b>${free ? '生存 · 一次' : '仅此一次'}</b>${tokens(p.salvage)}</div>
      ${btn('post:strip', strip || label('拆取', 'strip'), 'bag', 'soft wide', strip ? 'disabled' : '')}
    </div>
    <p>${free ? '只记入创造航志。可以复原后再选。' : '两项只能选一项。也可以先离开，以后再决定。'}</p>
  </section>`
}
