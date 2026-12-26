import { dist } from '../core/math'
import { type World, type Archive, type Book, formatTime, minute, day, atCamp, level } from '../game/state'
import { regions, home, postcards } from '../data/regions'
import { weatherNames, assetName, spirits, nodes, enemies } from '../data/world'
import { items, recipes, itemName } from '../data/catalog'
import { goal, steps } from '../game/journey'
import { raidDay } from '../game/time'
import type { MenuState } from './system'
import { btn, heading, tabs, badge, notes, costs } from './parts'
import { icon, iconFor, escapeHtml, weatherIcon } from './icons'
import { half, spacing, N } from '../game/terrain'

const names = { boat: '一帆风甜', signal: '星光有回音' }
export const endingName = (id: 'boat' | 'signal') => names[id]
export function libraryPage(b: Book, m: MenuState) {
  const labels = ['地区', '资源', '生物', '配方', '结局']
  const data: [string, string, string, boolean][] = []
  if (!m.tab)
    for (const [i, r] of regions.entries()) data.push(['island', r.name, r.summary, b.areas.includes(i)])
  if (m.tab === 1)
    for (const [k, n] of Object.entries(nodes))
      data.push([
        iconFor(k),
        n.name,
        `${regions[n.area].name} · ${Object.keys(n.yield).map(itemName).join('、')} · 每 ${n.regen / 60} 小时恢复${n.tool ? ` · 需${itemName(n.tool)}` : ''}`,
        b.nodes.includes(k),
      ])
  if (m.tab === 2) {
    data.push([
      'heart',
      '软软',
      '被海水带来的小果冻。轻轻拖一下，会弹回原来的形状。',
      b.creatures.includes('ruan'),
    ])
    for (const [id, f] of Object.entries(spirits))
      data.push(['paw', f.name, `喜欢${itemName(f.food)}。${f.reward}`, b.creatures.includes(id)])
    for (const [id, e] of Object.entries(enemies))
      data.push(['attack', e.name, e.tip, b.creatures.includes(id)])
  }
  if (m.tab === 3)
    for (const r of recipes)
      data.push([
        iconFor(r.out),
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
  <div class="cards">${data.map(([ic, name, info, seen]) => (seen ? `<div class="subcard"><h3>${icon(ic, 20)}${name}</h3><p>${info}</p></div>` : `<div class="subcard unknown">${icon('lock', 19)}尚未发现</div>`)).join('')}</div></div>`
}
export function album(a: Archive, m: MenuState) {
  return heading(
    '潮汐图鉴',
    'book',
    `<div class="stack"><div class="intro seafoam">${icon('shell', 39)}<p><b>潮汐纪念 ×${a.tokens}</b><br>只记录生存旅程。初次昏迷和每种结局都能解锁新周目纪念。</p></div>
  ${libraryPage(a.book, m)}</div>`,
  )
}
function goalButton(w: World, id: string, small = false) {
  const style = small ? 'primary small' : 'primary'
  if (id === 'camp-hut' && w.track === 'boat' && !w.book.endings.includes('boat') && !level(w, 'slip')) {
    return atCamp(w)
      ? btn('buildMenu:slip', '建造修船坞', 'build', style)
      : btn('camp', '先回营地', 'home', style)
  }
  if (id === 'start-wood') {
    if ((w.player.bag.wood ?? 0) >= 2) {
      return w.player.bag.stone
        ? btn('recipe:axe', '制作软胶斧', 'hammer', style)
        : btn('travel:start-stone', '去捡凝胶石', 'compass', style)
    }
  }
  return btn(`travel:${id}`, '前往目标', small ? 'compass' : 'flag', style)
}
export function bookScreen(w: World, m: MenuState) {
  const current = goal(w)
  const tab = Number(m.id) || 0
  let body = ''
  if (tab === 0)
    body = `<div class="stack">
   <div class="twins">${btn('track:boat', '重建帆船', 'boat', w.track === 'boat' ? 'selected' : '')}${btn('track:signal', '修复信标', 'tower', w.track === 'signal' ? 'selected' : '')}</div>
   <div class="subcard"><h3>${icon('flag', 20)}${current.name}</h3><p>${current.detail}</p>${costs(w.player.bag, current.cost)}
   ${Object.entries(current.cost).some(([id, n]) => (w.player.bag[id] ?? 0) < n) ? notes('点红色的材料标签，查看配方或已发现的采集地点。') : ''}
   <div class="row-actions">${btn('map', '查看地图', 'map', 'soft small')}${goalButton(w, current.id, true)}</div></div>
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
    ${btn(`travel:${f.id}`, w.follower === f.id ? '跟随中 · 互动' : '去找它', 'compass', 'small soft')}
  </div>`,
      )
      .join('')}</div>`
  else if (tab === 3)
    body = `<div class="stack">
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
function loc(x: number, z: number) {
  return `left:${(x + 25) * 2}%;top:${(z + 27) * 2}%`
}
function chart(w: World) {
  // Trace the actual dry cells, so the hand map follows the seed.
  const d: string[] = []
  for (let j = 1; j < N - 1; j++)
    for (let i = 1; i < N - 1; i++) {
      const idx = j * N + i
      if (w.ground.height[idx] <= w.ground.sea + 0.07) continue
      const x = (i - half) * spacing,
        z = (j - half) * spacing
      let a = 0,
        best = Infinity
      for (const [k, r] of regions.entries()) {
        const distance = (x - r.x) ** 2 + (z - r.z) ** 2
        if (distance < best) {
          best = distance
          a = k
        }
      }
      const zone = w.book.areas.includes(a) ? a : 6
      d[zone] = `${d[zone] ?? ''}M${(25 + x).toFixed(1)} ${(27 + z).toFixed(1)}h.69v.69h-.69Z`
    }
  const colours = ['#b7db86', '#ffe4ab', '#7dddb1', '#67b596', '#c4acec', '#f7c0cc', '#b5d3cf']
  const terrain = d.map((path, i) => `<path fill="${colours[i]}" d="${path}"/>`).join('')
  const here = goal(w)
  const marker = (x: number, z: number, css: string, content: string) =>
    `<span class="pin ${css}" style="${loc(x, z)}">${content}</span>`
  const pinNodes = w.objects
    .filter((o) => w.known.includes(o.id) && nodes[o.kind])
    .map((o) => marker(o.x, o.z, `node ${o.stock ? '' : 'dry'}`, icon(iconFor(o.kind), 11)))
    .join('')
  return `<div class="chart active-zone" data-chart title="点选陆地前往">
    <svg class="map-isle" viewBox="0 0 50 50" aria-hidden="true">${terrain}</svg>
    ${pinNodes}
    ${regions.map((r, i) => marker(r.x, r.z - 2.06, 'area', w.book.areas.includes(i) ? r.name : '?')).join('')}
    ${marker(home.x, home.z, 'hut', icon('home', 15))}
    ${marker(here.target.x, here.target.z, 'target', icon('flag', 17))}
    ${marker(w.player.x, w.player.z, 'you', icon('drop', 15))}
    <b class="north">N</b>
  </div>`
}
export function mapScreen(w: World, m: MenuState) {
  const current = goal(w)
  const known = w.objects
    .filter((o) => w.known.includes(o.id) && nodes[o.kind])
    .sort((a, b) => dist(a, w.player) - dist(b, w.player))
  const tabsList = ['路线', '资源', '营地']
  const rows =
    m.tab === 0
      ? regions
          .map((r, i) => (w.book.areas.includes(i) ? btn(`zone:${i}`, r.name, 'compass', 'route') : null))
          .join('')
      : m.tab === 1
        ? known
            .map((o) =>
              btn(
                `travel:${o.id}`,
                `${assetName(o.kind)} · ${o.stock ? `${o.stock} 次` : `${Math.max(0, o.next - w.clock)} 分钟`}`,
                iconFor(o.kind),
                'route',
              ),
            )
            .join('')
        : w.objects
            .filter(
              (o) => /^b\d+$/.test(o.id) || ['camp-hut', 'camp-fire', 'camp-bench', 'wreck'].includes(o.id),
            )
            .map((o) => btn(`travel:${o.id}`, assetName(o.kind), 'pin', 'route'))
            .join('')
  return heading(
    '岛屿地图',
    'map',
    `<div class="stack">
  <div class="between"><b>第 ${day(w)} 天　${formatTime(minute(w))}</b>${badge(`${icon(weatherIcon[w.weather], 15)} ${weatherNames[w.weather]}　明日${weatherNames[w.forecast]}`)}</div>
  <div class="map-layout"><div>${chart(w)}<div class="legend">${icon('drop', 16)} 你　${icon('home', 16)} 营地　${icon('flag', 16)} 目标</div></div>
  <div class="stack nav-list"><h3>${current.name}</h3><p>${current.detail}</p>${goalButton(w, current.id)}
   ${tabs('tab', tabsList, tabsList[m.tab])}<div class="routes">${rows || notes('再靠近些，资源就会记在海图上。')}</div>
  </div></div>
  ${notes(`点海图上的陆地或地点列表，自动步行前往。移动可随时接管。${raidDay(w) ? '今晚 21 时注意营地夜袭。' : ''}`)}
 </div>`,
    'wide-panel',
  )
}
export function rescueScreen(w: World, text: string) {
  return heading(
    '被潮团捡回来了',
    'heart',
    `<div class="stack"><div class="intro apricot">${icon('paw', 48)}<p>潮团用小爪子把你拖回火堆边，又塞了一片虹贝到你手里。</p></div>
 <p>${escapeHtml(text)} 建筑、配方、羁绊和旅程进度都保留了。</p>
 ${notes(w.rescueCount === 1 ? '收到一枚潮汐纪念，新周目可以带上一件小礼物。' : '潮团拍拍背包，又把你扶了起来。')}
 ${btn('revive', '在营地醒来', 'sun', 'primary wide')}</div>`,
    'compact',
  )
}
export function endScreen(w: World) {
  if (!w.ending) return ''
  const ship = w.ending === 'boat'
  return `<div class="outro" role="dialog" aria-label="旅程结局"><section class="panel">
   <div class="stack"><strong class="kicker">第 ${day(w)} 天 · 潮汐纪念 +1</strong><h2>${icon(ship ? 'boat' : 'tower', 32)}${names[w.ending]}</h2>
   <p class="body-copy">${ship ? '补过的帆兜住第一缕风。潮团把虹贝按在耳边，听见了你要去的那片海。' : '第三声风铃落下，光穿过层云。很远的地方，一艘船用同样的节奏闪了三下。'}</p>
   ${btn('continue', '继续岛屿生活', 'island', 'primary wide')}${btn('new:survival', '开启新周目', 'compass', 'wide')}
   </div></section></div>`
}
