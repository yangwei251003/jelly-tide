import * as T from 'three'
import { pi, clamp, smooth } from '../core/math'
import { type Species, bird, serpentine, lizard } from '../data/fauna'
import { Kit, sin, cos, tint } from './field-kit'
import type { V } from './sculpt'

const ink = '#28211b',
  cream = '#e4cf9b',
  bone = '#eee4ca',
  gold = '#e4a024',
  russet = '#944623'
const origin: V = [0, 0, 0]
const flank = [-1, 1]
// Bind each field sketch to one indexed mesh. Long limbs have a proximal
// pivot, wings fold at the shoulder, and the tail carries a travelling bend.
class Animal extends Kit {
  private muscles: number[] = []
  pivot(tag: number, at: V, make: () => void) {
    const start = this.xyz.length / 3
    make()
    while (this.muscles.length < start * 4) this.muscles.push(0)
    for (let i = start; i < this.xyz.length / 3; i++) this.muscles.push(...at, tag)
  }
  override complete() {
    const geo = super.complete()
    while (this.muscles.length < geo.attributes.position.count * 4) this.muscles.push(0)
    geo.setAttribute('joint', new T.Float32BufferAttribute(this.muscles, 4))
    return geo
  }
  mass(c: string, p: V, r: V, turn: V = origin, n = 10) {
    this.bean(c, p, r, turn, 0.106, 0.04, 0.956, n)
  }
  eye(s: number, x: number, y: number, z: number, r: number, col = gold) {
    this.mass(ink, [s * x, y, z], [r * 0.79, r, r], origin, 7)
    this.mass(
      col,
      [s * (x + 0.24 * r), y + 0.12 * r, z + 0.38 * r],
      [0.66 * r, 0.65 * r, 0.64 * r],
      origin,
      7,
    )
    this.mass(
      '#151516',
      [s * (x + 0.43 * r), y + 0.17 * r, z + 0.8 * r],
      [r * 0.29, r * 0.46, r * 0.36],
      origin,
      7,
    )
    this.dot('#fcf5e4', [s * (x + 0.39 * r), y + 0.36 * r, z + 1.133 * r], 0.121 * r)
  }
}

