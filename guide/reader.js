import { activate } from '../src/ui/contact'
import { Sound } from '../src/assets/audio'
import { VoyageMusic } from '../src/assets/ensemble'
const get = (id) => document.getElementById(id)
const { places, tools, shots, samples, journeys, pocket, gallery, pairs } = JSON.parse(
  get('logbook').textContent,
)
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

const canSynth = typeof window.AudioContext === 'function'
const canStream =
  typeof Audio === 'function' &&
  !!new Audio().canPlayType('audio/mpeg') &&
  (canSynth || location.protocol !== 'file:')
const audition = get('audition'),
  caption = get('listen')
let live = null,
  track = ''
function position(seconds, playing) {
  audition.dataset.seconds = seconds.toFixed(2)
  audition.setAttribute('aria-pressed', String(playing))
  audition.setAttribute('aria-label', `${playing ? '暂停' : '试听'}${places[current].name}配乐`)
  caption.textContent =
    playing || seconds > 0
      ? `${playing ? '播放中' : '继续试听'} · ${Math.floor(seconds)} / 12 秒`
      : '试听 12 秒'
  audition.style.setProperty('--at', `${Math.min(100, (seconds / 12) * 100)}%`)
}
function stopSong() {
  const old = live
  live = null
  if (old?.audio) {
    old.audio.pause()
    old.audio.onended = old.audio.ontimeupdate = old.audio.onerror = null
    old.audio.removeAttribute('src')
    old.audio.load()
  } else if (old) {
    clearInterval(old.timer)
    old.mix.gain.cancelScheduledValues(old.ctx.currentTime)
    old.mix.gain.setTargetAtTime(0, old.ctx.currentTime, 0.009)
    setTimeout(() => void old.ctx.close().catch(() => {}), 75)
  }
  position(0, false)
}
function selectSong(c) {
  if (c.n === track) return
  track = c.n
  stopSong()
  get('theme').textContent = c.song
  const clip = get('clip')
  clip.href = `music/${c.n}.mp3`
  clip.setAttribute('aria-label', `打开${c.name}的音乐片段`)
  const supported = canSynth || canStream
  audition.hidden = !supported
  clip.hidden = supported
  if (!supported) caption.textContent = '此浏览器没有实时音频功能'
}
function previewFile() {
  const audio = new Audio()
  const part = { audio, playing: false, elapsed: () => audio.currentTime }
  audio.onended = () => {
    if (live === part) stopSong()
  }
  audio.ontimeupdate = () => {
    if (live === part && part.playing) position(part.elapsed(), true)
  }
  audio.onerror = () => {
    if (live === part) {
      stopSong()
      get('clip').hidden = false
      caption.textContent = '未能播放，点按重试'
    }
  }
  audio.src = get('clip').href
  return part
}
function playPart() {
  if (!canSynth) return previewFile()
  const ctx = new AudioContext()
  const mix = ctx.createGain()
  mix.gain.value = 0.72
  mix.connect(ctx.destination)
  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const air = noise.getChannelData(0)
  let seed = 98212
  for (let i = 0; i < air.length; i++) {
    seed = (seed * 16807) % 2147483647
    air[i] = seed / 1073741824 - 1
  }
  const instrument = new VoyageMusic(ctx, noise, mix)
  const start = ctx.currentTime
  mix.gain.setValueAtTime(0.72, start + 10.6)
  mix.gain.linearRampToValueAtTime(0, start + 12)
  const piece = { ctx, mix, playing: false, timer: 0, elapsed: () => ctx.currentTime - start }
  piece.timer = setInterval(() => {
    if (live !== piece || !piece.playing) return
    const t = piece.elapsed()
    if (t >= 12) return stopSong()
    instrument.update(current, false, 0)
    position(t, true)
  }, 50)
  return piece
}
function pauseSong() {
  if (!live?.playing) return
  live.playing = false
  if (live.audio) live.audio.pause()
  else void live.ctx.suspend().catch(() => {})
  position(live.elapsed(), false)
}
audition.onclick = async () => {
  if (live?.playing) return pauseSong()
  const n = track
  try {
    live ??= playPart()
    const here = live
    here.playing = true
    if (here.audio) await here.audio.play()
    else await here.ctx.resume()
    if (live === here && here.playing) position(here.elapsed(), true)
  } catch {
    if (n === track && (!live || live.playing)) {
      stopSong()
      caption.textContent = '未能播放，点按重试'
      get('clip').hidden = false
    }
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseSong()
})
window.addEventListener('pagehide', stopSong)

