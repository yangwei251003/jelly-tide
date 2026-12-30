import { type World, atCamp, capacity, level, type Placed } from '../game/state'
import { amount, items, itemName, recipes, weaponStats, type Bag, vitals, type Stat } from '../data/catalog'
import { dist } from '../core/math'
import { assetName, builds, nodes, tune } from '../data/world'
import { regions } from '../data/regions'
import { recipePlan, load, repairCost, storeCapacity, threat } from '../game/actions'
import { condition, duration, efficiency, idleCondition } from '../game/time'
import { bedsideCare, sleepPlan } from '../game/rest'
import type { MenuState } from './system'
import { icon, tile } from './icons'
import { line, btn, badge, heading, notes, costs, effects, statIcons } from './parts'

function quantity(n: number) {
  return Math.round(n * 10) / 10
}
const inventoryClasses = ['全部', '材料', '饮食', '药品', '装备', '加工']
const labelColours: Record<string, string> = {
  材料: '',
  饮食: 'gold',
  药品: 'rose',
  装备: 'sky',
  加工: 'lilac',
}
type GridMode = 'inventory' | 'craft' | 'building'
const mark = (k: string) => icon(k, 14)
function itemGrid(w: World, keys: string[], selected: string, mode: GridMode, favourites = false) {
  const craft = mode === 'craft',
    building = mode === 'building'
  const empty = keys.length
    ? ''
    : favourites
      ? '还没收藏。点物品说明旁的星标。'
      : craft
        ? '没有可做的配方。点材料可查来源。'
        : '这个口袋还空着，到海边找些物资吧。'
  const spaces = Math.max(0, (building ? 12 : 20) - keys.length)
  return `<div class="inventory-grid" data-type="${mode}">${keys
    .map((k) => {
      const tool = w.player.tools[k],
        count = amount(w.player.bag, k)
      const plan = craft ? recipePlan(w, recipes.find((r) => r.out === k)!) : null
      const ready = plan && !plan.error
      const name = building ? assetName(k) : itemName(k)
      const label = building
        ? `已建 ${w.objects.filter((o) => o.kind === k).length} 座`
        : craft
          ? plan?.unavailable
            ? '待解锁'
            : ready
              ? '可制作'
              : tool
                ? '已装备'
                : '缺材料'
          : tool
            ? k === 'pack'
              ? '已生效'
              : `耐久 ${tool}`
            : `持有 ${count}`
      const corner = building
        ? ''
        : craft
          ? ready
            ? mark('check')
            : tool
              ? mark('bag')
              : plan?.unavailable
                ? mark('lock')
                : ''
          : tool
            ? k === 'pack'
              ? mark('check')
              : mark('gear') + tool
            : `×${count}`
      return `<button type="button" class="item-cell ${k === selected ? 'is-selected' : ''} ${ready ? 'ready' : ''} ${tool ? 'tool' : ''}" data-act="choose:${k}" aria-pressed="${k === selected}" aria-label="${name}" title="${name} · ${label}">
      ${tile(k, 29, building)}<strong>${name}</strong>
      ${corner ? `<small>${corner}</small>` : ''}
      ${w.player.weapon === k ? `<i>${mark('attack')}</i>` : w.passage.pinned.includes(k) ? `<i>${mark('fave')}</i>` : ''}
      ${tool && !craft && k !== 'pack' ? `<em style="--life:${Math.round((tool * 100) / items[k].life!)}%"></em>` : ''}</button>`
    })
    .join('')}${`<div aria-hidden="true" class="pocket"></div>`.repeat(spaces)}
    ${empty ? `<span class="pocket-empty">${empty}</span>` : ''}</div>`
}
function stashTabs(w: World, m: MenuState, craft: boolean) {
  const labels = craft ? ['全部', '可做', ...inventoryClasses.slice(2)] : inventoryClasses
  const tabs = ['pack', craft ? 'axe' : 'wood', 'stew', 'broth', 'coat', 'cord', 'fave']
  return `<div class="tabs stash-tabs">${[...labels, '收藏']
    .map(
      (label, i) =>
        `<button type="button" class="bind-tab ${m.tab === i ? 'selected' : ''}" aria-label="${label}" title="${label}" data-act="tab:${i}" aria-pressed="${i === m.tab}">${i === 6 ? icon('fave', 22) : tile(tabs[i], 15)}<span>${label}</span>${i === 6 && w.passage.pinned.length ? `<i>${w.passage.pinned.length}</i>` : ''}</button>`,
    )
    .join('')}</div>`
}
export function bagScreen(w: World, m: MenuState, crafting = false, detailOnly = false) {
  const p = w.player,
    passage = w.passage
  const list = crafting ? recipes.map((r) => r.out) : [...Object.keys(p.tools), ...Object.keys(p.bag)]
  const keys =
    m.tab === 6
      ? passage.pinned.filter((k) => list.includes(k))
      : crafting && m.tab === 1
        ? recipes.filter((r) => !recipePlan(w, r).error).map((r) => r.out)
        : list.filter((k) => !m.tab || items[k].type === inventoryClasses[m.tab])
  const weight = (k: string) => items[k].weight * (crafting ? 1 : amount(p.bag, k))
  const sorted = passage.byWeight || (!crafting && m.id === 'bulk')
  if (sorted) keys.sort((a, b) => weight(b) - weight(a))
  const k = keys.includes(m.selected) ? m.selected : keys[0]
  const it = items[k],
    r = recipes.find((q) => q.out === k),
    wp = weaponStats[k]
  const t = p.tools[k],
    equipped = p.weapon === k,
    marked = passage.pinned.includes(k)
  const info = () => {
    if (!it)
      return `<div class="pocket-note">${icon(m.tab === 6 ? 'fave' : crafting ? 'hammer' : 'bag', 34)}<span>${m.tab === 6 ? '随身行囊里只显示带在身上的收藏，工坊里可以收藏配方。' : '在岛上采集物资，缺少的材料可点开查询。'}</span></div>`
    const hint =
      crafting && r
        ? `${r.place} · ${recipePlan(w, r).time} 分钟`
        : t
          ? k === 'pack'
            ? `已生效 · 负重上限 +${tune.extraPack}`
            : `耐久 ${t} / ${it.life}`
          : `持有 ${amount(p.bag, k)} · 负重 ${weight(k)}`
    const nameplate = `<header class="item-name">${tile(k, 40)}
      <div><h3>${it.name}${badge(it.type, labelColours[it.type])}</h3><span>${hint}</span></div>
      ${btn(`pinItem:${k}`, '', 'fave', `pin-item ${marked ? 'marked' : ''}`, `aria-pressed="${marked}"`, marked ? '取消收藏' : '收藏')}</header>`
    const summary = `<p>${it.info}</p>
      ${it.use ? `<div class="effect">${effects(it.use)}</div>` : ''}
      ${wp ? `<div class="armament"><b>威力 ${wp.power}</b>　射程 ${wp.range}　前摇 ${wp.windup}s　冷却 ${wp.cd}s</div>` : ''}`
    if (crafting && r) {
      const { error } = recipePlan(w, r)
      const missing = Object.keys(r.cost).filter((id) => amount(p.bag, id) < r.cost[id])
      const find =
        error === '升级工作台后解锁' || error === '需要工作台'
          ? atCamp(w)
            ? btn('buildMenu:bench', '查工作台', 'gear', 'soft trace')
            : btn('camp', '回营地', 'home', 'soft trace')
          : error === '回营地制作'
            ? btn('camp', '回营地', 'home', 'soft trace')
            : error.startsWith('还需腾出')
              ? btn('lighten', '整理', 'bag', 'soft trace')
              : error === '需要营火'
                ? btn('buildMenu:fire', '建营火', 'fire', 'soft trace')
                : r.place === '绒芽' && error && !error.startsWith('缺少')
                  ? btn('travel:sprig', '找绒芽', 'paw', 'soft trace')
                  : missing.length && error.startsWith('缺少')
                    ? btn(
                        `traceCost:${missing[0]}:${r.cost[missing[0]]}`,
                        `找${itemName(missing[0])}`,
                        'compass',
                        'soft trace',
                      )
                    : ''
      return `<div class="inspection">${nameplate}
        <div class="ingredient-note"><b>制作材料</b>${error ? `<span>${error.startsWith('缺少') ? '点缺料处查来源' : error}</span>` : '<span>材料已齐</span>'}</div>
        ${costs(p.bag, r.cost)}${summary}</div>
        <footer class="detail-actions">${t ? btn('toggleBag', '查看装备', 'bag', 'soft wide') : find + btn(`craft:${k}`, `制作${it.name}${r.count > 1 ? ` ×${r.count}` : ''}`, 'hammer', 'primary wide', error ? 'disabled' : '')}</footer>`
    }
    const uses = recipes.filter((recipe) => recipe.cost[k])
    const structures = Object.entries(builds).filter(([, b]) => b.cost[k])
    const fix = t && it.life && t < it.life
    return `<div class="inspection">${nameplate}${summary}
        ${fix ? `<div class="ingredient-note"><b>修理用料</b>工作台 · 12 分钟</div>${costs(p.bag, repairCost(k))}` : ''}
        ${uses.length || structures.length ? `<div class="uses"><b>用途</b>${uses.map((q) => btn(`recipe:${q.out}`, itemName(q.out), '', 'small')).join('')}${w.mode === 'survival' ? structures.map(([k, b]) => btn(`buildMenu:${k}`, b.name, '', 'small')).join('') : ''}</div>` : ''}
        </div>
        <footer class="detail-actions">
         ${it.use ? btn(`eat:${k}`, `使用${it.name}`, 'check', 'primary') : ''}
         ${wp ? btn(`equip:${equipped ? 'hand' : k}`, equipped ? '切回徒手' : `装备${it.name}`, 'attack', 'primary') : ''}
         ${fix ? btn(`repair:${k}`, '修复耐久', 'hammer', 'soft') : ''}
         ${!t && storeCapacity(w) && atCamp(w) ? btn(`storePut:${k}`, '存入', 'box', 'soft', '', '存入储物箱') : ''}
         ${!t && !it.use ? btn(`source:${k}:${amount(p.bag, k) + 1}`, '再找一份', 'compass', 'primary') : ''}
         ${!t ? btn(`drop:${k}`, '', 'trash', 'discard', '', '丢弃一份') : ''}
        </footer>`
  }
  if (detailOnly) return info()
  const table = crafting && m.id && w.objects.some((o) => o.kind === 'bench' && o.id === m.id)
  const weightNow = quantity(load(w))
  const percent = Math.min(100, (weightNow * 100) / capacity(w))
  return heading(
    crafting ? '制作工坊' : '随身行囊',
    crafting ? 'hammer' : 'bag',
    `<div class="stash-main">
    <div class="pack-line">
     <div class="pack-load ${percent >= 95 ? 'almost-full' : ''}" title="还能携带 ${quantity(capacity(w) - load(w))}" style="--load:${percent}%">${icon('bag', 18)}<span>负重 ${weightNow} / ${capacity(w)}</span></div>
     ${table ? btn(`benchManage:${m.id}`, '工作台', 'raise', 'bench-menu') : ''}
     ${btn('weightSort', '', 'sort', 'sorter', `aria-pressed="${sorted}"`, sorted ? '恢复原顺序' : crafting ? '按单件重量排序' : '按负重排序')}
     ${btn('toggleBag', crafting ? '行囊' : '制作', crafting ? 'bag' : 'hammer', 'cross-link')}</div>
    ${stashTabs(w, m, crafting)}
    <div class="split"><div class="item-list" aria-label="${crafting ? '工坊配方' : '背包物品'}，方向键切换，回车选择">${itemGrid(w, keys, k, crafting ? 'craft' : 'inventory', m.tab === 6)}</div>
      <article class="detail">${info()}</article></div>
    </div>`,
    `wide-panel satchel ${crafting ? 'making' : 'carrying'}`,
  )
}
export function buildScreen(w: World, m: MenuState) {
  const k = builds[m.selected] ? m.selected : 'bed',
    b = builds[k]
  const list = w.objects.filter((o) => o.kind === k)
  const error = !atCamp(w) ? '回到营地后可以建造' : threat(w) ? '先脱离战斗' : ''
  return heading(
    '营地建造',
    'build',
    `<div class="split">
  <div class="item-list">${itemGrid(w, Object.keys(builds), k, 'building')}</div>
  <article class="detail">
    <div class="item-name">${tile(k, 32)}<div><h3>${b.name}</h3>${badge(`${duration(w, b.minutes)} 分钟`)}</div></div>
    <p>${b.effect}</p>${costs(w.player.bag, b.cost)}
    ${error ? notes(error) : btn(`build:${k}`, `预览${b.name}`, 'build', 'wide primary')}
    ${b.upgrade ? notes(`二级 · ${b.benefit}`) : ''}
    ${list.map((o) => btn(`facility:${o.id}`, `管理 ${b.name} · ${o.level} 级`, 'gear', 'soft small')).join('')}
  </article></div>`,
    'wide-panel shipyard',
  )
}
export function facility(w: World, o: Placed) {
  const b = builds[o.kind]
  const actions = [
    ['bed', btn('rest', '选择睡眠时间', 'moon', 'wide primary')],
    ['bench', btn('craft', '在这里制作', 'hammer', 'wide primary')],
    ['fire', btn('cook', '烹饪和制药', 'fire', 'wide primary')],
    ['chest', btn('store', '整理仓库', 'box', 'wide primary')],
    ['slip', btn('travel:wreck', '前往南岸帆船', 'boat', 'wide primary')],
    [
      'planter',
      btn(`service:${o.id}`, `采收 · ${o.stock} 份`, 'leaf', 'wide primary', o.stock ? '' : 'disabled'),
    ],
    [
      'dewpot',
      btn(`service:${o.id}`, `收集淡水 · ${o.stock} 份`, 'drop', 'wide primary', o.stock ? '' : 'disabled'),
    ],
  ]
  return heading(
    `${b.name} · ${o.level} 级`,
    b.icon,
    `<div class="stack"><p>${o.level === 1 ? b.effect : b.benefit}</p>
  ${o.next ? notes(`下次产出还需 ${Math.max(0, o.next - w.clock)} 分钟`) : ''}
  ${actions.find(([k]) => k === o.kind)?.[1] ?? notes('已为营地增加一段夜袭保护。')}
  ${
    b.upgrade && o.level === 1
      ? `<div class="subcard"><h3>升至二级</h3><p>${b.benefit}</p>
   ${costs(w.player.bag, b.upgrade)}${btn(`upgrade:${o.id}`, `升级 · ${duration(w, Math.round(b.minutes * 1.3))} 分钟`, 'raise', 'soft')}</div>`
      : ''
  }
  ${o.id.startsWith('b') ? btn(`salvage:${o.id}`, '拆回建材', 'undo', 'plain') : ''}
 </div>`,
    'compact',
  )
}
export function storeScreen(w: World) {
  const render = (bag: Bag, to: 'bag' | 'store') =>
    Object.keys(bag)
      .map(
        (id) => `<div class="storage-item">${tile(id, 21)}<b>${itemName(id)} ×${bag[id]}</b>
   ${btn(`move:${to}:${id}:1`, to === 'bag' ? '取出' : '存入', '', 'small')}${bag[id] > 1 ? btn(`move:${to}:${id}:${bag[id]}`, '全部', '', 'small') : ''}
   </div>`,
      )
      .join('') || notes('这里空空的。')
  return heading(
    '营地储物箱',
    'box',
    `<div class="stack"><h3>箱内 · 容量 ${storeCapacity(w)}</h3>${render(w.store, 'bag')}
  <h3>行囊 · ${quantity(load(w))} / ${capacity(w)}</h3>${render(w.player.bag, 'store')}</div>`,
  )
}
function restOptions(w: World, bedInfo: string) {
  const plan = sleepPlan(w)
  if (!plan)
    return (
      bedInfo +
      (w.player.stats.food < 27 || w.player.stats.water < 29
        ? notes('有点饿或渴，建议先从背包里补充食物和水分。')
        : '') +
      btn('camp', '回营地', 'home', 'primary wide')
    )
  const { rate, options, atRisk, interruptedAfter } = plan
  const care = bedsideCare(w)
  const firstDanger = options.find((o) => o.collapse)
  const advice =
    rate.hp < 0 ? `当前每小时失去 ${quantity(-rate.hp)} 点生命` : atRisk ? '睡太久会损失生命' : '睡前补给'
  const check =
    care.length || atRisk
      ? `<section class="sleep-check" aria-label="睡前检查">
    <strong>${icon('warning', 20)}${advice}</strong>
    <p><span>生命 ${quantity(w.player.stats.hp)}</span><span>${
      firstDanger && interruptedAfter !== null
        ? `约 ${interruptedAfter >= 60 ? `${Math.floor(interruptedAfter / 60)} 小时 ` : ''}${interruptedAfter % 60 ? `${interruptedAfter % 60} 分钟` : ''}后昏迷`
        : '先补给，或选较短的休息。'
    }</span></p>
    ${care
      .map(
        ({ reason, id, held }) =>
          `<div><b>${reason}</b>${btn(`${held ? 'restPack' : 'recipe'}:${id}`, `${tile(id, 24)}${held ? '查看' : '制作'}${itemName(id)}`, '', held ? 'primary' : 'soft', '', `${reason}，${held ? '查看' : '制作'}${itemName(id)}`)}</div>`,
      )
      .join('')}
    ${!care.length ? btn('status', '查看生存体征', 'heart', 'wide') : ''}
    </section>`
      : ''
  const choices = options
    .map(({ hours, hp, collapse }) => {
      const effect = collapse ? '可能昏迷' : hp < 1 ? '生命不足 1' : `生命约 ${Math.round(hp)}`
      const label = `睡 ${hours} 小时`
      return btn(
        `sleep:${hours}`,
        label + (atRisk ? `<small>${effect}</small>` : ''),
        collapse ? 'warning' : 'moon',
        collapse ? 'danger' : hours === 8 && !atRisk ? 'primary' : 'soft',
        collapse ? 'data-collapse="true"' : '',
        atRisk ? `${label}，${effect}` : '',
      )
    })
    .join('')
  return `${check || bedInfo}<div class="twins sleep-options">${choices}</div>
   ${check ? bedInfo : ''}
   ${w.raid && !w.raidWon ? btn('watch', '巡逻守夜', 'lamp', 'wide coral') : ''}`
}

