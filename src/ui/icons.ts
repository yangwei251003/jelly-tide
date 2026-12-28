import { preparePictures } from './pictures'
import { forage, galley } from '../data/provisions'
import { items } from '../data/catalog'
import { builds, nodes, library, enemies } from '../data/world'

const icons: Record<string, string> = {
  arrows: '<path d="m2 19 15-15m-5 1 7-3-2 7M4 17l-2-1 3-4 3 1m12-2L9 22m6-12 7-3-2 7m-6 4-4 1-1-4"/>',
  play: '<path fill="currentColor" d="M7 5q0-2 2-1l11 7q1.4 1 0 2L9 20q-2 1-2-1Z"/>',
  compass:
    '<circle cx="12" cy="12" r="9"/><path d="m16.9 7.1-3.1 6.7-6.7 3.1 3.1-6.7Z" fill="currentColor"/><path d="M12 1v2M12 21v2M1 12h2m18 0h2"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  brush:
    '<path d="M13 15 9 11l8.5-8.3a2.8 2.8 0 0 1 3.8 4L13 15ZM9 11c-7 0-2 7-7 9 5 2 12 1 11-5M15.2 7.8l2.1 2.1"/>',
  folder: '<path d="M2 7q0-3 3-3h4l3 3h7q3 0 3 3v7q0 3-3 3H5q-3 0-3-3ZM3 10h17"/>',
  sound: '<path d="M3 9h4l5-5v16l-5-5H3Zm13-1q3 4 0 8m3-11q5 7 0 14"/>',
  mute: '<path d="M3 9h4l5-5v16l-5-5H3Zm13 1 6 6m0-6-6 6"/>',
  music:
    '<path d="M9 17V5l12-2v12M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="18" cy="16" rx="3" ry="2.5"/>',
  gear: '<path d="m9 4 .7-2h4.6l.7 2 2.1 1.2 2.1-.2 2.4 4-1.6 2v2l1.6 2-2.4 4-2.1-.2L15 20l-.7 2H9.7L9 20l-2.1-1.2-2.1.2-2.4-4L4 13v-2L2.4 9l2.4-4 2.1.2Z"/><circle cx="12" cy="12" r="3.5"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M8.8 9a3.3 3.3 0 1 1 5.8 2.1Q12 13 12 14m0 3h.01"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  pause: '<path d="M8 6v12m8-12v12" stroke-width="4.5"/>',
  home: '<path d="m2 11 10-9 10 9M5 9v11h5v-6h4v6h5V9"/>',
  save: '<path d="M4 3h12l5 5v11q0 2-2 2H5q-2 0-2-2V5q0-2 1-2ZM8 3v6h8V4M8 20v-6h8v6"/>',
  clock: '<circle cx="12" cy="12" r="9.4"/><path d="M12 6v6l4 2"/>',
  sun: '<circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
  moon: '<path d="M20.8 15.3A9.3 9.3 0 0 1 8.7 3.2 9.35 9.35 0 1 0 20.8 15.3Z" fill="currentColor"/><path d="M17 3v6m-3-3h6"/>',
  rain: '<path d="M6 15a4 4 0 0 1-.4-8 6.5 6.5 0 0 1 12.3 1 3.5 3.5 0 1 1 .6 7ZM7 18l-1 3m6-3-1 3m6-3-1 3"/>',
  snow: '<path d="M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3m-6 16 3-3 3 3M4 10l3-1V5m13 9-3 1v4m-10 0v-4l-3-1M17 5v4l3 1"/>',
  storm:
    '<path d="M8 14H6a4 4 0 0 1-.4-8 6.5 6.5 0 0 1 12.3 1 3.5 3.5 0 1 1 .6 7H16m-3-4-5 7h5l-2 5 6-8h-5Z"/>',
  heart:
    '<path fill="currentColor" d="M12 20S2 14 2 8.5C2 3 9 1 12 6c3-5 10-3 10 2.5C22 14 12 20 12 20Z"/>',
  drop: '<path d="M12 2Q4.5 11 4.5 14a7.5 7.5 0 0 0 15 0Q19.5 11 12 2Z" fill="currentColor"/><path stroke="white" d="M8 14q0 2 2 3"/>',
  food: '<path d="M9 15a7 7 0 1 0 0-8Q6 10 7 13l-4 4a2 2 0 0 0 0 4q2 1 3-2l4-4Z"/><path d="M12 8q1-2 4-1M7 13l3 2"/>',
  mind: '<path d="m11 2 2.6 6.6L20 11l-6.4 2.6L11 21l-2.6-7.4L2 11l6.4-2.4Z" fill="currentColor"/><path d="M19 2v4m-2-2h4m-2 13v4m-2-2h4"/>',
  fatigue: '<path d="M14 2 4 14h7l-1 8 10-13h-7Z" fill="currentColor"/>',
  temp: '<path d="M9 13V5a3 3 0 0 1 6 0v8a5 5 0 1 1-6 0ZM12 9v9m6-13h2m-2 4h2"/><circle cx="12" cy="17" r="1.6" fill="currentColor"/>',
  bag: '<path d="M4 11q0-6 8-6t8 6v7q0 3-3 3H7q-3 0-3-3ZM9 5a3 3 0 0 1 6 0M8 20v-6q0-2 2-2h4q2 0 2 2v6M9 9h6M2 12v4m20-4v4"/>',
  hammer: '<path d="m6 21-3-3 10-10 3 3ZM8 4Q13 1 16 4l6 6-4 4-6-6Q9 5 6 6Z"/>',
  build: '<path d="M2 11 12 3l10 8M5 10v11h14V10M10 21v-6h4v6M8 12h8"/>',
  map: '<path d="m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3ZM9 3v15m6-12v15"/>',
  book: '<path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14M5 9h3m8 0h3M5 13h3"/>',
  logbook: '<path d="M6 3h13v18H6zM3 7h4m-4 5h4m-4 5h4m3-9h6m-6 4h6m-6 4h3"/>',
  pin: '<path d="M12 22Q4 14 4 10a8 8 0 0 1 16 0q0 4-8 12Z"/><circle cx="12" cy="10" r="3"/>',
  flag: '<path d="M5 22V4c6-5 8 5 15 0v10c-7 5-9-5-15 0"/>',
  fire: '<path d="M12 2q1 6-4 8l-2-3C-6 24 25 28 20 12l-2-5q-1 4-3 5 2-6-3-10Z"/><path d="M12 13q-6 8 0 8t0-8Z"/>',
  bed: '<path d="M3 19V6m18 13v-7a3 3 0 0 0-3-3h-7v6M3 15h18"/><circle cx="7" cy="11" r="2"/>',
  box: '<path d="M3 10h18v10H3ZM3 10V7q0-3 4-3h10q4 0 4 3v3M8 4v6m8-6v6m-6 0v4h4v-4"/>',
  fence: '<path d="M5 21V5l2-2 2 2v16m6 0V5l2-2 2 2v16M2 9h20M2 16h20"/>',
  boat: '<path d="M2 15h20l-4 5H6ZM12 2v10H4Zm3 4v6h5Z"/>',
  tower: '<path d="M7 21h10l-2-11H9ZM7 10h10V6l-5-4-5 4ZM9 15h6M4 7H2m18 0h2"/>',
  hand: '<path d="M6 14V6a2 2 0 1 1 4 0v5-7a2 2 0 1 1 4 0v7-5a2 2 0 1 1 4 0v6-3q3-2 3 1v4a8 8 0 0 1-14 5l-5-6q-1-4 4 1Z"/>',
  attack: '<path d="M3 21 8 16M5 12l7 7m-4-4L17 4l4-1-1 5-10 9"/>',
  dash: '<path d="m11 5 7 7-7 7M4 5l7 7-7 7m17-10v6"/>',
  paw: '<ellipse cx="5" cy="10" rx="2" ry="3"/><ellipse cx="10" cy="6" rx="2" ry="3"/><ellipse cx="16" cy="6" rx="2" ry="3"/><ellipse cx="20" cy="11" rx="1.8" ry="2.6"/><path d="M6 19c-1-3 3-7 6-7s9 6 6 8q-2 2-6 0-5 2-6-1Z"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  upload: '<path d="M3 15v5h18v-5M12 3v13m-6-7 6-6 6 6"/>',
  download: '<path d="M3 15v5h18v-5M12 2v13m-6-6 6 6 6-6"/>',
  camera:
    '<path d="M3 8q0-2 2-2h3l2-3h4l2 3h3q2 0 2 2v10q0 2-2 2H5q-2 0-2-2Z"/><circle cx="12" cy="13" r="4"/>',
  rotate: '<path d="M19 9a8 8 0 1 0 0 7M20 4v6h-6"/>',
  undo: '<path d="M3 10h10q8 0 8 8M9 4l-6 6 6 6"/>',
  redo: '<path d="M21 10H11q-8 0-8 8M15 4l6 6-6 6"/>',
  move: '<path d="M12 2v20M2 12h20M9 5l3-3 3 3M5 9l-3 3 3 3m14-6 3 3-3 3M9 19l3 3 3-3"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5q0-2-2-2H6Q3 3 3 6v7q0 2 2 2"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7"/>',
  select: '<path d="M4 3 21 12l-7 2-2 7Z"/>',
  raise: '<path d="M2 18h20M4 14q5-12 8-12t8 12M9 11l3-3 3 3"/>',
  lower: '<path d="M2 17h20M4 6q5 8 8 8t8-8M9 6l3 3 3-3"/>',
  flatten: '<path d="M2 18h20M5 12h14M12 3v6m-3-3 3 3 3-3"/>',
  smooth: '<path d="M2 12q5-11 10 0t10 0M3 19h18"/>',
  orbit:
    '<circle cx="12" cy="12" r="5"/><ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(-35 12 12)"/>',
  eye: '<path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  warning: '<path d="M10 4q2-3 4 0l8 14q1 3-2 3H4q-3 0-2-3ZM12 9v5m0 3h.01"/>',
  island: '<path d="M2 19q9-6 20 0M11 16q0-8 2-10M4 9q2-7 9-3 5-5 9 1-6-1-9-1 6 0 6 6l-6-6Z"/>',
}

