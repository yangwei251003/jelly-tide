import type { CDPSession } from '@playwright/test'
import type { Point } from '../../src/core/math'
import { Pilot, expect } from './pilot'

// The same itinerary can be replayed through the portrait HUD. The planner keeps
// its existing action names, but no mouse/keyboard fallback exists on this path.
export class PhonePilot extends Pilot {
  private cdp?: CDPSession
  private position = ''
  private centre?: { x: number; y: number; radius: number }

  async instrument() {
    this.cdp = await this.page.context().newCDPSession(this.page)
    const input = await this.page.evaluateHandle(() => {
      const counts = { touch: 0, otherPointers: 0, keys: 0, stick: 0, attack: 0, chart: 0 }
      window.addEventListener(
        'keydown',
        (ev) => {
          if (ev.isTrusted) counts.keys++
        },
        true,
      )
      window.addEventListener(
        'pointerdown',
        (ev) => {
          if (!ev.isTrusted) return
          if (ev.pointerType !== 'touch') {
            counts.otherPointers++
            return
          }
          counts.touch++
          const el = ev.target
          if (el instanceof Element) {
            if (el.closest('[data-joy]')) counts.stick++
            if (el.closest('[data-act=attack]')) counts.attack++
            if (el.closest('[data-chart]')) counts.chart++
          }
        },
        true,
      )
      return counts
    })
    return async () => {
      const counts = await input.jsonValue()
      console.log('竖屏触控汇总', JSON.stringify(counts))
      expect(counts.keys).toBe(0)
      expect(counts.otherPointers).toBe(0)
      expect(counts.touch).toBeGreaterThan(300)
      expect(counts.attack).toBeGreaterThan(0)
      expect(counts.chart).toBeGreaterThan(0)
      await input.dispose()
      await this.cdp?.detach()
    }
  }
  override async click(act: string) {
    await this.button(act).tap()
  }
  override async snap(name: string) {
    await super.snap(`touch-${name}`)
  }
  override async press(key: string) {
    if (key === 'g') {
      await this.click('map')
      return this.click('atlas')
    }
    if (key === 's') {
      await this.direction(['s'])
      await this.frames(2)
      return this.direction([])
    }
    const actions: Record<string, string> = {
      Tab: 'bag',
      Escape: 'back',
      c: 'craft',
      b: 'buildMenu',
      j: 'book',
      e: 'use',
      m: 'map',
      f: 'attack',
      h: 'rest',
    }
    const act = actions[key]
    if (!act) throw Error(`未知触控操作 ${key}`)
    return this.click(act)
  }
  override async chart(p: Point) {
    await this.clear()
    await this.click('map')
    const chart = this.page.locator('[data-chart]')
    const position = await chart.evaluate(
      (el, v) => ({
        x: el.clientLeft + ((v.x + 28.8) * el.clientWidth) / 57.6,
        y: el.clientTop + ((v.z + 28.8) * el.clientHeight) / 57.6,
      }),
      p,
    )
    await chart.tap({ position })
  }
  async direction(keys: string[]) {
    if (!this.cdp) throw Error('触屏未启动')
    const pos = keys.join('')
    if (this.position === pos) return
    if (!keys.length) {
      await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      this.position = ''
      return
    }
    if (!this.position) {
      const rect = await this.page.locator('[data-joy]').boundingBox()
      if (!rect) throw Error('没有摇杆')
      const { x, y, width, height } = rect
      this.centre = { x: x + width / 2, y: y + height / 2, radius: width * 0.36 }
      await this.cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: this.centre.x, y: this.centre.y, id: 1 }],
      })
    }
    const { x, y, radius } = this.centre!
    const vector = (a: string, b: string) => Number(keys.includes(a)) - Number(keys.includes(b))
    const reach = radius / Math.sqrt(keys.length)
    await this.cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ id: 1, x: x + reach * vector('d', 'a'), y: y + reach * vector('s', 'w') }],
    })
    this.position = pos
  }
}