export function restScreen(w: World) {
  const bed = level(w, 'bed')
  const rate = condition(w, true).rate
  const bedInfo = `<div class="intro apricot">${icon('bed', 41)}<div><strong>${['营火边的睡袋', '贝壳床', '绵绵床'][bed]}</strong>
   <p>每小时疲劳 ${quantity(rate.tired)}，精神 +${quantity(rate.mind)}。${bed ? '暖呼呼的。' : '造一张床，睡醒更有精神。'}</p></div></div>`
  return heading(
    '今晚住在这里',
    'moon',
    `<div class="stack">
  ${restOptions(w, bedInfo)}
  ${btn('bag', '整理行囊', 'bag', 'plain')}
  ${notes('睡眠会结算饥渴、天气和夜袭。清醒时可按 H 直接打开。')}
 </div>`,
    'compact',
  )
}
const care: Record<Stat, string> = {
  hp: '先止血、治内伤、补足饮水和食物，再休息回血。归零后潮团会带你回营。',
  food: '烤椰露、红浆果或炖菜。饥饿影响精神，过久会引起内伤。',
  water: '喝淡水或椰露。炎热天气与奔跑会增加消耗。',
  mind: '摸摸岛灵，喝薄荷饮，或在吃饱后睡一觉。过低容易失手。',
  tired: '越高越累。回营入睡，奔跑和工作会增加疲劳。',
  temp: '低于 35℃ 或高于 38.55℃ 会造成内伤。烤火、外衣和热食能保暖。',
  wound: '绷带可以包扎。超过 22 点，伤口会持续恶化。',
  injury: '受寒、挨饿、硫雾或重伤都会造成内伤。达到 16 点时睡觉也会掉血。可喝药汤或姜莓补剂。',
}
import { currentName } from '../game/voyage'
import { riskStatus } from '../game/climate'
import { inWater } from '../game/navigation'
import { weatherIcon } from './icons'
import { weatherNames } from '../data/world'

