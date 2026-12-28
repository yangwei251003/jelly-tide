import type * as T from 'three'
import { pi, tau } from '../core/math'
import type { V } from './sculpt'
import { Kit, iron, hemp, brass, steel, canvas, lumber, burnt, sin, cos } from './field-kit'
import { coast } from './coast'
import { strandModel } from './strand'
import { expedition } from './provisions'
import { landmark } from './landmarks'

const cache = new Map<string, T.BufferGeometry>()
const oak = lumber[2],
  light = lumber[4]
function camp(m: Kit) {
  // A sloping ridge, two canvas panels with stitched hems, guy-lines and a roll mat.
  for (const k of [-1, 1]) {
    const z = 1.17 * k,
      y = k === 1 ? 2.25 : 1.73
    m.rod(oak, [0.02, -0.16, z], [0, y + 0.14, z], 0.072, 0.046)
    m.rod(hemp, [0, y - 0.041, z], [0, y + 0.025, z], 0.072)
    for (const u of [-1, 1]) {
      const p: V = [1.31 * u, 0.31 + 0.092 * k, z]
      const q: V = [1.67 * u, 0.05, 1.41 * k]
      m.rod('#765331', [q[0], -0.13, q[2]], [q[0], 0.245, q[2]], 0.039, 0.028)
      m.rod(hemp, p, q, 0.019)
      m.rod(hemp, [0, y, z], p, 0.023)
    }
  }
  m.rod(light, [0, 1.72, -1.26], [0, 2.26, 1.29], 0.054)
  for (const side of [-1, 1]) {
    const panel = (u: number, v: number): V => {
      const crest = 1.74 + v * 0.52
      const fold = sin(v * 26 + u * 13) * 0.022 + sin(v * 14 + u * 6) * 0.034
      return [
        side * (1.31 * u + fold * sin(pi * u)),
        crest * (1 - u) +
          (0.22 + v * 0.18) * u -
          0.118 * sin(v * pi) -
          0.157 * sin(u * pi) +
          fold * sin(pi * v),
        -1.18 + v * 2.36,
      ]
    }
    m.cloth(side === 1 ? '#777957' : '#8c8a60', 11, 17, panel)
    for (const v of [0.015, 0.43, 0.986])
      m.wire(
        '#aca27c',
        Array.from({ length: 7 }, (_, i) => panel(i / 6, v)),
        0.014,
      )
    m.wire(
      '#665f44',
      Array.from({ length: 9 }, (_, i) => panel(0.994, i / 8)),
      0.024,
    )
    m.cloth('#645e46', 4, 4, (u, v) => [1.297 * u * side, lerpEnd(u, v), -1.16])
    if (side === 1)
      m.cloth('#70694c', 8, 8, (u, v) => [
        1.295 * u,
        2.26 - u * 1.86 - (1 - u) * v * 1.13,
        1.161 + 0.091 * sin(pi * v) + 0.04 * cos(u * 8),
      ])
  }
  m.slab('#4a4538', [0, 0.031, 0], [2.36, 0.064, 2.24])
  m.block('#737353', [-0.4, 0.15, 0.05], [0.84, 0.21, 1.91], 0.077)
  m.rod('#9d885d', [-0.85, 0.337, -0.52], [-0.03, 0.337, -0.52], 0.178)
  for (const x of [-0.65, -0.24]) m.rod('#514535', [x, 0.337, -0.52], [x + 0.062, 0.337, -0.52], 0.186)
  m.box([0.74, 0.07, 0.82], 0.74, 0.492, 0.67, true)
  m.light([0.54, 0.59, 0.85], 0.141)
  m.flag([0, 2.39, 1.17], 0.4)
  function lerpEnd(u: number, v: number) {
    return 0.188 + (1 - u) * (1 - v) * 1.56
  }
}

