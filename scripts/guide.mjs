// Build the optional player guide apart from the game. It pulls tasks, item
// names, hazards and supply lists from the same modules as the voyage dialog.

import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { build, createServer } from 'vite'
import { prepareGuideAudio } from './guide-audio.mjs'

const output = 'releases/guide'
await mkdir(`${output}/images`, { recursive: true })
const server = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false, ws: false },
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
  const { nodes, enemies, assetName, weatherNames, tune } = await get('data/world')
  const { itemName, bagText, items, recipes, vitals } = await get('data/catalog')
  const { makeWorld } = await get('game/state')
  const { reefs } = await get('data/reefs')
  const { posts } = await get('data/tideposts')
  const { traceDepth } = await get('ui/soundings')
  const { findIcon } = await get('ui/relic')
  const { actionTips } = await get('game/diving')
  const { postTime, relief } = await get('game/tideposts')
  assert.equal(reefs.length, charts.length)
  assert.equal(posts.length, charts.length - 1)
  const { packingList } = await get('game/voyage')
  const { brushes, toolNames } = await get('game/editor')
  const { neighbours } = await get('game/swimming')
  const { generateIsland } = await get('game/islands')
  const { localFinds } = await get('game/foraging')
  const { tile } = await get('ui/icons')
  const { songs, scoreName } = await get('assets/score')
  const { titles } = await get('game/encounter')
  const setsByItem = new Map(Object.keys(items).map((id) => [id, {}]))
  const from = (id, name, place) => {
    const notes = setsByItem.get(id)
    if (!notes) return
    notes[name] ??= []
    const list = notes[name]
    if (!list.includes(place)) list.push(place)
  }
  assert.equal(songs.length, charts.length)
  await prepareGuideAudio(output, songs)

  await copyFile('src/art/soundings.webp', `${output}/images/soundings.webp`)
  for (const id of ['inventory.webp', 'forage.webp', 'galley.webp', 'arrows.svg']) {
    await copyFile(`src/art/${id}`, `${output}/images/${id}`)
  }
  const world = makeWorld('survival', 842719)
  const compare = JSON.parse(await text('docs/atlas/comparison.json'))
  assert.equal(charts.length, 19)
  const folder = 'docs/atlas/'
  const places = []
  for (const c of charts) {
    const n = two(c.id + 1)
    assert.equal(compare.results[c.id].name, c.name)
    await copyFile(`docs/v31/dives/${n}.webp`, `${output}/images/${n}-dive.webp`)
    for (const ext of ['.jpg', '-chart.webp', '-mini.webp']) {
      await copyFile(`${folder}${n}${ext}`, `${output}/images/${n}${ext}`)
    }
    const { gear, goods } = packingList(world, c)
    const map = c.id ? generateIsland(world.seed, c.id) : world
    const highlights = [...new Set(map.objects.map((o) => o.kind).filter((k) => nodes[k]))]
    for (const kind of [...c.sources, ...localFinds(c.id)])
      assert(highlights.includes(kind), `${c.name}缺少${kind}`)
    for (const kind of highlights) {
      const node = nodes[kind]
      for (const [id, count] of Object.entries(node.yield)) {
        const extra = node.tool
          ? ` · 需${itemName(node.tool)}`
          : node.bonus
            ? ` · 推荐${itemName(node.bonus)}`
            : ''
        from(id, `${node.name} × ${count}${extra}`, c.id)
      }
    }
    const wildlife = [...new Set(map.enemies.map((e) => e.kind))]
    const foeName = (k) => (k === 'warden' && titles[c.id]) || enemies[k].name
    for (const k of wildlife)
      for (const [id, count] of Object.entries(enemies[k].loot ?? {}))
        from(id, `击退${foeName(k)} × ${count}`, c.id)
    for (const [id, count] of Object.entries(c.reward)) from(id, `调查奖励 × ${count}`, c.id)
    const yields = [...new Set(highlights.flatMap((k) => Object.keys(nodes[k]?.yield ?? {})).map(itemName))]
    const local = { ...world, atlas: { ...world.atlas, current: c.id } }
    const r = reefs[c.id]
    const post = posts[c.id - 1]
    from(r.catchId, '近海浅潜 · 每日可采', c.id)
    from('pearlGem', '近海浅潜 · 打捞遗物', c.id)
    if (post) {
      for (const [kind, bag] of [
        ['修复后每日补给', post.stores],
        ['一次性拆取', post.salvage],
      ])
        for (const [id, count] of Object.entries(bag)) from(id, `遗址 · ${kind} × ${count}`, c.id)
    }
    places.push({
      reef: {
        name: r.name,
        profile: traceDepth(local),
        icon: findIcon(c.id, 1, 78),
        sample: itemName(r.catchId),
        salvage: r.salvage,
        method: r.method,
        tip: actionTips[r.method],
        span: r.span,
        depth: Math.max(...r.depths),
        biome: r.biome,
      },
      post: post && {
        name: post.name,
        needs: bagText(post.cost),
        supplies: bagText(post.stores),
        repair: postTime(local, 'repair'),
        strip: postTime(local, 'strip'),
        effect: relief(post.use),
        salvage: bagText(post.salvage),
      },
      n,
      song: scoreName(c.id),
      wildlife: wildlife.map(foeName),
      swim: neighbours(c.id),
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
  const pocket = Object.fromEntries(
    Object.entries(items).map(([id, it]) => {
      const effect = Object.entries(it.use ?? {}).map(
        ([k, v]) => `${vitals[k]} ${v > 0 ? '+' : ''}${v}${k === 'temp' ? '℃' : ''}`,
      )
      const plans = recipes.filter((r) => r.out === id)
      const applied = recipes.filter((r) => r.cost[id]).map((r) => r.out)
      const sources = setsByItem.get(id)
      const art = tile(id, 38)
      assert(art.includes('data-picture='), id)
      assert(plans.length || Object.keys(sources).length, `缺少来源 ${id}`)
      return [
        id,
        {
          name: it.name,
          type: it.type,
          info: it.info,
          weight: it.weight,
          life: it.life,
          effect,
          art,
          plans,
          applied,
          sources,
        },
      ]
    }),
  )
  assert.equal(Object.keys(pocket).length, 95)
  assert.equal(recipes.length, 56)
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
  const shots = ['02-camp', '04-recipes', '08-editor', '07-map', '27-dusk'].map((key, i) => ({
    name: ['营地', '工坊', '塑形', '地图', '暮色'][i],
    old: image(`shore2-${i}`, `docs/before-v3/${key}.png`),
    now: image(`shore3-${i}`, `docs/screenshots/${key}.png`),
  }))
  const pairs = [
    [
      'bag',
      '随身行囊',
      '一眼看到 20 格',
      '两边都有绷带 2 份、总负重 32 / 44。新版把分类缝在袋口，常用物可收藏。点绷带就能查到它还可以做成加压敷料。',
    ],
    [
      'craft',
      '制作工坊',
      '先看材料，再看工具属性',
      '两边都选中石刃斧。新版把材料存量、需要的数量、工具属性放在同一页。已经装备的工具会提示去营地修理。',
    ],
    [
      'status',
      '生存体征',
      '先看原因，再决定怎么救急',
      '现在体力单独显示，每项体征标出每小时变化。点图标能查数值为什么会变。营地里仍可打开日志或背包。',
    ],
    [
      'map',
      '岛屿地图',
      '沿着纸上的路认方向',
      '在同一座旧岛上认桥、营地和地貌分界。新版地图加了罗盘、海岸描边与纸纹，可以筛选标记。小地图也用相同坐标。',
    ],
    [
      'atlas',
      '群岛航图',
      '把 19 座岛放进一张海图',
      '旧版主要按列表排列。新版在海图上标出位置、已开航线和迷雾。当前只开放起点和第一站，列表仍可用。',
    ],
    [
      'camp',
      '营地与海',
      '抬头看水，低头看状态',
      '海面有破碎的日光和水下轮廓。走跑切换放在左手，摇杆上方可以读体力。这里保留旧档的海岸。新档的荒野难度按十个种子测得总干地多了约 34%。',
    ],
    [
      'buildMenu',
      '营地建造',
      '先看需要什么，再找落脚点',
      '床、灶台和储物设施各有图案。选中贝壳床可以读到睡眠效果、材料用量和升级收益。',
    ],
    [
      'book',
      '潮汐手记',
      '接下来去哪里',
      '修船和修灯两条线分别跟踪。翻开任务，能看断桥还缺哪种材料，也能打开地图或直接前往目标。',
    ],
    [
      'rest',
      '休息',
      '今晚睡几个小时？',
      '把休息地点和回复效果写在页首，2、4、8、12 小时四种选择放在下面。背包可随时打开。',
    ],
    [
      'log',
      '行程日志',
      '查清体征变化的来由',
      '在日志里按类别筛选。火堆旁的记录会写下时间、天气、地点和体征变化，能查出体温上升的原因。',
    ],
    [
      'pause',
      '稍作休息',
      '看清手里是哪份档',
      '暂停页保留世界名称、槽位、难度和时间。从这里能保存、读档、调整选项、进入拍照模式和返回主界面。',
    ],
  ].map(([key, label, title, note]) => ({
    label,
    title,
    note,
    old: image(`same2-${key}`, `docs/before-v3/same-${key}.jpg`),
    now: image(`same3-${key}`, `docs/screenshots/same-${key}.jpg`),
  }))
  const newViews = [
    ['clear', '浅滩', '从栈桥往下看。浅水能辨出砂砾和礁石，远处水色逐渐加深。'],
    ['ocean', '离岸', '从低处看远海。风浪改变反光的形状，近岸水下仍能看到鱼。'],
    ['downpour', '雨夜', '暴雨中看潮线与潮团。篝火照亮近处，海面保留微光。'],
    ['hood', '装备', '拉近到防风帽、肩带与旧夹克。两幅图都用同一人物和背包。'],
    ['drag', '潮团', '按住潮团向右上拖动。观察伞面倾斜、触须滞后和背后的火光。'],
  ].map(([key, name, note]) => ({
    name,
    note,
    old: `images/shore30-${key}.webp`,
    now: `images/shore31-${key}.webp`,
    key,
  }))
  const latestPairs = [
    [
      'bag',
      '随身行囊',
      '先看图，再看数量',
      '留出数量角标的位置。手指滑出格子再放开会取消选择，点已选中的物品可查看用途。',
    ],
    ['craft', '制作工坊', '一格一件工具', '把手斧、长矛与麻绳放在一起看。选中配方，点缺少的材料查来源。'],
    [
      'camp',
      '竖屏海岸',
      '从营地看海床',
      '观察浅滩的亮斑、栈桥和水下的石块。点背包或制作时，开扣动作随按键的双响展开。',
    ],
  ].map(([key, label, title, note]) => ({
    key,
    label,
    title,
    note,
    old: `images/same30-${key}.webp`,
    now: `images/same31-${key}.webp`,
    current: true,
  }))
  for (const frame of [...newViews, ...latestPairs]) {
    await copyFile(`docs/v31/views/30-${frame.key}.webp`, `${output}/${frame.old}`)
    await copyFile(`docs/v31/views/31-${frame.key}.webp`, `${output}/${frame.now}`)
  }
  pairs.unshift(...latestPairs)
  const gallery = [
    [
      '44-pockets',
      '行囊',
      '贻贝能煮成什么？',
      '分格查看随身物资，点右侧的星形扣收藏。选中贻贝，点用途里的清汤，就能查看炖煮时间和缺少的材料。',
      '#item-mussel',
      '查贻贝的用途',
    ],
    [
      '45-forage',
      '浅海',
      '跟着水下的亮点',
      '走入水中，岸边物资会出现带引线的标签。点青口礁即可游过去。水下还有海胆和海珠，黄铜潜镜可以扩大搜索范围。',
      '#item-goggles',
      '查潜镜怎么做',
    ],
    [
      '43-skiff',
      '划船',
      '用船桨穿过海雾',
      '体温低或想留力作战时，在航图选择乘船。船桨和尾流随动作起落。想自己下水，可以看岸边橙旗通往哪里。',
      '#sea-02',
      '查看白沫浅湾',
    ],
    [
      '41-fog',
      '航路',
      '雾后是哪一座岛？',
      '生存时先完成沿路调查，航线会延伸到新的海域。创造时第一天就能任选全部岛屿。',
      '#trips',
      '看两次通关路线',
    ],
    [
      '40-prism',
      '岛体',
      '把整座岛托在手里',
      '看完全岛，点地图切到立方体。按住软边再松手，地表会振动。进入创造模式落笔，改出的地形能留在岛上。',
      '#contact',
      '回放按压曲线',
    ],
    [
      '49-alarm',
      '首领',
      '迎战还是撤退？',
      '首领出现后，漫画特写会切回原来的视角。选择期间时间暂停，可以看清地形再做决定。这一幕来自预设的首领存档。',
      '#sea-11',
      '查鲸骨海门的威胁',
    ],
  ].map(([key, name, title, detail, href, link], i) => ({
    name,
    title,
    detail,
    href,
    link,
    src: image(`folio-${i}`, `docs/screenshots/${key}.png`),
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
  await copyFile('docs/v31/qa/contact.svg', `${output}/images/contact.svg`)
  await copyFile('docs/play.png', `${output}/images/play.png`)
  await copyFile('public/mark.svg', `${output}/images/mark.svg`)
  const rows = (await text('docs/v31/qa/contact.csv'))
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
  const sessions = JSON.parse(await text('docs/v31/phone.json'))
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
  const data = { places, tools, shots, newViews, samples, journeys, pocket, gallery, pairs }
  // Supply cards are well below the fold. Keep the first frame and offline
  // navigation legible without making a new reader fetch every sprite sheet.
  let style = await text('guide/reader.css')
  for (const key of ['inventory', 'forage', 'galley', 'arrows']) {
    const arrow = key === 'arrows'
    const file = arrow ? 'arrows.svg' : `${key}-preview.webp`
    const type = arrow ? 'svg+xml' : 'webp'
    const bytes = await readFile(`src/art/${file}`)
    const token = `url(images/${key}.${arrow ? 'svg' : 'webp'})`
    assert(style.includes(token))
    const preview = `url("data:image/${type};base64,${bytes.toString('base64')}")`
    style = style.replace(token, () => (arrow ? preview : `var(--book-${key}, ${preview})`))
  }
  // Share the game's voice graph. For file playback the fieldbook only
  // needs the pressure button sample alongside its short island previews.
  await copyFile('src/art/radio/gel.mp3', `${output}/music/gel.mp3`)
  const result = await build({
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    build: {
      target: 'es2022',
      write: false,
      rolldownOptions: { input: 'guide/reader.js', output: { format: 'iife', codeSplitting: false } },
    },
  })
  const { output: chunks } = Array.isArray(result) ? result[0] : result
  assert.equal(chunks.length, 1)
  assert.equal(chunks[0].type, 'chunk')
  const reader = chunks[0].code.replace(/<\/script/gi, '<\\/script')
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
