import { Spring, clamp, step } from '../core/math'

// All the springs run on the same fixed step as the actor, including a tap
// entirely between two animation frames. The slow rim follows the bell rather
// than snapping back at the instant the pointer leaves the display.
export class GelResponse {
  readonly squish = new Spring(231, 11.4)
  readonly dent = new Spring(307, 13.25)
  readonly pull = [new Spring(188, 10.2), new Spring(188, 10.2), new Spring(188, 10.2)]
  readonly rim = new Spring(137, 10.3)
  held = false
  elapsed = 2
  strength = 0
  private load = 1

  compress(pressure: number) {
    this.load = 0.72 + clamp(pressure) * 0.56
    this.held = true
    this.dent.target = 0.288 * this.load
    this.squish.target = -0.137 * this.load
    this.squish.hit(-2.46 * this.load)
    this.dent.hit(2.63 * this.load)
    this.elapsed = 0
    this.strength = -0.58 * this.load
  }
  stretch(x: number, y: number, z: number, pressure: number) {
    if (!this.held) return
    this.load = 0.72 + clamp(pressure) * 0.56
    const distance = Math.hypot(x, y, z)
    const k = 0.68 / Math.hypot(distance, 0.68)
    this.pull[0].target = x * k
    this.pull[1].target = y * k
    this.pull[2].target = z * k
    this.dent.target = 0.274 * this.load - distance * k * 0.487
    this.squish.target = -0.137 * this.load + 0.115 * distance * k + 0.14 * y * k
  }
  release() {
    if (!this.held) return
    this.held = false
    this.squish.target = this.dent.target = 0
    const travel = Math.hypot(this.pull[0].value, this.pull[1].value, this.pull[2].value)
    for (const s of this.pull) {
      s.target = 0
      s.hit(-s.value * 1.7)
    }
    // A quick flick should still compress before it rebounds.
    if (this.elapsed > 0.065) {
      this.squish.hit(1.53 * this.load)
      this.dent.hit(-1.12 * this.load)
    }
    this.strength = Math.min(1.15, 0.73 * this.load + 0.58 * travel)
    this.elapsed = 0
  }
  stepContact() {
    this.elapsed = Math.min(2, this.elapsed + step)
    this.squish.tick()
    this.dent.tick()
    for (const s of this.pull) s.tick()
    this.rim.target = clamp(this.dent.value * 0.32 - this.squish.value * 0.57, -0.16, 0.22)
    this.rim.tick()
  }
  // A near-constant volume response. Use both axes of the horizontal plane.
  scale(anim: number, reduced: boolean) {
    const y = clamp(1 + this.squish.value * (reduced ? 0.33 : 1) + anim, 0.6, 1.42)
    return { y, radius: 1 / Math.sqrt(y) }
  }
}
