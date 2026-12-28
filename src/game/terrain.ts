import { tides, type Difficulty } from '../data/journey'
import { clamp, lerp, smooth, round3 } from '../core/math'
export const N = 97,
  half = (N - 1) / 2,
  spacing = 0.6,
  extent = half * spacing
export const soils = [
  '滩沙',
  '草甸',
  '蒿草',
  '板岩',
  '赤土',
  '松苔',
  '盐壳',
  '积雪',
  '玄武岩',
  '土径',
  '湿泥',
  '砂砾',
] as const
export type Ground = { height: number[]; paint: number[]; sea: number; revision: number }
const { cos, sin, hypot, max } = Math
const oval = (x: number, z: number, rx: number, rz: number) =>
  (1 - hypot(x / rx, z / rz)) * Math.min(rx, rz)
function mound(x: number, z: number, rx: number, rz: number) {
  return smooth(-0.65, 1.15, oval(x, z, rx, rz))
}
export function terrain(seed: number, title = false, level: Difficulty | null = 1): Ground {
  const height: number[] = [],
    paint: number[] = []
  const phase = seed % 83
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = (i - half) * spacing,
        z = (j - half) * spacing
      const ripple =
        sin(x * 1.08 + z * 1.2) * 0.44 + sin(z * 2.6 + phase) * 0.17 + cos(x * 0.6 - z * 0.7) * 0.51
      let coast = 0,
        base = 0,
        soil = 1
      if (title) {
        // A broken headland with a sheltered sandy inlet and an open channel.
        coast =
          max(
            oval(x + 0.7, z + 5.4, 11, 8.19),
            oval(x + 5.63, z - 0.31, 3.43, 5.45),
            oval(x - 7.17, z + 2.55, 4.41, 5.96),
            oval(x + 1.57, z - 1.07, 3.57, 2.82),
            oval(x - 11.2, z - 7.2, 3.97, 2.49),
            oval(x + 5.78, z - 8.44, 3.44, 1.57),
          ) +
          0.51 * ripple
        base =
          0.524 +
          0.11 * ripple +
          1.26 * mound(x - 1.69, z + 6.12, 9.41, 3.68) +
          0.96 * mound(x + 6, z, 2.76, 3.83)
        base += 1.56 * mound(x + 4.75, z + 5.91, 5.91, 4.73) + 0.61 * mound(x - 6.86, z + 1.86, 3.8, 4.6)
        base = lerp(base, 0.663, smooth(4.3, 2.67, hypot(x + 0.87, z - 0.13)))
        soil =
          coast < 0.47
            ? 11
            : z > 2.7 + ripple * 0.61
              ? 0
              : hypot(x + 0.17, z + 0.38) < 4.35 + ripple * 0.66 || Math.abs(x + sin(z * 1.19)) < 0.93
                ? 9
                : z < -2
                  ? 5
                  : 2
      } else {
        const camp = max(
          oval(x, z - 10, 8.8, 7.7),
          oval(x + 11.6, z - 9.6, 9.7, 8.3),
          oval(x - 11.6, z - 9.6, 9.25, 8.25),
          oval(x, z - 6, 15, 4),
        )
        const forest = oval(x + 12, z + 7.8, 8.9, 7.1)
        const cave = oval(x - 11, z + 7.25, 8.3, 6.62)
        const peak = oval(x, z + 18.45, 7.15, 6.7)
        coast = max(camp, forest, cave, peak) + ripple * 0.52
        if (level !== null) {
          // Widen the outer coasts, keeping the three straits and the wreck open.
          const t = tides[level]
          const capes = max(
            oval(x + 17.8, z - 16.3, 6.4, 5.15),
            oval(x - 14.6, z - 16.72, 7.15, 7.18),
            oval(x - 21.3, z - 8.24, 4.45, 5.83),
            oval(x + 21, z + 9.75, 4.31, 6.13),
            oval(x + 11.7, z + 16.2, 4.22, 5.74),
            oval(x - 18.41, z + 10.81, 6.97, 5.64),
            oval(x - 6.02, z + 21.12, 5.67, 4.72),
          )
          const bay = smooth(5, 10, Math.abs(x)) * smooth(2, 9, Math.abs(z))
          const rill = t.rough * sin(x * 1.27 + z * 0.36) * cos(0.84 * z)
          const strait = smooth(1.53, 3.8, Math.abs(peak - max(forest, cave)))
          coast = lerp(
            coast,
            max(coast + bay * t.shelf * 0.86, capes + ripple * 0.49 + rill * 0.63),
            strait,
          )
        }
        soil = peak > 0 ? 4 : forest > 0 ? 5 : cave > 0 ? 3 : x > 6 ? 2 : x < -6 ? 0 : 1
        if (
          z > 3 &&
          z < 15 &&
          (hypot(x, z - 9.21) < 3.27 + 0.48 * ripple ||
            Math.abs(z - 9.9 + 0.59 * sin(x * 0.82)) < 0.67 + 0.24 * ripple ||
            Math.abs(x - 0.47 * sin(z * 1.24)) < 0.81)
        )
          soil = 9
        if (coast < 0.88 || z > 13.6 + 0.52 * cos(x)) soil = 0
        base = 0.6 + 0.07 * ripple + 0.24 * mound(x, z - 8.75, 7, 5)
        base = lerp(base, 0.83, smooth(7.25, 6.346, hypot(x, z - 10)))
        if (z > 0 && x > 4)
          base += 0.64 * mound(x - 13, z - 8, 6.85, 4.9) + 0.5 * mound(x - 15, z - 6, 3.8, 2.6)
        if (z > 0 && x < -5) base += 0.4 * mound(x + 15, z - 6, 4, 3.4)
        if (level !== null) {
          const edge = max(
            smooth(16, 23, Math.abs(x)),
            smooth(15, 22, z),
            smooth(14, 21, -z) * smooth(7, 13, Math.abs(x)),
          )
          const ridge = sin(x * 1.12 + z * 0.43) * cos(1.43 * z + 0.34 * x)
          base += edge * (0.26 + tides[level].rough * (0.38 * ridge + 0.34 * ripple))
          if (level === 2 && edge > 0.45 && ridge < -0.36) soil = 11
        }
        if (z < 0)
          base +=
            0.42 * mound(x + 12, z + 9, 7, 5) +
            0.5 * mound(x - 11, z + 8, 7, 5) +
            1.85 * mound(x, z + 18, 7, 5.8) +
            0.74 * mound(x, z + 20, 4.7, 3)
      }
      const tide = title
        ? lerp(-0.44, base, smooth(-1.14, 1.23, coast)) - clamp(-coast * 0.297, 0, 2.48)
        : lerp(-0.66, base, smooth(-0.85, 1, coast)) - clamp(-coast * 0.18, 0, 1.75)
      height.push(round3(tide + (title ? 0.09 : 0.041) * ripple * smooth(0, -0.67, coast)))
      paint.push(soil)
    }
  return { height, paint, sea: 0, revision: 0 }
}
export function groundY(g: Ground, x: number, z: number) {
  return sample(g.height, x, z)
}
export function sample(h: ArrayLike<number>, x: number, z: number, outside = -2.41) {
  if (Math.abs(x) >= extent || Math.abs(z) >= extent) return outside
  const u = x / spacing + half,
    v = z / spacing + half,
    i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j
  const k = i + j * N
  // Match the two actual triangles of the render grid.
  return a + b <= 1
    ? h[k] + (h[k + 1] - h[k]) * a + (h[k + N] - h[k]) * b
    : h[k + N + 1] + (h[k + N] - h[k + N + 1]) * (1 - a) + (h[k + 1] - h[k + N + 1]) * (1 - b)
}
// Natural props and the terrain editor must agree on where a root is supported.
export const rootRadius = 0.127
export function slope(g: Ground, x: number, z: number, r: number) {
  const y = groundY(g, x, z)
  let lo = y,
    hi = y
  for (let i = 0; i < 8; i++) {
    const h = groundY(g, x + r * Math.cos((i * Math.PI) / 4), z + r * Math.sin((i * Math.PI) / 4))
    lo = Math.min(lo, h)
    hi = Math.max(hi, h)
  }
  return { lo, hi, y, range: hi - lo }
}
