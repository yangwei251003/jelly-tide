import { reefs } from '../data/reefs'
import { tile } from './icons'
import { preparePictures } from './pictures'

// Bounds are in the original contact sheet's coordinates. Both WebP sizes
// share the same proportions. A narrow mask keeps the raft clear of the spout.
const relics: [number, number, number, number, string?][] = [
  [37, 1, 248, 297],
  [304, 36, 575, 262, '0 0,100% 0,100% 57%,86% 100%,0 100%'],
  [558, 60, 854, 263, '2% 57%,43% 0,100% 0,100% 100%,0 100%'],
  [865, 7, 1102, 280],
  [1120, 52, 1390, 270],
  [5, 307, 300, 556],
  [352, 279, 521, 578],
  [566, 306, 831, 553],
  [834, 284, 1120, 558, '0 0,100% 0,100% 70%,78% 100%,0 100%'],
  [1098, 280, 1382, 572, '44% 0,100% 0,100% 100%,0 100%,0 70%'],
  [1, 557, 299, 849],
  [297, 577, 580, 838],
  [609, 558, 767, 835],
  [831, 561, 1096, 845],
  [1113, 588, 1402, 831],
  [21, 849, 283, 1117],
  [293, 849, 580, 1112],
  [607, 835, 780, 1117],
  [818, 842, 1116, 1113],
  [1116, 857, 1399, 1111],
]
const art = relics.map(([x, y, x1, y1, clip]) => {
  const a = x1 - x,
    b = y1 - y,
    m = Math.max(a, b)
  return `width:${(100 * a) / m}%;height:${(100 * b) / m}%;background-size:${140200 / a}% ${112200 / b}%;background-position:${(100 * x) / (1402 - a)}% ${(100 * y) / (1122 - b)}%${clip ? `;clip-path:polygon(${clip})` : ''}`
})

export function findIcon(id: number, site: number, size = 28) {
  if (!site) return tile(reefs[id].catchId, size)
  const i = site === 1 ? id : reefs.length
  preparePictures('soundings')
  return `<span class="tile flotsam" data-picture="relic-${i}" style="--dim:${size}px" aria-hidden="true"><i class="relic-art" style="${art[i]}"></i></span>`
}
