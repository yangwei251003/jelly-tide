import { test, expect } from './pilot'
declare global {
  interface Window {
    listenToGame?: () => number
  }
}
test('只在手势后启动音频，分析最终输出的电平、静音和两个独立音量', async ({ page, pilot: p }) => {
  // Only a passive monitor on the game's compressor. No microphone or system audio.
  await page.addInitScript(() => {
    AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
      apply(func, self: AudioNode, args) {
        if (args[0] === self.context.destination) {
          const monitor = self.context.createAnalyser()
          monitor.fftSize = 4096
          const samples = new Float32Array(monitor.fftSize)
          Reflect.apply(func, self, [monitor])
          window.listenToGame = () => {
            monitor.getFloatTimeDomainData(samples)
            return Math.sqrt(samples.reduce((acc, x) => acc + x * x, 0) / samples.length)
          }
        }
        return Reflect.apply(func, self, args)
      },
    })
  })
  await page.reload()
  await p.ready()
  expect(await page.evaluate(() => typeof window.listenToGame)).toBe('undefined')
  await p.click('settings')
  await page.waitForFunction(() => window.tide.state().audio && !!window.listenToGame)
  const rms = async () => {
    await page.waitForTimeout(510)
    return page.evaluate(async () => {
      let total = 0
      for (let i = 0; i < 12; i++) {
        total += window.listenToGame!()
        await new Promise((r) => requestAnimationFrame(r))
      }
      return total / 12
    })
  }
  const sound = await rms()
  const muted = page.locator('[data-toggle=muted]')
  await muted.check()
  const silence = await rms()
  await muted.uncheck()
  const fx = page.locator('[data-range=effects]'),
    music = page.locator('[data-range=music]')
  await fx.press('Home')
  const musicOnly = await rms()
  await music.press('Home')
  const off = await rms()
  await fx.press('End')
  const fxOnly = await rms()
  await page.locator('[data-range=volume]').press('Home')
  const volumeOff = await rms()
  console.log('Web Audio RMS', { sound, silence, musicOnly, off, fxOnly, volumeOff })
  for (const value of [sound, musicOnly, fxOnly]) {
    expect(value).toBeGreaterThan(0.00005)
    expect(value).toBeLessThan(0.7)
  }
  for (const value of [silence, off, volumeOff]) expect(value).toBeLessThan(0.00001)
  await p.clear()
  await page.reload()
  await p.ready()
  await p.click('settings')
  await expect(page.locator('[data-range=volume]')).toHaveValue('0')
  await expect(music).toHaveValue('0')
  await expect(fx).toHaveValue('1')
})
