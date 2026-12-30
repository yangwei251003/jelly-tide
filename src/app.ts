import { clamp, point, dist, type Point } from './core/math'
import { builds } from './data/world'
import { regions, home } from './data/regions'
import { items, bagText, canPay, missing, itemName, weaponStats } from './data/catalog'
import {
  type World,
  type Mode,
  type Placed,
  origin,
  makeWorld,
  toCreative,
  near,
  findBy,
  object,
  formatTime,
} from './game/state'
import { type Options, errorText, prefix } from './game/save'
import type { Result, Cue } from './game/events'
import { Game, type Command } from './game/game'
import { Plunge } from './ui/plunge'
import { divingError, upgradeDiveKit } from './game/diving'
import { firstSail, supplyHint } from './game/guide'
import { threat } from './game/actions'
import { sleepPlan } from './game/rest'
import { nearestBuoy, moorings } from './game/swimming'
import { findSite, interactable, nearest, siteError } from './game/navigation'
import { Editor, type Tool, isBrush } from './game/editor'
import { Sound } from './assets/audio'
import { recording } from './assets/radio'
import type { Stage } from './render/scene'
import { WorldView } from './render/world'
import { Hud, hud } from './ui/hud'
import { Encounter, prepareAlarm } from './ui/encounter'
import { activate } from './ui/contact'
import { btn } from './ui/parts'
import { type Screen, type MenuState, newDraft } from './ui/system'
import { preparePictures } from './ui/pictures'
import { Panels } from './ui/panels'
import { homeScreen } from './ui/home'
import { redrawDial } from './ui/almanac'
import { cameraMode, editorHud, builder, labels } from './ui/workshop'
import { localShelf, exportFile, importFile, download } from './ui/files'
import { objectName } from './ui/parts'
import { Inputs } from './input'
import { postIssue, postQuestion, thisPost } from './game/tideposts'
import { charts, goalId, cacheId } from './data/charts'
import { exploring } from './game/state'
import {
  travel as voyage,
  travelError,
  startAt,
  setExploring,
  missionAt,
  currentChart,
  unlocked,
  cleared,
} from './game/voyage'
import { pointOnChart } from './ui/cartography'
import { throughClouds, prepareClouds } from './ui/crossing'

