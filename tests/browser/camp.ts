import type { Pilot } from './pilot'
import type { Bag } from '../../src/data/catalog'

// When a battle changes the loot or consumption before a gathering stop,
// use the same temporary weight sort and confirmation as the player.
// Keep recipe stock, quest goods, food for the trip, and all equipment.
export async function makeSpace(p: Pilot, site: string, reserve: Bag, press = (a: string) => p.click(a)) {
  const button = p.button(`gather:${site}`)
  let removed = 0
  while (await button.isDisabled()) {
    const reason = await p.page.locator('#dialogs').innerText()
    if (!reason.includes('背包满了') || removed >= 8) throw Error(`无法采集 ${site} ${reason}`)
    const bag = (await p.state()).player!.bag
    const id = ['fish', 'fruit', 'root', 'fat', 'dew', 'feathers', 'mint', 'herb'].find(
      (k) => (bag[k] ?? 0) > Math.max(1, reserve[k] ?? 0),
    )
    if (!id) throw Error(`无多余的可再生物资 ${reason}`)
    const n = bag[id]
    await press('lighten')
    await p.menu('bag')
    if ((await p.button('weightSort').getAttribute('aria-pressed')) !== 'true') throw Error('未按重量排列')
    await press(`choose:${id}`)
    await press(`drop:${id}`)
    await press('accept')
    if ((await p.state()).player!.bag[id] !== n - 1) throw Error('未腾出负重')
    removed++
    await press('back')
    await p.menu('interact')
    console.log('腾出负重', site, id, n, '→', n - 1)
  }
  return removed
}

// A raid can start in the last simulation tick between reaching camp and
// opening the panel. Recheck at the point where the game pauses the clock.
export async function campPanel(p: Pilot, action: 'build' | 'rest', reachCamp: () => Promise<void>) {
  for (let stopped = 0; stopped < 3; stopped++) {
    await reachCamp()
    await p.press(action === 'build' ? 'b' : 'h')
    await p.menu(action)
    if (!(await p.state()).threat) return stopped
    console.log('营地遭遇战，先应战再打开', action, (await p.world()).clock)
    await p.clear()
    // reachCamp handles fighting, supplies and movement via the same controls.
  }
  throw Error('回营后连续遇袭，未能安全进入营地操作')
}
