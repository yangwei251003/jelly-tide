import { AirLayer } from './soundscape'
import type { World } from '../game/state'
import type { Options } from '../game/save'
import type { Cue } from '../game/events'

const alias: Partial<Record<Cue, string>> = { save: 'wake', build: 'make', warn: 'guard', dash: 'swing' }
type Effect = Cue | 'paddle' | 'alarm' | 'gel' | 'gel-small' | 'gel-deep'
const gain = (v: number) => Math.min(1, Math.max(v, 0)) ** 1.65

// Audio URLs are just strings. Browsers with working Web Audio don't fetch any
// of these files. The alternate player only starts inside a player's gesture.
export class Recordings {
  private air: AirLayer
  private theme = new Audio()
  private effects = new Map<string, HTMLAudioElement>()
  // Only the four short interface sounds can stay decoded between taps.
  private buttons = new Map<string, HTMLAudioElement>()
  private requested = new WeakMap<HTMLAudioElement, number>()
  private enabled = false
  private userRetry = false
  private until = 0
  private last = -Infinity
  private lastSpring = -Infinity
  private dimmed = false
  private issued = false
  private track = -1
  private id = 0
  constructor(
    private options: Options,
    private file: (name: string) => string,
  ) {
    this.air = new AirLayer(file)
    this.theme.loop = true
    this.theme.preload = 'none'
    this.theme.onerror = () => {
      if (!this.issued) return
      this.userRetry = true
      this.until = performance.now() + 4500
    }
  }
  get running() {
    return this.enabled && !this.options.muted && (!this.theme.paused || this.effects.size > 0)
  }
  get failed() {
    return this.theme.error || this.userRetry
  }
  get island() {
    return this.track
  }
  private get playing() {
    return this.enabled && !document.hidden && !this.options.muted && this.options.volume > 0
  }
  private level(music: boolean) {
    const o = this.options
    return this.playing
      ? gain(o.volume) *
          gain(music ? o.music : o.effects) *
          (music ? this.air.backing * (this.dimmed ? 0.18 : 1) : 1)
      : 0
  }
  unlock() {
    if (document.hidden || this.options.muted) return
    this.enabled = true
    if (this.issued && this.theme.paused && !this.userRetry) this.issued = false
    if (this.userRetry && performance.now() >= this.until) {
      if (this.theme.error) this.track = -1
      this.userRetry = false
      this.issued = false
    }
    this.apply(true)
  }
  hide() {
    this.enabled = false
    this.apply()
  }
  apply(gesture = false) {
    const fx = this.level(false)
    this.air.apply(fx * (this.dimmed ? 0.21 : 1), gesture)
    for (const v of this.effects.values()) {
      v.volume = fx
      if (!fx) v.pause()
    }
    if (!fx) this.effects.clear()
    const bg = this.level(true)
    const audio = this.theme
    audio.volume = bg
    if (!bg) {
      this.issued = false
      audio.pause()
      return
    }
    if (this.track !== this.id) {
      audio.pause()
      audio.src = this.file(`isle-${String(this.id).padStart(2, '0')}`)
      this.track = this.id
      this.userRetry = false
      this.issued = false
    }
    if (this.issued || this.userRetry) return
    this.issued = true
    const track = this.track
    void audio.play()?.catch((err) => {
      if (track !== this.track || !this.issued || err.name === 'AbortError') return
      this.userRetry = true
      this.until = performance.now() + (err.name === 'NotAllowedError' ? 0 : 4500)
    })
  }
  update(w: World | undefined, danger: boolean) {
    const id = w?.atlas.current ?? 0
    this.id = id
    const dimmed = this.effects.has('alarm')
    if (this.enabled && this.air.step(w, danger, this.level(false) * (dimmed ? 0.21 : 1))) {
      const volume = this.level(true)
      if (Math.abs(volume - this.theme.volume) > 0.0001) this.theme.volume = volume
    }
    if (this.track !== id || dimmed !== this.dimmed) {
      this.dimmed = dimmed
      if (this.playing && this.options.music) this.apply()
    }
  }
  spring(size: number) {
    const now = performance.now()
    if (now - this.lastSpring < 67) return
    this.lastSpring = now
    this.play(size < 0.8 ? 'gel-small' : size > 1 ? 'gel-deep' : 'gel')
  }
  play(cue: Effect) {
    const volume = this.level(false)
    if (!volume) return
    const time = performance.now()
    if (cue === 'tap' && time - this.last < 45) return
    this.last = time
    const key = alias[cue as Cue] ?? cue
    const url = this.file(key)
    if (!url) return
    const button = key === 'tap' || key === 'gel' || key === 'gel-small' || key === 'gel-deep'
    const old = this.effects.get(key)
    if (old && button && !old.paused && !old.error && old.readyState < 2) {
      // A burst of touches while loading still produces at most one sound.
      this.requested.set(old, time)
      return
    }
    if (old) {
      old.pause()
      this.effects.delete(key)
    }
    if (this.effects.size >= 4) {
      for (const [name, el] of this.effects) {
        if (name === 'alarm') continue
        el.pause()
        this.effects.delete(name)
        break
      }
    }
    const cached = this.buttons.get(key)
    const reuse = cached && !cached.error && cached.readyState >= 2
    const player = reuse ? cached : new Audio()
    if (reuse) player.currentTime = 0
    this.requested.set(player, time)
    player.volume = volume
    const drop = () => {
      if (player.onended !== drop) return
      if (player.error && this.buttons.get(key) === player) this.buttons.delete(key)
      if (this.effects.get(key) === player) this.effects.delete(key)
      player.onended = player.onerror = player.onplaying = null
    }
    player.onended = player.onerror = drop
    player.onplaying = () => {
      if (button && this.effects.get(key) === player) this.buttons.set(key, player)
      // Never play a late warning or a whole train of clicks after reconnect.
      if (
        !this.playing ||
        this.effects.get(key) !== player ||
        performance.now() - (this.requested.get(player) ?? time) > (cue === 'alarm' ? 780 : 510)
      ) {
        player.pause()
        drop()
      }
    }
    this.effects.set(key, player)
    if (!reuse) player.src = url
    void player.play()?.catch(drop)
  }
}
