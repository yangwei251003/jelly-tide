// An isolated construction attempt at 21:00. The complete voyages remain separate
// and never use this fixture. Run under docs/standby/raid.config.ts.
import { test, expect, type Pilot } from '../../tests/browser/pilot'
import { PhonePilot } from '../../tests/browser/phone-pilot'
import { campPanel } from '../../tests/browser/camp'
import { makeWorld, day, minute, atCamp } from '../../src/game/state'
import { fileJSON } from '../../src/game/snapshots'
import { builds } from '../../src/data/world'
import { mkdir } from 'node:fs/promises'

for (const mobile of [false, true]) {
  const name = mobile ? 'portrait' : 'desktop'
  test.describe(name, () => {
    test.use(
      mobile
        ? { viewport: { width: 393, height: 681 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true }
        : { viewport: { width: 1440, height: 900 } },
    )
    test('夜袭恰逢选址，战斗结束后修建船坞并回读', async ({ page, pilot }) => {
      const p: Pilot = mobile ? new PhonePilot(page) : pilot
      const folder = '.local/standby'
      await mkdir(folder, { recursive: true })
      const shot = (id: string) => page.screenshot({ path: `${folder}/raid-${name}-${id}.png` })
      const w = makeWorld('survival', 842719)
      w.lesson = 5
      w.passage.guide = false
      w.clock = 4 * 1440 + 20 * 60 + 59
      w.weather = 3
      w.gates[0] = true
      Object.assign(w.player, { x: -3, z: 10.5, weapon: 'bow' })
      w.player.tools = { bow: 32, axe: 3, spear: 26, pack: 1, coat: 32 }
      w.player.bag = { water: 3, roast: 2, wrap: 3, ammo: 14, wood: 9, stone: 5, vine: 3 }
      await p.click('slots')
      const picker = page.waitForEvent('filechooser')
      await p.click('import')
      await (await picker).setFiles({
        name: '第五夜.json',
        mimeType: 'application/json',
        buffer: Buffer.from(fileJSON(w)),
      })
      await p.click('to:1')
      await page.waitForFunction(() => window.tide.state().threat && window.tide.world()?.raid === 5)
      await p.press('b')
      await p.menu('build')
      await p.click('choose:slip')
      await expect(page.locator('#dialogs')).toContainText('先脱离战斗')
      await expect(p.button('build:slip')).toHaveCount(0)
      const now = await p.world()
      expect(day(now)).toBe(5)
      expect(minute(now)).toBeGreaterThanOrEqual(1260)
      expect(now.journal.some((row) => row.text.includes('夜袭开始'))).toBe(true)
      expect(now.objects.some((o) => o.kind === 'slip')).toBe(false)
      await shot('blocked')
      await p.clear()
      let attempts = 0,
        attacks = 0
      const stopped = await campPanel(p, 'build', async () => {
        expect(atCamp(await p.world())).toBe(true)
        if (++attempts === 1) return // A threat that began just after the last check.
        for (let n = 0; n < 80 && (await p.state()).threat; n++) {
          const a = (await p.world()).player
          if (!a.cool && !a.attack && a.bag.ammo) {
            await p.press('f')
            attacks++
          }
          await p.frames(6)
        }
        expect((await p.state()).threat).toBe(false)
        expect((await p.world()).raidWon).toBe(true)
      })
      expect(stopped).toBe(1)
      expect(attacks).toBeGreaterThan(0)
      await p.click('choose:slip')
      await expect(p.button('build:slip')).toBeEnabled()
      await shot('ready')
      const paid = (await p.world()).player.bag
      await p.click('build:slip')
      await expect(p.button('confirmBuild')).toBeEnabled()
      await p.click('confirmBuild')
      await page.waitForFunction(() => window.tide.world()?.objects.some((o) => o.kind === 'slip'))
      await p.click('pause')
      await p.click('save')
      await expect(page.locator('#notice')).toContainText('已保存')
      await page.reload()
      await p.ready()
      await p.click('resume')
      await p.menu('')
      const end = await p.world()
      expect(end.rescueCount).toBe(0)
      expect(end.objects.filter((o) => o.kind === 'slip')).toHaveLength(1)
      for (const [k, n] of Object.entries(builds.slip.cost))
        expect(end.player.bag[k] ?? 0).toBe(paid[k] - n)
      console.log(
        '夜袭复测',
        name,
        '时刻',
        now.clock,
        '化解',
        stopped,
        '攻击',
        attacks,
        '重读船坞数量',
        end.objects.filter((o) => o.kind === 'slip').length,
      )
      await shot('built')
    })
  })
}
