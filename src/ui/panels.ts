import type { World } from '../game/state'
import { reefScreen } from './soundings'
import { openAfterClasp } from './contact'
import { icon } from './icons'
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
      case 'reef':
        return reefScreen(w, m)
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
    const state = this.active
    if (!preserve && state && (state.screen === 'bag' || state.screen === 'craft')) {
      const craft = state.screen === 'craft'
      const clasp = document.createElement('div')
      if (
        openAfterClasp(() => {
          if (this.active === state && node.firstElementChild === clasp) this.draw(world, slot)
        })
      ) {
        clasp.className = 'open-clasp'
        clasp.setAttribute('aria-hidden', 'true')
        clasp.innerHTML = `<span>${icon(craft ? 'hammer' : 'bag', 26)}${craft ? '制作工坊' : '随身行囊'}</span>`
        node.replaceChildren(clasp)
        return
      }
    }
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
    if (selected) this.scrollPocket(scroller, selected)
  }
  // Replacing the entire dialog for a single tap discards the painted icon
  // layers and scroll anchors. Inventory is paused here. Anything that can
  // change stock, capacity, favourites or recipes still calls draw().
  choose(world: World, id: string) {
    const m = this.active
    if (!m || (m.screen !== 'bag' && m.screen !== 'craft')) return false
    const scroller = this.root.querySelector<HTMLElement>('.satchel .item-list')
    const label = this.root.querySelector<HTMLElement>('.satchel .split .detail')
    const next = scroller?.querySelector<HTMLButtonElement>(`button[data-act="choose:${CSS.escape(id)}"]`)
    if (!scroller || !label || !next) return false
    const previous = scroller.querySelector<HTMLElement>('.is-selected')
    m.selected = id
    if (previous !== next) {
      previous?.classList.remove('is-selected')
      previous?.setAttribute('aria-pressed', 'false')
      next.classList.add('is-selected')
      next.setAttribute('aria-pressed', 'true')
      label.innerHTML = bagScreen(world, m, m.screen === 'craft', true)
      this.scrollPocket(scroller, next)
    } else label.querySelector('.inspection')?.scrollTo(0, 0)
    return true
  }
  private scrollPocket(scroller: HTMLElement, selected: HTMLElement) {
    const view = scroller.getBoundingClientRect(),
      item = selected.getBoundingClientRect()
    if (item.top < view.top || item.bottom > view.bottom)
      scroller.scrollTop += item.top - view.top - Math.max(0, (view.height - item.height) / 2)
  }
  pocketKey(e: KeyboardEvent) {
    if (this.screen !== 'bag' && this.screen !== 'craft') return false
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.code)) return false
    const focus = document.activeElement
    if (!focus?.matches('[role=dialog],.item-cell,.bind-tab')) return false
    const tabs = focus.matches('.bind-tab') && e.code !== 'ArrowDown'
    const grid = this.root.querySelector<HTMLElement>(tabs ? '.stash-tabs' : '.satchel .inventory-grid')
    if (!grid) return false
    const keys = Array.from(grid.querySelectorAll<HTMLButtonElement>('button:enabled'))
    if (!keys.length) return false
    const cols = tabs
      ? keys.length
      : Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(' ').length)
    const here = focus instanceof HTMLButtonElement ? keys.indexOf(focus) : -1
    const delta =
      e.code === 'ArrowUp' ? -cols : e.code === 'ArrowDown' ? cols : e.code === 'ArrowRight' ? 1 : -1
    if (!tabs && e.code === 'ArrowUp' && here >= 0 && here < cols) {
      const tab = this.root.querySelector<HTMLButtonElement>('.stash-tabs .bind-tab.selected')
      if (tab) {
        e.preventDefault()
        tab.focus({ preventScroll: true })
        tab.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        return true
      }
    }
    const at =
      e.code === 'Home'
        ? 0
        : e.code === 'End'
          ? keys.length - 1
          : here < 0
            ? keys.findIndex((b) => b.matches('.selected,.is-selected'))
            : here + delta
    e.preventDefault()
    const next = keys[Math.max(0, Math.min(at, keys.length - 1))]
    next.focus({ preventScroll: true })
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    return true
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
