import type { CDPSession } from '@playwright/test'
import type { Point } from '../../src/core/math'
import { Pilot, expect } from './pilot'

// A fixed HUD target is often ready long before the next Playwright stability
// sample on software WebGL. Verify its actual hit point before sending a trusted
// touch. Keep the locator's normal scrolling and retry behaviour for panels.
export async function tapHud(p: Pilot, act: string): Promise<void> {
  const target = await p.page.evaluate((action) => {
    for (const el of document.querySelectorAll<HTMLButtonElement>(
      `button[data-act="${action}"]:enabled:not([inert] *)`,
    )) {
      if (el.closest('#dialogs')) continue
      const rect = el.getBoundingClientRect()
      const x = rect.x + rect.width / 2
      const y = rect.y + rect.height / 2
      if (rect.width > 0 && rect.height > 0 && el.contains(document.elementFromPoint(x, y))) return { x, y }
    }
  }, act)
  if (target) return p.page.touchscreen.tap(target.x, target.y)
  await p.button(act).tap()
}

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
  override async click(act: string): Promise<void> {
    if (['attack', 'map', 'bag', 'use', 'craft', 'rest', 'book', 'buildMenu'].includes(act))
      return tapHud(this, act)
    await this.button(act).tap()
  }
  override async snap(name: string) {
    await super.snap(`touch-${name}`)
  }
  override async press(key: string): Promise<void> {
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
