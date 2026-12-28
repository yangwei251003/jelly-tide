import { firstSail, guideLength, supplyHint, type Hint } from '../game/guide'
import { callouts } from './callouts'
import { threat } from '../game/actions'
import { charts } from '../data/charts'
import { showFinds } from './finds'
import { nearestBuoy } from '../game/swimming'
import { inWater, immersion } from '../game/navigation'
import { clamp, dist } from '../core/math'
import { type World, day, minute, formatTime, atCamp } from '../game/state'
import { titles } from '../game/encounter'
import { warning } from '../game/attacks'
import { vitals, weaponStats, type Stat } from '../data/catalog'
import { enemies, weatherNames, spirits } from '../data/world'
import { activeFriends } from '../game/state'
import { currentChart, currentName, explored, expired, currentTask } from '../game/voyage'
import { riskStatus } from '../game/climate'
import { drawChart } from './cartography'
import { goal } from '../game/journey'
import { dark, raidDay } from '../game/time'
import type { Game } from '../game/game'
import type { Stage } from '../render/scene'
import { icon, weatherIcon } from './icons'
import { keycap, round, btn, statIcons, interactName } from './parts'
const primary: Stat[] = ['hp', 'food', 'water', 'mind', 'tired', 'temp']
const names = ['生', '饱', '水', '神', '累', '温']
const tutorials = [
  ['走出第一步', '按 WASD、拖动摇杆或点一下空地。'],
  ['拾起漂流木', '点左侧木枝，靠近后采集。'],
  ['做一把石刃斧', '再采集燧石堆，打开制作合成斧头。'],
  ['回营休息', '在营地按 H 或点这里，选择睡眠时长。'],
  ['翻开手记', '打开手记，选择想要的离岛路线。'],
]
function lessonCard(h: Hint, total = guideLength) {
  return `<div class="lesson glass"><button class="learn" data-stage="${h.stage}" data-act="${h.action}"><b>${icon('flag', 17)} ${h.title} <em>${h.stage}/${total}</em></b><span>${h.text}</span></button>${btn('skip', '跳过', '', 'plain small')}</div>`
}
const quick = [
  ['bag', '背包', 'bag', 'Tab'],
  ['craft', '制作', 'hammer', 'C'],
  ['buildMenu', '建造', 'build', 'B'],
  ['map', '地图', 'map', 'M'],
  ['book', '手记', 'book', 'J'],
  ['rest', '休息', 'moon', 'H'],
  ['log', '日志', 'logbook', 'L'],
]
export function statsHud(w: World) {
  return `<button type="button" class="vitals glass" data-act="status" aria-label="查看生存状态">
  <div class="meters">${primary
    .map((k, i) => {
      const v = w.player.stats[k],
        n = k === 'temp' ? clamp((v - 31) / 10) * 100 : v
      const text = k === 'temp' ? `${v.toFixed(1)}°` : String(Math.round(v))
      return `<div data-stat="${k}" class="meter ${k}" title="${vitals[k]} ${text}">${icon(statIcons[k], 16)}<span>${names[i]}</span><i><b style="width:${n}%"></b></i><strong>${text}</strong></div>`
    })
    .join('')}</div></button>`
}
const roam = [
  ['toggleWalk', '塑形', 'brush', 'V'],
  ['atlas', '群岛', 'compass', 'G'],
  ['map', '地图', 'map', 'M'],
  ['book', '手记', 'book', 'J'],
  ['bag', '背包', 'bag', 'Tab'],
  ['log', '日志', 'logbook', 'L'],
]
const shade = (w: World) => (w.mode === 'creative' ? '0' : String(clamp((90 - w.player.stats.hp) / 84)))
export function hud(w: World) {
  const free = w.mode === 'creative'
  const belt = free
    ? roam
    : quick.map((r) => (r[0] === 'rest' && w.atlas.current ? ['atlas', '航图', 'compass', 'G'] : r))
  return `<div id="danger" style="opacity:${shade(w)}" aria-hidden="true"></div><div class="top-stats"><div id="stats">${statsHud(w)}</div><div id="quest"></div><div id="weather-note"></div></div>
  <div class="top-world"><div id="clock" class="clock glass"></div>${round('pause', 'pause', '暂停游戏')}</div>
  <button type="button" class="minimap glass" data-act="map" aria-label="查看本岛地形"><canvas id="mini" width="240" height="240"></canvas><i>N</i></button>
  <div class="belt glass">${belt.map(([a, name, ic, k]) => btn(a, name + keycap(k), ic, 'belt-item', '', name)).join('')}</div>
  <div id="field-signs"></div><div id="context"></div>
  <button type="button" id="stride" data-act="run" class="btn stride" aria-pressed="false"><span></span><i></i></button>
  <div class="joystick active-zone" data-joy aria-label="虚拟摇杆"><i></i></div>
  <div class="combat-ui"><div id="weapon"></div>
   <div class="actions">
    ${round('dodge', 'dash', '闪避', 'action dodge', 'data-hit="dodge"')}
    ${round('attack', 'attack', '攻击', 'action swing', 'data-hit="attack"')}
    ${round('use', 'hand', '互动', 'action use')}
   </div>
  </div>`
}
// Serialising SVG normalises tags. Comparing the serialised HTML to the
// template used to replace live touch targets on unrelated stat ticks.
const rendered = new WeakMap<HTMLElement, string>()
const drawIf = (id: string, html: string) => {
  const el = document.getElementById(id)
  if (!el || (rendered.get(el) === html && Boolean(html) === el.hasChildNodes())) return
  el.innerHTML = html
  rendered.set(el, html)
}
export class Hud {
  dirty = true
  last = ''
  private work?: ReturnType<typeof setTimeout>
  lapse(minutes: number, reduced: boolean) {
    const el = document.getElementById('clock')
    if (!el) return
    clearTimeout(this.work)
    el.dataset.spent = `用时 ${minutes} 分`
    if (!reduced) el.animate?.([{ filter: 'brightness(1.46)' }, { filter: 'none' }], { duration: 670 })
    this.work = setTimeout(() => {
      delete el.dataset.spent
    }, 1860)
  }
  private frame = ''
  private near = ''
  private bars = ''
  private weapon = ''
  private lastTime = 0
  private mapKey = ''
  update(g: Game, s: Stage, time: number, force = false) {
    const w = g.w,
      p = w.player
    const free = w.mode === 'creative',
      chart = currentChart(w)
    for (const [id, t] of [
      ['attack', p.cool],
      ['dodge', p.evadeCd],
    ] as const) {
      const b = document.querySelector<HTMLElement>(`[data-hit="${id}"]`)
      if (!b) continue
      const cd = t > 0.01 ? t.toFixed(1) : ''
      if (b.dataset.cd !== cd) b.dataset.cd = cd
    }
    if (!force && !this.dirty && time - this.lastTime < 115) return
    this.lastTime = time
    const reset = force || this.dirty
    document.getElementById('base')?.classList.toggle('in-combat', threat(w))
    this.dirty = false
    const tip = firstSail(w)
    const key = [
      tip?.target,
      w.ground.revision,
      w.known.length,
      Math.round(p.x * 3),
      Math.round(p.z * 3),
      Math.round(p.facing * 10),
      w.atlas.steps[chart.id],
      w.atlas.found.length,
      goal(w).id,
    ].join()
    if (key !== this.mapKey || force) {
      this.mapKey = key
      const el = document.getElementById('mini') as HTMLCanvasElement | null
      if (el) drawChart(el, w.ground, chart, w, 'mini')
    }
    const danger = document.getElementById('danger')
    if (danger) danger.style.opacity = shade(w)
    const bars = free
      ? String(explored(w, chart.id))
      : primary.map((k) => p.stats[k].toFixed(k === 'temp' ? 1 : 0)).join()
    if (reset || bars !== this.bars) {
      this.bars = bars
      drawIf(
        'stats',
        free
          ? btn('toggleWalk', `无敌 ${explored(w, chart.id)}% · 返回塑形`, 'brush', 'glass return')
          : statsHud(w),
      )
    }
    const clock = minute(w),
      zone = currentName(w)
    const wounds = free
      ? ''
      : [
          p.stats.wound >= 1 ? `外伤 ${Math.round(p.stats.wound)}` : '',
          p.stats.injury >= 1 ? `内伤 ${Math.round(p.stats.injury)}` : '',
        ]
          .filter(Boolean)
          .join('　')
    // Use one stable, actionable risk strip instead of covering the controls
    // with a second, often identical, warning in short landscape windows.
    const risk =
      riskStatus(w) || (wounds ? (p.stats.wound >= 1 ? '处理外伤 · 使用绷带' : '调养内伤 · 服用药汤') : '')
    const frame = [day(w), clock, zone, w.weather, w.forecast, w.raid, risk, wounds].join()
    if (reset || frame !== this.frame) {
      this.frame = frame
      drawIf(
        'clock',
        `<span class="climate ${w.weather === 0 && !dark(w) ? 'sunny' : ''}">${icon(w.weather || !dark(w) ? weatherIcon[w.weather] : 'moon', 27)}</span><div><b>第 ${day(w)} 天　${formatTime(clock)}</b><small>${zone} · ${weatherNames[w.weather]}</small></div>`,
      )
      const text =
        risk ||
        (free || chart.id
          ? ''
          : w.raid && !w.raidWon
            ? '营地夜袭 · 守住物资'
            : raidDay(w) && clock >= 960 && clock < 1260
              ? '今晚 21 时夜袭 · 准备围栏'
              : w.forecast >= 2
                ? `明日${weatherNames[w.forecast]} · 提前备好衣食`
                : w.weather >= 2
                  ? `明日${weatherNames[w.forecast]}`
                  : '')
      drawIf(
        'weather-note',
        text
          ? btn(
              risk && !free ? 'status' : w.raid ? 'rest' : 'map',
              wounds ? `${text}<small>${wounds}</small>` : text,
              risk || w.raid ? 'warning' : weatherIcon[w.forecast],
              `forecast${risk ? ' risky' : ''}`,
            )
          : '',
      )
    }
    const item = goal(w)
    const current = free ? 5 : w.lesson
    const deadline =
      currentTask(w)?.carry && !free && !expired(w)
        ? ` · ${Math.max(0, Math.ceil(w.atlas.carryUntil - w.clock))} 分`
        : ''
    const questKey =
      current +
      item.name +
      w.track +
      deadline +
      (tip ? tip.title + tip.action : '') +
      Number(atCamp(w)) +
      (current === 2 ? [p.bag.wood, p.bag.stone].join() : '')
    if (reset || questKey !== this.last) {
      this.last = questKey
      if (tip) {
        drawIf('quest', lessonCard(tip))
      } else if (current < 5) {
        const [label, info] = tutorials[current]
        const touch = document.documentElement.classList.contains('touch')
        let help =
          touch && current === 0
            ? '拖摇杆，或点空地。'
            : touch && current === 3
              ? '点这里，选择睡眠时长。'
              : info
        let lessonAct = ['showMove', 'travel:start-wood', 'axeHelp', 'rest', 'book'][current]
        if (current === 2) {
          const missing = supplyHint(w, { wood: 2, stone: 1 }, 3)
          help = missing?.text ?? '材料齐了，点此去制作。'
        }
        if (current === 3 && !atCamp(w)) {
          lessonAct = 'camp'
          help = '点此回营，再选择睡眠。'
        }
        if (current === 1) lessonAct = supplyHint(w, { wood: 2 }, 2)?.action ?? lessonAct
        drawIf(
          'quest',
          lessonCard(
            { stage: current + 1, title: label, text: help, action: lessonAct },
            w.passage.guide ? guideLength : 5,
          ),
        )
      } else {
        drawIf(
          'quest',
          `<button class="task glass" data-act="${item.id === 'atlas' ? 'atlas' : chart.id ? 'map' : 'book'}">${icon('flag', 18)}<strong>${item.name}${deadline}</strong>${icon('next', 14)}</button>`,
        )
      }
    }
    const stride = document.getElementById('stride')
    if (stride) {
      const wet = inWater(w),
        fast = g.runToggle || g.sprint
      const title = `${wet ? (immersion(w) < 0.55 ? '涉水' : fast ? '快游' : '游泳') : fast ? '快跑' : '步行'} ${free ? '∞' : Math.round(w.passage.stamina)}`
      if (stride.firstChild!.textContent !== title) {
        stride.firstChild!.textContent = title
        stride.setAttribute('aria-label', `${title} · 切换快慢`)
        stride.setAttribute('aria-pressed', String(fast))
        stride.style.setProperty('--air', `${String(w.passage.stamina)}%`)
        stride.classList.toggle('soaked', wet)
        stride.classList.toggle('spent', !free && w.passage.stamina < 28)
      }
    }
    const float = g.buoy ? null : nearestBuoy(w)
    const near = g.closest()
    const text = near ? interactName(w, near.id) : ''
    const context =
      g.buoy && g.path.length
        ? btn('stop', '停止前往', 'close', 'hint-chip')
        : float
          ? btn('use', `前往${charts[float.id].name}`, 'wave', 'hint-chip')
          : near && text
            ? btn('use', keycap('E') + text, 'hand', 'hint-chip', '', text)
            : g.path.length
              ? btn('stop', '停止前往', 'close', 'hint-chip')
              : atCamp(w) && w.lesson === 3
                ? btn('rest', '回营休息', 'moon', 'hint-chip')
                : ''
    if (reset || this.near !== context) {
      this.near = context
      drawIf('context', context)
    }
    const eq = weaponStats[p.weapon]
    const line =
      eq.name +
      (p.weapon === 'hand'
        ? ''
        : free
          ? ' · ∞'
          : p.weapon === 'bow' || p.weapon === 'crossbow'
            ? ` · 石箭 ${p.bag.ammo ?? 0}`
            : ` · ${p.tools[p.weapon]}`)
    if (reset || line !== this.weapon) {
      this.weapon = line
      drawIf(
        'weapon',
        btn('cycle', line + keycap('Q'), p.weapon === 'hand' ? 'hand' : p.weapon, 'weapon', '', '切换武器'),
      )
    }
    this.tags(w, s, tip)
  }
  private tags(w: World, s: Stage, tip?: Hint) {
    const tags: string[] = []
    let place: ReturnType<typeof callouts> | undefined
    const order = (m: World['enemies'][number]) => dist(w.player, m) - (m.intent === 'aim' ? 10 : 0)
    const targets = w.enemies
      .filter((e) => e.hp > 0 && dist(w.player, e) < 8.91)
      .sort((a, b) => order(a) - order(b))
    for (const e of targets) {
      if (e.hp === 0 || dist(w.player, e) > 8.9 || (e.intent === 'idle' && dist(w.player, e) > 5.3))
        continue
      const data = enemies[e.kind]
      const name = e.kind === 'warden' ? (titles[w.atlas.current] ?? data.name) : data.name
      const spot = s.project(
        e,
        e.kind === 'warden'
          ? 2.71
          : e.kind === 'puff'
            ? 2.25
            : data.height
              ? data.height + 1.37
              : data.size
                ? Math.max(1.19, data.size * 1.69)
                : 1.69,
      )
      place ??= callouts(s)
      const hint = e.intent === 'aim' ? warning(w, e).hint : ''
      const at = place({ x: spot.x, z: spot.y }, !!hint, `${name} ${e.hp} ${hint}`)
      if (!at) continue
      tags.push(
        `<div class="enemy-bar ${e.intent === 'aim' ? 'warn' : ''}" style="transform:translate(-50%,-100%) translate(${at.x}px,${at.y}px)"><span>${name} ${e.hp}${hint ? ` <em>${hint}</em>` : ''}</span><i><b style="width:${(e.hp / data.hp) * 100}%"></b></i></div>`,
      )
    }
    for (const f of activeFriends(w)) {
      if (
        f.requestAt > w.clock ||
        dist(f, w.player) > 2.12 ||
        w.lesson < 5 ||
        w.enemies.some((e) => e.intent === 'aim')
      )
        continue
      const at = s.project(f, 1.35)
      tags.push(
        `<div class="heart-bub" aria-label="${spirits[f.id].name}想被摸摸" style="left:${at.x}px;top:${at.y}px">${icon('heart', 13)}</div>`,
      )
    }
    if (tip?.target) {
      const target = w.objects.find((o) => o.id === tip.target)
      if (target && dist(w.player, target) < 9 && !threat(w)) {
        const a = s.project(target, 2.12)
        tags.push(
          `<div class="guide field-flag" style="left:${a.x}px;top:${a.y}px">${icon('flag', 18)}</div>`,
        )
      }
    } else if (w.atlas.current) {
      const task = goal(w)
      const a = s.project(task.target, 2.7)
      if (dist(task.target, w.player) < 9)
        tags.push(
          `<div class="guide field-flag" style="left:${a.x}px;top:${a.y}px">${icon('flag', 18)}</div>`,
        )
    } else if (w.mode === 'survival' && (w.lesson === 1 || (w.lesson === 2 && !w.player.bag.stone))) {
      const o = w.objects.find((o) => o.id === (w.lesson === 1 ? 'start-wood' : 'start-stone'))
      if (o?.stock) {
        const a = s.project(o, 1.154)
        tags.push(`<div class="guide" style="left:${a.x}px;top:${a.y}px">${icon('next', 21)}</div>`)
      }
    }
    showFinds(w, s, place)
    drawIf('tags', tags.join(''))
  }
}
