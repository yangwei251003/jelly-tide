import { pi, tau } from '../core/math'
import type { V } from './sculpt'
import { type Kit, sin, cos, lumber, rockColors, tint, brass, iron } from './field-kit'

// Side shoots and narrow folds give fronds a broken edge instead of solid cones.
function crown(m: Kit, base: V, angle: number, len: number, rise: number, colour: string, palm = false) {
  const [x, y, z] = base,
    dx = sin(angle),
    dz = cos(angle)
  const axis = (t: number, k = 0): V => [
    x + dx * t * len + dz * k,
    y + rise * sin(t * 2.08) - (palm ? 0.43 : 0.11) * t ** 3,
    z + dz * t * len - dx * k,
  ]
  // At island scale one folded blade follows the same branch spline.
  // Still consume exactly the close-up random sequence for the next branch.
  if (m.far) {
    const width = palm ? 0.35 : 0.202
    m.cloth(
      colour,
      2,
      palm ? 5 : 3,
      (u, v) => {
        const side = u * 2 - 1
        const b = (0.012 + sin(pi * v) ** 0.72) * width * len
        const p = axis(v * (palm ? 1.09 : 1.015), b * side)
        p[1] -= Math.abs(side) * b * (palm ? 0.76 : 0.42)
        return p
      },
      0.16,
    )
  } else m.rod(palm ? '#86784a' : '#4e4636', base, axis(0.85), palm ? 0.042 : 0.025, 0.009, 0.14, 5)
  const count = palm ? 11 : 5
  for (let j = 0; j < count; j++) {
    const a = (j + 0.2) / (count + 1),
      b = 0.06 + sin(pi * a) ** 0.7 * (palm ? 0.42 : 0.25) * len
    for (const side of [-1, 1]) {
      if (m.random() < 0.089) continue
      const spread = b * (0.87 + 0.31 * m.random())
      const off = m.random() * 0.1
      const end = a + (palm ? 0.27 : 0.16) + off
      const light = 0.65 + 0.58 * m.random()
      if (m.far) continue
      const hue = tint(colour, light)
      m.cloth(
        hue,
        1,
        palm ? 3 : 1,
        (u, v) => {
          const p = axis(
            a + (end - a) * v + (u - 0.5) * (palm ? 0.118 : 0.265) * (1 - 0.92 * v),
            v * side * spread,
          )
          p[1] += (palm ? 0.12 : 0.17) * sin(pi * v) - v * v * (palm ? 0.36 : 0.107) + off
          return p
        },
        0.16,
      )
    }
  }
}
function tree(m: Kit, kind: string) {
  const palm = kind === 'palm',
    char = kind === 'ashTree',
    cedar = kind === 'cedar',
    resin = kind === 'sap'
  const height = palm ? 2.68 : char ? 3.1 : resin ? 2.82 : cedar ? 4.03 : 3.84
  const bend = palm ? 0.48 : cedar ? 0.12 : char ? -0.44 : kind === 'pine' ? 0.58 : 0.34
  const pole: V = [bend, height, -0.14]
  const foot: V = [0, -0.29, 0]
  const trunk = char ? '#352f2b' : palm ? '#8b7049' : resin ? '#764c34' : '#55443a'
  m.rod(trunk, foot, pole, palm ? 0.186 : 0.24, palm ? 0.111 : 0.04, 0.16, 10)
  const at = (t: number): V => [bend * t, height * t, -0.14 * t]
  for (let i = 0; i < 7; i++) {
    const a = i * 2.398
    m.rod(trunk, at(0.134), [0.49 * sin(a), -0.06, 0.56 * cos(a)], 0.108, 0.026, 0.21, 5)
  }
  if (palm) {
    if (!m.far)
      for (let j = 0; j < 16; j++)
        m.rod(
          j % 2 ? '#715337' : '#a18862',
          at(j / 16),
          at((j + 0.24) / 16),
          0.193 - (0.079 * j) / 16,
          0.185 - (0.079 * j) / 16,
        )
    for (let j = 0; j < 10; j++) {
      const a = j * 2.399
      crown(
        m,
        pole,
        a,
        1.19 + 0.39 * m.random(),
        0.18 + 0.205 * (j % 4),
        ['#456138', '#6d7c43', '#757e4a', '#375742'][j % 4],
        true,
      )
    }
    for (let j = 0; j < 4; j++)
      m.bean(
        j % 2 ? '#9b672d' : '#715035',
        [bend + 0.21 * sin(j * 2.3), height - 0.13, -0.14 + 0.21 * cos(j * 2.3)],
        [0.16, 0.206, 0.16],
        [0.34, j * 1.7, 0],
        0.19,
      )
    return
  }
  for (let j = 0; j < (char ? 12 : cedar ? 27 : 21); j++) {
    const t = 0.24 + j / (char ? 16 : cedar ? 36 : 28),
      a = j * 2.397 + rnd(),
      r = ((1 - t) * 1.58 + 0.143) * (kind === 'pine' ? 1 + 0.36 * sin(a) : 1)
    const p = at(t)
    if (char || j < 3) {
      const q: V = [p[0] + r * 0.56 * sin(a), p[1] + 0.27 * m.random(), p[2] + r * 0.59 * cos(a)]
      m.rod(trunk, p, q, 0.056, 0.017)
      m.rod(
        trunk,
        q,
        [q[0] + r * 0.18 * sin(a + 0.52), q[1] + 0.27 * m.random(), q[2] + r * 0.24 * cos(a + 0.65)],
        0.023,
        0.009,
      )
    } else
      crown(
        m,
        p,
        a,
        r * (0.77 + 0.34 * m.random()),
        -0.08 + 0.28 * m.random(),
        resin ? '#606737' : cedar ? '#325045' : ['#3b5944', '#53663a', '#374c39'][j % 3],
      )
  }
  if (resin)
    for (let j = 0; j < 4; j++)
      m.bean(
        j % 2 ? '#c68435' : '#ce9546',
        [0.21, 0.61 + 0.16 * j, 0.16],
        [0.088, 0.173, 0.084],
        [0.01, 0, -0.12],
        0.66,
      )
  if (cedar) {
    // The broken second stem shows old growth rings at a slanted cut.
    const cut = (t: number): V => [0.44 + 0.018 * t, 0.697 + 0.022 * t, 0.312 + 0.017 * t]
    m.rod('#584030', [0.198, -0.164, 0.073], cut(0), 0.325, 0.258, 0.13, 9)
    m.rod('#b98c57', cut(0), cut(0.36), 0.219, 0.221, 0.24, 12)
    m.rod('#785039', cut(0.36), cut(0.61), 0.163, 0.162, 0.19, 11)
    m.rod('#c6a171', cut(0.61), cut(0.83), 0.131, 0.128, 0.22, 10)
    m.rod('#815637', cut(0.83), cut(1), 0.061, 0.06, 0.14, 9)
    for (const i of [-1, 1])
      m.rod('#5e4637', [0.24, 0.28, 0.14], [0.402 + i * 0.249, -0.053, 0.49], 0.154, 0.063, 0.13, 6)
  }
  if (resin) {
    // The worn tin and scored bark identify the resin resource without text.
    for (const side of [-1, 1])
      for (let j = 0; j < 3; j++) {
        const y = 1.11 + 0.106 * j
        m.rod(
          '#c3975d',
          [0.21, y, 0.102],
          [0.206 + side * 0.123, y + 0.124, 0.087 - side * 0.073],
          0.029,
          0.019,
          0.12,
          4,
        )
      }
    m.rod('#797c72', [0.158, 0.886, 0.113], [0.425, 0.792, 0.327], 0.059, 0.046, 0.48, 6)
    m.rod('#a65c20', [0.421, 0.816, 0.32], [0.427, 0.579, 0.33], 0.027, 0.018, 0.72, 5)
    m.rod('#576863', [0.46, 0.218, 0.326], [0.46, 0.625, 0.326], 0.178, 0.234, 0.34, 10)
    m.rod('#a6a087', [0.46, 0.609, 0.326], [0.46, 0.659, 0.326], 0.247, 0.248, 0.65, 12)
    m.rod('#c58029', [0.46, 0.653, 0.326], [0.46, 0.669, 0.326], 0.218, 0.214, 0.86, 12)
    m.wire(
      '#988a63',
      [
        [0.292, 0.59, 0.445],
        [0.34, 0.882, 0.31],
        [0.625, 0.59, 0.203],
      ],
      0.02,
      0.38,
      5,
    )
  }
  function rnd() {
    return (m.random() - 0.5) * 0.6
  }
}
function herbs(m: Kit, id: string) {
  const grass = id === 'reed',
    flowers = id === 'flowers',
    berry = id === 'berry',
    root = id === 'root',
    vine = id === 'vine'
  const height = berry ? 1.12 : vine ? 1.55 : grass ? 0.75 : root ? 0.31 : 0.45
  const tints: Record<string, string[]> = {
    bush: ['#697546', '#4c5e34', '#898844'],
    flowers: ['#636c3d', '#7d8545'],
    mint: ['#3c6943', '#639451'],
    herb: ['#8eaa76', '#608556'],
    root: ['#648034', '#769049'],
    vine: ['#738346', '#354d2e'],
    berry: ['#455d36', '#667042'],
    reed: ['#c3aa66', '#8c8444', '#a7a769'],
  }
  const hues = tints[id]
  if (vine) {
    m.rod(lumber[2], [0, -0.23, 0], [0.26, 1.88, 0], 0.21, 0.077)
    m.rod(lumber[2], [0.13, 1.04, 0], [-0.56, 1.65, 0.14], 0.094, 0.052)
    for (let i = 0; i < 5; i++)
      m.wire(
        '#66752f',
        [
          [0.32, 1.64, 0],
          [0.55 - i * 0.23, 1.41, 0.12],
          [0.48 - i * 0.24, 0.67, 0.21],
          [0.36 - i * 0.19, 0.12, 0.17],
        ],
        0.025,
      )
  }
  if (root)
    for (let j = 0; j < 4; j++)
      m.bean(
        '#995038',
        [0.21 * sin(j * 2), 0.01, 0.24 * cos(j * 2)],
        [0.105, 0.176, 0.148],
        [0, 0, 0.49],
        0.2,
      )
  for (let j = 0; j < (grass ? 21 : berry ? 18 : flowers ? 13 : 14); j++) {
    const a = j * 2.4 + 0.36 * m.random(),
      r = 0.15 + 0.44 * m.random(),
      h = height * (0.55 + 0.5 * m.random()),
      x = r * sin(a),
      z = r * cos(a)
    const colour = hues[j % hues.length]
    if (berry || flowers || id === 'herb')
      m.rod(
        berry ? '#675539' : hues[0],
        [0.08 * x, -0.05, 0.08 * z],
        [x, h, z],
        berry ? 0.034 : 0.013,
        0.01,
        0.16,
        4,
      )
    m.cloth(colour, 1, m.far ? 2 : 3, (u, v) => {
      const b = (u - 0.5) * (grass ? 0.048 : 0.24) * (0.075 + sin(v * pi))
      const reach = (grass ? 0.6 : 1.15) * v + 0.117
      return [
        x * reach + b * cos(a),
        h * (v * 0.87 + 0.43 * sin(v * 2.89)) - 0.084 + u * 0.027,
        z * reach - b * sin(a),
      ]
    })
    if (berry && j % 2 === 0) {
      m.dot('#a93522', [x, h + 0.05, z], 0.083, 0.51)
      m.dot('#873728', [x + 0.092, h, z], 0.069, 0.42)
    }
    if (flowers && j % 3 === 1) {
      const y = h + 0.23
      m.rod('#676d36', [x, h, z], [x, y, z], 0.017, 0.016, 0.14, 4)
      if (m.far) m.dot('#e3d79e', [x, y, z], 0.109, 0.17)
      else {
        for (let i = 0; i < 5; i++) {
          const t = (tau * i) / 5 + j
          m.rod(
            i % 2 ? '#ebe5c6' : '#e1dfc0',
            [x, y, z],
            [x + 0.134 * sin(t), y + 0.066, z + 0.134 * cos(t)],
            0.033,
            0.055,
            0.19,
            5,
          )
        }
        m.dot('#c9943c', [x, y + 0.062, z], 0.054, 0.26)
      }
    }
    if (id === 'herb' && j % 3 === 0) {
      if (m.far) {
        m.dot('#d5ca9a', [x, h + 0.134, z], 0.076, 0.16)
        continue
      }
      m.rod('#746c36', [x, h, z], [x, h + 0.126, z], 0.013, 0.017, 0.15, 4)
      for (let i = 0; i < 4; i++)
        m.rod(
          '#d5ca9a',
          [x, h + 0.124, z],
          [x + 0.059 * cos(i * 1.57), h + 0.157, z + 0.059 * sin(i * 1.57)],
          0.031,
          0.033,
          0.11,
          5,
        )
      m.dot('#c0973e', [x, h + 0.157, z], 0.032, 0.18)
    }
    if (grass && j % 5 === 0)
      m.rod('#947143', [x * 0.71, h * 0.88, z * 0.71], [x * 0.82, h * 1.28, z * 0.82], 0.018, 0.011)
  }
}
function mineral(m: Kit, id: string) {
  const ice = id === 'ice'
  if (id === 'stone') {
    // Sharp fracture planes distinguish workable flint from shoreline stones.
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4,
        r = i ? 0.474 : 0,
        h = i === 0 ? 0.618 : 0.28 + 0.12 * (i % 3)
      const x = sin(a) * r,
        z = cos(a) * r
      m.stone([x, 0.097, z], [0.278 + h * 0.31, h, 0.249], ['#393b40', '#68645e', '#41434a'][i % 3], 0.41)
      m.slab(
        i % 2 ? '#aba596' : '#8a8c90',
        [x, 0.104 + h * 0.67, z],
        [0.33, 0.061, 0.242],
        [0.34, a, -0.36],
      )
    }
    return
  }
  if (id === 'geode') {
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4,
        r = i ? 0.426 : 0,
        h = i ? 1.116 - 0.256 * (i % 3) : 1.89
      const x = r * sin(a),
        z = r * cos(a),
        end: V = [x * 1.39, h, z * 1.39]
      m.rod(i % 2 ? '#434441' : '#4e4f51', [x * 0.73, -0.23, z * 0.73], end, 0.352, 0.17, 0.24, 6)
      m.rod(
        i % 2 ? '#77afa6' : '#669e9e',
        end,
        [end[0] * 1.22, h + 0.412, end[2] * 1.22],
        0.17,
        0.023,
        0.75,
        5,
      )
      m.rod(
        '#98c5b8',
        [x, 0.323, z],
        [x + 0.267 * sin(a + 0.39), h * 0.776 + 0.1, z + 0.277 * cos(a + 0.39)],
        0.165,
        0.077,
        0.42,
        5,
      )
    }
    return
  }
  if (id === 'column') {
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4,
        r = i ? 0.437 : 0,
        h = i ? 1.65 - i * 0.205 : 2.24
      m.rod(
        rockColors[(i + 1) % 5],
        [sin(a) * r, -0.46, cos(a) * r],
        [sin(a) * r + h * 0.16, h, cos(a) * r],
        0.356,
        0.264,
        0.22,
        6,
      )
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const a = i * 2.4,
        h = i ? 0.29 : 0.61,
        r = i ? 0.52 : 0
      m.stone(
        [r * sin(a), -0.04, r * cos(a)],
        [h * 1.37, h, h * 0.97],
        ice ? ['#a5c5cb', '#deecec', '#91b2c2', '#86a7bb'][i] : rockColors[i],
        0.29 * (i % 2 ? 1 : -1),
        i === 0 ? 1 : 0,
      )
    }
    if (id === 'crystal' || id === 'ore')
      for (let i = 0; i < 6; i++) {
        const a = i * 2.33,
          h = id === 'crystal' ? 1.15 : 0.72
        const p: V = [0.42 * sin(a), h * (0.66 + m.random() * 0.3), 0.42 * cos(a)]
        const c =
          id === 'crystal'
            ? ['#71b5ab', '#b9dfdd', '#68a099'][i % 3]
            : ['#91845f', '#96a7ab', '#b0aa90'][i % 3]
        m.rod(c, [0.25 * sin(a), 0.2, 0.25 * cos(a)], p, 0.183, 0.107, 0.73, 5)
        m.rod(
          tint(c, 1.23),
          p,
          [p[0] + 0.041 * sin(a), p[1] + 0.17, p[2] + 0.04 * cos(a)],
          0.11,
          0.002,
          0.9,
          5,
        )
      }
  }
}
export function coast(m: Kit, id: string) {
  if (['palm', 'cedar', 'pine', 'sap', 'ashTree'].includes(id)) tree(m, id)
  else if (['bush', 'flowers', 'mint', 'root', 'vine', 'berry', 'herb', 'reed'].includes(id)) herbs(m, id)
  else if (['rock', 'stone', 'ore', 'geode', 'crystal', 'column', 'ice'].includes(id)) mineral(m, id)
  else if (id === 'drift') {
    for (let i = 0; i < 4; i++) {
      const y = 0.075 + 0.061 * i,
        c = lumber[i]
      m.rod(
        c,
        [-0.67, y, 0.22 - 0.14 * i],
        [0.75 - i * 0.072, y - 0.03, 0.3 * sin(i * 2.9)],
        0.092,
        0.06,
        0.2,
        8,
      )
    }
    m.rod(lumber[2], [-0.11, 0.17, 0.04], [0.19, 0.33, 0.38], 0.047, 0.027)
  } else if (id === 'shell') {
    for (let i = 0; i < 5; i++) {
      const a = 2.37 * i,
        x = 0.34 * sin(a),
        z = 0.31 * cos(a)
      m.cloth(
        i % 2 ? '#e2c2a1' : '#ecdcca',
        14,
        4,
        (u, v) => {
          const h = (u - 0.5) * 2.26 + a,
            r = (0.022 + 0.32 * v) * (1 - 0.04 * cos(u * pi * 14))
          return [x + r * sin(h), 0.062 + 0.12 * sin(v * 2.9) - 0.016 * cos(u * pi * 14), z + r * cos(h)]
        },
        0.41,
      )
    }
  } else if (id === 'relic') {
    m.stone([0, 0, 0], [0.62, 0.41, 0.48])
    m.rod('#8d714a', [0, 0.247, 0], [0, 0.392, 0.12], 0.416, 0.42, 0.54, 18)
    for (let j = 1; j < 4; j++) m.ring(brass, [0, 0.396, 0.125], 0.105 * j, 0.013, [pi / 2 + 0.67, 0, 0])
    m.slab(iron, [0, 0.44, 0.14], [0.048, 0.093, 0.69], [0.48, 0.41, 0])
  } else if (id === 'starfish') {
    for (let j = 0; j < 5; j++) {
      const a = (j * tau) / 5
      m.rod('#b86532', [0, 0.078, 0], [0.398 * sin(a), 0.037, 0.39 * cos(a)], 0.088, 0.027)
    }
  } else if (id === 'kelp' || id === 'coral') {
    for (let j = 0; j < 9; j++) {
      const a = j * 2.41,
        h = 0.28 + m.random() * 0.49
      if (id === 'kelp')
        m.cloth(j % 2 ? '#556138' : '#625431', 1, 6, (u, v) => [
          0.3 * sin(a) * v + u * 0.12 + 0.15 * sin(6 * v + a),
          -0.087 + h * v,
          0.3 * cos(a) * v + 0.19 * sin(4 * v + a),
        ])
      else {
        const x = 0.32 * sin(a),
          z = 0.32 * cos(a)
        m.rod('#b66a48', [x * 0.53, -0.16, z * 0.59], [x, h, z], 0.062, 0.027)
        m.rod('#da9773', [x * 0.83, 0.5 * h, z * 0.78], [x + 0.13, h * 0.88, z - 0.07], 0.036, 0.022)
      }
    }
  } else if (id === 'shoal') {
    for (let j = -1; j <= 1; j++) {
      const x = j * 0.34,
        z = 0.26 * sin(j * 4.72)
      m.bean('#6e9799', [x, 0.035, z], [0.11, 0.097, 0.34], [0, 0, 0], 0.53)
      m.rod('#436a72', [x, 0.027, z - 0.26], [x, 0.048, z - 0.48], 0.03, 0.109, 0.34, 3)
      m.dot('#252520', [x + 0.05, 0.078, z + 0.219], 0.024)
    }
  } else return false
  return true
}
