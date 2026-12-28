import * as T from 'three'
import type { Ranger } from './ranger'
import { clamp, lerp, pi, smooth } from '../core/math'

const down = new T.Vector3(0, -1, 0)
const axis = new T.Vector3(),
  pole = new T.Vector3(),
  upper = new T.Vector3(),
  lower = new T.Vector3()
const inverse = new T.Quaternion(),
  anchor = new T.Vector3(),
  direction = new T.Quaternion()
const local = new T.Euler()
const { sin, cos } = Math

// Two rigid bones, measured from the actual sleeve and wrist meshes. Resolve
// the desired grip in torso space, projecting unreachable goals onto the
// reach sphere. Shared by the helmsman's oars and the on-foot weapons.
export function arm(r: Ranger, i: number, target: T.Vector3, weight = 1) {
  const { shoulder, elbow, side } = r.legs[i]
  target.sub(shoulder.position)
  const d = clamp(target.length(), 0.031, 0.6289)
  axis.copy(target).normalize()
  pole.set(side * 0.83, -0.56, -0.87)
  pole.addScaledVector(axis, -axis.dot(pole)).normalize()
  const x = (0.307 ** 2 - 0.322 ** 2 + d * d) / (2 * d)
  upper
    .copy(axis)
    .multiplyScalar(x)
    .addScaledVector(pole, Math.sqrt(Math.max(0, 0.307 ** 2 - x * x)))
  lower.copy(axis).multiplyScalar(d).sub(upper)
  direction.setFromUnitVectors(down, upper.normalize())
  inverse.copy(direction).invert()
  shoulder.quaternion.slerp(direction, weight)
  direction.setFromUnitVectors(down, lower.normalize().applyQuaternion(inverse))
  elbow.quaternion.slerp(direction, weight)
}
// +Z is the heading stored at the start of an attack. Counter-rotate the
// wrist relative to the animated shoulder so the point stays on this line.
export function grip(r: Ranger) {
  const k = r.held,
    t = r.elapsed
  const left = r.legs[0],
    right = r.legs[1]
  left.hand.quaternion.identity()
  right.hand.quaternion.identity()
  if (!r.aim || r.water > 0.25) return
  const hand = k === 'hand',
    s = r.swing,
    draw = r.windup
  const lift = r.torso.position.y
  const blend = (hand ? clamp(3 * (s + draw)) : 1) * clamp(1 - r.water * 4)
  const reach = (i: number, x: number, y: number, z: number) => {
    anchor
      .set(x, y + lift, z)
      .sub(r.torso.position)
      .applyQuaternion(inverse.copy(r.torso.quaternion).invert())
    arm(r, i, anchor, blend)
  }
  let yaw = 0,
    pitch = 0,
    roll = 0
  if (k === 'spear') {
    const high = 0.31 - 0.425 * s + 0.122 * draw
    const f = 0.264 + 0.315 * s - 0.26 * draw
    const x = 0.323 - 0.21 * s
    reach(1, x, 1.151 + s * 0.091, f)
    // The other palm slides to support the shaft and releases as the
    // thrust reaches full extension.
    reach(0, x - 0.346, 1.118 + 0.15 * draw, 0.445 + 0.075 * s)
    pitch = pi * 0.5 - high
    yaw = -0.19 + 0.12 * s
  } else if (k === 'crossbow') {
    const h = 1.155 + 0.175 * draw + 0.13 * s
    reach(1, 0.157, h, 0.212 - 0.068 * s)
    reach(0, -0.082, h - 0.027, 0.475 - 0.064 * s)
    yaw = pi
    pitch = -pi * 0.5 - 0.054 + 0.116 * s
  } else if (k === 'bow') {
    const h = 1.203 + 0.166 * draw + 0.105 * s
    reach(1, 0.097, h, 0.503 + 0.076 * draw)
    reach(0, -0.052, h, 0.315 - 0.363 * draw - 0.219 * s)
    roll = -0.082 + 0.106 * s
    yaw = -0.167
  } else if (hand) {
    reach(1, 0.253 - 0.125 * s, 1.216 + 0.153 * s, 0.263 + 0.35 * s - 0.083 * draw)
    reach(0, -0.281, 1.142 + 0.173 * draw, 0.26)
  } else {
    const phase = clamp((t + 0.088) / 0.322)
    const follow = (1 - smooth(0.11, 0.247, t)) * smooth(-0.16, -0.041, t)
    const sweep = lerp(1.26, -1.32, clamp(phase * 1.64))
    yaw = 0.315 + 0.76 * draw + follow * (sweep - 0.315)
    pitch = 0.55 - 0.469 * draw + follow * (0.946 + 0.46 * phase)
    roll = -0.18 - 0.27 * draw + 0.43 * follow
    reach(
      1,
      0.293 + sin(yaw) * 0.263,
      1.083 + draw * 0.32 + follow * (0.376 - 0.54 * phase),
      0.26 + follow * 0.224 * cos(yaw),
    )
  }
  if (hand) return
  inverse
    .copy(r.torso.quaternion)
    .multiply(right.shoulder.quaternion)
    .multiply(right.elbow.quaternion)
    .invert()
  direction.setFromEuler(local.set(pitch, yaw, roll, 'YXZ'))
  right.hand.quaternion.copy(inverse).multiply(direction)
}
