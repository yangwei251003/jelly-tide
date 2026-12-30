import { clamp, point } from './core/math'
import { pulse } from './ui/contact'
import { jelly } from './render/critters'
import { isBrush } from './game/editor'
import type { App } from './app'
type Drag = 'turn' | 'pan' | 'body' | 'brush' | 'place' | 'pinch' | 'rest'
interface Contact {
  startX: number
  startY: number
  x: number
  y: number
  action: Drag
  body: string
  moved: boolean
}
const play: Record<string, string> = {
  KeyE: 'use',
  KeyF: 'attack',
  KeyR: 'run',
  KeyQ: 'cycle',
  Space: 'dodge',
  Tab: 'bag',
  KeyC: 'craft',
  KeyB: 'buildMenu',
  KeyH: 'rest',
  KeyK: 'reef',
  KeyL: 'log',
  KeyJ: 'book',
  KeyM: 'map',
}
const edit: Record<string, string> = { KeyR: 'rotate', Delete: 'deleteObject', Backspace: 'deleteObject' }
const common: Record<string, string> = {
  KeyP: 'photo',
  KeyZ: 'overview',
  KeyG: 'atlas',
  KeyV: 'toggleWalk',
  KeyM: 'map',
  Escape: 'back',
}
const shortcuts: Record<string, string> = { KeyZ: 'undo', KeyY: 'redo', KeyD: 'duplicate' }
const same: Record<string, string> = {
  Tab: 'bag',
  KeyC: 'craft',
  KeyB: 'build',
  KeyH: 'rest',
  KeyK: 'reef',
  KeyL: 'log',
  KeyJ: 'book',
  KeyM: 'map',
}
export class Inputs {
  private keys = new Set<string>()
  private points = new Map<number, Contact>()
  private actionTap?: { id: number; button: HTMLButtonElement; x: number; y: number; moved?: boolean }
  private actionRelease?: { id: number; x: number; y: number }
  private joy?: HTMLElement
  private joyId = -1
  private pressedForward = -Infinity
  private quickRun = false
  private stick = point(0, 0)
  private hoverTime = 0
  hoverAt = point(0, 0)
  constructor(private app: App) {
    const canvas = app.stage.canvas
    window.addEventListener('keydown', this.keydown)
    window.addEventListener('keyup', (e) => {
      app.plunge?.keyup(e.code)
      this.keys.delete(e.code)
      if (e.code === 'KeyW' || e.code === 'ArrowUp') this.quickRun = false
    })
    // The fixed title controls can be the first touch after a cold start.
    // Let the finger land and capture before a slow audio device opens.
    // A trusted touch release is also a user activation on mobile.
    const coverKeys = '.cover button[data-act]'
    window.addEventListener(
      'pointerdown',
      (e) => {
        // A fresh press, even on the canvas or outside the HUD, owns the
        // next pointer click. Reused IDs must not suppress this new gesture.
        this.actionRelease = undefined
        if (e.pointerType === 'touch' && e.target instanceof Element && e.target.closest(coverKeys)) return
        app.sound.unlock()
      },
      { capture: true, passive: true },
    )
    // A finger down doesn't activate audio on all mobile engines. A trusted
    // release (or an accessible click) is the next chance to resume a WebAudio
    // context that is still suspended. Never queue delayed actions for it.
    const resumeAudio = (e: Event) => {
      if (e.isTrusted && !app.sound.running) app.sound.unlock()
    }
    window.addEventListener('pointerup', resumeAudio, { capture: true, passive: true })
    window.addEventListener('click', resumeAudio, { capture: true, passive: true })
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    canvas.addEventListener('pointerdown', this.down)
    canvas.addEventListener('pointermove', this.move)
    canvas.addEventListener('pointerup', (e) => this.up(e, true))
    canvas.addEventListener('pointercancel', (e) => this.up(e, false))
    canvas.addEventListener('lostpointercapture', (e) => this.up(e, false))
    canvas.addEventListener('pointerleave', () => {
      app.hint()
      if (!this.points.size) app.preview(null)
    })
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (
          !app.game ||
          app.overlays.active ||
          app.plunge ||
          app.game?.alarm ||
          app.crossing ||
          app.view.islet.mode === 'intro'
        )
          return
        e.preventDefault()
        app.view.zoomBy(Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 0.037 : 0.0012), -0.55, 0.55)))
        app.hint()
      },
      { passive: false },
    )
    // A fast tap after a canvas stroke can arrive as down/up without a click.
    // Act on the release once. Preserve mouse, keyboard and assistive clicks.
    // A browser does not synthesize click for the second finger. One thumb
    // can stay on the stick while the other presses a field or dive action.
    // Compact Chromium/WebView can omit the first click following a joystick
    // drag even though pointerdown and pointerup hit the same belt control.
    // The fixed title controls and HUD accept release. Scrolling lists,
    // native selects, text fields and the rest of the dialogs keep clicks.
    const activeThumb =
      '#base .actions .action, #base .stride, #base .belt-item, #base .minimap, #base .vitals, #base .top-world [data-act="pause"], .submerged .dive-action'
    const quickAction = `${coverKeys}, .history button[data-act="undo"], .history button[data-act="redo"], .top-world button[data-act="save"], ${activeThumb}`
    app.root.addEventListener('pointerdown', (e) => {
      const button = (e.target as Element).closest<HTMLButtonElement>(quickAction)
      if (
        button &&
        !button.disabled &&
        (e.isPrimary || button.matches(activeThumb)) &&
        e.pointerType === 'touch'
      ) {
        this.actionTap = { id: e.pointerId, button, x: e.clientX, y: e.clientY }
        button.setPointerCapture(e.pointerId)
        return
      }
      const node = (e.target as HTMLElement).closest<HTMLElement>('[data-joy]')
      if (!node || this.joy) return
      e.preventDefault()
      this.joy = node
      this.joyId = e.pointerId
      node.setPointerCapture(e.pointerId)
      this.joystick(e)
    })
    app.root.addEventListener('pointermove', (e) => {
      this.joystick(e)
      const tap = this.actionTap
      if (tap?.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 14) tap.moved = true
    })
    app.root.addEventListener(
      'click',
      (e) => {
        // Native compatibility clicks can be retargeted to another element
        // when the release replaces the HUD, e.g. minimap → voyage atlas.
        // Match the last release until consumed or a fresh press arrives.
        // A blocked UI can deliver this click seconds later with a new ID.
        // Keyboard and programmatic activations have no click count.
        const hit = this.actionRelease
        if (
          hit &&
          e.detail &&
          (('pointerId' in e && e.pointerId === hit.id) ||
            Math.hypot(e.clientX - hit.x, e.clientY - hit.y) <= 20)
        ) {
          this.actionRelease = undefined
          e.preventDefault()
          e.stopImmediatePropagation()
        }
      },
      true,
    )
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      app.root.addEventListener(type, (e) => {
        if (e.pointerId === this.joyId) this.restJoy()
        const tap = this.actionTap
        if (tap?.id !== e.pointerId) return
        this.actionTap = undefined
        this.actionRelease = { id: e.pointerId, x: e.clientX, y: e.clientY }
        if (type !== 'pointerup' || tap.moved || !tap.button.isConnected || tap.button.closest('[inert]'))
          return
        if (Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 14) return
        const hit = document.elementFromPoint(e.clientX, e.clientY)
        if (hit && tap.button.contains(hit)) tap.button.click()
      })
  }
  private joystick = (e: PointerEvent) => {
    if (!this.joy || e.pointerId !== this.joyId) return
    const r = this.joy.getBoundingClientRect()
    const dx = e.clientX - r.x - r.width * 0.5,
      dy = e.clientY - r.y - r.height * 0.5
    const size = r.width * 0.29,
      h = Math.max(size, Math.hypot(dx, dy))
    this.stick = point(dx / h, dy / h)
    const knob = this.joy.querySelector('i')!
    knob.style.transform = `translate(${this.stick.x * size}px,${this.stick.z * size}px)`
  }
  private restJoy() {
    if (this.joy) this.joy.querySelector('i')!.style.transform = ''
    this.joy = undefined
    this.joyId = -1
    this.stick = point(0, 0)
  }
  clear() {
    if (this.actionTap) {
      const { id, x, y } = this.actionTap
      this.actionRelease = { id, x, y }
    }
    this.actionTap = undefined
    this.keys.clear()
    this.pressedForward = -Infinity
    this.quickRun = false
    this.points.clear()
    this.restJoy()
    this.app.stage.release()
    // A blur, suspension or device reset can end pointer capture without
    // delivering a pointerup. Keep completed strokes, cancel a pending hold.
    if (this.app.editor?.painting) this.app.editor.finishGesture()
    else this.app.editor?.end()
    this.app.hint()
  }
  private keydown = (e: KeyboardEvent) => {
    const app = this.app,
      menu = app.overlays,
      code = e.code,
      mod = e.ctrlKey || e.metaKey
    app.sound.unlock()
    if (e.isComposing || e.altKey) return
    if (app.plunge) return app.plunge.key(e)
    if (app.game?.alarm) return app.encounter.key(e)
    if (app.crossing) {
      if (!e.repeat && ['Space', 'Enter', 'Escape'].includes(code)) {
        e.preventDefault()
        app.run('skipRow')
      }
      return
    }
    if (app.view.islet.mode) {
      if (code === 'Tab') return
      if (app.view.islet.mode === 'intro') {
        app.leaveIsland()
        if (['Space', 'Enter', 'Escape'].includes(code)) {
          e.preventDefault()
          return
        }
      } else {
        if (['KeyZ', 'Escape', 'KeyM'].includes(code)) {
          e.preventDefault()
          if (!e.repeat) app.leaveIsland()
        }
        return
      }
    }
    if (menu.active) {
      if (!mod && menu.pocketKey(e)) return
      if (code === 'Escape') {
        e.preventDefault()
        if (!e.repeat) app.run('back')
      } else if (
        code === 'Tab' &&
        menu.screen === 'bag' &&
        document.activeElement?.matches('[role="dialog"]') &&
        !e.shiftKey
      ) {
        e.preventDefault()
        if (!e.repeat) app.run('back')
      } else if (code === 'Tab') menu.trap(e)
      else if (
        !mod &&
        same[code] === menu.screen &&
        !(e.target as HTMLElement)?.matches?.('input,select')
      ) {
        e.preventDefault()
        if (!e.repeat) app.run('back')
      }
      return
    }
    if (!app.game) return
    if (e.target instanceof HTMLInputElement && code !== 'Escape') return
    if (mod && code === 'KeyS') {
      e.preventDefault()
      if (!e.repeat) app.save()
      return
    }
    if (app.photo) {
      app.revealPhoto()
      if (['KeyP', 'Escape', 'Enter'].includes(code)) {
        e.preventDefault()
        if (!e.repeat) app.run(code === 'Enter' ? 'capture' : 'exitPhoto')
      }
      return
    }
    if (app.site) {
      if (['KeyR', 'Escape', 'Enter'].includes(code)) {
        e.preventDefault()
        if (!e.repeat)
          app.run(code === 'KeyR' ? 'rotate' : code === 'Enter' ? 'confirmBuild' : 'cancelBuild')
      }
      return
    }
    if (mod && !app.editor) return
    const key = mod
      ? e.shiftKey && code === 'KeyZ'
        ? 'redo'
        : shortcuts[code]
      : common[code] || (app.editor ? edit : play)[code]
    if (key) {
      e.preventDefault()
      if (!e.repeat) {
        this.poll(0)
        app.run(key)
      }
    } else if (!mod) {
      if (code.startsWith('Arrow')) e.preventDefault()
      if (!app.editor && !e.repeat && (code === 'KeyW' || code === 'ArrowUp')) {
        this.quickRun = e.timeStamp - this.pressedForward < 310
        this.pressedForward = e.timeStamp
      }
      this.keys.add(code)
    }
  }
  poll(dt: number) {
    const app = this.app,
      g = app.game
    if (!g) return
    const has = (k: string) => +this.keys.has(k)
    const x = has('KeyD') + has('ArrowRight') - has('KeyA') - has('ArrowLeft') + this.stick.x
    const z = has('KeyS') + has('ArrowDown') - has('KeyW') - has('ArrowUp') + this.stick.z
    const shift = has('ShiftLeft') + has('ShiftRight')
    if (app.editor) {
      const amount = dt * clamp(app.stage.zoom * 0.6, 5, 23) * (shift ? 1.7 : 1)
      app.view.pan(x * amount, z * amount, (has('KeyE') - has('KeyQ')) * dt * 7)
    } else {
      g.direction = app.stage.unrotate(x, z)
      g.sprint = !!shift || this.quickRun
    }
  }
  private down = (ev: PointerEvent) => {
    const { app, points } = this,
      s = app.stage,
      e = app.editor,
      canvas = s.canvas,
      x = ev.clientX,
      y = ev.clientY
    if (app.overlays.active || app.game?.alarm || app.crossing) return
    if (app.view.islet.mode === 'intro') {
      ev.preventDefault()
      app.leaveIsland()
      return
    }
    if (app.photo) app.revealPhoto()
    ev.preventDefault()
    canvas.focus({ preventScroll: true })
    canvas.setPointerCapture(ev.pointerId)
    const p: Contact = { startX: x, startY: y, x, y, action: 'turn', body: '', moved: false }
    points.set(ev.pointerId, p)
    app.hint()
    if (points.size > 1) {
      s.release()
      e?.finishGesture()
      for (const point of points.values()) {
        point.action = 'pinch'
        point.moved = true
      }
      if (!app.view.islet.mode) app.preview(null)
      return
    }
    if (app.view.islet.mode) {
      app.view.islet.press(true)
      if (app.view.islet.mode === 'cube') {
        app.sound.duang(1.52)
        pulse(app.options, [16, 115, 9])
      }
      return
    }
    if (ev.button === 1 && e) {
      p.action = 'pan'
      return
    }
    if (ev.button !== 0 || app.photo || app.site) return
    if (e && isBrush(e.tool)) {
      p.action = 'brush'
      const pos = s.world(x, y)
      if (pos) {
        app.changed()
        app.preview(pos)
        s.ripple(pos)
        e.begin(pos, ev.pressure || 0.5)
      }
      return
    }
    if (e && (e.tool === 'place' || e.tool === 'move')) {
      p.action = 'place'
      app.preview(s.world(x, y))
      return
    }
    const kind = s.press(x, y, ev.pressure || 0.5)
    if (!kind) s.ripple(s.world(x, y))
    if (kind) {
      p.body = s.pressed?.root.userData.id ?? ''
      p.action = 'body'
      if (jelly(kind)) {
        app.sound.duang(Math.max(0.91, (s.pressed?.root.scale.x ?? 1) * 1.37))
        pulse(app.options, [12, 114, 8])
      } else app.sound.play('bubble', s.pressed?.root.scale.x ?? 1, 0.55)
    }
  }
  private move = (ev: PointerEvent) => {
    const { app, points } = this,
      s = app.stage,
      e = app.editor,
      p = points.get(ev.pointerId)
    const x = ev.clientX,
      y = ev.clientY
    this.hoverAt.x = x
    this.hoverAt.z = y
    if (app.photo && ev.pointerType === 'mouse') app.revealPhoto()
    if (!p) {
      if (
        !app.game ||
        app.game.alarm ||
        app.view.islet.mode ||
        app.overlays.active ||
        app.photo ||
        ev.pointerType === 'touch'
      )
        return
      if (e && (isBrush(e.tool) || e.tool === 'place' || e.tool === 'move')) {
        app.preview(s.world(x, y))
        return
      }
      if (performance.now() - this.hoverTime > 65) {
        this.hoverTime = performance.now()
        app.hint(s.pick(x, y)?.id ?? '', x, y)
      }
      return
    }
    const dx = x - p.x,
      dy = y - p.y
    if (Math.hypot(x - p.startX, y - p.startY) > 5) p.moved = true
    if (p.action === 'pinch') {
      const other = Array.from(points.values()).find((v) => v !== p)
      if (other) {
        const d1 = Math.hypot(other.x - p.x, other.y - p.y),
          d2 = Math.hypot(other.x - x, other.y - y)
        if (d2 > 16 && d1 > 16) app.view.zoomBy(clamp(d1 / d2, 0.75, 1.35))
        if (e && !app.view.islet.mode)
          app.view.pan(-dx * s.scaleScreen * 0.5, (-dy * s.scaleScreen * 0.5) / Math.sin(s.pitch))
      }
    } else if (p.action === 'body') s.pull(x, y, ev.pressure || 0.5)
    else if (p.action === 'brush' || p.action === 'place') {
      const pos = s.world(x, y)
      app.preview(pos)
      if (pos && e?.painting) e.drag(pos, ev.pressure || 0.5)
    } else if (p.moved && p.action === 'turn' && !s.title) {
      s.yaw -= dx * 0.0068
      s.pitch = clamp(s.pitch + dy * 0.0051, 0.32, 1.373)
    } else if (p.action === 'pan')
      app.view.pan(-dx * s.scaleScreen, (-dy * s.scaleScreen) / Math.sin(s.pitch))
    p.x = x
    p.y = y
  }
  private up(ev: PointerEvent, tap: boolean) {
    const { app, points } = this,
      s = app.stage,
      p = points.get(ev.pointerId)
    if (!p) return
    points.delete(ev.pointerId)
    if (app.view.islet.mode) {
      if (!points.size) app.view.islet.press(false)
      return
    }
    if (p.action === 'pinch') {
      for (const point of points.values()) point.action = 'rest'
      if (app.editor && !points.size) app.paintBase()
      return
    }
    if (p.action === 'body') {
      s.release()
      if (p.moved) app.sound.play('bubble', 0.8, 0.739)
    }
    if (p.action === 'brush') {
      if (tap) app.editor?.end()
      else app.editor?.finishGesture()
      app.paintBase()
      if (ev.pointerType === 'touch') app.preview(null)
      return
    }
    if (tap && ev.button === 0 && (!p.moved || p.action === 'place') && p.action !== 'rest')
      app.tap(ev.clientX, ev.clientY, p.body)
  }
}
