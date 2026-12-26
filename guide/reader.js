const get = (id) => document.getElementById(id)
const { places, tools, shots, samples, journeys } = JSON.parse(get('logbook').textContent)
let current = 0
let media = 0
let tab = 'pack'
let sector = '全部'

function mark(container, active) {
  const row = typeof container === 'string' ? get(container) : container
  for (const button of row.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button === active))
  }
}
function choices(container, labels, run) {
  const box = get(container)
  box.replaceChildren(
    ...labels.map((title, index) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = title
      button.setAttribute('aria-pressed', String(!index))
      button.onclick = () => {
        mark(box, button)
        run(index)
      }
      return button
    }),
  )
}

const captions = ['实景', '大地图', '小地图']
const photo = (isle, index) => `images/${isle.n}${['.jpg', '-chart.webp', '-mini.webp'][index]}`
function showMedia() {
  const c = places[current]
  get('scene').src = photo(c, media)
  get('scene').alt = `${c.name} · ${captions[media]}`
  get('scene').classList.toggle('mini', media === 2)
  get('enlarge').setAttribute('aria-label', `放大${get('scene').alt}`)
  mark('medium', get('medium').children[media])
}
const note = (key, line) => `<p><strong>${key}</strong><span>${line}</span></p>`
const task = (title, description) =>
  `<li>${title}${description ? `<small>${description}</small>` : ''}</li>`
function showNotes() {
  const c = places[current]
  let content
  if (tab === 'pack') {
    if (!current)
      content =
        note('落脚', '初始营地。休息、存放物资和修理工具后，再出发去外岛。') +
        note('行囊', '带上石刃斧、食物、淡水和绷带。远行别忘了备用武器。')
    else {
      const gate = c.from ? `先完成${c.from}` : '可直接出发'
      content =
        note('生存', gate) +
        note('装备', c.gear.join('、') || '此岛没有特定装备建议') +
        note('交料', c.goods || '无需交付材料')
    }
    content += '<small>自由创造无需解锁或消耗材料。手册展示初访用量，游戏内会扣除已完成项。</small>'
  }
  if (tab === 'tasks') {
    content = current
      ? `<ol class="tasks">${c.jobs.map((j) => task(j.action, [j.site, j.detail].filter(Boolean).join(' · '))).join('')}</ol>` +
        note('可选', `《${c.note}》只计入探索进度`) +
        note('奖励', c.reward)
      : `<ol class="tasks">${[
          ['沿岸收集', '拾漂流木和燧石，做出石刃斧'],
          ['安顿营地', '休息，打开手记，储备淡水和绷带'],
          ['从群岛航图出发', '在白沫浅湾找回第一枚引航浮标'],
          ['回港', '修桥入林，为修船或点亮信标准备材料'],
        ]
          .map((row) => task(...row))
          .join('')}</ol>`
  }
  if (tab === 'resources') {
    content =
      note('采集点', c.locations.join('、')) +
      note('可获得', c.yields.join('、')) +
      '<small>留意采集所需的工具、可用次数和再生时间，背包满了可以回港整理。</small>'
  }
  get('facts').innerHTML = content
}
const routeKeys = ['boat', 'signal']
const tripUrl = (index, num) => `#${routeKeys[index]}-${num}`
function linkSailings(index) {
  get('crossings').hidden = index === 0
  const links = get('sailLinks')
  links.replaceChildren()
  for (const [key, journey] of journeys.entries()) {
    const leg = journey.path.find((p) => p.index === index)
    if (!leg) continue
    const link = document.createElement('a')
    link.href = tripUrl(key, places[index].n)
    link.textContent = `${key ? '呼救' : '修船'} · ${leg.minutes} 游戏分钟 ↗`
    link.onclick = () => {
      if (location.hash === link.hash) readAnchor()
    }
    links.append(link)
  }
}
function show(id, permalink = true) {
  current = (id + places.length) % places.length
  const c = places[current]
  get('isle').textContent = c.name
  get('counter').textContent = `${c.n} / ${places.length}`
  get('route').textContent = `第 ${c.n} 海域　/　${c.sector}`
  get('brief').textContent = c.brief
  get('features').innerHTML = [
    ['地貌', c.coast],
    ['初始天气', c.weather],
    ['航程', current ? `${c.passage} 分钟` : '免费返航'],
  ]
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
    .join('')
  get('risk').innerHTML = `<b>${c.risk}</b>　${c.danger}`
  showMedia()
  showNotes()
  linkSailings(current)
  if (permalink && location.protocol !== 'file:') history.replaceState(null, '', `#sea-${c.n}`)
}
function readAnchor() {
  const leg = /^#(boat|signal)-(\d\d)$/.exec(location.hash)
  if (leg) {
    const index = routeKeys.indexOf(leg[1])
    const step = journeys[index].path.findIndex((p) => places[p.index].n === leg[2])
    if (step >= 0) {
      const panel = get('trips')
      panel.open = true
      show(journeys[index].path[step].index, false)
      setJourney(index, step)
      requestAnimationFrame(() => {
        panel.scrollIntoView({ block: 'start' })
        // Deep links should show the selected island's figures even on a short phone.
        revealLeg(get('tripBars').children[step], true)
      })
      return
    }
  }
  if (['#contact', '#transfer', '#trips'].includes(location.hash)) {
    const panel = get(location.hash.slice(1))
    panel.open = true
    requestAnimationFrame(() => panel.scrollIntoView({ block: 'start' }))
  }
  const match = /^#sea-(\d\d)$/.exec(location.hash)
  const id = match ? Number(match[1]) - 1 : current
  show(places[id] ? id : 0, false)
}
get('next').onclick = () => show(current + 1)
get('prev').onclick = () => show(current - 1)
for (const button of get('medium').children)
  button.onclick = () => {
    media = Number(button.dataset.m)
    showMedia()
  }
