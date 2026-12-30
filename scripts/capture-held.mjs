// A deliberate stall in a stylesheet, script or image can keep the browser’s
// document.fonts.ready pending until the test unblocks it. Playwright's
// normal screenshot wait would then wait on itself. Only skip that wait
// for the screenshot of this particular held state, in the test process.
export async function captureHeld(engine, page, path) {
  const snapshot = () => page.screenshot({ path })
  if (engine === 'chromium' || (await page.evaluate(() => document.readyState === 'complete')))
    return snapshot()
  const old = process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY
  process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = '1'
  try {
    return await snapshot()
  } finally {
    if (old === undefined) delete process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY
    else process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = old
  }
}
