// Reproduce both missed deadlines in an actual static build. Prepare two mid-game
// fixtures outside the browser. All steps after import run through touch controls.
import { strict as assert } from 'node:assert'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer, preview } from 'vite'

async function fixtures() {
  const loader = await createServer({
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, watch: null, hmr: false },
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true },
  })
  const get = (file) => loader.ssrLoadModule(`/src/${file}.ts`)
  try {
    const { makeWorld } = await get('game/state')
    const { charts, goalId } = await get('data/charts')
    const { travel, missionAt, missionStatus } = await get('game/voyage')
    const { decode } = await get('game/save')
    const { pathTo, pass } = await get('game/navigation')
    const cases = []
    for (const c of charts) {
      const n = c.jobs.findIndex((j) => j.carry)
      if (n < 1) continue
      const w = makeWorld('survival', 842719 + c.id)
      const output = (chart) => {
        if (chart.from) {
          const previous = charts[chart.from]
          output(previous)
          w.atlas.steps[chart.from] = previous.jobs.length
        }
        const result = travel(w, chart.id)
        assert(result.ok, result.message)
      }
      output(c)
      const current = goalId(n),
        previous = goalId(n - 1)
      // Isolate the relay from combat. Deliberately carry no spare fuel or components.
      for (const e of w.enemies) Object.assign(e, { hp: 0, intent: 'dead', again: w.clock + 660 })
      w.player.bag = {}
      Object.assign(w.player.stats, { water: 100, food: 100, tired: 0, hp: 100, temp: 36.6 })
      w.atlas.steps[c.id] = n
      const arrival = pathTo(w, missionAt(w, current), 1.65).at(-1)
      assert(arrival && pass(w, arrival))
      Object.assign(w.player, arrival)
      w.atlas.carryUntil = w.clock + 10
      const body = JSON.stringify(w)
      assert.equal(missionStatus(decode(body), current), '')
      const job = c.jobs[n]
      cases.push({
        body,
        id: c.id,
        name: c.name,
        n,
        current,
        previous,
        limit: job.carry,
        title: job.action,
        reward: c.reward,
        last: n + 1 === c.jobs.length,
      })
    }
    assert.equal(cases.length, 2)
    return cases
  } finally {
    await loader.close()
  }
}