for (const button of document.querySelectorAll('[data-t]'))
  button.onclick = () => {
    mark(button.parentNode, button)
    tab = button.dataset.t
    showNotes()
  }
function catalog() {
  const query = get('lookup').value.trim().toLowerCase()
  const matches = places.filter(
    (c) =>
      (sector === '全部' || sector === c.sector) &&
      [c.name, c.n, c.coast, c.sector, c.weather, c.risk, ...c.locations, ...c.yields, ...c.gear]
        .join(' ')
        .toLowerCase()
        .includes(query),
  )
  const buttons = matches.map((c) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.innerHTML = `<img width="59" height="59" loading="lazy" src="${photo(c, 2)}" alt=""><div><strong>${c.name}</strong><small>${c.sector} · ${c.coast}</small></div><i>${c.n}</i>`
    if (c === places[current]) b.setAttribute('aria-current', 'true')
    b.onclick = () => {
      get('drawer').close()
      show(Number(c.n) - 1)
      get('islands').scrollIntoView({ block: 'start' })
    }
    return b
  })
  get('links').replaceChildren(...buttons)
  if (!matches.length) get('links').textContent = '没有找到合适的岛屿。试试木料或寒风。'
  get('drawer').scrollTop = 0
}
const sectors = ['全部', ...new Set(places.map((c) => c.sector))]
choices('sectors', sectors, (i) => {
  sector = sectors[i]
  catalog()
})
get('showIndex').onclick = () => {
  get('lookup').value = ''
  sector = '全部'
  mark('sectors', get('sectors').firstElementChild)
  catalog()
  get('drawer').showModal()
}
get('lookup').oninput = catalog
get('enlarge').onclick = () => {
  get('bigScene').alt = get('scene').alt
  get('bigScene').src = get('scene').src
  get('magnify').showModal()
}
for (const d of document.querySelectorAll('dialog')) {
  d.querySelector('.close').onclick = () => d.close()
  d.addEventListener('click', (e) => {
    if (e.target !== d) return
    const r = d.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close()
  })
}
const method = (i) => {
  get('method').textContent = tools[i].note
}
choices(
  'tools',
  tools.map((t) => t.name),
  method,
)
choices(
  'viewButtons',
  shots.map((s) => s.name),
  (i) => {
    const s = shots[i]
    get('oldImage').src = s.old
    get('newImage').src = s.now
    get('oldImage').alt = `原版${s.name}`
    get('newImage').alt = `新版${s.name}`
  },
)
get('divider').oninput = (e) => {
  e.currentTarget.parentNode.style.setProperty('--cut', `${e.target.value}%`)
}
method(0)