// Simultaneous diagonal pairs support the trunk in a trot.
function legs(
  m: Animal,
  fur: string,
  base: string,
  hip: number,
  w: number,
  len: number,
  r: number,
  hooves = false,
) {
  for (const s of flank)
    for (const f of flank) {
      const x = w * s,
        z = f * len
      m.pivot(s * f, [x, hip, z], () => {
        const joint: V = [x * 1.12, hip * 0.58, z + (f < 0 ? 0.132 : -0.062)]
        const hock: V = [x * 1.1, hip * 0.267, z - (f < 0 ? 0.112 : 0.017)]
        m.rod(fur, [x, hip, z], joint, r * 1.134, r * 0.632, 0.125, 9)
        m.mass(fur, [x, hip * 0.837, z], [r * 1.16, r * 1.67, r * 1.243], [0.12, 0, -s * 0.083])
        m.rod(fur, joint, hock, r * 0.7, r * 0.442, 0.15, 8)
        m.rod(base, hock, [x * 1.115, 0.089, z + 0.027], r * 0.47, r * 0.448, 0.12, 7)
        m.mass(hooves ? ink : base, [x * 1.105, 0.073, z + 0.065], [r * 0.696, 0.075, r * 0.871], origin, 8)
        if (!hooves)
          for (let k = -1; k < 2; k++)
            m.rod(
              tint(base, 0.69),
              [x * 1.1 + k * r * 0.33, 0.063, z + r * 0.85],
              [x * 1.1 + k * r * 0.33, 0.034, z + r * 1.41],
              0.023,
              0.012,
            )
      })
    }
}
// Dye follows the fur. The shoulder and the flank share a single coat
// coordinate field, so the markings cannot float above the silhouette.
function pattern(m: Animal, id: Species, start: number, height: number) {
  for (let i = start; i < m.xyz.length; i += 3) {
    const x = m.xyz[i],
      y = m.xyz[i + 1] - height,
      z = m.xyz[i + 2]
    const f = 0.88 + 0.182 * m.random()
    let tone = f
    if (id === 'tiger') {
      const wave = 0.61 * sin(y * 8 + z * 5) + 0.329 * sin(z * 23 + y * 7) + 0.571 * x
      const stripe = cos(z * 44 + wave * 3.36 + y * 5 + x * 6)
      const twin = sin(z * 29 + y * 7 - x * 0.45)
      const band = smooth(0.038, 0.103, y + 0.112 + 0.09 * twin)
      const blade = smooth(0.342 - 0.347 * y, 0.86, stripe + 0.17 * twin)
      tone *= 1 - 0.94 * band * blade
    } else if (id === 'snowcat' || id === 'lynx') {
      const u = z * 7.4 + 0.206 * sin(y * 19 + x * 11)
      const v = Math.atan2(x, y) * 1.93 + 0.18 * sin(z * 16 + x * 7)
      const size = Math.hypot(u - Math.round(u), v - Math.round(v))
      const rim = 1 - smooth(0.055, 0.194, Math.abs(size - 0.268))
      tone *= 1 - 0.842 * rim * smooth(-0.23, -0.055, y) * (0.63 + 0.37 * m.random())
    }
    const shine = 0.74 + 0.33 * smooth(-0.27, 0.31, y)
    for (let j = 0; j < 3; j++) m.colors[i + j] = clamp(m.colors[i + j] * tone * shine, 0, 1)
  }
}
function furred(m: Animal, id: Species) {
  const cat = ['tiger', 'lynx', 'snowcat'].includes(id)
  const long = id === 'mongoose',
    tiny = id === 'rat' || long
  const dog = id === 'wolf' || id === 'jackal'
  const bear = id === 'bear',
    ram = id === 'ram',
    mask = id === 'badger'
  const fur: Record<string, string> = {
    tiger: '#ce7226',
    lynx: '#bb8753',
    snowcat: '#b5b5ae',
    ram: '#887967',
    bear: '#623c2a',
    wolf: '#756d61',
    jackal: '#a26e3d',
    badger: '#706b64',
    mongoose: '#937352',
    rat: '#654e3b',
  }
  const coat = fur[id],
    chest = bear ? '#966342' : tiny ? '#b49376' : mask ? bone : cream
  const height = long ? 0.412 : tiny ? 0.329 : mask ? 0.432 : bear ? 0.775 : cat ? 0.741 : 0.679
  const waist = long ? 0.181 : tiny ? 0.236 : bear ? 0.391 : mask ? 0.326 : dog ? 0.243 : 0.281
  const length = long ? 0.636 : tiny ? 0.52 : bear ? 0.613 : 0.599
  const lift =
    height + (long ? 0.284 : tiny ? 0.083 : mask ? 0.137 : ram ? 0.445 : bear ? 0.277 : dog ? 0.271 : 0.223)
  const headLen = long ? 0.726 : tiny ? 0.669 : bear ? 0.759 : ram ? 0.584 : 0.737
  const snout = cat ? 0.141 : bear ? 0.216 : dog ? 0.314 : ram ? 0.204 : tiny ? 0.157 : 0.232
  const skull = long ? 0.152 : bear ? 0.283 : cat ? 0.249 : tiny ? 0.166 : 0.215
  const faceZ = headLen + skull * 0.51
  const dark = tint(coat, 0.39)
  const start = m.xyz.length
  m.mass(coat, [0, height, -0.052], [waist, waist * 1.048, length + 0.084], [0.061, 0, 0], cat ? 64 : 14)
  m.mass(chest, [0, height - waist * 0.508, -0.012], [waist * 0.885, waist * 0.636, length * 0.871])
  m.mass(
    coat,
    [0, height + 0.091, 0.326],
    [waist * 1.02, waist * 1.18, waist * 1.19],
    [-0.241, 0, 0],
    cat ? 47 : 13,
  )
  pattern(m, id, start, height)
  legs(
    m,
    coat,
    ram ? dark : cat ? chest : mask ? ink : dark,
    height,
    waist * 0.719,
    0.367,
    tiny ? 0.099 : bear ? 0.181 : 0.127,
    ram,
  )
  m.rod(coat, [0, height, 0.328], [0, lift - 0.015, headLen], waist * 0.966, skull * 0.918, 0.127, 11)
  m.mass(chest, [0, lift - 0.152, headLen - 0.077], [0.849 * skull, 0.847 * skull, skull], [0.072, 0, 0])
  m.pivot(4, [0, lift - 0.118, headLen - 0.14], () => {
    m.mass(coat, [0, lift, headLen], [skull, skull, skull], origin, 14)
    const muzzleY = lift - (ram ? 0.151 : 0.061)
    const tip = faceZ + snout
    m.rod(
      bear ? '#98683b' : coat,
      [0, lift, faceZ - 0.053],
      [0, muzzleY, tip],
      skull * 0.81,
      skull * 0.42,
      0.13,
      9,
    )
    m.mass(chest, [0, muzzleY - 0.071, tip - 0.071], [skull * 0.532, skull * 0.288, skull * 0.549])
    m.mass(tiny ? '#9c544b' : ink, [0, muzzleY + 0.027, tip + 0.019], [skull * 0.361, 0.046, 0.047])
    for (const s of flank) {
      const x = s * skull * 0.709
      if (ram) {
        const horn: V[] = []
        for (let k = 0; k <= 16; k++) {
          const a = (k / 16) * pi * 1.63,
            r = 0.311 - 0.0097 * k
          horn.push([s * (0.153 + k * 0.016), lift + 0.068 + r * sin(a), headLen - 0.091 + r * cos(a)])
        }
        for (let i = 1; i < horn.length; i++) {
          m.rod(
            i % 3 === 1 ? '#92734e' : '#c7a675',
            horn[i - 1],
            horn[i],
            0.122 - 0.006 * i,
            0.112 - 0.006 * i,
            0.168,
            8,
          )
        }
      } else if (tiny || bear || mask || id === 'tiger' || id === 'snowcat') {
        const r = long ? 0.046 : tiny ? 0.089 : bear ? 0.103 : 0.082
        m.mass(dark, [x, lift + skull * 0.776, headLen - 0.083], [r, r * 1.12, r * 0.45], [0, s * 0.41, 0])
        m.mass(
          id === 'rat' ? '#be786c' : chest,
          [x * 1.03, lift + skull * 0.78, headLen - 0.05],
          [r * 0.701, r * 0.67, r * 0.32],
          [0, s * 0.418, 0],
        )
      } else {
        const a: V = [x, lift + skull * 0.55, headLen - 0.085]
        const b: V = [x * 1.26, lift + skull * 1.77, headLen - 0.164]
        m.rod(coat, a, b, 0.105, 0.016, 0.11, 5)
        m.rod(dark, [x, lift + skull * 0.74, headLen - 0.03], b, 0.058, 0.011, 0.11, 5)
        if (id === 'lynx') m.rod(ink, b, [x * 1.31, b[1] + 0.122, b[2] - 0.022], 0.029, 0.006)
      }
      if (mask)
        m.mass(ink, [x * 0.812, lift + 0.047, faceZ + 0.012], [0.066, 0.076, 0.129], [0.344, 0, -s * 0.517])
      if (mask || long)
        m.rod(
          bone,
          [s * 0.042, lift + skull * 0.913, headLen - 0.022],
          [s * 0.057, lift + 0.061, faceZ + 0.097],
          0.034,
          0.029,
        )
      if (cat || dog) {
        m.mass(chest, [x * 0.994, lift - 0.055, faceZ], [skull * 0.374, 0.089, 0.101], [0, s * 0.27, 0])
        m.rod(dark, [x * 1.173, lift + 0.102, faceZ], [x * 0.51, lift + 0.065, faceZ + 0.085], 0.023, 0.018)
      }
      m.eye(
        s,
        (mask ? 0.695 : 0.62) * skull,
        lift + 0.033,
        faceZ + skull * (mask ? 0.569 : 0.315),
        tiny ? 0.032 : 0.047,
        cat ? '#ffa21b' : '#c7903c',
      )
      if (cat) {
        m.mass(chest, [x * 0.412, muzzleY - 0.024, tip - 0.016], [0.085, 0.068, 0.061])
        m.rod(
          bone,
          [x * 0.437, muzzleY - 0.042, tip + 0.01],
          [x * 0.456, muzzleY - 0.15, tip + 0.021],
          0.017,
          0.002,
        )
        for (let j = 1; j < 4; j++)
          m.rod(
            bone,
            [x * 0.6, muzzleY - 0.014 * j, tip],
            [x * 1.767, muzzleY - 0.046 * j, tip + 0.028 * j],
            0.006,
            0.002,
            0.129,
            4,
          )
        for (let k = 0; k < 2; k++)
          m.rod(
            ink,
            [x * (0.19 + k * 0.215), lift + skull * 0.958, headLen],
            [x * (0.17 + k * 0.212), lift + skull * 0.56, faceZ + 0.065],
            0.019,
            0.009,
          )
      }
    }
  })
  if (id === 'wolf' || id === 'badger' || id === 'jackal')
    m.mass(dark, [0, height + 0.238, -0.044], [waist * 0.614, 0.109, 0.494], [-0.113, 0, 0])
  if (id === 'ram' || bear) {
    m.mass(chest, [0, height + 0.034, -0.671], [0.085, 0.134, 0.099])
    return
  }
  m.pivot(3, [0, height, -0.527], () => {
    const L = id === 'lynx' || mask ? 0.326 : id === 'rat' ? 0.879 : long ? 0.995 : cat ? 0.927 : 0.725
    let a: V = [0, height + 0.036, -0.514]
    for (let i = 1; i <= 17; i++) {
      const u = i / 17,
        b: V = [
          sin(u * 4.27) * 0.17,
          height + 0.056 - (long ? 0.22 : 0.356) * sin(u * 2.407) + u * u * (tiny ? 0.246 : 0.048),
          -0.514 - u * L,
        ]
      const thickness = (u: number) =>
        id === 'rat'
          ? 0.039 - 0.031 * u
          : dog || id === 'mongoose'
            ? 0.041 + 0.089 * sin(pi * u)
            : 0.067 - 0.026 * u
      const color = id === 'rat' ? '#ae7263' : cat ? (i % 4 < 2 ? ink : coat) : i > 13 ? dark : coat
      m.rod(color, a, b, thickness((i - 1) / 17), thickness(u), 0.15, 7)
      a = b
    }
  })
}

