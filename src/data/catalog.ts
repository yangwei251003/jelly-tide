import { campRecipes, forage, galley } from './provisions'
export type Bag = Record<string, number>
export const vitals = {
  hp: '生命',
  food: '饱腹',
  water: '水分',
  mind: '精神',
  tired: '疲劳',
  temp: '体温',
  wound: '外伤',
  injury: '内伤',
}
export type Stat = keyof typeof vitals
export type Vitals = Record<Stat, number>
export type Use = Partial<Vitals>
export type Item = {
  name: string
  type: '材料' | '饮食' | '药品' | '装备' | '加工'
  icon: string
  colour: string
  info: string
  weight: number
  use?: Use
  life?: number
}
function raw(name: string, icon: string, colour: string, info: string, weight = 1): Item {
  return { name, icon, colour, info, weight, type: '材料' }
}
function meal(name: string, icon: string, colour: string, info: string, use: Use, medicine = false): Item {
  return { name, icon, colour, info, use, weight: 1, type: medicine ? '药品' : '饮食' }
}
function tool(name: string, icon: string, colour: string, info: string, life: number): Item {
  return { name, icon, colour, info, life, weight: 2, type: '装备' }
}
function made(name: string, icon: string, colour: string, info: string, weight = 1): Item {
  return { name, icon, colour, info, weight, type: '加工' }
}
export const items: Record<string, Item> = {
  wood: raw('木料', 'log', '#bf7846', '海边的浮木。生火、支起工具架，也能扎成木排。'),
  dew: meal('椰露', 'coconut', '#bb773e', '椰树的甜汁。可以直接喝，烤过更暖。', { water: 16, food: 4 }),
  shell: raw('虹贝', 'shell', '#e58bb3', '潮线上的彩贝，可以磨成集露器和信标透镜。', 0.5),
  stone: raw('燧石', 'rock', '#5a9fc7', '断面锋利的黑石。敲开石缝，就能做成工具。'),
  fish: raw('青花鱼', 'fish', '#468bd1', '在海岸的浅湾捕获。炖熟再吃，也可以留给岛灵。'),
  mint: raw('薄荷', 'leaf', '#24b68b', '薄荷丘陵的清香叶片。用来提神。', 0.5),
  herb: raw('药草', 'sprout', '#75aa40', '对付伤痛的叶片，和淡水一起煎煮。', 0.5),
  vine: raw('藤丝', 'rope', '#9b9146', '丘陵和雨林都能找到。织布、搭桥、缠握把。', 0.5),
  root: raw('野薯', 'root', '#e48642', '来自薄荷丘陵。是炖菜的好材料，也能种在盆里。'),
  hard: raw('硬木', 'log', '#92533c', '需要斧头。雨林古木结实耐水，造船必备。', 1.25),
  resin: raw('琥珀树脂', 'drop', '#e59726', '来自雨林，点灯、黏合、密封船身。', 0.5),
  fruit: meal('红浆果', 'berry', '#e26987', '稀有的酸甜果实，雨林深处偶有生长。', {
    food: 25,
    water: 9,
    mind: 8,
  }),
  star: raw('星晶', 'spark', '#9864d0', '洞窟里的冷光矿晶，需要矿镐。', 0.5),
  ore: raw('雾银矿', 'gem', '#7389b0', '洞窟里的银色矿石，是锻造和升级的好材料。'),
  piece: raw('遗迹碎片', 'relic', '#9879c4', '边缘有凹槽，像是某种天线的零件。', 0.5),
  water: meal('淡水', 'drop', '#328ddd', '集露器出产，也可在营火旁收集蒸汽。', { water: 42 }),
  roast: meal('烤椰露', 'coconut', '#e98048', '温热的椰盅。喝完后保暖两小时。', {
    water: 24,
    food: 21,
    temp: 1.1,
  }),
  stew: meal('鱼薯炖菜', 'bowl', '#e36f42', '海风与泥土的香气。恢复饱腹并保暖三小时。', {
    food: 54,
    water: 11,
    hp: 6,
    temp: 1.4,
  }),
  tea: meal('薄荷饮', 'cup', '#27ae95', '清凉一口，驱散倦意，适合午后赶路。', {
    mind: 32,
    tired: -14,
    water: 23,
    temp: -0.6,
  }),
  wrap: meal('绷带', 'bandage', '#d49250', '包裹伤口，阻止外伤恶化。', { wound: -42, hp: 8 }, true),
  broth: meal(
    '药汤',
    'vial',
    '#b465b2',
    '调养低温、缺水或饥饿带来的内伤。',
    { injury: -43, hp: 15, mind: 6 },
    true,
  ),
  snack: meal('风干果片', 'berry', '#de5981', '和绒芽成为好朋友后学会。恢复精神与生命。', {
    food: 21,
    hp: 20,
    mind: 24,
  }),
  cloth: made('帆布', 'cloth', '#7289ce', '结实又轻巧。可做篷帆、吊床和防寒衣。'),
  ammo: made('石箭', 'arrows', '#4297cb', '猎弓与船弩每次射击消耗一枚。', 0.125),
  lens: made('星晶透镜', 'gem', '#9168d7', '以彩贝包裹星晶。能让散落的光重新聚拢。'),
  plank: made('防水船板', 'log', '#b66d47', '用琥珀树脂填实木孔，能抵挡风浪。'),
  ration: made('航海粮', 'box', '#c07a38', '将炖菜与浆果密封，是航程中的储备。'),
  axe: tool('石刃斧', 'axe', '#428b80', '砍硬木、提高拾木效率。也能近身应急。', 26),
  pick: tool('矿镐', 'pick', '#6677bb', '开采星晶和雾银矿，加快采集燧石。', 24),
  spear: tool('石尖长矛', 'spear', '#ca7a43', '长距离突刺，击退来袭者。保持两步的距离。', 38),
  bow: tool('猎弓', 'bow', '#9771ba', '蓄力射出石箭，射程远，起手稍慢。', 42),
  coat: tool('防寒衣', 'coat', '#d88164', '自动披上。在寒冷环境中减少失温，受寒时每小时消耗一点。', 48),
  lamp: tool('煤油提灯', 'lamp', '#e9a022', '在洞窟或夜间自动亮起。每小时消耗一点。首次开洞门需要它。', 42),
  ...forage,
  ...galley,
  pack: tool('藤编背架', 'bag', '#ae7b44', '增加 24 点负重。随身携带即可生效。', 1),
}
export type Recipe = {
  out: string
  cost: Bag
  minutes: number
  place: '随身' | '营火' | '工作台' | '二级工作台' | '绒芽'
  count: number
}
const mix = (
  out: string,
  cost: Bag,
  minutes: number,
  place: Recipe['place'] = '随身',
  count = 1,
): Recipe => ({ out, cost, minutes, place, count })
export const recipes = [
  mix('axe', { wood: 2, stone: 1 }, 16),
  mix('pick', { wood: 2, stone: 3, vine: 1 }, 25, '工作台'),
  mix('spear', { wood: 3, stone: 2, vine: 1 }, 22, '工作台'),
  mix('bow', { hard: 2, vine: 4, resin: 1 }, 34, '工作台'),
  mix('ammo', { stone: 1, dew: 1 }, 9, '随身', 8),
  mix('cloth', { vine: 3 }, 18, '工作台'),
  mix('coat', { cloth: 2, herb: 2 }, 36, '工作台'),
  mix('lamp', { resin: 2, shell: 2, wood: 1 }, 21, '工作台'),
  mix('pack', { cloth: 1, vine: 3, wood: 2 }, 26, '工作台'),
  mix('water', { dew: 2 }, 12, '营火', 2),
  mix('roast', { dew: 1 }, 10, '营火'),
  mix('stew', { root: 1, fish: 1, dew: 1 }, 24, '营火'),
  mix('tea', { water: 1, mint: 2 }, 12, '营火'),
  mix('wrap', { vine: 1, herb: 1 }, 10, '随身'),
  mix('broth', { water: 1, herb: 2, mint: 1 }, 19, '营火'),
  mix('snack', { fruit: 1, mint: 1 }, 13, '绒芽', 2),
  mix('plank', { hard: 3, resin: 1 }, 28, '工作台'),
  mix('ration', { stew: 1, fruit: 1 }, 16, '营火'),
  ...campRecipes,
  mix('lens', { star: 3, shell: 3, resin: 1 }, 45, '二级工作台'),
]
export const itemName = (id: string) => items[id]?.name ?? id
export const amount = (bag: Bag, id: string) => bag[id] ?? 0
export const bagText = (bag: Bag) =>
  Object.entries(bag)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `${itemName(id)} ×${n}`)
    .join('、')