// Replay the game's sampled values; neither the plot nor the values below are fitted curves.
function contactPlayer() {
  const clock = get('moment'),
    button = get('replay')
  let batch = samples[1],
    points = [],
    live = 0
  const Y = (h) => (124 - 38 * h).toFixed(2)
  const X = (i) => (28 + (292 * i) / (batch.values.length - 1)).toFixed(2)
  const formatFloat = (n) => (n.toFixed(3) === '-0.000' ? '0.000' : n.toFixed(3).replace('-', '−'))
  const stop = () => {
    if (live) cancelAnimationFrame(live)
    live = 0
    button.textContent = Number(clock.value) === batch.values.length - 1 ? '重播' : '播放'
  }
  const choose = (i) => {
    const [height, dent, surface] = batch.values[i]
    const x = X(i)
    clock.value = String(i)
    const stamp = `${(i / batch.hz).toFixed(2)} 秒`
    get('stamp').textContent = stamp
    for (const [label, v] of [
      ['heightDot', height],
      ['surfaceDot', surface],
    ]) {
      const dot = get(label)
      dot.setAttribute('cx', x)
      dot.setAttribute('cy', Y(v))
    }
    get('readAt').setAttribute('d', `M${x} 24V150`)
    get('actual').textContent = formatFloat(surface)
    get('stays').textContent = formatFloat(height)
    get('delta').textContent = formatFloat(dent)
    mark('marks', get('marks').children[points.indexOf(i)])
    const row =
      i < points[1]
        ? '正在按住。标桩随受压的地面移动。'
        : i === points[1]
          ? '手指离开。保留高度从这一刻起固定。'
          : i === points[3]
            ? '地表停稳。标桩与山丘的新高度对齐。'
            : dent > 0
              ? '地表弹起，短暂超过留在地图里的高度。'
              : '地表向新高度靠拢，振动逐渐减弱。'
    if (get('phase').textContent !== row) get('phase').textContent = row
    clock.setAttribute(
      'aria-valuetext',
      stamp +
        '，标桩高度差 ' +
        formatFloat(surface) +
        '，保留高度差 ' +
        formatFloat(height) +
        '，弹性位移 ' +
        formatFloat(dent),
    )
  }
  const seek = (i) => {
    choose(i)
    stop()
  }
  const switchRate = (index) => {
    const previous = points.indexOf(Number(clock.value))
    const at = Number(clock.value) / batch.hz
    batch = samples[index]
    const { values, hz } = batch
    const release = Math.round(1.2 * hz)
    const max = values.reduce((p, v, i) => (i >= release && v[1] > values[p][1] ? i : p), release)
    const min = values.reduce((p, v, i) => (v[1] < values[p][1] ? i : p), 0)
    points = [min, release, max, values.length - 1]
    for (const [key, axis] of [
      ['heightPath', 0],
      ['surfacePath', 2],
    ]) {
      get(key).setAttribute('d', values.map((v, i) => `${i ? 'L' : 'M'}${X(i)} ${Y(v[axis])}`).join(''))
    }
    clock.max = String(values.length - 1)
    mark('rates', get('rates').children[index])
    seek(previous < 0 ? Math.round(at * hz) : points[previous])
  }
  choices(
    'rates',
    samples.map((t) => `${t.hz} Hz`),
    switchRate,
  )
  choices('marks', ['最深压陷', '松手', '回弹峰值', '停稳'], (i) => seek(points[i]))
  clock.oninput = () => seek(Number(clock.value))
  button.onclick = () => {
    if (live) {
      stop()
      return
    }
    if (Number(clock.value) >= batch.values.length - 1) choose(0)
    const start = performance.now() - (1000 * Number(clock.value)) / batch.hz
    button.textContent = '暂停'
    const tick = (now) => {
      const frame = Math.max(0, Math.min(points[3], Math.floor(((now - start) * batch.hz) / 1000)))
      choose(frame)
      if (frame === points[3]) stop()
      else live = requestAnimationFrame(tick)
    }
    live = requestAnimationFrame(tick)
  }
  get('contact').ontoggle = () => {
    if (!get('contact').open) stop()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
  })
  switchRate(1)
  seek(0)
}
contactPlayer()

