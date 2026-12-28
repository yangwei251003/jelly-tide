import outline from '../art/alarm-preview.webp?inline'
import panic from '../art/alarm.webp'
import { titles } from '../game/encounter'
import { charts } from '../data/charts'
import { btn, keycap } from './parts'
import type { Game } from '../game/game'
import type { App } from '../app'
import { pulse } from './contact'

const face = new Image()
face.decoding = 'async'
export function prepareAlarm(game: Game) {
  const id = game.w.atlas.current
  // The tower cannot be reached before the first pass. Avoid competing
  // with the pocket and terrain sheets on a cold start.
  if (!id && !game.w.gates.some(Boolean)) return
  if (game.w.mode === 'survival' && titles[id] && !game.w.passage.frights.includes(id) && !face.src) {
    face.fetchPriority = 'low'
    face.src = panic
    void face.decode().catch(() => {})
  }
}
export class Encounter {
  private timer = 0
  private get holder() {
    return document.getElementById('survey')!
  }
  constructor(private app: App) {}
  begin(game: Game) {
    const a = this.app
    a.input.clear()
    a.hint()
    a.toast('')
    a.screen.inert = true
    a.root.dataset.lens = 'alarm'
    const id = game.w.atlas.current
    const back = id ? '靠岸点' : '营地'
    const reduced = a.options.reduced || matchMedia('(prefers-reduced-motion:reduce)').matches
    this.holder.innerHTML = `<div class="ambush" role="alertdialog" aria-modal="true" aria-labelledby="alarmName" aria-describedby="alarmInfo" tabindex="-1">
     <div class="closeup"><img alt="惊惧的船员" src="${face.complete && face.naturalWidth ? panic : outline}">${btn('cut', '跳过', 'next', 'soft small')}</div>
     <section hidden>
      <small>${charts[id].name}　 / 　首领出没</small>
      <h2 id="alarmName">${titles[id]}</h2>
      <p id="alarmInfo">横向闪避三连击，退出红圈躲开横扫。<br>撤回${back}消耗 12 体力，守卫恢复生命。</p>
      <div>${btn('flee', `撤退${keycap('Esc')}`, 'dash', 'soft')}${btn('face', `迎战${keycap('F')}`, 'attack', 'primary')}</div>
     </section></div>`
    this.holder.querySelector<HTMLElement>('.ambush')?.focus({ preventScroll: true })
    a.sound.alarm()
    if (!reduced) pulse(a.options, [36, 118, 21])
    this.timer = window.setTimeout(() => this.choice(), reduced ? 520 : 1180)
  }
  choice() {
    window.clearTimeout(this.timer)
    const menu = this.holder.querySelector('section')
    if (!this.app.game?.alarm || !menu?.hidden) return
    this.holder.querySelector('.closeup')?.remove()
    menu.hidden = false
    this.holder.querySelector<HTMLElement>('.ambush')?.focus({ preventScroll: true })
  }
  key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey) return
    const code = e.code
    const skip = this.holder.querySelector('.closeup')
    if (code === 'Tab') {
      e.preventDefault()
      const buttons = Array.from(this.holder.querySelectorAll<HTMLButtonElement>('button')).filter(
        (b) => b.offsetWidth > 0,
      )
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
      const i = current < 0 ? 0 : (current + buttons.length + (e.shiftKey ? -1 : 1)) % buttons.length
      buttons[i]?.focus()
      return
    }
    if (!['Space', 'KeyF', 'Enter', 'Escape'].includes(code)) return
    if (!skip && e.target instanceof HTMLButtonElement && (code === 'Space' || code === 'Enter')) return
    e.preventDefault()
    if (e.repeat) return
    if (skip) {
      this.choice()
      return
    }
    if (code === 'Escape' || code === 'KeyF') this.app.run(code === 'Escape' ? 'flee' : 'face')
  }
  resolve(action: string) {
    if (action === 'cut') return this.choice()
    if (action !== 'flee' && action !== 'face') return
    if (this.holder.querySelector('.closeup')) return
    const a = this.app
    if (!a.game?.alarm) return
    window.clearTimeout(this.timer)
    a.input.clear()
    this.holder.replaceChildren()
    a.screen.inert = false
    delete a.root.dataset.lens
    a.command({ cmd: action })
    if (action === 'flee') {
      const p = a.game.w.player
      a.stage.focus.set(p.x, 1.17, p.z)
    }
    a.hud.dirty = true
    a.stage.canvas.focus({ preventScroll: true })
  }
}
