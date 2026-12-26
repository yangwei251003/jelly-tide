import { it, expect } from 'vitest'
import { TouchResolution } from '../../src/render/resolution'

function stream(b: TouchResolution, rate: number, seconds: number) {
  let toggles = 0
  for (let i = 0; i < Math.round(seconds * rate); i++) if (b.sample(1 / rate)) toggles++
  return toggles
}
it('中画质在持续低帧率下才降采样，保留稳定的 30 Hz 档位', () => {
  const b = new TouchResolution()
  expect(b.limit).toBe(1.22)
  expect(stream(b, 60, 2)).toBe(0)
  b.sample(0.1)
  b.sample(0.5)
  b.sample(0)
  expect(stream(b, 30, 5)).toBe(0)
  expect(stream(b, 17, 7)).toBe(2)
  expect(b.limit).toBe(0.86)
  expect(b.filter).toBe(false)
  expect(stream(b, 21, 11)).toBe(0)
  expect(stream(b, 60, 5)).toBe(0)
  expect(stream(b, 60, 8)).toBe(1)
  expect(b.filter).toBe(true)
  expect(b.limit).toBe(1)
  expect(stream(b, 60, 11)).toBe(1)
  expect(b.limit).toBe(1.22)
})
it('提档后若马上掉帧，延后下一次提档。切换用户画质会还原预算', () => {
  const b = new TouchResolution()
  expect(stream(b, 20, 2.25)).toBe(1)
  expect(stream(b, 60, 11)).toBe(1)
  // The first sample window still contains fast frames from before the drop.
  expect(stream(b, 20, 3.25)).toBe(1)
  expect(stream(b, 60, 13)).toBe(0)
  expect(b.limit).toBe(1)
  b.reset()
  expect(b.limit).toBe(1.22)
  expect(stream(b, 120, 3)).toBe(0)
})
