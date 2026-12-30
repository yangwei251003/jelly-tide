import { surfaceY } from './elastic'
import type { World, Placed } from './state'
// The original harbour was pegged to a single sea level. A taller beach can
// swallow an entire row of planks. Measure the actual support on both sides
// of the pier. The model and the walkable surface share this same datum.
export function pierY(w: World, o: Placed) {
  const sin = Math.sin(o.angle),
    cos = Math.cos(o.angle)
  let y = w.ground.sea + 0.087 * o.scale
  for (let i = -3; i <= 3; i++) {
    const dz = 0.49 * i * o.scale
    for (let j = -1; j <= 1; j++) {
      const dx = 0.75 * j * o.scale
      const h = surfaceY(w.ground, o.x + dx * cos + dz * sin, o.z - dx * sin + dz * cos)
      y = Math.max(y, h + 0.057 * o.scale)
    }
  }
  return y
}

// A plank spans both banks. Re-sample both end points after terraforming.
export function bridgePose(w: World, o: Placed) {
  const span = 5.06 * o.scale
  const dx = 0.5 * span * Math.sin(o.angle),
    dz = 0.5 * span * Math.cos(o.angle)
  const water = w.ground.sea
  const a = Math.max(water, surfaceY(w.ground, o.x - dx, o.z - dz))
  const b = Math.max(water, surfaceY(w.ground, o.x + dx, o.z + dz))
  return {
    fixedY: (a + b) / 2 + 0.137,
    pitch: -Math.atan2(b - a, span),
    stretch: Math.hypot(span, b - a) / span,
  }
}

// Re-use the mesh's slope and longitudinal axis for feet on a freeform span.
// During walking the instance list is stable. Changing a tool, placing objects
// or changing islands refreshes the list before we step on it.
const decks = new WeakMap<World, { items: Placed[]; all: Placed[]; length: number }>()
export function refreshDecks(w: World) {
  const items = w.objects.filter((o) => o.kind === 'bridge' || o.kind === 'dock')
  decks.set(w, { items, all: w.objects, length: w.objects.length })
  return items
}
export function deckHeight(w: World, p: { x: number; z: number }, base: number) {
  const cache = decks.get(w)
  const items =
    cache && cache.all === w.objects && cache.length === w.objects.length ? cache.items : refreshDecks(w)
  let y = base
  for (const o of items) {
    const x = p.x - o.x,
      z = p.z - o.z
    if (x * x + z * z > 7.1 * o.scale * o.scale) continue
    const sin = Math.sin(o.angle),
      cos = Math.cos(o.angle)
    const along = x * sin + z * cos,
      across = x * cos - z * sin,
      dock = o.kind === 'dock'
    if (
      Math.abs(along) > (dock ? 1.535 : 2.53) * o.scale ||
      Math.abs(across) > (dock ? 0.811 : 0.69) * o.scale
    )
      continue
    if (dock) y = Math.max(y, pierY(w, o) + 0.032 * o.scale)
    else {
      const pose = bridgePose(w, o)
      y = Math.max(y, pose.fixedY - along * Math.tan(pose.pitch) + 0.032 * o.scale)
    }
  }
  return y
}
