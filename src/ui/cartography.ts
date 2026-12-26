import { charts, site, goalId, cacheId, type Chart } from '../data/charts'
import { regions, home, gates } from '../data/regions'
import { weatherNames, assetName, nodes } from '../data/world'
import { itemName, bagText } from '../data/catalog'
import { type World, day, minute, formatTime, exploring } from '../game/state'
import { type Point, dist } from '../core/math'
import { chartTerrain, edges } from '../game/islands'
import { groundY, extent, spacing, half, N, type Ground } from '../game/terrain'
import { goal } from '../game/journey'
import {
  travelError,
  packingList,
  unlocked,
  currentChart,
  totalExplored,
  explored,
  missionAt,
  onward,
} from '../game/voyage'
import { goalButton } from './journal'
import { heading, btn, badge, notes, tabs, costs } from './parts'
import { icon, iconFor, weatherIcon, tile } from './icons'
import type { MenuState } from './system'

const tones = [
  0xe0ca97, 0x779867, 0x96a577, 0x839491, 0xb08056, 0x547867, 0xe3dcb6, 0xd2e5ea, 0x626467, 0xc99c71,
  0x847457, 0xb5ab91,
]
const memo = new WeakMap<Ground, { rev: number; sea: number; layer: HTMLCanvasElement }>()
// Source relief and markers live in one north-up coordinate system in all three views.
function relief(g: Ground, quick = false) {
  const hit = memo.get(g)
  if (hit?.rev === g.revision && hit.sea === g.sea) return hit.layer
  const layer = document.createElement('canvas'),
    n = quick ? N - 1 : 288,
    divisions = quick ? 1 : 3
  layer.width = layer.height = n
  const pen = layer.getContext('2d')!,
    pixels = pen.createImageData(n, n)
  for (let j = 0, i = 0; j < n; j++)
    for (let k = 0; k < n; k++, i += 4) {
      const x = ((k + 0.5) * spacing) / divisions - extent,
        z = ((j + 0.5) * spacing) / divisions - extent
      const h = groundY(g, x, z) - g.sea
      const idx = Math.round(z / spacing + half) * N + Math.round(x / spacing + half)
      const d = g.height[idx] - (g.height[idx - N - 1] ?? g.height[idx])
      const tone =
        h < -0.94
          ? 0x183d49
          : h < -0.5
            ? 0x1e525d
            : h < -0.15
              ? 0x266d73
              : h < 0.035
                ? 0x47a19c
                : h < 0.185
                  ? 0xf6dfab
                  : (tones[g.paint[idx]] ?? tones[0])
      const line = h > 0 && h % 0.5 < 0.045
      const light =
        (h > 0
          ? Math.min(1.34, Math.max(0.62, 1 + d * 0.39 + h * 0.022))
          : 1 + Math.max(-0.17, h * 0.083)) * (line ? 0.9 : 1)
      const land = ((j * 9301 + k * 46807 + j * k * 1723) % 17) / 3
      for (let a = 0; a < 3; a++) pixels.data[i + a] = ((tone >> (16 - a * 8)) & 255) * light + land
      pixels.data[i + 3] = 255
    }
  pen.putImageData(pixels, 0, 0)
  if (!quick) memo.set(g, { rev: g.revision, sea: g.sea, layer })
  return layer
}
const coord = (v: number) => ((v + extent) * 512) / (extent * 2)
export const pointOnChart = (u: number, v: number) => ({ x: extent * (2 * u - 1), z: extent * (2 * v - 1) })
const homePaths: Point[][] = [
  [regions[1], home, regions[2]],
  [regions[1], gates[0], regions[3]],
  [regions[2], gates[1], regions[4], gates[2], regions[5]],
]
// Give the whole atlas a coastline in its first paint. The cross sections below
// are the ones used to build the walkable island, at the same scale as its trails.
function outline(p: CanvasRenderingContext2D, c: Chart) {
  const k = 256 / extent
  const links = edges(c)
  const color: Record<Chart['coast'], string> = {
    沙湾: '#d4bc89',
    盐泽: '#a3895d',
    山林: '#608568',
    峡谷: '#a79178',
    矿脊: '#85888a',
    冰川: '#c4dae1',
    灰烬: '#746e66',
    灯港: '#ad825f',
    礁群: '#a4ac9c',
  }
  p.fillStyle = '#183d49'
  p.fillRect(0, 0, 512, 512)
  p.save()
  p.translate(256, 256)
  p.scale(k, k)
  for (const inset of [0.92, 0, -0.65]) {
    p.fillStyle = inset > 0 ? '#3e9092' : inset === 0 ? '#efd7a2' : color[c.coast]
    p.beginPath()
    for (const [[x, z, r], [u, v, t]] of links) {
      const len = Math.hypot(u - x, v - z) || 1
      const dx = (z - v) / len,
        dz = (u - x) / len
      const a = r + inset,
        b = t + inset
      p.moveTo(x + dx * a, z + dz * a)
      p.lineTo(x - dx * a, z - dz * a)
      p.lineTo(u - dx * b, v - dz * b)
      p.lineTo(u + dx * b, v + dz * b)
      p.closePath()
    }
    for (const [x, z, r] of c.shore) {
      p.moveTo(x + r + inset, z)
      p.arc(x, z, r + inset, 0, Math.PI * 2)
    }
    p.fill()
  }
  p.restore()
}
export function drawChart(
  el: HTMLCanvasElement,
  g: Ground | undefined,
  c: Chart,
  w?: World,
  mode: 'mini' | 'detail' | 'stamp' | 'outline' = 'detail',
) {
  const p = el.getContext('2d')!
  p.setTransform(el.width / 512, 0, 0, el.height / 512, 0, 0)
  if (g) p.drawImage(relief(g, mode === 'outline'), 0, 0, 512, 512)
  else outline(p, c)
  const small = mode === 'mini',
    stamp = mode === 'stamp' || mode === 'outline'
  const paths = c.id
    ? c.trails.map((a) =>
        a.map((i) => {
          const original = site(c, i)
          if (w?.mode !== 'creative') return original
          const n = c.jobs.findIndex((j) => j.at === i)
          return n >= 0
            ? (missionAt(w, goalId(n)) ?? original)
            : i === c.find[0]
              ? (missionAt(w, cacheId) ?? original)
              : original
        }),
      )
    : homePaths
  const mark = (at: Point, r: number, color: string, edge: string, width = 2) => {
    p.beginPath()
    p.arc(coord(at.x), coord(at.z), r, 0, Math.PI * 2)
    p.fillStyle = color
    p.fill()
    p.strokeStyle = edge
    p.lineWidth = width
    if (width) p.stroke()
  }
  const label = (at: Point, text: string, size = 15) => {
    p.font = `600 ${size}px system-ui`
    p.textAlign = 'center'
    p.textBaseline = 'middle'
    p.strokeStyle = '#132b2c'
    p.lineWidth = 4
    p.strokeText(text, coord(at.x), coord(at.z) + 1)
    p.fillStyle = '#fff4d6'
    p.fillText(text, coord(at.x), coord(at.z) + 1)
  }
  p.lineCap = 'round'
  p.lineJoin = 'round'
  if (!small && !stamp) {
    p.strokeStyle = '#d7f4ee1c'
    p.lineWidth = 1
    for (let n = 0; n <= 512; n += 64) {
      p.beginPath()
      p.moveTo(n, 0)
      p.lineTo(n, 512)
      p.moveTo(0, n)
      p.lineTo(512, n)
      p.stroke()
    }
  }
  for (const [index, r] of c.danger) mark(site(c, index), (r * 256) / extent, '#c3311d50', '#e98755ad', 2)
  for (const nodes of paths) {
    p.beginPath()
    for (const [i, a] of nodes.entries()) p[i ? 'lineTo' : 'moveTo'](coord(a.x), coord(a.z))
    p.lineWidth = small ? 10 : 5
    p.strokeStyle = '#2a312894'
    p.stroke()
    p.lineWidth = small ? 5 : 2.7
    p.setLineDash([6, 6])
    p.strokeStyle = '#ffe9be'
    p.stroke()
    p.setLineDash([])
  }
  if (stamp) {
    mark(c.id ? site(c, 0) : home, 10, '#f5b86e', '#111f22')
    return
  }
  const ink = '#102526'
  if (w && !small) {
    for (const a of w.objects)
      if (nodes[a.kind] && w.known.includes(a.id)) mark(a, 4.7, a.stock ? '#c8ffe3' : '#69837c', ink)
    for (const a of w.enemies) if (a.hp > 0 && dist(a, w.player) < 8) mark(a, 6, '#e87559', ink)
  }
  if (!c.id) {
    for (const [i, a] of regions.entries()) {
      mark(a, small ? 8 : 6, i ? '#e1e6c6' : '#073734', '#faf7d8')
      if (!small)
        label(
          { ...a, z: a.z - 2.2 },
          w && !w.book.areas.includes(i) && w.mode === 'survival' ? '未踏足' : a.name,
          17,
        )
    }
    if (w?.mode === 'survival')
      for (const [i, a] of gates.entries()) mark(a, 7, w.gates[i] ? '#7efaca' : '#df8755', ink)
  } else {
    const at = (id: string, n: number) => (w && missionAt(w, id)) || site(c, n)
    mark(at('landing', 0), small ? 14 : 10, ink, '#b5fff0', 4)
    const find = at(cacheId, c.find[0])
    if (!small) {
      mark(find, 10, '#264540', '#f5e9ce')
      label(find, w?.atlas.found.includes(c.id) ? '✓' : '?', 14)
    }
    for (const [i, j] of c.jobs.entries()) {
      const pos = at(goalId(i), j.at)
      mark(pos, small ? 10 : 13, w && w.atlas.steps[c.id] > i ? '#187360' : ink, '#f8e1b1', 2)
      if (!small) label(pos, String(i + 1), 16)
    }
  }
  if (!small) label({ x: 25, z: -25 }, 'N ↑', 18)
  if (!w) return
  const next = goal(w)
  if (next.id !== 'atlas' && exploring(w)) {
    mark(next.target, small ? 20 : 18, '#e6bc4b33', '#241d13', small ? 8 : 6)
    mark(next.target, small ? 20 : 18, '#edb64c11', '#ffd069', small ? 5 : 4)
  }
  if (!exploring(w)) return
  p.save()
  p.translate(coord(w.player.x), coord(w.player.z))
  p.rotate(-w.player.facing)
  p.scale(small ? 1.8 : 1, small ? 1.8 : 1)
  p.beginPath()
  p.moveTo(0, 16)
  p.lineTo(10, -10)
  p.lineTo(0, -6)
  p.lineTo(-10, -10)
  p.closePath()
  p.fillStyle = '#efffff'
  p.lineWidth = 4
  p.strokeStyle = ink
  p.stroke()
  p.fill()
  p.restore()
}
let seedUsed = 0
const chartsMemo = new Map<number, Ground>()
export function paintCharts(root: HTMLElement, w: World | undefined, seed: number) {
  const list = Array.from(root.querySelectorAll<HTMLCanvasElement>('[data-region-map]'))
  if (!list.length) return
  if (seedUsed !== seed) {
    chartsMemo.clear()
    seedUsed = seed
  }
  function ground(id: number) {
    return w?.atlas.current === id
      ? w.ground
      : (w?.atlas.maps.find((m) => m.id === id)?.ground ?? chartsMemo.get(id))
  }
  function render(el: HTMLCanvasElement, id: number, full: boolean) {
    let g = ground(id)
    if (full && !g) {
      g = chartTerrain(seed, id)
      chartsMemo.set(id, g)
    }
    const live = w?.atlas.current === id ? w : undefined
    const style = el.width >= 256 ? 'detail' : full ? 'stamp' : 'outline'
    drawChart(el, g, charts[id], live, style)
    el.dataset.relief = full ? 'full' : 'outline'
  }
  // Draw the home island and detail panels synchronously. Reuse completed
  // reliefs, and use the player's actual heights for every modified island.
  const queue: HTMLCanvasElement[] = []
  for (const el of list) {
    const id = Number(el.dataset.regionMap)
    const g = ground(id)
    const cached = g && memo.get(g)
    const full = !id || el.width >= 256 || !!(g && cached?.rev === g.revision && cached.sea === g.sea)
    render(el, id, full)
    if (!full) queue.push(el)
  }
  function refine() {
    const el = queue.shift()
    if (!el?.isConnected) return
    render(el, Number(el.dataset.regionMap), true)
    if (queue.length) requestAnimationFrame(refine)
  }
  if (queue.length) requestAnimationFrame(refine)
}
const image = (c: Chart, size: number, jump = false) =>
  `<canvas class="relief" data-region-map="${c.id}" ${jump ? 'data-chart' : ''} width="${size}" height="${size}" aria-label="${c.name}地形与路线"></canvas>`
