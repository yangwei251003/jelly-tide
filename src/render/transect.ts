import { pi } from '../core/math'
import type { Reef } from '../data/reefs'
import { bottom } from '../game/diving'
import { Kit, iron, hemp, lumber, cos, sin } from './field-kit'
import type { V } from './sculpt'

// Night survey colours are mixed in the shader. The shafts and water column
// have a different absorption spectrum in a glacial pool and a green estuary.
export const waterTypes = {
  珊瑚: ['#44c2b1', '#096e7b', '#0a283d', '#be9d67', '#596357', '#fa9976'],
  沉船: ['#68beb4', '#257386', '#092839', '#c4ae80', '#4a5051', '#eca04d'],
  矿洞: ['#69b2a5', '#345d68', '#111f35', '#938572', '#544f53', '#e99c41'],
  海林: ['#85c792', '#327b68', '#102d33', '#b9a070', '#365044', '#f6bf77'],
  冰下: ['#97e1ef', '#276da1', '#111d41', '#a1b8b5', '#464d66', '#9ff4f5'],
  鲸骨: ['#45a1ae', '#2a547b', '#141e3e', '#c8b491', '#555760', '#eca676'],
} satisfies Record<Reef['biome'], string[]>

function fan(m: Kit, x: number, y: number, z: number, color: string, h: number) {
  const branch = (p: V, size: number, angle: number, n: number) => {
    const q: V = [p[0] + size * sin(angle), p[1] + size * cos(angle), p[2] + 0.18 * size * sin(angle * 4)]
    m.rod(color, p, q, size * 0.134, size * 0.105, 0.32, 5)
    if (n > 0) {
      branch(q, size * 0.74, angle + 0.22 + m.random() * 0.48, n - 1)
      branch(q, size * 0.68, angle - 0.24 - m.random() * 0.58, n - 1)
    } else m.bean(color, q, [size * 0.136, size * 0.24, size * 0.14], [0, 0, angle], 0.5, 0.18, 0.8, 5)
  }
  for (const side of [-1, 0, 1])
    branch([x, y, z], h * (0.26 + m.random() * 0.18), side * 0.66 + (m.random() - 0.5) * 0.47, 2)
}
function ribs(m: Kit, x: number, y: number, size: number) {
  const bone = '#d7caac'
  const pts: V[] = []
  for (let n = -4; n <= 4; n++) {
    const u = n / 4
    const cx = x + n * 0.43 * size,
      base = y + size * (0.48 + 0.45 * u * u),
      cy = base + size * (1.87 - u * u)
    pts.push([cx, base, -1.85])
    for (const z of [-1, 1]) {
      const zz = (k: number) => -1.85 + z * k * size
      m.wire(
        bone,
        [
          [cx, base, zz(0.01)],
          [cx + 0.056, base + 0.14, zz(0.54)],
          [cx + 0.15, cy - 0.89, zz(1.08)],
          [cx + 0.22, cy - 0.31, zz(0.87)],
          [cx + 0.41 - u * 0.41, cy, zz(0.44)],
        ],
        0.049 * size,
        0.22,
        5,
      )
    }
    m.bean('#c5b394', [cx, base, -1.85], [0.23 * size, 0.22 * size, 0.28 * size])
  }
  m.wire(bone, pts, 0.13 * size)
  m.stone([x - size * 2.15, y + 0.77 * size, -0.94], [0.95 * size, 0.62 * size, 0.55], bone, 0.06)
  m.bean(
    '#393537',
    [x - size * 2.37, y + 0.91 * size, -0.538],
    [0.17 * size, 0.16 * size, 0.09],
    [0.03, 0.17, -0.21],
  )
  for (const z of [-1.13, -0.66])
    m.wire(
      '#ccba98',
      [
        [x - size * 2.4, y + 0.62 * size, z],
        [x - size * 3, y + 0.33 * size, z],
        [x - size * 4.4, y + 0.24 * size, z],
      ],
      0.082 * size,
    )
}
function hull(m: Kit, x: number, y: number, k: number, bed: (x: number) => number) {
  const pt = (dx: number, dy: number, z = -1.88): V => [x + dx * k, y + (dy - 0.18 * dx) * k, z]
  for (let j = 0; j < 3; j++) {
    m.slab(lumber[j + 1], pt(-0.04, 0.35 + 0.29 * j, -2.11), [5.07 * k, 0.34 * k, 0.27], [0, 0, -0.18])
  }
  // Hull ribs settle into the silt. The deck breaks and the slats retain
  // the list of the submerged keel, even at a sharp drop in the seabed.
  for (let i = -5; i <= 5; i++) {
    const foot = pt(i * 0.47, -0.15)
    const sand = bed(foot[0])
    if (foot[1] > sand)
      m.stone([foot[0], sand, -1.34], [k * 0.66, 1.52 * (foot[1] - sand) + 0.49, 0.65], '#494943', 0.1)
    const u = i / 5
    m.rod('#664738', pt(i * 0.47, 0.09), pt(i * 0.52, 1.46 + 0.58 * u * u, m.random() - 0.94), 0.1, 0.074)
  }
  for (let j = 0; j < 5; j++) {
    const a = j * 0.211 + 0.3
    m.slab(
      lumber[j],
      pt(-0.98, a, -0.9 + 0.084 * j),
      [k * (2.57 + m.random() * 0.8), k * 0.18, 0.139],
      [0, 0.21, -0.31],
    )
    m.slab(
      lumber[4 - j],
      pt(1.75, a + 0.03, -1.17 + 0.084 * j),
      [k * (1.73 + m.random() * 0.57), k * 0.185, 0.131],
      [0.04, -0.33, 0.07],
    )
  }
  m.rod('#735134', pt(0.24, 0.2), pt(1.86, 4.36), 0.135, 0.087)
  m.rod('#9e7450', pt(-0.34, 2.18), pt(2.78, 2.88), 0.058)
  m.wire(hemp, [pt(-2, 1.5), pt(-0.5, 2.41), pt(1.78, 4.21), pt(2.13, 2.42), pt(2.5, 1.4)], 0.027)
  m.cloth('#c2aa7a', 9, 10, (u, v) =>
    pt(
      -0.27 + u * 2.71 + 0.4 * v,
      2.2 + 0.61 * u - v * (1.02 + 0.39 * sin(u * 19) + 0.27 * cos(25 * u)),
      -1.83 + 0.54 * sin(u * pi) * sin(v * pi),
    ),
  )
  m.box(pt(-1.07, 1.37, -1.24), 0.77, 0.53, 0.55)
}
function crystal(m: Kit, x: number, y: number, z: number, h: number, icicle = false) {
  for (let i = -2; i <= 2; i++) {
    const k = (1.19 - 0.26 * Math.abs(i)) * (0.69 + m.random() * 0.43)
    const tip: V = [x + i * h * 0.28, y + k * h * (icicle ? -1 : 1), z + 0.28 * sin(i * 7)]
    const color = icicle ? ['#afdeef', '#8ccde3', '#87bee0'] : ['#76b7ae', '#dd965a', '#93d8c9']
    m.rod(color[(i + 3) % 3], [x + 0.15 * i * h, y, z], tip, h * 0.11, 0.027, 0.72, 5)
  }
}
function lanternKelp(m: Kit, x: number, y: number, z: number, h: number) {
  const s = (m.random() - 0.5) * 1.5
  for (let i = -1; i <= 1; i++) {
    const height = h * (i === 0 ? 1 : 0.62)
    const t = i * 0.5 + s,
      bend = m.random() * 4
    const point = (u: number, v: number): V => [
      x + v * t + 0.134 * sin(7 * v + bend) + u * (0.045 + 0.12 * sin(pi * v)),
      y + height * v,
      z + i * 0.19 + 0.11 * cos(8 * v + bend) + u * 0.09,
    ]
    m.cloth(i === 0 ? '#71914d' : '#427e58', 1, 8, (u, v) => point(u * 2 - 1, v))
    m.dot('#dbb463', point(0, 0.82), 0.09)
  }
}

