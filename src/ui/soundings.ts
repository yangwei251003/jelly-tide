import { findIcon } from './relic'
import { charts } from '../data/charts'
import { itemName } from '../data/catalog'
import { gearNames, reefs, surveyCredits, upgradeCost, upgrades } from '../data/reefs'
import { actionTips, atDepth, bottom, diveCount, divingError, seen, Dive } from '../game/diving'
import { neighbours } from '../game/swimming'
import { unlocked, passageMinutes } from '../game/voyage'
import type { World } from '../game/state'
import { btn, heading, tabs } from './parts'
import { escapeHtml, icon, tile } from './icons'
import type { MenuState } from './system'

export function reefDoor(w: World) {
  const id = w.atlas.current
  return `<button class="reef-door dive-action" data-act="reef">
  ${tile('goggles', 34)}<span><b>近海浅潜</b><small>${reefs[id].name}</small></span><em>${diveCount(w, id)} / 3</em>${icon('next', 17)}</button>`
}

// The navigation slate and the in-world depth profile sample the same function.
export function traceDepth(w: World, mini = false) {
  const id = w.atlas.current,
    r = reefs[id],
    max = Math.max(...r.depths) + 1
  const W = 316,
    H = mini ? 70 : 123
  const px = (x: number) => +((x / r.span) * W).toFixed(2),
    py = (depth: number) => +(7 + ((H - 10) * depth) / max).toFixed(2)
  const contour = Array.from(
    { length: 161 },
    (_, i) => `${px((r.span * i) / 160)},${py(bottom(r, (r.span * i) / 160))}`,
  ).join(' ')
  const points = r.sites
    .map((site, n) => {
      const [x, y] = atDepth(r, site)
      return `<g class="reef-mark m${n} ${seen(w, id, n) ? 'surveyed' : ''}" transform="translate(${px(x)} ${py(y)})"><circle r="${mini ? 3.8 : 9}"/>${mini ? '' : `<text y="4" text-anchor="middle">${seen(w, id, n) ? '✓' : n + 1}</text>`}</g>`
    })
    .join('')
  return `<svg class="reef-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${r.name}，全长 ${r.span} 米，最深 ${max - 1} 米" xmlns="http://www.w3.org/2000/svg">
  <g class="sound-lines">${[0, 0.25, 0.5, 0.75, 1].map((u) => `<path d="M ${px(u * r.span)} 0 v ${H} M 0 ${py(u * max)} h ${W}"/>`).join('')}</g>
  <path class="shore-line" d="M0 7 h${W}" />
  ${r.streams.map(([x, y, rad, v]) => `<g class="map-eddy" transform="translate(${px(x)} ${py(y)}) scale(${Math.sign(v)} 1)"><ellipse rx="${px(rad)}" ry="${py(rad) - 7}"/><path d="M-6 0 h12 l-4 -3 M6 0 l-4 3"/></g>`).join('')}
  <polygon class="depth-ink" points="${contour} ${W},${H + 3} 0,${H + 3}"/>
  ${r.vents
    .map((m) => {
      const [x, y] = atDepth(r, m)
      return `<g class="map-air" transform="translate(${px(x)} ${py(y)})"><circle r="${mini ? 2 : 4}"/><circle cx="-2" cy="-7" r="1.6"/></g>`
    })
    .join('')}
  ${points}
  ${seen(w, id, 2) || !mini ? `<path fill="${w.passage.fairways.includes(id) ? '#90dcbb' : '#ffda8a'}" d="M${px(r.span - 1.36)} ${py(1.86)} l-4 -6 h8z"/>` : ''}
  ${mini ? '<circle class="reef-walker" r="4.2" cx="0" cy="0"/>' : '<circle cx="12" cy="8" r="3" fill="#fffce9"/>'}
  </svg>`
}
function equipment(w: World) {
  const kit = w.passage.diving,
    free = w.mode === 'creative',
    credit = surveyCredits(kit)
  return `<div class="reef-upgrades"><p>改装余额 <b>${free ? '无限' : `${credit} 点`}</b>　首次带回一处发现得 1 勘探点。</p>
  ${gearNames
    .map((name, i) => {
      const n = kit.kit[i],
        cost = upgradeCost(n)
      return `<div class="reef-gear">
      ${tile(['buoybelt', 'flippers', 'wetsuit'][i], 47)}
      <div><b>${name}　${'◆'.repeat(n)}${'◇'.repeat(3 - n)}</b><p>${upgrades[i]}</p></div>
      ${btn(`fit:${i}`, n === 3 ? '满级' : free ? '改装' : `${cost} 点`, n === 3 ? 'check' : free ? 'hammer' : 'gem', `small ${n !== 3 && (free || credit >= cost) ? 'primary' : 'soft'}`, n === 3 || (!free && credit < cost) ? 'disabled' : '')}
      </div>`
    })
    .join('')}
  <p>黄铜潜镜扩大搜索范围。长脚蹼、潜水衣和浮力腰带分别增强游速、保暖和潜息。使用中的装备上浮后消耗耐久。</p></div>`
}
function journal(w: World) {
  const entries = reefs
    .map((r, i) =>
      seen(w, i, 2)
        ? `<article><h3>${findIcon(i, 1, 31)}<span>${charts[i].name} · ${r.salvage}</span></h3><p>${r.memo}</p></article>`
        : '',
    )
    .filter(Boolean)
  return `<div class="reef-book"><h3>小满的海图　${entries.length} / ${reefs.length}</h3>
  <p>先打捞遗物，再找回藏在附近的防水札记。上浮后，文字会留在这里。</p>
  ${entries.length === reefs.length ? `<article class="reef-last"><h3>余页 · 归途</h3><p>把十九页油布迎着火光叠起来，针孔恰好连成一条环岛的航线。小满没有漏掉最后这一笔。她把它留给了后来的人。</p></article>` : ''}
  ${entries.join('')}</div>`
}
export function reefScreen(w: World, m: MenuState) {
  const id = w.atlas.current,
    c = charts[id],
    r = reefs[id],
    free = w.mode === 'creative'
  const d = new Dive(w),
    error = divingError(w)
  const active = neighbours(id).filter((i) => unlocked(w, i))
  const names = ['潜点', '改装', '札记']
  const summary = m.id
    ? `<div class="reef-result" role="status"><b>${escapeHtml(m.id)}</b>
    ${m.selected === 'note' ? `<p>${r.memo}</p>` : ''}</div>`
    : ''
  const survey = `<div class="reef-survey">
    ${summary}
    <div class="reef-caption"><b>${c.name} · ${r.name}</b><span>${diveCount(w, id)} / 3</span></div>
    <div class="reef-plate">
    <div class="reef-bearings"><span>${r.biome}　${r.span} 米</span><span>水深 ≤ ${Math.max(...r.depths)} 米</span></div>
    ${traceDepth(w)}
    <div class="reef-key"><span>○ 补气</span><span>➝ 涡流</span><span>● 发现</span></div>
    </div>
    <div class="reef-index">${[itemName(r.catchId), r.salvage, '防水札记'].map((name, n) => `<span class="${seen(w, id, n) ? 'done' : ''}">${findIcon(id, n)}${name}${seen(w, id, n) ? icon('check', 13) : ''}</span>`).join('')}</div>
    <p><b>${r.method}</b>　${actionTips[r.method]}完成后可拾取札记。</p>
    ${!free ? `<p class="reef-crop">${d.foodAgain ? '今日还能收集' : '今天已经收过'}${itemName(r.catchId)}，次日可再来。${id && !seen(w, id, 2) ? '找回本岛札记，修复遗址所需时间减半。' : ''}</p>` : ''}
    <p>拖摇杆、点水中目标或用方向键游动。点「游向」或按 G 可跟随目标一段，再点停止。靠近后按打捞或空格。上浮后结算。${free ? '创造模式无需换气。' : '逆流和深水更耗气。在水面或气泡处补气，耗尽会损失 12 点生命和本次收获。'}</p>
    ${!free && d.cold ? '<p class="reef-caution">水温偏低，穿潜水衣减缓降温。</p>' : ''}
    ${error ? `<p class="reef-caution">${error}</p>` : ''}
    ${
      active.length && seen(w, id, 2)
        ? `<div class="reef-continue"><h3>${d.mapped ? `顺潮航线 · ${r.name}` : '顺着海图继续'}</h3>
    <p>${d.mapped ? '与邻岛之间乘船可顺潮，双端都标记后更快。' : '游到潜区右上方的金色顺潮标并安全上浮，可缩短邻岛间的航程。'}</p>
    ${active.map((i) => btn(`inspect:${i}`, charts[i].name + (free ? '' : ` · ${i ? `${passageMinutes(w, i)} 分` : '返航'}`), 'boat', 'soft small')).join('')}</div>`
        : ''
    }
    </div>`
  const action =
    error === '请到水中或返回靠岸点'
      ? btn('returnDive', '前往靠岸点', 'pin', 'primary wide')
      : btn(
          'submerge',
          free ? '下潜 · 自由探索' : `下潜 · ${d.tank} 点潜息`,
          'wave',
          'primary wide',
          error ? 'disabled' : '',
        )
  return heading(
    '近海浅潜',
    'wave',
    `${tabs('tab', names, names[m.tab])}
    ${m.tab === 1 ? equipment(w) : m.tab === 2 ? journal(w) : survey}`,
    'reef-menu',
    true,
    `<footer>${m.tab === 0 ? action : btn('tab:0', '回到潜点', 'back', 'soft wide')}</footer>`,
  )
}