const captions = ['实景', '大地图', '小地图']
function setupFieldbook() {
  const frame = get('entryShot')
  const root = get('fieldbook')
  const keys = get('entryKeys')
  const tryButton = get('tapGel')
  const intro = get('tapExplain')
  const options = { volume: 0.63, effects: 0.78, music: 0, haptic: true, muted: false, reduced: false }
  const sample = new Sound(options, (name) => (name === 'gel' ? 'music/gel.mp3' : ''))
  let freeze = 0
  const soundOff = () => {
    clearTimeout(freeze)
    sample.hide()
  }
  const visual = { duang: () => {}, play: () => {} }
  const available = canSynth || canStream
  if (!available) {
    tryButton.querySelector('span').textContent = '按一下试回弹'
    intro.textContent = '当前浏览器不支持声音，仍可试按回弹。'
  } else if (!navigator.vibrate) intro.textContent = '和游戏里相同的双响。这台设备的浏览器没有开放震动。'
  tryButton.onclick = () => {
    pauseSong()
    if (available) sample.unlock()
    activate(root, tryButton, options, available ? sample : visual, () => {})
    clearTimeout(freeze)
    freeze = setTimeout(soundOff, 720)
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) soundOff()
  })
  window.addEventListener('pagehide', soundOff)
  const pick = (index) => {
    const v = gallery[index]
    mark(keys, keys.children[index])
    frame.src = v.src
    frame.alt = `${v.name} · ${v.title}`
    get('entryImage').href = v.src
    get('entryTitle').textContent = v.title
    get('entryText').textContent = v.detail
    get('entryLink').href = v.href
    get('entryLink').textContent = `${v.link} →`
  }
  for (const [i, v] of gallery.entries()) {
    const key = document.createElement('button')
    key.type = 'button'
    key.textContent = v.name
    key.className = 'bind-tab'
    key.onclick = () => activate(root, key, { ...options, haptic: false }, visual, () => pick(i))
    keys.append(key)
  }
  pick(0)
}
setupFieldbook()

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
    content +=
      note('水道', c.swim.map((id) => `<a href="#sea-${places[id].n}">${places[id].name}</a>`).join('、')) +
      note('出没', c.wildlife.join('、') || '无')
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
          ['修桥', '制作石尖长矛，修复西北侧的断桥'],
          ['从群岛航图出发', '到白沫浅湾完成三项调查'],
          ['回港', '入林寻找硬木，为修船或点亮信标准备材料'],
        ]
          .map((row) => task(...row))
          .join('')}</ol>`
  }
  if (tab === 'resources') {
    content =
      note('采集点', c.locations.join('、')) +
      note('可获得', c.yields.join('、')) +
      '<small>留意采集所需的工具、次数和再生时间。<a href="#provisions">翻查物资与配方</a></small>'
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
const shelf = get('objects'),
  search = get('qItem'),
  leaf = get('leaf')
const all = Object.keys(pocket)
let picked = 'clamSoup',
  group = '全部'
const related = (id, n) =>
  `<button type="button" class="part" data-open="${id}">${pocket[id].art}${pocket[id].name}${n ? ` × ${n}` : ''}</button>`
function drawLeaf() {
  const it = pocket[picked]
  if (!it) {
    leaf.innerHTML = '<h3>这次没有找到</h3><p>试试“鱼”“炖”或“潜水”。也可以点重置查看全部物资。</p>'
    return
  }
  const make = it.plans
    .map(
      (r) =>
        `<div class="recipe"><h4>${r.place} · 约 ${r.minutes} 分钟 · 产出 ${r.count} 份</h4><div class="related">${Object.entries(
          r.cost,
        )
          .map(([id, n]) => related(id, n))
          .join('')}</div></div>`,
    )
    .join('')
  const uses = it.applied.length
    ? `<h4>还能用来做</h4><div class="related">${it.applied.map((id) => related(id)).join('')}</div>`
    : ''
  const locations = Object.entries(it.sources)
  const source = locations.length
    ? `<h4>哪里能找到</h4>${locations.map(([k, list]) => `<div class="source"><b>${k}</b><div>${list.map((i) => `<a href="#sea-${places[i].n}">${places[i].name}</a>`).join('')}</div></div>`).join('')}`
    : ''
  leaf.innerHTML = `<div class="specimen">${it.art}<div><small>${it.type}　/　负重 ${it.weight}${it.life > 1 ? ` · 耐久 ${it.life}` : ''}</small><h3>${it.name}</h3></div></div>
    <p>${it.info}</p>
    ${it.effect.length ? `<div class="effect-list">${it.effect.map((x) => `<strong>${x}</strong>`).join('')}</div>` : ''}
    ${make}${uses}${source}
    <a class="more" href="#islands">回到航图 ↑</a>`
  for (const b of leaf.querySelectorAll('[data-open]'))
    b.onclick = () => openSupply(b.dataset.open, true, true)
  for (const link of leaf.querySelectorAll('[href^="#sea-"]'))
    link.onclick = () => {
      if (link.hash === location.hash) readAnchor()
    }
}
function listPocket(reveal = false) {
  const query = search.value.trim().toLowerCase()
  const found = all.filter((id) => {
    const it = pocket[id]
    if (group !== '全部' && group !== it.type) return false
    if (!query) return true
    return [
      it.name,
      it.info,
      ...it.effect,
      ...Object.keys(it.sources),
      ...it.plans.flatMap((r) => Object.keys(r.cost).map((k) => pocket[k].name)),
    ].some((t) => t.toLowerCase().includes(query))
  })
  if (!found.includes(picked)) picked = found[0]
  get('found').textContent = `${found.length} / ${all.length}`
  shelf.replaceChildren(
    ...found.map((id) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.dataset.id = id
      b.setAttribute('aria-pressed', String(id === picked))
      b.innerHTML = `${pocket[id].art}<span>${pocket[id].name}</span>`
      b.onclick = () => openSupply(id)
      return b
    }),
  )
  const target = shelf.querySelector('[aria-pressed=true]')
  shelf.scrollTop = reveal && target ? Math.max(0, target.offsetTop - 4) : 0
  drawLeaf()
}
function openSupply(id, reset = false, returnToList = false) {
  if (!Object.hasOwn(pocket, id)) return
  picked = id
  if (reset) {
    search.value = ''
    group = '全部'
    mark('shelves', get('shelves').firstChild)
    listPocket(true)
  } else {
    mark(shelf, shelf.querySelector(`[data-id="${id}"]`))
    drawLeaf()
  }
  const anchor = get('provisions')
  if (returnToList) anchor.scrollIntoView({ block: 'start' })
  else if (leaf.getBoundingClientRect().top > innerHeight - 154) leaf.scrollIntoView({ block: 'nearest' })
  if (location.protocol !== 'file:' && location.hash !== `#item-${id}`)
    history.replaceState(null, '', `#item-${id}`)
}
const groups = ['全部', '材料', '饮食', '药品', '装备', '加工']
choices('shelves', groups, (i) => {
  group = groups[i]
  listPocket()
})
search.oninput = () => listPocket()
get('wipe').onclick = () => openSupply('clamSoup', true)
listPocket(true)

