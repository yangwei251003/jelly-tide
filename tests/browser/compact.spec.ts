import { test, expect } from './pilot'

test.use({
  viewport: { width: 320, height: 568 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
  trace: 'off',
})
test('窄屏和旋转时可触达主操作，地形镜头按屏幕尺寸重排', async ({ pilot: p, page }) => {
  test.setTimeout(220000)
  const tap = (act: string) => p.button(act).tap()
  const layouts = [
    [320, 568],
    [568, 320],
    [320, 480],
    [480, 320],
    [390, 510],
    [901, 844],
    [360, 640],
    [640, 360],
    [412, 915],
    [915, 412],
  ]
  const check = async (label: string, controls: string, all = layouts) => {
    for (const [width, height] of all) {
      await page.setViewportSize({ width, height })
      await p.frames(8)
      if (process.env.TIDE_COMPACT && Math.min(width, height) === 320)
        await page.screenshot({ path: `.local/compact/${width}-${label}.png` })
      await p.noOverflow()
      const overlap = await page.evaluate((selection) => {
        const issues: string[] = []
        for (const tag of selection.split(' ')) {
          const target = document.querySelector<HTMLElement>(
            tag.startsWith('.') ? tag : `[data-act="${tag}"]:not([inert] *)`,
          )
          if (!target) {
            issues.push(`missing ${tag}`)
            continue
          }
          const r = target.getBoundingClientRect()
          const front = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          if (!r.height || !r.width || !target.contains(front))
            issues.push(
              `${tag} on ${front?.closest('button')?.dataset.act || front?.className} ${Math.round(r.left)},${Math.round(r.top)} ${r.width}x${r.height}`,
            )
        }
        return issues
      }, controls)
      expect(overlap, `${label} ${width}x${height}`).toEqual([])
    }
    await page.setViewportSize({ width: 320, height: 568 })
    await p.frames(5)
  }
  await check('menu', 'new:creative new:survival')
  await p.newGame('survival')
  await tap('skip')
  await check('camp', 'bag craft map pause .joystick dodge attack use .minimap')
  await tap('craft')
  // The belt clasp lets the haptic echo finish before mounting the item grid.
  // Bound the transition in real time, then probe the actual button at each size.
  await expect(p.button('back')).toBeVisible({ timeout: 1200 })
  await check('craft', 'back', layouts.slice(0, 4))
  await tap('back')
  await tap('pause')
  await tap('home')
  await tap('new:creative')
  await page.locator('[data-field=chart]').selectOption('13')
  await tap('create')
  await p.menu('')
  await p.land()
  await check('snow', 'atlas toggleWalk world pause photo catalog center')
  await tap('tool:raise')
  await check('brush', 'pause undo redo foldBrush catalog toggleWalk')
  await tap('foldBrush')
  await tap('catalog')
  await check('catalog', 'back', layouts.slice(0, 4))
  await tap('back')
  await tap('toggleWalk')
  await check('walk', 'bag map atlas pause .joystick attack use toggleWalk')
  await tap('atlas')
  await check('charts', 'back', layouts.slice(0, 4))
})