export function transect(r: Reef, id: number) {
  const shade = waterTypes[r.biome]
  const land = new Kit(18671 + id * 157, true),
    leaf = new Kit(996 + 55 * id, true)
  const rand = land.random
  const bed = (x: number) => -bottom(r, x)
  const width = r.span + 18
  // The tangent of this shelf is shared with the collision field. The low
  // foreground continues below the camera, even in a tall phone viewport.
  land.cloth(shade[4], Math.ceil(width * 5), 4, (u, v) => {
    const x = -9 + width * u
    return [x, bed(x) - v * (32 + 0.14 * sin(x * 6)), 0.24 + v * 0.8 + 0.073 * cos(x * 3)]
  })
  land.cloth(shade[3], Math.ceil(width * 6), 7, (u, v) => {
    const x = -9 + width * u
    return [x, bed(x) + v * (1.6 + 0.55 * sin(0.94 * x)) + 0.07 * sin(x * 9 + v * 3), 0.31 - v * 4.3]
  })
  for (let i = 0; i < width * 1.8; i++) {
    const x = -9 + rand() * width,
      y = bed(x)
    const h = Math.min(-y - 1.6, rand() * 3.2 + 0.38)
    const z = -7 - rand() * 4
    const top = y + h * 0.66 - 0.51
    land.stone([x, y - 0.69, z], [1.4 + rand() * 1.12, h + 0.55, 1.3], shade[4], 0.09)
    land.stone(
      [x + rand() - 0.5, top, z],
      [1.25 + rand() * 0.42, 0.48 + rand() * 0.43, 1.12],
      shade[4],
      0.075,
    )
  }
  for (let n = 0; n < width * 5; n++) {
    const x = rand() * width - 9,
      y = bed(x)
    const k = 0.13 + rand() ** 2 * 0.83
    land.stone(
      [x, y - (0.25 + rand() * 1.73) * k, 0.23 + rand() * 0.55],
      [1.44 * k, k, 0.62 * k],
      n % 4 === 1 ? shade[3] : shade[4],
      0.41,
    )
    if (n % 2 === 1) {
      const z = rand() * 0.68
      land.stone(
        [x, y + 0.1 - z * 0.32, -0.32 + z],
        [0.12 + 0.19 * rand(), 0.06 + 0.09 * rand(), 0.22],
        shade[3],
      )
      if (n % 7 === 0) land.stone([x + 0.21, y, -0.5], [0.41, 0.132, 0.47], shade[4])
    }
  }
  const centre = r.sites[1][0],
    level = bed(centre)
  if (r.biome === '鲸骨') ribs(land, centre, level - 0.3, id === 10 ? 1.9 : 1.28)
  if (r.biome === '沉船') {
    const k = id === 6 ? 1.53 : 1.2
    hull(land, centre, Math.min(level, bed(centre + 1.35 * k) + 1.14) - 0.18, k, bed)
  }
  if (r.biome === '矿洞') {
    for (const sign of [-1, 1]) {
      land.rod(
        '#704732',
        [centre + sign * 2.2, level - 1, -0.98],
        [centre + sign * 1.89, level + 3.4, -0.98],
        0.189,
        0.15,
      )
      land.rod(
        iron,
        [centre + sign * 1.98, level + 2, -0.97],
        [centre + sign * 0.73, level + 3.31, -0.99],
        0.083,
      )
    }
    land.slab('#795437', [centre, level + 3.43, -1], [5.31, 0.34, 0.44])
    land.wire(
      hemp,
      [
        [centre - 1.99, level + 3.33, -0.51],
        [centre - 0.11, level + 2.55, -0.66],
        [centre + 2, level + 3.33, -0.6],
      ],
      0.023,
    )
    land.light([centre - 0.27, level + 2.35, -0.57], 0.16)
  }
  for (let n = -2; n <= r.span + 1; n++) {
    const x = n + rand(),
      y = bed(x),
      z = -0.46 - 2.77 * rand()
    if (r.biome === '冰下' && n % 3 !== 0) {
      crystal(land, x, 0.55, -2 - rand() * 3, rand() * 2.5 + 0.75, true)
    }
    if (r.biome === '矿洞' && n % 3 === 0) crystal(land, x, y, z, rand() * 2.1 + 0.88)
    else if ((r.biome === '珊瑚' && n % 2 === 0) || n % 7 === 0)
      fan(land, x, y, z, n % 4 ? shade[5] : '#d66559', 0.92 + rand() * 1.74)
    else if (n % 3 !== 2 || r.biome === '海林')
      lanternKelp(leaf, x, y, z, Math.min(-y - 0.32, (r.biome === '海林' ? 5.6 : 2.4) * rand() + 0.77))
  }
  for (const [x, alt] of r.vents) {
    const y = bed(x) + alt
    for (let i = -1; i <= 1; i++) {
      const x0 = x + 0.39 * i,
        y0 = y - 0.62 - Math.abs(i) * 0.24
      const height = y0 - bed(x0)
      land.stone(
        [x0, bed(x0) - 0.06, -0.42],
        [0.61 + rand() * 0.41, height * 1.22 + 0.23, 0.59],
        '#2f5754',
        0.081,
      )
      for (let j = 0; j < 5; j++) {
        const dx = 0.085 * sin(i * 7 + j * 2)
        land.stone(
          [x0 + dx, y0 - 0.17 * j, -0.27],
          [0.297 + 0.094 * rand(), 0.132, 0.31],
          j % 2 === 0 ? '#92b8a4' : '#426967',
          0.127,
        )
      }
      land.rod('#224b59', [x0, y0 - 0.1, -0.21], [x0, y0 + 0.061, -0.26], 0.21, 0.155)
      land.ring('#86d3be', [x0, y0 + 0.071, -0.25], 0.148, 0.032, [pi * 0.38, 0, 0.07], 0.75, 12)
    }
  }
  // Two mooring lines mark the exact extent of the playable water.
  for (const x of [0.3, r.span - 0.3]) {
    land.rod(hemp, [x, 0.09, 0.1], [x, bed(x), 0.1], 0.018)
    land.bean('#b56536', [x, -0.134, 0.1], [0.33, 0.41, 0.31])
    land.ring('#ffd292', [x, -0.078, 0.1], 0.312, 0.032, [pi / 2, 0, 0])
    for (let n = 1; n < -bed(x); n += 1) land.rod('#e0b172', [x, -n + 0.1, 0.1], [x, -n - 0.08, 0.1], 0.036)
  }
  return [land.complete(), leaf.complete()]
}

export function shoal(seed: number) {
  const m = new Kit(seed, true)
  for (let i = 0; i < 7; i++) {
    const x = m.random() * 4,
      y = m.random() * 1.8,
      z = m.random() * 0.61,
      k = 0.63 + m.random() * 0.65
    const c = i % 2 ? '#7bc4c7' : '#ecba71'
    m.bean(c, [x, y, z], [0.257 * k, 0.114 * k, 0.055 * k])
    m.dot('#0f2730', [x + 0.162 * k, y + 0.025, z + 0.038], 0.024 * k)
    m.cloth(c, 1, 1, (u, v) => [x - k * (0.16 + u * 0.19), y + (v - 0.5) * (0.057 + 0.21 * u), z])
    for (const t of [-0.092, 0, 0.065])
      m.rod(
        '#35706e',
        [x + k * t, y + 0.081 * k, z + 0.039],
        [x + k * (t - 0.04), y - 0.066 * k, z + 0.039],
        0.016,
        0.009,
      )
  }
  return m.complete()
}