const cases = await fixtures()
const dir = '.local/relay'
await mkdir(dir, { recursive: true })
const site = await preview({ preview: { host: '127.0.0.1', port: 4327, strictPort: true, open: false } })
const browser = await chromium.launch({
  args: [
    '--ignore-gpu-blocklist',
    '--enable-webgl',
    ...(process.platform === 'win32' && !process.env.SOFTWARE_GL
      ? ['--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']),
  ],
})
const results = []
try {
  for (const job of cases) {
    const viewport = job.last ? { width: 390, height: 844 } : { width: 320, height: 568 }
    const page = await browser.newPage({
      viewport,
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
      locale: 'zh-CN',
    })
    page.setDefaultTimeout(17000)
    const issues = []
    page.on('pageerror', (e) => issues.push(e.message))
    page.on('console', (m) => {
      if (['warning', 'error'].includes(m.type())) issues.push(m.text().slice(0, 130))
    })
    page.on('response', (r) => {
      if (r.status() >= 400) issues.push(r.status())
    })
    const btn = (act) => page.locator(`[data-act="${act}"]:not([inert] *)`).first()
    const tap = async (act) => btn(act).tap()
    const title = page.locator('#quest strong')
    const panel = page.locator('#dialogs')
    const survey = (key) => `survey:${key}`
    const go = (key) => `travel:${key}`
    const ready = async () => {
      await page.locator('#boot').waitFor({ state: 'detached' })
      assert.equal(await page.evaluate(() => 'tide' in window), false)
    }
    const shot = async (key) => {
      await page.waitForTimeout(250)
      const issues = await page.evaluate(() => {
        const out = []
        if (document.documentElement.scrollWidth > innerWidth + 1) out.push('width')
        for (const el of document.querySelectorAll('#quest strong, #dialogs button:not(:disabled)')) {
          const b = el.getBoundingClientRect()
          if (!b.width || b.top > innerHeight || b.bottom < 0) continue
          if (b.left < -1 || b.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 2)
            out.push([el.textContent, b.left, b.width, el.clientWidth, el.scrollWidth])
        }
        return out
      })
      await page.screenshot({ path: `${dir}/${job.id}-${key}.png` })
      assert.deepEqual(issues, [])
    }
    const quest = async (text) => {
      await page.waitForFunction(
        (text) => document.querySelector('#quest strong')?.textContent.includes(text),
        text,
      )
      return title.textContent()
    }
    try {
      await page.goto('http://127.0.0.1:4327/')
      await ready()
      await tap('slots')
      const chooser = page.waitForEvent('filechooser')
      await tap('import')
      await (await chooser).setFiles({
        name: 'relay.json',
        mimeType: 'application/json',
        buffer: Buffer.from(job.body),
      })
      await tap('to:1')
      const beginning = await quest(job.title)
      assert.match(beginning, / · (10|[1-9]) 分/)
      await shot('counting')
      const back = '回上一站补充'
      const late = await quest(back)
      await shot('expired')
      await tap('pause')
      await tap('save')
      await page.reload()
      await ready()
      await tap('resume')
      assert.equal(await quest(back), late)
      // Try the last marker too late. No survey action may remain enabled there.
      await page.locator('#quest button').tap()
      await tap(go(job.current))
      await panel.getByText(/已耗尽，返回上一站补充/).waitFor()
      assert.equal(await btn(survey(job.current)).count(), 0)
      await shot('rejected')
      await tap('back')
      await page.locator('#quest button').tap()
      assert.match(await panel.innerText(), /免费重新开始计时/)
      const action = btn(go(job.previous))
      assert.match(await action.innerText(), /前往目标/)
      await shot('redirect')
      await action.tap()
      await btn(survey(job.previous)).waitFor()
      assert.match(await panel.innerText(), /重新补充[\s\S]*免费/)
      await shot('refill')
      await tap(survey(job.previous))
      const restart = await quest(job.title)
      const left = Number(restart.match(/(\d+) 分/)[1])
      assert(left <= job.limit && left >= job.limit - 3)
      await shot('restarted')
      await page.locator('#quest button').tap()
      assert.match(await btn(go(job.current)).innerText(), /前往目标/)
      await tap(go(job.current))
      await btn(survey(job.current)).waitFor()
      const remaining = Number((await panel.innerText()).match(/还剩 (\d+) 分钟/)[1])
      assert(remaining > 0 && remaining < left)
      await shot('arrived')
      await tap(survey(job.current))
      if (job.last) {
        await panel.getByText(/主线完成/).waitFor()
        await shot('success')
        await tap('back')
      } else {
        await quest('封装焦油')
        await shot('success')
      }
      await tap('pause')
      await tap('save')
      await tap('slots')
      const download = page.waitForEvent('download')
      await tap('export:1')
      const save = JSON.parse(await readFile(await (await download).path(), 'utf8'))
      const step = save.atlas.steps[job.id]
      assert.equal(step, job.n + 1)
      assert.equal(save.atlas.carryUntil, 0)
      assert.equal(save.rescueCount, 0)
      assert.deepEqual(save.player.bag, job.last ? job.reward : {})
      assert.deepEqual(issues, [])
      const report = {
        island: job.name,
        id: job.id,
        viewport,
        beginning,
        late,
        lateAfterReload: true,
        restart,
        limit: job.limit,
        remaining,
        steps: [job.n, step],
        after: save.player.bag,
        errors: issues,
      }
      console.log(report)
      results.push(report)
    } catch (e) {
      await page.screenshot({ path: `${dir}/${job.id}-failed.png` })
      console.log((await page.locator('body').innerText()).slice(0, 480), issues)
      throw e
    } finally {
      await page.close()
    }
  }
  await writeFile(
    `${dir}/results.json`,
    `${JSON.stringify(
      { engine: `Chromium ${browser.version()}`, physicalDevice: false, fixture: true, results },
      null,
      2,
    )}\n`,
  )
} finally {
  await browser.close()
  await site.close()
}
