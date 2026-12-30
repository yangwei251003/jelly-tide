import { reefs } from '../data/reefs'
import { posts } from '../data/tideposts'
import { passageMinutes } from '../game/voyage'
import { diveCount } from '../game/diving'
import { dueStores, postLabel } from '../game/tideposts'
import { reefDoor } from './soundings'
import { dist, type Point } from '../core/math'
import { bagText, itemName } from '../data/catalog'
import { type Chart, cacheId, charts, goalId, hazardHelp, site } from '../data/charts'
import { gates, home, regions } from '../data/regions'
import { assetName, nodes, weatherNames } from '../data/world'
import { localFinds } from '../game/foraging'
import { firstSail } from '../game/guide'
import { chartTerrain, edges, profileOf } from '../game/islands'
import { goal } from '../game/journey'
import { day, exploring, findBy, formatTime, minute, type World } from '../game/state'
import { moorings, neighbours } from '../game/swimming'
import { extent, type Ground, groundY, half, N, spacing } from '../game/terrain'
import {
  currentChart,
  explored,
  missionAt,
  onward,
  packingList,
  totalExplored,
  travelError,
  unlocked,
} from '../game/voyage'
import { icon, iconFor, tile, weatherIcon } from './icons'
import { goalButton } from './journal'
import { badge, btn, costs, heading, notes, tabs } from './parts'
import { isletInk, paintIslet, routeSheet } from './searoutes'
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
  const pen = layer.getContext('2d', { willReadFrequently: true })!,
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
function outline(p: CanvasRenderingContext2D, c: Chart, pin = false) {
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
  if (!pin) {
    p.fillStyle = '#183d49'
    p.fillRect(0, 0, 512, 512)
  }
  p.save()
  p.translate(256, 256)
  p.scale(k, k)
  for (const inset of [0.92, 0, -0.65]) {
    p.fillStyle = pin
      ? inset > 0
        ? '#36574966'
        : inset === 0
          ? '#573d23'
          : isletInk(c)
      : inset > 0
        ? '#3e9092'
        : inset === 0
          ? '#efd7a2'
          : color[c.coast]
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
  const p = el.getContext('2d', { willReadFrequently: true })!
  p.setTransform(el.width / 512, 0, 0, el.height / 512, 0, 0)
  if (g) p.drawImage(mode === 'detail' ? inkWash(g) : relief(g, mode === 'outline'), 0, 0, 512, 512)
  else outline(p, c)
  if (mode === 'mini' && g) preparePlate(g)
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
    p.strokeStyle = '#4a311c28'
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
    p.strokeStyle = small || stamp ? '#2a312894' : '#ffefbad9'
    p.stroke()
    p.lineWidth = small ? 5 : 2.7
    p.setLineDash([6, 6])
    p.strokeStyle = small || stamp ? '#ffe9be' : '#672c1aff'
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
  if (w && exploring(w))
    for (const b of moorings(w)) {
      if (!unlocked(w, b.id)) continue
      const x = coord(b.p.x),
        y = coord(b.p.z)
      const scale = small ? 1.28 : 1
      p.save()
      p.translate(x, y)
      p.scale(scale, scale)
      p.strokeStyle = ink
      p.fillStyle = '#f69637'
      p.lineWidth = 3
      p.beginPath()
      p.moveTo(-8, -10)
      p.lineTo(11, -5)
      p.lineTo(-8, 1)
      p.closePath()
      p.fill()
      p.stroke()
      p.beginPath()
      p.moveTo(-8, -10)
      p.lineTo(-8, 8)
      p.stroke()
      p.fillStyle = '#ffebbb'
      p.fillRect(-13, 6, 12, 5)
      p.strokeRect(-13, 6, 12, 5)
      p.restore()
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
  if (!small) north(p)
  if (!w) return
  const next = goal(w),
    tip = firstSail(w)
  const aim = tip?.target ? findBy(w, tip.target) : next.id !== 'atlas' ? next.target : undefined
  if (aim && exploring(w)) {
    mark(aim, small ? 20 : 18, '#e6bc4b33', '#241d13', small ? 8 : 6)
    mark(aim, small ? 20 : 18, '#edb64c11', '#ffd069', small ? 5 : 4)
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
let seedUsed = ''
const chartsMemo = new Map<number, Ground>()
export function paintCharts(root: HTMLElement, w: World | undefined, seed: number) {
  const list = Array.from(root.querySelectorAll<HTMLCanvasElement>('[data-region-map]'))
  if (!list.length) return
  const coastKey = [seed, w?.passage.level ?? 1, ...(w?.passage.oldShores ?? [])].join('/')
  if (seedUsed !== coastKey) {
    chartsMemo.clear()
    seedUsed = coastKey
  }
  function ground(id: number) {
    return w?.atlas.current === id
      ? w.ground
      : (w?.atlas.maps.find((m) => m.id === id)?.ground ?? chartsMemo.get(id))
  }
  const painted = new Set<number>()
  function render(el: HTMLCanvasElement, id: number, full: boolean) {
    let g = ground(id)
    if (full && !g) {
      g = chartTerrain(seed, id, w ? profileOf(w, id) : 1)
      chartsMemo.set(id, g)
    }
    const live = w?.atlas.current === id ? w : undefined
    const style = el.width >= 256 ? 'detail' : full ? 'stamp' : 'outline'
    drawChart(el, g, charts[id], live, style)
    el.dataset.relief = full ? 'full' : 'outline'
    // The sea chart and its list share one itinerary. Show both on the first
    // paint, including saved coastlines. The later height cut replaces all pixels.
    if (painted.has(id)) return
    const pin = root.querySelector<HTMLCanvasElement>(`canvas[data-islet="${id}"]`)
    if (!pin) return
    if (g) {
      paintIslet(pin, charts[id], g)
      painted.add(id)
    } else {
      const pen = pin.getContext('2d')!
      pen.setTransform(pin.width / 512, 0, 0, pin.height / 512, 0, 0)
      pen.clearRect(0, 0, 512, 512)
      outline(pen, charts[id], true)
    }
  }
  // Draw the home island and detail panels synchronously. Reuse completed
  // reliefs, and use the player's actual heights for every modified island.
  const queue: HTMLCanvasElement[] = []
  for (const el of list) {
    const id = Number(el.dataset.regionMap)
    // A fogged index entry is only a spacer for the mist illustration.
    // Do not generate or queue its terrain while the route is locked.
    if (el.closest('.isle.locked')) continue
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
 ${w ? `<div class="atlas-ledger"><span>${icon('wave', 16)}浅潜 ${w.passage.diving.finds.length}/${3 * reefs.length}</span><span>${icon('logbook', 16)}遗址抉择 ${w.passage.posts.filter(Boolean).length}/${posts.length}</span><span>${icon('boat', 16)}顺潮标 ${w.passage.fairways.length}/${charts.length}</span></div>` : ''}
 <div class="sea-atlas">
 <div class="atlas-drawing">
  ${routeSheet(w)}
  <div class="atlas-key">${w ? `<span>${icon('flag', 15)}当前位置</span>` : ''}
  ${free ? `<span>${icon('compass', 16)}点岛屿选航线</span>` : `<span>${icon('compass', 16)}推荐</span><span>${icon('lock', 14)}迷雾未散</span>`}
  <span>${free ? '全部开放' : '点岛屿看详情'}</span></div>
 </div>
 <div class="atlas-index">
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
 <em>${here ? '当前 · ' : visited ? '到访 · ' : ''}${visited && w ? `${explored(w, c.id)}%` : ok ? '可出发' : `需完成${charts[c.from].name}`}</em>${visited && w ? `<small class="isle-soundings">浅潜 ${diveCount(w, c.id)}/3${w.passage.fairways.includes(c.id) ? ' · 顺潮' : ''}${dueStores(w, c.id) ? ' · 可补给' : ''}</small>` : ''}</span>${icon(ok ? 'next' : 'lock', 17)}</button>`
   })
   .join('')}</div>`,
   )
   .join('')}
 </div></div>
 ${notes(`探索度按主线进度和失落记录统计。泊舟岛按六个陆区统计。浅潜和遗址抉择单独记录。${free ? '创造存档单独记录，进度不限制进入。' : '航行消耗游戏时间。返航会保留各岛进度。'}`)}</div>`,
    'wide-panel atlas',
  )
}
// This is advice, never an extra gate. Mount it before the map so it remains
// visible on narrow phones, even if the player heads straight for the footer.
function fogPreparation(w: World) {
  const { tools, bag } = w.player
  const mask = tools.mask ?? 0
  const soup = bag.broth ?? 0
  const tonic = bag.tonic ?? 0
  const medicine = soup || !tonic ? 'broth' : 'tonic'
  const open = (id: string, held: number) => {
    const label = (held ? '查看' : '制作') + itemName(id)
    return btn(
      `${held ? 'restPack' : 'recipe'}:${id}`,
      `${tile(id, 25)}${label}`,
      '',
      held ? 'primary' : 'soft',
      '',
      label,
    )
  }
  return `<section class="sleep-check" aria-label="出航防护">
    <strong>${icon('warning', 20)}硫雾会累积内伤</strong>
    <p>内伤达到 16 点，睡觉也会掉血。面罩能减轻八成雾伤。</p>
    <div><b>${mask ? `面罩耐久 ${mask}` : '未带面罩'}</b>${open('mask', mask)}</div>
    <div><b>药汤 ${soup} · 补剂 ${tonic}</b>${open(medicine, soup || tonic)}</div>
  </section>`
}

export function departureScreen(id: number, w?: World) {
  const c = charts[id],
    free = w?.mode !== 'survival',
    here = w?.atlas.current === id
  const error = w ? travelError(w, id) : '',
    pack = w && !free ? packingList(w, c) : undefined
  if (w && !unlocked(w, id)) {
    const prior = charts[c.from]
    return heading(
      c.name,
      'compass',
      `<div class="stack">
    <div class="clouded">${icon('lock', 30)}<strong>迷雾未散</strong></div>
    <p>${c.name}在${prior.name}的航线尽头。完成前一座岛的调查，就能辨认海岸和水道。</p>
    ${btn(`sail:${id}`, error, 'boat', 'primary wide', 'disabled')}
    ${btn(`inspect:${prior.id}`, `查看${prior.name}`, 'compass', 'soft wide')}
    </div>`,
      'compact',
    )
  }
  const sailing = w ? passageMinutes(w, id) : c.passage
  const brief = w && !free && c.id && !here
  const fog = brief && c.risk === '硫雾' ? fogPreparation(w) : ''
  const advice = brief && !fog ? notes(hazardHelp[c.risk]) : ''
  const swim =
    !!w &&
    exploring(w) &&
    !error &&
    neighbours(w.atlas.current).includes(id) &&
    moorings(w).some((b) => b.id === id)
  return heading(
    c.name,
    'compass',
    `<div class="map-layout"><div>${fog}${image(c, 512)}<div class="legend">${c.id ? '数字为调查点　? 遗失记录　红圈为险区' : '泊舟营地和周边五片陆区'}</div></div>
 <div class="stack"><div class="between">${badge(`${c.sector} · ${c.coast}`)} ${badge(free ? '无敌' : c.passage ? `${sailing < c.passage ? '顺潮' : '航行'} ${sailing} 分钟` : '免费返航')}</div>
 ${!free && sailing < c.passage ? notes(`顺潮航线已生效。原需 ${c.passage} 分钟，本次节省 ${c.passage - sailing} 分钟。`) : ''}
 <p>${c.brief}</p>${c.id ? `<div class="line"><b>${icon(weatherIcon[c.weather], 18)} ${weatherNames[c.weather]}　${c.risk}</b><span>${c.jobs.length} 站 · 1 份记录</span></div>` : ''}
 ${w?.atlas.visited.includes(id) ? `<div class="atlas-ledger"><span>${icon('wave', 16)}${reefs[id].name} · ${diveCount(w, id)}/3${w.passage.fairways.includes(id) ? ' · 已标记顺潮' : ''}</span>${postLabel(w, id) ? `<span>${icon('logbook', 16)}${posts[id - 1].name} · ${postLabel(w, id)}</span>` : ''}</div>` : ''}
 ${advice}<h3>当地资源</h3><div class="sources">${[...new Set([...c.sources, ...(w?.passage.oldShores.includes(c.id) ? (c.id === w.atlas.current ? w.objects : (w.atlas.maps.find((m) => m.id === c.id)?.objects ?? [])).filter((o) => o.id.startsWith('wild-')).map((o) => o.kind) : localFinds(c.id))])].map((k) => `<span>${tile(k, 25, true)}${assetName(k)}</span>`).join('')}</div>
 ${pack && c.id && w ? `<p>${pack.gear.length ? `建议携带 ${pack.gear.map(itemName).join('、')}` : '可就地取材'}</p>${pack.missing.length ? notes(`尚未携带 ${pack.missing.join('、')}，可随时返航补给。`) : ''}${pack.low.length ? notes(`耐久偏低 · ${pack.low.join('、')}，建议在营地修理。`) : ''}${costs(w.player.bag, pack.goods)}${notes(`岛上可采集部分所需材料。成功后获得 ${bagText(c.reward)}`)}` : ''}
 </div></div>`,
    'wide-panel itinerary',
    true,
    `<footer class="embark">
    ${swim ? notes(free ? '沿浮标穿过水道，无敌探索不消耗体力。' : '游泳消耗体力、降低体温。途中可用摇杆改道。') : ''}
    <div class="departure-actions">
    ${here ? btn('map', '查看当前岛', 'map', 'primary') : btn((w ? 'sail:' : 'chooseStart:') + id, error || (w ? (id === 0 ? '乘船返航' : '乘船出发') : '从这里开始创造'), 'boat', 'primary', error ? 'disabled' : '')}
    ${swim ? btn(`swim:${id}`, '游向邻岛', 'wave', 'soft') : ''}
    </div></footer>`,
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
            go(cacheId, [c.find[1], postLabel(w)].filter(Boolean).join(' · '), 'logbook'),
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
 <div class="between"><b>${c.name} · ${explored(w, c.id)}%</b><span class="map-sight">${btn('overview', '全岛', 'island', 'small soft', '', '俯瞰全岛 Z')}${btn('atlas', '群岛航图', 'compass', 'small primary')}</span></div>
 ${!edit ? reefDoor(w) : ''}
 <div class="map-layout"><div>${image(c, 512, true)}<div class="legend">${edit ? '点地图移动视角' : '白箭头 · 你　金圈 · 目标'}　${c.id ? '红圈 · 险区' : '橙点 · 关隘'}${!edit ? '　橙旗 · 水道' : ''}</div></div>
 <div class="stack nav-list"><div class="between">第 ${day(w)} 天　${formatTime(minute(w))} ${badge(`${icon(weatherIcon[w.weather], 15)} ${weatherNames[w.weather]} · ${c.id ? c.risk : `明日${weatherNames[w.forecast]}`}`)}</div>
 ${edit ? btn('toggleWalk', '无敌探索', 'play', 'primary') : `<h3>${current.name}</h3><p>${current.detail}</p>${goalButton(w, current.id)}`}
 ${tabs('tab', names, names[m.tab])}<div class="routes">${rows || notes('靠近后会记在海图上。')}</div></div></div>
 ${
   !edit
     ? `<div class="crossing-list">${moorings(w)
         .filter((a) => unlocked(w, a.id))
         .map((a) => btn(`plot:${a.id}`, `水道 · ${charts[a.id].name}`, 'wave', 'small soft'))
         .join('')}</div>`
     : ''
 }
 ${notes(edit ? '继续塑形或切换到探索。' : '点选位置自动前往。点水道旗查看邻岛，可游泳或乘船。')}</div>`,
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
 ${!free && c.id === 1 ? notes('首航完成！接下来可以沿新水道探险，去找散落的航海记录，或回泊舟岛经营营地。') : ''}
 ${free ? notes('已记入本次创造航志。') : `<h3>补给 · ${bagText(c.reward)}</h3>${Object.values(w.atlas.supplies).some((v) => v) ? notes('有补给寄存在泊舟岛，回营后可在小屋领取。') : ''}`}
 <div class="between"><strong>本岛探索 ${explored(w, c.id)}%</strong>${badge(note ? '记录已收录' : '记录未找到')}</div>
 ${next.map((a) => btn(`inspect:${a.id}`, (free ? '推荐航线 · ' : '已解锁 · ') + a.name, 'boat', 'primary wide')).join('')}
 ${btn(`travel:${cacheId}`, note ? `${c.find[1]} · ${postLabel(w)}` : `寻找${c.find[1]}`, 'logbook', 'soft wide')}
 ${btn('atlas', '查看全部航线', 'compass', 'soft wide')}</div>`,
    'compact',
  )
}

// A wider etched plate for the map table. Resolve the exact same height
// field as the HUD. Never mirror, crop or offset the clickable chart.
interface Plate {
  rev: number
  sea: number
  canvas?: HTMLCanvasElement
  rows: Generator<void, HTMLCanvasElement>
}
const plates = new WeakMap<Ground, Plate>()
function currentPlate(g: Ground) {
  const cached = plates.get(g)
  if (cached?.rev === g.revision && cached.sea === g.sea) return cached
  const fresh: Plate = { rev: g.revision, sea: g.sea, rows: paintPlate(g) }
  plates.set(g, fresh)
  return fresh
}
function advancePlate(plate: Plate, until: number) {
  if (plate.canvas) return
  do {
    const part = plate.rows.next()
    if (part.done) {
      plate.canvas = part.value
      return
    }
  } while (performance.now() < until)
}
// Work only on the current coast. No idle callback may put an obsolete
// shoreline back after a brush stroke, water level change or world switch.
let pending: Plate | undefined
function preparePlate(g: Ground) {
  const plate = currentPlate(g)
  if (plate.canvas || pending === plate) return
  pending = plate
  const enqueue = () => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(advance, { timeout: 170 })
    else window.setTimeout(advance, 43)
  }
  const advance = () => {
    if (pending !== plate) return
    if (document.hidden || plate.rev !== g.revision || plate.sea !== g.sea) {
      pending = undefined
      return
    }
    advancePlate(plate, performance.now() + 2.4)
    if (!plate.canvas) enqueue()
    else pending = undefined
  }
  enqueue()
}
function inkWash(g: Ground) {
  const plate = currentPlate(g)
  advancePlate(plate, Infinity)
  return plate.canvas!
}
function* paintPlate(g: Ground): Generator<void, HTMLCanvasElement> {
  const n = 480,
    k = (extent * 2) / n
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!,
    pixels = ctx.createImageData(n, n),
    h = new Float32Array(n * n)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++)
      h[y * n + x] = groundY(g, (x + 0.5) * k - extent, (y + 0.5) * k - extent) - g.sea
    if (y % 32 === 31) yield
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x,
        v = h[i],
        land = v > 0.038
      const a = h[i - 1] ?? v,
        b = h[i - n] ?? v,
        d = h[i + n + 1] ?? v
      const idx =
        Math.min(N - 1, Math.floor(((y + 0.5) * k) / spacing + 0.5)) * N +
        Math.min(N - 1, Math.floor(((x + 0.5) * k) / spacing + 0.5))
      const shore = v > -0.12 && v < 0.07
      const palette = land
        ? v < 0.235
          ? 0xebc784
          : (tones[g.paint[idx]] ?? tones[0])
        : shore
          ? 0xb8bc8a
          : v > -0.45
            ? 0x76a294
            : v > -0.93
              ? 0x588882
              : 0x326667
      const contrast = Math.max(-0.3, Math.min(0.3, (d - a) * 0.91))
      const hatch = land && (x + y * 2) % 8 === 0 ? Math.min(0.21, Math.abs(a - d) * 1.3) : 0
      const line =
        v > 0.36 && (Math.floor(2 * v) !== Math.floor(2 * b) || Math.floor(2 * v) !== Math.floor(2 * a))
      const edge = land && (a < 0.07 || b < 0.07 || v < 0.086)
      const texture = (((y * 3791 + x * 4381 + x * y * 113) % 29) - 14) * 0.85
      const light = 1 + (land ? contrast - 0.04 : Math.min(0.1, v * 0.076)) - (line ? 0.18 : 0) - hatch
      for (let j = 0; j < 3; j++) {
        const dye = (palette >> (16 - 8 * j)) & 255
        const paper = [238, 194, 113][j]
        const wash = land ? 0.17 : 0.068
        const shade = edge ? [84, 56, 26][j] : (dye * (1 - wash) + paper * wash) * light
        pixels.data[4 * i + j] = shade + texture
      }
      pixels.data[4 * i + 3] = 255
    }
    if (y % 12 === 11) yield
  }
  ctx.putImageData(pixels, 0, 0)
  // Wind barbs and swell scratches only where open water fits the mark.
  ctx.lineCap = 'round'
  for (let i = 0; i < 210; i++) {
    const x = (37 + i * 197) % 452,
      y = (72 + i * 89) % 469,
      at = y * n + x
    if (h[at] > -0.83 || h[at + 9] > -0.86 || h[at + 20] > -0.86) continue
    ctx.strokeStyle = i % 4 ? '#eed29c5c' : '#202f2552'
    ctx.lineWidth = 1.1
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let t = 0; t < 3; t++) ctx.quadraticCurveTo(x + 3 + 6 * t, y + 3.5, x + 6 + 6 * t, y)
    ctx.stroke()
  }
  ctx.lineWidth = 2.3
  ctx.strokeStyle = '#462e1aa6'
  ctx.strokeRect(7, 7, n - 14, n - 14)
  ctx.strokeStyle = '#f0cc8a96'
  ctx.lineWidth = 1
  ctx.strokeRect(9, 9, n - 18, n - 18)
  for (let v = 1; v < 48; v++) {
    const t = (v * n) / 48,
      len = v % 4 === 0 ? 10 : 5
    ctx.beginPath()
    ctx.moveTo(t, 0)
    ctx.lineTo(t, len)
    ctx.moveTo(t, n)
    ctx.lineTo(t, n - len)
    ctx.moveTo(0, t)
    ctx.lineTo(len, t)
    ctx.moveTo(n, t)
    ctx.lineTo(n - len, t)
    ctx.stroke()
  }
  return canvas
}
function north(p: CanvasRenderingContext2D) {
  p.save()
  p.translate(463, 61)
  p.strokeStyle = '#201d13'
  p.fillStyle = '#fae6b5'
  p.lineWidth = 1.4
  p.beginPath()
  p.arc(0, 0, 20, 0, Math.PI * 2)
  p.fill()
  p.stroke()
  for (let i = 0; i < 8; i++) {
    p.rotate(Math.PI / 4)
    const length = i % 2 ? 28 : 18
    p.beginPath()
    p.moveTo(-4, -6)
    p.lineTo(0, -length)
    p.lineTo(4, -6)
    p.fillStyle = i === 7 ? '#9e3a19' : '#253b33'
    p.stroke()
    p.fill()
    p.beginPath()
    p.moveTo(0, -6)
    p.lineTo(0, -length + 3)
    p.lineTo(3, -6)
    p.fillStyle = '#d6ad67'
    p.fill()
  }
  p.beginPath()
  p.arc(0, 0, 4, 0, Math.PI * 2)
  p.fill()
  p.stroke()
  p.font = 'bold 17px Georgia,serif'
  p.fillStyle = '#ffedb7'
  p.lineWidth = 3
  p.textAlign = 'center'
  p.textBaseline = 'middle'
  p.strokeText('N', 0, -35)
  p.fillText('N', 0, -35)
  p.restore()
}
