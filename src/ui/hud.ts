import { clamp, dist } from '../core/math'
import { type World, day, minute, formatTime, atCamp } from '../game/state'
import { vitals, weaponStats, type Stat } from '../data/catalog'
import { enemies, weatherNames, spirits } from '../data/world'
import { regionAt } from '../data/regions'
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
  ['看看潮汐手记', '打开手记，选择想要的离岛路线。'],
]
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
  return `<div id="danger" style="opacity:${shade(w)}" aria-hidden="true"></div><div class="top-stats"><div id="stats">${statsHud(w)}</div><div id="quest"></div><div id="injuries"></div></div>
  <div class="top-world"><div id="clock" class="clock glass"></div>${round('pause', 'pause', '暂停游戏')}</div>
  <button type="button" class="minimap glass" data-act="map" aria-label="查看本岛地形"><canvas id="mini" width="240" height="240"></canvas><i>N</i></button>
  <div class="belt glass">${belt.map(([a, name, ic, k]) => btn(a, name + keycap(k), ic, 'belt-item', '', name)).join('')}</div>
  <div id="context"></div>
  <div class="joystick active-zone" data-joy aria-label="虚拟摇杆"><i></i></div>
  <div class="combat-ui"><div id="weapon"></div>
   <div class="actions">
    ${round('dodge', 'dash', '闪避', 'action dodge', 'data-hit="dodge"')}
    ${round('attack', 'attack', '攻击', 'action swing', 'data-hit="attack"')}
    ${round('use', 'hand', '互动', 'action use')}
   </div>
  </div>
  <div id="weather-note"></div>`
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
    this.dirty = false
    const key = [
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
      zone = regionAt(p)
    const risk = riskStatus(w)
    const frame = [day(w), clock, zone, w.weather, w.forecast, w.raid, risk].join()
    if (reset || frame !== this.frame) {
      this.frame = frame
      drawIf(
        'clock',
        `<span class="climate ${w.weather === 0 && !dark(w) ? 'sunny' : ''}">${icon(w.weather || !dark(w) ? weatherIcon[w.weather] : 'moon', 27)}</span><div><b>第 ${day(w)} 天　${formatTime(clock)}</b><small>${currentName(w)} · ${weatherNames[w.weather]}</small></div>`,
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
              text,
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
    const questKey = current + item.name + w.track + deadline
    if (reset || questKey !== this.last) {
      this.last = questKey
      if (current < 5) {
        const [label, info] = tutorials[current]
        const touch = document.documentElement.classList.contains('touch')
        const help =
          touch && current === 0
            ? '拖动左下摇杆，或轻点空地。'
            : touch && current === 3
              ? '点这里，选择睡眠时长。'
              : info
        const lessonAct = ['showMove', 'travel:start-wood', 'axeHelp', 'rest', 'book'][current]
        drawIf(
          'quest',
          `<div class="lesson glass"><button class="learn" data-act="${lessonAct}"><b>${icon('flag', 17)} ${label} <em>${current + 1}/5</em></b><span>${help}</span></button>${btn('skip', '跳过', '', 'plain small')}</div>`,
        )
      } else {
        drawIf(
          'quest',
          `<button class="task glass" data-act="${item.id === 'atlas' ? 'atlas' : chart.id ? 'map' : 'book'}">${icon('flag', 18)}<strong>${item.name}${deadline}</strong>${icon('next', 14)}</button>`,
        )
      }
    }
    const conditions = [
      p.stats.wound >= 1 ? `外伤 ${Math.round(p.stats.wound)} · 绷带` : '',
      p.stats.injury >= 1 ? `内伤 ${Math.round(p.stats.injury)} · 药汤` : '',
      p.stats.temp < 35 ? '失温 · 回营烤火' : p.stats.temp > 38.55 ? '过热 · 前往凉处' : '',
      p.stats.water < 18 ? '口渴 · 喝水' : '',
      p.stats.food < 16 ? '饥饿 · 补充食物' : '',
    ].filter(Boolean)
    drawIf(
      'injuries',
      !free && conditions.length
        ? btn('status', conditions.slice(0, 2).join('　'), 'warning', 'injury')
        : '',
    )
    const near = g.closest()
    const text = near ? interactName(w, near.id) : ''
    const context =
      near && text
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
          : p.weapon === 'bow'
            ? ` · 石箭 ${p.bag.ammo ?? 0}`
            : ` · ${p.tools[p.weapon]}`)
    if (reset || line !== this.weapon) {
      this.weapon = line
      drawIf(
        'weapon',
        btn('cycle', line + keycap('Q'), p.weapon === 'hand' ? 'hand' : p.weapon, 'weapon', '', '切换武器'),
      )
    }
    this.tags(w, s)
  }
  private tags(w: World, s: Stage) {
    const tags: string[] = []
    for (const e of w.enemies) {
      if (e.hp === 0 || dist(w.player, e) > 8.9 || (e.intent === 'idle' && dist(w.player, e) > 5.3))
        continue
      const at = s.project(e, e.kind === 'warden' ? 2.71 : e.kind === 'puff' ? 2.25 : 1.69)
      const data = enemies[e.kind]
      tags.push(
        `<div class="enemy-bar ${e.intent === 'aim' ? 'warn' : ''}" style="transform:translate(-50%,-100%) translate(${at.x}px,${at.y}px)"><span>${data.name} ${e.hp}</span><i><b style="width:${(e.hp / data.hp) * 100}%"></b></i></div>`,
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
    if (w.atlas.current) {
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
    drawIf('tags', tags.join(''))
  }
}
