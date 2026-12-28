import type { Pilot } from './pilot'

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
