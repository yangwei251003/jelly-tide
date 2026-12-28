import { Vector3, type Object3D } from 'three'
import { clamp, type Point } from '../core/math'
import type { Stage } from '../render/scene'

type Box = { left: number; right: number; top: number; bottom: number }
// The swimmer follows a damped camera. Its feet can trail the centre by
// more than a label height. Reserve the projected body, not just the crosshair.
const point = new Vector3()
function actorBox(stage: Stage): Box {
  const { width, height, camera } = stage
  const rig = stage.bodies.get('player')?.ranger
  if (!rig)
    return {
      left: width * 0.5 - 22,
      right: width * 0.5 + 22,
      top: height * 0.5 - 28,
      bottom: height * 0.5 + 21,
    }
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  const cover = (part: Object3D, y: number, r: number, z = 0) => {
    point.set(0, y, z).applyMatrix4(part.matrixWorld).project(camera)
    const x = (point.x + 1) * width * 0.5,
      v = (1 - point.y) * height * 0.5
    const pad = Math.max(5, r / stage.scaleScreen) + 5
    left = Math.min(left, x - pad)
    right = Math.max(right, x + pad)
    top = Math.min(top, v - pad)
    bottom = Math.max(bottom, v + pad)
  }
  cover(rig.torso, 1.67, 0.253)
  cover(rig.torso, 1.19, 0.41)
  for (const [i, leg] of rig.legs.entries()) {
    cover(leg.ankle, 0, 0.203, rig.fins[i].visible ? 0.24 : 0.06)
    cover(leg.hand, 0, 0.115)
  }
  return { left, right, top, bottom }
}
// Reserve the actual control rectangles once per HUD refresh. Score
// candidate labels against them and previously placed warnings. Keep the
// actor and its red attack footprint clear instead of moving the camera.
export function callouts(stage: Stage) {
  const occupied: Box[] = []
  const width = window.innerWidth,
    height = window.innerHeight
  for (const q of document.querySelectorAll<HTMLElement>(
    '#base .top-stats,#base #quest,#base .top-world,#base .minimap,#base .belt,#base .combat-ui,#base #stride,#base .joystick,#base #weather-note,#base #context,#notice:not(:empty)',
  )) {
    const r = q.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) occupied.push(r)
  }
  const size = parseFloat(getComputedStyle(document.documentElement).fontSize)
  occupied.push(actorBox(stage))
  return (p: Point, warn: boolean, text: string, pin = false) => {
    const h = pin ? 44 : Math.ceil(size * 1.11 + 19)
    const half = pin
      ? Math.max(46, Math.ceil(6.5 * [...text].length) + 22)
      : Math.max(50, Math.ceil(size * 0.39 * [...text].length) + 12)
    let best = Infinity,
      x = p.x,
      z = p.z
    for (const [dx, dz] of [
      [0, 0],
      [0, -h],
      [0, h],
      [-half, 0],
      [half, 0],
      [-half, h],
      [half, h],
      [0, 2 * h],
      [0, -2 * h],
      [-half * 1.85, -h],
      [half * 1.85, -h],
      [-half * 1.85, 0],
      [half * 1.85, 0],
      [-half * 1.6, 1.8 * h],
      [half * 1.6, 1.8 * h],
      [0, 3 * h],
    ]) {
      const a = clamp(p.x + dx, half + 5, width - half - 5)
      const b = clamp(p.z + dz, h + 6, height - 6)
      let cost = Math.hypot(p.x - a, p.z - b) * (b > p.z ? 1.39 : 1)
      for (const r of occupied) {
        const u = Math.min(a + half, r.right + 3) - Math.max(a - half, r.left - 3)
        const v = Math.min(b, r.bottom + 4) - Math.max(b - h, r.top - 4)
        if (u > 0 && v > 0) cost += 2000 + u * v
      }
      if (cost < best) {
        best = cost
        x = a
        z = b
      }
      if (!cost) break
    }
    if (
      !warn &&
      (best > (pin ? 112 : 2000) || p.x < -23 || p.x > width + 23 || p.z < 0 || p.z > height + 23)
    )
      return
    occupied.push({ left: x - half, right: x + half, top: z - h, bottom: z })
    return { x, y: z }
  }
}
