import { clamp, dist } from '../core/math'
import { regionAt } from '../data/regions'
import { minute, type World } from '../game/state'
import type { Cue } from '../game/events'
import type { Options } from '../game/save'

// Each line is a two-bar answer. Timbre and accompaniment change with the island.
// Degrees of a major pentatonic scale, -1 is a rest.
const lines = [
  [2, -1, 4, 5, -1, 4, 1, -1, 0, -1, 2, -1, -1, 1, 0, -1],
  [4, 5, -1, 7, 6, -1, -1, 4, 2, -1, 1, 2, -1, -1, -1, -1],
  [1, -1, 3, 4, 6, -1, 4, -1, 5, -1, -1, 3, 2, -1, 1, -1],
  [0, 2, -1, 3, -1, 4, 2, -1, 1, -1, 0, -1, -1, -1, -1, -1],
  [5, -1, 7, 9, 8, -1, 5, -1, 4, 3, -1, -1, 4, -1, 2, -1],
  [3, 2, -1, 1, 0, -1, -1, 2, 5, -1, 6, 5, -1, -1, 4, -1],
]
const pitch = (degree: number) => 293.665 * 2 ** (Math.floor(degree / 5) + [0, 2, 4, 7, 9][degree % 5] / 12)
const jitter = () => 0.96 + Math.random() * 0.08
const gain = (v: number) => clamp(v) ** 1.65

