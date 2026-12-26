import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, firefox, webkit } from 'playwright'

const url = process.env.TIDE_GUIDE ?? pathToFileURL(resolve('releases/guide/index.html')).href
const engine = process.env.TIDE_ENGINE || 'chromium'
assert(['chromium', 'firefox', 'webkit'].includes(engine))
const browser = await { chromium, firefox, webkit }[engine].launch(
  engine === 'chromium' ? { args: ['--disable-gpu'] } : {},
)
const dir = engine === 'chromium' ? '.local/guide' : `.local/guide-${engine}`
console.log(engine, browser.version())
const errors = []
await mkdir(dir, { recursive: true })
try {
  for (const mobile of engine === 'firefox' ? [false] : [true, false]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 950 },
      hasTouch: mobile,
      ...(engine !== 'firefox' ? { isMobile: mobile } : {}),
      locale: 'zh-CN',
      deviceScaleFactor: mobile ? 2 : 1,
    })
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (['warning', 'error'].includes(m.type())) errors.push(m.text().slice(0, 200))
    })
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status())
    })
    page.setDefaultTimeout(process.env.TIDE_GUIDE ? 20000 : 10000)
    const el = (selector) => page.locator(selector).first()
    const press = (selector) => (mobile ? el(selector).tap() : el(selector).click())
    const bounds = async () => {
      const issues = await page.evaluate(() => {
        const out = []
        if (document.documentElement.scrollWidth > innerWidth + 1) out.push('page')
        for (const node of document.querySelectorAll(
          'button,.copy,.stepper,.entry,dialog[open],.plate,.flag,.switch,summary,.atlas-nav,.islandList,.tabs,.play',
        )) {
          const rect = node.getBoundingClientRect()
          if (!rect.width) continue
          if (rect.left < -1 || rect.right > innerWidth + 1 || node.scrollWidth > node.clientWidth + 4)
            out.push([node.id || node.className, rect.left, rect.right, node.scrollWidth, node.clientWidth])
        }
        return out
      })
      assert.deepEqual(issues, [])
    }
    const capture = async (label) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: `${dir}/${mobile ? 'm' : 'd'}-${label}.png` })
    }
    const decode = (sel) => el(sel).evaluate((img) => img.decode())
    await page.goto(url)
    await decode('#scene')
    await bounds()
    await capture('cover')
    assert.equal(await el('#isle').textContent(), '泊舟岛')
    const phoneLog = JSON.parse(await el('#logbook').textContent())
    const seen = new Set()
    let totalLinks = 0
    for (let i = 0; i < 19; i++) {
      const name = await el('#isle').textContent()
      seen.add(name)
      const rows = phoneLog.journeys.flatMap((j, key) => {
        const leg = j.path.find((s) => s.index === i)
        return leg
          ? [
              {
                href: `#${key ? 'signal' : 'boat'}-${phoneLog.places[i].n}`,
                name: `${key ? '呼救' : '修船'} · ${leg.minutes} 游戏分钟 ↗`,
              },
            ]
          : []
      })
      assert.deepEqual(
        await page
          .locator('#sailLinks a')
          .evaluateAll((items) => items.map((a) => ({ href: a.hash, name: a.textContent }))),
        rows,
      )
      totalLinks += rows.length
      assert.equal(await el('#crossings').isVisible(), i !== 0)
      if (i === 13 || mobile) {
        for (const k of [1, 2, 0]) {
          await press(`[data-m="${k}"]`)
          await decode('#scene')
          assert((await el('#scene').getAttribute('alt')).includes(name))
        }
        await press('[data-t="tasks"]')
        assert((await page.locator('#facts li').count()) >= 3)
        await bounds()
        await press('[data-t="resources"]')
        await bounds()
        await press('[data-t="pack"]')
      }
      await press('#next')
    }
    assert.equal(seen.size, 19)
    assert.equal(await el('#isle').textContent(), '泊舟岛')
    await press('#prev')
    assert.equal(await el('#isle').textContent(), '旧气象所')
    await press('#showIndex')
    assert.equal(await page.locator('#links button').count(), 19)
    await capture('drawer')
    await press('#sectors button:nth-child(6)')
    assert.equal(await page.locator('#links button').count(), 3)
    await press('#sectors button:first-child')
    await el('#lookup').fill('雪线')
    assert.equal(await page.locator('#links button').count(), 1)
    await press('#links button')
    await decode('#scene')
    assert.equal(await el('#isle').textContent(), '雪线驿道')
    await capture('snow')
    await press('#enlarge')
    await decode('#bigScene')
    await press('#magnify .close')
    for (const [width, height] of mobile
      ? [
          [320, 568],
          [414, 896],
          [844, 390],
          [390, 844],
        ]
      : [
          [1024, 768],
          [1366, 768],
          [1440, 950],
        ]) {
      await page.setViewportSize({ width, height })
      await bounds()
      await press('#showIndex')
      await bounds()
      await press('#drawer .close')
    }
    const methods = new Set()
    for (let i = 1; i <= 11; i++) {
      await press(`#tools button:nth-child(${i})`)
      methods.add(await el('#method').textContent())
    }
    assert.equal(methods.size, 11)
    await el('#sculpt').scrollIntoViewIfNeeded()
    await capture('tools')
    await press('#contact summary')
    for (const [i, hz] of [30, 60, 120].entries()) {
      await press(`#rates button:nth-child(${i + 1})`)
      assert.equal(Number(await el('#moment').getAttribute('max')), 3.2 * hz)
      await press('#marks button:first-child')
      const min = await el('#delta').textContent()
      assert(Number(min.replace('−', '-')) < -0.4)
      await press('#marks button:nth-child(2)')
      assert.equal(await el('#stamp').textContent(), '1.20 秒')
      assert.equal(await el('#stays').textContent(), '2.542')
      await press('#marks button:nth-child(3)')
      assert(Number(await el('#delta').textContent()) > 0.09)
      await press('#marks button:nth-child(4)')
      assert.equal(await el('#actual').textContent(), '2.542')
      assert.equal(await el('#delta').textContent(), '0.000')
      assert.equal(await el('#stamp').textContent(), '3.20 秒')
      await el('#moment').focus()
      await page.keyboard.press('ArrowLeft')
      assert.equal(Number(await el('#moment').inputValue()), 3.2 * hz - 1)
      await bounds()
    }
    await press('#rates button:nth-child(2)')
    await press('#marks button:nth-child(4)')
    await press('#replay')
    await page.waitForFunction(
      () =>
        document.getElementById('replay').textContent === '暂停' &&
        Number(document.getElementById('moment').value) > 6,
    )
    await press('#replay')
    const paused = await el('#moment').inputValue()
    await page.waitForTimeout(240)
    assert.equal(await el('#moment').inputValue(), paused)
    await press('#marks button:nth-child(3)')
    await el('#contact').evaluate((a) => a.scrollIntoView({ block: 'start' }))
    await capture('rebound')
    if (mobile) {
      for (const [width, height] of [
        [320, 568],
        [844, 390],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height })
        await bounds()
      }
    }
    await press('#contact summary')
    await el('#changes').scrollIntoViewIfNeeded()
    for (const i of [2, 3, 1]) {
      await press(`#viewButtons button:nth-child(${i})`)
      await Promise.all(['#newImage', '#oldImage'].map(decode))
    }
    await el('#divider').focus()
    await page.keyboard.press('ArrowRight')
    assert.equal(await el('#divider').inputValue(), '51')
    const rect = await el('#divider').boundingBox()
    await page.mouse.click(rect.x + rect.width * 0.71, rect.y + rect.height * 0.5)
    assert(Number(await el('#divider').inputValue()) > 65)
    await capture('comparison')
    await press('#routeHelp summary')
    await press('a[href="#trips"]')
    await el('#trips[open]').waitFor()
    assert.equal(totalLinks, 23)
    const samplesSeen = new Set()
    for (const [h, n] of [
      [1, 12],
      [2, 11],
    ]) {
      await press(`#tripModes button:nth-child(${h})`)
      await el(`#tripModes button:nth-child(${h})[aria-pressed=true]`).waitFor()
      assert.equal(await page.locator('#tripBars button').count(), n)
      for (let i = 0; i < n; i++) {
        const segment = phoneLog.journeys[h - 1].path[i]
        const sea = phoneLog.places[segment.index]
        await press(`#tripBars button:nth-child(${i + 1})`)
        assert.equal(await el('#tripName').innerText(), sea.name)
        assert.equal(await el('#tripGo').getAttribute('href'), `#sea-${sea.n}`)
        assert.equal(
          await el('#tripSpan').textContent(),
          `${segment.at.join(' → ')}　·　${segment.minutes} 分钟`,
        )
        assert.deepEqual(
          await page.locator('#tripNumbers b').allTextContents(),
          segment.from.map((v, j) => `${v} → ${segment.to[j]}`),
        )
        samplesSeen.add(sea.n)
      }
      await bounds()
    }
    assert.equal(samplesSeen.size, 18)
    assert.match(await el('.trip-note').textContent(), /藤编背架（负重上限 44 → 68）/)
    if (mobile) {
      for (const [width, height] of [
        [320, 568],
        [371, 760],
        [844, 390],
        [921, 500],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height })
        await bounds()
        const misses = await page
          .locator('#trips :is(button,a)')
          .evaluateAll((nodes) =>
            nodes.filter((b) => b.offsetWidth < 44 || b.offsetHeight < 44).map((b) => b.textContent),
          )
        assert.deepEqual(misses, [], `small targets in trips: ${width} × ${height}`)
        await press('#tripBars button:first-child')
        await press('#tripBars button:last-child')
        assert.equal(
          await el('#tripName').innerText(),
          phoneLog.places[phoneLog.journeys[1].path.at(-1).index].name,
        )
        await bounds()
      }
    }
    await el('#trips').evaluate((panel) => panel.scrollIntoView({ block: 'start' }))
    await page.waitForTimeout(300)
    await capture('trips')
    const picked = await el('#tripName').innerText()
    await press('#tripGo')
    await decode('#scene')
    assert.equal(await el('#isle').innerText(), picked)
    assert.match(await el('#scene').getAttribute('src'), /-chart\.webp$/)
    await bounds()
    await press('#sailLinks a[href="#signal-19"]')
    await page.waitForFunction(
      () =>
        location.hash === '#signal-19' &&
        document.querySelector('#tripBars button:last-child')?.getAttribute('aria-pressed') === 'true',
    )
    assert.equal(await el('#tripName').innerText(), picked)
    await press('a[href="#contact"]')
    await el('#contact[open]').waitFor()
    await el('#moment').waitFor({ state: 'visible' })
    await bounds()
    await press('a[href="#transfer"]')
    await el('#transfer[open]').waitFor()
    assert.match(await el('#transfer').innerText(), /导出[\s\S]*导入 JSON[\s\S]*选这里/)
    await capture('transfer')
    await press('#transfer summary')
    await el('#transfer[open]').waitFor({ state: 'detached' })
    await bounds()
    await page.evaluate(async () => {
      for (const img of document.images) {
        if (!img.hasAttribute('src')) continue
        img.loading = 'eager'
        await img.decode()
      }
      if (document.querySelector('main').textContent.includes('undefined')) throw Error('unresolved entry')
    })
    await page.goto(`${url}#trips`)
    await page.reload()
    await el('#trips[open]').waitFor()
    assert.equal(await page.locator('#tripBars button').count(), 12)
    assert.equal(
      await el('#tripName').innerText(),
      phoneLog.places[phoneLog.journeys[0].path[0].index].name,
    )
    await bounds()
    await page.goto(`${url}#sea-02`)
    await el('#sailLinks a[href="#signal-02"]').waitFor()
    await el('#crossings').evaluate((panel) => panel.scrollIntoView({ block: 'center' }))
    await capture('options')
    for (const [route, n] of [
      ['signal', 2],
      ['boat', 1],
    ]) {
      await press(`#sailLinks a[href="#${route}-02"]`)
      await el(`#trips[open] #tripModes button:nth-child(${n})[aria-pressed=true]`).waitFor()
      assert.equal(await el('#tripName').innerText(), phoneLog.places[1].name)
      assert.equal(await el('#tripGo').getAttribute('href'), '#sea-02')
      await press('#tripGo')
      await decode('#scene')
      await bounds()
    }
    await page.goto(`${url}#signal-14`)
    await page.reload()
    await el('#trips[open] #tripModes button:nth-child(2)[aria-pressed=true]').waitFor()
    assert.equal(await el('#tripName').innerText(), '雪线驿道')
    if (mobile) {
      for (const [width, height] of [
        [320, 568],
        [393, 681],
        [754, 296],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height })
        for (const leg of ['boat-02', 'signal-14']) {
          await page.goto(`${url}#${leg}`)
          await page.waitForFunction((hash) => {
            const start = document.getElementById('tripIndex')
            return (
              start?.textContent.includes(`海域 ${hash.slice(-2)}`) &&
              start.getBoundingClientRect().top >= 0 &&
              document.querySelector('#trips[open] #tripNumbers')?.getBoundingClientRect().bottom <=
                innerHeight + 1
            )
          }, leg)
          await bounds()
        }
        if (width === 320 || width === 754) await capture(`direct-${width}`)
      }
    }
    assert.deepEqual(errors, [])
    assert.equal(await page.locator('.play[href="../index.html"]').count(), 2)
    console.log(mobile ? 'touch' : 'desktop', 'islands', seen.size, 'tools', methods.size, 'checks passed')
    await page.close()
  }
} finally {
  await browser.close()
}
