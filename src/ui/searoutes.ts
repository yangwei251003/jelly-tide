import { type Chart, charts } from '../data/charts'
import type { World } from '../game/state'
import { extent, type Ground, groundY } from '../game/terrain'
import { explored, onward, unlocked } from '../game/voyage'
import { icon } from './icons'

// Positions are bearings on the navigator's fold-out, not spawn coordinates.
// The parent is read from Chart.from so unlocking, swimming and ink agree.
export const bearings = [
  [378, 476],
  [273, 491],
  [161, 496],
  [205, 400],
  [88, 396],
  [174, 310],
  [96, 231],
  [57, 140],
  [159, 142],
  [150, 54],
  [53, 48],
  [327, 232],
  [375, 139],
  [266, 143],
  [275, 49],
  [379, 46],
  [55, 492],
  [293, 363],
  [379, 313],
]
const ink: Record<Chart['coast'], number> = {
  沙湾: 0xb98548,
  盐泽: 0x938147,
  山林: 0x3c6241,
  峡谷: 0xba6e41,
  矿脊: 0x706454,
  冰川: 0x91aaa3,
  灰烬: 0x584438,
  灯港: 0xab6b3d,
  礁群: 0x4e775e,
}

export const isletInk = (c: Chart) => `#${ink[c.coast].toString(16).padStart(6, '0')}`

