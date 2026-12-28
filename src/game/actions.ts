import { warmth } from '../data/provisions'
import { dist, clamp } from '../core/math'
import {
  add,
  amount,
  bagText,
  canPay,
  itemName,
  items,
  mass,
  missing,
  recipes,
  weaponStats,
  type Bag,
  type Recipe,
} from '../data/catalog'
import { assetName, builds, nodes } from '../data/world'
import { home } from '../data/regions'
import {
  type Placed,
  type World,
  level,
  near,
  day,
  learn,
  log,
  atCamp,
  capacity,
  object,
  findBy,
} from './state'
import { no, yes, type Send, type Result } from './events'
import { siteError } from './navigation'
import { advance, applyState, duration, cropMinutes, wear } from './time'

export const load = (w: World) => mass(w.player.bag)
export function threat(w: World) {
  return (
    w.mode === 'survival' &&
    (w.enemies.some((e) => !['dead', 'idle', 'return'].includes(e.intent) && dist(e, w.player) < 9) ||
      w.player.attack > 0 ||
      w.bolts.some((b) => b.foe))
  )
}
export function excess(w: World, goods: Bag, paid: Bag = {}) {
  const over = load(w) - mass(paid) + mass(goods) - capacity(w)
  return over > 0.0001 ? Number(over.toFixed(3)) : 0
}
export function room(w: World, goods: Bag, paid: Bag = {}) {
  return !excess(w, goods, paid)
}
export function collectPlan(w: World, o: Placed) {
  const meta = nodes[o.kind]
  const angling = !!w.player.tools.rod && 'fish' in meta.yield
  const tool = angling ? 'rod' : meta.tool || (w.player.tools[meta.bonus] ? meta.bonus : '')
  const benefit = !!(tool && meta.bonus === tool)
  const timber = ['cedar', 'sap', 'drift', 'cane'].includes(o.kind)
  const time = duration(
    w,
    meta.minutes *
      (angling ? 0.44 : benefit ? 0.58 : 1) *
      (w.weather === 3 ? 1.27 : 1) *
      (timber ? 1.15 : 1),
  )
  const goods = { ...meta.yield }
  const first = Object.keys(goods)[0]
  if (angling) goods.fish += 2
  else if (benefit) goods[first]++
  if (w.weather === 1 && ['herb', 'mint', 'palm'].includes(o.kind)) goods[first]++
  const error = !near(w, o)
    ? '再靠近一些'
    : w.mode === 'creative'
      ? ''
      : o.stock <= 0
        ? `尚未再生，约需 ${Math.max(1, o.next - w.clock)} 分钟`
        : tool && !w.player.tools[tool]
          ? `需要${itemName(tool)}`
          : !room(w, goods)
            ? `背包满了，请腾出 ${excess(w, goods)} 点负重`
            : ''
  return { goods, tool, time, error }
}
export function collect(w: World, o: Placed, send: Send) {
  if (!nodes[o.kind] || findBy(w, o.id) !== o) return no('资源已变化')
  const { error, goods, tool, time } = collectPlan(w, o)
  if (error) return no(error)
  const p = w.player
  if (w.mode === 'creative') {
    if (room(w, goods)) add(p.bag, goods)
    learn(w.book.nodes, o.kind)
    send({ type: 'effect', at: o, cue: 'pickup', id: o.id, text: bagText(goods) })
    return yes(`已观察 · ${assetName(o.kind)}`)
  }
  o.stock--
  if (o.id.startsWith('pelt-')) w.objects.splice(w.objects.indexOf(o), 1)
  else if (!o.next) o.next = w.clock + nodes[o.kind].regen
  if (tool) wear(w, tool, send)
  add(p.bag, goods)
  learn(w.book.nodes, o.kind)
  learn(w.known, o.id)
  applyState(w, { tired: 1.3 + time * 0.047 }, '采集用力')
  const text = `${bagText(goods)} · ${time} 分钟`
  log(w, `采集${assetName(o.kind)}，获得 ${text}`)
  send({ type: 'effect', at: o, cue: 'pickup', id: o.id, text: `+${bagText(goods)}` })
  send({ type: 'change', what: 'world' })
  if (w.lesson === 1) w.lesson = w.player.tools.axe ? 3 : 2
  advance(w, time, '采集', send)
  return yes(text)
}
export function recipePlan(w: World, r: Recipe) {
  const p = w.player,
    it = items[r.out],
    tool = it.type === '装备'
  const unavailable =
    r.place === '二级工作台' && level(w, 'bench') < 2
      ? '升级工作台后解锁'
      : r.place === '绒芽' && !w.friends.find((f) => f.id === 'sprig')?.rewarded
        ? '帮助绒芽后解锁'
        : r.place !== '随身' && !atCamp(w)
          ? '回营地制作'
          : r.place.includes('工作台') && !level(w, 'bench')
            ? '需要工作台'
            : r.place === '营火' && !level(w, 'fire')
              ? '需要营火'
              : ''
  const enough = canPay(p.bag, r.cost)
  const error =
    unavailable ||
    (tool && p.tools[r.out]
      ? '已经装备，可在背包修理'
      : !enough
        ? `缺少 ${missing(p.bag, r.cost)}`
        : !tool && !room(w, { [r.out]: r.count }, r.cost)
          ? `还需腾出 ${excess(w, { [r.out]: r.count }, r.cost)} 点负重`
          : '')
  const boost =
    r.place === '营火' && level(w, 'fire') > 1
      ? 0.65
      : r.place.includes('工作台') && level(w, 'bench') > 1
        ? 0.8
        : 1
  return { time: duration(w, r.minutes * boost), error, unavailable }
}
export function craft(w: World, id: string, send: Send) {
  const r = recipes.find((v) => v.out === id)
  if (!r) return no('未知配方')
  const { time, error } = recipePlan(w, r)
  if (error) return no(error)
  const p = w.player
  add(p.bag, r.cost, -1)
  if (items[id].life) {
    p.tools[id] = items[id].life
    if (weaponStats[id]) p.weapon = id
  } else add(p.bag, { [id]: r.count })
  learn(w.book.recipes, id)
  if (w.lesson === 2 && id === 'axe') w.lesson = 3
  const text = `制成 ${itemName(id)} ×${r.count} · ${time} 分钟`
  log(w, `${text}，使用 ${bagText(r.cost)}`, '营地')
  send({ type: 'effect', cue: 'make', at: p, id: 'player', text: itemName(id) })
  advance(w, time, '制作', send)
  return yes(text)
}
export function repair(w: World, id: string, send: Send) {
  const max = items[id]?.life,
    r = recipes.find((q) => q.out === id)
  if (!max || !r || !w.player.tools[id] || w.player.tools[id] >= max) return no('无需修理')
  if (!atCamp(w)) return no('回工作台修理')
  const cost = repairCost(id)
  if (!canPay(w.player.bag, cost)) return no(`缺少 ${missing(w.player.bag, cost)}`)
  add(w.player.bag, cost, -1)
  w.player.tools[id] = max
  log(w, `修理${itemName(id)}，使用 ${bagText(cost)}`, '营地')
  advance(w, 12, '制作', send)
  return yes(`已修好${itemName(id)}`)
}
export function repairCost(id: string) {
  const r = recipes.find((q) => q.out === id)
  return Object.fromEntries(
    Object.entries(r?.cost ?? {})
      .slice(0, 2)
      .map(([k]) => [k, 1]),
  )
}
export function consume(w: World, id: string, send: Send) {
  const item = items[id],
    p = w.player
  if (!item?.use || !p.bag[id]) return no(`没有可用的${itemName(id)}`)
  if (item.use.wound && p.stats.wound <= 0 && p.stats.hp === 100) return no('目前没有外伤')
  if (item.use.injury && p.stats.injury <= 0 && p.stats.hp === 100) return no('目前没有内伤')
  add(p.bag, { [id]: 1 }, -1)
  applyState(w, item.use, `使用${item.name}`)
  if (warmth[id]) p.warmUntil = Math.max(p.warmUntil, w.clock + warmth[id])
  send({ type: 'effect', at: p, cue: 'bubble', id: 'player', text: item.name })
  return yes(`已使用${item.name}`)
}
export function equip(w: World, id: string) {
  if (!weaponStats[id] || (id !== 'hand' && !w.player.tools[id])) return no('还没有这件武器')
  if (w.player.attack > 0) return no('出招结束后再切换')
  w.player.weapon = id
  return yes(`已切换为${weaponStats[id].name}`)
}
export function storeCapacity(w: World) {
  return w.objects.reduce((n, o) => n + (o.kind === 'chest' ? 50 * o.level : 0), 0)
}
export function transfer(w: World, id: string, n: number, to: 'bag' | 'store' | 'drop'): Result {
  const p = w.player
  if (!Number.isInteger(n) || n <= 0 || !items[id]) return no('数量无效')
  const source = to === 'bag' ? w.store : p.bag
  if (amount(source, id) < n) return no('数量不足')
  if (to !== 'drop' && (!atCamp(w) || !storeCapacity(w))) return no('需要在营地建好储物箱')
  if (to === 'store' && mass(w.store) + items[id].weight * n > storeCapacity(w)) return no('储物箱已满')
  if (to === 'bag' && !room(w, { [id]: n })) return no('背包已满')
  add(source, { [id]: n }, -1)
  if (to !== 'drop') add(to === 'bag' ? p.bag : w.store, { [id]: n })
  const text = `${({ drop: '丢弃', bag: '取出', store: '存入' })[to] + itemName(id)} ×${n}`
  log(w, text)
  return yes(text)
}
export function build(w: World, kind: string, x: number, z: number, angle: number, send: Send) {
  const meta = builds[kind]
  if (!meta || !atCamp(w) || threat(w)) return no('请先平安回到营地')
  if (!Number.isFinite(x + z + angle)) return no('位置无效')
  const a = object(
    kind,
    `b${w.serial}`,
    Math.round(x * 2) * 0.5,
    Math.round(z * 2) * 0.5,
    1,
    (Math.round(angle / (Math.PI / 2)) * Math.PI) / 2,
  )
  const error = siteError(w, a)
  if (error) return no(error)
  if (!canPay(w.player.bag, meta.cost)) return no(`缺少 ${missing(w.player.bag, meta.cost)}`)
  add(w.player.bag, meta.cost, -1)
  if (kind === 'dewpot' || kind === 'planter') a.next = w.clock + cropMinutes(a)
  w.objects.push(a)
  w.serial++
  const text = `建好${meta.name}`
  log(w, `${text}，使用 ${bagText(meta.cost)}`, '营地')
  send({ type: 'change', what: 'world' })
  send({ type: 'effect', at: a, cue: 'build', id: a.id, text })
  advance(w, duration(w, meta.minutes), '建造', send)
  send({ type: 'auto', why: text })
  return yes(text)
}
export function upgrade(w: World, o: Placed, send: Send) {
  const meta = builds[o.kind]
  if (!meta?.upgrade || o.level !== 1) return no('已达到最高等级')
  if (!atCamp(w) || !findBy(w, o.id)) return no('请先返回营地')
  if (!canPay(w.player.bag, meta.upgrade)) return no(`缺少 ${missing(w.player.bag, meta.upgrade)}`)
  add(w.player.bag, meta.upgrade, -1)
  o.level = 2
  if (o.kind === 'dewpot' || o.kind === 'planter')
    o.next = Math.min(o.next || Infinity, w.clock + cropMinutes(o))
  const text = `${meta.name}升至二级`
  log(w, `${text}，使用 ${bagText(meta.upgrade)}`, '营地')
  send({ type: 'change', what: 'world' })
  send({ type: 'effect', at: o, id: o.id, cue: 'build' })
  advance(w, duration(w, Math.round(meta.minutes * 1.3)), '建造', send)
  send({ type: 'auto', why: text })
  return yes(text)
}
export function service(w: World, o: Placed, send: Send) {
  if (!atCamp(w) || !['dewpot', 'planter'].includes(o.kind) || !findBy(w, o.id)) return no('请回营地')
  if (!o.stock) return no(`还需 ${Math.max(1, o.next - w.clock)} 分钟`)
  const extra = o.kind === 'dewpot' && w.player.tools.filter && room(w, { water: 2 })
  const goods: Bag =
    o.kind === 'dewpot'
      ? { water: extra ? 2 : 1 }
      : o.level > 1
        ? { herb: 1, root: 1, mint: 1 }
        : { herb: 1, root: 1 }
  if (!room(w, goods)) return no('背包已满')
  o.stock--
  if (extra) wear(w, 'filter', send)
  if (!o.next) o.next = w.clock + cropMinutes(o)
  add(w.player.bag, goods)
  log(w, `从${assetName(o.kind)}收取 ${bagText(goods)}`, '营地')
  send({ type: 'effect', at: o, cue: 'pickup', id: o.id })
  return yes(bagText(goods))
}
export function sleep(w: World, hours: number, send: Send) {
  if (!atCamp(w)) return no('请先回到营地')
  if (!Number.isInteger(hours) || hours < 1 || hours > 12) return no('可睡 1 至 12 小时')
  if (threat(w)) return no('附近有敌人，暂时不能入睡')
  w.player.x = home.x
  w.player.z = home.z
  if (w.lesson === 3) w.lesson = 4
  const start = day(w)
  if (!advance(w, hours * 60, '休息', send)) return yes('潮团守住了你')
  const f = w.friends.find((v) => v.id === 'tuan')
  if (f && f.bond >= 4 && f.helped !== day(w) && room(w, { water: 1 })) {
    f.helped = day(w)
    add(w.player.bag, { water: 1 })
    log(w, '潮团带回了一份淡水。', '岛灵')
  }
  if (start !== day(w)) log(w, `海面染上新的颜色。第 ${day(w)} 天，潮水准时赴约。`)
  send({ type: 'effect', at: w.player, cue: 'wake', id: 'player' })
  send({ type: 'auto', why: '睡醒' })
  return yes(`休息了 ${hours} 小时，疲劳 ${Math.round(w.player.stats.tired)}`)
}
export function watch(w: World, send: Send) {
  if (!atCamp(w) || !w.raid || w.raidWon) return no('现在没有夜袭')
  w.raidWon = true
  w.enemies = w.enemies.filter((e) => !e.raid)
  send({ type: 'change', what: 'world' })
  applyState(w, { tired: 9 }, '整夜巡逻')
  advance(w, clamp(1380 - (w.clock % 1440), 1, 120), '守夜', send)
  return yes('灯火赶走了不速之客')
}
export function salvage(w: World, id: string, send: Send) {
  const o = findBy(w, id)
  if (!o || !/^b\d+$/.test(id) || !builds[o.kind] || !atCamp(w) || threat(w)) return no('这处设施不能拆回')
  if (o.kind === 'chest' && mass(w.store) > storeCapacity(w) - 50 * o.level) return no('请先取出箱内物品')
  const materials = { ...builds[o.kind].cost }
  if (o.level > 1) add(materials, builds[o.kind].upgrade ?? {})
  if (!room(w, materials)) return no('背包空间不足以收回建材')
  add(w.player.bag, materials)
  w.objects.splice(w.objects.indexOf(o), 1)
  log(w, `收回${assetName(o.kind)} · ${bagText(materials)}`, '营地')
  send({ type: 'change', what: 'world' })
  advance(w, 10, '建造', send)
  return yes('材料已收回')
}