const gaugeTints: Record<Stat, string> = {
  hp: '#9d412a',
  water: '#306f83',
  food: '#a66820',
  temp: '#276350',
  mind: '#6b4d7d',
  tired: '#815737',
  injury: '#8f4e2c',
  wound: '#ad362e',
}
export function statusScreen(w: World) {
  const { why, rate, env } = idleCondition(w)
  const s = w.player.stats
  const sea = inWater(w, w.player)
  const risk = riskStatus(w)
  const rows = (Object.keys(vitals) as Stat[])
    .map((k) => {
      const n = quantity(s[k]),
        amount = k === 'temp' ? ((n - 29) * 100) / 14 : n
      const delta = quantity(rate[k])
      const bad =
        k === 'temp'
          ? n < 35 || n > 38.55
          : k === 'wound' || k === 'injury'
            ? n > 15
            : k === 'tired'
              ? n >= 80
              : n < 28
      const text = `${vitals[k]} ${n}${k === 'temp' ? '℃' : ''}`
      return `<details class="measure ${bad ? 'critical' : ''}" style="--pigment:${gaugeTints[k]};--reading:${amount}%">
      <summary aria-label="${text}，展开照护建议">
      <span class="dial">${icon(statIcons[k], 22)}</span>
      <span class="reading"><strong>${vitals[k]}<b>${n}${k === 'temp' ? '℃' : ''}</b></strong><i></i>
        <small>${delta > 0 ? '+' : ''}${delta} / 时 ${icon('next', 13)}</small></span>
      </summary>
      ${notes(care[k])}</details>`
    })
    .join('')
  return heading(
    '生存体征',
    'heart',
    `<div class="stack">
     <div class="weather-port">
      <div>${icon(weatherIcon[w.weather], 31)}
      <strong>${currentName(w)} · ${weatherNames[w.weather]}</strong></div>
      <div>气温 ${quantity(env.outside)}℃　体感 ${quantity(env.felt)}℃</div>
      <div class="effort">${sea ? '泳力' : '体力'}<i style="--effort:${w.passage.stamina}%"></i><b>${Math.round(w.passage.stamina)}</b></div>
     </div>
     ${risk ? `<div class="care-advice">${icon('warning', 18)}${risk}</div>` : ''}
     ${notes(`${why.join('、') || '状态平稳'}。工作耗时为平时的 ${Math.round(efficiency(w) * 100)}%。${sea ? '留意泳力，及时上岸。' : ''}`)}
     <div class="readings">${rows}</div>
     ${notes(sea ? '变化按原地踩水估算，已计入散热与疲劳。点读数查看建议。' : '每小时变化按静止状态估算。点开读数查看照护建议。')}
     ${w.atlas.current ? btn('atlas', '航线与免费回营', 'compass', 'soft wide') : ''}
     <div class="twins">${btn('log', '日志', 'logbook')}${btn('bag', '背包', 'bag', 'primary')}</div>
    </div>`,
    'wellness',
  )
}