function fire(m: Kit, level: number) {
  for (let i = 0; i < 11; i++) {
    const a = (i * tau) / 11
    m.stone([0.651 * sin(a), 0.126, 0.65 * cos(a)], [0.228, 0.181 + m.random() * 0.088, 0.19])
  }
  for (let j = 0; j < 7; j++) {
    const x = sin(j * 2.4),
      z = cos(j * 2.4)
    m.rod(
      j % 2 ? '#492e20' : '#69513c',
      [x * 0.56, 0.105, z * 0.56],
      [-x * 0.3, 0.185 + j * 0.032, -z * 0.3],
      0.113,
      0.09,
    )
    m.rod('#d4511f', [x * 0.35, 0.27, z * 0.35], [x * 0.15, 0.365, z * 0.13], 0.088, 0.036, 1.68)
  }
  for (let i = 0; i < 11; i++) {
    const x = sin(i * 2.4) * 0.27,
      z = cos(i * 2.4) * 0.27
    m.rod(
      i % 3 ? '#e1651b' : '#ffc259',
      [x, 0.304, z],
      [x * 0.52 + 0.09, 0.49 + 0.25 * m.random(), z * 0.51],
      0.094,
      0.009,
      1.7,
      5,
    )
  }
  if (level > 1) {
    for (let i = 0; i < 3; i++)
      m.rod(iron, [0.83 * sin(i * 2.1), 0, 0.83 * cos(i * 2.1)], [0, 1.625, 0], 0.041)
    m.rod(iron, [0, 0.97, 0], [0, 1.6, 0], 0.027)
    m.rod('#434440', [0, 0.742, 0], [0, 1, 0], 0.284, 0.376, 0.39, 15)
    m.rod('#262a26', [0, 0.98, 0], [0, 1.01, 0], 0.319, 0.321)
    m.ring(steel, [0, 1, 0], 0.36, 0.024, [pi / 2, 0, 0])
  }
}
function workbench(m: Kit, level: number) {
  for (const x of [-0.837, 0.837])
    for (const z of [-0.4, 0.4]) m.slab(oak, [x, 0.41, z], [0.149, 0.956, 0.134], [0, 0, -0.033 * x])
  for (let i = 0; i < 5; i++) {
    const z = (i - 2) * 0.235
    m.slab(lumber[i], [0.042 * sin(i * 4), 0.925, z], [2 + 0.052 * cos(i * 3), 0.12, 0.229])
    for (const x of [-0.82, 0.82]) m.rod(iron, [x, 0.98, z], [x, 0.997, z], 0.022)
  }
  m.slab('#694832', [0, 0.245, 0], [1.79, 0.082, 0.871])
  m.box([0.38, 0.286, 0], 0.731, 0.39, 0.593)
  m.rod('#886141', [-0.93, 0.73, 0.45], [0.93, 0.45, 0.45], 0.052)
  m.light([-0.737, 0.988, -0.25], 0.126)
  m.slab('#bdab80', [0, 1.003, 0.063], [0.838, 0.034, 0.61], [0, -0.18, 0])
  m.slab('#776547', [0.23, 1.039, 0.061], [0.53, 0.016, 0.046], [0, 0.31, 0])
  m.slab(iron, [0.52, 1.043, 0.34], [0.6, 0.039, 0.097], [0, 0.19, 0], 0.44)
  m.rod('#875a30', [0.31, 1.04, -0.42], [0.813, 1.04, 0.12], 0.037)
  m.slab(steel, [0.749, 1.06, 0.055], [0.333, 0.133, 0.114], [0, 0.6, 0], 0.77)
  m.ring(hemp, [-0.652, 1.039, 0.194], 0.182, 0.048, [pi / 2, 0, 0])
  for (const x of [-0.87, 0.87]) m.rod(oak, [x, 0.803, -0.515], [x, 1.662, -0.515], 0.055)
  for (const y of [1.22, 1.51]) m.slab(lumber[0], [0, y, -0.505], [1.953, 0.23, 0.113])
  for (const x of [-0.29, 0, 0.28]) {
    m.rod(lumber[4], [x, 1.096, -0.39], [x + 0.02, 1.585, -0.39], 0.035)
    m.slab(iron, [x, 1.5, -0.39], [0.195, 0.16, 0.092], [0, 0, 0.16], 0.46)
  }
  if (level > 1) {
    m.rod(iron, [0.796, 1.03, -0.139], [0.796, 1.53, -0.139], 0.055)
    m.ring(brass, [0.796, 1.6, -0.139], 0.189, 0.053)
    m.rod('#8bb5b0', [0.796, 1.6, -0.146], [0.796, 1.6, -0.124], 0.159, 0.159, 0.82, 15)
  }
}
function boat(m: Kit, level: number, ribs = false) {
  // Each strake narrows and rises toward the bow. Frames run from the keel
  // to the gunwale on both sides, keeping the interior hollow.
  const hull = (d: number, t: number, side: number): V => {
    const x = (0.119 + d * 0.76) * (0.818 + 0.182 * sin(t * pi)) * Math.max(0.001, 1 - t ** 4) ** 0.687
    return [side * x, 0.04 + 0.648 * d + 0.275 * (2 * t - 1) ** 2 + 0.264 * t ** 6, (t - 0.5) * 3.91]
  }
  for (const s of [-1, 1]) {
    if (!ribs)
      for (let i = 0; i < 6; i++) {
        const cut = level === 1 && i > 3 && s === 1 ? 0.84 : 1
        m.cloth(lumber[(i + 2) % 5], 14, 1, (u, v) => hull((i + v) / 6, u * cut, s))
        const pts = Array.from({ length: 16 }, (_, j) => hull((i + 1) / 6, (j / 15) * cut, s))
        m.wire(i === 5 ? '#ab8652' : burnt, pts, i === 5 ? 0.039 : 0.012)
      }
    for (let j = 0; j < 8; j++) {
      const t = 0.032 + j * 0.126,
        p = hull(0.996, t, s)
      if (ribs && j % 3 === 1) p[1] *= 0.62
      m.rod('#583e2d', [0, 0.057 + (t - 0.5) ** 2, p[2]], p, ribs ? 0.078 : 0.048, 0.049)
    }
  }
  m.slab(burnt, [0, 0.117, 0], [0.183, 0.206, 3.732])
  if (ribs) return
  for (let j = 0; j < 6; j++)
    m.slab(lumber[(j + 1) % 5], [0, 0.232, -1.284 + j * 0.46], [0.56, 0.058, 0.456])
  for (let j = 0; j < 3; j++)
    m.slab(
      lumber[1],
      [0, 0.524, -1.27 + j * 0.94],
      [1.18 - 0.068 * j, 0.112, 0.25],
      [0, j === 0 && level === 1 ? 0.21 : 0, 0],
    )
  m.slab(oak, [0, 0.54, -1.93], [1.282, 0.51, 0.105])
  m.rod(oak, [0, 0.327, 1.76], [0, 1.46, 1.988], 0.079, 0.065)
  if (level > 1) {
    m.rod(oak, [0, 0.22, 0.33], [0, 3.54, 0.28], 0.09, 0.051)
    m.rod(light, [0, 1.231, -1.53], [0, 1.101, 0.36], 0.051)
    for (const z of [-1.87, 1.88]) m.rod(hemp, [0, 3.34, 0.28], [0, 0.975, z], 0.014)
    if (level === 3) {
      m.cloth('#d9c79c', 11, 12, (u, v) => [
        0.39 * sin(u * pi) * sin(v * pi),
        1.22 + (1 - u) * 2.06 * v,
        -1.537 + 1.814 * (1 - u),
      ])
      m.flag([0, 3.46, 0.3], 0.61)
    }
  }
  m.rod('#9c7348', [-0.54, 0.734, -1.334], [-0.59, 0.81, 0.856], 0.038)
  m.slab(light, [-0.576, 0.802, 1.05], [0.204, 0.059, 0.698])
  m.ring(hemp, [0.28, 0.622, -0.359], 0.19, 0.041, [pi / 2, 0, 0])
}
function bridge(m: Kit, dock: boolean) {
  const width = dock ? 1.63 : 1.386,
    total = dock ? 3.07 : 5.06
  const n = dock ? 10 : 16
  for (const side of [-1, 1]) {
    const x = side * width * 0.451
    m.slab(burnt, [x, -0.136, 0], [0.149, 0.166, total])
    const knots: V[] = []
    for (let i = 0; i < 4; i++) {
      const z = (i / 3 - 0.5) * total * 0.913
      m.rod(oak, [x, dock ? -1.372 : -0.613, z], [x, 0.626, z], 0.081, 0.075)
      m.rod(hemp, [x, 0.424, z], [x, 0.53, z], 0.088)
      knots.push([x, 0.51, z])
      if (i < 3) knots.push([x * 0.98, 0.357, z + total * 0.152])
    }
    if (!dock) m.wire(hemp, knots, 0.031)
  }
  for (let i = 0; i < n; i++)
    m.slab(
      lumber[(i * 3) % 5],
      [0, -0.018 + 0.017 * sin(i * 2.1), ((i + 0.5 - n * 0.5) * total) / n],
      [width + 0.081 * cos(i * 2), 0.097, (total / n) * 0.93],
      [0, 0.016 * sin(i), 0],
    )
  if (dock) m.ring(hemp, [0.348, 0.101, 0.794], 0.199, 0.047, [pi / 2, 0, 0])
}

