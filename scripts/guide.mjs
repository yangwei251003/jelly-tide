// Build the optional player guide apart from the game. It pulls tasks, item
// names, hazards and supply lists from the same modules as the voyage dialog.

import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'

const output = 'releases/guide'
await mkdir(`${output}/images`, { recursive: true })
const server = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
})
const get = (name) => server.ssrLoadModule(`/src/${name}.ts`)
const two = (n) => String(n).padStart(2, '0')
const text = (filename) => readFile(filename, 'utf8')
const images = new Map()
const image = (key, source) => {
  const target = `images/${key}.webp`
  images.set(target, source)
  return target
}
try {
  const { charts, hazardHelp, marks } = await get('data/charts')
  const { nodes, assetName, weatherNames, tune } = await get('data/world')
  const { itemName, bagText } = await get('data/catalog')
  const { makeWorld } = await get('game/state')
  const { packingList } = await get('game/voyage')
  const { brushes, toolNames } = await get('game/editor')
  const world = makeWorld('survival', 842719)
  const compare = JSON.parse(await text('docs/atlas/comparison.json'))
  assert.equal(charts.length, 19)
  const folder = 'docs/atlas/'
  const places = []
  for (const c of charts) {
    const n = two(c.id + 1)
    assert.equal(compare.results[c.id].name, c.name)
    for (const ext of ['.jpg', '-chart.webp', '-mini.webp']) {
      await copyFile(`${folder}${n}${ext}`, `${output}/images/${n}${ext}`)
    }
    const { gear, goods } = packingList(world, c)
    const highlights = c.id ? c.sources : Object.keys(nodes)
    const yields = [...new Set(highlights.flatMap((k) => Object.keys(nodes[k]?.yield ?? {})).map(itemName))]
    places.push({
      n,
      name: c.name,
      coast: c.coast,
      brief: c.brief,
      sector: c.sector,
      passage: c.passage,
      from: c.from ? charts[c.from].name : '',
      risk: c.id ? c.risk : '夜袭',
      danger: c.id ? hazardHelp[c.risk] : '第 2 天起留意傍晚预警。搭好围栏或留下守夜。',
      weather: c.id ? weatherNames[c.weather] : '随日期变化',
      jobs: c.jobs.map((j) => ({
        action: j.action,
        site: marks[j.kind],
        detail: [
          j.gear ? itemName(j.gear) : '',
          bagText(j.cost ?? {}),
          j.test ? '选择题' : '',
          j.guard ? `击退${assetName(j.guard)}` : '',
          j.carry ? '限时接力' : '',
        ]
          .filter(Boolean)
          .join(' · '),
      })),
      gear: gear.map(itemName),
      goods: bagText(goods),
      reward: bagText(c.reward),
      note: c.find[1],
      locations: highlights.map(assetName),
      yields,
    })
  }
  assert.equal(
    places.reduce((n, c) => n + c.jobs.length, 0),
    69,
  )
  const actions = [
    '按住堆起土丘，沿着路线拉出山脊。',
    '把地表压向海面以下，引出潮池。',
    '沿陡坡拖动，揉开突兀的高差。',
    '从目标高度落笔，向外推开一个平台。',
    '保留高度，用沙、盐壳、积雪等 12 种地表铺色。',
    '沿拖动方向搬动土层和地表纹理。',
    '拖出下沉水道，在两侧同时堆岸。',
    '沿笔迹连起堤脊，补出一段高岸。',
    '选择阶高，再把山坡切出逐级平台。',
    '先点一下取样，移到新位置按住或拖动。可重新取样。',
    '只复原刷到的区域，保留岛上其他改动。',
  ]
  const labels = ['抬高', '降低', '平滑', '整平', '绘制', '推土', '开渠', '筑堤', '梯田', '拓印', '还原']
  const tools = brushes.map((b, i) => {
    assert.equal(toolNames[b], labels[i])
    return { name: toolNames[b], note: actions[i] }
  })
  const shots = ['02-camp', '04-recipes', '08-editor'].map((key, i) => ({
    name: ['海岸营地', '制作工坊', '地形编辑'][i],
    old: image(`v1-${i}`, `docs/before/${key}.png`),
    now: image(`v2-${i}`, `docs/screenshots/${key}.png`),
  }))
  image('storm', 'docs/screenshots/35-storm.png')
  image('craft', 'docs/screenshots/13-mobile-craft.png')
  image('brush', 'docs/screenshots/34-brush.png')
  image('idea', 'docs/reference/shore-concept.png')
  for (const [dest, file] of images) {
    const target = `${output}/${dest}`
    const exists = await stat(target).catch(() => undefined)
    if (!exists || exists.mtimeMs < (await stat(file)).mtimeMs || process.env.TIDE_REPACK) {
      execFileSync(
        'ffmpeg',
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          file,
          '-an',
          '-frames:v',
          '1',
          '-c:v',
          'libwebp',
          '-quality',
          '89',
          '-threads',
          '1',
          target,
        ],
        { windowsHide: true },
      )
    }
  }
  await copyFile('docs/physics/contact.svg', `${output}/images/contact.svg`)
  await copyFile('docs/play.png', `${output}/images/play.png`)
  await copyFile('public/mark.svg', `${output}/images/mark.svg`)
  const rows = (await text('docs/physics/contact.csv'))
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((s) => s.split(',').map(Number))
  const samples = [30, 60, 120].map((hz) => {
    const part = rows.filter((row) => row[0] === hz)
    assert.equal(part.length, Math.round(3.2 * hz) + 1)
    const values = part.map(([, t, height, elastic, marker], i) => {
      assert(Math.abs(i / hz - t) < 0.000001 && Math.abs(height + elastic - marker) < 0.00001)
      return [height, elastic, marker]
    })
    assert.equal(values.at(-1)[1], 0)
    return { hz, values }
  })
  const sessions = JSON.parse(await text('docs/phone/results.json'))
  const seen = new Set()
  const journeys = sessions.routes.map((route, i) => {
    assert.equal(route.route, i ? 'signal' : 'boat')
    assert(route.passed && !route.input.otherPointers && !route.input.keys)
    assert.equal(route.path.length, i ? 11 : 12)
    const path = route.path.map(({ start, end }) => {
      assert.equal(start.id, end.id)
      const index = Number(start.id) - 1
      assert.equal(places[index].name, start.name)
      assert(end.time > start.time)
      seen.add(index)
      const state = (p) => [Number(p.hp), Number(p.tired), Number(p.ammo), Number(p.mass)]
      return {
        index,
        minutes: end.time - start.time,
        at: [start.clock, end.clock],
        from: state(start),
        to: state(end),
      }
    })
    return { path, battles: Number(route.battles), seed: route.seed }
  })
  assert.equal(journeys.length, 2)
  assert.equal(seen.size, 18)
  const data = { places, tools, shots, samples, journeys }
  const style = await text('guide/reader.css')
  const reader = await text('guide/reader.js')
  const html = (await text('guide/index.html'))
    .replace(
      '<!-- GUIDE_PACK -->',
      () => `${itemName('pack')}（负重上限 ${tune.capacity} → ${tune.capacity + tune.extraPack}）`,
    )
    .replace('<!-- GUIDE_STYLE -->', () => `<style>${style}</style>`)
    .replace(
      '<!-- GUIDE_DATA -->',
      () =>
        `<script id="logbook" type="application/json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`,
    )
    .replace('<!-- GUIDE_CODE -->', () => `<script>${reader}</script>`)
  assert(!html.includes('<!-- GUIDE_'))
  await writeFile(`${output}/index.html`, html)
  console.log(
    'Guide:',
    places.length,
    'islands,',
    tools.length,
    'brushes,',
    Buffer.byteLength(html),
    'bytes HTML',
  )
} finally {
  await server.close()
}
