import { test as base, expect, type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import type { Point } from '../../src/core/math'
import type { World } from '../../src/game/state'
import type {} from '../../src/probe'
export { expect }
// The optional slow-host profile only extends Playwright observation.
// Simulation speed and the game's real-time timers stay unchanged.
export const slowHost = process.env.TIDE_SLOW_DEVICE === '1'
export class Pilot {
  errors: string[] = []
  warnings: string[] = []
  constructor(public page: Page) {
    page.on('pageerror', (e) => this.errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') this.errors.push(m.text())
      if (m.type() === 'warning') this.warnings.push(m.text())
    })
    page.on('response', (r) => {
      if (r.status() >= 400) this.errors.push(`${r.status()} ${r.url()}`)
    })
  }
  async home() {
    await this.page.goto('/?qa')
    await this.ready()
  }
  async ready() {
    await this.page.waitForFunction(() => !!window.tide && !document.querySelector('#boot'), undefined, {
      timeout: slowHost ? 98000 : 20000,
    })
  }
  button(act: string) {
    return this.page.locator(`[data-act="${act}"]:not([inert] *)`).first()
  }
  async click(act: string) {
    await this.button(act).click()
  }
  async press(key: string) {
    await this.page.keyboard.press(key)
  }
  async frames(n = 12) {
    await this.page.evaluate(async (count) => {
      for (let i = 0; i < count; i++) await new Promise<void>((r) => requestAnimationFrame(() => r()))
    }, n)
  }
  async snap(name: string) {
    if (!process.env.TIDE_SHOTS) return
    await this.frames(18)
    await mkdir('docs/screenshots', { recursive: true })
    await this.page.screenshot({ path: `docs/screenshots/${name}.png` })
  }
  async newGame(mode = 'survival', seed = 842719) {
    await this.click(`new:${mode}`)
    await this.page.locator('[data-field=seed]').fill(String(seed))
    await this.click('create')
    await this.page.waitForFunction((desired) => window.tide.state().mode === desired, mode)
    await this.land()
    await this.frames(4)
  }
  async land() {
    if (await this.page.locator('#ui[data-lens="intro"]').count()) await this.click('land')
    await this.page.waitForFunction(() => !window.tide.expedition().lens)
  }
  async state() {
    return this.page.evaluate(() => window.tide.state())
  }
  async world(): Promise<World> {
    return this.page.evaluate(() => window.tide.world()!)
  }
  async menu(s: string) {
    await this.page.waitForFunction((screen) => window.tide.state().screen === screen, s, {
      timeout: slowHost ? 36000 : 7500,
    })
  }
  async clear() {
    for (let i = 0; i < 8; i++) {
      const s = await this.state()
      if (!s.screen || s.screen === 'end' || s.screen === 'rescue') return
      await this.press('Escape')
    }
  }
  async chart(p: Point) {
    await this.clear()
    await this.press('m')
    const map = this.page.locator('[data-chart]')
    await map.waitFor()
    const xy = await map.evaluate(
      (el, v) => ({
        x: el.clientLeft + ((v.x + 28.8) * el.clientWidth) / 57.6,
        y: el.clientTop + ((v.z + 28.8) * el.clientHeight) / 57.6,
      }),
      p,
    )
    await map.click({ position: xy })
  }
  async id(id: string, h = 0.5) {
    const xy = await this.page.evaluate((data) => window.tide.id(data.id, data.h), { id, h })
    if (!xy) throw Error(`画面中没有 ${id}`)
    return xy
  }
  async canvas(id: string, h = 0.5) {
    const { x, y } = await this.id(id, h)
    await this.page.mouse.click(x, y)
  }
  async clickWorld(p: Point) {
    const xy = await this.page.evaluate((v) => window.tide.project(v), p)
    await this.page.mouse.click(xy.x, xy.y)
  }
  async walk() {
    await this.page.waitForFunction(
      () => {
        const s = window.tide.state()
        return s.path === 0 || s.threat || s.screen !== ''
      },
      undefined,
      { timeout: slowHost ? 99000 : 18000 },
    )
  }
  async lesson(n: number) {
    await this.page.waitForFunction((next) => window.tide.state().lesson === next, n)
  }
  async tutorial() {
    await this.click('showMove')
    await this.lesson(1)
    await this.click('travel:start-wood')
    await this.click('gather:start-wood')
    await this.click('axeHelp')
    await this.click('gather:start-stone')
    await this.click('axeHelp')
    await this.click('craft:axe')
    await this.clear()
    await this.click('rest')
    await this.click('sleep:2')
    await this.click('book')
    await this.lesson(5)
    await this.clear()
  }
  async noOverflow() {
    const problems = await this.page.evaluate(() => {
      const bad: string[] = []
      const targets = document.querySelectorAll<HTMLElement>(
        '.panel,.scroll,.edit-tools,.top-world,.belt,.editor-panel,.builder,.photo-ui,.top-stats,.top-stats>div,.start-wrap',
      )
      for (const el of targets) {
        if (el.closest('[inert]') || el.offsetWidth === 0) continue
        const r = el.getBoundingClientRect()
        // In landscape the warning is anchored to the vitals but drawn beside
        // them. Check its own viewport bounds, text and hit area separately.
        const note = el.querySelector<HTMLElement>(':scope > #weather-note')
        const beside = note?.offsetWidth && getComputedStyle(note).position === 'absolute'
        if (beside) {
          const button = note.querySelector('button')
          if (!button || note.getBoundingClientRect().left < r.right - 1) bad.push('weather position')
          if (button) {
            const b = button.getBoundingClientRect()
            if (!button.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)))
              bad.push('weather hit')
            const range = document.createRange()
            range.selectNodeContents(button.querySelector('span') ?? button)
            for (const line of range.getClientRects()) {
              if (
                line.left < b.left - 1 ||
                line.right > b.right + 1 ||
                line.top < b.top - 1 ||
                line.bottom > b.bottom + 1
              )
                bad.push('weather text')
            }
          }
          for (const cell of el.querySelectorAll<HTMLElement>(':scope > div:not(#weather-note)')) {
            if (!cell.offsetWidth) continue
            const c = cell.getBoundingClientRect()
            if (c.left < r.left - 1 || c.right > r.right + 1) bad.push(`vitals column ${cell.id}`)
          }
        }
        if (
          (!beside && el.clientWidth + 3 < el.scrollWidth) ||
          r.x < -1 ||
          r.right > innerWidth + 2 ||
          r.top < -2 ||
          r.bottom > innerHeight + 2
        )
          bad.push(
            `${el.className} ${[r.left, r.top, r.right, r.bottom, el.scrollWidth, el.clientWidth].join('/')}`,
          )
      }
      return bad
    })
    expect(problems).toEqual([])
  }
}
export const test = base.extend<{ pilot: Pilot }>({
  pilot: async ({ page }, use) => {
    const p = new Pilot(page)
    await p.home()
    await use(p)
    expect(p.errors, '控制台、异常和网络').toEqual([])
    expect(p.warnings, 'WebGL 和页面警告').toEqual([])
  },
})
