import { type Editor, brushes, adjustment, isBrush, toolNames, type Tool } from '../game/editor'
import { soils } from '../game/terrain'
import { type World, formatTime } from '../game/state'
import { assetName, builds, nodes, library, skyStyles, weatherNames } from '../data/world'
import { btn, round, range, notes, toggle, tabs, badge, heading } from './parts'
import { tile, icon, weatherIcon } from './icons'
import type { MenuState } from './system'
import { currentChart, explored } from '../game/voyage'
import { horizon } from './almanac'
import { touchDevice } from '../core/device'
const brushList: Tool[] = ['orbit', 'select', ...brushes]
export const labels: Record<string, string> = {
  raise: '拖动抬高地形',
  lower: '拖动降低地形',
  smooth: '拖动柔化坡面',
  flatten: '按下取高度，再拖动整平',
  paint: '拖动涂抹地表',
  drag: '拖动土层，连同纹理一起推移',
  channel: '划开水道，在两侧堆起堤岸',
  ridge: '顺着笔迹筑一道山脊',
  terrace: '将山坡切成等高台阶',
  stamp: '点按取样，再移到别处拓印',
  restore: '局部恢复这座岛的原始地貌',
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
  <button class="glass world-name" data-act="atlas" aria-label="群岛航图">${icon('compass', 24)}<b>${currentChart(w).name}</b><em>${explored(w, w.atlas.current)}%</em>${icon('next', 15)}</button>
  ${btn('toggleWalk', '无敌探索', 'play', 'ochre explore-toggle')}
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
 <div class="edit-tools glass"><div class="pencils">
   ${brushList.map((k) => btn(`tool:${k}`, toolNames[k], k, `tool ${e.tool === k ? 'selected' : ''}`, `aria-pressed="${e.tool === k}"`)).join('')}
   </div>${btn('brushMore', '', 'next', 'more-tools', '', '浏览更多工具')}${btn('catalog', '资产库', 'plus', `tool wide-tool ${e.tool === 'place' ? 'selected' : ''}`)}
 </div>
 <div class="edit-aside">
  ${toolCard(e)}
  ${bad.length ? btn('fix', `整理 · ${bad.length}`, 'warning', 'fix small') : ''}
 </div>
 <div class="edit-note" id="location">${e.tool === 'stamp' && e.stamp ? '已取样 · 点按或拖动拓印' : e.tool === 'orbit' && touchDevice() ? '单指转向 · 双指缩放' : labels[e.tool]}</div>
 <div class="cam-tools glass">${round('map', 'map', '本岛地图', 'tiny')}${round('center', 'island', '全岛视角', 'tiny')}${round('in', 'plus', '放大', 'tiny')}${round('out', 'minus', '缩小', 'tiny')}
  ${round('flightUp', 'raise', '升高镜头', 'tiny')}${round('flightDown', 'lower', '降低镜头', 'tiny')}
 </div>`
}
export function toolCard(e: Editor) {
  const b = isBrush(e.tool)
  const pick = e.current
  if (b && e.folded)
    return btn('foldBrush', `${toolNames[e.tool]} · 调节`, 'gear', 'glass unfold', '', '展开笔刷设置')
  if (b)
    return `<section class="glass editor-panel" data-brush="${e.tool}">
  <div class="between"><h3>${icon(e.tool, 20)}${toolNames[e.tool]}</h3>${round('foldBrush', 'next', '收起设置，继续塑形', 'tiny fold')}</div>
  ${range('半径', 'size', e.size, 0.75, 11, 0.05)}
  ${e.tool !== 'paint' ? range('硬度', 'hardness', e.hardness, 0, 0.9, 0.01, '%', 100) : ''}
  ${e.tool === 'terrace' ? range('阶高', 'terrace', e.terrace, 0.25, 1.4, 0.01) : ''}
  ${e.tool === 'stamp' ? btn('resample', e.stamp ? '重新取样' : '先点地图取样', 'pin', 'small', e.stamp ? '' : 'disabled') : ''}
  ${e.tool === 'paint' ? `<div class="palette-row"><div class="soils" aria-label="地表材质">${soils.map((name, i) => btn(`soil:${i}`, name, '', `soil s${i}${e.soil === i ? ' chosen' : ''}`, `aria-pressed="${e.soil === i}"`)).join('')}</div>${round('soilMore', 'next', '浏览更多材质', 'soil-next tiny')}</div>` : range('强度', 'strength', e.strength, 0.05, 1, 0.05, '%', 100)}
  ${range('海面', 'sea', e.w.ground.sea, -1.8, 2.6, 0.05)}
 </section>`
  if (!pick && e.tool !== 'place') return ''
  const id = pick?.kind ?? e.asset
  return `<section class="glass editor-panel">
   <div class="between"><h3>${tile(id, 19, true)}${assetName(id)}</h3>${round('cancelTool', 'close', '取消选择', 'tiny')}</div>
   <div class="object-edit">${btn('rotate', '旋转', 'rotate', 'small')}${round('shrink', 'minus', '缩小物体', 'tiny')}<span>${Math.round(e.scale * 100)}%</span>${round('grow', 'plus', '放大物体', 'tiny')}</div>
   ${e.tool === 'select' ? `<div class="object-edit">${btn('moveObject', '移动', 'move', 'small')}${btn('duplicate', '复制', 'copy', 'small')}${round('deleteObject', 'trash', '删除物体', 'tiny')}</div>` : btn('cancelTool', `取消${toolNames[e.tool]}`, 'close', 'small')}
 </section>`
}
const libraryCategories = ['全部', '建筑', '植被', '岩矿', '地标', '岛灵', '海底', '遗物']
function group(id: string) {
  if (['tuan', 'sprig', 'pearl', 'ruan'].includes(id)) return 5
  if (nodes[id]?.marine || ['shoal', 'kelp', 'starfish', 'coral', 'shell'].includes(id)) return 6
  if (
    [
      'trapper',
      'hearth',
      'wreckage',
      'roost',
      'floatBox',
      'drift',
      'relic',
      'skeleton',
      'tarn',
      'cache',
    ].includes(id)
  )
    return 7
  if (
    builds[id] ||
    [
      'hut',
      'bridge',
      'broken',
      'lift',
      'dock',
      'arch',
      'boat',
      'signal',
      'kiln',
      'well',
      'shack',
      'stonegate',
      'relay',
      'winch',
      'mast',
      'lensstand',
    ].includes(id)
  )
    return 1
  if (['ore', 'stone', 'crystal', 'saltPan', 'rock', 'geode', 'column', 'ice'].includes(id)) return 3
  if (nodes[id] || ['flowers', 'bush', 'pine', 'ashTree', 'reed', 'kelp'].includes(id)) return 2
  return 4
}
export function catalogScreen(m: MenuState, w: World) {
  const list = library.filter((k) => !m.tab || group(k) === m.tab)
  return heading(
    '岛屿资产库',
    'box',
    `<div class="stack">${tabs('tab', libraryCategories, libraryCategories[m.tab])}
  <div class="catalog-note"><strong>${libraryCategories[m.tab]} · ${list.length}</strong><span>岛上 ${w.objects.length} / 1800</span></div>
  <div class="catalog">${list.map((id) => `<button class="item-cell" data-act="asset:${id}">${tile(id, 32, true)}<strong>${assetName(id)}</strong></button>`).join('')}</div>${notes(`无需材料。选好后点地面摆放，再用选择工具旋转、移动、复制或删除。`)}</div>`,
    'wide-panel specimen-case',
  )
}
export function lightingScreen(w: World) {
  const e = w.editor
  return heading(
    '时间与天气',
    'sun',
    `<div class="stack">
  <div id="horizon">${horizon(w)}</div>
  <label class="slider clock-dial"><span>时间</span><input type="range" min="0" max="1439" step="1" data-range="time" value="${e.time}" aria-label="光照时间" aria-valuetext="${formatTime(e.time)}"><output id="edit-time">${formatTime(e.time)}</output></label>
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
