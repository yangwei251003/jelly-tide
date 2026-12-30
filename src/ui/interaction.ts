import { type World, findBy, level, minute, day, formatTime, atCamp, capacity } from '../game/state'
import { gates } from '../data/regions'
import { type Bag, itemName, bagText, mass } from '../data/catalog'
import {
  assetName,
  boatSteps,
  builds,
  gateCosts,
  nodes,
  spirits,
  beaconCost,
  chargeCost,
  weatherNames,
} from '../data/world'
import { collectPlan, load, storeCapacity } from '../game/actions'
import { nearest } from '../game/navigation'
import { barrierError, bellNames, sailError, songText, towerError } from '../game/journey'
import { raidDay, duration } from '../game/time'
import { icon, iconFor, tile } from './icons'
import { btn, costs, notes, heading, badge, objectName, line } from './parts'
import { outpost } from './outpost'
import { facility } from './inventory'

export function nearbyScreen(w: World) {
  const actors = nearest(w)
  return heading(
    '身边有什么',
    'hand',
    `<div class="stack">${actors.map((o) => btn(`interact:${o.id}`, objectName(w, o.id), 'kind' in o ? iconFor(o.kind) : 'paw', 'wide soft')).join('') || notes('这里暂时没有可以互动的东西。试着点一下远处的果树。')}</div>`,
    'compact',
  )
}
function errAction(label: string, act: string, ic: string, error: string) {
  return `${error ? notes(error) : ''}${btn(act, label, ic, 'primary wide', error ? 'disabled' : '')}`
}
function friend(w: World, id: string) {
  const f = w.friends.find((f) => f.id === id)!
  const s = spirits[id],
    free = w.mode === 'creative',
    hungry = free || w.clock - f.fed >= 120
  const level = Math.floor(f.bond / 2)
  return heading(
    s.name,
    'paw',
    `<div class="stack">
    <div class="between"><div class="heartline">${Array.from({ length: 6 }, (_, i) => `<span class="${i < f.bond ? 'lit' : ''}">${icon('heart', 18)}</span>`).join('')}</div>${badge(`羁绊 ${level} 级`, 'rose')}</div>
    <div class="intro apricot"><p>${f.rewarded ? s.thanks : s.story}</p></div>
    ${!f.rewarded ? `${free ? notes('无敌探索 · 不消耗材料') : costs(w.player.bag, s.request)}${btn(`gesture:${id}:help`, '完成心愿', 'heart', 'wide primary')}` : ''}
    ${notes(s.reward)}
    ${btn(`gesture:${id}:feed`, f.bond >= 6 ? '已经是最好的伙伴' : free ? `喂食${itemName(s.food)}` : hungry ? `喂食${itemName(s.food)} · 持有 ${w.player.bag[s.food] ?? 0}` : `刚吃饱 · ${120 - w.clock + f.fed} 分钟后再喂`, 'food', 'wide soft', !hungry || f.bond >= 6 ? 'disabled' : '')}
    <div class="twins">${btn(`gesture:${id}:pet`, !free && f.requestAt > w.clock ? '正在打盹' : '摸摸它', 'hand', '', !free && f.requestAt > w.clock ? 'disabled' : '')}
    ${btn(`gesture:${id}:follow`, w.follower === id ? '留在这里' : '跟我来', 'paw', '', level ? '' : 'disabled')}</div>
  </div>`,
    'compact',
  )
}
function wreck(w: World) {
  const free = w.mode === 'creative',
    s = boatSteps[w.boat],
    cost: Bag = s?.cost ?? {}
  return heading(
    w.boat < 4 ? '重建远洋帆船' : '启程前的清晨',
    'boat',
    `<div class="stack">
    <div class="intro apricot">${icon('boat', 44)}<div><h3>${s?.name ?? '向海的另一边'}</h3><p>${s?.text ?? (free ? '随时可以起航。' : '晴朗或下雨的白天可以起航。')}</p></div></div>
    <div class="quests">${boatSteps.map((step, i) => `<div class="quest ${i < w.boat ? 'done' : ''}"><b>${i < w.boat ? icon('check', 15) : i + 1}</b>${step.name}</div>`).join('')}</div>
    ${free ? notes('无敌探索 · 免费重建，无需船坞') : costs(w.player.bag, cost)}
    ${errAction(s ? (free ? s.name : `${s.name} · ${duration(w, s.minutes)} 分钟`) : '扬帆出海', 'ship', 'boat', sailError(w))}
    ${free ? btn('atlas', '浏览其他海域', 'compass', 'soft') : !level(w, 'slip') ? btn('buildMenu:slip', '查看修船坞', 'build', 'soft') : btn('craft', '查看配方', 'hammer', 'soft')}
  </div>`,
    'compact',
  )
}
function tower(w: World) {
  const labels = ['修复透镜', '唤醒风铃', '注入星光', '发出信号']
  const text = [
    '透镜碎成了几片。信标底座上，还留着刻盘的凹槽。',
    '看向塔前的三枚风铃，走近它们，重现刻盘上的音序。',
    '风把塔里积了很久的灰吹散了。晶体正等着最后一点光。',
    '一切就绪。远航的船会看见你的光。',
  ]
  return heading(
    '潮汐信标',
    'tower',
    `<div class="stack">
   <div class="intro seafoam">${icon('tower', 43)}<div><h3>${labels[w.beacon]}</h3><p>${text[w.beacon]}</p></div></div>
   ${w.beacon === 1 ? notes(`石碑拓片 · ${songText}`) : w.mode === 'creative' ? notes('无敌探索 · 不消耗材料') : costs(w.player.bag, w.beacon === 0 ? beaconCost : w.beacon === 2 ? chargeCost : {})}
   ${w.beacon === 1 ? btn('back', '去敲风铃', 'music', 'primary wide') : errAction(labels[w.beacon] + (w.mode === 'creative' || w.beacon === 3 ? '' : ` · ${duration(w, 29)} 分钟`), 'signal', 'spark', towerError(w))}
 </div>`,
    'compact',
  )
}
import { currentChart, currentIndex, missionAt, missionTitle, missionStatus, expired } from '../game/voyage'
import { goalId, cacheId } from '../data/charts'
function investigate(w: World, id: string) {
  const c = currentChart(w),
    n = currentIndex(w),
    index = c.jobs.findIndex((_, i) => id === goalId(i))
  const job = c.jobs[index],
    error = missionStatus(w, id)
  const found = w.atlas.found.includes(c.id),
    free = w.mode === 'creative'
  const rearm = job && expired(w) && index === n - 1
  const title = rearm ? '重新补充' : missionTitle(w, id)
  let body = ''
  if (job) {
    const hint =
      job.carry && !free
        ? notes(`还剩 ${Math.max(0, Math.floor(w.atlas.carryUntil - w.clock))} 分钟。超时可回前一站补充。`)
        : ''
    body = `<div class="between">${badge(`${c.name} · 第 ${index + 1}/${c.jobs.length} 站`)}${badge(free ? '无敌探索' : rearm ? '免费' : `${job.minutes} 分钟`)}</div>
   <p>${rearm ? '从这里重新出发，沿地图的金色标记前进。' : job.text}</p>
   ${index === n ? hint : ''}
   ${!free && index >= n ? (job.gear ? notes(`需要 ${itemName(job.gear)}`) : '') + (job.cost ? costs(w.player.bag, job.cost) : '') : ''}`
  } else if (id === cacheId)
    body = `<div>${badge(`遗失记录 · ${c.name}`)}</div><p>${found ? c.find[2] : '缝隙里压着一件被潮水冲上来的遗物。'}</p>`
  const test = job?.test
  if (id === cacheId && found && error === '已收录')
    body += outpost(w) + btn('map', '查看本岛地图', 'map', 'soft wide')
  else if (error) body += notes(error) + btn('map', '查看本岛地图', 'map', 'soft wide')
  else if (test && !rearm)
    body += `<h3>${test.question}</h3>${test.choices.map((text, i) => btn(`survey:${id}:${i}`, text, '', 'soft wide')).join('')}`
  else body += btn(`survey:${id}`, id === cacheId ? '读记录' : title, 'check', 'primary wide')
  return heading(title, 'flag', `<div class="stack">${body}</div>`, 'compact')
}
export function interactScreen(w: World, id: string): string {
  if (missionAt(w, id)) return investigate(w, id)
  if (w.friends.some((f) => f.id === id)) return friend(w, id)
  const o = findBy(w, id)
  if (!o) return nearbyScreen(w)
  const title = objectName(w, id)
  const panel = (ic: string, content: string) =>
    heading(title, ic, `<div class="stack">${content}</div>`, 'compact')
  if (id === 'wreck') return wreck(w)
  if (id === 'tower') return tower(w)
  if (w.mode === 'creative' && (builds[o.kind] || id === 'camp-hut' || id === 'camp-bell'))
    return panel(
      'home',
      `
    <div class="intro seafoam"><p>营地设施可在资产库里自由摆放。切到塑形后，点左上角的岛名可以换岛。</p></div>
    ${btn('toggleWalk', '返回塑形', 'brush', 'primary wide')}
    ${btn('atlas', '群岛航图', 'compass', 'soft wide')}
    ${btn('book', '查看航海记录', 'book', 'soft wide')}`,
    )
  if (id === 'camp-hut')
    return panel(
      'home',
      `${Object.values(w.atlas.supplies).some((n) => n > 0) ? btn('claim', `领取远航补给 · ${bagText(w.atlas.supplies)}`, 'bag', 'primary wide') : ''}
      <div class="intro apricot">${icon('fire', 43)}<p>炉火还暖着。屋檐下挂着干燥的睡袋，今晚就睡个好觉吧。</p></div>
   ${btn('rest', '休息到醒来', 'moon', 'wide primary')}
   <div class="twins">${btn('craft', '制作', 'hammer')}${btn('buildMenu', '建造', 'build')}
   ${btn('book', '手记', 'book')}${btn('save', '保存', 'save')}</div>`,
    )
  if (id === 'camp-bell')
    return panel(
      'lamp',
      `<div class="intro seafoam">第 ${day(w)} 天 · ${formatTime(minute(w))} · ${weatherNames[w.weather]}</div>
  ${notes(`明日${weatherNames[w.forecast]}。${raidDay(w) ? '夜里有贪吃的访客，21 时前可以建围栏。' : '门前的铃铛安静地晃着。'}`)}
  ${btn('rest', '查看休息安排', 'moon', 'soft')}`,
    )
  if (id === 'obelisk')
    return panel(
      'relic',
      `<div class="intro seafoam"><p>“浪花捎来星星，星光照亮新叶。”<br>三道刻痕排在石碑背面，最后一道指向西北方的索桥。</p></div>
    ${btn(`read:${id}`, w.read ? '查看拓片' : '拓下刻纹', 'book', 'primary wide')}`,
    )
  if (id.startsWith('chime')) {
    const n = Number(id.at(-1)) - 1
    return panel(
      'lamp',
      `<p>${['青绿', '天蓝', '金色'][n]}风铃上刻着${bellNames[n]}。</p>
    ${w.read ? notes(`石碑音序 · ${songText}`) : ''}
    ${line('已经奏响', w.tones.map((t) => bellNames[t]).join('、') || '等待第一声')}
    ${errAction(`敲响${bellNames[n]}风铃`, `ring:${id}`, 'music', w.beacon === 1 ? '' : w.beacon > 1 ? '已完成和鸣' : '先修复信标')}`,
    )
  }
  if (id.startsWith('lock')) {
    const i = Number(id.at(-1))
    return panel(
      i === 1 ? 'lamp' : 'hammer',
      `<div class="intro seafoam"><p>${['断桥对面飘来树脂的清香。绑紧最后一根藤丝，就能走进低语雨林。', '黑暗里没有方向。戴上提灯，点亮洞门的蓝色石眼。', '半截旧绳桥藏在晶石后面。接上柔韧的帆布，顺着风铃声上山。'][i]}</p></div>
   ${w.mode === 'creative' ? notes('无敌探索 · 可直接修复') : costs(w.player.bag, gateCosts[i])}
   ${errAction(w.mode === 'creative' ? `修复${gates[i].name}` : `修复${gates[i].name} · ${duration(w, [35, 19, 62][i])} 分钟`, `gate:${i}`, 'hammer', barrierError(w, i))}
   ${btn('book', '查看目标', 'book', 'plain')}`,
    )
  }
  if (builds[o.kind]) return facility(w, o)
  if (nodes[o.kind]) {
    const plan = collectPlan(w, o),
      res = nodes[o.kind]
    if (w.mode === 'creative')
      return panel(
        iconFor(o.kind),
        `<div class="intro seafoam">${tile(o.kind, 38, true)}<div><strong>${bagText(plan.goods)}</strong>
       <p>无敌探索可反复采集，摆放和调查无需材料。</p></div></div>
       ${errAction('采集', `gather:${id}`, 'hand', plan.error)}
       ${btn('toggleWalk', '返回塑形', 'brush', 'soft wide')}`,
      )
    const full = plan.error.startsWith('背包满了')
    return panel(
      iconFor(o.kind),
      `<div class="intro seafoam">${tile(o.kind, 32, true)}<div><strong>${bagText(plan.goods)}</strong>
      <p>每 ${res.regen / 60} 小时恢复一次 · 目前 ${o.stock} / ${res.stock}</p></div></div>
      ${line('工具', plan.tool ? `${itemName(plan.tool)} · 耐久 ${w.player.tools[plan.tool] ?? 0}` : '徒手')}
      ${line('负重', `本次 +${mass(plan.goods)} · 还可装 ${capacity(w) - load(w)}`)}
      ${errAction(`采集 · ${plan.time} 分钟`, `gather:${id}`, 'hand', plan.error)}
      ${full ? btn('lighten', '按重量整理', 'bag', 'soft wide') + (atCamp(w) && storeCapacity(w) ? btn('store', '存放物资', 'box', 'soft wide') : '') : btn('bag', '整理行囊', 'bag', 'plain')}`,
    )
  }
  return panel('island', notes(`这是一处${assetName(o.kind)}。`))
}
