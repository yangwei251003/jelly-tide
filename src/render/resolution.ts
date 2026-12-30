// Only medium quality on touch devices uses this budget. It never changes
// the CSS viewport, camera, simulation time, or the saved quality preference.
const caps = [1.22, 1, 0.86, 0.72] as const
export class TouchResolution {
  private index = 0
  private stressed = 0
  private elapsed = 0
  private frames = 0
  private good = 0
  private fastNeeded = 10
  private sinceRise = Infinity
  get limit() {
    return caps[this.index]
  }
  get filter() {
    return this.index < 2
  }
  get overloaded() {
    return this.index === 3
  }
  reset() {
    this.stressed = this.index = this.elapsed = this.frames = this.good = 0
    this.fastNeeded = 10
    this.sinceRise = Infinity
  }
  sample(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0 || dt > 0.2) return false
    // A heavily loaded phone would wait several seconds to accumulate
    // 40 frames. Shed refraction filtering first and spare geometry next.
    // A single missed frame or a steady 30 Hz never triggers this path.
    this.stressed = dt >= 0.066 ? Math.min(this.stressed + 1, 18) : Math.max(0, this.stressed - 2)
    if (this.stressed === 18 && !this.overloaded) {
      this.index = this.index < 2 ? 2 : 3
      this.stressed = this.good = this.elapsed = this.frames = 0
      return true
    }
    // A single shader compilation or island transition should not reduce detail.
    const frame = Math.min(dt, 1 / 12)
    this.sinceRise += frame
    this.elapsed += frame
    this.frames++
    if (this.elapsed < 2 || this.frames < 40) return false
    const mean = this.elapsed / this.frames,
      t = this.elapsed
    this.frames = this.elapsed = 0
    if (mean > 1 / 28 && this.index < 2) {
      this.index++
      this.good = 0
      // Back off if restoring detail immediately reintroduces slow frames.
      if (this.sinceRise < 5) this.fastNeeded = Math.min(this.fastNeeded * 2, 60)
      return true
    }
    const ready = this.overloaded ? mean < 1 / 28 : mean < 1 / 47
    this.good = ready && this.index > 0 ? this.good + t : 0
    if (this.good < (this.overloaded ? 7 : this.fastNeeded)) return false
    this.index--
    this.sinceRise = this.good = 0
    return true
  }
}
