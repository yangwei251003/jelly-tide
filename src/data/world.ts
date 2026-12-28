import type { Bag } from './catalog'
import { nativeBeasts, type Beast } from './fauna'
import { marks } from './charts'
export const tune = {
  minuteRate: 2.46,
  walk: 3.56,
  sprint: 5.54,
  dodgeSpeed: 8.25,
  dodgeTime: 0.255,
  dodgeCooldown: 1.61,
  capacity: 44,
  extraPack: 24,
  safe: 6.6,
  reach: 2.15,
  saveVersion: 4,
  history: 80,
  awake: { food: 3.21, water: 3.74, tired: 3.74, mind: 0.97 },
  rest: { food: 1.43, water: 1.65, tired: -9.3, mind: -7.2 },
  runCost: 1.3,
  hot: 38.55,
  cold: 35,
  heatResponse: 0.387,
  coldResponse: 0.348,
  bodyRest: 36.62,
  lowFood: 16,
  lowWater: 17,
  stress: 3.2,
  bleeding: 22,
  woundLoss: 4.6,
  internalLoss: 6,
  thirstLoss: 7.6,
  minutesInDay: 1440,
  start: 420,
  raidStart: 21 * 60,
  raidEnd: 23 * 60,
  warning: 16 * 60,
}
export const weatherNames = ['晴', '雨', '寒潮', '风暴']
export const weatherOffset = [0, -5, -13, -9]
export const skyStyles = ['自然', '落日', '海雾', '暮蓝']
export type Resource = {
  marine?: boolean
  name: string
  yield: Bag
  minutes: number
  regen: number
  stock: number
  tool: string
  bonus: string
  area: number
  radius: number
}
function resource(
  name: string,
  area: number,
  yielded: Bag,
  minutes: number,
  regen: number,
  stock: number,
  tool = '',
  bonus = '',
  radius = 0.44,
): Resource {
  return { name, area, yield: yielded, minutes, regen: regen * 60, stock, tool, bonus, radius }
}
export const nodes: Record<string, Resource> = {
  musselBed: { ...resource('青口礁', 1, { mussel: 3 }, 12, 6, 3, '', '', 0.37), marine: true },
  shrimpGrass: { ...resource('甜虾草甸', 1, { prawn: 2 }, 16, 7, 3, '', 'handnet', 0.35), marine: true },
  tidePool: {
    ...resource('蟹礁', 1, { crabmeat: 1, seaSalt: 1 }, 16, 9, 2, '', 'handnet', 0.39),
    marine: true,
  },
  seaGarden: { ...resource('海菜林', 1, { laver: 3 }, 12, 6, 2, '', 'handnet', 0.4), marine: true },
  pearlBed: {
    ...resource('珍珠母', 1, { pearlGem: 1, shell: 1 }, 22, 16, 2, '', 'goggles', 0.36),
    marine: true,
  },
  urchinBed: { ...resource('海胆岩', 1, { urchin: 2 }, 17, 8, 2, '', 'goggles', 0.36), marine: true },
  deepShoal: { ...resource('游鱼群', 1, { fish: 2 }, 23, 7, 3, '', 'rod', 0.44), marine: true },
  saltPan: resource('天然盐洼', 1, { seaSalt: 3, glass: 1 }, 9, 8, 2, '', '', 0.36),
  limeTree: resource('岛柠', 2, { citrus: 3 }, 10, 10, 2, '', '', 0.44),
  hive: resource('蜜巢木', 3, { honey: 2 }, 19, 14, 2, '', '', 0.43),
  logcap: resource('菌木', 3, { mushroom: 3 }, 10, 7, 3, '', '', 0.41),
  cane: resource('细竹丛', 2, { bamboo: 3 }, 18, 9, 3, '', 'axe', 0.42),
  rhizome: resource('山姜苗', 2, { ginger: 3 }, 13, 8, 2, '', '', 0.32),
  hazel: resource('胡桃枝', 3, { walnut: 3 }, 13, 9, 2, '', '', 0.4),
  millet: resource('野麦田', 2, { grain: 4 }, 14, 9, 3, '', '', 0.4),
  bulrush: resource('白穗芦', 1, { reedfiber: 4 }, 11, 6, 3, '', '', 0.41),
  roost: resource('弃鸟巢', 1, { feathers: 3 }, 7, 8, 2, '', '', 0.32),
  trapper: resource('旧猎架', 3, { hide: 1, fat: 1 }, 18, 12, 2, '', '', 0.4),
  wreckage: resource('拆船堆', 1, { scrap: 3, tin: 1, wire: 1 }, 22, 10, 3, '', 'pick', 0.48),
  floatBox: resource('渔具箱', 1, { cork: 3, wire: 1, glass: 1 }, 14, 9, 3, '', '', 0.44),
  hearth: resource('废火塘', 1, { ash: 3, tin: 1 }, 8, 9, 2, '', '', 0.4),
  drift: resource('漂流木', 1, { wood: 3 }, 12, 5, 3, '', 'axe'),
  palm: resource('椰树', 1, { dew: 3 }, 14, 6, 3, '', 'axe', 0.47),
  shell: resource('虹贝滩', 1, { shell: 2 }, 9, 5, 3),
  stone: resource('燧石堆', 1, { stone: 3 }, 15, 7, 3, '', 'pick'),
  shoal: resource('浅滩鱼群', 1, { fish: 2 }, 26, 7, 2, '', 'spear', 0.2),
  mint: resource('薄荷丛', 2, { mint: 3 }, 11, 5, 3),
  herb: resource('银叶药草', 2, { herb: 3 }, 14, 7, 2),
  vine: resource('垂丝藤', 2, { vine: 4 }, 16, 6, 3, '', 'axe'),
  root: resource('野薯苗', 2, { root: 3 }, 15, 8, 3),
  cedar: resource('年轮古木', 3, { hard: 3 }, 31, 11, 3, 'axe', '', 0.63),
  sap: resource('琥珀木', 3, { resin: 2 }, 24, 10, 3, 'axe', '', 0.52),
  berry: resource('浆果丛', 3, { fruit: 2 }, 19, 12, 2, '', '', 0.47),
  crystal: resource('星晶簇', 4, { star: 2 }, 27, 14, 2, 'pick', '', 0.56),
  ore: resource('雾银脉', 4, { ore: 3 }, 33, 12, 2, 'pick'),
  relic: resource('残缺刻盘', 4, { piece: 2 }, 29, 14, 2, 'pick'),
}
export type Building = {
  name: string
  icon: string
  cost: Bag
  minutes: number
  radius: number
  effect: string
  upgrade?: Bag
  benefit?: string
}
export const builds: Record<string, Building> = {
  bed: {
    name: '贝壳床',
    icon: 'bed',
    cost: { wood: 3, vine: 2 },
    minutes: 35,
    radius: 0.99,
    effect: '睡眠恢复额外提高 36%，不再受地面湿气影响。',
    upgrade: { cloth: 1, hard: 2 },
    benefit: '绵绵床，恢复提高 68%，睡眠再添 4℃ 暖意。',
  },
  fire: {
    name: '星火篝火',
    icon: 'fire',
    cost: { stone: 3, wood: 2 },
    minutes: 23,
    radius: 0.72,
    effect: '供热、照明和烹煮。',
    upgrade: { stone: 4, hard: 1 },
    benefit: '挂锅，烹煮节省 35% 时间，温暖范围扩大。',
  },
  bench: {
    name: '工作台',
    icon: 'hammer',
    cost: { wood: 5, stone: 3 },
    minutes: 42,
    radius: 0.89,
    effect: '制作远行工具和船板。',
    upgrade: { hard: 3, resin: 2, stone: 4 },
    benefit: '精工台，解锁星晶透镜，工具制作节省 20% 时间。',
  },
  dewpot: {
    name: '集露器',
    icon: 'drop',
    cost: { shell: 3, wood: 2, stone: 2 },
    minutes: 34,
    radius: 0.67,
    effect: '每 4 小时收集 1 份淡水，最多 4 份。',
    upgrade: { shell: 3, resin: 2 },
    benefit: '双层叶杯，每 2 小时一份，最多 8 份。',
  },
  planter: {
    name: '种植盆',
    icon: 'sprout',
    cost: { wood: 3, root: 1, herb: 1 },
    minutes: 34,
    radius: 0.73,
    effect: '每 8 小时长出块茎和药草，可收获 3 次后再积累。',
    upgrade: { hard: 2, herb: 2 },
    benefit: '双层花圃，每 5 小时可收获，多产薄荷。',
  },
  chest: {
    name: '储物箱',
    icon: 'box',
    cost: { wood: 4, stone: 1 },
    minutes: 21,
    radius: 0.74,
    effect: '提供 50 点营地仓储，不受昏迷和夜袭影响。',
    upgrade: { hard: 2, resin: 1 },
    benefit: '每只大箱提供 100 点仓储。',
  },
  fence: {
    name: '木桩围栏',
    icon: 'fence',
    cost: { wood: 2 },
    minutes: 14,
    radius: 0.78,
    effect: '每段拦截一份夜袭损失，三段即可守住营地。',
  },
  slip: {
    name: '修船坞',
    icon: 'boat',
    cost: { wood: 6, stone: 4, vine: 2 },
    minutes: 47,
    radius: 1.04,
    effect: '晾晒船板，在岸边的破船旁开始分段修船。',
  },
}
export const gateCosts: Bag[] = [
  { wood: 5, vine: 4 },
  { hard: 2, resin: 1 },
  { cloth: 2, ore: 3, hard: 2 },
]
export const boatSteps = [
  { name: '补好龙骨', cost: { plank: 3, stone: 4 } as Bag, minutes: 79, text: '让船脊重新连成一线。' },
  {
    name: '立桅缝帆',
    cost: { hard: 5, cloth: 4, vine: 4 } as Bag,
    minutes: 114,
    text: '帆的内侧绣着营地的星星。',
  },
  {
    name: '封住缝隙',
    cost: { plank: 2, resin: 4, shell: 3 } as Bag,
    minutes: 76,
    text: '填好最后一道漏水的缝。',
  },
  {
    name: '装载水粮',
    cost: { ration: 4, water: 6, cloth: 1 } as Bag,
    minutes: 45,
    text: '装满水囊和四包航海粮。',
  },
]
export const beaconCost: Bag = { piece: 4, lens: 2, ore: 4 }
export const chargeCost: Bag = { star: 3, resin: 2 }
export const enemies: Record<string, Beast> = {
  crab: {
    name: '礁岸蟹',
    move: 'bite',
    hp: 43,
    power: 11,
    reach: 1.6,
    speed: 1.87,
    sight: 4.36,
    lead: 0.63,
    pause: 1.35,
    loot: { shell: 1, fish: 1 },
    tip: '先横移再双钳夹击。后退一步，等它落空。',
  },
  puff: {
    name: '刺水母',
    move: 'throw',
    hp: 52,
    power: 12,
    reach: 5.8,
    speed: 1.66,
    sight: 6.4,
    lead: 0.91,
    pause: 2.12,
    loot: { star: 1 },
    tip: '会保持距离，向预瞄位置发射光泡。侧移躲开。',
  },
  thorn: {
    name: '野猪',
    move: 'rush',
    hp: 79,
    power: 16,
    reach: 4.14,
    speed: 2.05,
    sight: 5.12,
    lead: 0.83,
    pause: 1.72,
    loot: { fruit: 1, resin: 1 },
    tip: '低头后沿直线突进。向侧面闪避，再用矛反击。',
  },
  warden: {
    name: '铃塔守卫',
    move: 'sweep',
    hp: 155,
    power: 22,
    reach: 3.52,
    speed: 2.23,
    sight: 6.75,
    lead: 1.14,
    pause: 1.52,
    loot: { star: 2, piece: 2 },
    tip: '交替释放环形冲击和三枚光弹。蓄力时退到光圈外。',
  },
  ...nativeBeasts,
}
export const spirits: Record<
  string,
  { name: string; food: string; request: Bag; story: string; reward: string; thanks: string }
