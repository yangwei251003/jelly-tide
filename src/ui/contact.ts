import type { Sound } from '../assets/audio'
import type { Options } from '../game/save'

const gel =
  '.launch,.belt-item,.action,.sea-pin,.sea-sign,.isle,.item-cell,.bind-tab,.btn.primary,.btn.selected,.btn.coral,.tide-level button,.btn.stride,.tool,.learn,.tabs .btn,.toggle,.vitals,.minimap,.history button,.brush-btn,.sorter,.cross-link,.pin-item,.cost button,.detail-actions :not(.discard).btn,.uses .btn,.world-actions .btn,.recipe,.note-card,.key-icon,.btn.soft,.btn.milk,.btn.circle,.dive-action'
const springs = new WeakMap<HTMLElement, Animation>()
let lastPulse = -Infinity

// A short compression followed by two increasingly small changes in aspect.
// Scale rather than transform keeps joystick and fly-out anchor positions intact.
function wobble(button: HTMLElement, soft: boolean) {
  if (!button.animate) return
  const page = button.matches('[role=dialog]')
  // Never force two style/layout queries on a newly opened phone panel.
  const wide =
    page || button.matches('.launch,.belt-item,.btn.primary,.btn.soft,.btn.milk,.world-actions .btn')
  const squash = page ? 0.025 : wide ? 0.04 : 0.09
  const steps = [-1, 0.75, -0.42, 0.195, -0.074, 0]
  const offsets = [0, 0.205, 0.424, 0.652, 0.825, 1]
  springs.get(button)?.cancel()
  const spring = button.animate(
    steps.map((p, i) => ({
      offset: offsets[i],
      scale: `${1 - p * squash} ${1 + p * (page ? 0.034 : soft ? 0.155 : 0.085)}`,
      easing: 'cubic-bezier(.23,.12,.19,.99)',
    })),
    { duration: soft ? 358 : page ? 311 : 264 },
  )
  springs.set(button, spring)
}

// Chromium on Android sometimes dispatches the tail of an array pattern
// after the next interaction. Give the echo its own deadline and abandon it
// on a new input, app switch, settings change, or a long main-thread stall.
let cancelEcho: (() => void) | undefined
let clasp = false
let reveal: (() => void) | undefined

// State changes synchronously. Only the heavy item sheet is held behind the
// opening clasp for the duration of the short vibration pair.
export function openAfterClasp(show: () => void) {
  if (!clasp || !cancelEcho || reveal) return false
  reveal = show
  return true
}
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
  let settle = 0
  const cancel = () => {
    window.clearTimeout(timer)
    window.removeEventListener('pointerdown', cancel, true)
    window.removeEventListener('keydown', cancel, true)
    window.removeEventListener('pagehide', cancel)
    window.removeEventListener('blur', cancel)
    document.removeEventListener('visibilitychange', cancel)
    cancelEcho = undefined
    if (reveal) {
      const show = reveal
      reveal = undefined
      // Leave one short scheduling interval for the browser to deliver
      // the echo before it lays out the full satchel. Cancellation is immediate.
      window.setTimeout(show, settle)
    }
  }
  // Browsers may queue the first pulse until the handler returns. Keep a
  // distinct task boundary and at least 46 ms of quiet after its duration.
  // Charge time spent opening the sheet against the original deadline.
  let timer = window.setTimeout(() => {
    const spent = performance.now() - now
    // The clasp has already deferred its expensive content. Other controls
    // still need the longer guard after a busy task before the motor echo.
    const gap = Math.max(first + (reveal ? 46 : 68), Math.ceil(due - spent))
    if (spent + gap > due + 112) return cancel()
    timer = window.setTimeout(() => {
      if (o.haptic && !document.hidden && performance.now() - now <= due + 112 && shake(pattern[2])) {
        settle = spent < 16 ? 25 : 64
      }
      cancel()
    }, gap)
  }, 1)
  cancelEcho = cancel
  window.addEventListener('pointerdown', cancel, { capture: true, passive: true })
  window.addEventListener('keydown', cancel, true)
  window.addEventListener('pagehide', cancel)
  window.addEventListener('blur', cancel)
  document.addEventListener('visibilitychange', cancel)
  return true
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
  const small = target.matches(
    '.bind-tab,.item-cell,.tabs button,.history button,.cost button,.pin-item,.uses .btn',
  )
  const oldDialog = target.closest('[role=dialog]')
  let echo = false
  if (soft) {
    sound.duang(
      small ? 0.72 : target.matches('.launch,.detail-actions button,.tide-level button') ? 1.34 : 1,
    )
    echo = pulse(options, small ? 7 : [12, 114, 8]) === true
  } else sound.play('tap')
  clasp = echo && !oldDialog && target.matches('.belt-item') && (key === 'bag' || key === 'craft')
  try {
    act()
  } finally {
    clasp = false
  }
  if (options.reduced || matchMedia('(prefers-reduced-motion:reduce)').matches || reveal) return
  // When a purchase changes the list, animate only the live control.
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
