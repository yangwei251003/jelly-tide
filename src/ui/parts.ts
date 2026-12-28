import { type Bag, amount, itemName, vitals, type Stat, type Use } from '../data/catalog'
import { icon, escapeHtml, tile } from './icons'
import type { World } from '../game/state'
import { collectPlan } from '../game/actions'
import { assetName, nodes, spirits } from '../data/world'

import { missionAt, missionTitle } from '../game/voyage'
export const statIcons: Record<Stat, string> = {
  hp: 'heart',
  food: 'food',
  water: 'drop',
  mind: 'mind',
  tired: 'fatigue',
  temp: 'temp',
  wound: 'bandage',
  injury: 'vial',
}
export function btn(act: string, label: string, ic = '', cls = '', extra = '', hint = '') {
  return `<button type="button" class="btn ${cls}" data-act="${act}" ${hint ? `aria-label="${escapeHtml(hint)}" title="${escapeHtml(hint)}"` : ''} ${extra}>${ic ? icon(ic) : ''}${label ? `<span>${label}</span>` : ''}</button>`
}
export const round = (act: string, ic: string, title: string, css = '', extra = '') =>
  btn(act, '', ic, `circle ${css}`, extra, title)
export const badge = (s: string, c = '') => `<span class="badge ${c}">${s}</span>`
export const line = (label: string, text: string) =>
  `<div class="line"><strong>${label}</strong><span>${text}</span></div>`
export const notes = (s: string) => `<p class="notes">${s}</p>`
export function costs(have: Bag, cost: Bag) {
  return `<div class="cost">${Object.entries(cost)
    .map(([k, n]) => {
      const count = amount(have, k)
      const text = `${tile(k, 17)}${itemName(k)} <b>${count}</b>/${n}`
      return count >= n
        ? `<span class="enough">${text}</span>`
        : `<button type="button" class="lack" data-act="source:${k}:${n}" aria-label="${itemName(k)}已有 ${count}，需要 ${n}，查看来源" title="查看来源">${text}${icon('next', 13)}</button>`
    })
    .join('')}</div>`
}
export function effects(use: Use) {
  return Object.entries(use)
    .map(([k, v]) => `${vitals[k as Stat]} ${v > 0 ? '+' : ''}${v}${k === 'temp' ? '℃' : ''}`)
    .join(' · ')
}
export function heading(title: string, ico: string, content: string, css = '', canExit = true, foot = '') {
  return `<div class="veil"><section role="dialog" aria-modal="true" aria-labelledby="panelTitle" class="panel ${css}">
   <header><h2 id="panelTitle">${icon(ico, 27)}${title}</h2>${canExit ? round('back', 'close', '关闭', 'tiny') : ''}</header>
   <div class="scroll">${content}</div>${foot}
 </section></div>`
}
export function tabs(action: string, options: string[], selected: string) {
  return `<div class="tabs">${options.map((s, i) => btn(`${action}:${i}`, s, '', s === selected ? 'selected' : '', `aria-pressed="${s === selected}"`)).join('')}</div>`
}
export const keycap = (s: string) => `<kbd>${s}</kbd>`
export function range(
  label: string,
  id: string,
  value: number,
  min: number,
  max: number,
  step: number,
  unit = '',
  factor = 1,
) {
  return `<label class="slider"><span>${label}</span><input aria-label="${label}" type="range" value="${value}" data-range="${id}" min="${min}" max="${max}" step="${step}"><output data-factor="${factor}" data-unit="${unit}">${Number((value * factor).toFixed(2))}${unit}</output></label>`
}
export function toggle(label: string, key: string, value: boolean) {
  return `<label class="toggle"><span>${label}</span><input type="checkbox" data-toggle="${key}" ${value ? 'checked' : ''}><b aria-hidden="true"></b></label>`
}
export function objectName(w: World, id: string) {
  if (missionAt(w, id)) return missionTitle(w, id)
  const obj = w.objects.find((o) => o.id === id)
  if (!obj) return spirits[id]?.name ?? ''
  const lock = id.startsWith('lock')
  if (lock) return ['漂木断桥', '雾锁岩门', '悬铃索桥'][Number(id.at(-1))]
  if (id === 'wreck') return w.boat === 4 ? '远洋帆船' : '修复帆船'
  if (id === 'camp-hut') return '休息小屋'
  if (id === 'camp-bell') return '营地风铃'
  if (id.startsWith('chime')) return ['新叶风铃', '浪花风铃', '星星风铃'][Number(id.at(-1)) - 1]
  return assetName(obj.kind)
}
export function interactName(w: World, id: string) {
  const a = w.objects.find((o) => o.id === id)
  if (a && nodes[a.kind]) {
    const q = collectPlan(w, a)
    return (a.stock ? '采集 ' : '查看 ') + assetName(a.kind) + (a.stock ? ` · ${q.time} 分钟` : '')
  }
  return objectName(w, id)
}