function facility(m: Kit, id: string, level: number) {
  if (id === 'chest') {
    m.box([0, 0.044, 0], 1.336, 0.81, 0.841, true)
    if (level === 2) m.box([0.22, 0.89, 0.041], 0.81, 0.411, 0.583, true)
  } else if (id === 'bed') {
    for (const x of [-0.51, 0.51])
      for (const z of [-0.93, 0.93]) m.rod(oak, [x, -0.136, z], [x, 0.556, z], 0.073)
    m.slab(lumber[2], [0, 0.278, 0], [1.14, 0.206, 1.98])
    m.block(canvas, [0, 0.476, 0], [1.06, 0.236, 1.88], 0.068)
    m.rod('#797b66', [-0.517, 0.661, -0.716], [0.517, 0.661, -0.716], 0.176)
    m.block(level === 2 ? '#85462f' : '#666044', [0, 0.654, 0.266], [1.15, 0.162, 1.351], 0.066)
    for (const z of [0.423, 0.551]) m.slab('#c6ae80', [0, 0.743, z], [1.104, 0.014, 0.045])
  } else if (id === 'dewpot') {
    for (const d of [-1, 1]) m.rod(oak, [d * 0.56, -0.08, 0], [d * 0.59, 1.48, 0], 0.052)
    m.ringWood([0, 0.022, 0], 0.355, 0.573)
    m.rod('#71948c', [0, 0.495, 0], [0, 0.547, 0], 0.337, 0.337)
    for (let j = 0; j < level; j++) {
      const y = 0.94 + j * 0.371
      m.cloth('#879262', 16, 4, (u, v) => [
        sin(u * tau) * v * 0.758,
        y + v * v * 0.43,
        cos(u * tau) * v * 0.725,
      ])
      m.ring(hemp, [0, y + 0.439, 0], 0.752, 0.029, [pi / 2, 0, 0])
    }
  } else if (id === 'planter') {
    for (let j = 0; j < level; j++) {
      const z = level === 1 ? 0 : j * 0.792 - 0.394
      m.box([0, 0.035, z], 1.246, 0.376, 0.776)
      m.slab(burnt, [0, 0.433, z], [1.12, 0.091, 0.66])
      for (let i = -1; i <= 1; i++) {
        const x = i * 0.352
        for (let a = 0; a < 6; a++)
          m.rod(
            '#69834b',
            [x, 0.479, z],
            [x + 0.156 * sin(a), 0.69 + 0.08 * cos(2 * a), z + 0.164 * cos(a)],
            0.038,
            0.062,
            0.21,
            4,
          )
      }
    }
  } else if (id === 'slip') {
    for (const x of [-1, 1]) {
      m.rod(oak, [x, -0.131, 0.889], [x, 1.661, 0.144], 0.108)
      m.rod(oak, [x, -0.131, -0.86], [x, 1.661, 0.144], 0.108)
      m.slab(lumber[3], [x * 0.762, 0.111, 0], [0.144, 0.143, 2])
    }
    m.rod(light, [-1.331, 1.68, 0.14], [1.331, 1.68, 0.14], 0.131)
    for (let k = 0; k < 5; k++)
      m.slab(lumber[k], [0, 0.22 + k * 0.142, 0], [2.34, 0.129, 0.76], [0, 0.052 * k, 0])
    m.ring(iron, [0, 1.37, 0.14], 0.18, 0.033)
  } else if (id === 'fence') {
    for (let j = 0; j < 7; j++) {
      const x = (j - 3) * 0.234,
        y = 0.92 + sin(j * 3.7) * 0.104
      m.rod(lumber[j % 5], [x, -0.22, 0.027 * sin(j)], [x, y, 0], 0.096)
      m.rod(light, [x, y, 0], [x, y + 0.151, 0], 0.098, 0.012)
    }
    m.slab(oak, [0, 0.35, 0.126], [1.72, 0.146, 0.115])
    m.slab(lumber[0], [0, 0.772, 0.126], [1.72, 0.146, 0.115])
  } else if (id === 'broken' || id === 'lift') {
    for (const side of [-1, 1]) {
      m.rod(
        lumber[side + 1],
        [side * 0.563, -1.7, 0.013],
        [side * 0.532, id === 'lift' ? 1.864 : 0.858, 0.031],
        0.118,
      )
      m.rod(hemp, [side * 0.54, 0.534, 0.026], [side * 0.54, 0.672, 0.026], 0.136)
      if (id === 'lift') m.ring(iron, [side * 0.53, 1.566, 0.162], 0.157, 0.042)
    }
    m.slab(oak, [0, 0.259, 0.034], [1.472, 0.145, 0.704])
    if (id === 'lift') m.slab(light, [0, 1.859, 0], [1.531, 0.157, 0.239])
    m.flag([-0.526, 0.84, 0.015], 0.516)
  } else if (id === 'bell') {
    m.rod(oak, [0, -0.221, 0], [0, 1.87, 0], 0.056)
    m.rod(light, [-0.34, 1.713, 0], [0.566, 1.747, 0], 0.049)
    m.rod(hemp, [0.356, 1.744, 0], [0.356, 1.417, 0], 0.015)
    const c = ['#ad8751', '#6d9997', '#bd5d3b'][level - 1]
    m.rod(c, [0.356, 0.915, 0], [0.356, 1.421, 0], 0.206, 0.093, 0.66, 12)
    m.ring(brass, [0.356, 0.919, 0], 0.201, 0.031, [pi / 2, 0, 0])
    m.rod(brass, [0.356, 0.761, 0], [0.356, 0.982, 0], 0.031)
    m.dot('#946133', [0.356, 0.76, 0], 0.071)
  } else if (id === 'arch') {
    for (const k of [-1, 1])
      for (let i = 0; i < 4; i++)
        m.stone([k * (1.16 - 0.036 * i), 0.326 + i * 0.655, 0], [0.46, 0.512, 0.456])
    m.stone([0, 2.816, 0], [1.727, 0.468, 0.586])
    if (level === 1)
      for (let j = 0; j < 5; j++)
        m.rod(lumber[j], [0.37 * j - 0.77, 0, -0.1], [0.37 * j - 0.69, 2.533, -0.1], 0.16)
    m.light([1.24, 1.387, 0.477], 0.157, level === 2)
  } else if (id === 'obelisk') {
    m.stone([0, 0.113, 0], [1.05, 0.4, 0.814])
    m.stone([0, 1.23, 0], [0.789, 1.48, 0.53], '#525750', 0.06, 1)
    m.slab('#987c52', [0.064, 1.472, 0.482], [0.725, 0.972, 0.096])
    for (let i = 0; i < 5; i++)
      m.slab('#444132', [0.023, 1.114 + i * 0.16, 0.542], [0.34 + 0.141 * sin(i + 1), 0.034, 0.023])
  } else if (id === 'signal') {
    for (let i = 0; i < 4; i++) {
      const a = (i * pi) / 2 + 0.785,
        x = sin(a),
        z = cos(a)
      m.rod(oak, [x, -0.31, z], [x * 0.53, 3.6, z * 0.53], 0.119, 0.085)
      m.rod(lumber[3], [x * 0.94, 0.155, z * 0.94], [0.55 * cos(a), 3.397, -0.55 * sin(a)], 0.065)
    }
    for (const y of [0.72, 2.13, 3.46]) m.slab(lumber[1], [0, y, 0], [1.62, 0.127, 1.626])
    m.rod(iron, [0, 3.5, 0], [0, 3.75, 0], 0.644)
    m.rod(
      level === 3 ? '#f7c479' : '#87a099',
      [0, 3.77, 0],
      [0, 4.526, 0],
      0.446,
      0.447,
      level === 3 ? 2.63 : 0.59,
      16,
    )
    m.rod('#803a27', [0, 4.539, 0], [0, 5.1, 0], 0.76, 0.12, 0.27, 14)
    if (level >= 2) m.ring(brass, [0, 4.103, 0], 0.74, 0.071, [pi / 2, 0, 0])
    m.flag([0, 5.34, 0])
  } else return false
  return true
}
function handTool(m: Kit, id: string) {
  if (id === 'bow') {
    m.wire(
      '#80562e',
      [
        [0.17, -0.718, 0],
        [0.036, -0.45, 0.164],
        [0, 0, 0.051],
        [0.034, 0.457, 0.166],
        [0.12, 0.712, 0],
      ],
      0.033,
    )
    m.rod(hemp, [0.17, -0.718, 0], [0.12, 0.712, 0], 0.006)
    m.rod(burnt, [0, -0.129, 0.06], [0, 0.127, 0.06], 0.038)
  } else if (id === 'axe' || id === 'spear' || id === 'pick') {
    const len = id === 'spear' ? 1.432 : 0.561
    m.rod('#876541', [0, -len * 0.46, 0], [0, len, 0], 0.036, 0.027, 0.15, 9)
    m.rod(burnt, [0, -0.097, 0], [0, 0.122, 0], 0.041)
    m.rod(hemp, [0, len - 0.153, 0], [0, len - 0.059, 0], 0.038)
    if (id === 'spear') m.rod(steel, [0, len - 0.056, 0], [0, len + 0.231, 0], 0.078, 0.002, 0.74, 5)
    else if (id === 'axe') {
      m.slab(iron, [0, len - 0.057, 0.087], [0.084, 0.142, 0.348])
      m.slab(steel, [0, len - 0.057, 0.251], [0.063, 0.198, 0.054])
    } else
      m.wire(
        iron,
        [
          [0, len - 0.144, -0.314],
          [0, len, 0.011],
          [0, len - 0.137, 0.384],
        ],
        0.04,
      )
  } else return false
  return true
}
const seedOf = (id: string) => 171341 + id.split('').reduce((a, c) => a * 7 + c.charCodeAt(0), 4)
const distantKinds = new Set([
  'palm',
  'cedar',
  'pine',
  'sap',
  'ashTree',
  'flowers',
  'berry',
  'herb',
  'reed',
  'root',
  'rock',
  'stone',
  'ore',
  'ice',
  'crystal',
])
const distantCache = new WeakMap<T.BufferGeometry, T.BufferGeometry>()
export function distantAsset(id: string, full: T.BufferGeometry) {
  if (
    !distantKinds.has(id) &&
    ![
      'musselBed',
      'pearlBed',
      'shrimpGrass',
      'urchinBed',
      'tidePool',
      'deepShoal',
      'seaGarden',
      'cane',
      'bulrush',
      'millet',
      'limeTree',
      'hazel',
      'logcap',
    ].includes(id)
  )
    return full
  const cached = distantCache.get(full)
  if (cached) return cached
  const m = new Kit(seedOf(id), true)
  if (!coast(m, id) && !expedition(m, id)) return full
  const g = m.complete()
  // Bounding volumes must still enclose the detailed version for picking.
  g.boundingSphere!.union(full.boundingSphere!)
  distantCache.set(full, g)
  return g
}
export function asset(id: string, level = 1) {
  const key = id + level,
    old = cache.get(key)
  if (old) return old
  const m = new Kit(seedOf(id), id === 'detail-horns' || id === 'detail-fan')
  if (id === 'hut') camp(m)
  else if (id === 'fire') fire(m, level)
  else if (id === 'bench') workbench(m, level)
  else if (id === 'boat' || id === 'skeleton') boat(m, level, id === 'skeleton')
  else if (id === 'dock' || id === 'bridge') bridge(m, id === 'dock')
  else if (
    !expedition(m, id) &&
    !strandModel(m, id) &&
    !coast(m, id) &&
    !facility(m, id, level) &&
    !landmark(m, id) &&
    !handTool(m, id)
  )
    throw new Error(`未注册模型 ${id}`)
  const geo = m.complete()
  cache.set(key, geo)
  return geo
}
