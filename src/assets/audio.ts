import scream from '../art/alarm.mp3?inline'
import { clamp, dist } from '../core/math'
import { minute, type World } from '../game/state'
import type { Cue } from '../game/events'
import type { Options } from '../game/save'

import { Recordings } from './recordings'
import { VoyageMusic } from './ensemble'
import { biome } from '../game/time'
import { tension } from '../game/atmosphere'
import { immersion } from '../game/navigation'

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
  private heartbeat = 0
  private bubbles = 0
  private band?: VoyageMusic
  private crackle = 0
  private voices = 0
  private last = -1
  private failed = false
  private cry?: AudioBuffer
  private recorded?: Recordings
  constructor(
    private options: Options,
    private recording: (name: string) => string = () => '',
  ) {}
  unlock() {
    if (this.failed || this.options.muted || document.hidden) return
    if (this.recorded) return this.recorded.unlock()
    try {
      if (this.ctx?.state === 'closed') {
        this.ctx = undefined
        this.next = this.heartbeat = this.bubbles = this.crackle = this.voices = 0
        this.last = this.lastSpring = -1
      }
      if (!this.ctx) this.init()
      const c = this.ctx
      if (c && c.state !== 'running' && c.state !== 'closed') void c.resume().catch(() => {})
    } catch {
      if (this.ctx) void this.ctx.close().catch(() => {})
      this.ctx = undefined
      this.band = undefined
      try {
        if (typeof Audio === 'undefined' || !new Audio().canPlayType('audio/mpeg')) {
          this.failed = true
          return
        }
        this.recorded = new Recordings(this.options, this.recording)
        this.recorded.unlock()
      } catch {
        this.recorded = undefined
        this.failed = true
      }
    }
  }
  get audioNote() {
    if (this.failed || this.recorded?.failed)
      return '浏览器未能播放声音。请检查网页声音权限和连接，仍可看动作提示与字幕。'
    if (this.recorded || typeof AudioContext === 'undefined')
      return '当前使用录制音频。切岛换曲，夜晚、降雨与遇险时会切换环境声。'
    return ''
  }
  hide() {
    if (this.recorded) return this.recorded.hide()
    if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {})
  }
  get score() {
    return {
      island: this.band?.island ?? this.recorded?.island,
      tension: this.band?.level,
      peak: this.band?.peak,
      playing: this.band?.playing,
    }
  }
  get running() {
    return this.recorded?.running ?? this.ctx?.state === 'running'
  }
  private init() {
    const c = new AudioContext({ latencyHint: 'interactive' })
    this.ctx = c
    void fetch(scream)
      .then((r) => r.arrayBuffer())
      .then((data) => c.decodeAudioData(data))
      .then((audio) => {
        this.cry = audio
      })
      .catch(() => {})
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
    this.band = new VoyageMusic(c, noise, this.duck)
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
    if (this.recorded) return this.recorded.apply()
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
  private lastSpring = -1
  // Both impacts are non-musical resonators. The shell yields under the
  // fingertip, snaps through, and returns a smaller rounded pulse.
  duang(size: number) {
    if (this.recorded) return this.recorded.spring(size)
    const c = this.ctx
    if (!c || this.options.muted || !this.options.effects || c.state === 'closed') return
    const t = c.currentTime
    if (t - this.lastSpring < 0.067 || this.voices > 37) return
    const fast = t - this.lastSpring < 0.176
    this.lastSpring = t
    const pitch = (238 * jitter()) / Math.sqrt(size)
    const hit = (at: number, hz: number, vol: number, len: number) => {
      const osc = c.createOscillator(),
        env = c.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(hz * 1.86, at)
      osc.frequency.exponentialRampToValueAtTime(hz * 0.68, at + 0.032)
      osc.frequency.exponentialRampToValueAtTime(hz * 1.22, at + 0.072)
      osc.frequency.exponentialRampToValueAtTime(hz * 0.96, at + 0.108)
      osc.frequency.exponentialRampToValueAtTime(hz, at + len)
      env.gain.setValueAtTime(0.00001, at)
      env.gain.linearRampToValueAtTime(vol, at + 0.006)
      env.gain.exponentialRampToValueAtTime(vol * 0.47, at + 0.058)
      env.gain.exponentialRampToValueAtTime(0.00001, at + len)
      osc.connect(env).connect(this.fx)
      osc.start(at)
      osc.stop(at + len + 0.01)
      this.voices++
      osc.onended = () => {
        osc.disconnect()
        env.disconnect()
        this.voices--
      }
      this.note(at, hz * 3.9, hz * 1.85, len * 0.6, vol * 0.38, this.fx, 'sine', 0.003)
      this.rustle(at, 1330, 0.08, vol * 0.19)
    }
    const volume = (size < 0.8 ? 0.165 : 0.237) * (fast ? 0.69 : 1)
    hit(t, pitch, volume, 0.235)
    if (!fast) hit(t + (size < 0.8 ? 0.096 : 0.132), pitch * 1.33, volume * 0.61, 0.206)
  }
  alarm() {
    if (this.recorded) return this.recorded.play('alarm')
    const c = this.ctx
    if (!c || !this.running || this.options.muted || !this.options.effects) return
    const t = c.currentTime
    this.duck.gain.cancelScheduledValues(t)
    this.duck.gain.setTargetAtTime(0.138, t, 0.014)
    this.duck.gain.setTargetAtTime(1, t + 0.78, 0.46)
    if (this.cry) {
      const mix = c.createGain(),
        sample = c.createBufferSource()
      sample.buffer = this.cry
      mix.gain.value = 0.874
      sample.connect(mix).connect(this.fx)
      sample.onended = () => {
        sample.disconnect()
        mix.disconnect()
      }
      sample.start(t + 0.036)
    }
    this.rustle(t, 461, 0.462, 0.218)
    this.note(t, 107, 41, 0.78, 0.27, this.fx, 'triangle')
    this.note(t + 0.52, 77, 46, 0.409, 0.22)
  }
  paddle() {
    if (this.recorded) return this.recorded.play('paddle')
    const c = this.ctx
    if (c?.state !== 'running' || this.options.muted) return
    const t = c.currentTime
    this.rustle(t, 565 * jitter(), 0.34, 0.132)
    this.rustle(t + 0.07, 1780 * jitter(), 0.315, 0.103)
    this.note(t + 0.121, 205, 392, 0.067, 0.052)
  }
  play(cue: Cue, size = 1, firm = 0.5) {
    if (this.recorded) return this.recorded.play(cue)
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
    if (this.recorded) return this.recorded.update(w, inDanger)
    const c = this.ctx
    if (!c || !this.running || this.options.muted) return
    const t = c.currentTime
    const area = w ? biome(w) : 1
    const weather = w?.weather ?? 0
    const night = w && (minute(w) > 1100 || minute(w) < 342)
    const risk = w ? Math.max(inDanger ? 0.824 : 0, tension(w)) : 0
    this.band?.update(w?.atlas.current ?? 0, !!night || area === 4, risk, w?.mode === 'creative')
    if (t < this.next) return
    const herald = w?.mode === 'survival' && minute(w) > 1075 && w.forecast >= 2
    const wind = weather === 3 ? 1 : weather === 2 ? 0.78 : area === 5 ? 0.66 : herald ? 0.62 : 0.2
    const wave = 0.63 + 0.23 * Math.sin(t * 1.21) + 0.133 * Math.sin(t * 0.81)
    this.breeze.gain.setTargetAtTime(wind * (0.112 + wave * 0.098), t, 0.41)
    this.surf.gain.setTargetAtTime(wave * [0.069, 0.123, 0.034, 0.02, 0.012, 0.043][area], t, 0.39)
    this.rain.gain.setTargetAtTime(weather === 1 ? 0.026 : weather === 3 ? 0.052 : 0, t, 0.47)
    if (w && area === 0 && t > this.crackle) {
      const fire = w.objects.find((o) => o.kind === 'fire' && dist(o, w.player) < 4.85)
      if (fire) {
        this.rustle(t, 1680, 0.12, 0.061)
        this.rustle(t + 0.06, 978, 0.16, 0.069)
      }
      this.crackle = t + 0.55 + Math.random() * 1.03
    }
    const swimming = w && w.passage.wet > 0 && immersion(w) > 0.45
    if (swimming && t > this.bubbles) {
      this.rustle(t, 497, 0.671, 0.059)
      this.note(t + 0.24, 246, 479, 0.179, 0.038)
      this.bubbles = t + 0.71 + Math.random() * 0.716
    }
    if (risk > 0.612 && t > this.heartbeat) {
      const volume = (risk - 0.48) * 0.374
      this.note(t, 137, 56, 0.22, volume, this.fx, 'sine', 0.012)
      this.note(t + 0.149, 111, 52, 0.24, volume * 0.71)
      this.heartbeat = t + 1.453 - 0.759 * risk
    }
    this.next = t + 0.123
  }
}
