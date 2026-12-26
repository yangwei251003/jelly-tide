import { fileJSON, maxFile } from '../game/snapshots'
import { Shelf, decode } from '../game/save'
import type { World } from '../game/state'
export function localShelf() {
  try {
    const storage = window.localStorage
    const db = new Shelf(storage)
    db.last()
    return { db, volatile: false }
  } catch {
    // Browsers may block all storage in a sandbox. Let the player export a file.
    const mem = new Map<string, string>()
    return {
      db: new Shelf({
        getItem: (k) => mem.get(k) ?? null,
        setItem: (k, v) => mem.set(k, v),
        removeItem: (k) => mem.delete(k),
      }),
      volatile: true,
    }
  }
}
export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(blob)
  a.download = name.replace(/[<>:"/\\|?*]/g, '-')
  a.href = url
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export function exportFile(w: World) {
  download(new Blob([fileJSON(w)], { type: 'application/json' }), `${w.name}-${w.seed}.json`)
}
export function importFile(done: (world: World) => void, fail: (error: unknown) => void) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,application/json'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    try {
      if (file.size >= maxFile) throw new Error('地图文件过大')
      const w = decode(await file.text())
      done(w)
    } catch (e) {
      fail(e)
    }
  }
  input.click()
}
