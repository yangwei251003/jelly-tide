import type { World } from '../game/state'
import type { Options, Shelf } from '../game/save'
import {
  newDraft,
  type MenuState,
  type Screen,
  type Draft,
  confirmScreen,
  createScreen,
  pauseScreen,
  slotsScreen,
  settings,
  helpScreen,
} from './system'
import { bookScreen, album, logScreen, rescueScreen, endScreen } from './journal'
import { sourceScreen, statusScreen, restScreen, bagScreen, buildScreen, storeScreen } from './inventory'
import { interactScreen, nearbyScreen } from './interaction'
import { lightingScreen, fixScreen, catalogScreen } from './workshop'

import { landfall, mapScreen, atlasScreen, departureScreen, paintCharts } from './cartography'
export class Panels {
  private frames: MenuState[] = []
  private confirm = { title: '', message: '', label: '', accept: () => {} }
  draft: Draft
  source = 0
  importing?: World
  constructor(
    public root: HTMLElement,
    private db: Shelf,
    private options: Options,
    private audioNote: () => string,
  ) {
    this.draft = newDraft('survival', db)
  }
  get active() {
    return this.frames.at(-1)
  }
  get screen() {
    return this.active?.screen
  }
  push(screen: Screen, props: Partial<MenuState> = {}) {
    this.frames.push({ screen, id: '', tab: 0, selected: '', task: 'list', ...props })
  }
  pop() {
    this.frames.pop()
  }
  clear() {
    this.frames.length = 0
    this.importing = undefined
    this.source = 0
  }
  ask(title: string, message: string, label: string, accept: () => void) {
    this.confirm = { title, message, label, accept }
    this.push('confirm')
  }
  accept() {
    if (this.screen !== 'confirm') return
    const action = this.confirm.accept
    this.pop()
    this.confirm.accept = () => {}
    action()
  }
  private html(world: World | undefined, slot: number) {
    const m = this.active
    if (!m) return ''
    const w = world!
    switch (m.screen) {
      case 'confirm':
        return confirmScreen(this.confirm.title, this.confirm.message, 'accept', this.confirm.label)
      case 'new':
        return createScreen(this.draft, this.db, this.db.archive())
      case 'slots':
        return slotsScreen(this.db, m.task, m.task === 'copy' ? this.source : slot, this.importing)
      case 'settings':
        return settings(this.options, world, this.audioNote())
      case 'pause':
        return pauseScreen(w, slot)
      case 'help':
        return helpScreen(w?.mode ?? null, m.tab, !!w?.atlas.current)
      case 'album':
        return album(this.db.archive(), m)
      case 'book':
        return bookScreen(w, m)
      case 'log':
        return logScreen(w, m)
      case 'landfall':
        return landfall(w)
      case 'atlas':
        return atlasScreen(m.selected === 'new' ? undefined : w)
      case 'departure':
        return departureScreen(Number(m.id), m.selected === 'new' ? undefined : w)
      case 'map':
        return mapScreen(w, m)
      case 'status':
        return statusScreen(w)
      case 'rest':
        return restScreen(w)
      case 'bag':
      case 'craft':
        return bagScreen(w, m, m.screen === 'craft')
      case 'build':
        return buildScreen(w, m)
      case 'source':
        return sourceScreen(w, m.id, Number(m.selected))
      case 'store':
        return storeScreen(w)
      case 'interact':
        return interactScreen(w, m.id)
      case 'near':
        return nearbyScreen(w)
      case 'rescue':
        return rescueScreen(w, m.id)
      case 'end':
        return endScreen(w)
      case 'catalog':
        return catalogScreen(m, w)
      case 'fix':
        return fixScreen(w)
      case 'world':
        return lightingScreen(w)
    }
  }
  draw(world: World | undefined, slot: number, preserve = false) {
    const node = this.root
    const oldTab = node.querySelector('.stash-tabs .selected')?.getAttribute('data-act')
    const pos = preserve
      ? Array.from(node.querySelectorAll<HTMLElement>('.scroll,.item-list,.routes,.tabs,.catalog')).map(
          (v) => [v.scrollTop, v.scrollLeft],
        )
      : []
    const was =
      preserve && document.activeElement instanceof HTMLElement ? document.activeElement.dataset.act : ''
    node.classList.toggle('refresh', preserve)
    node.innerHTML = this.html(world, slot)
    const w = this.active?.selected === 'new' ? undefined : world
    paintCharts(node, w, w?.seed ?? this.draft.seed)
    const body = node.querySelector<HTMLElement>('[role="dialog"]')
    if (!body) return
    body.tabIndex = -1
    body.dataset.screen = this.active?.screen ?? ''
    const focused =
      was &&
      Array.from(node.querySelectorAll<HTMLElement>('[data-act]')).find(
        (b) => b.dataset.act === was && !b.matches(':disabled'),
      )
    ;(focused || body).focus({ preventScroll: true })
    if (preserve)
      node.querySelectorAll<HTMLElement>('.scroll,.item-list,.routes,.tabs,.catalog').forEach((v, i) => {
        if (pos[i]) {
          v.scrollTop = pos[i][0]
          v.scrollLeft = pos[i][1]
        }
      })
    // Focus stays on the user's toolbar button. Scroll only the inner pockets
    // for recipe deep links and for selection changes after sorting.
    const scroller = body.querySelector<HTMLElement>('.item-list')
    if (!scroller) return
    if (oldTab !== body.querySelector('.stash-tabs .selected')?.getAttribute('data-act'))
      scroller.scrollTop = 0
    const selected = scroller.querySelector<HTMLElement>('.is-selected')
    if (selected) {
      const view = scroller.getBoundingClientRect(),
        item = selected.getBoundingClientRect()
      if (item.top < view.top || item.bottom > view.bottom)
        scroller.scrollTop += item.top - view.top - Math.max(0, (view.height - item.height) / 2)
    }
  }
  trap(e: KeyboardEvent) {
    if (e.key !== 'Tab' || !this.active) return
    const elements = Array.from(
      this.root.querySelectorAll<HTMLElement>('button:enabled,select,input,a'),
    ).filter((v) => v.getClientRects().length)
    const i = elements.indexOf(document.activeElement as HTMLElement)
    if (i === -1 || (e.shiftKey ? i === 0 : i === elements.length - 1)) {
      e.preventDefault()
      elements.at(e.shiftKey ? -1 : 0)?.focus()
    }
  }
}
