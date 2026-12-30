import { describe, expect, it } from 'vitest'
import { GelResponse } from '../../src/game/gel'
import { step } from '../../src/core/math'
import { deckHeight } from '../../src/game/structures'
import { makeWorld } from '../../src/game/state'
import { baseY } from '../../src/game/editor'
import { surfaceY } from '../../src/game/elastic'
import { decode } from '../../src/game/save'

describe('潮团受力与衰减', () => {
  it('同一帧轻点，先受压再过冲，弱动态保留反馈', () => {
    const gel = new GelResponse()
    gel.compress(0.5)
    gel.release()
    const m = []
    for (let i = 0; i < 120; i++) {
      gel.stepContact()
      const a = gel.scale(0, false),
        b = gel.scale(0, true)
      expect(Math.abs(b.y - 1)).toBeLessThanOrEqual(Math.abs(a.y - 1))
      expect(a.y * a.radius * a.radius).toBeCloseTo(1, 8)
      m.push(a.y)
    }
    expect(Math.min(...m.slice(0, 7))).toBeLessThan(0.933)
    expect(Math.max(...m.slice(7, 25))).toBeGreaterThan(1.018)
    expect(Math.max(...m.slice(60).map((y) => Math.abs(1 - y)))).toBeLessThan(0.003)
    expect(Math.abs(gel.rim.value)).toBeLessThan(0.001)
    console.log('单帧轻点', Math.min(...m), Math.max(...m), m.at(-1))
  })
  it.each([15, 30, 60, 90, 120, 144])('%i Hz 帧率下持续重按、三轴猛拉和松手', (hz) => {
    const gel = new GelResponse()
    let rest = 0
    function frame() {
      rest += 1 / hz
      while (rest + 1e-10 >= step) {
        gel.stepContact()
        rest -= step
      }
    }
    gel.compress(1)
    for (let i = 0; i < hz; i++) frame()
    expect(gel.dent.value).toBeCloseTo(0.288 * 1.28, 2)
    gel.stretch(-100, 4, 6, 1)
    for (let i = 0; i < hz; i++) frame()
    const displacement = gel.pull[0].value
    expect(displacement).toBeLessThan(-0.5)
    gel.release()
    const seq: number[] = []
    for (let i = 0; i < 2 * hz; i++) {
      frame()
      seq.push(gel.pull[0].value)
    }
    expect(Math.max(...seq)).toBeGreaterThan(0.12)
    expect(Math.max(...seq.slice(hz).map(Math.abs))).toBeLessThan(0.006)
    expect(Math.abs(gel.rim.value)).toBeLessThan(0.001)
    console.log('三轴猛拉', hz, displacement, Math.max(...seq), seq.at(-1))
  })
  it('交替按住和快甩 240 次，停止后不留偏移', () => {
    const gel = new GelResponse()
    let peak = 0
    for (let i = 0; i < 240; i++) {
      gel.compress(i % 2 ? 1 : 0)
      for (let n = 0; n < i % 13; n++) {
        gel.stretch(300 * Math.sin(i), -300, 300 * Math.cos(i), 0.84)
        gel.stepContact()
        const a = gel.scale(0, false)
        expect(a.y * a.radius * a.radius).toBeCloseTo(1, 8)
        peak = Math.max(peak, Math.hypot(...gel.pull.map((s) => s.value)))
      }
      gel.release()
      gel.stepContact()
    }
    for (let i = 0; i < 180; i++) gel.stepContact()
    expect(peak).toBeLessThan(1.3)
    for (const s of [gel.squish, gel.rim, gel.dent, ...gel.pull]) {
      expect(Math.abs(s.value)).toBeLessThan(0.0001)
      expect(Math.abs(s.velocity)).toBeLessThan(0.0001)
    }
  })
})

it('旧档的码头在抬高的海岸上仍有完整桥面，脚底跟随桥板', () => {
  for (const seed of [1, 1337, 842719, 4294967295]) {
    const w = decode(JSON.stringify(makeWorld('survival', seed)))
    const o = w.objects.find((m) => m.id === 'jetty')!
    o.fixedY = 0.532
    const h = baseY(w, o)
    for (let n = -3; n <= 3; n++) {
      const along = 0.49 * o.scale * n
      const p = { x: o.x + Math.sin(o.angle) * along, z: o.z + Math.cos(o.angle) * along }
      const height = surfaceY(w.ground, p.x, p.z)
      expect(h).toBeGreaterThan(height)
      expect(deckHeight(w, p, height)).toBeCloseTo(h + 0.032 * o.scale, 5)
    }
  }
})