const order = (id: number) => String(id + 1).padStart(2, '0')
export function atlasScreen(w?: World) {
  const free = w?.mode !== 'survival',
    next = w && onward(w)
  const summary = free ? '任选一岛 · 无敌探索与塑形' : '完成本岛主线，开辟下一条航线'
  return heading(
    '群岛航图',
    'compass',
    `<div class="stack"><div class="atlas-head"><strong>${summary}</strong> ${w ? badge(`到访 ${w.atlas.visited.length}/${charts.length} · 探索 ${totalExplored(w)}%`) : badge('全岛开放')}</div>
 ${w && !free && w.atlas.current ? btn('sail:0', '免费返航 · 泊舟营地', 'home', 'primary wide') : ''}
 ${['归港', '探路', '远航', '呼救', '支线']
   .map(
     (
       sector,
       i,
     ) => `<h3 class="sector">${sector} <small>${['营地与六片陆区', '两条出路的共同航线', '帆船航线', '信标航线', '可选的补给航线'][i]}</small></h3>
 <div class="isles">${charts
   .filter((c) => c.sector === sector)
   .map((c) => {
     const ok = !w || unlocked(w, c.id),
       here = w?.atlas.current === c.id,
       visited = w?.atlas.visited.includes(c.id)
     return `<button class="isle ${here ? 'here' : ok ? '' : 'locked'}" data-act="inspect:${c.id}">${image(c, 160)}<span>
 <small>${order(c.id)}　${c.coast} ${!free && next === c ? ' · 推荐' : ''}</small><strong>${c.name}</strong>
 <em>${here ? '当前 · ' : visited ? '到访 · ' : ''}${visited && w ? `${explored(w, c.id)}%` : ok ? '可出发' : `需完成${charts[c.from].name}`}</em></span>${icon(ok ? 'next' : 'lock', 17)}</button>`
   })
   .join('')}</div>`,
   )
   .join('')}
 ${notes(`探索度按主线进度和失落记录统计。泊舟岛按六个陆区统计。${free ? '创造存档单独记录，进度不限制进入。' : '航行消耗游戏时间。返航会保留各岛进度。'}`)}</div>`,
    'wide-panel atlas',
  )
}
export function departureScreen(id: number, w?: World) {
  const c = charts[id],
    free = w?.mode !== 'survival',
    here = w?.atlas.current === id
  const error = w ? travelError(w, id) : '',
    pack = w && !free ? packingList(w, c) : undefined
  return heading(
    c.name,
    'compass',
    `<div class="map-layout"><div>${image(c, 512)}<div class="legend">${c.id ? '数字为调查点　? 遗失记录　红圈为险区' : '泊舟营地和周边五片陆区'}</div></div>
 <div class="stack"><div class="between">${badge(`${c.sector} · ${c.coast}`)} ${badge(free ? '无敌' : c.passage ? `航行 ${c.passage} 分钟` : '免费返航')}</div>
 <p>${c.brief}</p>${c.id ? `<div class="line"><b>${icon(weatherIcon[c.weather], 18)} ${weatherNames[c.weather]}　${c.risk}</b><span>${c.jobs.length} 站 · 1 份记录</span></div>` : ''}
 <h3>当地资源</h3><div class="sources">${[...new Set(c.sources)].map((k) => `<span>${tile(k, 25, true)}${assetName(k)}</span>`).join('')}</div>
 ${pack && c.id && w ? `<p>${pack.gear.length ? `建议携带 ${pack.gear.map(itemName).join('、')}` : '可就地取材'}</p>${pack.missing.length ? notes(`尚未携带 ${pack.missing.join('、')}，可随时返航补给。`) : ''}${pack.low.length ? notes(`耐久偏低 · ${pack.low.join('、')}，建议在营地修理。`) : ''}${costs(w.player.bag, pack.goods)}${notes(`岛上可采集部分所需材料。成功后获得 ${bagText(c.reward)}`)}` : ''}
 ${here ? btn('map', '查看当前岛', 'map', 'primary wide') : btn((w ? 'sail:' : 'chooseStart:') + id, error || (w ? '起航' : '从这里开始创造'), 'boat', 'primary wide', error ? 'disabled' : '')}
 </div></div>`,
    'wide-panel',
  )
}