Object.assign(icons, {
  log: '<path d="M3 14 14 4c4-3 10 4 6 7L9 21M13 10l4-3"/><ellipse cx="6" cy="17" rx="3.8" ry="5" transform="rotate(-40 6 17)"/>',
  coconut: '<path d="M3 10q9-5 18 0a9 10 0 0 1-18 0Zm0 0q9 6 18 0M12 10l3-7h5M7 14q0 3 3 4"/>',
  shell:
    '<path d="M10 20Q-2 13 4 9q-1-4 4-4 4-5 8 0 5 0 4 4 6 4-6 11ZM8 6l3 10m5-10-3 10M4 9l4 6m12-6-4 6"/>',
  rock: '<path d="m2 15 4-9 9-2 6 6 1 7-5 3H7Zm0 0 8-2 5-9m-5 9 7 7"/>',
  fish: '<path d="M8 12q7-10 14 0-7 10-14 0Zm0 0L2 7v10ZM17 11h.1M13 7V4"/>',
  leaf: '<path d="M5 18Q0 5 21 3 20 24 5 18Zm-2 3L15 9"/>',
  sprout: '<path d="M12 21v-9q-9 0-9-8 9 0 9 8Zm0 3q0-10 9-8 0 8-9 8ZM6 21h12"/>',
  rope: '<path d="M20 11a8 8 0 1 0-6 9q4-1 7 1M12 7q-6 1-4 7 3 6 7 1 3-4-1-5-4-1-3 3"/>',
  root: '<path d="M4 21Q6 2 15 8q8 6-11 13ZM8 12l2 2m6-5 3-6m-5 4V3m3 8 5-2"/>',
  berry: '<path d="M12 9q-9-6-9 3t8 8M12 9q9-6 9 3t-8 8M12 10q-1-8 5-8M8 4l4 4"/>',
  gem: '<path d="m2 10 5-6h10l5 6-10 11Zm0 0h20M12 4l-4 6 4 11 4-11Z"/>',
  relic: '<path d="m3 19 3-14 9-2 5 7-5 11Zm5-4 3-6 4 3"/>',
  fave: '<path d="m12 2 3.04 6.53 7.05.74-5.25 4.78 1.32 7.02L12 17.51l-6.21 3.56 1.34-7.02-5.24-4.78 7.1-.74Z" stroke-linejoin="round" fill="currentColor" fill-opacity=".24"/>',
  sort: '<path d="M3 5h12M3 11h8m-8 6h4M18 4v16m-4-4 4 4 4-4"/>',
  wave: '<path d="M2 14q3-3 5 0t5 0 5 0 5 0M2 19q3-3 5 0t5 0 5 0 5 0M5 11l4-5 6 5M10 6l-4-3"/><circle cx="17" cy="7" r="2.7" fill="currentColor"/>',
  cleaver: '<path d="M3 21l6-6m-3-2 5 5M8 14 20 2q4 9-9 14Z"/>',
  crossbow: '<path d="M3 21 21 3M3 8q11-1 13 13M3 8l3 10 10 3M16 3h5v5"/>',
  bowl: '<path d="M2 11h20q-1 10-10 10T2 11ZM7 7Q4 5 7 2m5 5q-3-2 0-5m5 5q-3-2 0-5"/>',
  cup: '<path d="M4 6h14l-2 15H6Zm8 6 3-10h5M5 11q4 3 12 0"/>',
  bandage: '<path d="M3 15 15 3q3-2 6 1 2 3 0 6L9 21q-4 2-6-1-2-3 0-5ZM8 10l6 6m-3-9 6 6"/>',
  vial: '<path d="M9 4v6l-5 8q-1 3 3 3h10q4 0 3-3l-5-8V4M7 4h10M7 14h10"/>',
  cloth: '<path d="m3 7 9-4 9 4-9 4Zm0 5 9 4 9-4M3 17l9 4 9-4"/>',
  bubble: '<circle cx="9" cy="15" r="6"/><circle cx="17" cy="6" r="4"/><path d="M6 15q0-2 2-2m12 2v.1"/>',
  axe: '<path d="M5 21 16 3m-4 5 7 6 3-6-9-4-5-1-2 4Z"/>',
  pick: '<path d="M4 21 16 4M7 3q10-1 14 13L15 9Z"/>',
  spear: '<path d="M3 21 16 8m-3 3 1-6 7-2-2 7-6 1Z"/>',
  bow: '<path d="M4 4q15 0 15 16ZM3 21 20 4m-4 0h4v4"/>',
  coat: '<path d="m7 4 2-1q3 4 6 0l2 1 5 6-4 3-1-2v10H7V11l-1 2-4-3ZM12 7v13"/>',
  lamp: '<path d="M9 6V5a3 3 0 1 1 6 0v1M6 7h12M5 21h14M7 8 6 20m11-12 1 12m-6-9q-6 7 0 7t0-7Z"/>',
})
// Brass linework with filled faces, readable on light paper and dark glass.
Object.assign(icons, {
  drag: '<path d="M2 11h20m-5-5 5 5-5 5M7 6l-5 5 5 5M5 20c5 0 6-3 9-2s4 2 7 2"/>',
  channel:
    '<path d="M2 5h5l3 11h4l3-11h5M3 20h18"/><path d="M9 10q2-2 4 0l3-.5-2 6H10Z" fill="currentColor" opacity=".75"/>',
  ridge:
    '<path d="M1 19 10 4l3 6 3-4 7 13ZM10 4l2 9-4 1-2 5M13 10l4 9"/><path d="M10 5 2 18h4l2-4 4-1Z" fill="currentColor" opacity=".42"/>',
  terrace: '<path d="M2 19h20M2 16h6v-4h5V8h5V4h4m-5 9h5M4 5h6M7 2v6"/>',
  stamp:
    '<path d="M3 17v-3l3-2h3l-1-4c-2-8 10-8 8 0l-1 4h3l3 2v3ZM4 21h16"/><path d="M5 15h14" stroke-width="3"/>',
  restore:
    '<path d="M4 10a9 9 0 1 1 1 7m-1-7V4m0 6h6"/><path fill="currentColor" opacity=".65" d="m7 16 5-8 5 8Z"/>',
  bag: '<path d="M9 5c0-4 6-4 6 0M5 20V8q0-3 3-3h8q3 0 3 3v12l-2 1H7Zm0-9H2v8h3m14-8h3v8h-3M5 8l3 3h8l3-3M8 20v-5h8v5"/><path d="M12 9v3" stroke-width="3"/>',
  hammer:
    '<path d="m2 21 11-12 3 3L5 22ZM9 4l4-2 7 7 1-1 1 1-4 4-1-1 1-1-6-6-4 2Z" fill="currentColor" fill-opacity=".24"/><path d="M2 8l5 5m8 3 5 5m0 0-2-5M2 8l5 1"/>',
  build:
    '<path d="M1 20h22M11 3 2 19h18L11 3l-2 16m2-16 3 16M3 8l-2 6m18-6 4 8"/><path d="M11 5 4 18h5Z" fill="currentColor" opacity=".5"/>',
  book: '<path d="M6 3h14v14H6q-5 2 0 4h14M4 19V5l2-2m3 0v14m3-10h5m-5 4h3M18 20v-2"/>',
  map: '<path d="m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3ZM9 3v15m6-12v15"/><path d="m4 12 12-3-1 4 5-2" stroke-dasharray="1 3"/>',
  logbook:
    '<path d="M6 3h13v18H6zM3 7h4m-4 5h4m-4 5h4m4-10h5m-5 4h5m-5 4h3"/><path d="M15 21v-4h4" fill="currentColor"/>',
  attack:
    '<path d="M3 21 9 15M5 12l7 7M8 15l4-7 10-6-4 10-8 5ZM12 13l9-10M3 18l3 3"/><path d="m12 8 9-5L9 15Z" fill="currentColor" opacity=".58"/>',
  dash: '<circle cx="16" cy="4" r="1.9" fill="currentColor"/><path d="m5 8 5-2 4 2-3 5 5 2 2 6m-7-8-4 5H2m12-9 3 2 5-2M2 12h5M4 15h2"/><path d="m11 8 2 1-2 3-2-1Z" fill="currentColor"/>',
  hand: '<path d="M4 15 3 9l2-1 3 4-1-8h2l2 6V2h2.5l.5 8 1.5-6 2.5 1-1 7 3-4 2 1-2 7-3 4v2H9v-2ZM9 18h8M4 10l3 2m4 2h3"/>',
  health: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z" fill="currentColor" fill-opacity=".3"/>',
  mind: '<path d="M2 12Q12-1 22 12 12 25 2 12ZM12 2v2M12 20v2"/><circle cx="12" cy="12" r="3.3" fill="currentColor"/>',
  heart:
    '<path d="M12 21 3 12C-2 4 8 0 12 7c5-7 14-3 9 5Z" fill="currentColor" fill-opacity=".38"/><path d="M3 12h5l2-3 3 7 2-4h6"/>',
  fatigue:
    '<path d="M6 3h12M6 21h12M7 4l1 5 4 3-4 3-1 5m10-16-1 5-4 3 4 3 1 5"/><path d="m12 16 3 3H9Z" fill="currentColor"/>',
  food: '<path d="M7 12c2-5 8-8 13-6 4 5-3 13-10 11Zm0 0-4 3c-3 0-3 4 0 4 0 3 4 3 4 0l3-2m3-7 3-2m-5 6 4-3"/>',
  orbit:
    '<path d="M4 14c-9-8 29-8 16 1l-4 1m2-4-2 4 5 1"/><circle cx="12" cy="12" r="8" stroke-dasharray="10 5"/>',
  raise: '<path d="M2 20h20M2 16l6-5 4 2 4-2 6 5M12 10V2m-4 4 4-4 4 4"/>',
  lower: '<path d="M2 21h20M2 10l6 6 4 1 4-1 6-6M12 2v10m-4-4 4 4 4-4"/>',
  smooth: '<path d="M2 16q7-10 11-5l9 4M2 20h20M2 9l6-6 4 3 5-3 5 6" stroke-linejoin="round"/>',
  flatten: '<path d="M2 18h20M6 14h12M12 2v8M8 7l4 4 4-4M3 5v5m18-5v5"/>',
  select: '<path d="M3 8V3h5m8 0h5v5M3 16v5h5M8 7l13 6-6 2-2 6Z"/>',
})
icons.paint = icons.brush
icons.spark = icons.mind
icons.boatEnd = icons.boat
export const weatherIcon = ['sun', 'rain', 'snow', 'storm']
export function icon(name: string, size = 22) {
  return `<svg width="${size}" height="${size}" class="i i-${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.05" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] ?? icons.spark}</svg>`
}
export const iconFor = (k: string) =>
  items[k]?.icon ??
  builds[k]?.icon ??
  items[Object.keys(nodes[k]?.yield ?? {})[0]]?.icon ??
  (
    {
      palm: 'island',
      boat: 'boat',
      hut: 'home',
      rock: 'rock',
      flowers: 'sprout',
      bush: 'leaf',
      geode: 'gem',
      coral: 'sprout',
      starfish: 'spark',
      obelisk: 'relic',
      arch: 'gem',
      dock: 'fence',
      bell: 'lamp',
      signal: 'tower',
      bridge: 'fence',
      ruan: 'heart',
    } as Record<string, string>
  )[k] ??
  'paw'