export class Sound {
  private ctx?: AudioContext
  private master!: GainNode
  private music!: GainNode
  private fx!: GainNode
  private duck!: GainNode
  private surf!: GainNode
  private breeze!: GainNode
  private rain!: GainNode
  private noise!: AudioBuffer
  private next = 0
  private tick = 0
  private crackle = 0
  private current = -1
  private voices = 0
  private last = -1
  private failed = false
  constructor(private options: Options) {}
  unlock() {
    if (this.failed || this.options.muted) return
    try {
      if (!this.ctx) this.init()
      if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => {})
    } catch {
      this.failed = true
    }
  }
  hide() {
    if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {})
  }
  get running() {
    return this.ctx?.state === 'running'
  }
  private init() {
    const c = new AudioContext({ latencyHint: 'interactive' })
    this.ctx = c
    const comp = c.createDynamicsCompressor()
    comp.threshold.value = -8
    comp.ratio.value = 10
    comp.attack.value = 0.004
    comp.release.value = 0.24
    comp.connect(c.destination)
    const bus = (to: AudioNode) => {
      const g = c.createGain()
      g.gain.value = 0
      g.connect(to)
      return g
    }
    this.master = bus(comp)
    this.fx = bus(this.master)
    this.music = bus(this.master)
    this.duck = bus(this.music)
    this.duck.gain.value = 1
    const delay = c.createDelay(),
      tap = bus(this.music),
      filter = c.createBiquadFilter()
    delay.delayTime.value = 0.39
    tap.gain.value = 0.17
    filter.frequency.value = 1600
    this.duck.connect(delay).connect(filter).connect(tap).connect(delay)
    const noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.noise = noise
    const hiss = (hz: number, width: number, rate: number) => {
      const s = c.createBufferSource(),
        f = c.createBiquadFilter(),
        out = bus(this.fx)
      s.buffer = noise
      s.loop = true
      s.playbackRate.value = rate
      f.type = 'bandpass'
      f.frequency.value = hz
      f.Q.value = width
      s.connect(f).connect(out)
      s.start(0, Math.random())
      return out
    }
    this.surf = hiss(630, 0.57, 0.63)
    this.breeze = hiss(246, 1.58, 0.48)
    this.rain = hiss(3300, 0.41, 0.96)
    this.apply()
  }
  apply() {
    if (!this.ctx) return
    const t = this.ctx.currentTime,
      o = this.options
    this.master.gain.setTargetAtTime(o.muted ? 0 : gain(o.volume), t, 0.018)
    this.music.gain.setTargetAtTime(gain(o.music), t, 0.018)
    this.fx.gain.setTargetAtTime(gain(o.effects), t, 0.018)
  }
  private note(
    t: number,
    hz: number,
    end: number,
    length: number,
    vol: number,
    bus = this.fx,
    shape: OscillatorType = 'sine',
    attack = 0.006,
  ) {
    const c = this.ctx
    if (!c || this.voices >= 48) return
    const s = c.createOscillator(),
      env = c.createGain()
    s.type = shape
    s.frequency.setValueAtTime(hz, t)
    s.frequency.exponentialRampToValueAtTime(end, t + length * 0.56)
    env.gain.setValueAtTime(0.00001, t)
    env.gain.linearRampToValueAtTime(vol, t + attack)
    env.gain.exponentialRampToValueAtTime(0.00001, t + length)
    s.connect(env).connect(bus)
    s.start(t)
    s.stop(t + length + 0.03)
    this.voices++
    s.onended = () => {
      this.voices--
      env.disconnect()
    }
  }
  private rustle(t: number, hz: number, length: number, vol: number) {
    const c = this.ctx
    if (!c || this.voices > 40) return
    const s = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      env = c.createGain()
    s.buffer = this.noise
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = 0.58
    env.gain.setValueAtTime(0.0001, t)
    env.gain.linearRampToValueAtTime(vol, t + 0.013)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    s.connect(filter).connect(env).connect(this.fx)
    s.start(t, Math.random())
    s.stop(t + length + 0.024)
    this.voices++
    s.onended = () => {
      this.voices--
      env.disconnect()
    }
  }
  play(cue: Cue, size = 1, firm = 0.5) {
    const c = this.ctx
    if (c?.state !== 'running' || this.options.muted) return
    const t = c.currentTime
    if (cue === 'tap' && t - this.last < 0.045) return
    this.last = t
    const f = ((206 + firm * 172) * jitter()) / Math.sqrt(clamp(size, 0.5, 2.2))
    const pop = (base: number, l = 0.2, v = 0.28, delay = 0) =>
      this.note(t + delay, base * 0.69, base * 1.59, l, v)
    const bell = (d: number, gap = 0) => {
      const h = pitch(d)
      this.note(t + gap, h, h, 0.98, 0.22)
      this.note(t + gap, h * 2.003, h * 2, 0.47, 0.045)
    }
    switch (cue) {
      case 'tap':
        pop(f * 1.36, 0.132, 0.154)
        break
      case 'bubble':
        pop(f, 0.223 + 0.16 * (1 - firm))
        this.note(t, f * 0.59, f * 0.38, 0.14, 0.147)
        break
      case 'splash':
        this.rustle(t, 1350, 0.44, 0.245)
        pop(f, 0.22, 0.214)
        pop(f * 1.39, 0.185, 0.17, 0.082)
        break
      case 'pickup':
        pop(f)
        pop(f * 1.56, 0.24, 0.157, 0.087)
        break
      case 'guard':
      case 'warn':
        this.note(t, 313, 175, 0.54, 0.21, this.fx, 'triangle')
        this.note(t + 0.183, 283, 151, 0.62, 0.17)
        break
      case 'hurt':
      case 'hit': {
        this.duck.gain.cancelScheduledValues(t)
        this.duck.gain.setTargetAtTime(0.48, t, 0.017)
        this.duck.gain.setTargetAtTime(1, t + 0.12, 0.21)
        this.rustle(t, 680, 0.2, 0.392)
        this.note(t, f * 0.893, cue === 'hurt' ? 49 : 88, 0.31, 0.43, this.fx, 'triangle')
        break
      }
      case 'dash':
      case 'swing':
      case 'arrow':
        this.rustle(t, cue === 'arrow' ? 2480 : 973, 0.258, 0.296)
        this.note(t, 211, 87, 0.149, 0.14)
        break
      case 'error':
        this.note(t, 258, 161, 0.21, 0.176)
        break
      case 'friend':
        pop(518, 0.25, 0.16)
        pop(733, 0.296, 0.17, 0.137)
        break
      case 'make':
      case 'build':
        this.note(t, 135, 74, 0.262, 0.259)
        bell(3, 0.07)
        bell(6, 0.18)
        break
      case 'wake':
      case 'save':
        bell(2)
        bell(5, 0.144)
        break
      case 'sleep':
        bell(4)
        bell(2, 0.24)
        bell(0, 0.56)
        break
      case 'chime':
        bell(1 + Math.floor(firm * 6))
        break
    }
  }
  update(w: World | undefined, inDanger = false) {
    const c = this.ctx
    if (!c || !this.running || this.options.muted) return
    const t = c.currentTime
    if (this.next < t - 0.6) this.next = t + 0.01
    if (this.next > t + 0.125) return
    const area = w?.mode === 'survival' ? regionAt(w.player) : 1
    const weather = w?.weather ?? 0
    const night = w && (minute(w) > 1100 || minute(w) < 342)
    const herald = w?.mode === 'survival' && minute(w) > 1075 && w.forecast >= 2
    const wind = weather === 3 ? 1 : weather === 2 ? 0.78 : area === 5 ? 0.66 : herald ? 0.62 : 0.2
    const wave = 0.63 + 0.23 * Math.sin(t * 1.21) + 0.133 * Math.sin(t * 0.81)
    this.breeze.gain.setTargetAtTime(wind * (0.13 + wave * 0.12), t, 0.41)
    this.surf.gain.setTargetAtTime(wave * [0.094, 0.17, 0.038, 0.021, 0.012, 0.052][area], t, 0.39)
    this.rain.gain.setTargetAtTime(weather === 1 ? 0.031 : weather === 3 ? 0.067 : 0, t, 0.47)
    if (w && area === 0 && t > this.crackle) {
      const fire = w.objects.find((o) => o.kind === 'fire' && dist(o, w.player) < 4.85)
      if (fire) {
        this.rustle(t, 1680, 0.12, 0.061)
        this.rustle(t + 0.06, 978, 0.16, 0.069)
      }
      this.crackle = t + 0.55 + Math.random() * 1.03
    }
    const q = this.tick % 16
    if (!q) this.current = (this.current + 1 + (area % 3 === 0 ? 1 : 0)) % lines.length
    const at = Math.max(t, this.next),
      d = lines[this.current][q]
    const root = [0, 3, 1, 4, 0, 2][this.current]
    const dark = !!night || area === 4
    if (q % 8 === 0) {
      const base = pitch(root) / 4
      this.note(at, base, base, 4.24, 0.224, this.duck, 'sine', 0.266)
      this.note(at, base * 1.5, base * 1.501, 3.74, 0.1, this.duck, 'triangle', 0.352)
    }
    if (d >= 0 && (!dark || q % 2 === 0)) {
      const f = pitch(d) * (dark ? 0.5 : 1)
      this.note(at, f, f, 1.75, 0.212, this.duck, 'sine', 0.021)
      this.note(at, f * 2.006, f * 2, 0.69, area > 3 ? 0.075 : 0.04, this.duck, 'sine', 0.013)
      if (area === 2 || area === 3)
        this.note(at + 0.186, f * 0.5, f * 0.5, 1.56, 0.091, this.duck, 'triangle', 0.053)
    }
    if (inDanger && q % 2 === 0) this.note(at, 120, 54, 0.39, 0.3, this.duck, 'triangle')
    if (area === 1 && q === 7) this.rustle(at, 1180, 0.23, 0.062)
    this.next = at + (inDanger ? 0.327 : dark ? 0.538 : 0.417)
    this.tick++
  }
}