export const canPay = (bag: Bag, cost: Bag) => Object.entries(cost).every(([id, n]) => amount(bag, id) >= n)
export function add(bag: Bag, goods: Bag, sign = 1) {
  for (const [id, n] of Object.entries(goods)) {
    const total = amount(bag, id) + n * sign
    if (total > 0) bag[id] = total
    else delete bag[id]
  }
}
export function mass(bag: Bag) {
  return Object.entries(bag).reduce((sum, [k, v]) => sum + (items[k]?.weight ?? 0) * v, 0)
}
export function missing(bag: Bag, cost: Bag) {
  return bagText(Object.fromEntries(Object.entries(cost).map(([k, v]) => [k, v - amount(bag, k)])))
}
export const weaponStats: Record<
  string,
  { name: string; range: number; power: number; windup: number; cd: number; push: number }
> = {
  hand: { name: '徒手', range: 1.56, power: 8, windup: 0.12, cd: 0.54, push: 0.23 },
  axe: { name: '石刃斧', range: 1.91, power: 15, windup: 0.22, cd: 0.71, push: 0.39 },
  pick: { name: '矿镐', range: 1.8, power: 17, windup: 0.32, cd: 0.92, push: 0.44 },
  spear: { name: '石尖长矛', range: 3.03, power: 24, windup: 0.21, cd: 0.78, push: 1.09 },
  cleaver: { name: '开路刀', range: 2.22, power: 38, windup: 0.28, cd: 0.87, push: 0.9 },
  crossbow: { name: '船弩', range: 10.3, power: 51, windup: 0.42, cd: 1.64, push: 0.84 },
  bow: { name: '猎弓', range: 8.85, power: 29, windup: 0.36, cd: 1.13, push: 0.42 },
}
