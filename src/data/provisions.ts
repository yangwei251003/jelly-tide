import type { Bag, Item, Recipe, Use } from './catalog'

// Atlas order. Keys also identify the real inventory stack, recipe and field notebook entry.
function find(name: string, icon: string, colour: string, info: string, weight = 0.5): Item {
  return { name, icon, colour, info, weight, type: '材料' }
}
function gear(name: string, icon: string, info: string, life: number): Item {
  return { name, icon, colour: '#c6a166', info, life, weight: 2, type: '装备' }
}
function cook(name: string, info: string, use: Use, weight = 1, icon = 'bowl'): Item {
  return { name, icon, colour: '#df9b52', info, use, weight, type: '饮食' }
}
function prep(name: string, icon: string, info: string): Item {
  return { name, icon, colour: '#b88a5b', info, weight: 0.5, type: '加工' }
}
function remedy(name: string, info: string, use: Use, icon = 'vial'): Item {
  return { name, icon, colour: '#c76c66', info, use, weight: 0.5, type: '药品' }
}
export const forage = {
  mussel: find('贻贝', 'shell', '#8b9bc1', '附在礁石上。留壳煮汤，汤汁能暖身。'),
  prawn: find('甜虾', 'fish', '#d67a51', '常在海草间结群，用抄网能捞得更快。'),
  crabmeat: find('梭子蟹', 'fish', '#c96d40', '礁池里的小蟹。带回营地焖饭或拌青柠。', 0.75),
  laver: find('裙带菜', 'leaf', '#649743', '沿礁林生长的长叶，可以裹住刚焖好的麦饭。', 0.25),
  urchin: find('海胆', 'shell', '#ae88bd', '长刺间藏着金色的鲜味。戴潜镜能找到更多。'),
  pearlGem: find('海珠', 'gem', '#f5dcc7', '珍珠母里的圆珠。磨亮后用来校准潜镜。', 0.125),
  seaSalt: find('海盐', 'rock', '#e4d9cc', '潮水晒干留下的粗盐。腌鱼、焗烤、鞣皮都用得上。', 0.25),
  citrus: find('青柠', 'berry', '#9caf3f', '果皮沁出精油，挤汁后可做冷饮或给蟹调味。'),
  honey: find('巢蜜', 'drop', '#ea9c35', '从树洞取下的蜂巢。留着蜂蜡处理帆布。'),
  mushroom: find('榛蘑', 'sprout', '#d7a569', '倒木背阴处的褐色小伞。岛上的菌菇汤少不了它。'),
  bamboo: find('竹筒', 'log', '#8c974e', '竹节能焖鱼，柔韧的竹身可做竿和网架。', 0.75),
  ginger: find('山姜', 'root', '#c98e48', '浅土下盘着辛辣的块茎，煮成热饮抵御寒潮。'),
  walnut: find('胡桃', 'berry', '#c8884a', '敲开硬壳，果仁可以拌成轻便的路粮。'),
  grain: find('野麦', 'sprout', '#d9b165', '随风摇晃的麦穗。脱壳后可做饭、熬粥或烘饼。'),
  reedfiber: find('芦絮', 'leaf', '#e7cc9e', '日晒的干芦絮，可搓绳、编斗笠和衬滤罐。', 0.25),
  feathers: find('海鸟羽', 'leaf', '#8ea8b9', '潮湿的表面仍能抖落水珠。适合衬在斗笠内。', 0.125),
  hide: find('生皮', 'cloth', '#99653e', '野兽留下的整张皮，处理后可缝靴和护臂。', 1),
  fat: find('兽脂', 'bowl', '#e2cab0', '熬软后能与蜂蜡一起防水，也能调和药膏。'),
  tin: find('空罐头', 'box', '#aa8158', '沉船的补给罐。挑能用的做过滤罐或装药。'),
  scrap: find('废铁片', 'rock', '#946f56', '有些边缘还很锐利，可锻成铆钉或刀刃。', 0.75),
  wire: find('铜线', 'rope', '#bf693a', '断缆露出的金属芯。弯成钓钩，也能缠潜镜。', 0.25),
  cork: find('软木塞', 'log', '#bc945d', '渔具箱里的浮子，串起来做腰带。', 0.25),
  glass: find('海玻璃', 'gem', '#7bc0c6', '被沙砾打磨的透亮碎片，可嵌进潜镜。', 0.25),
  ash: find('木炭', 'rock', '#83909d', '从旧火塘拾回的焦木块，可填入过滤罐。'),
  buoybelt: gear('浮力腰带', 'bag', '游泳耗力减少四成，漂浮时更省力。游动时磨损。', 36),
  goggles: gear('黄铜潜镜', 'lens', '找海胆、海珠时多采一份，水下搜索范围更广。', 32),
  flippers: gear('长脚蹼', 'fish', '加快游速约三成，长距离游动时消耗耐久。', 36),
  wetsuit: gear('潜水衣', 'coat', '隔绝冷海水，减少约七成的浸水降温。', 44),
  handnet: gear('抄网', 'bag', '捞虾、捕蟹与收海菜能省时间，多得一份。', 28),
  rod: gear('海钓竿', 'spear', '鱼群旁优先使用。比徒手多获两条鱼，作业更快。', 30),
  hood: gear('芦编斗笠', 'coat', '晴日遮阳，降低暑热与晒滩的饮水消耗。', 32),
  gaiters: gear('防割靴', 'coat', '走过割礁时保护双脚，减少泥沼带来的疲劳。', 40),
  mask: gear('滤布面罩', 'cloth', '在硫雾中自动戴上，减轻八成雾气损伤。', 30),
  shield: gear('铆钉护臂', 'coat', '抵挡近身攻击与飞弹，减轻三成直接伤害。', 22),
  cleaver: gear('开路刀', 'axe', '重刃劈砍，近身伤害高，收刀略慢。', 42),
  crossbow: gear('船弩', 'bow', '比猎弓更远、更重的单发。消耗一支石箭，装填较慢。', 38),
} satisfies Record<string, Item>
export const galley = {
  clamSoup: cook('贻贝清汤', '带着海味的汤，暖身一小时。', { water: 30, food: 23, temp: 0.65, hp: 4 }),
  grilledPrawn: cook('炭烤虾串', '一串趁热吃，一串留在路上。', { food: 27, mind: 6, temp: 0.3 }, 0.5),
  crabRice: cook('整蟹焖饭', '麦饭吸足了蟹汁。出发前的一顿饱饭。', { food: 67, hp: 6, mind: 9 }, 1.25),
  algaeRoll: cook('海菜卷', '握着吃的麦饭卷，轻巧又顶饿。', { food: 29, water: 5 }, 0.5),
  bakedUrchin: cook(
    '盐焗海胆',
    '咸香浓郁，吃完容易口渴。',
    { food: 28, water: -5, hp: 14, mind: 19 },
    0.75,
  ),
  saltFish: cook('盐渍鱼干', '很轻的干粮，吃下去会口渴。', { food: 34, water: -9, tired: -4 }, 0.5, 'fish'),
  citrusWater: cook('青柠水', '清凉解暑。体温低时换热饮。', { water: 55, temp: -1.2, mind: 10 }, 1, 'cup'),
  honeyWater: cook(
    '蜜水',
    '甜香润喉，适合长距离游泳后饮用。',
    { water: 44, food: 14, tired: -20 },
    1,
    'vial',
  ),
  gingerTea: cook('山姜茶', '热气从喉咙升起，暖身四小时。', { water: 28, temp: 1.8, tired: -8 }, 1, 'cup'),
  cereal: cook('莓果麦糊', '果酸和麦香留在齿间，提神解乏。', { food: 45, water: 19, mind: 14 }),
  honeyCake: cook('蜂蜜麦饼', '两块耐放的酥饼，赶路时补充精力。', { food: 25, tired: -9, mind: 5 }, 0.5),
  forestSoup: cook('山野菌汤', '一锅浓汤，暖身两小时。', { food: 43, water: 26, temp: 1.15, hp: 6 }, 1.25),
  trailMix: cook(
    '果仁叶包',
    '随手就能包好，森林里的一顿简餐。',
    { food: 21, mind: 13, tired: -5 },
    0.5,
    'berry',
  ),
  bambooFish: cook('竹筒鱼', '鱼肉带着竹香和姜味。暖身两小时。', {
    food: 50,
    water: 7,
    temp: 1.2,
    tired: -11,
  }),
  limeCrab: cook('青柠拌蟹', '酸甜的蟹肉能安抚受惊的心神。', { food: 35, mind: 28, hp: 7 }, 0.75),
  shrimpPorridge: cook('鲜虾粥', '一锅可分两碗，暖身一小时。', { food: 34, water: 21, temp: 0.5, hp: 5 }),
  cord: prep('芦麻绳', 'rope', '芦絮和藤丝绞合，做网、腰带和钓线。'),
  leather: prep('熟皮', 'cloth', '用盐处理生皮后得到的柔韧皮革。'),
  brassHook: prep('铜钓钩', 'gem', '磨尖的钩头，可以装在竹竿上。'),
  rivet: prep('铁铆钉', 'rock', '将铁片分成短钉，固定刀柄、护具或弩机。'),
  oilskin: prep('蜡布', 'cloth', '兽脂与蜂蜡封住织物孔隙，用来缝潜水装备。'),
  filter: gear('滤水罐', 'box', '从集露器收水时过滤积水，额外收一份淡水。', 18),
  salve: remedy('草木膏', '较轻的擦伤可以涂一点。', { wound: -20, hp: 13 }, 'bowl'),
  tonic: remedy('姜莓补剂', '调养内伤并恢复精力。', { injury: -30, hp: 19, tired: -14 }),
  dressing: remedy('加压敷料', '叠多层干净纱布，处理较重的外伤。', { wound: -76, hp: 17 }, 'bandage'),
} satisfies Record<string, Item>
export const warmth: Record<string, number> = {
  roast: 120,
  stew: 180,
  clamSoup: 60,
  gingerTea: 240,
  forestSoup: 120,
  bambooFish: 120,
  shrimpPorridge: 60,
}
const make = (
  out: keyof typeof forage | keyof typeof galley,
  cost: Bag,
  minutes: number,
  place: Recipe['place'] = '营火',
  count = 1,
): Recipe => ({ out, cost, minutes, place, count })
export const campRecipes: Recipe[] = [
  make('clamSoup', { mussel: 1, water: 1 }, 12),
  make('grilledPrawn', { prawn: 2, wood: 1 }, 10, '营火', 2),
  make('crabRice', { crabmeat: 1, grain: 2 }, 22),
  make('algaeRoll', { laver: 1, grain: 2 }, 15, '营火', 2),
  make('bakedUrchin', { urchin: 1, seaSalt: 1 }, 14),
  make('saltFish', { fish: 2, seaSalt: 1 }, 22, '随身', 2),
  make('citrusWater', { citrus: 1, water: 1 }, 4, '随身'),
  make('honeyWater', { honey: 1, water: 1 }, 5, '随身'),
  make('gingerTea', { ginger: 1, water: 1 }, 10),
  make('cereal', { fruit: 1, grain: 1, water: 1 }, 13),
  make('honeyCake', { grain: 2, honey: 1 }, 21, '营火', 2),
  make('forestSoup', { mushroom: 2, root: 1, water: 1 }, 19),
  make('trailMix', { walnut: 1, fruit: 1 }, 7, '随身', 2),
  make('bambooFish', { bamboo: 1, fish: 1, ginger: 1 }, 18),
  make('limeCrab', { citrus: 1, crabmeat: 1 }, 15),
  make('shrimpPorridge', { prawn: 1, grain: 1, water: 1 }, 19, '营火', 2),
  make('cord', { reedfiber: 2, vine: 1 }, 9, '随身', 2),
  make('leather', { hide: 1, seaSalt: 1 }, 21, '工作台', 2),
  make('brassHook', { wire: 1, stone: 1 }, 7, '随身', 2),
  make('rivet', { scrap: 1, wood: 1 }, 16, '营火', 4),
  make('oilskin', { fat: 1, honey: 1, cloth: 1 }, 18, '营火', 2),
  make('salve', { herb: 1, fat: 1, tin: 1 }, 13, '营火', 2),
  make('tonic', { ginger: 1, fruit: 1, honey: 1, water: 1 }, 16, '营火', 2),
  make('dressing', { wrap: 1, cloth: 1, herb: 1 }, 9, '随身'),
  make('filter', { tin: 1, ash: 2, reedfiber: 1 }, 14, '工作台'),
  make('buoybelt', { cork: 3, cord: 1 }, 12, '随身'),
  make('goggles', { glass: 2, wire: 1, pearlGem: 1 }, 22, '工作台'),
  make('flippers', { oilskin: 1, bamboo: 2, cord: 1 }, 20, '工作台'),
  make('wetsuit', { oilskin: 2, leather: 1, cord: 2 }, 38, '二级工作台'),
  make('handnet', { bamboo: 1, cord: 1 }, 11, '随身'),
  make('rod', { bamboo: 1, cord: 1, brassHook: 1 }, 12, '工作台'),
  make('hood', { reedfiber: 3, feathers: 1 }, 9, '随身'),
  make('gaiters', { leather: 1, cord: 1, rivet: 2 }, 24, '工作台'),
  make('mask', { cloth: 1, ash: 1, reedfiber: 1 }, 14, '工作台'),
  make('shield', { rivet: 2, leather: 1, scrap: 1 }, 22, '工作台'),
  make('cleaver', { rivet: 2, scrap: 3, hard: 1 }, 31, '工作台'),
  make('crossbow', { rivet: 3, hard: 2, wire: 2, cord: 1 }, 42, '二级工作台'),
]
