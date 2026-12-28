import { type World, type Archive, type Book, formatTime, day, atCamp, level } from '../game/state'
import { firstSail, guideLength, canGuide, provisions } from '../game/guide'
import { charts } from '../data/charts'
import { explored, unlocked, totalExplored } from '../game/voyage'
import { regions, postcards } from '../data/regions'
import { spirits, nodes, enemies } from '../data/world'
import { items, recipes, itemName } from '../data/catalog'
import { goal, steps } from '../game/journey'
import type { MenuState } from './system'
import { btn, heading, tabs, badge, notes, costs } from './parts'
import { icon, tile, escapeHtml } from './icons'

const names = { boat: '潮退时启航', signal: '星光有回音' }
export const endingName = (id: 'boat' | 'signal') => names[id]
export function libraryPage(b: Book, m: MenuState) {
  const labels = ['地区', '资源', '生物', '配方', '结局']
  const data: [string, string, string, boolean][] = []
  if (!m.tab)
    for (const [i, r] of regions.entries()) data.push(['island', r.name, r.summary, b.areas.includes(i)])
  if (m.tab === 1)
    for (const [k, n] of Object.entries(nodes))
      data.push([
        `model/${k}`,
        n.name,
        `${regions[n.area].name} · ${Object.keys(n.yield).map(itemName).join('、')} · 每 ${n.regen / 60} 小时恢复${n.tool ? ` · 需${itemName(n.tool)}` : ''}`,
        b.nodes.includes(k),
      ])
  if (m.tab === 2) {
    data.push([
      'model/ruan',
      '潮生体',
      '暴风雨后留在潮池里的透明生命，受压时会收缩并缓慢回弹。',
      b.creatures.includes('ruan'),
    ])
    for (const [id, f] of Object.entries(spirits))
      data.push([`model/${id}`, f.name, `喜欢${itemName(f.food)}。${f.reward}`, b.creatures.includes(id)])
    for (const [id, e] of Object.entries(enemies))
      data.push([`model/${id}`, e.name, e.tip, b.creatures.includes(id)])
  }
  if (m.tab === 3)
    for (const r of recipes)
      data.push([
        `item/${r.out}`,
        itemName(r.out),
        `${r.place} · ${items[r.out].info}`,
        b.recipes.includes(r.out),
      ])
  if (m.tab === 4) {
    data.push(['boat', names.boat, '帆布鼓起。你把第一张航海图留给了潮团。', b.endings.includes('boat')])
    data.push(['tower', names.signal, '海天相接的地方，也有人在等你的回答。', b.endings.includes('signal')])
  }
  return `<div class="stack">${tabs('tab', labels, labels[m.tab])}
  <p class="muted">已收录 ${data.filter((r) => r[3]).length} / ${data.length}</p>
  <div class="cards">${data.map(([ic, name, info, seen]) => (seen ? `<div class="subcard"><h3>${ic.includes('/') ? tile(ic.split('/')[1], 28, ic.startsWith('model/')) : icon(ic, 20)}${name}</h3><p>${info}</p></div>` : `<div class="subcard unknown">${icon('lock', 19)}尚未发现</div>`)).join('')}</div></div>`
}
export function album(a: Archive, m: MenuState) {
  return heading(
    '潮汐图鉴',
    'book',
    `<div class="stack"><div class="intro seafoam">${icon('shell', 39)}<p><b>潮汐纪念 ×${a.tokens}</b><br>只记录生存旅程。初次昏迷和每种结局都能解锁新周目纪念。</p></div>
  ${libraryPage(a.book, m)}</div>`,
  )
}
export function goalButton(w: World, id: string, small = false) {
  const style = small ? 'primary small' : 'primary'
  if (id.startsWith('zone:')) return btn(id, '前往陆区', 'compass', style)
  if (id === 'atlas' || id === 'landing') return btn('atlas', '选择航线', 'compass', style)
  if (id === 'camp-hut' && w.track === 'boat' && !w.book.endings.includes('boat') && !level(w, 'slip')) {
    return atCamp(w)
      ? btn('buildMenu:slip', '建造修船坞', 'build', style)
      : btn('camp', '先回营地', 'home', style)
  }
  if (id === 'start-wood') {
    if ((w.player.bag.wood ?? 0) >= 2) {
      return w.player.bag.stone
        ? btn('recipe:axe', '制作石刃斧', 'hammer', style)
        : btn('travel:start-stone', '去捡燧石', 'compass', style)
    }
  }
  return btn(`travel:${id}`, '前往目标', small ? 'compass' : 'flag', style)
}
function shipmate(w: World) {
  if (!canGuide(w) || w.lesson < 5) return ''
  const h = firstSail(w)
  if (!h) return btn('guide', '继续首航引导', 'flag', 'small soft')
  const atBay = w.atlas.current === 1
  const story = atBay
    ? '沿沙坝经过三个调查点。潮蟹抬钳时，闪到侧面再用长矛反击。'
    : w.gates[0] || w.atlas.current
      ? '到白沫浅湾走完三站，引导就会结束。可以带上木料，也可在当地拾取。'
      : `${w.player.tools.spear || !level(w, 'bench') ? '' : '长矛用 3 根木料，'}修桥用 5 根木料${w.atlas.steps[1] < 2 ? '，还要给缆索留 1 根。' : '。'}`
  const progress = [
    ['营地', 5],
    ['长矛', 6],
    ['断桥', 7],
    ['登岛', 8],
    ['浮标', 11],
  ] as const
  return `<div class="shipmate"><div class="between"><b>${icon('compass', 19)} 首航 · ${h.stage}/${guideLength}</b>${btn('skip', '收起引导', '', 'small plain')}</div>
 <div class="milestones">${progress.map(([name, i]) => `<span class="${h.stage > i ? 'done' : h.stage === i || (h.stage >= 9 && i === 11) ? 'now' : ''}">${name}</span>`).join('')}</div>
 <p>${story}</p>${w.atlas.current > 1 ? '' : costs(w.player.bag, provisions(w))}
 <div class="row-actions">${btn('map', '查看地图', 'map', 'soft small')}${btn(h.action, `${h.title}　前往`, 'flag', 'small primary')}</div></div>`
}
export function bookScreen(w: World, m: MenuState) {
  const current = goal(w)
  const tab = Number(m.id) || 0
  let body = ''
  if (tab === 0)
    body = `<div class="stack">
   ${w.atlas.current ? btn('atlas', '群岛航图 · 更换岛屿', 'compass', 'soft wide') : `<div class="twins">${btn('track:boat', '重建帆船', 'boat', w.track === 'boat' ? 'selected' : '')}${btn('track:signal', '修复信标', 'tower', w.track === 'signal' ? 'selected' : '')}</div>`}
   ${shipmate(w)}
   ${
     firstSail(w)
       ? ''
       : `<div class="subcard"><h3>${icon('flag', 20)}${current.name}</h3><p>${current.detail}</p>${costs(w.player.bag, current.cost)}
   ${Object.entries(current.cost).some(([id, n]) => (w.player.bag[id] ?? 0) < n) ? notes('点红色的材料标签，查看配方或已发现的采集地点。') : ''}
   <div class="row-actions">${btn('map', '查看地图', 'map', 'soft small')}${goalButton(w, current.id, true)}</div></div>`
   }
   <div class="quests">${steps(w, w.track)
     .map(
       ([name, done], i) =>
         `<div class="quest ${done ? 'done' : ''}"><b>${done ? icon('check', 16) : String(i + 1).padStart(2, '0')}</b>${name}</div>`,
     )
     .join('')}</div>
   ${w.read ? notes('石碑拓片 · 浪花捎来星星，星光照亮新叶。') : ''}
  </div>`
  else if (tab === 1)
    body = `<div class="stack">${w.friends
      .map((f) =>
        !f.met
          ? `<div class="subcard unknown">${icon('paw')}未知的伙伴</div>`
          : `<div class="subcard">
    <div class="between"><h3>${icon('paw')}${spirits[f.id].name}</h3>${badge(`羁绊 ${Math.floor(f.bond / 2)} 级 · ${f.bond}/6`, 'rose')}</div>
    <p>${f.rewarded ? spirits[f.id].thanks : spirits[f.id].story}</p>${notes(spirits[f.id].reward)}
    ${w.atlas.current && w.follower !== f.id ? btn('camp', '返回泊舟岛', 'home', 'small soft') : btn(`travel:${f.id}`, w.follower === f.id ? '跟随中 · 互动' : '去找它', 'compass', 'small soft')}
  </div>`,
      )
      .join('')}</div>`
  else if (tab === 3)
    body = `<div class="stack">
  <div class="between"><h3>航海记录 · ${w.atlas.found.length}/18</h3>${badge(`探索 ${totalExplored(w)}%`)}</div>
  <p class="muted">每座外岛各有一份遗失记录。地图上的问号标记了可能的地点。</p>
  ${charts
    .slice(1)
    .map((c) => {
      const have = w.atlas.found.includes(c.id),
        visited = w.atlas.visited.includes(c.id),
        here = c.id === w.atlas.current
      return `<div class="subcard" style="display:grid;gap:7px">
      <div class="between"><h3>${icon(have ? 'logbook' : unlocked(w, c.id) ? 'compass' : 'lock', 18)}${c.name}</h3>
      ${btn(here ? 'map' : `inspect:${c.id}`, visited ? `${explored(w, c.id)}%` : '查看', 'next', 'small plain')}</div>
      ${have ? `<b>${c.find[1]}</b><p>${c.find[2]}</p>` : visited ? notes(`尚未拾取 · ${c.find[1]}`) : ''}
      </div>`
    })
    .join('')}
  <p class="muted">随脚步寻回的散页 · ${w.scenes.length} / ${postcards.length}</p>
  ${postcards.map((entry, i) => (w.scenes.includes(entry.id) ? `<div class="subcard"><h3>${icon('shell', 19)}${entry.title}</h3><p>${entry.text}</p>${notes(`${regions[i].name} · ${entry.hint}`)}</div>` : `<div class="subcard unknown">${icon('lock', 20)}第 ${i + 1} 页还在风里</div>`)).join('')}
 </div>`
  else body = libraryPage(w.book, m)
  return heading(
    '潮汐手记',
    'book',
    `<div class="stack"><div class="tabs">${['旅程', '岛灵', '图鉴', '拾遗'].map((label, i) => btn(`bookTab:${i}`, label, ['flag', 'paw', 'book', 'shell'][i], i === tab ? 'selected' : '')).join('')}</div>${body}</div>`,
  )
}
export function logScreen(w: World, m: MenuState) {
  const groups = ['全部', '行程', '状态', '营地', '战斗', '岛灵']
  const rows = w.journal.filter((l) => !m.tab || l.category === groups[m.tab])
  return heading(
    '行程日志',
    'logbook',
    `<div class="stack">${tabs('tab', groups, groups[m.tab])}<div class="journal">${rows.map((l) => `<div><time>第 ${1 + Math.floor(l.at / 1440)} 天<br>${formatTime(l.at)}</time><p>${badge(escapeHtml(l.category))} ${escapeHtml(l.text)}</p></div>`).join('') || notes('这里还没有记录。')}</div></div>`,
  )
}
export function rescueScreen(w: World, text: string) {
  return heading(
    '被潮团捡回来了',
    'heart',
    `<div class="stack"><div class="intro apricot">${icon('paw', 48)}<p>${w.atlas.current ? '潮团沿海沟把你带回了靠岸点。可以打开航图，免费返航。' : '潮团把你拖到背风的火堆边，湿透的衣物渐渐暖了。'}</p></div>
 <p>${escapeHtml(text)} 建筑、配方、羁绊和旅程进度都保留了。</p>
 ${notes(w.rescueCount === 1 ? '收到一枚潮汐纪念，新周目可以带上一件小礼物。' : '潮团拍拍背包，又把你扶了起来。')}
 ${btn('revive', w.atlas.current ? '在岸边醒来' : '在营地醒来', 'sun', 'primary wide')}</div>`,
    'compact',
  )
}
export function endScreen(w: World) {
  if (!w.ending) return ''
  const ship = w.ending === 'boat'
  return `<div class="outro" role="dialog" aria-label="旅程结局"><section class="panel">
   <div class="stack"><strong class="kicker">第 ${day(w)} 天 · ${w.mode === 'creative' ? '创造航志' : '潮汐纪念 +1'}</strong><h2>${icon(ship ? 'boat' : 'tower', 32)}${names[w.ending]}</h2>
   <p class="body-copy">${ship ? '补过的帆兜住第一缕风。潮团把虹贝按在耳边，听见了你要去的那片海。' : '第三声风铃落下，光穿过层云。很远的地方，一艘船用同样的节奏闪了三下。'}</p>
   ${btn('continue', '继续岛屿生活', 'island', 'primary wide')}${btn('new:survival', '开启新周目', 'compass', 'wide')}
   </div></section></div>`
}
