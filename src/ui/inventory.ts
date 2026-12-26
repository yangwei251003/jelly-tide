import { type World, atCamp, capacity, level, type Placed } from '../game/state'
import { amount, items, itemName, recipes, weaponStats, type Bag, vitals, type Stat } from '../data/catalog'
import { dist } from '../core/math'
import { assetName, builds, nodes } from '../data/world'
import { regions, regionAt } from '../data/regions'
import { recipePlan, load, repairCost, storeCapacity, threat } from '../game/actions'
import { condition, duration, efficiency } from '../game/time'
import type { MenuState } from './system'
import { icon, tile } from './icons'
import { line, btn, badge, heading, notes, costs, effects, statIcons, tabs } from './parts'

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
function itemGrid(w: World, keys: string[], selected: string, mode: 'inventory' | 'craft' | 'building') {
  if (!keys.length && mode === 'craft')
    return `<div class="empty">${icon('hammer', 40)}<b>还没有能做的配方</b>换到“全部”，点红色材料标签查看获取方法。</div>`
  if (!keys.length)
    return `<div class="empty">${icon('bag', 44)}<b>这个口袋还是空的</b>采集岛上的材料，或到制作页看看。</div>`
  return `<div class="inventory-grid">${keys
    .map((k) => {
      const tool = w.player.tools[k]
      const count = amount(w.player.bag, k)
      const r = recipes.find((r) => r.out === k)
      const plan = r && recipePlan(w, r)
      const active = mode === 'craft' && plan && !plan.error
      const status =
        mode === 'inventory'
          ? tool
            ? `耐久 ${tool}`
            : `× ${count}`
          : mode === 'craft'
            ? plan?.unavailable
              ? '待解锁'
              : active
                ? '可制作'
                : count
                  ? `持有 ${count}`
                  : '需材料'
            : `${w.objects.filter((o) => o.kind === k).length} 座`
      return `<button class="item-cell ${k === selected ? 'is-selected' : ''}" data-act="choose:${k}" aria-pressed="${k === selected}" aria-label="${mode === 'building' ? assetName(k) : itemName(k)}">
    ${tile(k, 27)}<strong>${mode === 'building' ? assetName(k) : itemName(k)}</strong>
    <small class="${active ? 'green' : ''}">${status}</small>${w.player.weapon === k ? `<i>${icon('check', 13)}</i>` : ''}</button>`
    })
    .join('')}</div>`
}
export function bagScreen(w: World, m: MenuState, crafting = false) {
  const p = w.player
  const classes = crafting ? ['全部', '可做', ...inventoryClasses.slice(2)] : inventoryClasses
  const keys =
    crafting && m.tab === 1
      ? recipes.filter((r) => !recipePlan(w, r).error).map((r) => r.out)
      : (crafting ? recipes.map((r) => r.out) : [...Object.keys(p.tools), ...Object.keys(p.bag)]).filter(
          (k) => !m.tab || items[k].type === classes[m.tab],
        )
  const k = keys.includes(m.selected) ? m.selected : keys[0]
  const item = items[k],
    r = recipes.find((r) => r.out === k),
    wp = weaponStats[k]
  const material = items[k]?.type === '材料' || item?.type === '加工'
  const detail = () => {
    if (!item) return notes('采集新资源可以丰富行囊。')
    const header = `<div class="item-name">${tile(k, 32)}<div><h3>${item.name}</h3>${badge(item.type, labelColours[item.type])}</div></div>
    <p>${item.info}</p>
    ${item.use ? `<div class="effect">${effects(item.use)}</div>` : ''}
    ${wp ? line('伤害 / 距离', `${wp.power} / ${wp.range}`) + line('前摇 / 冷却', `${wp.windup} / ${wp.cd} 秒`) : ''}`
    if (crafting && r) {
      const { time, error } = recipePlan(w, r)
      return `${header}${line('工位', r.place)}${line('耗时', `${time} 分钟`)}
      <div><h4>制作材料</h4>${costs(p.bag, r.cost)}</div>
      ${error ? notes(error) : ''}
      ${btn(`craft:${k}`, `制作${itemName(k)}${r.count > 1 ? ` ×${r.count}` : ''}`, 'hammer', 'primary wide', error ? 'disabled' : '')}
      ${btn('toggleBag', '查看行囊', 'bag', 'plain small')}`
    }
    const t = p.tools[k]
    const equipped = p.weapon === k
    const useFor = recipes
      .filter((r) => r.cost[k])
      .map((r) => itemName(r.out))
      .concat(
        Object.values(builds)
          .filter((b) => b.cost[k])
          .map((b) => b.name),
      )
    return `${header}
    ${material && useFor.length ? notes(`可用于 ${useFor.join('、')}`) : ''}
    ${t ? line('耐久', `${t} / ${item.life}`) : line('负重', `${quantity(item.weight * amount(p.bag, k))} 点`)}
    ${item.use ? btn(`eat:${k}`, `使用${item.name}`, 'check', 'primary wide') : ''}
    ${wp ? btn(`equip:${equipped ? 'hand' : k}`, equipped ? '切回徒手' : `装备${item.name}`, 'attack', 'primary wide') : ''}
    ${t && item.life && t < item.life ? `<div>${notes('在工作台修理 · 12 分钟')}${costs(p.bag, repairCost(k))}</div>${btn(`repair:${k}`, '修复耐久', 'hammer', 'soft')}` : ''}
    ${!t && storeCapacity(w) && atCamp(w) ? btn(`storePut:${k}`, '存入储物箱', 'box', 'soft') : ''}
    ${!t ? btn(`drop:${k}`, '丢弃一份', 'trash', 'plain small') : ''}`
  }
  return heading(
    crafting ? '制作工坊' : '随身行囊',
    crafting ? 'hammer' : 'bag',
    `<div class="stack">
  <div class="between"><span class="weight">${icon('bag', 18)}负重 ${quantity(load(w))} / ${capacity(w)}</span>
   ${btn('toggleBag', crafting ? '行囊' : '制作', crafting ? 'bag' : 'hammer', 'small soft')}</div>
  ${tabs('tab', classes, classes[m.tab])}
  <div class="split"><div class="item-list">${itemGrid(w, keys, k, crafting ? 'craft' : 'inventory')}</div><article class="detail">${detail()}</article></div>
 </div>`,
    'wide-panel',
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
    'wide-panel',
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
export function restScreen(w: World) {
  const bed = level(w, 'bed')
  const rate = condition(w, true).rate
  const hungry = w.player.stats.food < 27 || w.player.stats.water < 29
  return heading(
    '今晚住在这里',
    'moon',
    `<div class="stack">
  <div class="intro apricot">${icon('bed', 41)}<div><strong>${['营火边的睡袋', '贝壳床', '绵绵床'][bed]}</strong>
   <p>每小时疲劳 ${quantity(rate.tired)}，精神 +${quantity(rate.mind)}。${bed ? '暖呼呼的。' : '造一张床，睡醒更有精神。'}</p></div></div>
  ${hungry ? notes('有点饿或渴，建议先从背包里补充食物和水分。') : ''}
  ${
    atCamp(w)
      ? `<div class="twins">${[2, 4, 8, 12].map((h) => btn(`sleep:${h}`, `睡 ${h} 小时`, 'moon', h === 8 ? 'primary' : 'soft')).join('')}</div>
   ${w.raid && !w.raidWon ? btn('watch', '巡逻守夜', 'lamp', 'wide coral') : ''}`
      : btn('camp', '回营地', 'home', 'primary wide')
  }
  ${btn('bag', '整理行囊', 'bag', 'plain')}
  ${notes('睡眠会结算饥渴、天气和夜袭。清醒时可按 H 直接打开。')}
 </div>`,
    'compact',
  )
}
const care: Record<Stat, string> = {
  hp: '脱离战斗，吃热菜或安心入睡。归零后潮团会带你回营。',
  food: '烤椰露、红浆果或炖菜。饥饿影响精神，过久会引起内伤。',
  water: '喝淡水或椰露。炎热天气与奔跑会增加消耗。',
  mind: '摸摸岛灵，喝薄荷饮，或在吃饱后睡一觉。过低容易失手。',
  tired: '越高越累。回营入睡，奔跑和工作会增加疲劳。',
  temp: '低于 35℃ 或高于 38.55℃ 会造成内伤。烤火、外衣和热食能保暖。',
  wound: '绷带可以包扎。超过 22 点，伤口会持续恶化。',
  injury: '受寒、挨饿或外伤过重都会造成内伤。用药汤调理。',
}
import { currentName } from '../game/voyage'
import { riskStatus } from '../game/climate'
export function statusScreen(w: World) {
  const { why, rate, env } = condition(w)
  const s = w.player.stats
  return heading(
    '生存体征',
    'heart',
    `<div class="stack">
  <p>${currentName(w)} · 气温 ${quantity(env.outside)}℃，体感 ${quantity(env.felt)}℃</p>
  ${riskStatus(w) ? notes(riskStatus(w)) : ''}
  ${w.atlas.current ? btn('atlas', '选择航线或免费回营', 'compass', 'soft wide') : ''}
  ${notes(`${why.join('、') || '状态平稳'}。当前工作耗时为平时的 ${Math.round(efficiency(w) * 100)}%。以下为静止时的每小时变化。`)}
  ${(Object.keys(vitals) as Stat[])
    .map(
      (
        k,
      ) => `<div class="state-row"><div>${icon(statIcons[k], 21)}<b>${vitals[k]} ${quantity(s[k])}${k === 'temp' ? '℃' : ''}</b>
   ${badge(`${(rate[k] > 0 ? '+' : '') + quantity(rate[k])}/时`)}</div>${notes(care[k])}</div>`,
    )
    .join('')}
  <div class="twins">${btn('log', '日志', 'logbook')}${btn('bag', '背包', 'bag', 'primary')}</div>
 </div>`,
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
  const sources = Object.values(nodes).filter((n) => n.yield[id])
  const raw = sources
    .map(
      (n) => `<div class="subcard"><h3>${n.name}</h3>
      ${line('常见地区', regions[n.area].name)}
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
      const where = w.atlas.current ? currentName(w) : regions[regionAt(o)].name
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
    ${plan}${raw}
    ${stops ? `<h3>已记下的地点</h3>${stops}` : raw ? notes('还没有记下具体位置。探索时，靠近的资源会自动标在地图上。') : ''}
    ${btn('back', '返回清单', 'back', 'plain')}
  </div>`,
    'compact',
  )
}
