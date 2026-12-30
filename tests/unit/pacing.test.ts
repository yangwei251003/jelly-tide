import { expect, it } from 'vitest'
import { FramePacer } from '../../src/render/pacing'
import { defaults, prefix, Shelf } from '../../src/game/save'

it('省电模式下 50 到 144 Hz 显示屏每秒约 30 次画面提交，渲染时间不倒退也不漂移', () => {
  for (const hz of [50, 59.94, 60, 75, 90, 120, 144]) {
    const p = new FramePacer()
    let count = 0,
      clock = 0
    const frames = Math.round(120 * hz)
    for (let i = 0; i < frames; i++) {
      const delta = p.take(1 / hz, true)
      if (delta < 0) continue
      count++
      clock += delta
    }
    expect(Math.abs(count - 3600)).toBeLessThan(2)
    expect(Math.abs(clock - frames / hz)).toBeLessThan(0.035)
  }
})
it('同一刷新节奏下任务偶尔晚到，仍稳定每两个屏幕刷新提交一次', () => {
  const pacer = new FramePacer()
  let previous = 0,
    shown = 0
  pacer.take(0, true, 0)
  for (let i = 1; i <= 1200; i++) {
    const stamp = (i * 1000) / 60
    const entry = stamp + [1, 10, 2, 9, 0, 5, 7][i % 7]
    const elapsed = pacer.take((entry - previous) / 1000, true, stamp)
    previous = entry
    if (elapsed < 0) continue
    expect(i % 2).toBe(0)
    expect(elapsed).toBeCloseTo(1 / 30, 5)
    shown++
  }
  expect(shown).toBe(600)
})

it('转屏和截图强制重绘，不补放卡顿帧。低刷新率设备不额外跳帧', () => {
  const p = new FramePacer()
  expect(p.take(0, true)).toBe(0)
  expect(p.take(1 / 60, true)).toBe(-1)
  expect(p.take(1 / 60, false)).toBeCloseTo(1 / 30)
  expect(p.take(1 / 60, true)).toBe(-1)
  expect(p.take(0.5, true)).toBe(0.1)
  expect(p.take(1 / 90, true)).toBe(-1)
  expect(p.take(0, true)).toBe(0)
  for (let i = 0; i < 60; i++) expect(p.take(1 / 22, true)).toBeCloseTo(1 / 22)
  for (let i = 0; i < 60; i++) expect(p.take(1 / 120, false)).toBeCloseTo(1 / 120)
})
it('迁移时保留旧画质、音量和已关闭的触感。省电设置可单独保留且不改变游戏存档', () => {
  const id = `${prefix}settings`
  const previous = { ...defaults, quality: 'medium', volume: 0.13, haptic: false, saver: undefined }
  const data = new Map([
    [id, JSON.stringify(previous)],
    [prefix + 1, 'unchanged'],
  ])
  const db = new Shelf({
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  })
  expect(db.options()).toEqual({ ...previous, saver: false })
  db.settings({ ...db.options(), saver: true })
  expect(db.options()).toEqual({ ...previous, saver: true })
  expect(data.get(prefix + 1)).toBe('unchanged')
})
