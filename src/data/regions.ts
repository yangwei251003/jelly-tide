import { dist, point, type Point } from '../core/math'
export const regions = [
  {
    name: '泊舟营地',
    x: 0,
    z: 10,
    shade: '#ed9464',
    climate: 0,
    summary: '最初的一团火。整理行囊，在沉船旁决定下次远行。',
  },
  {
    name: '椰风海岸',
    x: -12,
    z: 9,
    shade: '#dfa44d',
    climate: 2,
    summary: '捡拾搁浅的木枝、椰露和贝壳。粉色礁岩间有小鱼出没。',
  },
  {
    name: '薄荷丘陵',
    x: 12,
    z: 8,
    shade: '#37b392',
    climate: -1,
    summary: '浅滩上的药园。藤丝和薄荷沿着小径生长。',
  },
  {
    name: '低语雨林',
    x: -12,
    z: -6,
    shade: '#368965',
    climate: 1,
    summary: '树脂从古木中结成琥珀。带一把斧头，小心树冠下的影子。',
  },
  {
    name: '石英洞窟',
    x: 11,
    z: -7,
    shade: '#9171ce',
    climate: -7,
    summary: '发光的石笋记录着往昔潮声。带上照明、镐和热食。',
  },
  {
    name: '风铃高地',
    x: 0,
    z: -18,
    shade: '#e27899',
    climate: -5,
    summary: '三种风铃，一盏熄灭的灯。海风越过山脊，吹向远方。',
  },
]
export const home = point(0, 10)
export const gates = [
  { id: 'bridge', name: '漂木断桥', x: -11.5, z: 1.55, to: 3 },
  { id: 'cave', name: '雾锁岩门', x: 11, z: 1.5, to: 4 },
  { id: 'lift', name: '悬铃索桥', x: 6.3, z: -10, to: 5 },
] as const
export function regionAt(p: Point) {
  if (p.z < 0) return p.x < -3.3 ? 3 : p.z < -11.6 ? 5 : 4
  if (dist(home, p) < 6.6) return 0
  return p.x < 0 ? 1 : 2
}

// The slipway belongs to the harbour. Leaving by the central pier should
// not discover either of the off-axis land regions along the way.
export const onSlipway = (p: Point) => p.z >= 14.5 && Math.abs(p.x) < 5.5
export const surveyRegion = (p: Point) => (onSlipway(p) ? 0 : regionAt(p))

export const postcards = [
  {
    id: 'arrival',
    title: '写在背面的海图',
    text: '潮团从破船里拖出一本泡皱的手记。封底画着两条线，一条绕开礁石，另一条直指山顶。两条线的尽头，都有一颗小星星。',
    hint: '在旅程页随时切换路线，做好的东西会留在岛上。',
  },
  {
    id: 'beach',
    title: '一盏会漂的灯',
    text: '海滩上躺着一只虹贝。对着光看，贝壳里映出三道细碎的亮纹。有人在壳背刻了一个小小的船锚。',
    hint: '虹贝能做提灯和集露器。潮团也在找它。',
  },
  {
    id: 'mint',
    title: '药园的绳结',
    text: '绒芽把藤丝一圈圈系在薄荷茎上。解下一条打湿的绳子，你认出了船帆上的结。',
    hint: '多留一些藤丝，修桥、织帆都会用到。',
  },
  {
    id: 'forest',
    title: '旧树里的船',
    text: '古木年轮里封着一角红帆。捂暖琥珀，里面慢慢浮起几个字，“想再见面，就朝星星的方向挥手。”',
    hint: '斧头能采硬木和树脂。带回营地，船板和精工台都靠它们。',
  },
  {
    id: 'cavern',
    title: '谁在等回信',
    text: '岩壁留着许多船名，最后一行字还没写完。水滴落在刻盘上，石碑从深处应了三声。',
    hint: '把石碑的音序拓下来，留意西北面的旧缆绳。',
  },
  {
    id: 'peak',
    title: '第三盏灯',
    text: '塔顶的航线图上，第一颗星标在海湾，第二颗标在这座岛。你把第三颗画在了远处的海上。',
    hint: '风铃的吊坠有各自的形状。先看拓片，再听回音。',
  },
]
