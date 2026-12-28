import type { Kit } from './field-kit'
import { brass, burnt, hemp, iron, lumber, steel, sin, cos } from './field-kit'
import type { V } from './sculpt'
import { pi, tau } from '../core/math'

// One baked, instanced mesh per type. Water plants arch in different directions,
// leaving the shell, animal or fruit visible from the gameplay camera.
const moss = '#64713b',
  pale = '#dbc894',
  ochre = '#ad6a29'
function blade(m: Kit, c: string, [x, y, z]: V, a: number, h: number, w: number, over: number) {
  m.cloth(
    c,
    2,
    m.far ? 3 : 6,
    (u, v) => {
      const r = v * (over + 0.053 * sin(v * 7 + a)),
        b = (u - 0.5) * 2 * w * (0.075 + sin(v * pi) ** 0.68)
      return [x + sin(a) * r + cos(a) * b, y + v * h + Math.abs(b) * 0.28, z + cos(a) * r - sin(a) * b]
    },
    0.29,
  )
}
function thicket(m: Kit, x: number, z: number, h: number, n: number, water = false) {
  for (let i = 0; i < (m.far ? 4 : n); i++) {
    const a = i * 2.4
    const c = water
      ? ['#377c52', '#327050', '#90a648', '#445d2b']
      : ['#657a38', '#859446', '#465b33', '#8b893d']
    blade(
      m,
      c[i % 4],
      [x + 0.075 * sin(a), -0.071, z + 0.075 * cos(a)],
      a,
      h * (0.61 + m.random() * 0.51),
      water ? 0.089 : 0.062,
      0.21 + m.random() * 0.216,
    )
  }
}
function reef(m: Kit) {
  for (let i = 0; i < 4; i++)
    m.stone(
      [sin(i * 2.4) * i * 0.092, 0.024, cos(i * 2.4) * i * 0.083],
      [0.31 - i * 0.025, 0.195 - i * 0.019, 0.24],
      ['#524f47', '#718076', '#686655', '#94866f'][i],
    )
}
function bivalve(m: Kit, x: number, y: number, z: number, r: number, angle: number, pearl = false) {
  for (const side of [-1, 1]) {
    const shell = pearl ? '#ab836e' : side === 1 ? '#304052' : '#262f3c'
    m.cloth(
      shell,
      m.far ? 4 : 9,
      4,
      (u, v) => {
        const theta = (u - 0.5) * 1.59,
          across = r * sin(theta) * v,
          f = r * cos(theta) * v * (0.78 + 0.06 * cos(u * 11 * tau))
        return [
          x + cos(angle) * across + sin(angle) * f,
          y + r * v * (side === 1 ? 1.01 : 0.17) + side * 0.09 * r * sin(v * pi),
          z - sin(angle) * across + cos(angle) * f,
        ]
      },
      0.88,
    )
  }
  if (pearl) {
    m.bean(
      '#eef4e1',
      [x + 0.084, y + 0.17, z + 0.16],
      [0.126, 0.129, 0.12],
      [0, 0, 0],
      1.48,
      0.03,
      0.99,
      12,
    )
    m.dot('#fff4d1', [x + 0.05, y + 0.244, z + 0.21], 0.048, 1.9)
  } else
    m.bean(
      '#ffad51',
      [x + 0.024, y + 0.078, z + 0.081],
      [0.07, 0.038, 0.09],
      [0, angle, 0],
      0.61,
      0.18,
      0.82,
      7,
    )
}
export function smallFish(m: Kit, p: V, a: number, r: number, c: string) {
  const [x, y, z] = p
  m.bean(c, p, [0.12 * r, 0.167 * r, 0.402 * r], [0.17, a, 0], 0.9, 0.04, 0.97, 8)
  m.cloth(
    '#da8d46',
    2,
    2,
    (u, v) => {
      const f = r * (-0.264 - 0.32 * v + 0.09 * (1 - Math.abs(u - 0.5) * 2) * v),
        b = (u - 0.5) * r * v * 0.414
      return [x + sin(a) * f, y + b, z + cos(a) * f]
    },
    0.75,
  )
  if (!m.far) {
    for (const sign of [-1, 1])
      m.dot(
        '#14221f',
        [
          x + (sin(a) * 0.21 + sign * cos(a) * 0.09) * r,
          y + 0.021 * r,
          z + (cos(a) * 0.21 - sign * sin(a) * 0.09) * r,
        ],
        r * 0.026,
      )
    m.rod(
      '#ebd496',
      [x, y + 0.1 * r, z],
      [x - sin(a) * 0.13 * r, y + 0.254 * r, z - cos(a) * 0.13 * r],
      r * 0.064,
      0.004,
    )
  }
}
function aquatic(m: Kit, k: string) {
  if (k === 'musselBed') {
    reef(m)
    for (let i = 0; i < 5; i++) bivalve(m, 0.23 * sin(i * 2.4), 0.16, 0.21 * cos(i * 2.4), 0.294, i * 2.4)
  } else if (k === 'pearlBed') {
    reef(m)
    bivalve(m, -0.06, 0.18, -0.2, 0.67, 0.13, true)
    thicket(m, -0.24, -0.27, 0.39, 5, true)
  } else if (k === 'shrimpGrass') {
    thicket(m, 0.15, -0.134, 0.5, 10, true)
    for (let j = 0; j < 3; j++) {
      const y = 0.27 + j * 0.059,
        x = -0.18 + j * 0.164,
        z = 0.13 + j * 0.083
      for (let i = 0; i < 5; i++) {
        const b = i * 0.54 + 0.51
        m.rod(
          i % 2 ? '#e6794b' : '#f4bf89',
          [x + 0.182 * cos(b), y + 0.11 * sin(b), z],
          [x + 0.182 * cos(b + 0.53), y + 0.11 * sin(b + 0.53), z],
          0.05 - i * 0.005,
          0.047 - i * 0.005,
        )
      }
      m.rod('#c36843', [x - 0.14, y, z], [x - 0.26, y + 0.063, z], 0.029, 0.06)
      if (!m.far) {
        m.dot(iron, [x + 0.16, y + 0.085, z + 0.039], 0.02)
        m.rod('#ffc586', [x + 0.148, y + 0.095, z], [x + 0.31, y + 0.12, z + 0.1], 0.012, 0.002)
      }
    }
  } else if (k === 'tidePool') {
    reef(m)
    m.bean('#c45532', [0, 0.273, 0], [0.293, 0.112, 0.185], [0, 0, 0], 0.9, 0.05, 0.84, 12)
    for (const j of [-1, 1]) {
      for (let i = 0; i < 4; i++)
        m.wire(
          '#a7502f',
          [
            [j * 0.16, 0.25, 0],
            [j * 0.33, 0.22, (i - 2) * 0.12],
            [j * 0.389, 0.092, (i - 2) * 0.146],
          ],
          0.024,
          0.31,
          4,
        )
      m.rod('#a15b35', [j * 0.14, 0.26, 0.05], [j * 0.293, 0.32, 0.198], 0.043)
      m.bean('#da723b', [j * 0.284, 0.316, 0.239], [0.079, 0.073, 0.123], [0, j * -0.61, 0], 0.7, 0, 0.8, 7)
      m.rod('#e7bf97', [j * 0.26, 0.32, 0.284], [j * 0.17, 0.34, 0.406], 0.054, 0.006)
      m.dot(iron, [j * 0.074, 0.318, 0.167], 0.029)
    }
  } else if (k === 'urchinBed') {
    reef(m)
    for (const side of [-1, 1]) {
      const x = 0.156 * side,
        z = 0.078 * side
      m.bean('#3d2e51', [x, 0.212, z], [0.166, 0.151, 0.16], [0, 0, 0], 0.84, 0.09, 0.9, 8)
      for (let i = 0; i < (m.far ? 9 : 34); i++) {
        const a = i * 2.4,
          b = sin(i * 1.87) * 0.76 + 0.79
        m.rod(
          i % 3 ? '#382a4c' : '#865378',
          [x, 0.217, z],
          [x + 0.32 * cos(a) * sin(b), 0.217 + 0.3 * cos(b), z + 0.3 * sin(a) * sin(b)],
          0.031,
          0.002,
          0.64,
          4,
        )
      }
    }
  } else if (k === 'seaGarden') {
    thicket(m, 0, 0, 1.028, 12, true)
    thicket(m, 0.17, 0.16, 0.53, 5, true)
  } else if (k === 'deepShoal') {
    for (let i = 0; i < 5; i++)
      smallFish(
        m,
        [sin(i * 2.4) * 0.41, 0.342 + i * 0.118, cos(i * 2.4) * 0.32],
        1.24 + sin(i) * 0.41,
        0.67 + i * 0.085,
        i % 2 ? '#599eab' : '#d7d9ae',
      )
  } else return false
  return true
}
function harvest(m: Kit, k: string) {
  if (k === 'saltPan') {
    m.stone([0, -0.093, 0], [0.536, 0.22, 0.476], '#af8c64')
    for (let i = 0; i < 13; i++)
      m.stone(
        [sin(i * 2.4) * i * 0.034, 0.1 + 0.06 * m.random(), cos(i * 2.4) * i * 0.035],
        [0.14, 0.091, 0.132],
        i % 3 ? '#ece6ce' : i === 6 ? '#83c4ba' : '#b9b5a9',
        0.37,
      )
  } else if (k === 'bulrush' || k === 'millet') {
    const wheat = k === 'millet'
    thicket(m, 0, 0, wheat ? 0.45 : 0.72, 9)
    for (let i = 0; i < (m.far ? 4 : 12); i++) {
      const a = i * 2.4,
        r = 0.21 + 0.18 * m.random(),
        x = sin(a) * r,
        z = cos(a) * r
      const h = (wheat ? 0.66 : 0.85) + 0.392 * m.random()
      m.rod(wheat ? '#ae8841' : moss, [x * 0.23, -0.08, z * 0.23], [x, h, z], 0.017, 0.012)
      m.bean(
        wheat ? '#d3983b' : '#decfb1',
        [x, h, z],
        [0.044, 0.153, 0.042],
        [z, 0.04, -x],
        0.37,
        0.37,
        0.75,
        7,
      )
      m.rod(pale, [x, h, z], [x * 1.24, h + 0.229, z * 1.26], 0.014, 0.001)
      if (wheat && !m.far)
        for (let j = 0; j < 4; j++)
          m.rod(
            '#f5ce7f',
            [x, h - 0.08 + j * 0.037, z],
            [x + (j % 2 ? -0.051 : 0.08), h + 0.044 + j * 0.033, z + 0.017],
            0.023,
            0.003,
            0.19,
            4,
          )
    }
  } else if (k === 'limeTree' || k === 'hazel') {
    const lime = k === 'limeTree'
    const h = lime ? 1.68 : 1.29
    m.rod(burnt, [0, -0.16, 0], [0.051, h * 0.83, 0], 0.117, 0.044)
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        x = 0.31 * sin(a),
        z = 0.31 * cos(a),
        y = (0.55 + 0.059 * i) * h
      m.rod(lumber[2], [0.04, y * 0.6, 0], [x, y, z], 0.041, 0.014)
      m.bean(
        lime ? ['#617535', '#375032', '#738441'][i % 3] : i % 2 ? '#887636' : '#556435',
        [x, y, z],
        [0.26, 0.161, 0.24],
        [0.32, a, 0.13],
        0.18,
        0.21,
        0.76,
        8,
      )
      m.bean(
        lime ? '#bec84d' : '#bb8146',
        [1.46 * x, y - 0.113, 1.45 * z],
        [0.091, 0.111, 0.092],
        [0, 0.24, -x],
        0.45,
        0.156,
        0.95,
        9,
      )
      if (!m.far) blade(m, lime ? '#87a243' : '#809245', [x, y, z], a, 0.197, 0.102, 0.327)
    }
  } else if (k === 'cane') {
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4,
        x = sin(a) * 0.3,
        z = cos(a) * 0.3,
        h = 1.524 + m.random() * 0.938
      const f = (v: number): V => [x * (v + 0.54), h * v, z * (v + 0.54)]
      m.rod(i % 2 ? moss : '#8f9545', f(-0.118), f(1), 0.065, 0.051)
      for (let j = 1; j <= 5; j++) {
        m.rod('#b6b064', f(0.2 * j - 0.014), f(0.2 * j), 0.07)
        if (j > 2) blade(m, j % 2 ? '#52672e' : '#7a8a39', f(0.2 * j), a + j * 1.78, 0.063, 0.059, 0.51)
      }
    }
  } else if (k === 'rhizome') {
    thicket(m, 0, 0, 0.813, 10)
    for (let i = 0; i < 4; i++)
      m.bean(
        '#c0864c',
        [0.226 * cos(i), 0.104, 0.217 * sin(i)],
        [0.076, 0.084, 0.133],
        [0.33, i, 0.28],
        0.13,
        0,
        0.81,
        9,
      )
  } else if (k === 'hive') {
    m.rod(lumber[2], [0, -0.2, 0], [0.06, 1.85, 0], 0.179, 0.114)
    m.rod(burnt, [0.035, 1.31, 0], [-0.32, 1.86, -0.17], 0.108, 0.074)
    m.rod(lumber[0], [0.03, 1.164, 0], [0.67, 1.52, 0], 0.113, 0.061)
    for (let i = 0; i < 6; i++) {
      const r = 0.144 + 0.124 * sin(i * 0.612)
      m.bean(
        i % 2 ? '#b77930' : '#e0ad53',
        [0.445, 1.354 - i * 0.102, 0.026],
        [r, 0.12, r],
        [0, 0, 0.118],
        0.36,
        0.15,
        0.83,
        10,
      )
    }
    m.dot('#513621', [0.49, 1.077, 0.279], 0.053)
    thicket(m, -0.102, 0.03, 0.301, 6)
  } else if (k === 'logcap') {
    m.rod(lumber[2], [-0.58, 0.196, -0.154], [0.54, 0.223, 0], 0.208, 0.179)
    m.rod('#c3a379', [0.54, 0.223, 0], [0.557, 0.223, 0], 0.126)
    for (let i = 0; i < 7; i++) {
      const x = 0.14 * i - 0.44,
        z = i % 2 ? 0.293 : 0.082,
        h = (i % 2 ? 0.036 : 0.32) + m.random() * 0.089
      m.rod('#eddbb3', [x, h - 0.14, z], [x, h + 0.14, z], 0.046, 0.029)
      m.bean(
        i % 3 ? ochre : '#eca763',
        [x, h + 0.147, z],
        [0.123, 0.079, 0.122],
        [0.21, 0.2, -x],
        0.26,
        0.16,
        0.95,
        9,
      )
    }
  } else return false
  return true
}
export function expedition(m: Kit, k: string) {
  if (aquatic(m, k) || harvest(m, k)) return true
  if (k === 'roost') {
    for (let i = 0; i < 4; i++)
      m.ring(
        lumber[i],
        [0, 0.047 + i * 0.046, 0],
        0.253 + i * 0.025,
        0.057,
        [pi / 2, 0.05, i * 0.124],
        0.23,
        12,
      )
    for (let i = 0; i < 3; i++) {
      const x = i * 0.11 - 0.12
      blade(m, ['#465559', '#bad0ca', '#c1c3b1'][i], [x, 0.123, 0.2], pi + x * 4, 0.217 + x, 0.059, 0.55)
    }
    m.bean('#ddd5b5', [-0.168, 0.205, 0.002], [0.09, 0.12, 0.08], [0.29, 0.123, 0.5], 0.44, 0.11, 0.98, 8)
  } else if (k === 'trapper') {
    for (const j of [-1, 1]) m.rod(lumber[3], [j * 0.4, -0.18, 0], [j * 0.47, 1.39, 0], 0.065, 0.033)
    for (const y of [0.267, 1.13]) m.rod(burnt, [-0.54, y, 0], [0.54, y, 0], 0.04)
    const hang = (u: number, v: number): V => [
      (u - 0.5) * (0.59 + 0.15 * cos(v * 9.4)),
      0.27 + 0.853 * v - 0.076 * sin(pi * u),
      0.034 + 0.137 * sin(v * pi) + 0.046 * sin(u * 17),
    ]
    m.cloth('#a75d30', 10, 8, hang, 0.32)
    for (const u of [0, 1])
      for (let i = 0; i < 4; i++)
        m.rod(hemp, hang(u, i / 3), [(u - 0.5) * 0.88, 0.28 + i * 0.286, 0], 0.016)
  } else if (k === 'wreckage' || k === 'floatBox' || k === 'hearth') {
    if (k === 'wreckage') {
      for (let i = 0; i < 6; i++)
        m.slab(
          i % 2 ? '#8d4c31' : '#666359',
          [sin(i * 3.9) * 0.19, i * 0.075, cos(i) * 0.16],
          [0.645, 0.044, 0.393],
          [0.24, i * 2.4, -0.24],
        )
      m.ring(iron, [0.205, 0.425, 0.06], 0.319, 0.034, [1.16, 0.097, 0.087], 0.48, 14)
      m.rod('#644f40', [-0.228, 0.19, 0.15], [-0.18, 0.68, 0.22], 0.08)
    } else if (k === 'floatBox') {
      m.box([0, -0.026, 0], 0.967, 0.482, 0.612)
      m.slab('#275858', [0, 0.574, -0.276], [0.986, 0.492, 0.058], [-0.357, 0, 0])
      for (let i = 0; i < 3; i++)
        m.rod('#dfad63', [-0.347 + 0.219 * i, 0.555, 0.13], [-0.276 + 0.229 * i, 0.57, -0.071], 0.094)
      for (let i = 0; i < 3; i++)
        m.ring('#a34b2b', [0.295, 0.519 + i * 0.041, 0.048], 0.155, 0.027, [pi / 2, 0, 0], 0.714, 13)
      m.slab(brass, [0.077, 0.26, 0.34], [0.158, 0.104, 0.029])
    } else {
      for (let i = 0; i < 9; i++)
        m.stone([sin(i * 0.7) * 0.413, 0.04, cos(i * 0.7) * 0.413], [0.174, 0.177, 0.175])
      for (let i = 0; i < 5; i++)
        m.rod(
          i % 2 ? '#353331' : '#252828',
          [sin(i * 2.4) * 0.315, 0.132, cos(i * 2.4) * 0.315],
          [0, 0.238, 0.02],
          0.066,
          0.092,
          0.046,
          5,
        )
      m.rod(iron, [0.29, 0.14, -0.1], [0.34, 0.444, -0.12], 0.127)
      m.rod(steel, [0.34, 0.444, -0.12], [0.348, 0.471, -0.12], 0.136)
    }
  } else if (k === 'swimBuoy' || k === 'buoy-locked') {
    const c = k === 'swimBuoy' ? '#eb5828' : '#596968'
    m.rod(iron, [0, -0.4, 0], [0, 0.09, 0], 0.124, 0.24)
    m.ring(c, [0, 0.097, 0], 0.296, 0.102, [pi / 2, 0, 0], 0.6, 18)
    m.rod(c, [0, 0, 0], [0, 0.31, 0], 0.265, 0.158)
    m.rod('#ebdfc4', [0, 0.305, 0], [0, 0.41, 0], 0.164, 0.117)
    m.rod(c, [0, 0.41, 0], [0, 0.546, 0], 0.14, 0.09)
    m.light([0, 0.54, 0], 0.084, k === 'swimBuoy')
    m.rod(iron, [0, 0.37, 0], [0, 1.51, 0], 0.032, 0.023)
    m.flag([0, 1.49, 0], 0.56, c)
  } else if (k === 'cleaver') {
    m.rod(burnt, [0, -0.189, 0], [0, 0.17, 0], 0.042, 0.031)
    m.slab(brass, [0, 0.124, 0], [0.09, 0.032, 0.163])
    m.cloth(
      steel,
      3,
      8,
      (u, v) => [
        (0.5 - Math.abs(u - 0.5)) * 0.052,
        0.123 + 0.686 * v + 0.085 * v * v * (1 - u),
        0.041 - u * (0.126 + 0.085 * v),
      ],
      0.85,
    )
    m.rod(iron, [0, 0.139, 0.048], [0, 0.886, 0.043], 0.017, 0.011)
  } else if (k === 'crossbow') {
    m.slab(lumber[2], [0, 0.146, 0], [0.104, 0.841, 0.088])
    m.slab(steel, [0, 0.138, 0.046], [0.036, 0.805, 0.024])
    m.wire(
      iron,
      [
        [-0.478, 0.29, 0],
        [-0.19, 0.441, 0],
        [0, 0.46, 0],
        [0.19, 0.441, 0],
        [0.478, 0.29, 0],
      ],
      0.03,
    )
    for (const j of [-1, 1]) m.rod(hemp, [j * 0.48, 0.29, 0], [0, -0.04, 0.073], 0.009)
    m.rod('#cab485', [0, -0.078, 0.077], [0, 0.645, 0.077], 0.019)
    m.rod(iron, [0, 0.611, 0.077], [0, 0.733, 0.077], 0.058, 0.001)
    m.slab(burnt, [0, 0.032, -0.076], [0.071, 0.073, 0.173])
  } else return false
  return true
}
