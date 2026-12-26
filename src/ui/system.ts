import { legacyNames, weatherNames } from '../data/world'
import { type Mode, type World, type Archive, day, minute, formatTime } from '../game/state'
import { type Shelf, type Options, slots } from '../game/save'
import { icon, weatherIcon, escapeHtml } from './icons'
import { btn, heading, toggle, range, notes, keycap, badge } from './parts'
import { threat } from '../game/actions'
export type Screen =
  | 'new'
  | 'slots'
  | 'pause'
  | 'help'
  | 'settings'
  | 'album'
  | 'log'
  | 'book'
  | 'map'
  | 'rest'
  | 'interact'
  | 'craft'
  | 'build'
  | 'bag'
  | 'status'
  | 'store'
  | 'near'
  | 'rescue'
  | 'end'
  | 'confirm'
  | 'catalog'
  | 'world'
  | 'fix'
  | 'source'
export type SlotTask = 'list' | 'copy' | 'saveas' | 'import'
export const labels = { survival: '生存探险', creative: '自由创造' }
export interface MenuState {
  screen: Screen
  id: string
  tab: number
  selected: string
  task: SlotTask
}
export interface Draft {
  mode: Mode
  name: string
  seed: number
  legacy: number
  slot: number
}
export function newDraft(mode: Mode, db: Shelf): Draft {
  const slot = Array.from({ length: slots }, (_, i) => i + 1).find((n) => !db.read(n).world) ?? 1
  return {
    mode,
    name: mode === 'creative' ? '糖霜小岛' : '初晴海湾',
    seed: Math.floor(Math.random() * 899999) + 100000,
    legacy: 0,
    slot,
  }
}
export function slotLabel(n: number, w: World | null, issue: string) {
  return `<div class="slot-number">${String(n).padStart(2, '0')}</div><div class="slot-detail">
  <strong>${w ? escapeHtml(w.name) : issue ? '需要修复' : '空白存档'}</strong>
  <small>${w ? `${labels[w.mode]} · ${w.mode === 'survival' ? `第 ${day(w)} 天 · ` : ''}${formatTime(minute(w))}${issue ? ' · 备份' : ''}` : issue ? escapeHtml(issue) : '可以在这里安家'}</small></div>`
}
export function createScreen(d: Draft, db: Shelf, archive: Archive) {
  const survive = d.mode === 'survival'
  const info = survive
    ? '从破船边醒来。和潮团收集材料、抵御寒潮，找到离开岛屿的方法。'
    : '塑造海岸、种下棕榈，给喜欢的岛灵造一个新家。随时可以撤销修改。'
  const options = []
  for (let i = 1; i <= slots; i++) {
    const { world, issue } = db.read(i)
    options.push(
      `<option value="${i}" ${d.slot === i ? 'selected' : ''}>${i} 号 · ${world ? `${escapeHtml(world.name)}（${labels[world.mode]}）` : issue ? '需要修复' : '空白存档'}</option>`,
    )
  }
  const legacy =
    survive && archive.tokens
      ? `<label class="field"><span>潮汐纪念 · 选一项继承</span><select data-field="legacy">${archive.legacy.map((i) => `<option value="${i}" ${d.legacy === i ? 'selected' : ''}>${legacyNames[i]}${['', ' · 淡水 ×2、炖菜 ×1', ' · 潮团初始跟随', ' · 多 24 点负重'][i]}</option>`).join('')}</select></label>`
      : ''
  return heading(
    labels[d.mode],
    survive ? 'compass' : 'brush',
    `<div class="stack">
    <div class="intro ${survive ? 'apricot' : 'seafoam'}">${icon(survive ? 'boat' : 'island', 42)}<p>${info}</p></div>
    <label class="field"><span>岛屿名称</span><input data-field="name" maxlength="20" value="${escapeHtml(d.name)}" autocomplete="off"></label>
    <label class="field"><span>世界种子</span><div class="flex"><input data-field="seed" type="number" min="1" max="4294967295" step="1" inputmode="numeric" value="${d.seed}">${btn('shuffle', '换一个', 'rotate', 'soft small')}</div></label>
    <label class="field"><span>存档位置</span><select data-field="slot">${options.join('')}</select></label>
    ${legacy}${btn('create', survive ? '开始探险' : '开始创造', 'play', `wide ${survive ? 'coral' : 'primary'}`)}
    ${btn(survive ? 'mode:creative' : 'mode:survival', `切换到${survive ? '自由创造' : '生存探险'}`, survive ? 'brush' : 'compass', 'plain small')}
    ${notes('进度保存在当前浏览器。可到“我的存档”导出备份。')}
   </div>`,
    'compact',
  )
}
export function slotsScreen(db: Shelf, task: SlotTask, current: number, importing?: World) {
  const choosing = task !== 'list'
  const acts = Array.from({ length: slots }, (_, i) => {
    const n = i + 1,
      { world, issue } = db.read(n),
      locked = task !== 'list' && n === current
    const copyOK = world?.mode === 'survival'
    return `<div class="slot-row ${current === n ? 'present' : ''}">
     ${slotLabel(n, world, issue)}
     <div class="slot-actions">
      ${!choosing && world ? btn(`export:${n}`, '导出', 'download', 'small', '', `${n} 号导出 JSON`) : ''}
      ${!choosing && copyOK ? btn(`copy:${n}`, '转创造', 'copy', 'small', '', `${n} 号复制到创造模式`) : ''}
      ${!choosing && !world ? btn(`startSlot:${n}`, '新建', 'plus', 'small soft') : ''}
      ${choosing ? btn(`to:${n}`, locked ? '当前存档' : '选这里', '', `small ${locked ? '' : 'primary'}`, locked ? 'disabled' : '', `${n} 号选这里`) : world ? btn(`load:${n}`, '读取', 'play', 'small primary', '', `${n} 号读取`) : ''}
     </div></div>`
  })
  const tip =
    task === 'saveas'
      ? '将现在的世界另存到其他槽位。'
      : task === 'copy'
        ? '选择副本的位置。原生存世界会保留，创造存档不解锁成就。'
        : task === 'import'
          ? `导入「${escapeHtml(importing?.name)}」。请选择存放位置。`
          : '当前浏览器中的世界。可以导出 JSON，在其他浏览器继续。'
  return heading(
    choosing ? '选择存档位置' : '我的存档',
    'folder',
    `<div class="stack">${notes(tip)}<div class="rows">${acts.join('')}</div>
   ${!choosing ? `<div class="row-actions">${btn('import', '导入 JSON', 'upload', 'soft')}${current ? btn('saveas', '另存当前世界', 'save', 'primary') : ''}</div>` : ''}</div>`,
    'slots',
  )
}
export function pauseScreen(w: World, slot: number) {
  const can = w.mode === 'creative' || !threat(w)
  return heading(
    '稍作休息',
    'pause',
    `<div class="stack">
  <div class="intro seafoam">${icon(weatherIcon[w.weather], 36)}<div><strong>${escapeHtml(w.name)}　${badge(`${slot} 号存档`)}</strong>
  <p>${labels[w.mode]} · ${w.mode === 'survival' ? `第 ${day(w)} 天 · ` : ''}${formatTime(minute(w))} · ${weatherNames[w.weather]}</p></div></div>
  ${!can ? notes('战斗中无法保存。回到营地或等敌人脱战后再试。') : ''}
  ${btn('back', '继续游戏', 'play', 'primary wide')}
  <div class="twins">
   ${btn('save', '保存进度', 'save', '', can ? '' : 'disabled')}
   ${btn('slots', '我的存档', 'folder')}
   ${btn('settings', '设置', 'gear')}
   ${btn('help', '操作帮助', 'help')}
   ${btn('photo', '拍照模式', 'camera')}
   ${btn('home', '返回主菜单', 'home')}
  </div></div>`,
    'compact',
  )
}
export function settings(o: Options) {
  return heading(
    '设置',
    'gear',
    `<div class="stack">
  <h3>声音</h3>
  ${range('总音量', 'volume', o.volume, 0, 1, 0.01, '%', 100)}
  ${range('音乐', 'music', o.music, 0, 1, 0.01, '%', 100)}
  ${range('音效', 'effects', o.effects, 0, 1, 0.01, '%', 100)}
  ${toggle('静音', 'muted', o.muted)}
  <h3>画面与操作</h3>
  <label class="setting-select">画质<select data-field="quality">${['high', 'medium', 'low'].map((q, i) => `<option value="${q}" ${o.quality === q ? 'selected' : ''}>${['高 · 水晶', '中 · 柔光', '低 · 轻盈'][i]}</option>`).join('')}</select></label>
  ${toggle('减少动态效果', 'reduced', o.reduced)}
  ${toggle('放大界面文字', 'large', o.large)}
  ${toggle('始终显示触屏控件', 'touch', o.touch)}
  ${notes('设置自动保存在此浏览器，画质不会减少玩法和可互动模型。')}
  ${btn('back', '完成', 'check', 'wide primary')}
 </div>`,
    'compact',
  )
}
const controls = [
  [
    ['WASD', '按当前镜头方向移动，或点击地面寻路'],
    ['Shift', '按住奔跑'],
    ['E', '与附近物体互动'],
    ['F', '普通攻击，亦可点敌人瞄准'],
    ['Q', '切换武器'],
    ['Space', '沿移动方向闪避'],
    ['Tab', '背包与装备'],
    ['C', '制作与烹饪'],
    ['B / R', '建造 / 旋转预览'],
    ['M', '地图与已知采集点'],
    ['J / L', '手记目标 / 行动日志'],
    ['H', '休息，需在营地'],
    ['P', '拍照和返回，Enter 拍下照片'],
    ['Ctrl + S', '脱战后保存进度'],
    ['Esc', '关闭当前界面或暂停'],
  ],
  [
    ['WASD', '平移镜头'],
    ['Q / E', '降低 / 升高镜头'],
    ['左键', '使用工具或选择物体'],
    ['右键拖动', '环绕镜头，移动鼠标调整俯仰'],
    ['中键拖动', '平移镜头'],
    ['R', '旋转选中的物体或预览'],
    ['Ctrl + D', '复制选中物体'],
    ['Delete', '删除选中物体'],
    ['Ctrl + Z / Y', '撤销 / 重做'],
    ['P', '拍照模式，按 Esc 恢复'],
    ['Ctrl + S', '保存地图'],
    ['Esc', '取消当前工具或暂停'],
  ],
]
export function helpScreen(mode: Mode | null, tab: number) {
  const current = tab === 0 ? 0 : 1
  const tip =
    tab === 0
      ? '点击资源会自动靠近。按住软软或岛灵可以拖动果冻。睡眠和制作会按显示的分钟数结算。'
      : '在镜头工具下拖动画面。选择笔刷后拖动雕刻，两指仍可移动或缩放视野。用“整理”定位海水漫过的物体。'
  return heading(
    '操作帮助',
    'help',
    `<div class="stack">
  <div class="tabs">${btn('tab:0', '生存探险', 'compass', tab === 0 ? 'selected' : '')}${btn('tab:1', '自由创造', 'brush', tab === 1 ? 'selected' : '')}</div>
  ${notes(tip)}
  <div class="keys">${controls[current].map(([k, s]) => `<div>${keycap(k)}<span>${s}</span></div>`).join('')}</div>
  ${notes('拖动空地旋转视角，滚轮或双指捏合缩放。手机上用左侧摇杆移动，右侧按钮互动、攻击和闪避。阅读面板和切到后台时，生存时间会停下。')}
  ${mode === 'survival' && tab === 0 ? btn('review', '重看五步引导', 'rotate', 'soft') : ''}
 </div>`,
  )
}
export function confirmScreen(title: string, message: string, action: string, positive = '确定') {
  return heading(
    title,
    'warning',
    `<div class="stack"><p class="body-copy">${escapeHtml(message)}</p><div class="twins">${btn('back', '取消')}${btn(action, positive, 'check', 'coral')}</div></div>`,
    'compact',
  )
}
