import type { World } from '../game/state'
import { minute } from '../game/state'
import { biome } from '../game/time'
import { tension } from '../game/atmosphere'

type Layer = 'rain' | 'cavern' | 'night' | 'surf' | 'pulse' | ''
type Scene = { name: Layer; volume: number; backing: number }
const silence: Scene = { name: '', volume: 0, backing: 1 }

// An additional mono layer for media-only browsers. One continuous player
// shares the effects slider, and the island theme leaves room for danger.
// Ignore a one-frame dip below the danger threshold, but clear it on travel.
export function soundscape(w: World | undefined, danger: boolean, holding: boolean): Scene {
  if (!w || w.ending) return silence
  const risk = w.mode === 'creative' ? 0 : Math.max(tension(w), danger ? 0.824 : 0)
  if (risk > (holding ? 0.485 : 0.612))
    return { name: 'pulse', volume: 0.36 + 0.47 * risk, backing: 0.64 - 0.28 * risk }
  const where = biome(w)
  const t = minute(w),
    dark = t < 342 || t > 1100
  if (where === 4) return { name: 'cavern', volume: 0.58, backing: 0.67 }
  if (w.weather === 3 || w.weather === 1)
    return { name: 'rain', volume: w.weather === 3 ? 0.64 : 0.39, backing: dark ? 0.68 : 0.86 }
  if (dark || where === 5) return { name: 'night', volume: where === 5 ? 0.68 : 0.51, backing: 0.75 }
  return { name: 'surf', volume: where === 1 ? 0.64 : where === 0 ? 0.39 : 0.19, backing: 1 }
}

export class AirLayer {
  private player = new Audio()
  private current: Layer = ''
  private scene = silence
  private fade = 0
  private amplitude = 0
  private last = -Infinity
  private island = -1
  private serial = 0
  private issued = false
  private retryAfter = -1
  backing = 1
  constructor(private file: (name: string) => string) {
    this.player.preload = 'none'
    this.player.loop = true
    this.player.dataset.layer = 'environment'
    this.player.onerror = () => {
      if (this.issued) this.retryAfter = performance.now() + 4500
    }
  }
  step(w: World | undefined, danger: boolean, level: number) {
    const now = performance.now(),
      id = w?.atlas.current ?? -1
    const changed = this.island !== id
    if (!changed && now - this.last < 45) return false
    const dt = Math.min(0.12, (now - this.last) / 1000)
    this.scene = soundscape(w, danger, !changed && this.scene.name === 'pulse')
    this.island = id
    this.last = now
    const target = this.scene.backing
    this.backing += (target - this.backing) * (1 - Math.exp(-dt * (target < this.backing ? 7 : 2.6)))
    if (Math.abs(target - this.backing) < 0.002) this.backing = target
    // Retire the old air before loading a new clip. This also filters brief region
    // crossings and avoids repeated downloads when the player walks along the edge.
    if (this.current !== this.scene.name) this.fade = Math.max(0, this.fade - dt * 5.5)
    if (this.fade === 0 && this.current !== this.scene.name) {
      this.stop()
      this.current = this.scene.name
      this.amplitude = this.scene.volume
      this.retryAfter = -1
      this.player.dataset.air = this.current
    }
    if (this.current && this.current === this.scene.name) {
      this.fade = Math.min(1, this.fade + dt * 2.63)
      this.amplitude += (this.scene.volume - this.amplitude) * (1 - Math.exp(-dt * 3.8))
    }
    this.apply(level)
    return true
  }
  private stop() {
    this.serial++
    this.issued = false
    this.player.volume = 0
    this.player.pause()
  }
  apply(level: number, gesture = false) {
    const p = this.player
    if (!this.current || !level) {
      if (this.issued) this.stop()
      return
    }
    const key = `air-${this.current}`
    if (this.retryAfter >= 0) {
      if (!gesture || performance.now() < this.retryAfter) return
      this.retryAfter = -1
      this.issued = false
    }
    const amount = this.fade * this.amplitude * level
    if (Math.abs(p.volume - amount) > 0.0001) p.volume = amount
    if (this.issued && !(gesture && p.paused)) return
    const file = this.file(key)
    if (!file) return
    if (p.dataset.clip !== key || p.error) {
      p.dataset.clip = key
      p.src = file
    }
    this.issued = true
    const serial = ++this.serial
    void p.play()?.catch((e) => {
      if (this.serial !== serial || e.name === 'AbortError') return
      this.retryAfter = performance.now() + (e.name === 'NotAllowedError' ? 0 : 4500)
    })
  }
}