function birdOfPrey(m: Animal, id: Species) {
  const bat = id === 'bat',
    gull = id === 'tern',
    owl = id === 'owl',
    eagle = id === 'eagle'
  const mask = bat ? '#302733' : owl ? '#e6dec8' : eagle ? bone : gull ? '#eff1dc' : '#9c522c'
  const back = bat ? '#482d3b' : owl ? '#d7cdaa' : eagle ? '#623421' : gull ? '#a1b7be' : '#774537'
  const edge = bat ? '#211e25' : owl ? '#716a59' : gull ? '#373f4b' : '#362c24'
  m.mass(back, [0, 0.312, -0.018], [0.219, 0.221, 0.423], [0.052, 0, 0], 13)
  m.mass(owl || gull ? bone : bat ? '#614243' : '#c47747', [0, 0.242, 0.051], [0.176, 0.177, 0.281])
  m.pivot(4, [0, 0.271, 0.209], () => {
    m.mass(mask, [0, 0.439, 0.287], owl ? [0.284, 0.249, 0.231] : [0.188, 0.189, 0.195], origin, 14)
    for (const s of flank) {
      if (owl) {
        // A pair of facial discs and a peaked brow stay legible at 48 px.
        m.mass('#78603d', [s * 0.132, 0.47, 0.445], [0.136, 0.162, 0.084], [0.042, 0, s * 0.08], 12)
        m.mass('#f7edd2', [s * 0.117, 0.46, 0.474], [0.115, 0.133, 0.071], origin, 12)
        m.rod(edge, [s * 0.035, 0.548, 0.528], [s * 0.219, 0.61, 0.487], 0.044, 0.024, 0.16, 7)
        m.rod(edge, [s * 0.144, 0.589, 0.324], [s * 0.269, 0.766, 0.251], 0.079, 0.008, 0.13, 7)
        m.rod('#bead82', [s * 0.131, 0.57, 0.397], [s * 0.256, 0.724, 0.309], 0.06, 0.011, 0.12, 6)
      }
      if (gull) {
        m.mass('#203444', [s * 0.071, 0.517, 0.263], [0.119, 0.127, 0.224], [-0.077, 0, 0], 10)
        m.rod('#203444', [s * 0.108, 0.465, 0.393], [s * 0.116, 0.465, 0.457], 0.054, 0.03, 0.11, 5)
      }
      if (bat) m.rod(back, [s * 0.129, 0.517, 0.275], [s * 0.178, 0.844, 0.212], 0.087, 0.013)
      m.eye(s, owl ? 0.109 : 0.103, 0.464, owl ? 0.533 : 0.439, owl ? 0.077 : 0.043)
    }
    if (!bat) {
      const tip: V = [0, 0.411, gull ? 0.796 : owl ? 0.606 : 0.667]
      m.rod(
        owl ? ink : gull ? '#ca6233' : gold,
        [0, 0.414, 0.426],
        tip,
        gull ? 0.057 : 0.083,
        0.016,
        0.288,
        7,
      )
      if (!gull) m.rod(owl ? ink : gold, tip, [0, 0.343, tip[2] - 0.018], 0.029, 0.003)
    } else m.mass('#b78472', [0, 0.397, 0.464], [0.061, 0.046, 0.06])
  })
  if (!bat)
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.136
      m.rod(
        i % 2 ? back : mask,
        [0, 0.337, -0.241],
        [sin(a) * 0.633, 0.335, gull ? -0.591 - 0.47 * Math.abs(i / 3) : -0.832 + 0.113 * Math.abs(i / 3)],
        0.036,
        0.075,
        0.121,
        5,
      )
    }
  for (const s of flank) {
    m.pivot(2 * s, [s * 0.179, 0.374, 0], () => {
      if (bat) {
        const joints: V[] = [
          [0.116 * s, 0.36, 0.226],
          [0.513 * s, 0.673, 0.252],
          [0.956 * s, 0.57, 0.1],
          [1.24 * s, 0.533, -0.107],
        ]
        for (let j = 1; j < joints.length; j++) m.rod(edge, joints[j - 1], joints[j], 0.031, 0.021)
        for (let j = 0; j < 4; j++) {
          const a = j * 0.284,
            b = a + 0.284,
            tipX = (t: number) => s * (1.24 - t)
          const tail = (t: number) => -0.129 - 0.264 * sin(pi * t * 0.94)
          m.cloth(j % 2 ? back : '#633848', 6, 3, (u, v) => {
            const t = a + (b - a) * u
            return [
              tipX(t) * v + 0.521 * s * (1 - v),
              0.541 + 0.124 * (1 - v) - 0.128 * sin(pi * v) - 0.056 * u,
              0.254 * (1 - v) + v * (tail(t) + 0.107 * sin(u * pi)),
            ]
          })
          m.rod(edge, joints[1], [tipX(b), 0.483, tail(b)], 0.024, 0.012)
        }
      } else if (gull) {
        // The coastal bird has a pale elbow, narrow wrist and swept dark
        // primaries. Its elbow crests while the wingtip drops to the sea.
        const wing = (u: number, v: number, outer = false): V => {
          const z = 0.172 + 0.137 * sin(u * pi) - 0.57 * u ** 3
          const depth = 0.478 * (1 - u ** 2) + 0.034
          return [
            s * (0.105 + 1.31 * u),
            0.366 +
              0.41 * sin(pi * u * 0.949) -
              0.125 * u -
              0.062 * v +
              0.029 * sin(v * pi) +
              (outer ? 0.007 : 0),
            z - v * depth,
          ]
        }
        m.cloth(back, 12, 6, (u, v) => wing(u, v), 0.11)
        m.cloth(bone, 10, 3, (u, v) => wing(u * 0.75, 0.126 * v, true))
        for (let i = 0; i < 12; i++) {
          const q = i / 12
          m.cloth(
            i > 7 ? edge : i % 2 ? '#bacbd0' : '#e8eeeb',
            4,
            5,
            (u, v) => {
              const k = q + u * 0.108,
                tip = 0.114 * v * v * (0.97 - q)
              const [x, y, z] = wing(k, 0.49 + 0.55 * v, true)
              return [
                x + s * (1.06 - k) * v * 0.229,
                y + 0.017 * sin(u * pi),
                z - tip - 0.032 * v * sin(pi * u),
              ]
            },
            0.15,
          )
        }
      } else if (owl) {
        const cover = (u: number, v: number): V => {
          const h = 0.279 + 0.282 * sin(pi * u * 0.86) - 0.111 * u
          const breadth = 0.737 * Math.sqrt(1 - u * u * 0.986)
          return [s * (0.114 + u * 1.058), h + 0.079 * sin(v * pi), 0.3 - 0.153 * u * u - breadth * v]
        }
        m.cloth('#a88858', 13, 6, (u, v) => cover(u, v))
        // Wide, softly serrated and barred flight feathers with light tips.
        for (let i = 0; i < 15; i++) {
          const q = i / 15
          const plumage = (u: number, v: number): V => {
            const a = (q + 0.09 * u) * 0.98
            const [x, y, z] = cover(a, 0.19 + 0.81 * v)
            return [
              x + s * 0.18 * v * a,
              y + 0.054 + 0.04 * sin(u * pi) - 0.117 * v * v,
              z - 0.168 * v * (1.13 - q) - 0.055 * v * sin(u * pi),
            ]
          }
          m.cloth(i % 3 ? bone : '#f7eac5', 3, 5, plumage, 0.12)
          for (let j = 0; j < 2; j++)
            m.cloth(j === 0 ? '#a28b65' : '#604933', 2, 1, (u, v) => {
              const [x, y, z] = plumage(u, 0.36 + j * 0.357 + 0.1 * v)
              return [x, y + 0.011, z]
            })
        }
      } else {
        const span = eagle ? 1.494 : 1.084
        m.cloth(back, 13, 4, (u, v) => [
          s * (0.109 + span * 0.788 * u),
          0.37 + 0.129 * sin(pi * u * 0.85) - 0.044 * v,
          0.229 - 0.531 * v - u * 0.053,
        ])
        for (let i = 0; i < 13; i++) {
          const u = i / 12
          const length = (0.63 + 0.38 * u) * span
          const f = i < 7 ? (i % 2 === 1 ? mask : back) : i % 2 === 0 ? edge : tint(edge, 1.58)
          m.cloth(
            f,
            3,
            3,
            (v, t) => {
              const hand = 0.131 + (length - 0.131) * t
              const w = (0.67 * sin(pi * t) + 0.38) * (v - 0.5) * 0.166
              return [
                s * (hand + w),
                0.363 + 0.11 * sin(pi * t * 0.85) + 0.04 * cos(v * pi) + u * 0.094,
                0.139 - t * (0.86 - 0.749 * u) - w * 0.806,
              ]
            },
            0.16,
          )
        }
        if (!gull)
          for (let i = 0; i < 6; i++) {
            const q = i / 6
            m.rod(
              mask,
              [s * (0.26 + 0.77 * q), 0.444, 0.152],
              [s * (0.42 + 0.75 * q), 0.488, -0.279],
              0.043,
              0.013,
              0.095,
              4,
            )
          }
      }
    })
    m.rod(gold, [s * 0.089, 0.218, 0.022], [s * 0.119, 0.018, 0.097], 0.024, 0.019)
    for (const x of [-1, 1])
      m.rod(ink, [s * 0.119, 0.018, 0.097], [s * 0.119 + 0.062 * x, -0.023, 0.244], 0.021, 0.006)
  }
}

