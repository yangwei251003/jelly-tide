import { stream, pi } from '../core/math'
import type { Coast } from '../data/charts'
import { groundY, half, N, spacing, type Ground } from '../game/terrain'
import { type Kit, sin, cos } from './field-kit'
import type { ModelPoint } from './scene'

// Render-only microhabitats. Nothing here can take a tap, consume a reward,
// move a shoreline, or change the RNG of a saved world.
export function strandModel(m: Kit, id: string) {
  if (id === 'detail-gravel' || id === 'detail-scree') {
    const dark = id === 'detail-scree'
    const palette = dark
      ? ['#393732', '#464648', '#777166', '#584633']
      : ['#777265', '#575850', '#b29879', '#b7ad94']
    for (let i = 0; i < 4; i++) {
      const r = i ? 0.15 + m.random() * 0.24 : 0,
        s = (i ? 0.043 : 0.112) * (1.1 + m.random())
      m.stone(
        [r * sin(i * 2.4), -0.013, r * cos(i * 2.4)],
        [1.25 * s, 0.57 * s, s * 0.74],
        palette[i],
        i % 2 ? -0.28 : 0.29,
      )
    }
  } else if (id === 'detail-fescue' || id === 'detail-sedge') {
    const colors =
      id === 'detail-fescue'
        ? ['#745d2e', '#c29d54', '#867449', '#ac9461']
        : ['#454c2e', '#7c8344', '#515b30', '#ac9851']
    for (let i = 0; i < 15; i++) {
      const theta = i * 2.4,
        dx = sin(theta),
        dz = cos(theta),
        h = 0.11 + m.random() * 0.25,
        bend = m.random() * 0.19,
        r = 0.13 * m.random()
      m.cloth(
        colors[i % 4],
        1,
        2,
        (u, v) => {
          const stem = 0.039 * (u - 0.5) * (1 - 0.93 * v)
          const reach = r + v * (bend + 0.065 * v)
          return [
            reach * dx + stem * dz,
            -0.07 + h * (v + 0.38 * sin(pi * v * 0.8)),
            reach * dz - stem * dx,
          ]
        },
        0.08,
      )
    }
  } else if (id === 'detail-laminaria') {
    for (let i = 0; i < 7; i++) {
      const theta = i * 2.38,
        dx = sin(theta),
        dz = cos(theta),
        length = 0.44 + m.random() * 0.62
      m.cloth(
        ['#655125', '#474c24', '#6c6737'][i % 3],
        1,
        6,
        (u, v) => {
          const edge = (u - 0.5) * 0.17 * (0.11 + sin(pi * v)) + 0.037 * sin(14 * v + i)
          return [
            v * length * dx + edge * dz + v * v * 0.57,
            0.07 + 0.12 * v + 0.12 * sin(4.5 * v + 0.84 * i) * sin(pi * v) + 0.036 * u,
            v * length * dz - edge * dx - 0.1,
          ]
        },
        0.31,
      )
    }
  } else return false
  return true
}
export function detailShore(out: ModelPoint[], g: Ground, coast: Coast, seed: number, cover = false) {
  const rng = stream((seed ^ 0x67ad21cd) >>> 0)
  const cold = coast === '冰川',
    barren = cold || coast === '矿脊' || coast === '灰烬'
  const coarse = coast === '灰烬' || coast === '峡谷' || coast === '矿脊'
  const spawn = (kind: string, x: number, z: number, size: number) => {
    out.push({ kind, x, z, scale: size, angle: rng() * 6.28, level: 1, id: `wrack${out.length}` })
  }
  const total = cover ? 482 : 1890
  for (let i = 0; i < total; i++) {
    const inner = i < 490 && coast === '沙湾'
    const x = (rng() - 0.5) * (cover ? 14 : inner ? 19 : 48)
    const z = (rng() - 0.5) * (cover ? 14 : inner ? 16 : 49) + (cover ? 1 : inner ? 10 : -1)
    const d = groundY(g, x, z) - g.sea
    if (d < -1.33) continue
    const grit = coarse || d < 0.21 ? 'detail-scree' : 'detail-gravel'
    const soil = g.paint[Math.round(z / spacing + half) * N + Math.round(x / spacing + half)]
    const cluster = cos(x * 1.93 + z) + 0.61 * sin(z * 2.74 - x * 0.65) + 0.39 * sin(x * 4.6 + z * 0.51)
    const scale = 0.36 + 0.69 * rng()
    if (d < -0.17) {
      if (cluster > 0.61 && rng() < 0.62 && !cold && d < -0.38)
        spawn('detail-laminaria', x, z, Math.min(-d * 1.43, scale * 1.46))
      else if (cluster < -0.14) spawn(grit, x, z, scale * 1.55)
    } else if (d < 0.23) {
      if (cluster < 0.53) spawn(grit, x, z, scale * (0.95 + Math.max(0, -cluster) * 0.68))
    } else if (cluster > 0.39 && !barren && ![0, 7, 8, 9, 11].includes(soil)) {
      const green = coast === '山林' || coast === '盐泽' || soil === 1 || soil === 5
      spawn(green ? 'detail-sedge' : 'detail-fescue', x, z, scale * 1.38)
    } else if (cluster < -0.48 || rng() < 0.127) {
      spawn(grit, x, z, scale * (soil === 9 ? 0.46 : coarse ? 0.98 : 0.79))
    }
  }
}
