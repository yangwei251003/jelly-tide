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
      m.pebble(
        [r * sin(i * 2.4), -0.013, r * cos(i * 2.4)],
        [1.25 * s, 0.57 * s, s * 0.74],
        palette[i],
        i % 2 ? -0.28 : 0.29,
        i === 0,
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
  } else if (id === 'detail-reef') {
    m.stone([0, 0.033, 0], [0.68, 0.6, 0.62], '#515a50', -0.17)
    m.stone([-0.34, 0.14, 0.25], [0.47, 0.39, 0.51], '#7d795d', 0.046)
    m.stone([0.47, 0.01, 0.224], [0.34, 0.34, 0.32], '#666d52', -0.28)
    m.stone([0.24, 0.37, -0.16], [0.411, 0.179, 0.354], '#737852', 0.03)
    m.stone([-0.46, -0.022, -0.39], [0.32, 0.29, 0.296], '#716652', 0.221)
    m.stone([-0.328, 0.336, 0.23], [0.297, 0.174, 0.27], '#747955', 0.08)
    m.stone([0.002, 0.438, 0.086], [0.19, 0.105, 0.23], '#989060', 0.11)
  } else if (id === 'detail-horns') {
    // Chimneys grow close together. An inset rim leaves a dark opening.
    for (let i = 0; i < 4; i++) {
      const x = 0.246 * sin(i * 2.42),
        z = 0.28 * cos(i * 2.42),
        r = 0.067 + 0.058 * m.random(),
        h = 0.218 + 0.336 * m.random()
      const c = ['#d98832', '#cf6238', '#b55a49'][i % 3]
      m.rod(c, [x * 0.53, -0.12, z * 0.5], [x, h, z], r * 0.45, r, 0.34, 6)
      m.rod('#fdd279', [x, h - 0.028, z], [x, h + 0.021, z], r * 1.12, r, 0.48, 6)
      m.rod('#4b3227', [x, h + 0.022, z], [x, h + 0.028, z], r * 0.71, r * 0.71, 0.08, 6)
    }
  } else if (id === 'detail-fan') {
    // Branches projected on two planes hold the shape even edge-on.
    for (let i = 0; i < 7; i++) {
      const hue = ['#af5d49', '#df7445', '#cf6c63'][i % 3]
      const side = i < 4 ? -1 : 1,
        x = (i - 3) * 0.139,
        z = 0.136 * sin(i * 1.97),
        h = 0.33 + 0.31 * cos(x * 3.3)
      m.rod(hue, [0, -0.083, 0], [x * 0.44, h * 0.56, z], 0.033, 0.027, 0.22)
      m.rod(hue, [x * 0.44, h * 0.56, z], [x, h, z * 1.32], 0.029, 0.019, 0.28)
      m.rod('#f39b5a', [x, h, z * 1.32], [x + 0.024 * side, h + 0.13, z * 1.24], 0.02, 0.013, 0.25)
      m.rod(
        '#ed855d',
        [x * 0.75, h * 0.78, z * 1.2],
        [x + 0.11 * side, h * 1.08, z * 0.51],
        0.023,
        0.009,
        0.24,
      )
    }
  } else if (id === 'detail-scallop') {
    for (let i = 0; i < 3; i++) {
      const cx = 0.24 * sin(i * 2.37),
        cz = 0.16 * cos(i * 2.37)
      const col = ['#ead5a5', '#dfaa7c', '#ffe5ad'][i]
      m.cloth(
        col,
        10,
        3,
        (u, v) => {
          const a = (u - 0.5) * 2.4,
            r = 0.184 * v + 0.03
          return [
            cx + sin(a + i) * r,
            0.007 + 0.077 * sin(pi * v * 0.85) + 0.017 * sin(u * 28) + 0.016 * cos(a),
            cz + cos(a + i) * r,
          ]
        },
        0.54,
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
  // The sea has its own stream. Coral density must never change foliage,
  // collectibles or saved generation. Outcrops stop below the waterline.
  const reef = stream((seed ^ 0x2ba77912) >>> 0)
  const place = (kind: string, x: number, z: number, scale: number) => {
    out.push({
      kind: `detail-${kind}`,
      x,
      z,
      scale,
      angle: reef() * pi * 2,
      level: 1,
      id: `reef${out.length}`,
    })
  }
  const radius = cover ? 16 : 52
  for (let i = 0; i < (cover ? 98 : 1270); i++) {
    const x = (reef() - 0.5) * radius,
      z = (reef() - 0.5) * radius + (cover ? 3 : 0.9)
    const d = g.sea - groundY(g, x, z)
    if (d < 0.146 || d > 2.82) continue
    const shoal =
      0.65 * cos(x * 1.1 + z * 0.33) + 0.37 * sin(z * 1.74 - x * 0.65) + 0.36 * cos(x * 0.83 - z * 0.69)
    if (d < 0.76 && reef() < 0.144) {
      place('scallop', x, z, 0.69 + 0.59 * reef())
      continue
    }
    if (d < 0.52 || shoal < -0.12) continue
    const scale = Math.min(0.84 + 1.37 * reef(), d * 1.28)
    if (shoal > 0.25 && d > 0.63) place('reef', x, z, scale)
    if (reef() < 0.75) {
      const a = reef() * 6.28,
        rx = x + sin(a) * scale * 0.85,
        rz = z + cos(a) * scale * 0.85
      const depth = g.sea - groundY(g, rx, rz)
      if (depth < 0.45) continue
      const variety = cold ? 'laminaria' : reef() < 0.35 ? 'horns' : reef() < 0.48 ? 'fan' : 'laminaria'
      place(variety, rx, rz, Math.min(depth * 1.01, 0.74 + 0.77 * reef()))
    }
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
