import { N, spacing, half, type Ground } from '../game/terrain'

// Project the occupied samples onto the same axes as Stage.positionCamera(). The
// designed islands are asymmetric, and a change of sea level can redraw a coast.
export const islandYaw = 0.163
export const islandPitch = 0.894
export function islandFrame(g: Ground, aspect: number) {
  const sy = Math.sin(islandYaw),
    cy = Math.cos(islandYaw),
    sp = Math.sin(islandPitch),
    cp = Math.cos(islandPitch)
  let left = Infinity,
    right = -Infinity,
    top = -Infinity,
    bottom = Infinity
  for (let k = 0; k < N * N; k++) {
    const y = g.height[k]
    if (y < g.sea - 0.08) continue
    const x = ((k % N) - half) * spacing,
      z = (Math.floor(k / N) - half) * spacing
    const u = cy * x - sy * z
    const v = cp * (y - 0.81) - sp * (sy * x + cy * z)
    left = Math.min(u, left)
    right = Math.max(u, right)
    top = Math.max(v, top)
    bottom = Math.min(v, bottom)
  }
  if (!Number.isFinite(left)) return { x: 0, z: 0, span: Math.max(62, 66 / aspect) }
  const u = (left + right) * 0.5,
    along = (-(top + bottom) * 0.5) / sp
  const span = Math.max(47.5, 50 / aspect, ((right - left) * 1.19) / aspect, (top - bottom + 1.5) * 1.18)
  return { x: cy * u + sy * along, z: cy * along - sy * u, span }
}
