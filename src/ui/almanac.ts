import { clamp } from '../core/math'
import { formatTime, type World } from '../game/state'
import { weatherNames, skyStyles } from '../data/world'
import { icon, weatherIcon } from './icons'

// A small almanac: the same 24-hour altitude curve as illumination().
// The silhouette is drawn with paths, the colours and horizon follow the dial.
export function horizon(w: World) {
  const m = w.editor.time,
    sky = w.editor.sky,
    t = m / 1440
  const a = -Math.cos(t * Math.PI * 2),
    light = clamp((a + 0.23) * 2.28)
  const warm = Math.max(sky === 1 ? 0.48 : 0, 1 - clamp(Math.abs(a - 0.093) * 3.55))
  const blue = (sky === 3 ? 0.74 : 0) + (w.weather === 2 ? 0.35 : 0)
  const fog = sky === 2 ? 0.5 : w.weather === 1 ? 0.28 : w.weather === 3 ? 0.46 : 0
  const shade = (r: number, g: number, b: number) =>
    `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`
  const top = shade(26 + light * 53 + warm * 14, 42 + light * 102 - warm * 31, 65 + light * 100 + blue * 20)
  const low = shade(
    56 + light * 132 + warm * 95 - blue * 38,
    83 + light * 132 - warm * 69,
    111 + light * 103 - warm * 116 + blue * 12,
  )
  const moon = a < 0
  const hour = moon ? ((t + 0.25) % 1) * 2 : (t - 0.25) * 2
  const x = 8 + hour * 344,
    y = 54 - 34 * Math.abs(a)
  const glow = moon ? '#fff9ec' : '#fff4af'
  const name = moon ? '夜色' : a < 0.352 ? (m < 720 ? '晨曦' : '暮色') : '白昼'
  return `<svg class="almanac" viewBox="0 0 360 76" preserveAspectRatio="none" aria-hidden="true">
 <defs><linearGradient id="haze-band" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${low}"/></linearGradient>
 <radialGradient id="halo"><stop stop-color="${glow}" stop-opacity=".78"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient></defs>
 <path fill="url(#haze-band)" d="M0 0H360V58H0Z"/>
 <path stroke="#fff2c580" fill="none" stroke-dasharray="2 5" d="M8 54Q180 -14 352 54"/>
 <circle cx="${x}" cy="${y}" r="28" fill="url(#halo)"/>
 ${moon ? `<path transform="translate(${x} ${y})" fill="${glow}" d="M-1-8A8 8 0 1 0 8 1Q-2 5-1-8"/>` : `<circle cx="${x}" cy="${y}" r="7" fill="${glow}"/>`}
 <path d="M0 57H360V76H0Z" fill="${top}"/>
 <path fill="${glow}" opacity=".74" transform="translate(${x} 58)" d="M-16 0H15L-2 2H-13ZM-6 4H10L1 5H-7ZM-4 8H6L-1 9ZM-1 12H5V13H-1Z"/>
 <path fill="#244747" d="M0 50L19 43 30 44 41 39 76 53 114 57H0ZM360 28L340 43 321 44 314 50 270 57H360Z"/>
 <path fill="#142d31" d="M0 41L13 48 29 47 42 52 58 54 77 61 21 62 0 73ZM360 42L337 48 321 54 299 55 283 61 335 65 360 68Z"/>
 <path d="M0 0H360V76H0Z" opacity="${fog}" fill="${w.weather === 3 ? '#21313e' : '#b3cfcb'}"/></svg>
 <div><b>${name} · ${skyStyles[sky]}</b><span>${icon(weatherIcon[w.weather], 16)}${weatherNames[w.weather]}</span></div>`
}
export function redrawDial(w: World) {
  const face = document.getElementById('horizon')
  if (!face) return
  face.innerHTML = horizon(w)
  const dial = document.querySelector<HTMLInputElement>('.lighting [data-range="time"]')
  if (dial) dial.setAttribute('aria-valuetext', formatTime(w.editor.time))
}