function revealLeg(button, direct) {
  const top = button.getBoundingClientRect().top
  const detail = get('tripIndex').getBoundingClientRect().top
  const overflow = get('tripNumbers').getBoundingClientRect().bottom - window.innerHeight + 14
  if (overflow > 0) window.scrollBy(0, Math.min(overflow, Math.max(0, (direct ? detail : top) - 14)))
  if (direct) {
    const focus = button.getBoundingClientRect().top >= 0 ? button : get('tripGo')
    focus.focus({ preventScroll: true })
  }
}
function showTrips() {
  const longest = Math.max(...journeys.flatMap((j) => j.path.map((p) => p.minutes)))
  const stats = ['生命', '疲劳', '石箭', '负重']
  const jump = get('tripGo')
  const select = (index, step, updateUrl = false) => {
    const item = journeys[index].path[step]
    const island = places[item.index]
    if (updateUrl && location.protocol !== 'file:') {
      history.replaceState(null, '', tripUrl(index, island.n))
    }
    const category = ['探路', '支线'].includes(island.sector) ? `${index ? '呼救' : '修船'}线　·　` : ''
    get('tripIndex').textContent = `${category}海域 ${island.n}　·　${island.sector}`
    get('tripName').textContent = island.name
    const duration = document.createElement('span')
    duration.textContent = `　·　${item.minutes} 分钟`
    get('tripSpan').replaceChildren(item.at.join(' → '), duration)
    get('tripNumbers').replaceChildren(
      ...stats.map((label, i) => {
        const entry = document.createElement('span'),
          reading = document.createElement('b')
        entry.textContent = label
        reading.textContent = `${item.from[i]} → ${item.to[i]}`
        entry.append(reading)
        return entry
      }),
    )
    jump.href = `#sea-${island.n}`
    jump.onclick = (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      media = 1
      tab = 'pack'
      mark(document.querySelector('[data-t="pack"]').parentNode, document.querySelector('[data-t="pack"]'))
      if (location.protocol !== 'file:') history.pushState(null, '', jump.hash)
      show(item.index, false)
      get('islands').scrollIntoView({ block: 'start' })
      get('enlarge').focus({ preventScroll: true })
    }
  }
  const mode = (index, step = 0, updateUrl = false) => {
    mark('tripModes', get('tripModes').children[index])
    const { seed, path, battles } = journeys[index]
    get('sailSummary').textContent = `种子 ${seed}　·　${path.length} 座外岛　·　${battles} 次交战`
    const bars = get('tripBars')
    bars.replaceChildren(
      ...path.map((p, i) => {
        const button = document.createElement('button')
        button.type = 'button'
        const island = places[p.index]
        button.setAttribute('aria-label', `海域 ${island.n} ${island.name}，${p.minutes} 游戏分钟`)
        button.setAttribute('aria-pressed', String(i === step))
        const extent = document.createElement('i'),
          number = document.createElement('span')
        extent.style.height = `${Math.max(2, Math.round((65 * p.minutes) / longest))}px`
        number.textContent = island.n
        button.append(String(p.minutes), extent, number)
        button.onclick = () => {
          mark(bars, button)
          select(index, i, true)
          revealLeg(button, false)
        }
        return button
      }),
    )
    select(index, step, updateUrl)
  }
  choices('tripModes', ['修船离岛', '信标呼救'], (index) => mode(index, 0, true))
  mode(0)
  return mode
}
const setJourney = showTrips()
readAnchor()
window.addEventListener('hashchange', readAnchor)
