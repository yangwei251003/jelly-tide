import { clamp } from '../core/math'
import { arrange, eighth, songs, type Note, type Voice } from './score'

type Patch = {
  harmonics: number[]
  attack: number
  release: number
  level: number
  companion?: [number, number]
  drift?: number
  air?: number
}
const patches: Record<Voice, Patch> = {
  nylon: {
    harmonics: [1, 0.52, 0.235, 0.122, 0.16, 0.059, 0.029],
    attack: 0.009,
    release: 0.277,
    level: 0.85,
    companion: [2.013, 0.071],
    drift: 5,
    air: 0.036,
  },
  zither: {
    harmonics: [0.8, 0.68, 0.27, 0.186, 0.203, 0.126, 0.16, 0.074, 0.049, 0.02],
    attack: 0.008,
    release: 0.315,
    level: 0.74,
    companion: [1.005, 0.227],
    drift: 9,
    air: 0.029,
  },
  kalimba: {
    harmonics: [1, 0.116, 0.26, 0.017, 0.082],
    attack: 0.006,
    release: 0.227,
    level: 0.914,
    companion: [5.07, 0.127],
    drift: 13,
  },
  wood: {
    harmonics: [1, 0.103, 0.093, 0.236, 0.05],
    attack: 0.006,
    release: 0.14,
    level: 0.872,
    companion: [3.968, 0.292],
    drift: 29,
    air: 0.058,
  },
  bell: {
    harmonics: [1, 0.303, 0.016, 0.034, 0.021],
    attack: 0.01,
    release: 0.51,
    level: 0.747,
    companion: [2.717, 0.264],
    drift: -4,
  },
  flute: {
    harmonics: [1, 0.216, 0.069, 0.031, 0.017],
    attack: 0.085,
    release: 0.13,
    level: 0.587,
    drift: -24,
    air: 0.062,
  },
  bowed: {
    harmonics: [1, 0.458, 0.373, 0.219, 0.116, 0.103, 0.091, 0.057, 0.063, 0.019],
    attack: 0.181,
    release: 0.33,
    level: 0.616,
    companion: [0.994, 0.36],
    drift: -6,
    air: 0.022,
  },
  bass: {
    harmonics: [1, 0.554, 0.31, 0.094, 0.079, 0.034],
    attack: 0.053,
    release: 0.274,
    level: 0.838,
    drift: 4,
  },
  drum: { harmonics: [1, 0.23, 0.147, 0.078], attack: 0.006, release: 0.101, level: 0.918, air: 0.108 },
  brush: { harmonics: [0], attack: 0.008, release: 0.035, level: 1 },
}

