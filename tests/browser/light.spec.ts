import { test, expect } from './pilot'
import { mkdir, writeFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'

// Read the real composited result, independent of Three's drawing-buffer lifetime.
async function light(page: Page, id: string) {
  const png = await page.screenshot()
  if (process.env.TIDE_SHOTS) {
    await mkdir('docs/screenshots', { recursive: true })
    await writeFile(`docs/screenshots/${id}.png`, png)
  }
  return page.evaluate(async (data) => {
    const pic = new Image()
    pic.src = `data:image/png;base64,${data}`
    await pic.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 180
    canvas.height = 112
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(pic, 0, 0, 180, 112)
    const pixels = ctx.getImageData(0, 0, 180, 112).data
    let black = 0,
      n = 0,
      r = 0,
      g = 0,
      b = 0
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] + pixels[i + 1] + pixels[i + 2] < 30) black++
      r += pixels[i]
      g += pixels[i + 1]
      b += pixels[i + 2]
      n++
    }
    return { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n), black: black / n }
  }, png.toString('base64'))
}

test('旋转到求生者和潮团相叠的角度，三档画质都保留形变和材质', async ({ page, pilot: p }) => {
  await p.newGame()
  await p.click('skip')
  await page.mouse.move(860, 368)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(790, 230, { steps: 14 })
  await page.mouse.up({ button: 'right' })
  await page.mouse.wheel(0, -430)
  await p.frames(15)
  const a = await p.id('player', 0.6),
    b = await p.id('tuan', 0.48)
  expect(Math.abs(a.x - b.x)).toBeLessThan(65)
  expect(Math.abs(a.y - b.y)).toBeLessThan(130)
  for (const q of ['high', 'medium', 'low']) {
    if (q !== 'high') {
      await p.press('Escape')
      await p.click('settings')
      await page.locator('[data-field=quality]').selectOption(q)
      await p.clear()
    }
    expect((await p.state()).quality).toBe(q)
    await page.mouse.move(b.x, b.y)
    await page.mouse.down()
    await p.frames(10)
    const deformation = await page.evaluate(() => window.tide.deformation('tuan')!)
    expect(deformation.dent).toBeGreaterThan(0.07)
    await page.mouse.move(b.x + 17, b.y - 15, { steps: 5 })
    await page.mouse.up()
    expect((await p.state()).screen).toBe('')
    await p.frames(46)
    const stats = await light(page, q === 'high' ? '22-overlap' : q === 'medium' ? '23-medium' : '24-low')
    expect(stats.black).toBeLessThan(0.003)
    console.log('叠色检查', q, stats)
  }
})
test('创造模式按同一构图对照清晨、正午、黄昏、夜晚和风暴', async ({ page, pilot: p }) => {
  await p.newGame('creative')
  await page.mouse.move(690, 612)
  await page.mouse.down({ button: 'middle' })
  await page.mouse.move(717, 452, { steps: 15 })
  await page.mouse.up({ button: 'middle' })
  await page.mouse.wheel(0, -496)
  await p.frames(7)
  await page.mouse.wheel(0, -472)
  await p.frames(8)
  const scenes = ['25-dawn', '26-noon', '27-dusk', '28-night', '29-storm']
  const values = []
  for (let i = 0; i < scenes.length; i++) {
    await p.click('world')
    await p.click(`time:${i === 4 ? 1 : i}`)
    if (i === 4) await p.click('weather:3')
    await p.click('back')
    await p.frames(74)
    values.push(await light(page, scenes[i]))
  }
  console.log('同一镜头日照变化', values)
  const [dawn, noon, dusk, night, storm] = values
  expect(noon.g - night.g).toBeGreaterThan(36)
  expect(noon.g - storm.g).toBeGreaterThan(5)
  expect(dusk.r - dusk.b).toBeGreaterThan(noon.r - noon.b)
  expect(dawn.b).toBeGreaterThan(dusk.b)
  for (const sample of values) expect(sample.black).toBeLessThan(0.01)
})
