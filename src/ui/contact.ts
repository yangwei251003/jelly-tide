import type { Sound } from '../assets/audio'
import type { Options } from '../game/save'

const gel =
  '.launch,.belt-item,.action,.sea-pin,.sea-sign,.isle,.item-cell,.bind-tab,.btn.primary,.btn.selected,.btn.coral,.tide-level button,.btn.stride,.tool,.learn,.tabs .btn,.toggle,.vitals,.minimap,.history button,.brush-btn'
const springs = new WeakMap<HTMLElement, Animation>()
let lastPulse = -Infinity

// A short compression followed by two increasingly small changes in aspect.
// Scale rather than transform keeps joystick and fly-out anchor positions intact.
function wobble(button: HTMLElement, soft: boolean) {
  if (!button.animate) return
  const wide = button.offsetWidth > button.offsetHeight * 2
  const page = button.matches('[role=dialog]')
  const squash = page ? 0.025 : wide ? 0.04 : 0.09
  const steps = [-1, 0.77, -0.4, 0.17, -0.07, 0]
  const offsets = [0, 0.21, 0.44, 0.65, 0.82, 1]
  springs.get(button)?.cancel()
  const spring = button.animate(
    steps.map((p, i) => ({
      offset: offsets[i],
      scale: `${1 - p * squash} ${1 + p * (page ? 0.034 : soft ? 0.155 : 0.085)}`,
      easing: 'cubic-bezier(.23,.12,.19,.99)',
    })),
    { duration: soft ? 398 : 264 },
  )
  springs.set(button, spring)
}

// Chromium on Android sometimes dispatches the tail of an array pattern
// after the next interaction. Give the echo its own deadline and abandon it
// on a new input, app switch, settings change, or a long main-thread stall.
let cancelEcho: (() => void) | undefined
function shake(ms: number) {
  try {
    return navigator.vibrate(ms)
  } catch {
    // Embedded pages may disallow haptics. The action must still run.
    return false
  }
}
export function pulse(o: Options, pattern: number | readonly [number, number, number]) {
  cancelEcho?.()
  const now = performance.now()
  if (!o.haptic || document.hidden || !navigator.vibrate || now - lastPulse < 95) return
  const first = typeof pattern === 'number' ? pattern : pattern[0]
  if (!shake(first)) return
  lastPulse = now
  if (typeof pattern === 'number') return
  const due = first + pattern[1]
  const cancel = () => {
    window.clearTimeout(timer)
    window.removeEventListener('pointerdown', cancel, true)
    window.removeEventListener('keydown', cancel, true)
    window.removeEventListener('pagehide', cancel)
    document.removeEventListener('visibilitychange', cancel)
    cancelEcho = undefined
  }
  // A busy view can hold the first pulse in the browser's queue until the
  // click handler and layout are done. Wait for a separate task before
  // timing the gap, so two late calls don't cancel one another.
  let timer = window.setTimeout(() => {
    const spent = performance.now() - now
    const gap = Math.max(first + 68, Math.ceil(due - spent))
    if (spent + gap > due + 112) return cancel()
    timer = window.setTimeout(() => {
      cancel()
      if (o.haptic && !document.hidden && performance.now() - now <= due + 112) shake(pattern[2])
    }, gap)
  }, 1)
  cancelEcho = cancel
  window.addEventListener('pointerdown', cancel, { capture: true, passive: true })
  window.addEventListener('keydown', cancel, true)
  window.addEventListener('pagehide', cancel)
  document.addEventListener('visibilitychange', cancel)
}

export function activate(
  root: HTMLElement,
  target: HTMLElement,
  options: Options,
  sound: Sound,
  act: () => void,
) {
  const key = target.dataset.act
  const soft = target.matches(gel)
  const small = target.matches('.bind-tab,.item-cell,.tabs button,.history button')
  const oldDialog = target.closest('[role=dialog]')
  if (soft) {
    sound.duang(
      small ? 0.72 : target.matches('.launch,.detail-actions button,.tide-level button') ? 1.34 : 1,
    )
    pulse(options, small ? 7 : [12, 114, 8])
  } else sound.play('tap')
  act()
  if (options.reduced || matchMedia('(prefers-reduced-motion:reduce)').matches) return
  // Selection rebuilds the pocket grid in place. Animate its replacement,
  // never a detached node or a copy that could steal the next touch.
  const active = root.querySelector<HTMLElement>('[role=dialog]')
  if (active && !oldDialog) {
    if (soft) wobble(active, false)
    return
  }
  const current = target.isConnected
    ? target
    : Array.from((active ?? root).querySelectorAll<HTMLElement>('button[data-act]')).find(
        (el) => el.dataset.act === key,
      )
  if (current && !current.closest('[inert]')) wobble(current, soft)
  else if (oldDialog && active && soft) wobble(active, false)
}
