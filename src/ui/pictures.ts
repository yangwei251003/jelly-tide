import inventory from '../art/inventory.webp'
import models from '../art/models.webp'

import forage from '../art/forage.webp'
import galley from '../art/galley.webp'
const sheets = { inventory, models, forage, galley }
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
  const ready = () => document.documentElement.style.setProperty(`--${key}-sheet`, `url("${img.src}")`)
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
