// Summarise only whitelisted game outcomes. Raw Playwright config, paths,
// process environment and failure traces never enter the public reports.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { stripVTControlCharacters } from 'node:util'
import { basename } from 'node:path'
import assert from 'node:assert/strict'
const [kind, ...inputs] = process.argv.slice(2)
const json = async (f) => JSON.parse(await readFile(f, 'utf8'))
const save = (filename, data) => writeFile(filename, `${JSON.stringify(data, null, 2)}\n`)
const itineraries = ['boat', 'signal']
if (kind === 'matrix' || kind === 'matrix-repeat') {
  const base = [1, 2, 3, 93, 100, 842719, 472046, 4294967295, 657, 81261]
  const repeat = kind === 'matrix-repeat'
  const seeds = repeat ? Array.from({ length: 10 }, (_, i) => 20261227 + 103 * i) : base
  if (repeat) {
    const phases = base.map((s) => s % 83)
    assert.equal(new Set(seeds.map((s) => s % 83)).size, seeds.length)
    assert(seeds.every((s) => !phases.includes(s % 83)))
  }
  const rows = [],
    groups = []
  for (const difficulty of [0, 1, 2])
    for (const route of itineraries) {
      const set = []
      for (const seed of seeds) {
        const log = await json(`.local/matrix/${difficulty}-${seed}-${route}.json`)
        assert.deepEqual([log.seed, log.difficulty, log.route], [seed, difficulty, route])
        assert.equal(log.rescues, 0)
        assert.deepEqual(log.ending, [route])
        assert.equal(log.visited.length, route === 'boat' ? 13 : 12)
        const total = log.steps.reduce((a, b) => a + b, 0)
        assert(log.stats.hp > 0)
        assert.equal(total, route === 'boat' ? 45 : 42)
        assert.deepEqual(
          log.guardians.slice().sort((a, b) => a - b),
          route === 'boat' ? [10] : [0, 15],
        )
        const row = {
          seed,
          difficulty,
          route,
          day: log.day,
          minutes: log.clock - 420,
          actions: log.commands,
          jobs: total,
          hp: +log.stats.hp.toFixed(2),
          rescues: log.rescues,
        }
        set.push(row)
        rows.push(row)
      }
      const span = (key) => [Math.min(...set.map((v) => v[key])), Math.max(...set.map((v) => v[key]))]
      groups.push({
        difficulty,
        route,
        games: set.length,
        days: span('day'),
        minutes: span('minutes'),
        actions: span('actions'),
        jobs: span('jobs'),
        finalHP: span('hp'),
      })
    }
  console.log('Completed', rows.length, 'journeys', groups)
  await save(repeat ? 'docs/balance-repeat.json' : 'docs/balance.json', {
    mode: 'Game.tick + player commands',
    seeds,
    groups,
    rows,
  })
} else {
  assert(
    inputs.length && ['phone', 'browser'].includes(kind),
    'Specify matrix, matrix-repeat, or browser/phone and one or more JSON reports',
  )
  const atlas = await json('docs/atlas/comparison.json')
  const ids = new Map(atlas.results.map((v, i) => [v.name, String(i + 1).padStart(2, '0')]))
  assert.equal(ids.size, 19)
  const reports = await Promise.all(inputs.map(json))
  const profiles = reports.map((r) => (r.config.configFile ?? '').replaceAll('\\', '/'))
  const stable = profiles.every((p) => p.endsWith('/docs/standby/playwright.config.ts'))
  const profile = stable ? ' --config docs/standby/playwright.config.ts' : ''
  const walk = (s) => [...(s.specs ?? []), ...(s.suites ?? []).flatMap(walk)]
  const specs = reports.flatMap(walk)
  assert(specs.length)
  const successful = (spec) => {
    assert(spec.ok && spec.tests.length === 1, spec.title)
    const [result] = spec.tests[0].results
    assert(result.status === 'passed' && result.retry === 0)
    return result
  }
  const browserBuild = (await json('node_modules/playwright-core/browsers.json')).browsers.find(
    (b) => b.name === 'chromium',
  )
  const browser = `Chromium ${browserBuild.browserVersion}`
  const runner = `Playwright ${(await json('node_modules/@playwright/test/package.json')).version}`
  if (kind === 'browser') {
    const cases = specs.map((s, i) => {
      const r = successful(s)
      return {
        index: i + 1,
        file: `tests/browser/${basename(s.file)}`,
        title: s.title,
        status: r.status,
        durationMs: r.duration,
        retry: r.retry,
      }
    })
    assert.equal(new Set(cases.map((s) => s.file + s.title)).size, cases.length)
    const batches = reports.map(({ stats }) => {
      const { startTime, duration, expected, unexpected, skipped, flaky } = stats
      assert(!unexpected && !skipped && !flaky)
      return { startTime, durationMs: duration, expected, unexpected, skipped, flaky }
    })
    await save('docs/browser-results.json', {
      command: `playwright test${profile} --reporter=list,json`,
      browser,
      runner,
      workers: 1,
      passed: cases.length,
      batches,
      cases,
    })
    console.log(browser, runner, cases.length, 'tests passed')
  }
  if (kind === 'phone' || specs.some((s) => s.title.endsWith(' boat'))) {
    const clock = (d, m) =>
      `第 ${d} 天 ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
    const parse = (line) => {
      const [, name, day, minute, hp, tired, mass, bag] = line.match(
        /^(?:起航|完成) (.+?) D(\d+) (\d+) min \d+ HP (\d+) TIRED (\d+) load (\d+) \d+ (.*)$/,
      )
      assert(ids.has(name), name)
      return {
        name,
        id: ids.get(name),
        clock: clock(day, minute),
        time: (day - 1) * 1440 + Number(minute),
        hp,
        tired,
        mass,
        ammo: JSON.parse(bag).ammo ?? 0,
      }
    }
    const routes = []
    await mkdir('docs/phone', { recursive: true })
    for (const route of itineraries) {
      const r = successful(specs.find((s) => s.title.endsWith(` ${route}`)))
      const lines = r.stdout
        .map((c) => stripVTControlCharacters(c.text ?? ''))
        .join('')
        .split(/\r?\n/)
      const path = []
      for (const line of lines) {
        if (line.startsWith('起航 ')) path.push({ start: parse(line) })
        if (line.startsWith('完成 ')) {
          const leg = path.at(-1)
          assert(leg && !leg.end)
          leg.end = parse(line)
          assert.equal(leg.start.name, leg.end.name)
          assert(leg.end.time > leg.start.time)
        }
      }
      const finished = lines.find((l) => l.startsWith(`结局 ${route} · 战斗 `))
      const [, battles, d, m, hp] = finished.match(/战斗 (\d+) D(\d+) (\d+) min \d+ HP (\d+)/)
      let input
      if (kind === 'phone') {
        input = JSON.parse(lines.find((l) => l.startsWith('竖屏触控汇总 ')).split(' ')[1])
        assert(
          input.touch > 300 &&
            input.keys === 0 &&
            input.otherPointers === 0 &&
            input.attack > 0 &&
            input.chart > 0,
        )
      } else assert(!lines.some((l) => l.startsWith('竖屏触控汇总 ')))
      assert.equal(new Set(path.map((p) => p.end.name)).size, route === 'boat' ? 12 : 11)
      assert.equal(path.length, route === 'boat' ? 12 : 11)
      if (kind === 'phone')
        for (const file of route === 'boat' ? ['31-first-isle', '16-boat'] : ['17-cave', '18-signal']) {
          const bytes = await readFile(`docs/screenshots/touch-${file}.png`)
          assert(
            Math.abs(bytes.readUInt32BE(16) - 393 * 2.75) < 2 &&
              Math.abs(bytes.readUInt32BE(20) - 681 * 2.75) < 2,
          )
          await writeFile(`docs/phone/${file}.png`, bytes)
        }
      routes.push({
        route,
        seed: route === 'boat' ? 842719 : 472046,
        passed: true,
        startTime: r.startTime,
        durationMs: r.duration,
        input,
        path,
        battles,
        time: clock(d, m),
        hp,
      })
      console.log(route, input ?? '键鼠', battles, clock(d, m), hp)
    }
    assert.equal(new Set(routes.flatMap((r) => r.path.map((t) => t.end.id))).size, 18)
    if (kind === 'browser') await writeVoyages(routes)
    else
      await save('docs/phone/results.json', {
        command: `TIDE_PHONE=1 TIDE_SHOTS=1 npx playwright test${profile} voyage.spec.ts --reporter=list,json`,
        browser,
        runner,
        viewport: [393, 681],
        dpr: 2.75,
        mode: 'touch emulation',
        routes,
      })
  }
}
async function writeVoyages(routes) {
  const lines = [
    '# 雾海航记 · 两次从零出海的逐岛记录',
    '',
    '[测试说明](testing-v3.md) · [浏览器执行结果](browser-results.json) · [路线脚本](../tests/browser/voyage.spec.ts) · [物资和关卡](content.md)',
    '',
    '下面是桌面鼠标和键盘的两次自动游玩。两次均从荒野难度的新生存档开始，共去过 18 座外岛，其中 5 座探路岛走了两次。点击岛名可对照实景和地图。另有[竖屏触控模拟](phone/results.json)和[手机航程图](https://yangwei251003.github.io/jelly-tide/guide/#trips)。',
    '',
    '每行从出航到完成该岛调查并找到手记，单位为游戏分钟。回程、营地备料和主岛终局另计。生命和疲劳取整。路上会消耗和补给，余量的变化不等于总消耗。脚本可以读取任务、答案、体征和目标坐标，不能推断新玩家的通关率或真实游玩时间。',
    '',
  ]
  for (const { route, seed, path, time, battles, hp } of routes) {
    const boat = route === 'boat'
    const spent = ({ start, end }) => end.time - start.time
    const slow = path.reduce((a, b) => (spent(a) > spent(b) ? a : b))
    lines.push(
      boat ? '## 修船越过海门' : '## 点亮信标',
      '',
      `种子 ${seed}。到访 ${path.length} 座外岛，航行与调查共 ${path.reduce((a, leg) => a + spent(leg), 0)} 个游戏分钟。最长的一段是${slow.end.name}。${time} [达成结局](screenshots/${boat ? '16-boat' : '18-signal'}.png)，累计交战 ${battles} 次，剩余生命 ${hp}，昏迷 0 次。`,
      '',
      '|海域|离港|找到手记|历时（分）|生命|疲劳|负重|石箭|',
      '|---|---|---|---:|---:|---:|---:|---:|',
    )
    for (const leg of path) {
      const { start, end } = leg
      const cols = ['hp', 'tired', 'mass', 'ammo'].map((k) => `${start[k]} → ${end[k]}`)
      lines.push(
        `|[${start.id} ${start.name}](https://yangwei251003.github.io/jelly-tide/guide/#sea-${start.id})|${start.clock}|${end.clock}|${spent(leg)}|${cols.join('|')}|`,
      )
    }
    lines.push('')
  }
  await writeFile('docs/journeys.md', lines.join('\n'))
}
