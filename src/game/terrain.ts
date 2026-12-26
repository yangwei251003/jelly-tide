import { clamp, lerp, smooth, round3 } from '../core/math'
export const N = 97,
  half = (N - 1) / 2,
  spacing = 0.6,
  extent = half * spacing
export const soils = ['沙地', '草地', '薄荷地', '晶胶地', '樱糖地', '苔藓地'] as const
export type Ground = { height: number[]; paint: number[]; sea: number; revision: number }
const { cos, sin, hypot, max } = Math
const oval = (x: number, z: number, rx: number, rz: number) =>
  (1 - hypot(x / rx, z / rz)) * Math.min(rx, rz)
function mound(x: number, z: number, rx: number, rz: number) {
  return smooth(-0.65, 1.15, oval(x, z, rx, rz))
}
export function terrain(seed: number, title = false): Ground {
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
        coast =
          max(
            oval(x + 0.2, z + 0.15, 6.25, 4.66),
            oval(x - 3.5, z - 1.8, 2.6, 2),
            oval(x + 3.45, z - 2, 2.5, 1.65),
          ) +
          0.36 * ripple
        base = 0.61 + 0.45 * mound(x - 0.45, z + 1.48, 5.5, 3.42) + 0.18 * mound(x + 1.4, z + 2, 3.5, 2.2)
        soil = coast < 0.75 || z > 1.55 + 0.42 * cos(x + 0.3) || x < -4.4 ? 0 : 1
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
        soil = peak > 0 ? 4 : forest > 0 ? 5 : cave > 0 ? 3 : x > 6 ? 2 : x < -6 ? 0 : 1
        if (coast < 0.88 || z > 13.6 + 0.52 * cos(x)) soil = 0
        base = 0.6 + 0.07 * ripple + 0.24 * mound(x, z - 8.75, 7, 5)
        base = lerp(base, 0.83, smooth(7.25, 6.346, hypot(x, z - 10)))
        if (z > 0 && x > 4)
          base += 0.64 * mound(x - 13, z - 8, 6.85, 4.9) + 0.5 * mound(x - 15, z - 6, 3.8, 2.6)
        if (z > 0 && x < -5) base += 0.4 * mound(x + 15, z - 6, 4, 3.4)
        if (z < 0)
          base +=
            0.42 * mound(x + 12, z + 9, 7, 5) +
            0.5 * mound(x - 11, z + 8, 7, 5) +
            1.85 * mound(x, z + 18, 7, 5.8) +
            0.74 * mound(x, z + 20, 4.7, 3)
      }
      height.push(round3(lerp(-0.66, base, smooth(-0.85, 1, coast)) - clamp(-coast * 0.18, 0, 1.75)))
      paint.push(soil)
    }
  return { height, paint, sea: 0, revision: 0 }
}
export function groundY(g: Ground, x: number, z: number) {
  if (Math.abs(x) >= extent || Math.abs(z) >= extent) return -2.41
  const u = x / spacing + half,
    v = z / spacing + half,
    i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j
  const k = i + j * N,
    h = g.height
  // Match the two actual triangles of the render grid.
  return a + b <= 1
    ? h[k] + (h[k + 1] - h[k]) * a + (h[k + N] - h[k]) * b
    : h[k + N + 1] + (h[k + N] - h[k + N + 1]) * (1 - a) + (h[k + 1] - h[k + N + 1]) * (1 - b)
}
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
