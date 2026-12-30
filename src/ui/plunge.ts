import type { WebGLRenderer } from 'three'
import type { World } from '../game/state'
import { clamp } from '../core/math'
import { Dive, actionTips, swell } from '../game/diving'
import type { Cue } from '../game/events'
import type { Mark } from '../data/reefs'
import { WaterColumn } from '../render/reef'
import { traceDepth } from './soundings'
import { btn, round } from './parts'
import { icon } from './icons'
import { findIcon } from './relic'

const movement = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
const put = (el: HTMLElement, text: string) => {
  if (el.textContent !== text) el.textContent = text
}
function badge(x: number, y: number) {
  return `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%)`
}
export class Plunge {
  readonly d: Dive
  private view: WaterColumn
  private keys = new Set<string>()
  private pointer?: number
  private x = 0
  private y = 0
  private anchor?: Mark
  private waypoint?: Mark
  private follow = -1
  private bearing: HTMLButtonElement
  private label: HTMLElement
  private until = 0
  private paused = false
  private brief = ''
  private expires = 0
  private moved = false
  private stale = false
  private stick: HTMLElement
  private nub: HTMLElement
  private hint: HTMLElement
  private meter: HTMLElement
  private arrow: HTMLElement
  private action: HTMLButtonElement
  private word: HTMLElement
  private valve: HTMLElement
  private bar: HTMLElement
  private waterline: HTMLElement
  private level: HTMLElement
  private target: HTMLElement
  private count: HTMLElement
  private walker: SVGCircleElement
  private sonar: HTMLElement[]
  private mark: HTMLElement
  private dot: HTMLElement
  private vents: HTMLElement[]
  private streams: HTMLElement[]
  private veil: HTMLElement
  private slab: HTMLElement
  private turns = 0
  constructor(
    private panel: HTMLElement,
    w: World,
    sound: (cue: Cue) => void,
  ) {
    const d = new Dive(w, (msg, cue) => {
      this.brief = msg
      this.expires = this.d.age + 1.68
      sound(cue)
    })
    this.d = d
    const r = d.reef
    this.view = new WaterColumn(d)
    panel.innerHTML = `<section class="submerged" aria-label="浅潜 · ${r.name}" tabindex="-1">
    <div class="depth-overlay" aria-hidden="true">
      ${d.reef.streams.map((f, i) => `<div class="eddy flow-${i % 2} ${f[3] < 0 ? 'leftward' : ''}"><i></i><i></i><i></i><b>› › ›</b></div>`).join('')}
      ${d.vents.map(() => `<div class="vent">${icon('bubble', 19)}<span>补气</span></div>`).join('')}
      ${d.sites.map((_, k) => `<div class="echo-pin">${findIcon(d.id, k)}<small>${k + 1}</small></div>`).join('')}
      <div class="flow-buoy" hidden>${icon('flag', 26)}<b>顺潮</b></div>
      <span class="course-dot"></span>
    </div>
    <div class="dive-band">
      <div class="dive-gauge"><header><b class="air-readout">${icon('bubble', 19)}<span class="air-label"></span></b>
      <span class="depth-label"></span></header><div><i></i></div><p>${r.name} · <span class="haul-label"></span></p></div>
      <div class="echo-map">${traceDepth(w, true)}</div>
      ${round('holdDive', 'pause', '暂停浅潜', 'dive-action')}
    </div>
    <button type="button" class="dive-target dive-action" data-act="aimDive"><i aria-hidden="true">➤</i><b></b><span></span></button>
    <div class="dive-control">
      <div class="dive-stick" aria-label="游动摇杆"><i></i><i></i><b></b><span>游动</span></div>
      <div class="dive-right">
        ${btn('riseDive', '上浮', 'raise', 'dive-action soft')}
        <button class="lift-catch dive-action" data-act="takeDive">${icon('hand', 25)}<b>打捞</b></button>
      </div>
    </div>
    <div class="dive-caption" role="status"><span></span><div class="listening" hidden><i></i></div></div>
    <div class="dive-hold" hidden><div role="dialog" aria-modal="true" aria-label="浅潜暂停">
      <h2>${r.name}</h2><p>浅潜已暂停，潜息不会减少。</p>
      <p>${actionTips[r.method]} 在气泡处或水面换气。上浮后带回发现。</p>
      ${btn('resumeDive', '继续浅潜', 'play', 'primary wide')}${btn('riseDive', '上浮结算', 'raise', 'soft wide')}
    </div></div>
    </section>`
    const el = <T extends Element = HTMLElement>(s: string) => panel.querySelector<T>(s)!
    const many = (s: string) => Array.from(panel.querySelectorAll<HTMLElement>(s))
    this.slab = el('.submerged')
    this.stick = el('.dive-stick')
    this.nub = el('.dive-stick b')
    this.bearing = el('.dive-target')
    this.label = el('.dive-target b')
    this.target = el('.dive-target span')
    this.arrow = el('.dive-target i')
    this.hint = el('.dive-caption span')
    this.valve = el('.listening')
    this.bar = el('.listening i')
    this.sonar = many('.echo-pin')
    this.mark = el('.flow-buoy')
    this.dot = el('.course-dot')
    this.vents = many('.vent')
    this.streams = many('.eddy')
    this.waterline = el('.air-label')
    this.level = el('.depth-label')
    this.count = el('.haul-label')
    this.meter = el('.dive-gauge div i')
    this.walker = el<SVGCircleElement>('.reef-walker')
    this.action = el<HTMLButtonElement>('.lift-catch')
    this.word = el('.lift-catch b')
    this.veil = el('.dive-hold')
    // The small profile is an instrument, not another steering surface.
    // A stray tap on a gauge should never send the player down to the bed.
    this.slab.onpointerdown = (e) => {
      if (
        this.pointer != null ||
        this.paused ||
        d.comingUp ||
        (e.target as Element).closest('button,.dive-band,.dive-target,.dive-caption')
      )
        return
      this.moved = true
      this.pointer = e.pointerId
      this.slab.setPointerCapture(e.pointerId)
      this.clearCourse()
      if (this.stick.contains(e.target as Node)) {
        const rect = this.stick.getBoundingClientRect()
        this.anchor = [rect.left + rect.width * 0.5, rect.top + rect.height * 0.5]
      }
      this.aim(e)
    }
    this.slab.onpointermove = (e) => this.aim(e)
    this.slab.onpointerup = (e) => {
      if (e.pointerId === this.pointer) this.release(false)
    }
    this.slab.onpointercancel = this.slab.onlostpointercapture = (e) => {
      if (e.pointerId === this.pointer) this.release(true)
    }
    this.slab.focus({ preventScroll: true })
  }
  private aim(e: PointerEvent) {
    const d = this.d
    if (e.pointerId !== this.pointer || this.paused) return
    if (this.anchor) {
      const a = e.clientX - this.anchor[0],
        b = e.clientY - this.anchor[1]
      const scale = Math.max(31, Math.hypot(a, b))
      this.x = a / scale
      this.y = b / scale
      this.nub.style.transform = badge(this.x * 27, this.y * 27)
    } else if (this.view.pixels > 0 && Number.isFinite(this.view.pixels)) {
      const p = this.view.project(d.x, d.depth)
      const x = clamp(d.x + (e.clientX - p.x) / this.view.pixels, 0.65, d.reef.span - 0.65)
      const depth = clamp(d.depth + (e.clientY - p.y) / this.view.pixels, 0.36, Math.max(...d.reef.depths))
      const target = d.sites.find(
        (mark, k) => d.open(k) && Math.hypot(x - mark[0], depth - mark[1]) * this.view.pixels < 26,
      )
      this.waypoint =
        target ??
        (d.canChart && Math.hypot(x - d.buoy[0], depth - d.buoy[1]) * this.view.pixels < 29
          ? d.buoy
          : [x, depth])
      this.until = d.age + 6.4
    }
  }
  private clearCourse() {
    this.waypoint = undefined
    this.follow = -1
  }
  // A tap on a bearing is the same short swim as a tap on a visible mark.
  // It never teleports, bypasses currents or performs the recovery.
  private steerToMark() {
    const d = this.d
    if (this.follow >= 0) {
      this.clearCourse()
      return
    }
    if (
      this.pointer != null ||
      this.keys.size ||
      this.paused ||
      d.comingUp ||
      d.hauling ||
      d.available ||
      d.next < 0 ||
      d.lowAir
    )
      return
    this.moved = true
    this.expires = 0
    this.follow = d.next
    this.waypoint = this.follow === 3 ? d.buoy : d.sites[this.follow]
    this.until = d.age + 6.4
  }
  private release(drop = true) {
    this.pointer = undefined
    this.anchor = undefined
    this.x = 0
    this.y = 0
    this.nub.style.transform = ''
    if (drop) this.clearCourse()
  }
  pause(stop = true) {
    this.keys.clear()
    this.release()
    this.paused = stop
    this.veil.hidden = !stop
    this.stale = false
    for (const child of this.slab.children)
      if (child instanceof HTMLElement && child !== this.veil) child.inert = stop
    if (stop) this.veil.querySelector('button')?.focus({ preventScroll: true })
    else this.slab.focus({ preventScroll: true })
  }
  actionKey(key: string) {
    if (key === 'resumeDive') {
      this.pause(false)
      return
    }
    if (key === 'holdDive') {
      this.pause()
      return
    }
    if (key === 'aimDive') return this.steerToMark()
    if (key === 'riseDive') {
      this.pause(false)
      this.d.ascend()
    } else if (key === 'takeDive' && !this.paused) {
      this.clearCourse()
      this.d.take()
    }
  }
  keyup(code: string) {
    this.keys.delete(code)
  }
  key(e: KeyboardEvent) {
    const k = e.code
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (k === 'Tab' && this.paused) {
      const buttons = Array.from(this.veil.querySelectorAll('button'))
      const next = buttons.find((b) => b !== document.activeElement)
      next?.focus()
    } else if (k === 'Escape' || k === 'KeyP') {
      if (!e.repeat) this.pause(!this.paused)
    } else if (this.paused) return
    else if (movement.includes(k)) {
      this.keys.add(k)
      this.moved = true
      this.clearCourse()
    } else if (k === 'KeyG') {
      if (!e.repeat) this.steerToMark()
    } else if (k === 'KeyR' || k === 'Space' || k === 'KeyE' || k === 'KeyF') {
      if (!e.repeat) this.actionKey(k === 'KeyR' ? 'riseDive' : 'takeDive')
    } else return
    e.preventDefault()
  }
  private message() {
    const d = this.d
    if (d.comingUp) return '正在上浮'
    if (d.lowAir) return d.safe ? '正在补气' : '潜息不足，立即上浮或就近补气'
    if (this.expires > d.age) return this.brief
    if (d.hauling) return '缆钩已扣紧，向上游'
    if (d.actionAt === 1) return actionTips[d.reef.method]
    if (d.shelter >= 0 && d.air < d.tank) return '气泡补给中'
    if (d.actionAt >= 0) return `打捞 · ${d.label(d.actionAt)}`
    if (this.follow >= 0) return '再点一次或拨摇杆停止跟随'
    if (!this.moved) return '点左上方的游向，或拖摇杆游动'
    if (Math.abs(d.force) > 1) return '涡流加快消耗，绕向平静处'
    if (d.next === 3) return '可选 · 游到右上方的顺潮标，缩短邻岛航程'
    if (d.next < 0) return '探索完毕，点上浮带回发现'
    return ''
  }
  private paint() {
    const d = this.d,
      v = this.view
    const locate = (el: HTMLElement, [x, y]: Mark) => {
      const p = v.project(x, y)
      el.style.transform = badge(p.x, p.y)
    }
    this.dot.hidden = !this.waypoint
    if (this.waypoint) locate(this.dot, this.waypoint)
    this.mark.hidden = !d.canChart
    if (d.canChart) locate(this.mark, d.buoy)
    for (let i = 0; i < d.sites.length; i++) {
      const b = this.sonar[i]
      b.hidden = !d.open(i) || (d.hauling && i === 1)
      if (!b.hidden) {
        const active = d.actionAt === i
        b.classList.toggle('within', active)
        // Reaching with goggles need not hide the object two metres away.
        // Fade it only as the swimmer actually crosses the illustrated marker.
        const [x, y] = d.sites[i]
        const strength = active
          ? String(
              Math.round(32 + 68 * clamp((Math.hypot(d.x - x, d.depth - y) * v.pixels - 21) / 36)) / 100,
            )
          : ''
        if (b.style.opacity !== strength) b.style.opacity = strength
        locate(b, d.sites[i])
      }
    }
    for (let i = 0; i < d.vents.length; i++) locate(this.vents[i], d.vents[i])
    for (let i = 0; i < d.reef.streams.length; i++) {
      const [x, y, r] = d.reef.streams[i],
        el = this.streams[i]
      locate(el, [x, y])
      if (this.turns % 10 === 0) el.style.width = `${(v.pixels * r * 2).toFixed(1)}px`
      el.style.opacity = (0.24 + 0.62 * swell(d.age, i)).toFixed(2)
    }
    const mx = Math.max(...d.reef.depths) + 1
    this.walker.setAttribute('cx', String((316 * d.x) / d.reef.span))
    this.walker.setAttribute('cy', String(7 + (60 * d.depth) / mx))
    this.action.disabled = !d.available
    this.slab.classList.toggle('urgency', d.lowAir && !d.safe)
    put(this.word, d.verb)
    put(this.waterline, d.free ? '无限潜息' : `潜息 ${Math.ceil(d.air)}`)
    put(this.level, `${d.depth.toFixed(1)} 米`)
    put(this.count, `${[0, 1, 2].filter((k) => d.has(k)).length} / 3`)
    this.meter.style.transform = `scaleX(${d.air / d.tank})`
    const k =
      d.hauling || d.comingUp ? -1 : this.follow >= 0 ? this.follow : d.actionAt >= 0 ? d.actionAt : d.next
    const following = this.follow >= 0
    this.bearing.disabled = !following && (k < 0 || d.available || d.lowAir)
    if (this.bearing.getAttribute('aria-pressed') !== String(following))
      this.bearing.setAttribute('aria-pressed', String(following))
    put(this.label, following ? '停止' : d.available ? '已到' : this.bearing.disabled ? '' : '游向')
    if (k >= 0) {
      const [a, b] = k === 3 ? d.buoy : d.sites[k],
        dx = a - d.x,
        dy = b - d.depth
      put(this.target, d.available ? d.label(k) : `${d.label(k)} · ${Math.round(Math.hypot(dx, dy))} 米`)
      this.arrow.style.rotate = `${Math.atan2(dy, dx)}rad`
    } else {
      put(this.target, d.hauling ? '提起遗物' : '返回水面')
      this.arrow.style.rotate = '-90deg'
    }
    put(this.hint, this.message())
    const valve = d.reef.method === '校阀'
    this.valve.hidden = d.actionAt !== 1 || (!valve && d.reef.method !== '听音')
    if (!this.valve.hidden) {
      this.valve.classList.toggle('dial', valve)
      this.bar.style.left = `${100 * (valve ? d.dial : d.hearing)}%`
    }
    this.turns++
  }
  draw(renderer: WebGLRenderer, dt: number, reduced: boolean, drawTime = dt) {
    if (this.paused && this.stale) return
    const d = this.d
    if (!this.paused) {
      const held = (a: string, b: string) => Number(this.keys.has(a) || this.keys.has(b))
      let x = this.x + held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft')
      let y = this.y + held('KeyS', 'ArrowDown') - held('KeyW', 'ArrowUp')
      if (this.waypoint) {
        const dx = this.waypoint[0] - d.x,
          dy = this.waypoint[1] - d.depth
        if (Math.hypot(dx, dy) < 0.36 || d.age > this.until || (this.follow >= 0 && d.lowAir))
          this.clearCourse()
        else {
          x = clamp(dx * 1.8 - d.force / d.speed, -1, 1)
          y = clamp(dy * 1.8, -1, 1)
        }
      }
      d.update(dt, x, y)
      if (this.follow >= 0 && d.besideTarget(this.follow)) this.clearCourse()
    }
    if (drawTime < 0) return
    this.view.draw(renderer, drawTime, reduced)
    this.stale = this.paused
    this.paint()
  }
  refit() {
    this.stale = false
    this.release()
  }
  dispose() {
    this.view.dispose()
    this.panel.replaceChildren()
  }
}