> = {
  tuan: {
    name: '潮团',
    food: 'dew',
    request: { shell: 1 },
    story: '“那片粉红色的贝壳不见了。没有它，我听不见浪回家的声音。”',
    reward: '跟随并提示附近资源。升到二级后，每天第一次睡醒带回一份淡水。',
    thanks: '它把虹贝贴到你耳边。潮声里，又多了一串轻快的脚步。',
  },
  sprig: {
    name: '绒芽',
    food: 'mint',
    request: { herb: 2 },
    story: '“上次下雨，窝里的小苗都着凉了。能不能帮我找两片银叶？”',
    reward: '赠送风干果片配方。二级后每天帮忙照料一次花圃。',
    thanks: '新叶在它头顶展开，露出一张带果香的食谱。',
  },
  pearl: {
    name: '铃珠',
    food: 'fruit',
    request: { star: 1 },
    story: '“风铃唱不全了。用一颗星晶，就能补上那道缺口。”',
    reward: '记录铃塔音序。二级后安抚守卫，让它的攻击放慢。',
    thanks: '“第一颗是浪花，第二颗是星，最后一颗是新叶。记住了吗？”',
  },
}
export const legacyNames = ['从零出发', '漂流补给', '潮团的虹贝', '航行者背架']
export const extras: Record<string, string> = {
  ...marks,
  tarn: '记录筒',
  pine: '风松',
  ashTree: '焦木',
  reed: '盐芦',
  column: '节理岩',
  ice: '浮冰',
  skeleton: '残船肋骨',
  kelp: '海带',
  hut: '防雨棚',
  dock: '海边栈道',
  boat: '远洋帆船',
  rock: '海蚀岩',
  geode: '洞窟岩柱',
  coral: '红珊瑚',
  flowers: '海盐小花',
  bush: '圆叶丛',
  starfish: '海星',
  bell: '听风铃',
  arch: '星晶拱门',
  signal: '潮汐信标',
  obelisk: '回响石碑',
  bridge: '漂木桥',
  broken: '断桥桩',
  lift: '缆绳架',
  ruan: '潮生体',
  tuan: '潮团',
  sprig: '绒芽',
  pearl: '铃珠',
}
export const assetName = (id: string) =>
  builds[id]?.name ?? nodes[id]?.name ?? extras[id] ?? enemies[id]?.name ?? id
export const library = [...Object.keys(builds), ...Object.keys(nodes), ...Object.keys(extras)]
export const radius = (id: string) =>
  builds[id]?.radius ??
  nodes[id]?.radius ??
  (
    {
      hut: 1.57,
      dock: 1.5,
      boat: 1.4,
      arch: 1.4,
      signal: 0.98,
      bridge: 1.4,
      starfish: 0.24,
      flowers: 0.25,
      bush: 0.35,
      coral: 0.34,
    } as Bag
  )[id] ??
  0.54