function snake(m: Animal, id: Species) {
  const banded = id === 'krait',
    base = banded ? '#244150' : '#628245'
  // A continuous taper from tail to a coiled neck.
  const path = new T.CatmullRomCurve3(
    [
      [-0.53, 0.032, -1.04],
      [-0.44, 0.051, -0.56],
      [0.224, 0.102, -0.606],
      [0.523, 0.114, -0.284],
      [0.319, 0.13, 0.004],
      [-0.461, 0.122, 0.075],
      [-0.48, 0.169, -0.23],
      [-0.202, 0.276, -0.31],
      [0.097, 0.35, 0.003],
      [0.078, 0.346, 0.318],
      [-0.164, 0.512, 0.193],
      [-0.042, 0.66, 0.186],
      [0.012, 0.754, 0.438],
    ].map(([x, y, z]) => new T.Vector3(x, y, z)),
  )
  const radius = (u: number) => 0.018 + 0.129 * sin(pi * u * 0.98) ** 0.719 + 0.043 * u ** 6
  const points = path.getPoints(49)
  m.pivot(5, origin, () => {
    for (let i = 1; i < points.length; i++) {
      const c = banded ? (i % 6 < 3 ? base : '#dfd8b2') : i % 4 ? base : '#344428'
      const a = points[i - 1].toArray() as V,
        b = points[i].toArray() as V,
        r = radius(i / 49)
      m.rod(c, a, b, radius((i - 1) / 49), r, 0.41, 9)
      m.mass(c, b, [r, r, r], origin, 7)
      if (!banded && i % 2 === 0)
        m.rod(
          '#c8b84c',
          [a[0] + r * 0.57, a[1] + r * 0.81, a[2]],
          [b[0] - r * 0.49, b[1] + r * 0.82, b[2]],
          0.019,
          0.013,
          0.38,
          4,
        )
    }
    m.mass(base, [0, 0.756, 0.514], [0.165, 0.116, 0.213], origin, 12)
    m.mass(bone, [0, 0.728, 0.575], [0.151, 0.062, 0.197])
    m.rod('#a43325', [0, 0.729, 0.722], [0, 0.706, 0.893], 0.013, 0.008)
    for (const side of flank) {
      m.rod('#a43325', [0, 0.706, 0.893], [0.035 * side, 0.717, 0.958], 0.011, 0.003)
      m.eye(side, 0.124, 0.791, 0.581, 0.035)
      m.rod(bone, [0.097 * side, 0.739, 0.688], [0.094 * side, 0.615, 0.728], 0.019, 0.002)
    }
  })
}
function armored(m: Animal, id: Species) {
  const croc = id === 'croc',
    hide = croc ? '#475435' : '#8e724b',
    base = croc ? '#b09763' : '#dcc694'
  const nose = croc ? 1.244 : 1.011
  m.mass(hide, [0, 0.312, 0], [0.345, 0.229, 0.718], origin, 14)
  m.mass(base, [0, 0.202, 0.056], [0.316, 0.144, 0.645])
  for (let j = -4; j <= 4; j++)
    for (let k = -1; k < 2; k++) {
      const z = j * 0.132
      m.stone(
        [k * 0.123, 0.517 - 0.071 * z * z - 0.057 * k * k, z],
        [0.067, 0.071, 0.117],
        j % 2 ? tint(hide, 1.28) : hide,
        0.013,
      )
    }
  legs(m, hide, tint(hide, 0.67), 0.297, 0.345, 0.386, 0.093)
  m.pivot(4, [0, 0.331, 0.433], () => {
    m.mass(hide, [0, 0.366, 0.578], [0.251, 0.168, 0.266])
    m.mass(base, [0, 0.248, (nose + 0.524) * 0.5], [0.19, 0.072, (nose - 0.485) * 0.547])
    m.mass(hide, [0, 0.341, (nose + 0.552) * 0.5], [0.204, 0.101, (nose - 0.431) * 0.549])
    for (const s of flank) {
      m.eye(s, 0.151, 0.464, 0.731, 0.041)
      m.dot(ink, [0.068 * s, 0.421, nose - 0.043], 0.021)
      for (let i = 0; i < (croc ? 7 : 3); i++) {
        const z = 0.724 + i * 0.072
        const a = (z - (nose + 0.524) * 0.5) / ((nose - 0.431) * 0.55)
        const x = 0.191 * Math.sqrt(Math.max(0.017, 1 - a * a)) * s
        m.rod(cream, [x, 0.318, z], [x, 0.207 + (i % 2) * 0.023, z + 0.018], 0.029, 0.002)
      }
    }
  })
  m.pivot(3, [0, 0.294, -0.371], () => {
    let last: V = [0, 0.313, -0.427]
    for (let i = 1; i <= 16; i++) {
      const c = i / 16
      const p: V = [0.437 * sin(pi * c * 0.96), 0.087 + 0.233 * (1 - c) ** 2, -0.427 - c * 1.034]
      m.rod(
        i % 2 ? hide : tint(hide, 0.81),
        last,
        p,
        0.26 * (1 - c) + 0.031,
        0.26 * (1 - c) + 0.018,
        0.33,
        9,
      )
      last = p
    }
  })
}