export class Ensemble {
  private waves = new Map<Voice, PeriodicWave>()
  private playing = 0
  private top = 0
  private tails = new Map<OscillatorNode, { out: AudioNode; twin?: OscillatorNode; end: number }>()
  fade(out: GainNode, duration = 0.38) {
    const now = this.c.currentTime,
      until = now + duration
    out.gain.cancelScheduledValues(now)
    out.gain.setValueAtTime(out.gain.value, now)
    out.gain.linearRampToValueAtTime(0, until)
    for (const [voice, n] of this.tails) {
      if (n.out === out && n.end > until) {
        voice.stop(until + 0.002)
        n.twin?.stop(until + 0.002)
      }
    }
  }
  get active() {
    return this.playing
  }
  get peak() {
    return this.top
  }
  constructor(
    private c: BaseAudioContext,
    private noise: AudioBuffer,
  ) {}
  private wave(voice: Voice) {
    let wave = this.waves.get(voice)
    if (wave) return wave
    const partials = patches[voice].harmonics
    wave = this.c.createPeriodicWave(
      new Float32Array(partials.length + 1),
      new Float32Array([0, ...partials]),
    )
    this.waves.set(voice, wave)
    return wave
  }
  private hit(t: number, v: number, hz: number, length: number, to: AudioNode) {
    const c = this.c
    const air = c.createBufferSource(),
      color = c.createBiquadFilter(),
      env = c.createGain()
    air.buffer = this.noise
    color.type = 'bandpass'
    color.frequency.value = hz
    color.Q.value = 0.894
    env.gain.setValueAtTime(0.00001, t)
    env.gain.linearRampToValueAtTime(v, t + 0.007)
    env.gain.exponentialRampToValueAtTime(0.00001, t + length)
    air.connect(color).connect(env).connect(to)
    air.start(t, (t * 0.49) % 1)
    air.stop(t + length + 0.01)
  }
  sound(at: number, n: Note, out: AudioNode, benchmark = false) {
    const c = this.c,
      t = at + n.delay,
      voice = n.voice
    if (!benchmark && this.playing >= 27) return
    if (voice === 'brush') {
      this.hit(t, n.strength, 2800, n.duration, out)
      return
    }
    const shape = patches[voice]
    const played = Math.max(0.12, n.duration)
    const end = t + played + shape.release
    const attack = Math.min(played * 0.461, shape.attack)
    const sustained = voice === 'bowed' || voice === 'flute'
    const volume = n.strength * shape.level
    const env = c.createGain(),
      osc = c.createOscillator()
    osc.setPeriodicWave(this.wave(voice))
    const hz = voice === 'drum' ? clamp(n.hz, 47, 86) : n.hz
    osc.frequency.setValueAtTime(voice === 'drum' ? hz * 2.19 : hz, t)
    if (voice === 'drum') osc.frequency.exponentialRampToValueAtTime(hz * 0.72, t + 0.136)
    osc.detune.setValueAtTime(shape.drift ?? 0, t)
    osc.detune.linearRampToValueAtTime(0, t + attack * 0.93 + 0.012)
    if (sustained) {
      const rate = voice === 'bowed' ? 5.534 : 4.921
      const depth = voice === 'bowed' ? 6.24 : 3.82
      for (let i = t + attack + 0.107; i < end; i += 0.049)
        osc.detune.linearRampToValueAtTime(Math.sin((i - t) * rate * 2 * Math.PI) * depth, i)
    }
    // Plucked harmonics die away quickly. Sustained notes retain the
    // breath or bow throughout and release softly over the next beat.
    env.gain.setValueAtTime(0.00001, t)
    env.gain.linearRampToValueAtTime(volume, t + attack)
    if (sustained) {
      env.gain.linearRampToValueAtTime(volume * 0.762, t + played * 0.713)
      env.gain.linearRampToValueAtTime(volume * 0.398, t + played)
    } else if (voice === 'bass') {
      env.gain.exponentialRampToValueAtTime(volume * 0.231, t + played * 0.739)
    } else {
      env.gain.exponentialRampToValueAtTime(volume * 0.34, t + played * 0.294)
      env.gain.exponentialRampToValueAtTime(volume * 0.027, t + played)
    }
    env.gain.exponentialRampToValueAtTime(0.00001, end)
    osc.connect(env)
    const pan = c.createStereoPanner()
    pan.pan.value = n.pan
    env.connect(pan).connect(out)
    const tail: { out: AudioNode; twin?: OscillatorNode; end: number } = { out, end }
    this.tails.set(osc, tail)
    if (shape.companion) {
      const [ratio, v] = shape.companion
      const twin = c.createOscillator(),
        level = c.createGain()
      tail.twin = twin
      twin.frequency.value = Math.min(hz * ratio, 7200)
      level.gain.setValueAtTime(v, t)
      if (!sustained) level.gain.exponentialRampToValueAtTime(0.0001, t + played * 0.71)
      twin.connect(level).connect(env)
      twin.start(t)
      twin.stop(end + 0.01)
    }
    if (shape.air)
      this.hit(
        t,
        shape.air * volume,
        voice === 'drum' ? 680 : Math.min(4800, 970 + hz * 1.42),
        sustained ? 0.432 : 0.107,
        pan,
      )
    this.playing++
    this.top = Math.max(this.top, this.playing)
    osc.start(t)
    osc.stop(end + 0.025)
    osc.onended = () => {
      this.tails.delete(osc)
      this.playing--
      osc.disconnect()
      env.disconnect()
      pan.disconnect()
    }
  }
}

// Keep one transport on the audio clock. A channel belongs to one shore
// and fades out with its last ringing notes. No timers run while suspended.
export class VoyageMusic {
  private where = -1
  private next = 0
  private index = 0
  private previous = 0
  private channel?: GainNode
  private retiring?: GainNode
  private stress = 0
  private band: Ensemble
  get island() {
    return this.where
  }
  get level() {
    return this.stress
  }
  get peak() {
    return this.band.peak
  }
  get playing() {
    return this.band.active
  }
  constructor(
    private c: AudioContext,
    noise: AudioBuffer,
    private out: AudioNode,
  ) {
    this.band = new Ensemble(c, noise)
  }
  update(id: number, dark: boolean, threat: number, peaceful = false) {
    const t = this.c.currentTime
    const song = songs[id] ?? songs[0]
    if (this.where !== id || !this.channel) {
      if (this.retiring) this.band.fade(this.retiring, 0.026)
      if (this.channel) this.band.fade(this.channel)
      this.retiring = this.channel
      this.channel = this.c.createGain()
      this.channel.gain.setValueAtTime(this.where < 0 ? 0.474 : 0.094, t)
      this.channel.gain.setTargetAtTime(0.96, t, 0.313)
      this.channel.connect(this.out)
      this.next = t + 0.036
      this.where = id
      this.index = 0
    }
    const duration = clamp(t - this.previous, 0, 0.44)
    this.previous = t
    const goal = peaceful ? 0 : Math.max(song.tension * (dark ? 1 : 0.658), threat)
    this.stress += (goal - this.stress) * (1 - Math.exp(-duration * (goal > this.stress ? 3.83 : 0.774)))
    // Drop a missed attack after focus loss. Never play a stack of overdue
    // notes on the first slow frame after a WebGL scene change.
    if (this.next < t - 0.076) this.next = t + 0.024
    if (this.next > t + 0.167) return
    const notes = arrange(song, this.index, dark, this.stress)
    const at = Math.max(t + 0.005, this.next)
    for (const n of notes) this.band.sound(at, n, this.channel)
    this.next += eighth(song)
    this.index++
  }
}
