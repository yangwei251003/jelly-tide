import inventory from '../art/inventory.webp'
import models from '../art/models.webp'

import forage from '../art/forage.webp'
import galley from '../art/galley.webp'
import soundings from '../art/soundings.webp'
const sheets = { inventory, models, forage, galley, soundings }
const selector = {
  inventory: '.supply:not(.arrows,.forage,.galley)',
  models: '.model',
  soundings: '.relic-art',
  forage: '.supply.forage',
  galley: '.supply.galley',
}
type Sheet = keyof typeof sheets
const pending = new Set<Sheet>()
const nextTry = new Map<Sheet, number>()

// The mobile stylesheet carries a compact copy of the sprite sheets. Upgrade
// a sheet in one paint only when its full-size pixels are available.
export function preparePictures(key: Sheet) {
  if (typeof document === 'undefined' || pending.has(key) || performance.now() < (nextTry.get(key) ?? 0))
    return
  pending.add(key)
  const img = new Image()
  img.src = sheets[key]
  // Resolve each image only once. Passing a 500 kB data URI through a
  // cascading variable forced WebView to reparse it for each inventory slot
  // in the offline build. A shared rule leaves all icon dimensions intact.
  const ready = () => {
    const style = document.createElement('style')
    style.dataset.sheet = key
    style.textContent = `:root .tile[data-picture] ${selector[key]} { background-image: url(${JSON.stringify(img.src)}) }`
    document.head.append(style)
  }
  const failed = () => {
    pending.delete(key)
    nextTry.set(key, performance.now() + 30000)
  }
  if (typeof img.decode === 'function') void img.decode().then(ready, failed)
  else {
    img.onload = ready
    img.onerror = failed
  }
}
