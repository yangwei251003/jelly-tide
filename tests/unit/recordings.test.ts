import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Recordings } from '../../src/assets/recordings'
import { defaults } from '../../src/game/save'

// A decoder under test control. Browser playback is exercised separately with check-gel.
const created: Clip[] = []
let now = 0
class Clip {
  dataset: Record<string, string> = {}
  src = ''
  paused = true
  readyState = 0
  volume = 1
  currentTime = 0
  error: object | null = null
  starts = 0
  onplaying: (() => void) | null = null
  onended: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor() {
    created.push(this)
  }
  play() {
    this.starts++
    this.paused = false
    return Promise.resolve()
  }
  pause() {
    this.paused = true
  }
  ready() {
    this.readyState = 4
    this.onplaying?.()
  }
  end() {
    this.currentTime = 0.6
    this.paused = true
    this.onended?.()
  }
}
function panel() {
  const settings = { ...defaults, music: 0 }
  const sound = new Recordings(settings, (name) => name)
  sound.unlock()
  return { settings, sound }
}
const uiSounds = () => created.filter((c) => !!c.src && !c.src.startsWith('isle-'))

beforeEach(() => {
  created.length = 0
  now = 0
  vi.stubGlobal('document', { hidden: false })
  vi.stubGlobal('Audio', Clip)
  vi.spyOn(performance, 'now').mockImplementation(() => now)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('浏览器备用按键音', () => {
  it('快速返回后 67 ms 内不堆叠按键声，到时可再次播放', () => {
    const { sound } = panel()
    sound.spring(1)
    now += 66
    sound.spring(1.34)
    expect(uiSounds().map((c) => c.src)).toEqual(['gel'])
    now += 1
    sound.spring(1.34)
    expect(uiSounds().map((c) => c.src)).toEqual(['gel', 'gel-deep'])
  })
  it('同一个按键在加载中只请求一次，只响应最近的一次操作', () => {
    const { sound } = panel()
    sound.spring(1)
    const first = uiSounds()[0]
    for (let i = 1; i <= 15; i++) {
      now = 90 * i
      sound.spring(1)
    }
    expect(uiSounds()).toHaveLength(1)
    expect(first.starts).toBe(1)
    now += 140
    first.ready()
    expect(first.paused).toBe(false)
    first.end()
    now += 900
    sound.spring(1)
    expect(uiSounds()).toHaveLength(1)
    expect(first.currentTime).toBe(0)
    expect(first.starts).toBe(2)
  })
  it('太迟到达时不补响，下次点击不用重新解码，静音与切后台仍立即停止', () => {
    const { sound, settings } = panel()
    sound.spring(1.34)
    const first = uiSounds()[0]
    now += 530
    first.ready()
    expect(first.paused).toBe(true)
    now += 100
    sound.spring(1.34)
    first.ready()
    expect(first.starts).toBe(2)
    expect(first.paused).toBe(false)
    settings.muted = true
    sound.apply()
    expect(first.paused).toBe(true)
    now += 500
    sound.spring(1.34)
    expect(first.starts).toBe(2)
    settings.muted = false
    sound.unlock()
    now += 500
    sound.spring(1.34)
    first.ready()
    expect(first.starts).toBe(3)
    sound.hide()
    expect(first.paused).toBe(true)
    now += 1000
    sound.spring(1.34)
    expect(first.starts).toBe(3)
  })
  it('四种界面音使用独立播放器，解码出错后重新取样', () => {
    const { sound } = panel()
    for (let i = 0; i < 6; i++) {
      for (const key of ['tap', 'gel-small', 'gel', 'gel-deep'] as const) {
        now += 150
        sound.play(key)
        const n = uiSounds().find((c) => c.src === key)!
        n.ready()
        expect(n.starts).toBe(i + 1)
        n.end()
      }
    }
    expect(uiSounds()).toHaveLength(4)
    now += 230
    sound.play('gel')
    const one = uiSounds().find((c) => c.src === 'gel')!
    one.error = { code: 3 }
    one.onerror?.()
    now += 100
    sound.play('gel')
    expect(uiSounds()).toHaveLength(5)
    expect(uiSounds().at(-1)?.src).toBe('gel')
    expect(uiSounds().at(-1)?.starts).toBe(1)
  })
})