export function mapScreen(w: World, m: MenuState) {
  const c = currentChart(w),
    current = goal(w),
    edit = !exploring(w)
  const names = [c.id ? '调查点' : '陆区', '资源', '设施']
  const go = (id: string, name: string, ic = 'pin') => btn(`travel:${id}`, name, ic, 'route')
  const known = w.objects
    .filter((o) => nodes[o.kind] && w.known.includes(o.id))
    .sort((a, b) => dist(a, w.player) - dist(b, w.player))
  const rows =
    m.tab === 0
      ? c.id
        ? [
            go('landing', '返航点', 'boat'),
            ...c.jobs.map((j, i) =>
              go(goalId(i), `${i + 1} · ${j.action}`, i < w.atlas.steps[c.id] ? 'check' : 'flag'),
            ),
            go(cacheId, c.find[1], 'logbook'),
          ].join('')
        : regions
            .map((r, i) =>
              w.book.areas.includes(i) || w.mode === 'creative'
                ? btn(`zone:${i}`, r.name, 'compass', 'route')
                : '',
            )
            .join('')
      : m.tab === 1
        ? known
            .map((o) =>
              go(
                o.id,
                `${assetName(o.kind)} · ${o.stock ? `${o.stock} 次` : `${Math.max(0, o.next - w.clock)} 分钟`}`,
                iconFor(o.kind),
              ),
            )
            .join('')
        : w.objects
            .filter(
              (o) => /^b\d+$/.test(o.id) || ['camp-hut', 'camp-fire', 'camp-bench', 'wreck'].includes(o.id),
            )
            .map((o) => go(o.id, assetName(o.kind)))
            .join('')
  return heading(
    '岛屿地图',
    'map',
    `<div class="stack">
 <div class="between"><b>${c.name} · ${explored(w, c.id)}%</b>${btn('atlas', '群岛航图', 'compass', 'small primary')}</div>
 <div class="map-layout"><div>${image(c, 512, true)}<div class="legend">${edit ? '点地图移动视角' : '白箭头 · 你　金圈 · 目标'}　${c.id ? '红圈 · 险区' : '橙点 · 关隘'}</div></div>
 <div class="stack nav-list"><div class="between">第 ${day(w)} 天　${formatTime(minute(w))} ${badge(`${icon(weatherIcon[w.weather], 15)} ${weatherNames[w.weather]} · ${c.id ? c.risk : `明日${weatherNames[w.forecast]}`}`)}</div>
 ${edit ? btn('toggleWalk', '无敌探索', 'play', 'primary') : `<h3>${current.name}</h3><p>${current.detail}</p>${goalButton(w, current.id)}`}
 ${tabs('tab', names, names[m.tab])}<div class="routes">${rows || notes('靠近后会记在海图上。')}</div></div></div>
 ${notes(edit ? '继续塑形或切换到探索。' : '点选陆地或地点自动前往。移动即可接管。')}</div>`,
    'wide-panel',
  )
}

export function landfall(w: World) {
  const c = currentChart(w),
    next = charts.filter((a) => a.from === c.id)
  const free = w.mode === 'creative',
    note = w.atlas.found.includes(c.id)
  return heading(
    `${c.name} · 主线完成`,
    'flag',
    `<div class="stack">
 <div class="intro cove"><p>${c.jobs.at(-1)?.text}</p></div>
 ${free ? notes('已记入本次创造航志。') : `<h3>补给 · ${bagText(c.reward)}</h3>${Object.values(w.atlas.supplies).some((v) => v) ? notes('有补给寄存在泊舟岛，回营后可在小屋领取。') : ''}`}
 <div class="between"><strong>本岛探索 ${explored(w, c.id)}%</strong>${badge(note ? '记录已收录' : '记录未找到')}</div>
 ${next.map((a) => btn(`inspect:${a.id}`, (free ? '推荐航线 · ' : '已解锁 · ') + a.name, 'boat', 'primary wide')).join('')}
 ${note ? '' : btn(`travel:${cacheId}`, `寻找${c.find[1]}`, 'logbook', 'soft wide')}
 ${btn('atlas', '查看全部航线', 'compass', 'soft wide')}</div>`,
    'compact',
  )
}