function scorpion(m: Animal) {
  const hue = '#753422'
  for (let i = 0; i < 6; i++)
    m.mass(i % 2 ? hue : russet, [0, 0.228, 0.335 - i * 0.14], [0.263 - 0.016 * i, 0.171, 0.127])
  for (const s of flank) {
    m.eye(s, 0.08, 0.34, 0.4, 0.041)
    for (let i = 0; i < 4; i++) {
      const z = 0.306 - i * 0.152
      m.pivot(s * (i % 2 ? 1 : -1), [s * 0.205, 0.184, z], () => {
        const knee: V = [s * (0.411 + 0.026 * i), 0.294, z]
        m.rod(hue, [s * 0.174, 0.19, z], knee, 0.048, 0.042)
        m.rod(russet, knee, [s * 0.566, 0.018, z * 1.655], 0.043, 0.017)
      })
    }
    m.rod(hue, [s * 0.177, 0.254, 0.296], [s * 0.453, 0.302, 0.534], 0.059, 0.067)
    m.mass('#ac4523', [s * 0.513, 0.336, 0.691], [0.151, 0.135, 0.243], [0, -0.15 * s, 0])
    for (const f of flank)
      m.rod(hue, [s * 0.518 + 0.069 * f, 0.342, 0.793], [s * 0.45 + 0.14 * f, 0.417, 1.112], 0.077, 0.009)
  }
  m.pivot(6, [0, 0.263, -0.376], () => {
    let last: V = [0, 0.213, -0.349]
    for (let i = 0; i <= 12; i++) {
      const a = i * 0.286
      const p: V = [0.094 * sin(a), 0.643 - 0.454 * cos(a), -0.319 - 0.46 * sin(a)]
      m.rod(i % 2 ? hue : russet, last, p, 0.092, 0.086)
      last = p
    }
    m.mass('#bf4221', last, [0.143, 0.166, 0.138])
    m.rod(ink, last, [0.013, 0.949, 0.117], 0.097, 0.002)
  })
}
export function wildModel(id: Species) {
  const m = new Animal()
  if (serpentine(id)) snake(m, id)
  else if (lizard(id)) armored(m, id)
  else if (bird(id)) birdOfPrey(m, id)
  else if (id === 'scorpion') scorpion(m)
  else furred(m, id)
  return m.complete()
}