import { FramePacer } from './render/pacing'
import { touchDevice as coarse } from './core/device'
const eById = (id: string) => document.getElementById(id)!
const saveName = (n: number) => `${n} 号存档`
const short = (v: string) => v.trim().slice(0, 20)
const flags = ['muted', 'large', 'touch', 'reduced', 'haptic', 'saver'] as const
const ranges = ['volume', 'music', 'effects'] as const
// These pages already pause the simulation. Keep the current WebGL image
// behind the paper and let the compositor animate the controls by itself.
const reading = new Set<Screen>([
  'map',
  'atlas',
  'departure',
  'bag',
  'book',
  'log',
  'album',
  'craft',
  'store',
  'source',
  'status',
  'reef',
  'help',
  'pause',
  'settings',
])
type Flow = 'close' | 'refresh' | 'none'
export class App {
  storage = localShelf()
  db = this.storage.db
  options = this.db.options()
  sound = new Sound(this.options, recording)
  root = eById('ui')
  screen!: HTMLElement
  overlays!: Panels
  hud = new Hud()
  view: WorldView
  game?: Game
  editor?: Editor
  input: Inputs
  slot = 0
  site?: Placed
  photo = false
  crossing = false
  private pauseAtDock = false
  encounter = new Encounter(this)
  plunge?: Plunge
  private boot = document.getElementById('boot')
  private capture = false
  private hidePhoto = 0
  private toastTimer = 0
  private last = 0
  private readonly pacer = new FramePacer()
  private hidden = false
  private lost = false
  private elapsed = 0
  private nextAuto = 0
  private uiHint = ''
  private hintPos = point(0, 0)
  private previousZoom = 0
  private recentWrite = false
  changed() {
    this.recentWrite = false
  }
  constructor(public stage: Stage) {
    this.root.inert = !!this.boot
    this.root.innerHTML =
      '<div id="tags"></div><div id="base"></div><div id="survey"></div><div id="flashes"></div><div id="hover" class="world-hint"></div><div id="dialogs"></div>'
    this.screen = eById('base')
    this.overlays = new Panels(eById('dialogs'), this.db, this.options, () => this.sound.audioNote)
    this.view = new WorldView(stage)
    this.view.fx.onStroke = () => this.sound.paddle()
    if (coarse() || matchMedia('(prefers-reduced-motion:reduce)').matches) {
      try {
        if (!localStorage.getItem(`${prefix}settings`)) {
          if (coarse()) this.options.quality = 'medium'
          this.options.reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
        }
      } catch {
        this.options.quality = 'medium'
      }
    }
    this.applySettings(false)
    this.input = new Inputs(this)
    this.root.addEventListener('click', (e) => {
      const chart = (e.target as Element).closest<HTMLElement>('[data-chart]')
      if (chart && this.overlays.screen === 'map') {
        const rect = chart.getBoundingClientRect()
        this.chart(
          pointOnChart(
            (e.clientX - rect.left - chart.clientLeft) / chart.clientWidth,
            (e.clientY - rect.top - chart.clientTop) / chart.clientHeight,
          ),
        )
        return
      }
      const target = (e.target as Element).closest<HTMLElement>('[data-act]')
      if (!target || target.matches(':disabled') || !target.isConnected || !target.dataset.act) return
      if (this.overlays.active && !this.overlays.root.contains(target)) return
      const action = target.dataset.act
      activate(this.root, target, this.options, this.sound, () => this.run(action))
    })
    this.root.addEventListener('input', (e) => this.field(e.target as HTMLInputElement))
    this.root.addEventListener('change', (e) => {
      const el = e.target as HTMLInputElement
      if (el.dataset.range === 'sea') {
        this.editor?.end()
        if (!this.overlays.active) this.paintBase()
      }
      if (el.dataset.field && el instanceof HTMLSelectElement) this.field(el)
    })
    this.paintBase()
    if (this.storage.volatile) this.toast('浏览器禁止本地存储。关闭前请到“我的存档”导出 JSON。', 7000)
    window.addEventListener('resize', () => {
      this.last = 0
      stage.resize()
      if (this.editor) {
        this.showMaterial()
        this.shelfArrow()
      }
      this.view.reframeIfCentered()
      this.plunge?.refit()
      this.hud.dirty = true
    })
    document.addEventListener('visibilitychange', () => this.background(document.hidden))
    window.addEventListener('blur', () => {
      this.plunge?.pause()
      this.input.clear()
      this.game?.stop()
    })
    window.addEventListener('pagehide', () => this.background(true))
    window.addEventListener('pageshow', () => this.background(document.hidden))
    stage.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      this.lost = true
      this.background(true)
      this.toast('画面连接中断，游戏已暂停。正在等图形设备恢复…', 0)
    })
    stage.canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false
      stage.resize()
      this.plunge?.refit()
      stage.shadowDirty = true
      if (this.game) this.view.sync()
      this.background(document.hidden)
      this.toast('画面已恢复，可以继续游戏')
    })
    // Give the browser a paint opportunity before the first GPU shader compilation.
    // Registration after a context retry should not wait an additional frame.
    const animate = () => stage.renderer.setAnimationLoop(this.frame)
    if (document.readyState === 'complete') animate()
    else requestAnimationFrame(animate)
  }
  get playing() {
    return (
      !this.plunge &&
      !this.game?.alarm &&
      !this.view.islet.mode &&
      !this.crossing &&
      !this.hidden &&
      !this.lost &&
      !this.overlays.active &&
      !this.photo &&
      !this.site
    )
  }
  private background(hide: boolean) {
    this.last = 0
    if (hide && !this.hidden) {
      if (this.crossing) this.pauseAtDock = true
      this.plunge?.pause()
      this.leaveIsland()
      this.sound.hide()
      this.input.clear()
      this.game?.stop()
      if (
        this.game &&
        !this.plunge &&
        !this.crossing &&
        !this.game.alarm &&
        !this.overlays.active &&
        !this.site &&
        !this.photo
      )
        this.open('pause')
      if (this.game && !threat(this.game.w) && !this.recentWrite) this.save(false)
    }
    this.hidden = hide
  }
  private applySettings(write = true) {
    const o = this.options,
      s = this.stage,
      root = document.documentElement
    s.reduced = o.reduced
    if (o.quality !== s.quality) {
      s.setQuality(o.quality)
      this.last = 0
    }
    for (const k of ['large', 'reduced', 'touch'] as const)
      root.classList.toggle(k, o[k] || (k === 'touch' && coarse()))
    this.sound.apply()
    if (write)
      try {
        this.db.settings(o)
      } catch {
        this.toast('无法写入设置，当前页面仍将生效')
      }
  }
  private field(el: HTMLInputElement) {
    const data = el.dataset,
      name = data.field,
      d = this.overlays.draft,
      r = data.range,
      t = data.toggle
    if (name === 'name') d.name = el.value
    if (name === 'chart' || name === 'seed' || name === 'legacy' || name === 'slot')
      d[name] = Number(el.value)
    if (name === 'quality') {
      this.options.quality = el.value as Options['quality']
      this.applySettings()
    }
    if (t) {
      if (t === 'active') {
        this.editor?.lighting(t, Number(el.checked))
        this.changed()
      } else
        for (const k of flags)
          if (t === k) {
            this.options[k] = el.checked
            this.applySettings()
            if (k === 'muted' && !el.checked) this.sound.unlock()
          }
    }
    if (r) {
      const n = Number(el.value),
        out = el.nextElementSibling as HTMLOutputElement | null
      if (out)
        out.value = Number((n * Number(out.dataset.factor ?? 1)).toFixed(2)) + (out.dataset.unit ?? '')
      for (const k of ranges)
        if (k === r) {
          this.options[k] = n
          this.applySettings()
        }
      const e = this.editor
      if (e) {
        if (r === 'size' || r === 'strength' || r === 'hardness' || r === 'terrace') e[r] = n
        if (r === 'sea') {
          this.changed()
          e.sea(n)
        }
        if (r === 'time') {
          this.changed()
          e.lighting('time', n)
          eById('edit-time').textContent = formatTime(n)
          redrawDial(e.w)
        }
      }
    }
  }
  toast(message: string, ms = 2260) {
    const el = eById('notice')
    window.clearTimeout(this.toastTimer)
    el.textContent = message
    if (ms > 0)
      this.toastTimer = window.setTimeout(() => {
        el.textContent = ''
      }, ms)
  }
  private result(r: Result) {
    if (!r.ok && r.message) this.sound.play('error')
    if (r.message) this.toast(r.message, r.ok ? 2100 : 3000)
    return r.ok
  }
  hint(id = '', x = 0, y = 0) {
    const node = eById('hover'),
      w = this.game?.w
    if (!id || !w || this.photo || this.site || this.overlays.active || coarse()) {
      if (this.uiHint) {
        this.uiHint = ''
        node.style.display = 'none'
      }
      return
    }
    if (this.uiHint !== id) {
      this.uiHint = id
      node.textContent = objectName(w, id)
      node.style.display = node.textContent ? 'block' : 'none'
    }
    this.hintPos.x = x
    this.hintPos.z = y
    node.style.left = `${clamp(x + 16, 6, innerWidth - node.offsetWidth - 10)}px`
    node.style.top = `${Math.max(6, y - 43)}px`
  }
  private flash(text: string, p: Point, cue: Cue) {
    if (this.photo || this.overlays.active) return
    const a = this.stage.project(p, 1.37)
    const el = document.createElement('div')
    el.className = `pop-text ${cue}`
    el.textContent = text
    el.style.left = `${clamp(a.x, 75, innerWidth - 75)}px`
    el.style.top = `${a.y}px`
    eById('flashes').append(el)
    window.setTimeout(() => el.remove(), 980)
  }
  private showMaterial(materials = this.screen.querySelector<HTMLElement>('.soils')) {
    if (!materials || materials.scrollWidth <= materials.clientWidth) return
    const chosen = materials.querySelector<HTMLElement>('.chosen')
    if (!chosen) return
    const selected = chosen.getBoundingClientRect()
    const view = materials.getBoundingClientRect()
    if (selected.left < view.left - 1 || selected.right > view.right + 1)
      materials.scrollLeft += selected.left - view.left
  }
  private shelfArrow() {
    for (const [row, button, label] of [
      ['.pencils', '.more-tools', '工具'],
      ['.soils', '.soil-next', '材质'],
    ]) {
      const shelf = this.screen.querySelector<HTMLElement>(row)
      const arrow = this.screen.querySelector<HTMLButtonElement>(button)
      if (!shelf || !arrow) continue
      const last = shelf.scrollLeft + shelf.clientWidth >= shelf.scrollWidth - 5
      arrow.classList.toggle('rewind', last)
      const name = last ? `回到第一组${label}` : `浏览更多${label}`
      if (arrow.title !== name) {
        arrow.title = name
        arrow.setAttribute('aria-label', name)
      }
    }
  }
  paintBase() {
    const g = this.game,
      slot = this.db.last()
    const play = g && !this.photo && !g.w.ending && !this.site
    if (!play) eById('tags').replaceChildren()
    if (!play || this.editor) this.screen.classList.remove('in-combat')
    const survival = g && !this.editor
    if (this.photo) this.screen.innerHTML = cameraMode()
    else if (!g)
      this.screen.innerHTML = homeScreen(this.options.muted, !!slot && !!this.db.read(slot).world)
    else if (this.editor) {
      const pos = this.screen.querySelector('.pencils')?.scrollLeft || 0
      const oldCard = this.screen.querySelector<HTMLElement>('.editor-panel[data-brush]')
      const scroll = oldCard?.dataset.brush === this.editor.tool ? oldCard.scrollTop : 0
      const palette = oldCard?.querySelector('.soils')?.scrollLeft ?? 0
      this.screen.innerHTML = editorHud(this.editor)
      const card = this.screen.querySelector<HTMLElement>('.editor-panel[data-brush]')
      if (scroll && card) card.scrollTop = scroll
      const materials = card?.querySelector<HTMLElement>('.soils')
      if (materials) {
        materials.scrollLeft = palette
        this.showMaterial(materials)
        materials.onscroll = () => this.shelfArrow()
      }
      const shelf = this.screen.querySelector<HTMLElement>('.pencils')!
      const target = shelf.querySelector<HTMLElement>('.selected')
      shelf.scrollLeft = pos
      if (target) {
        const r = target.getBoundingClientRect(),
          parent = shelf.getBoundingClientRect()
        if (r.right > parent.right || r.left < parent.left)
          shelf.scrollLeft += r.left - parent.left - parent.width * 0.5 + r.width * 0.5
      }
      shelf.onscroll = () => this.shelfArrow()
      this.shelfArrow()
    } else if (this.site) this.updateSite()
    else if (g.w.ending) this.screen.replaceChildren()
    else if (survival) {
      this.screen.innerHTML = hud(g.w)
      this.hud.update(g, this.stage, performance.now(), true)
    }
  }
  drawMenu(preserve = false) {
    this.screen.inert = !!this.overlays.active
    this.hint()
    this.overlays.draw(this.game?.w, this.slot, preserve)
  }
  open(screen: Screen, props: Partial<MenuState> = {}) {
    this.input.clear()
    this.game?.stop()
    this.toast('')
    this.overlays.push(screen, props)
    this.drawMenu()
    if (
      this.game &&
      (screen === 'atlas' || screen === 'departure') &&
      !this.options.reduced &&
      !matchMedia('(prefers-reduced-motion:reduce)').matches
    )
      prepareClouds()
  }
  private ask(title: string, message: string, label: string, callback: () => void) {
    this.overlays.ask(title, message, label, callback)
    this.drawMenu()
  }
  private back(): void {
    const m = this.overlays
    if (m.screen === 'end') return
    if (m.screen === 'rescue') {
      this.run('revive')
      return
    }
    if (m.screen === 'confirm' || m.active) {
      if (m.screen === 'settings' || m.screen === 'world') this.paintBase()
      m.pop()
      this.drawMenu()
      this.hud.dirty = true
    } else if (this.photo) this.run('exitPhoto')
    else if (this.site) this.run('cancelBuild')
    else if (this.editor?.tool && this.editor.tool !== 'orbit') this.run('cancelTool')
    else if (this.game) this.open('pause')
  }
  close() {
    this.overlays.clear()
    this.drawMenu()
    this.hud.dirty = true
  }
  revealPhoto() {
    const box = this.screen.querySelector<HTMLElement>('.photo-ui')
    if (!box || !this.photo) return
    box.classList.add('show')
    window.clearTimeout(this.hidePhoto)
    this.hidePhoto = window.setTimeout(() => box.classList.remove('show'), 3300)
  }
  private home() {
    this.input.clear()
    this.game = undefined
    this.editor = undefined
    this.slot = 0
    this.site = undefined
    this.photo = false
    this.view.menu()
    this.close()
    this.paintBase()
    this.toast('')
  }
  private start(w: World, slot: number) {
    preparePictures(w.mode === 'creative' ? 'models' : 'inventory')
    this.input.clear()
    this.slot = slot
    this.hud = new Hud()
    this.site = undefined
    this.photo = false
    this.game = new Game(w)
    prepareAlarm(this.game)
    this.editor = !exploring(w) ? new Editor(w) : undefined
    this.view.preview = null
    this.view.brushPoint = null
    this.view.start(this.game)
    this.close()
    this.paintBase()
    this.elapsed = 0
    this.nextAuto = 45
    this.last = 0
    this.changed()
    this.toast('')
    if (w.ending) this.showEnding()
    if (this.storage.volatile) this.toast('当前为临时模式，关闭页面前请先导出存档。', 5800)
  }
  save(show = true) {
    const w = this.game?.w
    if (!w || !this.slot) return false
    if (threat(w)) {
      if (show) this.toast('脱战后才能保存')
      return false
    }
    this.editor?.end()
    try {
      this.db.write(this.slot, w)
      this.db.register(w)
      this.nextAuto = this.elapsed + 45
      this.recentWrite = true
      if (show) {
        this.sound.play('save')
        this.toast(
          this.storage.volatile ? '已暂存到内存，关闭前请导出文件。' : `已保存至 ${saveName(this.slot)}`,
        )
      }
      return true
    } catch (e) {
      this.toast(errorText(e), 5100)
      return false
    }
  }
  private showIsland(mode: 'high' | 'intro' | 'cube') {
    if (!this.game || this.game.w.ending || this.photo || this.site) return
    this.finishStroke()
    this.input.clear()
    this.close()
    this.hint()
    this.view.brushPoint = null
    this.view.preview = null
    this.view.islet.enter(mode)
    const w = this.game.w,
      chart = charts[w.atlas.current]
    const root = eById('survey')
    this.root.dataset.lens = mode
    this.screen.inert = true
    const intro = mode === 'intro'
    const actions = intro
      ? btn('land', '跳过开场', 'play', 'soft small')
      : btn(
          mode === 'high' ? 'cube' : 'overview',
          mode === 'high' ? '果冻海' : '俯瞰全岛',
          mode === 'high' ? 'wave' : 'island',
          'soft',
        ) + btn('land', this.editor ? '继续塑形' : '回到身边', 'back', 'primary')
    root.innerHTML = `<div class="survey-heading"><small>第 ${String(chart.id + 1).padStart(2, '0')} 海域　·　${chart.coast}</small><strong>${chart.name}</strong></div>
     <div class="survey-actions"><p>${intro ? '' : mode === 'high' ? '拖动旋转　·　双指缩放' : '长按压缩　·　松手回弹　·　拖动旋转'}</p>
     <div>${actions}</div></div>`
    if (!intro) root.querySelector('button')?.focus({ preventScroll: true })
  }
  leaveIsland() {
    if (!this.view.islet.mode) return
    this.view.islet.leave()
    this.last = 0
    delete this.root.dataset.lens
    eById('survey').replaceChildren()
    this.screen.inert = false
    this.hud.dirty = true
    this.view.reframeIfCentered()
    this.stage.canvas.focus({ preventScroll: true })
  }
  private put(slot: number, w: World, opening = false) {
    const write = () => {
      try {
        this.db.write(slot, w)
        this.db.register(w)
        this.start(w, slot)
        if (opening && !this.options.reduced && !matchMedia('(prefers-reduced-motion:reduce)').matches)
          this.showIsland('intro')
      } catch (e) {
        this.toast(errorText(e), 5400)
        this.drawMenu()
      }
    }
    const old = this.db.read(slot)
    if (old.world || old.issue)
      this.ask(
        `确认替换${saveName(slot)}`,
        `这里已有${old.world ? `「${old.world.name}」` : '一个无法读取的存档'}。替换后原进度会被覆盖，请确认已经导出需要保留的地图。`,
        '确认替换',
        write,
      )
    else write()
  }
  private load(slot: number) {
    const read = () => {
      const { world, issue } = this.db.read(slot)
      if (world) {
        this.start(world, slot)
        try {
          localStorage.setItem(`${prefix}last`, String(slot))
        } catch {
          /* In-memory mode. */
        }
      }
      if (issue || !world) this.toast(issue || '这个存档还是空的', 5000)
    }
    if (this.game)
      this.ask(`读取${saveName(slot)}`, '读取将放下当前世界，未保存的修改不会保留。', '读取', read)
    else read()
  }
  private newWorld(mode: Mode, slot?: number) {
    const d = newDraft(mode, this.db)
    if (slot) d.slot = slot
    this.overlays.draft = d
    this.open('new')
  }
  private showEnding() {
    this.stage.zoom = innerWidth < 600 ? 18.66 : 12.79
    this.stage.pitch = 0.604
    this.stage.yaw = 0.165
    this.open('end')
  }
  private events() {
    const game = this.game
    if (!game?.events.length) return
    const w = game.w
    let save = false
    for (const ev of game.flush()) {
      switch (ev.type) {
        case 'alarm':
          this.encounter.begin(game)
          break
        case 'notice':
          this.toast(ev.text, 3350)
          if (ev.cue) this.sound.play(ev.cue)
          break
        case 'effect': {
          this.view.fx.effect(ev.cue, ev.at, ev.id, ev.from)
          if (ev.cue === 'hurt' && ev.from && !w.ending && !this.overlays.active && !this.photo) {
            const at = this.stage.project(ev.at, 0.58),
              from = this.stage.project(ev.from, 0.58)
            const arc = document.createElement('div')
            arc.className = 'hit-arc'
            arc.style.left = `${at.x}px`
            arc.style.top = `${at.y}px`
            arc.style.rotate = `${Math.atan2(from.y - at.y, from.x - at.x)}rad`
            arc.style.width = `${clamp(2.23 / this.stage.scaleScreen, 82, 216)}px`
            eById('flashes').append(arc)
            window.setTimeout(() => arc.remove(), 450)
          }
          const o = ev.id ? findBy(w, ev.id) : null
          const firm = ev.id?.startsWith('chime')
            ? Number(ev.id.at(-1)) * 0.3
            : o && ['crystal', 'stone', 'ore'].includes(o.kind)
              ? 0.94
              : 0.46
          this.sound.play(ev.cue, o?.scale ?? 1, firm)
          if (ev.text && ev.text.length <= 18 && ev.text !== eById('notice').textContent)
            this.flash(ev.text, ev.at, ev.cue)
          break
        }
        case 'auto':
          save = true
          break
        case 'change':
          if (ev.what === 'world') this.view.sync()
          break
        case 'rescue':
          this.site = undefined
          this.view.preview = null
          this.close()
          this.paintBase()
          this.game?.stop()
          game.prev = point(w.player.x, w.player.z)
          this.stage.focus.set(w.player.x, 1.2, w.player.z)
          this.open('rescue', { id: ev.text })
          this.sound.play('sleep')
          break
        case 'finish':
          this.close()
          this.paintBase()
          this.showEnding()
          this.sound.play('chime', 1, 0.84)
          break
      }
    }
    this.hud.dirty = true
    if (save) {
      if (threat(w)) {
        this.nextAuto = this.elapsed
        this.recentWrite = false
      } else this.save(false)
    }
  }
  command(c: Command, flow: Flow = 'none') {
    const game = this.game
    if (!game) return
    const before = game.w.clock
    const r = game.act(c)
    if (r.ok && game.w.clock > before) this.hud.lapse(game.w.clock - before, this.options.reduced)
    this.recentWrite = false
    if (r.ok) {
      if (c.cmd === 'gate') prepareAlarm(game)
      if (c.cmd === 'sleep') game.prev = point(game.w.player.x, game.w.player.z)
      if (flow === 'close') this.close()
      this.hud.dirty = true
    }
    this.result(r)
    this.events()
    if (
      r.ok &&
      flow === 'refresh' &&
      this.overlays.active &&
      !['rescue', 'end'].includes(this.overlays.active.screen)
    )
      this.drawMenu(true)
    return r.ok
  }

  private finishStroke() {
    this.input.clear()
    this.editor?.end()
    this.editor?.bed.clear()
    this.game?.stop()
  }
  private skipRow?: () => void
  private async depart(from: number, to: number) {
    this.view.castOff()
    const screen = eById('survey')
    this.root.dataset.lens = 'sail'
    this.screen.inert = true
    screen.innerHTML = `<div class="survey-heading"><small>${charts[from].name}　·　驶往</small><strong>${charts[to].name}</strong></div>
       <div class="survey-actions">${btn('skipRow', '跳过航行', 'boat', 'soft small')}</div>`
    screen.querySelector('button')?.focus({ preventScroll: true })
    await new Promise<void>((done) => {
      const end = () => {
        window.clearTimeout(timeout)
        this.skipRow = undefined
        done()
      }
      const timeout = window.setTimeout(end, 2740)
      this.skipRow = end
    })
    screen.replaceChildren()
  }
  private disembark() {
    if (!this.view.skiff?.active) return
    this.view.skiff.end()
    delete this.root.dataset.lens
    eById('survey').replaceChildren()
    this.screen.inert = !!this.overlays.active
  }
  private async sail(id: number, swimming = false) {
    const g = this.game
    if (!g || this.crossing) return
    const w = g.w,
      reason = travelError(w, id)
    if (reason) return this.toast(reason)
    this.crossing = true
    this.finishStroke()
    this.close()
    this.sound.play('wake')
    try {
      const reduced = this.options.reduced || matchMedia('(prefers-reduced-motion:reduce)').matches
      if (!swimming && !reduced) await this.depart(w.atlas.current, id)
      await throughClouds(charts[id], reduced, () => {
        this.disembark()
        const r = voyage(w, id, g.send, swimming)
        if (!r.ok) {
          this.events()
          this.result(r)
          return false
        }
        this.start(w, this.slot)
        this.save(false)
        return true
      })
    } finally {
      this.disembark()
      this.crossing = false
      this.last = 0
      const pause = this.hidden || this.pauseAtDock
      this.pauseAtDock = false
      if (pause && this.game && !this.overlays.active) this.open('pause')
      // Opening pause cancels old walking paths. Queue the final step onto dry
      // land only for a successful crossing and only after the stop.
      if (swimming && this.game !== g && this.game?.w.atlas.current === id) this.game.approachShore()
    }
  }
  private locate(p: Point) {
    this.close()
    this.stage.focus.x = p.x
    this.stage.focus.z = p.z
    this.stage.zoom = Math.min(this.stage.zoom, 19)
    this.view.highlight(p, 1.09, true)
  }
  private chart(p: Point) {
    const g = this.game
    if (!g) return
    const w = g.w
    if (this.editor) return this.locate(p)
    const buoy = moorings(w).find((b) => dist(b.p, p) < 1.46 && unlocked(w, b.id))
    if (buoy) return this.open('departure', { id: String(buoy.id) })
    if (w.atlas.current) {
      const candidates = ['landing', cacheId, ...currentChart(w).jobs.map((_, i) => goalId(i))]
      const closest = candidates.map((id) => missionAt(w, id)!).sort((a, b) => dist(a, p) - dist(b, p))[0]
      if (dist(closest, p) < 2.52) return this.travel(closest.id)
    }
    const items = interactable(w).filter((o) => w.known.includes(o.id) && dist(o, p) < 0.91)
    const close = items.sort((a, b) => dist(a, p) - dist(b, p))[0]
    if (close) return this.travel(close.id)
    const out = g.walkTo(p)
    if (out.ok) this.close()
    else this.toast('这里还没有通路，试试附近的陆地。')
  }
  travel(id: string, target?: Point) {
    const g = this.game
    if (!g) return
    if (g.w.atlas.current && g.w.friends.some((f) => f.id === id) && g.w.follower !== id)
      return this.open('departure', { id: '0' })
    if (id === 'atlas') return this.open('atlas')
    const obj = target ?? missionAt(g.w, id) ?? findBy(g.w, id) ?? g.w.friends.find((o) => o.id === id)
    if (!obj) {
      this.toast('暂时找不到这个位置')
      return
    }
    if (this.editor) return this.locate(obj)
    if (this.overlays.active) this.close()
    this.input.clear()
    if (id && near(g.w, obj)) {
      this.interact(id)
      return
    }
    this.result(g.walkTo(obj, id))
  }
  interact(id: string) {
    const g = this.game
    if (!g) return
    const w = g.w
    const item = missionAt(w, id) ?? findBy(w, id) ?? w.friends.find((f) => f.id === id)
    if (!item) return
    if (!near(w, item)) {
      this.travel(id)
      return
    }
    if (threat(w)) {
      this.toast('敌人追来了，先闪避或反击', 1480)
      return
    }
    if (this.overlays.screen === 'near') this.overlays.pop()
    if (id === 'landing') return this.open('atlas')
    if ('kind' in item && item.kind === 'bench' && w.mode === 'survival')
      return this.open('craft', {
        id,
        selected: w.lesson === 2 ? 'axe' : firstSail(w)?.target === item.id ? 'spear' : '',
      })
    this.open('interact', { id })
  }
  tap(x: number, y: number, body = '') {
    const g = this.game,
      s = this.stage,
      e = this.editor
    if (this.crossing || !g || this.overlays.active || this.photo) return
    const p = s.world(x, y)
    if (this.site) {
      if (p) this.updateSite(p)
      return
    }
    if (e) {
      if (e.tool === 'place' || e.tool === 'move') {
        if (p) {
          const r = e.place(p)
          if (this.result(r)) {
            this.afterEdit()
            const o = e.current
            if (o) this.view.fx.effect('build', o, o.id)
            this.sound.play('build')
          }
        }
      } else if (e.tool === 'select' || e.tool === 'orbit') {
        const id = body || s.pick(x, y)?.id || ''
        if (!id && e.tool === 'orbit') return
        e.select(id)
        this.afterEdit(false)
      }
      return
    }
    const w = g.w
    if (body) {
      if (w.friends.some((f) => f.id === body)) this.travel(body)
      const enemy = w.enemies.find((b) => b.id === body)
      if (enemy && enemy.hp > 0) this.command({ cmd: 'attack', target: point(enemy.x, enemy.z) })
      return
    }
    const o = s.pick(x, y)
    if (o?.id.startsWith('swim-')) return this.open('departure', { id: o.id.slice(5) })
    if (o) {
      this.view.fx.effect('tap', o, o.id)
      this.sound.play('bubble', o.scale, ['stone', 'ore', 'rock', 'crystal'].includes(o.kind) ? 0.87 : 0.28)
      if (interactable(w).some((v) => v.id === o.id)) return this.travel(o.id)
    }
    if (p) this.travel('', p)
  }
  private beginBuild(kind: string) {
    const w = this.game!.w
    const p = findSite(w, kind) ?? home
    this.site = object(kind, `b${w.serial}`, p.x, p.z)
    this.previousZoom = this.stage.zoom
    this.stage.zoom =
      clamp(this.stage.zoom, 14, 17) * Math.max(1, (0.91 * this.stage.height) / this.stage.width)
    this.close()
    this.paintBase()
  }
  private updateSite(at?: Point) {
    const a = this.site,
      w = this.game?.w
    if (!a || !w) return
    if (at) {
      a.x = Math.round(at.x * 2) * 0.5
      a.z = Math.round(at.z * 2) * 0.5
    }
    const cost = builds[a.kind].cost
    const error =
      siteError(w, a) || (!canPay(w.player.bag, cost) ? `缺少 ${missing(w.player.bag, cost)}` : '')
    this.view.preview = { item: a, error }
    this.screen.innerHTML = builder(a.kind, a.angle, error, bagText(cost))
  }
  private finishBuilding() {
    this.site = undefined
    this.view.preview = null
    this.stage.zoom = this.previousZoom || 11.6
    this.paintBase()
  }
  afterEdit(rebuild = true) {
    this.recentWrite = false
    this.view.preview = null
    this.view.brushPoint = null
    if (rebuild) this.view.sync()
    this.paintBase()
    this.hint()
  }
  preview(p: Point | null) {
    const e = this.editor
    if (!e || this.overlays.active || this.photo) return
    if (isBrush(e.tool)) this.view.brushPoint = p
    else if (e.tool === 'place' || e.tool === 'move') {
      this.view.preview = p ? { item: e.preview(p), error: e.check(p) } : null
      const location = document.getElementById('location')
      if (location) location.textContent = this.view.preview?.error || labels[e.tool]
    }
  }
  private creative(action: string, id: string) {
    const e = this.editor
    if (!e) return
    const s = this.stage
    let rebuild = false,
      r: Result | undefined
    const cursor = this.view.preview?.item
    switch (action) {
      case 'world':
        return this.open('world')
      case 'catalog':
        return this.open('catalog')
      case 'fix':
        return this.open('fix')
      case 'foldBrush':
        e.folded = !e.folded
        this.paintBase()
        return
      case 'soilMore':
      case 'brushMore': {
        const palette = action === 'soilMore'
        const shelf = this.screen.querySelector<HTMLElement>(palette ? '.soils' : '.pencils')
        if (shelf) {
          const next =
            shelf.scrollLeft + shelf.clientWidth >= shelf.scrollWidth - 5
              ? 0
              : shelf.scrollLeft + shelf.clientWidth - (palette ? 0 : 42)
          shelf.scrollTo({ left: next, behavior: this.options.reduced ? 'instant' : 'smooth' })
        }
        return
      }
      case 'cancelTool':
        e.setTool('orbit')
        break
      case 'resample':
        e.stamp = undefined
        break
      case 'tool':
        e.setTool(id as Tool)
        break
      case 'asset':
        e.choose(id)
        this.close()
        break
      case 'rotate':
      case 'grow':
      case 'shrink':
        if (e.tool !== 'place' && !e.current) return
        r = e.transform(
          e.angle + (action === 'rotate' ? Math.PI / 4 : 0),
          e.scale + (action === 'grow' ? 0.1 : action === 'shrink' ? -0.1 : 0),
        )
        rebuild = e.tool === 'select'
        break
      case 'duplicate':
        r = e.duplicate()
        break
      case 'moveObject':
        if (e.current) e.setTool('move')
        break
      case 'deleteObject':
        r = e.delete()
        rebuild = true
        break
      case 'undo':
      case 'redo':
        r = e.back(action === 'redo')
        rebuild = true
        break
      case 'soil':
        e.soil = Number(id)
        break
      case 'locate': {
        const a = findBy(e.w, id)
        if (a) {
          e.select(id)
          s.focus.set(a.x, 1, a.z)
          s.fly = 0
          s.zoom = 12
          this.close()
        }
        break
      }
      case 'time':
      case 'weather':
      case 'sky':
        e.lighting(action, action === 'time' ? [382, 750, 1076, 1320][Number(id)] : Number(id))
        this.recentWrite = false
        this.drawMenu(true)
        return
      case 'center':
        this.view.fitIsland()
        return
      case 'in':
        this.view.zoomBy(0.76)
        return
      case 'out':
        this.view.zoomBy(1.32)
        return
      case 'flightUp':
      case 'flightDown':
        this.view.pan(0, 0, action === 'flightUp' ? 1 : -1)
        return
      default:
        return
    }
    if (r) this.result(r)
    this.afterEdit(rebuild)
    if (cursor && ['rotate', 'grow', 'shrink'].includes(action)) this.preview(point(cursor.x, cursor.z))
  }
  private submerge(w: World) {
    const error = divingError(w)
    if (error) return this.toast(error)
    this.input.clear()
    this.game?.stop()
    this.close()
    this.save(false)
    this.root.dataset.lens = 'dive'
    this.screen.inert = true
    this.plunge = new Plunge(eById('survey'), w, (cue) => this.sound.play(cue))
    this.sound.play('splash')
    this.last = 0
  }
  private returnFromDive(g: Game, session: Plunge) {
    session.dispose()
    this.plunge = undefined
    delete this.root.dataset.lens
    this.screen.inert = false
    this.input.clear()
    this.last = 0
    this.changed()
    const d = session.d,
      result = d.settle(g.send)
    this.sound.play(result.ok ? 'wake' : 'warn')
    this.events()
    this.hud.dirty = true
    this.paintBase()
    this.view.draw(0, 1, null)
    if (!this.overlays.active && !g.alarm) {
      const time = d.minutes ? `${d.minutes} 分钟 · ` : ''
      this.open('reef', {
        id: time + result.message,
        selected: result.ok && d.recovered.has(2) ? 'note' : '',
      })
    }
    if (!this.recentWrite) this.save(false)
  }
  run(action: string) {
    if (this.plunge) return this.plunge.actionKey(action)
    if (this.game?.alarm) {
      this.encounter.resolve(action)
      this.last = 0
      return
    }
    if (this.crossing) {
      if (action === 'skipRow') this.skipRow?.()
      return
    }
    const [a, id = '', extra = '', count = ''] = action.split(':')
    const menu = this.overlays,
      m = menu.active,
      d = menu.draft,
      g = this.game,
      w = g?.w
    const open = (s: Screen, p?: Partial<MenuState>) => this.open(s, p)
    const travel = (k: string) => this.travel(k)
    switch (a) {
      case 'back':
        return this.back()
      case 'accept':
        menu.accept()
        this.drawMenu()
        return
      case 'mute':
        this.options.muted = !this.options.muted
        this.applySettings()
        this.sound.unlock()
        this.paintBase()
        return
      case 'help':
        return open('help', { tab: this.editor ? 1 : 0 })
      case 'settings':
      case 'slots':
      case 'album':
        return open(a)
      case 'atlas':
        return open('atlas', { selected: m?.screen === 'new' ? 'new' : '' })
      case 'plot':
      case 'inspect':
        return open('departure', { id, selected: m?.selected })
      case 'chooseStart':
        if (m?.selected !== 'new' || d.mode !== 'creative' || !charts[Number(id)]) return
        d.chart = Number(id)
        this.run('create')
        return
      case 'new':
        return this.newWorld(id as Mode)
      case 'mode':
        d.mode = id as Mode
        d.legacy = 0
        this.drawMenu()
        return
      case 'startSlot':
        return this.newWorld('survival', Number(id))
      case 'tide':
        if (m?.screen === 'new' && d.mode === 'survival' && /^[0-2]$/.test(id)) {
          d.level = Number(id) as typeof d.level
          this.drawMenu(true)
        }
        return
      case 'shuffle':
        d.seed = newDraft(d.mode, this.db).seed
        this.drawMenu(true)
        return
      case 'create':
        if (!Number.isInteger(d.seed) || d.seed < 1 || d.seed > 4294967295)
          return this.toast('请输入 1 到 4294967295 之间的整数种子')
        return this.put(
          d.slot,
          startAt(
            makeWorld(
              d.mode,
              d.seed,
              d.mode === 'creative' ? 0 : d.legacy,
              short(d.name),
              d.mode === 'creative' ? 1 : d.level,
            ),
            d.mode === 'creative' ? d.chart : 0,
          ),
          true,
        )
      case 'load':
      case 'resume':
        return this.load(id ? Number(id) : this.db.last())
      case 'export': {
        const world = Number(id) === this.slot && w && !threat(w) ? w : this.db.read(Number(id)).world
        if (world)
          try {
            exportFile(world)
          } catch (err) {
            this.toast(errorText(err), 5300)
          }
        else this.toast('这份存档无法导出')
        return
      }
      case 'import': {
        importFile(
          (world) => {
            if (menu.active !== m) return
            menu.importing = world
            open('slots', { task: 'import' })
          },
          (err) => this.toast(`导入失败，原存档已保留。${errorText(err)}`, 4900),
        )
        return
      }
      case 'copy': {
        const source = Number(id)
        const data = source === this.slot && w && !threat(w) ? w : this.db.read(source).world
        if (data?.mode !== 'survival') return this.toast('需要选择生存存档')
        menu.source = source
        menu.importing = toCreative(data, `${data.name.slice(0, 15)} · 创造`)
        return open('slots', { task: 'copy' })
      }
      case 'saveas':
        if (w && !threat(w)) {
          menu.importing = structuredClone(w)
          return open('slots', { task: 'saveas' })
        }
        return this.toast('请先脱离战斗')
      case 'to':
        if (!menu.importing || (m?.task === 'copy' && Number(id) === menu.source)) return
        return this.put(Number(id), menu.importing)
      case 'tab':
      case 'bookTab':
      case 'choose':
        if (!m) return
        if (a === 'choose' && w && menu.choose(w, id)) return
        if (a === 'tab') {
          m.tab = Number(id)
          m.selected = ''
        } else if (a === 'bookTab') {
          m.id = id
          m.tab = 0
        } else m.selected = id
        this.drawMenu(a !== 'bookTab')
        return
    }
    if (!g || !w) return
    switch (a) {
      case 'land':
        return this.leaveIsland()
      case 'overview':
      case 'cube':
        if (a === 'overview' && this.view.islet.mode === 'high') return this.leaveIsland()
        return this.showIsland(a === 'overview' ? 'high' : 'cube')
      case 'pinItem': {
        if (!Object.hasOwn(items, id)) return
        const pins = w.passage.pinned,
          i = pins.indexOf(id)
        if (i >= 0) pins.splice(i, 1)
        else if (pins.length >= 12) return this.toast('最多收藏 12 项，先取消一项再试')
        else pins.unshift(id)
        this.drawMenu(true)
        this.changed()
        return
      }
      case 'lighten':
        return open('bag', { id: 'bulk' })
      case 'weightSort':
        if (m?.id === 'bulk') {
          m.id = ''
          w.passage.byWeight = false
        } else w.passage.byWeight = !w.passage.byWeight
        this.changed()
        this.drawMenu(true)
        return
      case 'reef':
        if (exploring(w)) return open('reef')
        return this.toast('先切换到无敌探索')
      case 'submerge':
        if (m?.screen === 'reef') return this.submerge(w)
        return
      case 'returnDive':
        return this.travel('', origin(w))
      case 'fit': {
        if (m?.screen !== 'reef') return
        const r = upgradeDiveKit(w, Number(id))
        this.result(r)
        if (r.ok) {
          this.changed()
          this.sound.play('make')
          this.drawMenu(true)
          this.save(false)
        }
        return
      }
      case 'swim': {
        if (!exploring(w)) return this.toast('请先进入探索')
        this.close()
        this.input.clear()
        this.result(g.swimTo(Number(id)))
        return
      }
      case 'sail':
        void this.sail(Number(id))
        return
      case 'map':
        return open('map')
      case 'toggleWalk':
        if (w.mode !== 'creative') return
        this.finishStroke()
        setExploring(w, !exploring(w))
        this.start(w, this.slot)
        this.save(false)
        return
      case 'travel':
        return travel(id)
      case 'zone':
        return this.travel('', regions[Number(id)])
      case 'pause':
        return open('pause')
      case 'home':
        if (this.save(false)) this.home()
        else
          this.ask('离开这个世界', '当前进度无法保存。若离开，将回到最近一次保存的状态。', '仍然离开', () =>
            this.home(),
          )
        return
      case 'save':
        this.save()
        return
      case 'photo':
        this.input.clear()
        g.stop()
        this.close()
        this.photo = true
        this.view.brushPoint = null
        this.view.preview = null
        eById('flashes').replaceChildren()
        this.toast('')
        this.paintBase()
        this.revealPhoto()
        return
      case 'exitPhoto':
        this.photo = false
        this.paintBase()
        return
      case 'capture':
        this.capture = true
        return
      case 'rotate':
        if (this.site) {
          this.site.angle = (this.site.angle + Math.PI * 0.5) % (Math.PI * 2)
          this.updateSite()
          return
        }
        break
    }
    if (this.editor) return this.creative(a, id)
    const cmd = (c: Command, flow: Flow = 'close') => {
      this.command(c, flow)
    }
    switch (a) {
      case 'skip':
      case 'guide':
      case 'review':
      case 'watch':
      case 'signal':
      case 'ship':
        return cmd({ cmd: a })
      case 'revive':
        g.resume()
        this.close()
        this.sound.play('wake')
        return
      case 'continue':
        cmd({ cmd: 'continue' })
        this.view.sync()
        this.paintBase()
        return
      case 'log':
      case 'status':
      case 'rest':
      case 'bag':
      case 'store':
        return open(a)
      case 'book':
        cmd({ cmd: 'journal' }, 'none')
        return open('book')
      case 'buildMenu':
        return open('build', { selected: id })
      case 'traceCost':
      case 'source':
        return open('source', { id, selected: extra })
      case 'restPack':
        return open('bag', { selected: id })
      case 'recipe':
        return open('craft', { selected: id })
      case 'facility':
      case 'interact':
        return this.interact(id)
      case 'stop':
        g.stop()
        return
      case 'track':
        return cmd({ cmd: a, route: id as 'signal' | 'boat' }, 'refresh')
      case 'camp':
        return w.atlas.current ? open('departure', { id: '0' }) : this.travel('', home)
      case 'claim':
        return cmd({ cmd: 'claim' }, 'refresh')
      case 'post': {
        if (id !== 'repair' && id !== 'strip' && id !== 'visit' && id !== 'reset') return
        const issue = postIssue(w, id)
        if (issue) return this.toast(issue)
        const apply = () => cmd({ cmd: 'post', choice: id }, 'refresh')
        if (id === 'visit' || id === 'reset') return apply()
        const verb = id === 'repair' ? '修复' : '拆取'
        return this.ask(verb + thisPost(w).name, postQuestion(w, id), verb, apply)
      }
      case 'survey': {
        const wasClear = cleared(w, w.atlas.current)
        if (
          this.command({ cmd: 'survey', id, answer: extra === '' ? undefined : Number(extra) }, 'close')
        ) {
          if (!wasClear && cleared(w, w.atlas.current)) return open('landfall')
          if (id === cacheId) return open('interact', { id })
        }
        return
      }
      case 'showMove':
        return this.travel('', point(-0.93, 10.04))
      case 'axeHelp': {
        const need = supplyHint(w, { wood: 2, stone: 1 }, 3)
        if (need) {
          this.run(need.action)
          return
        }
        return open('craft', { selected: 'axe' })
      }
      case 'benchManage':
        if (w.objects.some((a) => a.id === id && a.kind === 'bench' && near(w, a)))
          return open('interact', { id })
        return
      case 'run':
        g.runToggle = !g.runToggle
        this.hud.dirty = true
        return
      case 'use': {
        const buoy = nearestBuoy(w)
        if (buoy && !g.buoy) return open('departure', { id: String(buoy.id) })
        const choices = nearest(w)
        if (choices.length === 1) return this.interact(choices[0].id)
        if (choices.length) return open('near')
        return this.toast('再走近些，或直接点想去的物体')
      }
      case 'attack':
        return cmd({ cmd: 'attack' }, 'none')
      case 'cycle': {
        const available = Object.keys(weaponStats).filter((k) => k === 'hand' || w.player.tools[k])
        if (available.length < 2) return this.toast('还没有武器，可在制作里合成')
        return cmd(
          { cmd: 'equip', id: available[(available.indexOf(w.player.weapon) + 1) % available.length] },
          'none',
        )
      }
      case 'dodge':
        return cmd({ cmd: a, dir: g.direction }, 'none')
      case 'craft':
        if (!id) return open('craft', { selected: w.lesson === 2 ? 'axe' : '' })
        return cmd({ cmd: a, id }, 'refresh')
      case 'cook':
        return open('craft', { tab: 2 })
      case 'toggleBag':
        if (m) {
          m.screen = m.screen === 'bag' ? 'craft' : 'bag'
          m.tab = 0
          this.drawMenu()
        }
        return
      case 'drop':
        return this.ask('丢弃物品', `是否丢弃一份${itemName(id)}？丢弃后不能再捡回。`, '丢弃', () =>
          cmd({ cmd: 'transfer', id, n: 1, to: 'drop' }, 'refresh'),
        )
      case 'storePut':
        return cmd({ cmd: 'transfer', id, to: 'store', n: 1 }, 'refresh')
      case 'move':
        return cmd({ cmd: 'transfer', id: extra, n: Number(count), to: id as 'bag' | 'store' }, 'refresh')
      case 'eat':
      case 'equip':
      case 'repair':
      case 'upgrade':
      case 'service':
        return cmd({ cmd: a, id }, 'refresh')
      case 'salvage':
        return this.ask(`拆回${objectName(w, id)}`, '耗时 10 分钟，全部建材会回到背包。', '拆回', () =>
          cmd({ cmd: 'salvage', id }),
        )
      case 'sleep': {
        const hours = Number(id)
        const rest = () => cmd({ cmd: 'sleep', hours })
        if (!threat(w) && sleepPlan(w)?.options.find((choice) => choice.hours === hours)?.collapse) {
          return this.ask(
            '可能在睡梦中昏迷',
            `按当前状态睡 ${hours} 小时，生命会降到零。潮团会把你送回营地，但可能丢失物资。取消后可先处理伤病或补给。`,
            '仍要入睡',
            rest,
          )
        }
        return rest()
      }
      case 'build':
        return this.beginBuild(id)
      case 'cancelBuild':
        return this.finishBuilding()
      case 'confirmBuild': {
        const site = this.site
        if (
          site &&
          this.command({ cmd: 'build', x: site.x, z: site.z, kind: site.kind, angle: site.angle })
        )
          this.finishBuilding()
        return
      }
      case 'gather':
        return cmd({ cmd: 'collect', id })
      case 'gate':
        return cmd({ cmd: a, index: Number(id) })
      case 'gesture':
        return cmd({ cmd: a, id, action: extra as 'feed' | 'help' | 'follow' | 'pet' }, 'refresh')
      case 'read':
      case 'ring':
        return cmd({ cmd: a, id })
    }
  }

  private frame = (stamp: number) => {
    const now = performance.now()
    if (this.hidden || this.lost) return
    // A rounded timer can repeat while RAF keeps ticking. Only an explicit
    // invalidation (last=0) should refresh a paused scene on a zero delta.
    if (this.last && now <= this.last && !this.capture) return
    const dt = this.last ? clamp((now - this.last) / 1000, 0, 0.1) : 0
    this.last = now
    const g = this.game,
      active = this.playing
    const drawTime = this.pacer.take(dt, this.options.saver && !this.capture, stamp)
    if (g && this.plunge) {
      this.sound.update(g.w, false)
      this.plunge.draw(this.stage.renderer, dt, this.options.reduced, drawTime)
      if (this.plunge.d.ended) this.returnFromDive(g, this.plunge)
      return
    }
    if (active) {
      this.input.poll(dt)
      this.elapsed += dt
      if (g && !this.editor) this.recentWrite = false
    }
    const alpha = g?.update(dt, active) ?? 1
    this.events()
    if (g && active && !g.alarm) {
      if (g.arrived) {
        const id = g.arrived
        g.arrived = ''
        if (id.startsWith('swim-')) void this.sail(Number(id.slice(5)), true)
        else this.interact(id)
      }
      if (this.elapsed >= this.nextAuto && !this.editor?.painting && !threat(g.w)) {
        this.nextAuto = this.elapsed + 45
        if (!this.recentWrite) this.save(false)
      }
    }
    this.sound.update(g?.w, !!g && !this.editor && threat(g.w))
    const menu = this.overlays.screen
    const still =
      menu &&
      reading.has(menu) &&
      dt > 0 &&
      !this.editor &&
      !this.capture &&
      !this.crossing &&
      !this.view.islet.mode &&
      !g?.alarm &&
      !g?.w.ending
    if (!still && drawTime >= 0) {
      // Loss can happen inside the first draw. Its event is delivered after
      // this callback, so the flag alone cannot protect the recovery button.
      const first = this.boot && this.stage.renderer.getContext()
      if (first?.isContextLost()) return
      this.view.draw(drawTime, alpha, this.photo ? null : this.editor)
      if (this.boot && first && !first.isContextLost()) {
        this.root.inert = false
        this.boot.remove()
        this.boot = null
      }
    }
    if (this.view.islet.mode === 'intro' && this.view.islet.progress >= 1) this.leaveIsland()
    if (g && !this.editor && this.playing) this.hud.update(g, this.stage, now)
    if (this.capture) {
      this.capture = false
      const name = g?.w.name ?? '果冻屿'
      this.stage.canvas.toBlob((blob) => {
        if (blob) download(blob, `${name}-孤岛求生.png`)
        else this.toast('暂时无法保存照片')
      }, 'image/png')
    }
    if (this.uiHint && this.game && dist(this.hintPos, this.input.hoverAt) > 34) this.hint()
  }
}