function show(id, permalink = true) {
  current = (id + places.length) % places.length
  const c = places[current]
  selectSong(c)
  get('isle').dataset.ready = 'true'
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
  const object = /^#item-([A-Za-z]+)$/.exec(location.hash)
  if (object && Object.hasOwn(pocket, object[1])) {
    if (!get('isle').dataset.ready) show(current, false)
    openSupply(object[1], true, true)
    return
  }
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
  if (['#contact', '#transfer', '#trips', '#screens'].includes(location.hash)) {
    const panel = get(location.hash.slice(1))
    panel.open = true
    requestAnimationFrame(() => panel.scrollIntoView({ block: 'start' }))
  }
  const match = /^#sea-(\d\d)$/.exec(location.hash)
  const id = match ? Number(match[1]) - 1 : current
  show(places[id] ? id : 0, false)
  if (match) requestAnimationFrame(() => get('islands').scrollIntoView({ block: 'start' }))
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
function magnify(source) {
  get('bigScene').alt = source.alt
  get('bigScene').src = source.src
  get('magnify').classList.toggle('portrait-frame', source.id !== 'scene')
  get('magnify').showModal()
}
get('enlarge').onclick = () => magnify(get('scene'))
// Keep every portrait off the network until the reader opens the comparison.
function screenPairs() {
  const panel = get('screens')
  const picker = get('pairChoice')
  let current = 0
  for (const [i, item] of pairs.entries())
    picker.add(new Option(`${String(i + 1).padStart(2, '0')}　${item.label}`, String(i)))
  function paint(i) {
    current = (i + pairs.length) % pairs.length
    const item = pairs[current]
    picker.selectedIndex = current
    get('pairTitle').textContent = item.title
    get('pairNote').textContent = item.note
    for (const [id, prefix, src] of [
      ['wasPic', '2.0', item.old],
      ['nowPic', '3.0', item.now],
    ]) {
      const img = get(id)
      img.alt = `${prefix} · ${item.label}`
      img.parentElement.setAttribute('aria-label', `放大 ${img.alt}`)
      img.parentElement.href = src
      img.src = src
    }
  }
  panel.ontoggle = () => {
    if (panel.open && !get('wasPic').hasAttribute('src')) paint(0)
  }
  get('pairPrev').onclick = () => paint(current - 1)
  get('pairNext').onclick = () => paint(current + 1)
  picker.onchange = () => paint(picker.selectedIndex)
}
screenPairs()
for (const [anchor, picture] of [
  ['entryImage', 'entryShot'],
  ['pairOld', 'wasPic'],
  ['pairNew', 'nowPic'],
]) {
  get(anchor).onclick = (e) => {
    if (e.ctrlKey || e.shiftKey || e.metaKey) return
    e.preventDefault()
    magnify(get(picture))
  }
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
