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
    const pairRequests = new Set()
    page.on('request', (r) => {
      if (/\/images\/same(?:2|3|30|31)-\w+\.webp$/.test(r.url())) pairRequests.add(r.url())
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
    const profiles = new Set()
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
      const { reef, post } = phoneLog.places[i]
      assert.equal(await el('#reefName').textContent(), `近海浅潜 · ${reef.name}`)
      const entry = await el('#reefEntry').textContent()
      assert(!/undefined|NaN|null/.test(entry), entry)
      assert(entry.includes(reef.tip) && entry.includes(reef.sample))
      assert.equal(await page.locator('#reefEntry .reef-mark').count(), 3)
      if (i) assert(entry.includes(post.name) && entry.includes(post.needs) && entry.includes(post.salvage))
      else assert(!post)
      profiles.add(await el('#reefEntry .depth-ink').getAttribute('points'))
      if (i === 1 || i === 13) {
        await press('#reefName')
        await el('#reefEntry').scrollIntoViewIfNeeded()
        assert(await el('#reefEntry svg').isVisible())
        await bounds()
        if (i === 1) await capture('reef')
        await press('#reefName')
      }
      totalLinks += rows.length
      assert.equal(await el('#crossings').isVisible(), i !== 0)
      if (i === 13 || mobile) {
        for (const k of [1, 2, 3, 0]) {
          await press(`[data-m="${k}"]`)
          await decode('#scene')
          assert((await el('#scene').getAttribute('alt')).includes(name))
          assert.equal(await el('#reefPreview').isVisible(), k === 3)
          if (k === 3) {
            assert((await el('#scene').getAttribute('src')).endsWith('-dive.webp'))
            assert((await el('#scene').getAttribute('alt')).includes(reef.salvage))
            assert(await el(`#reefPreview [data-picture="relic-${i}"] i`).isVisible())
            assert(await el('#reefPreview').evaluate((e) => e.scrollHeight <= e.clientHeight + 2))
            if (i === 13) await capture('seabed')
          }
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
    assert.equal(profiles.size, 19)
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
    for (const v of [2, 1]) {
      await press(`#versions button:nth-child(${v})`)
      for (const i of [2, 3, 4, 5, 1]) {
        await press(`#viewButtons button:nth-child(${i})`)
        await Promise.all(['#newImage', '#oldImage'].map(decode))
        assert.equal(await el('#newNum').textContent(), v === 1 ? '3.1' : '3.0')
        assert.equal(await el('#oldNum').textContent(), v === 1 ? '3.0' : '2.0')
        assert((await el('#sceneText').textContent()).length > 12)
      }
    }
    await el('#divider').focus()
    await page.keyboard.press('ArrowRight')
    assert.equal(await el('#divider').inputValue(), '51')
    const rect = await el('#divider').boundingBox()
    await page.mouse.click(rect.x + rect.width * 0.71, rect.y + rect.height * 0.5)
    assert(Number(await el('#divider').inputValue()) > 65)
    await capture('comparison')
    assert.equal(await el('#wasPic').getAttribute('src'), null)
    assert.equal(phoneLog.pairs.length, 14)
    assert.equal(pairRequests.size, 0)
    await page.goto(`${url}#screens`)
    await el('#screens[open] #wasPic[src]').waitFor()
    const pair = async (i) => {
      const item = phoneLog.pairs[i]
      assert.equal(await el('#pairChoice').inputValue(), String(i))
      assert.equal(await el('#pairTitle').textContent(), item.title)
      assert.equal(await el('#pairNote').textContent(), item.note)
      for (const [id, src] of [
        ['#wasPic', item.old],
        ['#nowPic', item.now],
      ]) {
        assert.equal(await el(id).getAttribute('src'), src)
        await decode(id)
        assert.deepEqual(
          await el(id).evaluate((img) => [img.naturalWidth, img.naturalHeight]),
          item.current ? [360, 748] : [780, 1688],
        )
      }
      await bounds()
    }
    await pair(0)
    assert.equal(
      await el('.twins figcaption').evaluate((e) => getComputedStyle(e).color),
      'rgb(248, 209, 146)',
    )
    assert.deepEqual(
      await el('#pairChoice').evaluate((el) => {
        const { appearance, backgroundColor, color } = getComputedStyle(el)
        return [appearance, backgroundColor, color]
      }),
      ['none', 'rgb(21, 57, 61)', 'rgb(255, 247, 223)'],
    )
    if (process.env.TIDE_GUIDE) assert.equal(pairRequests.size, 2)
    await press('#pairPrev')
    await pair(13)
    await press('#pairNext')
    await pair(0)
    for (let i = 1; i < 13; i++) {
      await el('#pairChoice').selectOption(String(i))
      await pair(i)
    }
    if (process.env.TIDE_GUIDE) assert.equal(pairRequests.size, 28)
    await el('#pairChoice').selectOption('0')
    for (const width of mobile ? [320, 390, 740, 754, 844, 390] : [741, 1024, 1440]) {
      await page.setViewportSize({ width, height: mobile ? (width >= 700 ? 320 : 844) : 950 })
      await pair(0)
      const small = await page
        .locator('#screens :is(button,select,a)')
        .evaluateAll((nodes) =>
          nodes.filter((x) => Math.min(x.offsetWidth, x.offsetHeight) < 44).map((x) => x.id),
        )
      assert.deepEqual(small, [])
    }
    await el('#screens').evaluate((panel) => panel.scrollIntoView({ block: 'start' }))
    await capture('screens')
    for (const [link, img] of [
      ['#pairOld', '#wasPic'],
      ['#pairNew', '#nowPic'],
    ]) {
      await press(link)
      await decode('#bigScene')
      assert.equal(await el('#bigScene').getAttribute('src'), await el(img).evaluate((pic) => pic.src))
      assert(await el('#magnify').isVisible())
      await press('#magnify .close')
    }
    await press('#screens summary')
    await el('#pairChoice').waitFor({ state: 'hidden' })
    console.log('Checked 14 pairs, deep link, 28 images and magnified views')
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
    const items = Object.entries(phoneLog.pocket)
    assert.equal(items.length, 95)
    assert.equal(items.flatMap(([, obj]) => obj.plans).length, 56)
    assert.equal(new Set(phoneLog.places.map((o) => o.song)).size, 19)
    for (const [id, obj] of items) {
      assert(obj.art.includes(`data-picture="${id}"`))
      assert(obj.plans.length || Object.keys(obj.sources).length)
      for (const plan of obj.plans) {
        assert.equal(plan.out, id)
        for (const part of Object.keys(plan.cost)) assert(phoneLog.pocket[part].applied.includes(id))
      }
    }
    await page.goto(`${url}#item-goggles`)
    await el('#objects [data-id=goggles][aria-pressed=true]').waitFor()
    assert.equal(await el('#leaf h3').textContent(), '黄铜潜镜')
    await el('#provisions').evaluate((el) => el.scrollIntoView({ block: 'start' }))
    await capture('guide-tools')
    await press('#leaf [data-open=pearlGem]')
    await bounds()
    assert((await el('#leaf').textContent()).includes('珍珠母'))
    const link = el('#leaf a[href^="#sea-"]'),
      destination = await link.textContent()
    await press('#leaf a[href^="#sea-"]')
    await page.waitForFunction(
      (title) => document.getElementById('isle').textContent === title,
      destination,
    )
    const synthesizer = await page.evaluate(() => typeof window.AudioContext === 'function')
    const recorded = await page.evaluate(
      () =>
        location.protocol !== 'file:' &&
        typeof Audio === 'function' &&
        !!new Audio().canPlayType('audio/mpeg'),
    )
    if (synthesizer || recorded) {
      await press('#audition')
      await page.waitForFunction(() => Number(document.getElementById('audition').dataset.seconds) > 0.1)
      assert.equal(await el('#audition').getAttribute('aria-pressed'), 'true')
      await press('#audition')
      assert.equal(await el('#audition').getAttribute('aria-pressed'), 'false')
      await press('#audition')
      await page.waitForFunction(
        () => document.getElementById('audition').getAttribute('aria-pressed') === 'true',
      )
    } else {
      assert(await el('#audition').isHidden())
      assert(await el('#clip').isVisible())
      const n = phoneLog.places.find((s) => s.name === destination).n
      assert.equal(await el('#clip').getAttribute('href'), `music/${n}.mp3`)
      console.log('Web Audio unavailable. Checked the fallback link, no playback claim.')
    }
    await press('#next')
    assert.equal(await el('#audition').getAttribute('aria-pressed'), 'false')
    assert.equal(await el('#audition').getAttribute('data-seconds'), '0.00')
    await press('#wipe')
    await press('#shelves button:nth-child(3)')
    assert.equal(await page.locator('#objects button').count(), 23)
    await el('#qItem').fill('整蟹')
    assert.equal(await page.locator('#objects button').count(), 1)
    await press('#objects [data-id=crabRice]')
    assert.equal(await el('#leaf h3').textContent(), '整蟹焖饭')
    await press('#leaf [data-open=grain]')
    assert((await el('#leaf').textContent()).includes('整蟹焖饭'))
    await press('#wipe')
    assert.equal(phoneLog.gallery.length, 6)
    await el('#fieldbook').evaluate((el) => el.scrollIntoView({ block: 'start' }))
    for (const [i, v] of phoneLog.gallery.entries()) {
      await press(`#entryKeys button:nth-child(${i + 1})`)
      await decode('#entryShot')
      assert.equal(await el('#entryTitle').textContent(), v.title)
      assert.equal(await el('#entryImage').getAttribute('href'), v.src)
      assert.equal(await el('#entryShot').getAttribute('src'), v.src)
      assert.equal(await el('#entryLink').getAttribute('href'), v.href)
    }
    await press('#entryKeys button:first-child')
    await decode('#entryShot')
    await page.evaluate(() => {
      window.sampleCount = { hits: 0, wiggles: 0 }
      const gel = document.getElementById('tapGel')
      const play = gel.animate
      gel.animate = function (...args) {
        if (args[0].length === 6 && args[0][0].scale) window.sampleCount.wiggles++
        return play.apply(this, args)
      }
      if (typeof window.AudioContext !== 'function' && typeof HTMLMediaElement === 'function') {
        const playMedia = HTMLMediaElement.prototype.play
        HTMLMediaElement.prototype.play = function (...args) {
          if (this.src.endsWith('/gel.mp3'))
            this.addEventListener('playing', () => window.sampleCount.hits++, { once: true })
          return playMedia.apply(this, args)
        }
      }
      if (typeof window.AudioContext === 'function') {
        const start = OscillatorNode.prototype.start
        OscillatorNode.prototype.start = function (...args) {
          window.sampleCount.hits++
          return start.apply(this, args)
        }
      }
    })
    await press('#tapGel')
    if (!synthesizer && recorded) await page.waitForFunction(() => window.sampleCount.hits > 0)
    const stats = await page.evaluate(() => window.sampleCount)
    assert.equal(stats.wiggles, 1)
    if (synthesizer) assert(stats.hits >= 4)
    await page.waitForTimeout(435)
    await bounds()
    await el('#fieldbook').evaluate((el) => el.scrollIntoView({ block: 'start' }))
    await capture('gallery')
    await press('#entryImage')
    await decode('#bigScene')
    assert.equal(
      await el('#bigScene').getAttribute('src'),
      await el('#entryShot').evaluate((img) => img.src),
    )
    assert(await el('#magnify').isVisible())
    await press('#magnify .close')
    assert(await el('#magnify').isHidden())
    await press('#entryLink')
    await el('#objects [data-id=mussel][aria-pressed=true]').waitFor()
    await press('#wipe')
    for (const [width, height] of mobile
      ? [
          [320, 568],
          [390, 844],
          [844, 390],
        ]
      : [
          [1024, 768],
          [1440, 950],
        ]) {
      await page.setViewportSize({ width, height })
      await el('#provisions').evaluate((el) => el.scrollIntoView({ block: 'start' }))
      await bounds()
      await capture(`satchel-${width}`)
    }
    console.log(
      'pocket',
      items.length,
      'recipes',
      56,
      'source, recipe, filter and reset passed',
      synthesizer ? 'live audio' : recorded ? 'recorded themes & button' : 'link only',
    )
    assert.deepEqual(errors, [])
    assert.equal(await page.locator('.play[href="../index.html"]').count(), 2)
    console.log(mobile ? 'touch' : 'desktop', 'islands', seen.size, 'tools', methods.size, 'checks passed')
    await page.close()
  }
} finally {
  await browser.close()
}
