export interface Point {
  x: number
  z: number
}
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const pi = Math.PI,
  tau = pi * 2
export const point = (x: number, z: number): Point => ({ x, z })
export function nextRandom(state: { rng: number }) {
  let x = state.rng | 0
  x ^= x << 13
  x ^= x >>> 17
  x ^= x << 5
  state.rng = x >>> 0
  return state.rng / 4294967296
}
export function stream(seed: number) {
  const state = { rng: seed || 1 }
  return () => nextRandom(state)
}
export const round3 = (a: number) => Math.round(a * 1000) / 1000 || 0
export const step = 1 / 60
export class FixedClock {
  rest = 0
  update(delta: number, active: boolean, run: () => void) {
    if (!active) {
      this.rest = 0
      return 1
    }
    this.rest += clamp(delta, 0, 0.1)
    while (this.rest + 1e-10 >= step) {
      run()
      this.rest -= step
    }
    return clamp(this.rest / step)
  }
}
export class Spring {
  value = 0
  velocity = 0
  target = 0
  constructor(
    public k = 160,
    public damping = 13,
  ) {}
  tick() {
    this.velocity += ((this.target - this.value) * this.k - this.velocity * this.damping) * step
    this.value += this.velocity * step
  }
  hit(impulse: number) {
    this.velocity = clamp(this.velocity + impulse, -7, 7)
  }
}
