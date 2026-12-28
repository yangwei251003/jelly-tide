import { describe, it, expect, vi, afterEach } from 'vitest'
import { AirLayer, soundscape } from '../../src/assets/soundscape'
import { makeWorld } from '../../src/game/state'

describe('录制环境声', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  function testLayer() {
    let now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const plays: string[] = []
    const errors: ((reason: unknown) => void)[] = []
    class Track {
      static last: Track
      paused = true
      dataset: Record<string, string> = {}
      volume = 1
      constructor() {
        Track.last = this
      }
      play() {
        this.paused = false
        plays.push(this.dataset.air)
        return new Promise<void>((_, fail) => errors.push(fail))
      }
      pause() {
        this.paused = true
      }
    }
    vi.stubGlobal('Audio', Track)
    const layer = new AirLayer((name) => name)
    const w = makeWorld('survival', 842719)
    w.clock = 733
    w.weather = 0
    const tick = (times = 1, level = 0.23, danger = false) => {
      for (let i = 0; i < times; i++) {
        now += 50
        layer.step(w, danger, level)
      }
    }
    return { w, tick, layer, plays, errors, track: Track.last }
  }
  it('天色、天气、近敌和退出世界依次改变声源，创造档忽略危险', () => {
    const w = makeWorld('survival', 842719)
    w.weather = 0
    w.clock = 749
    const day = soundscape(w, false, false)
    expect(day.name).toBe('surf')
    w.clock = 1310
    expect(soundscape(w, false, false).name).toBe('night')
    expect(soundscape(w, false, false).backing).toBeLessThan(day.backing)
    w.weather = 3
    expect(soundscape(w, false, false).name).toBe('rain')
    expect(soundscape(w, true, false).name).toBe('pulse')
    expect(soundscape(w, false, true).name).toBe('rain')
    expect(soundscape(undefined, true, true).name).toBe('')
    const sandbox = makeWorld('creative', 842719)
    sandbox.weather = 3
    expect(soundscape(sandbox, true, true).name).toBe('rain')
  })
  it('过滤短暂的过界，音效归零会立刻停播，静音时不载入新的环境', () => {
    const { w, tick, layer, plays, track } = testLayer()
    tick(24)
    expect(plays).toEqual(['surf'])
    const full = track.volume
    w.weather = 3
    tick(1)
    expect(track.volume).toBeLessThan(full)
    w.weather = 0
    tick(12)
    expect(plays).toEqual(['surf'])
    w.weather = 3
    tick(12)
    expect(plays).toEqual(['surf', 'rain'])
    layer.apply(0)
    expect(track.paused).toBe(true)
    tick(22, 0, true)
    expect(plays).toHaveLength(2)
    layer.apply(0.23, true)
    expect(plays).toEqual(['surf', 'rain', 'pulse'])
    expect(track.paused).toBe(false)
    expect(layer.backing).toBeLessThan(0.5)
  })
  it('旧的播放失败不会阻断新场景，权限拒绝等待手势，断网延迟重试', async () => {
    const { w, tick, layer, plays, errors, track } = testLayer()
    tick(10)
    w.clock = 1320
    tick(10)
    errors[0]({ name: 'NotSupportedError' })
    await Promise.resolve()
    expect(plays).toEqual(['surf', 'night'])
    errors[1]({ name: 'NotAllowedError' })
    track.paused = true
    await Promise.resolve()
    tick(40)
    expect(plays).toHaveLength(2)
    layer.apply(0.23, true)
    expect(plays).toHaveLength(3)
    errors[2]({ name: 'NetworkError' })
    track.paused = true
    await Promise.resolve()
    tick(14)
    layer.apply(0.23, true)
    expect(plays).toHaveLength(3)
    tick(100)
    expect(plays).toHaveLength(3)
    layer.apply(0.23, true)
    expect(plays).toHaveLength(4)
  })
})
