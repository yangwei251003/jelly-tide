// On request, present 30 scenes per second even on high-refresh phones.
// Logic, contacts and audio continue on the original animation loop.
// Fractional carry prevents 59.94, 90 and 120 Hz screens from beating.
const interval = 1 / 30
export class FramePacer {
  private phase = 0
  private elapsed = 0
  private displayStamp?: number
  take(dt: number, limit: boolean, stamp?: number) {
    const last = this.displayStamp
    this.displayStamp = limit && stamp !== undefined && Number.isFinite(stamp) ? stamp : undefined
    if (dt <= 0 || !Number.isFinite(dt)) {
      this.phase = this.elapsed = 0
      return 0
    }
    // RAF reports the display instant. The callback's entry time includes
    // variable UI work and can alternate between a one- and three-frame gap.
    // Use the display clock only to pace draws. Input and physics keep dt.
    if (this.displayStamp !== undefined && last !== undefined) {
      const refresh = (this.displayStamp - last) / 1000
      if (refresh > 0 && refresh <= 0.1) dt = refresh
    }
    this.elapsed += dt
    if (limit) {
      this.phase += dt
      if (this.phase < interval - 0.0015) return -1
      // Discard overdue presentations instead of spending the next
      // few frames replaying them. Never accumulate more than one tick.
      this.phase = this.phase < 2 * interval - 0.0015 ? this.phase - interval : 0
    } else this.phase = 0
    const elapsed = this.elapsed
    this.elapsed = 0
    return Math.min(0.1, elapsed)
  }
}
