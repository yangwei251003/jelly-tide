import { type Editor, adjustment, isBrush, toolNames, type Tool } from '../game/editor'
import { soils } from '../game/terrain'
import { type World, formatTime } from '../game/state'
import { assetName, builds, nodes, library, skyStyles, weatherNames } from '../data/world'
import { btn, round, range, notes, toggle, tabs, badge, heading } from './parts'
import { tile, icon, weatherIcon, escapeHtml } from './icons'
import type { MenuState } from './system'
const brushList: Tool[] = ['orbit', 'select', 'raise', 'lower', 'smooth', 'flatten', 'paint']
export const labels: Record<string, string> = {
  raise: '拖动抬高地形',
  lower: '拖动降低地形',
  smooth: '拖动柔化坡面',
  flatten: '按下取高度，再拖动整平',
  paint: '拖动涂抹地表',
  orbit: '拖动环绕 · 右键旋转 · 滚轮缩放',
  select: '点选物体以移动、旋转或复制',
  move: '选择新的落点',
  place: '点击空地摆放',
}
export function editorHud(e: Editor) {
  const w = e.w,
    h = w.editor
  const bad = w.objects.filter((o) => adjustment(w, o))
  return `<div class="edit-head">
  <div class="glass world-name">${icon('island', 27)}<b>${escapeHtml(w.name)}</b>${badge('创造')}</div>
  <div class="glass history">
   ${round('undo', 'undo', '撤销', 'tiny', h.undo.length ? '' : 'disabled')}
   ${round('redo', 'redo', '重做', 'tiny', h.redo.length ? '' : 'disabled')}
  </div>
 </div>
 <div class="top-world">
   ${btn('world', formatTime(h.time), weatherIcon[w.weather], 'weather glass', '', '时间与天气')}
   ${round('photo', 'camera', '拍照模式')}
   ${round('save', 'save', '保存地图')}
   ${round('pause', 'pause', '暂停游戏')}
 </div>
 <div class="edit-tools glass">
   ${brushList.map((k) => btn(`tool:${k}`, toolNames[k], k, `tool ${e.tool === k ? 'selected' : ''}`, `aria-pressed="${e.tool === k}"`)).join('')}
   <i></i>${btn('catalog', '资产库', 'plus', `tool wide-tool ${e.tool === 'place' ? 'selected' : ''}`)}
 </div>
 <div class="edit-aside">
  ${toolCard(e)}
  ${bad.length ? btn('fix', `整理 · ${bad.length}`, 'warning', 'fix small') : ''}
 </div>
 <div class="edit-note" id="location">${labels[e.tool]}</div>
 <div class="cam-tools glass">${round('center', 'island', '全岛视角', 'tiny')}${round('in', 'plus', '放大', 'tiny')}${round('out', 'minus', '缩小', 'tiny')}
  ${round('flightUp', 'raise', '升高镜头', 'tiny')}${round('flightDown', 'lower', '降低镜头', 'tiny')}
 </div>`
}
export function toolCard(e: Editor) {
  const b = isBrush(e.tool)
  const pick = e.current
  if (b)
    return `<section class="glass editor-panel">
  <div class="between"><h3>${icon(e.tool, 20)}${toolNames[e.tool]}</h3>${round('cancelTool', 'close', '收起工具', 'tiny')}</div>
  ${range('半径', 'size', e.size, 0.7, 5, 0.1)}
  ${e.tool === 'paint' ? `<div class="soils">${soils.map((name, i) => btn(`soil:${i}`, name, '', `soil s${i}${e.soil === i ? ' chosen' : ''}`)).join('')}</div>` : range('强度', 'strength', e.strength, 0.05, 1, 0.05, '%', 100)}
  ${range('海面', 'sea', e.w.ground.sea, -1.8, 2.6, 0.05)}
 </section>`
  if (!pick && e.tool !== 'place') return ''
  const id = pick?.kind ?? e.asset
  return `<section class="glass editor-panel">
   <div class="between"><h3>${tile(id, 19)}${assetName(id)}</h3>${round('cancelTool', 'close', '取消选择', 'tiny')}</div>
   <div class="object-edit">${btn('rotate', '旋转', 'rotate', 'small')}${round('shrink', 'minus', '缩小物体', 'tiny')}<span>${Math.round(e.scale * 100)}%</span>${round('grow', 'plus', '放大物体', 'tiny')}</div>
   ${e.tool === 'select' ? `<div class="object-edit">${btn('moveObject', '移动', 'move', 'small')}${btn('duplicate', '复制', 'copy', 'small')}${round('deleteObject', 'trash', '删除物体', 'tiny')}</div>` : btn('cancelTool', `取消${toolNames[e.tool]}`, 'close', 'small')}
 </section>`
}
const libraryCategories = ['全部', '建筑', '植被', '矿石', '装饰', '岛灵']
function group(id: string) {
  if (['tuan', 'sprig', 'pearl', 'ruan', 'shoal'].includes(id)) return 5
  if (builds[id] || ['hut', 'bridge', 'broken', 'lift', 'dock', 'arch', 'boat', 'signal'].includes(id))
    return 1
  if (['ore', 'stone', 'crystal', 'relic', 'rock', 'geode'].includes(id)) return 3
  if (['drift', 'shell', 'coral'].includes(id)) return 4
  if (nodes[id] || ['flowers', 'bush'].includes(id)) return 2
  return 4
}
export function catalogScreen(m: MenuState) {
  const list = library.filter((k) => !m.tab || group(k) === m.tab)
  return heading(
    '岛屿资产库',
    'box',
    `<div class="stack">${tabs('tab', libraryCategories, libraryCategories[m.tab])}
  <div class="catalog">${list.map((id) => `<button class="item-cell" data-act="asset:${id}">${tile(id, 32)}<strong>${assetName(id)}</strong></button>`).join('')}</div>${notes('可无限摆放。选中岛上的物体可以移动、旋转、缩放、复制或删除。')}</div>`,
    'wide-panel',
  )
}
export function lightingScreen(w: World) {
  const e = w.editor
  return heading(
    '时间与天气',
    'sun',
    `<div class="stack">
  <div class="between"><h3>光照时间</h3><b id="edit-time">${formatTime(e.time)}</b></div>
  ${range('时间', 'time', e.time, 0, 1439, 1, ' 分')}
  <div class="tabs">${['清晨', '正午', '黄昏', '夜晚'].map((v, i) => btn(`time:${i}`, v, '', 'small')).join('')}</div>
  <h3>天气</h3>
  <div class="tabs">${weatherNames.map((v, i) => btn(`weather:${i}`, v, weatherIcon[i], i === w.weather ? 'selected' : '')).join('')}</div>
  <h3>光照预设</h3>
  ${tabs('sky', skyStyles, skyStyles[e.sky])}
  ${range('海面高度', 'sea', w.ground.sea, -1.8, 2.6, 0.05)}
  ${toggle('岛灵自由活动', 'active', e.active)}
  ${btn('back', '回到岛屿', 'check', 'wide primary')}
 </div>`,
    'compact lighting',
  )
}
export function fixScreen(w: World) {
  const issues = w.objects.filter((o) => adjustment(w, o))
  return heading(
    '整理岛屿',
    'warning',
    `<div class="stack">${notes('地形改变后，物体会随地表升降。可定位到下方物体，移动至平地，或重新调整海面。')}
  ${issues.map((o) => btn(`locate:${o.id}`, `${assetName(o.kind)} · ${adjustment(w, o)}`, 'pin', 'soft')).join('') || notes('已检查全部物体。')}</div>`,
    'compact',
  )
}
export function builder(k: string, angle: number, error: string, cost: string) {
  return `<div class="builder glass"><div><h3>${tile(k, 21)}${assetName(k)} ${badge(`${Math.round((angle * 180) / Math.PI) % 360}°`)}</h3>
    <div id="site">${error || '点地面选址 · 此处可以建造'}</div><small>${cost}</small></div>
  <div class="row-actions">
   ${round('cancelBuild', 'close', '取消建造', 'tiny')}
   ${btn('rotate', '旋转', 'rotate', 'small')}
   ${btn('confirmBuild', '确认建造', 'check', 'primary', error ? 'disabled' : '')}
  </div></div>`
}
export function cameraMode() {
  return `<div class="photo-ui"><small>轻触画面可唤回按钮</small>${btn('exitPhoto', '返回', 'back', 'milk')}${btn('capture', '保存照片', 'camera', 'primary')}</div>`
}