const objects = [...library, ...Object.keys(enemies)]
const modelRows = Math.ceil(objects.length / 8)
// Measured crop edges of our painted, transparent six-by-six sheet.
const supplies =
  'wood dew shell stone fish mint herb vine root hard resin fruit star ore piece water roast stew tea wrap broth snack cloth ammo lens plank ration axe pick spear bow coat lamp pack chart compass'.split(
    ' ',
  )
const xEdges = [0, 219, 425, 630, 835, 1047, 1261],
  yEdges = [0, 225, 423, 641, 837, 1038, 1247]
// Same 1254px square canvas, with individually measured gutters where the artist
// offset a long silhouette. No duplicate item IDs are inferred from labels.
const sheets = [
  {
    key: 'forage',
    keys: Object.keys(forage),
    x: [0, 212, 418, 629, 838, 1045, 1254],
    y: [0, 216, 418, 633, 840, 1046, 1254],
  },
  {
    key: 'galley',
    keys: Object.keys(galley),
    x: [0, 264, 505, 751, 984, 1254],
    y: [0, 265, 514, 751, 986, 1254],
  },
] as const
// Fine gutters in original sheet coordinates; diagonal cuts separate the
// crab leaf from the bamboo steamer without compressing either silhouette.
const trims: Record<string, [number, number, number, number, string?]> = {
  clamSoup: [0, 6, 273, 260],
  grilledPrawn: [273, 2, 505, 260],
  crabRice: [505, 4, 751, 262],
  filter: [266, 990, 487, 1246],
  salve: [486, 989, 769, 1248],
  tonic: [772, 983, 950, 1248],
  dressing: [954, 986, 1251, 1249],
  forestSoup: [251, 516, 511, 751, '0 0,100% 0,100% 69%,92% 90%,100% 100%,0 100%'],
  trailMix: [512, 514, 746, 750, '0 0,100% 0,100% 52%,72% 87%,44% 100%,0 100%'],
  bambooFish: [737, 514, 1015, 755, '0 46%,64% 0,100% 0,100% 43%,42% 100%,0 100%'],
  limeCrab: [982, 515, 1252, 753, '24% 0,100% 0,100% 100%,0 100%,0 72%'],
  cord: [258, 753, 500, 985],
  leather: [500, 755, 761, 983],
  brassHook: [762, 753, 987, 980],
}
const cells = new Map<string, { key: 'forage' | 'galley'; css: string }>()
for (const sheet of sheets) {
  const n = sheet.x.length - 1
  sheet.keys.forEach((id, i) => {
    const x = i % n,
      y = Math.floor(i / n)
    const [u, v, x1, y1, clip] = trims[id] ?? [
      sheet.x[x] + 3,
      sheet.y[y] + 3,
      sheet.x[x + 1] - 3,
      sheet.y[y + 1] - 3,
    ]
    const a = x1 - u,
      b = y1 - v
    cells.set(id, {
      key: sheet.key,
      css: `background-size:${125400 / a}% ${125400 / b}%;background-position:${(u * 100) / (1254 - a)}% ${(v * 100) / (1254 - b)}%${clip ? `;clip-path:polygon(${clip})` : ''}`,
    })
  })
}
export function tile(k: string, size = 25, model = false) {
  const index = model ? -1 : supplies.indexOf(k)
  const at = objects.indexOf(k),
    css = `--dim:${size}px;`
  const cell = !model && cells.get(k)
  if (cell) {
    preparePictures(cell.key)
    return `<span class="tile" data-picture="${k}" style="${css}" aria-hidden="true"><span class="supply ${cell.key}" style="${cell.css}"></span></span>`
  }
  if (k === 'ammo')
    return `<span class="tile" data-picture="ammo" style="${css}" aria-hidden="true"><span class="supply arrows"></span></span>`
  if (index !== -1) {
    preparePictures('inventory')
    const x = index % 6,
      y = Math.floor(index / 6),
      u = xEdges[x] + (k === 'pick' ? 4 : 0),
      v = yEdges[y]
    // Leave a sampling gutter beside the adjacent tile at small CSS sizes.
    const a = xEdges[x + 1] - u - (['broth', 'bow', 'lamp', 'pack'].includes(k) ? 6 : 0),
      b = yEdges[y + 1] - v
    return `<span class="tile" data-picture="${k}" style="${css}" aria-hidden="true"><span class="supply" style="background-size:${126100 / a}% ${124700 / b}%;background-position:${(u * 100) / (1261 - a)}% ${(v * 100) / (1247 - b)}%"></span></span>`
  }
  if (at >= 0) {
    preparePictures('models')
    return `<span class="tile" data-picture="model-${k}" style="${css}" aria-hidden="true"><span class="model" style="background-size:800% ${modelRows * 100}%;background-position:${((at % 8) * 100) / 7}% ${(Math.floor(at / 8) * 100) / (modelRows - 1)}%"></span></span>`
  }
  return `<span class="tile">${icon(iconFor(k), size)}</span>`
}
export function escapeHtml(v: unknown) {
  return String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
