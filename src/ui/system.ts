import { scoreName } from '../assets/score'
import { type Difficulty, tides } from '../data/journey'
import { legacyNames, weatherNames } from '../data/world'
import { type Mode, type World, type Archive, day, minute, formatTime } from '../game/state'
import { type Shelf, type Options, slots } from '../game/save'
import { icon, weatherIcon, escapeHtml } from './icons'
import { btn, heading, toggle, range, notes, keycap, badge } from './parts'
import { threat } from '../game/actions'
import { charts } from '../data/charts'
export type Screen =
  | 'atlas'
  | 'landfall'
  | 'departure'
  | 'new'
  | 'slots'
  | 'pause'
  | 'help'
  | 'settings'
  | 'album'
  | 'log'
  | 'book'
  | 'map'
  | 'reef'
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
  chart: number
  level: Difficulty
  legacy: number
  slot: number
}
export function newDraft(mode: Mode, db: Shelf): Draft {
  const slot = Array.from({ length: slots }, (_, i) => i + 1).find((n) => !db.read(n).world) ?? 1
  return {
    mode,
    chart: 0,
    name: mode === 'creative' ? '无人群岛' : '初醒海湾',
    seed: Math.floor(Math.random() * 899999) + 100000,
    level: 1,
    legacy: 0,
    slot,
  }
}
export function slotLabel(n: number, w: World | null, issue: string) {
  return `<div class="slot-number">${String(n).padStart(2, '0')}</div><div class="slot-detail">
  <strong>${w ? escapeHtml(w.name) : issue ? '需要修复' : '空白存档'}</strong>
  <small>${w ? `${labels[w.mode]} · ${w.mode === 'survival' ? `${tides[w.passage.level].name} · 第 ${day(w)} 天 · ` : ''}${formatTime(minute(w))}${issue ? ' · 备份' : ''}` : issue ? escapeHtml(issue) : '可以在这里安家'}</small></div>`
}
export function createScreen(d: Draft, db: Shelf, archive: Archive) {
  const survive = d.mode === 'survival'
  const info = survive
    ? '风暴过后，只剩一艘破船。生火、备粮，赶在下一场寒潮前穿过群岛。'
    : '全部 19 岛开放。可切换无敌探索与地形塑造，独立保存到访和探索度。'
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
    <div class="intro cove"><p>${info}</p></div>
    ${
      survive
        ? `<div class="voyage-level">
      <div class="tide-level" role="group" aria-label="生存难度">${tides.map((q, i) => btn(`tide:${i}`, q.name, ['leaf', 'compass', 'storm'][i], i === d.level ? 'selected' : '', `aria-pressed="${i === d.level}"`)).join('')}</div>
      <p aria-live="polite">${tides[d.level].summary}</p>
    </div>`
        : ''
    }
    ${survive ? '' : `<div class="field"><span>出发岛屿</span><div class="flex"><select aria-label="出发岛屿" data-field="chart">${charts.map((c) => `<option value="${c.id}" ${d.chart === c.id ? 'selected' : ''}>${String(c.id + 1).padStart(2, '0')} · ${c.name}</option>`).join('')}</select>${btn('atlas', '浏览航图', 'map', 'soft small')}</div></div>`}
    <label class="field"><span>岛屿名称</span><input data-field="name" maxlength="20" value="${escapeHtml(d.name)}" autocomplete="off"></label>
    <label class="field"><span>世界种子</span><div class="flex"><input data-field="seed" type="number" min="1" max="4294967295" step="1" inputmode="numeric" value="${d.seed}">${btn('shuffle', '换一个', 'rotate', 'soft small')}</div></label>
    <label class="field"><span>存档位置</span><select data-field="slot">${options.join('')}</select></label>
    ${legacy}${btn('create', survive ? '开始探险' : '开始创造', 'play', `wide ${survive ? 'coral' : 'primary'}`)}
    ${btn(survive ? 'mode:creative' : 'mode:survival', `切换到${survive ? '自由创造' : '生存探险'}`, survive ? 'brush' : 'compass', 'plain small')}
    ${notes('进度保存在当前浏览器。可到“我的存档”导出备份。')}
   </div>`,
    'compact start-voyage',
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
  <p>${labels[w.mode]} · ${w.mode === 'survival' ? `${tides[w.passage.level].name} · 第 ${day(w)} 天 · ` : ''}${formatTime(minute(w))} · ${weatherNames[w.weather]}</p></div></div>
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
export function settings(o: Options, w?: World, audioNote = '') {
  return heading(
    '设置',
    'gear',
    `<div class="stack">
  <h3>声音</h3>
  ${audioNote ? notes(audioNote) : ''}
  <div class="now-playing">${icon('music', 18)} ${scoreName(w?.atlas.current ?? 0)}</div>
  ${range('总音量', 'volume', o.volume, 0, 1, 0.01, '%', 100)}
  ${range('音乐', 'music', o.music, 0, 1, 0.01, '%', 100)}
  ${range('音效', 'effects', o.effects, 0, 1, 0.01, '%', 100)}
  ${toggle('静音', 'muted', o.muted)}
  ${toggle('触感反馈（设备支持时）', 'haptic', o.haptic)}
  <h3>画面与操作</h3>
  <label class="setting-select">画质<select data-field="quality">${['high', 'medium', 'low'].map((q, i) => `<option value="${q}" ${o.quality === q ? 'selected' : ''}>${['高 · 水晶', '中 · 柔光', '低 · 轻盈'][i]}</option>`).join('')}</select></label>
  ${toggle('省电模式（目标 30 帧/秒）', 'saver', o.saver)}
  ${toggle('减少动态效果', 'reduced', o.reduced)}
  ${toggle('放大界面文字', 'large', o.large)}
  ${toggle('始终显示触屏控件', 'touch', o.touch)}
  ${notes('设置自动保存。手机中画质会自动调节分辨率。省电模式降低画面刷新频率，操作和游戏计时照常。')}
  ${btn('back', '完成', 'check', 'wide primary')}
 </div>`,
    'compact',
  )
}
const controls = [
  [
    ['WASD', '按当前镜头方向移动，或点击地面寻路'],
    ['Shift', '按住快跑，也可双击前进键并按住'],
    ['R', '步行与快跑切换，入水后可加速游泳'],
    ['E', '与附近物体互动'],
    ['F', '普通攻击，亦可点敌人瞄准'],
    ['Q', '切换武器'],
    ['Space', '沿移动方向闪避'],
    ['Tab', '背包与装备'],
    ['C', '制作与烹饪'],
    ['B / R', '建造 / 旋转预览'],
    ['M', '本岛地图与已知采集点'],
    ['K', '近海浅潜。方向键游动，G 跟随目标，空格打捞，R 上浮'],
    ['G', '群岛航图、行前准备与返航'],
    ['J / L', '手记目标 / 行动日志'],
    ['H', '休息，需在营地'],
    ['P', '拍照和返回，Enter 拍下照片'],
    ['Ctrl + S', '脱战后保存进度'],
    ['Esc', '关闭当前界面或暂停'],
  ],
  [
    ['G / M', '群岛航图 / 本岛地图'],
    ['V', '无敌探索与自由塑形切换'],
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
export function helpScreen(mode: Mode | null, tab: number, offshore = false) {
  const current = tab === 0 ? 0 : 1
  const tip =
    tab === 0
      ? '点资源自动靠近，点亮起的工作台可直接制作。按住潮团能拉动伞面。点体力条切换步行和快跑。走进海里开始游泳，留意体温和体力，浮力腰带、脚蹼和潜水衣能帮你游得更远。点小地图，选“近海浅潜”。用“游向”靠近标记，打捞后记得上浮。'
      : '点岛名任选目的地。切到“无敌探索”能徒步调查，也能点小地图进入“近海浅潜”，潜息无限。点“返回塑形”继续编辑。底栏左右滑动或点箭头换页，收起参数后仍能雕刻。双指移动或缩放视野。'
  return heading(
    '操作帮助',
    'help',
    `<div class="stack">
  <div class="tabs">${btn('tab:0', '生存探险', 'compass', tab === 0 ? 'selected' : '')}${btn('tab:1', '自由创造', 'brush', tab === 1 ? 'selected' : '')}</div>
  ${notes(tip)}
  ${current === 1 ? `<p>抬高、降低和平滑可调强度。整平取落笔处的高度，绘制可换地表材质。推土能搬移土层，开渠挖出水道，筑堤垒起长脊，梯田按阶高分层。</p><p>用拓印先点取一块地貌，再到别处拖印。还原只恢复笔刷内的初始地貌。“整理”可检查被淹或悬空的物体。</p>` : ''}
  <div class="keys">${controls[current].map(([k, s]) => `<div>${keycap(k)}<span>${s}</span></div>`).join('')}</div>
  ${notes('拖动空地旋转视角，滚轮或双指捏合缩放。手机上用左侧摇杆移动，右侧按钮互动、攻击和闪避。自动前往途中，出手攻击会停止跟路。阅读面板和切到后台时，生存时间会停下。')}
  ${mode === 'survival' && !offshore && tab === 0 ? btn('review', '从营地重温引导', 'rotate', 'soft') : ''}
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