// The pencil outline is a height cut, including saved edits and sea level.
// Sample a few offset points for the two tide lines, then lay diagonal hatching.
export function paintIslet(el: HTMLCanvasElement, c: Chart, g: Ground) {
  const pen = el.getContext('2d')!,
    n = el.width
  const rgba = pen.createImageData(n, n),
    k = (2 * extent) / n
  const h = new Float32Array(n * n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      h[y * n + x] = groundY(g, (x + 0.5) * k - extent, (y + 0.5) * k - extent) - g.sea
  const tint = ink[c.coast],
    paper = [233, 193, 119]
  for (let i = 0; i < h.length; i++) {
    const v = h[i],
      x = i % n,
      y = Math.floor(i / n)
    const scratch = ((x * 7727 + y * 131 + x * y * 117) % 17) - 8
    const darkLine = (x + 2 * y) % 7 === 0
    const slope = (h[i - n - 1] ?? v) - (h[i + n + 1] ?? v)
    const low = Math.min(h[i + 1] ?? v, h[i - 1] ?? v, h[i + n] ?? v, h[i - n] ?? v)
    const edge = v > 0 && (low <= 0 || v < 0.11)
    const wet = v <= 0
    if (wet && v < -0.59) continue
    for (let j = 0; j < 3; j++) {
      const pigment = (tint >> (16 - 8 * j)) & 255
      const wash = v < 0.38 ? 0.54 : 0.18
      const grain = scratch + (darkLine ? -20 : 6)
      const val = wet
        ? [48, 95, 83][j]
        : edge
          ? [73, 45, 19][j]
          : pigment * (1 - wash) + paper[j] * wash - slope * 43
      rgba.data[4 * i + j] = val + grain
    }
    rgba.data[4 * i + 3] = wet ? (v < -0.42 ? 60 : v > -0.16 ? 172 : 95) : 238
  }
  pen.putImageData(rgba, 0, 0)
}

function seaLeg(c: Chart, w?: World) {
  const [x, y] = bearings[c.from],
    [a, b] = bearings[c.id]
  const bow = [2, 6, 8, 12, 15, 16, 18].includes(c.id) ? -1 : 1
  const reach = c.id === 11 ? 27 : 14
  const r = Math.hypot(b - y, a - x)
  const mx = (x + a) / 2 + ((bow * (b - y)) / r) * reach,
    my = (y + b) / 2 + ((bow * (x - a)) / r) * reach
  const shown = !w || unlocked(w, c.id)
  const recommended = w && w.mode === 'survival' && onward(w) === c
  const path = `M${x} ${y}Q${mx} ${my} ${a} ${b}`
  return `<path d="${path}" fill="none" stroke="${!shown ? '#715945' : recommended ? '#9a2f19' : c.id > 15 ? '#866132' : c.id > 10 ? '#2c645e' : '#763c26'}" opacity="${shown ? 1 : 0.55}" stroke-width="${recommended ? 3.5 : 2.3}" stroke-linecap="round" stroke-dasharray="${shown ? '4 6' : '1 6'}"/>`
}

const seaGlyphs = `<g fill="none" stroke="#66421e" stroke-linecap="round" stroke-linejoin="round">
<g transform="translate(13 268) rotate(-8 41 41)" stroke-width="1.5">
 <path d="M3 52Q35 62 74 49L60 67Q42 73 18 66Z" fill="#926236" stroke-width="2"/>
 <path d="M8 56L0 46M6 55L0 56M40 59V3M18 54V20M57 53V13M40 3q9 4 17-1l-3 6 5 2q-11 4-19-1M40 13L10 49M39 19L67 50"/>
 <path d="M14 21L23 19Q19 29 26 38L12 39Q16 31 14 21ZM26 18L50 15Q42 28 51 42L23 45Q31 34 26 18ZM55 22L68 20Q62 36 73 45L54 47Q58 36 55 22Z" fill="#e7c580"/>
 <path d="M33 22Q36 32 31 40M45 20Q40 31 47 38M65 24Q59 34 66 42M20 63Q44 68 59 61" stroke-width="1"/>
 <path d="M9 68q3 4 9 0q6 5 12 0q6 5 13 0q5 4 13 0q6 5 15 0M27 74q6 4 11 0q6 4 13 0"/>
</g>
<g transform="translate(275 402)" stroke-width="1.6">
 <path fill="#b9ad74" d="M3 21Q29-1 45 11Q62 26 70 16Q67 10 57 10Q71 3 77 10Q85 2 93 5Q80 13 78 20Q61 38 22 31Q8 29 3 21Z"/>
 <path d="M6 22Q28 30 52 22M13 27L17 25M18 28L24 25M27 31L30 26M35 31L41 25M42 31L51 25M26 7Q29 0 35 2M24 6Q22-2 17 2M48 20Q56 19 64 26Q57 29 48 20"/>
 <circle cx="16" cy="18" r="1.4" fill="#462e1c"/>
 <path d="M2 34q8 4 14 0q6 4 12 0q8 5 12 0M50 35q7 4 11 0q8 4 15 0"/>
</g></g>`

export function routeSheet(w?: World) {
  const next = w?.mode === 'survival' ? onward(w) : undefined
  const pins = charts
    .map((c) => {
      const [x, y] = bearings[c.id],
        open = !w || unlocked(w, c.id)
      const here = w?.atlas.current === c.id,
        visited = w?.atlas.visited.includes(c.id)
      const focus = here ? 'anchored' : next === c ? 'forward' : visited ? 'charted' : ''
      const extra = here
        ? '当前'
        : visited && w
          ? `已探索${explored(w, c.id)}%`
          : open
            ? '可出发'
            : `需完成${charts[c.from].name}`
      const no = String(c.id + 1).padStart(2, '0')
      return `<button type="button" data-act="plot:${c.id}" aria-label="${no} ${c.name}，${extra}" title="${c.name} · ${extra}" class="sea-pin ${focus} ${open ? '' : 'fog-bank'}" style="left:${(100 * x) / 432}%;top:${(100 * y) / 550}%;--drift:${-c.id * 0.38}s">
     ${open ? `<canvas data-islet="${c.id}" aria-hidden="true" width="108" height="108"></canvas>${focus ? `<i>${icon(here ? 'flag' : next === c ? 'compass' : 'check', 13)}</i>` : ''}<b>${c.name}</b>` : `<span>${icon('lock', 15)}${no}</span>`}
     </button>`
    })
    .join('')
  const waves = Array.from({ length: 42 }, (_, i) => {
    const x = 15 + ((i * 127 + 73) % 382),
      y = 22 + ((i * 179 + 25) % 514)
    return `<path d="M${x} ${y}q3 4 6 0q3 4 7 0q3 4 6 0m-15 4q3 4 7 0q3 4 6 0"/>`
  }).join('')
  return `<div class="sea-page"><div class="sea-fold">
  <svg class="crossings" viewBox="0 0 432 550" aria-hidden="true">
    <g stroke="#765630" opacity=".18" stroke-width=".85">${Array.from({ length: 16 }, (_, i) => `<path d="M205 222h540" transform="rotate(${i * 22.5} 205 222)"/>`).join('')}</g>
    <g stroke="#785d3d" fill="none" opacity=".33" stroke-width="1">${waves}</g>
    ${seaGlyphs}
    ${charts
      .slice(1)
      .map((c) => seaLeg(c, w))
      .join('')}
  </svg><div class="chart-compass" aria-hidden="true"></div>
  ${pins}</div></div>`
}
