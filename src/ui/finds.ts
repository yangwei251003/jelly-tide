import { dist } from '../core/math'
import { charts } from '../data/charts'
import { nodes } from '../data/world'
import { threat } from '../game/actions'
import type { World } from '../game/state'
import { moorings } from '../game/swimming'
import { unlocked } from '../game/voyage'
import type { Stage } from '../render/scene'
import { callouts } from './callouts'
import { icon, tile } from './icons'

// Follow the surface, including on a pitched camera. Keep a stable element
// between finger-down and finger-up. A label never takes over the mesh itself.
export function showFinds(w: World, s: Stage, place?: ReturnType<typeof callouts>) {
  const layer = document.getElementById('field-signs')
  if (!layer) return
  if (threat(w)) {
    if (layer.firstChild) layer.replaceChildren()
    return
  }
  const old = new Map(Array.from(layer.querySelectorAll('button'), (el) => [el.dataset.act, el]))
  const label = (
    a: { x: number; y: number },
    act: string,
    text: string,
    image: string,
    seafood = false,
  ) => {
    if (a.x < 3 || a.x > window.innerWidth - 3 || a.y < 12 || a.y > window.innerHeight - 6) return false
    place ??= callouts(s)
    const at = place({ x: a.x, z: a.y - 18 }, false, text, true)
    if (!at) return false
    const dx = a.x - at.x,
      dy = a.y - at.y + 22
    let el = old.get(act)
    old.delete(act)
    if (!el) {
      el = document.createElement('button')
      el.type = 'button'
      el.className = seafood ? 'sea-sign catch' : 'sea-sign'
      el.dataset.act = act
      layer.append(el)
    }
    if (el.dataset.text !== text) {
      el.dataset.text = text
      el.innerHTML = `<i class="thread"></i><b>${seafood ? tile(image, 23) : icon(image, 16)}${text}</b>`
      el.setAttribute('aria-label', `${seafood ? '前往采集' : '查看航线'} · ${text}`)
    }
    const css = `left:${Math.round(at.x)}px;top:${Math.round(at.y)}px;--length:${Math.round(Math.hypot(dx, dy))}px;--angle:${Math.atan2(dy, dx).toFixed(3)}rad`
    if (el.getAttribute('style') !== css) el.setAttribute('style', css)
    return true
  }
  let count = 0
  for (const b of moorings(w)) {
    if (dist(w.player, b.p) > 8.3) continue
    const open = unlocked(w, b.id)
    if (
      label(
        s.project(b.p, 0.78, w.ground.sea),
        `inspect:${b.id}`,
        open ? charts[b.id].name : '海雾未散',
        open ? 'wave' : 'lock',
      )
    )
      break
  }
  const limit = w.player.tools.goggles ? 8.45 : 5.25
  const nearby = w.objects.filter((o) => nodes[o.kind]?.marine && o.stock > 0 && dist(w.player, o) < limit)
  nearby.sort((a, b) => dist(w.player, a) - dist(w.player, b))
  for (const o of nearby) {
    const info = nodes[o.kind]
    if (
      label(s.project(o, 0.08, w.ground.sea), `travel:${o.id}`, info.name, Object.keys(info.yield)[0], true)
    )
      count++
    if (count >= 2) break
  }
  for (const el of old.values()) el.remove()
}