/** Show the source of a missing ingredient without disclosing unseen deposit locations. */
export function sourceScreen(w: World, id: string, needed: number) {
  const p = w.player,
    have = amount(p.bag, id),
    shortage = needed - have
  const r = recipes.find((q) => q.out === id)
  const stock = amount(w.store, id)
  const known = w.objects
    .filter((o) => w.known.includes(o.id) && nodes[o.kind]?.yield[id])
    .sort((a, b) => Number(!a.stock) - Number(!b.stock) || dist(a, p) - dist(b, p))
  const sources = Object.entries(nodes).filter(([, n]) => n.yield[id])
  const raw = sources
    .map(
      ([k, n]) => `<div class="subcard"><h3>${tile(k, 28, true)}${n.name}</h3>
      ${line('本岛', w.objects.some((o) => o.kind === k) ? '有分布' : '未见分布')}
      ${line('常见地区', n.marine ? '近岸水下 · 游近采集' : regions[n.area].name)}
      ${line('每次采集', `${itemName(id)} ×${n.yield[id]}`)}
      ${line('需要', n.tool ? itemName(n.tool) : '可徒手采集')}
      ${n.tool && !p.tools[n.tool] ? btn(`recipe:${n.tool}`, `查看${itemName(n.tool)}配方`, 'hammer', 'soft') : ''}
    </div>`,
    )
    .join('')
  const batches = r ? Math.ceil(shortage / r.count) : 0
  const cost = r ? Object.fromEntries(Object.entries(r.cost).map(([k, n]) => [k, n * batches])) : {}
  const plan = r
    ? `<div class="subcard">
    <h3>${r.place} · 做 ${batches} 次</h3>
    ${costs(p.bag, cost)}
    ${btn(`recipe:${id}`, '打开配方', 'hammer', 'primary wide')}
  </div>`
    : ''
  const stops = known
    .slice(0, 4)
    .map((o) => {
      const where = currentName(w, o)
      const label = o.stock
        ? `${where} · ${assetName(o.kind)} ×${o.stock}`
        : `${where} · 约 ${Math.max(0, o.next - w.clock)} 分钟后恢复`
      return btn(`travel:${o.id}`, label, 'compass', 'soft wide small')
    })
    .join('')
  return heading(
    `还缺 ${shortage} 份${itemName(id)}`,
    'compass',
    `<div class="stack">
    <div class="intro seafoam">${tile(id, 34)}<p>${items[id].info}</p></div>
    ${stock ? btn(atCamp(w) ? 'store' : 'camp', `仓库还有 ${stock} 份 · ${atCamp(w) ? '取用' : '回营'}`, 'box', 'wide soft') : ''}
    ${plan}
    ${stops ? `<h3>已记下的地点</h3>${stops}` : raw ? notes('还没有记下具体位置。探索时，靠近的资源会自动标在地图上。') : ''}${raw}
    ${btn('back', '返回清单', 'back', 'plain')}
  </div>`,
    'compact',
  )
}
