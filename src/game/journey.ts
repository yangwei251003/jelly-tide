import { charts, permit } from '../data/charts'
import { activeGoal, permitNeeded, onward } from './voyage'
import type { Point } from '../core/math'
import { add, bagText, canPay, missing, type Bag } from '../data/catalog'
import { gateCosts, spirits, boatSteps, beaconCost, chargeCost } from '../data/world'
import { gates, home, regions } from '../data/regions'
import {
  type World,
  type Route,
  type Friend,
  type Placed,
  learn,
  findBy,
  log,
  level,
  near,
  minute,
} from './state'
import { duration, advance, applyState } from './time'
import { yes, no, type Send } from './events'
import { threat } from './actions'
export const bellNames = ['新叶', '浪花', '星星']
export const song = [1, 2, 0]
export const songText = song.map((i) => bellNames[i]).join(' → ')
export type Goal = { name: string; detail: string; target: Point; id: string; cost: Bag }
export function goal(w: World, route: Route = w.track): Goal {
  const pos = (id: string, name: string, detail: string, cost: Bag = {}): Goal => ({
    name,
    detail,
    target: findBy(w, id) ?? home,
    id,
    cost,
  })
  if (w.atlas.current) return activeGoal(w)
  if (w.mode === 'creative') {
    const i = regions.findIndex((_, n) => !w.atlas.homeZones.includes(n))
    if (i >= 0)
      return {
        id: `zone:${i}`,
        name: `踏查${regions[i].name}`,
        detail: `${regions[i].summary} 无敌探索可涉水跨区。`,
        target: regions[i],
        cost: {},
      }
    const signal = route === 'signal'
    const id = signal ? 'tower' : 'wreck'
    if (!findBy(w, id) || w.book.endings.includes(route))
      return pos('atlas', '自选下一座岛', '全部海域随时开放。点群岛航图前往，或返回塑形。')
    if (signal && w.beacon === 1) {
      const bell = `chime${song[w.tones.length] + 1}`
      return pos(findBy(w, bell) ? bell : 'tower', '唤醒三枚风铃', songText)
    }
    return pos(
      id,
      signal ? '探索高地信标' : '探索南岸帆船',
      '可免费体验这条离岛路线，也可直接从航图前往新岛。',
    )
  }
  if (w.book.endings.includes(route))
    return pos('camp-hut', '留在果冻屿', '经营小岛，结交更多伙伴，或在手记里追踪另一个结局。')
  if (!w.player.tools.axe && !w.book.recipes.includes('axe'))
    return pos('start-wood', '制作石刃斧', '捡起营地西边的漂流木和燧石堆，在制作页合成石刃斧。', {
      wood: 2,
      stone: 1,
    })
  if (!w.gates[0])
    return pos(
      'lock0',
      '修好漂木断桥',
      '去薄荷丘陵采藤丝，带木料沿海岸往北走。过桥前带上斧头。',
      gateCosts[0],
    )
  const stage = onward(w, route)
  if (stage && permitNeeded(w, route)) return pos('atlas', `航向${stage.name}`, stage.brief)
  if (route === 'boat') {
    if (!level(w, 'slip'))
      return pos('camp-hut', '建一座修船坞', '回到营地，打开建造，给干燥船板留一块空地。', {
        wood: 6,
        stone: 4,
        vine: 2,
      })
    const task = boatSteps[w.boat]
    if (task) return pos('wreck', task.name, `${task.text} 备齐材料后前往南岸破船。`, task.cost)
    return pos('wreck', '乘着晨风远航', '在晴天或雨天的 06:00–18:00，登上南岸的帆船。')
  }
  if (!w.gates[1])
    return pos(
      'lock1',
      '点亮雾锁岩门',
      '先用树脂和虹贝做好提灯，另带一把镐。从丘陵北岸入洞。',
      gateCosts[1],
    )
  if (!w.read) return pos('obelisk', '读懂洞窟刻纹', '靠近洞窟深处的回响石碑，寻找点亮信标的音序。')
  if (!w.gates[2])
    return pos('lock2', '接起悬铃索桥', '矿石、帆布和硬木能架起通往高地的索桥。', gateCosts[2])
  if (!w.beacon)
    return pos('tower', '嵌入透镜与刻盘', '在二级工作台制作两枚星晶透镜，携带遗迹碎片去高地。', beaconCost)
  if (w.beacon === 1) return pos('tower', '唤醒三枚风铃', `按石碑的记录依次敲响风铃。${songText}`)
  if (w.enemies.some((e) => e.kind === 'warden' && e.hp > 0))
    return pos('tower', '让铃塔安静下来', '击退守卫，蓄力时撤出光圈。猎弓适合保持距离。')
  if (w.beacon === 2)
    return pos('tower', '给潮汐信标充能', '用星晶储光，用树脂把光留在透镜里。', chargeCost)
  return pos('tower', '发出求救信号', '在信标旁拉下开关，等天际的船回应。')
}
export function steps(w: World, route: Route) {
  const steps: [string, boolean][] = [['修复漂木断桥', w.gates[0]]]
  if (w.atlas.current) {
    const i = w.atlas.current
    return charts[i].jobs.map((j, n): [string, boolean] => [j.action, n < w.atlas.steps[i]])
  }
  if (w.mode === 'creative')
    return regions.map((r, i): [string, boolean] => [r.name, w.atlas.homeZones.includes(i)])
  if (!w.atlas.legacy)
    for (const c of charts)
      if (c.sector === '探路' || c.sector === (route === 'boat' ? '远航' : '呼救'))
        steps.push([c.name, w.atlas.steps[c.id] === c.jobs.length])
  if (route === 'boat') {
    steps.push(['在营地建造修船坞', !!level(w, 'slip')])
    for (const [i, s] of boatSteps.entries()) steps.push([s.name, w.boat > i])
    steps.push(['白天乘帆船起航', w.book.endings.includes('boat')])
  } else {
    steps.push(
      ['点亮雾锁岩门', w.gates[1]],
      ['解读回响石碑', w.read],
      ['架起悬铃索桥', w.gates[2]],
      ['修复潮汐信标', !!w.beacon],
      ['敲响风铃', w.beacon > 1],
      ['击退守卫', !w.enemies.some((e) => e.kind === 'warden' && e.hp > 0)],
      ['完成充能', w.beacon === 3],
      ['点亮信号', w.book.endings.includes('signal')],
    )
  }
  return steps
}
function milestone(w: World, text: string, send: Send, at: Point = w.player, id = '') {
  log(w, text, '行程')
  send({ type: 'change', what: 'world' })
  send({ type: 'effect', at, id, cue: 'chime', text })
  send({ type: 'auto', why: text })
  return yes(text)
}
export function barrierError(w: World, i: number) {
  if (!gates[i] || w.gates[i]) return '这条路已经开通'
  if (!near(w, w.mode === 'creative' ? (findBy(w, `lock${i}`) ?? gates[i]) : gates[i]))
    return `请走到${gates[i].name}旁边`
  if (w.mode === 'creative') return ''
  if (i === 1 && (!w.gates[0] || !w.player.tools.lamp)) return '需要先修复漂木断桥，再制作煤油提灯'
  if (i === 2 && (!w.gates[1] || !w.read)) return '先读洞窟里的回响石碑'
  if (!canPay(w.player.bag, gateCosts[i])) return `缺少 ${missing(w.player.bag, gateCosts[i])}`
  return ''
}
export function repairGate(w: World, i: number, send: Send) {
  const err = barrierError(w, i)
  if (err) return no(err)
  if (w.mode === 'survival') add(w.player.bag, gateCosts[i], -1)
  w.gates[i] = true
  if (w.mode === 'survival') log(w, `修复用料 · ${bagText(gateCosts[i])}`)
  advance(w, duration(w, [35, 19, 62][i]), '修复', send)
  return milestone(
    w,
    ['木桥轻响，雨林向你敞开。', '石门亮了，别忘了照明与保暖。', '索桥牵起两岸。高地的风铃响了。'][i],
    send,
    gates[i],
    `lock${i}`,
  )
}
export function readStone(w: World, o: Placed, send: Send) {
  if (o.id !== 'obelisk' || !near(w, o) || (w.mode === 'survival' && !w.gates[1]))
    return no('先进入石英洞窟')
  if (w.read) return yes(`石碑音序 · ${songText}`)
  w.read = true
  log(w, `石碑拓片 · 浪花捎来星星，星光照亮新叶。音序 ${songText}`)
  return milestone(w, '已收录风铃音序，前往洞窟西北侧。', send, o, o.id)
}
export function sailError(w: World) {
  if (w.atlas.current || !findBy(w, 'wreck')) return '回到泊舟岛南岸'
  if (!near(w, findBy(w, 'wreck')!)) return '靠近南岸的帆船'
  if (w.book.endings.includes('boat')) return '这段航程已经写进手记'
  if (w.mode === 'creative') return ''
  if (w.boat >= 4 && permitNeeded(w, 'boat')) return `先完成外海航线 · ${charts[permit.boat].name}`
  if (!w.gates[0] || !level(w, 'slip')) return '先接通雨林，再在营地建造修船坞'
  if (threat(w)) return '周围有危险，请先脱战'
  const s = boatSteps[w.boat]
  if (s && !canPay(w.player.bag, s.cost)) return `缺少 ${missing(w.player.bag, s.cost)}`
  if (!s && (w.weather > 1 || minute(w) < 360 || minute(w) >= 1080))
    return '等天气转好，在 06:00–18:00 启航'
  return ''
}
export function ship(w: World, send: Send) {
  const error = sailError(w)
  if (error) return no(error)
  const task = boatSteps[w.boat]
  if (!task) return finish(w, 'boat', send)
  const boat = findBy(w, 'wreck')!
  if (w.mode === 'survival') add(w.player.bag, task.cost, -1)
  w.boat++
  boat.level = Math.min(3, 1 + w.boat)
  log(w, w.mode === 'creative' ? task.text : `${task.text} 使用 ${bagText(task.cost)}`)
  advance(w, duration(w, task.minutes), '修复', send)
  return milestone(w, `${task.name} · ${w.boat}/4`, send, boat, boat.id)
}
export function towerError(w: World) {
  if (w.atlas.current || !findBy(w, 'tower')) return '回到泊舟岛高地'
  if (w.beacon === 3 && permitNeeded(w, 'signal')) return `先取得发射许可 · ${charts[permit.signal].name}`
  if (!near(w, findBy(w, 'tower')!)) return '靠近高地信标'
  if (w.book.endings.includes('signal')) return '信标已经点亮'
  if (w.mode === 'survival' && (!w.gates[2] || !w.read)) return '先到洞窟读回响石碑'
  if (w.beacon === 1) return '按音序敲响三枚风铃'
  if (w.beacon === 2 && w.enemies.some((e) => e.kind === 'warden' && e.hp)) return '先击退铃塔守卫'
  const cost = w.beacon === 0 ? beaconCost : w.beacon === 2 ? chargeCost : {}
  return w.mode === 'creative' || canPay(w.player.bag, cost) ? '' : `缺少 ${missing(w.player.bag, cost)}`
}
export function signal(w: World, send: Send) {
  const err = towerError(w)
  if (err) return no(err)
  if (w.beacon === 3) return finish(w, 'signal', send)
  const cost = w.beacon === 0 ? beaconCost : chargeCost
  if (w.mode === 'survival') add(w.player.bag, cost, -1)
  const tower = findBy(w, 'tower')!
  w.beacon++
  tower.level = w.beacon === 3 ? 3 : 2
  if (w.mode === 'survival') log(w, `信标用料 · ${bagText(cost)}`)
  advance(w, duration(w, 29), '修复', send)
  return milestone(
    w,
    w.beacon === 1 ? '透镜归位，请敲响三枚风铃。' : '星光已满，可以发送信号了。',
    send,
    tower,
    tower.id,
  )
}
export function ring(w: World, o: Placed, send: Send) {
  if (!near(w, o) || !o.id.startsWith('chime')) return no('靠近风铃')
  if (w.beacon !== 1) return no(w.beacon > 1 ? '风铃已经和鸣' : '先为信标装上透镜')
  const index = Number(o.id.slice(-1)) - 1
  send({ type: 'effect', at: o, id: o.id, cue: 'chime', text: bellNames[index] })
  if (song[w.tones.length] !== index) {
    w.tones = []
    return no('琴音散落。再读一次石碑拓片。')
  }
  w.tones.push(index)
  if (w.tones.length < 3) return yes(`回响 · ${w.tones.map((i) => bellNames[i]).join('、')}`)
  w.beacon = 2
  return milestone(w, '风铃和鸣，信标开始接收星光。', send, o, o.id)
}
function finish(w: World, route: Route, send: Send) {
  if (w.book.endings.includes(route)) return no('该结局已经收录')
  w.ending = route
  learn(w.book.endings, route)
  log(w, route === 'boat' ? '潮退时启航 · 这一次，你自己选择了航向。' : '星光有回音 · 远方的船回了三声。')
  send({ type: 'finish', route })
  send({ type: 'auto', why: '潮汐纪念' })
  return yes()
}
export function friendAction(w: World, f: Friend, action: string, send: Send) {
  if (!near(w, f)) return no('靠近它，别把它吓跑')
  const data = spirits[f.id]
  f.met = true
  learn(w.book.creatures, f.id)
  let text = ''
  if (action === 'follow') {
    if (f.bond < 2) return no('羁绊一级时才能跟随')
    w.follower = w.follower === f.id ? '' : f.id
    if (w.atlas.current && !w.follower) Object.assign(f, { x: home.x + 1.05, z: home.z + 1.24 })
    text = data.name + (w.follower ? '跟上来了。' : '留在这里等你。')
  } else if (action === 'pet') {
    if (w.mode === 'survival' && w.clock < f.requestAt) return no('它正舒服地打盹呢')
    f.requestAt = w.clock + 65
    applyState(w, { mind: 5 }, `摸摸${data.name}`)
    text = `${data.name}轻轻蹭了蹭你的手。`
  } else {
    const request = action === 'help'
    if (request && f.rewarded) return no('心愿已经完成')
    if (!request && f.bond >= 6) return no('羁绊已满')
    if (w.mode === 'survival' && !request && w.clock - f.fed < 120) return no('刚吃饱，稍晚再来')
    const cost = request ? data.request : { [data.food]: 1 }
    if (w.mode === 'survival' && !canPay(w.player.bag, cost))
      return no(`缺少 ${missing(w.player.bag, cost)}`)
    if (w.mode === 'survival') add(w.player.bag, cost, -1)
    if (request) {
      f.rewarded = true
      text = data.thanks
      if (f.id === 'sprig') learn(w.book.recipes, 'snack')
      if (f.id === 'pearl') log(w, `铃珠的提示 · ${songText}`, '岛灵')
    } else {
      f.fed = w.clock
      text = `${data.name}开心地眯起眼睛。`
    }
    f.bond = Math.min(6, f.bond + (request ? 2 : 1))
    if (!w.follower && f.bond >= 2) w.follower = f.id
    applyState(w, { mind: 6 }, `照料${data.name}`)
    advance(w, 5, '照料', send)
  }
  log(w, text, '岛灵')
  send({ type: 'effect', at: f, id: f.id, cue: 'friend', text: '♡' })
  if (action !== 'pet') send({ type: 'auto', why: '羁绊变化' })
  return yes(text)
}
