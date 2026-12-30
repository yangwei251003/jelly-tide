import { describe, it, expect } from 'vitest'
import { dist } from '../../src/core/math'
import { tune } from '../../src/data/world'
import { makeWorld, findBy, object, toCreative, type World } from '../../src/game/state'
import { advance } from '../../src/game/time'
import { Game } from '../../src/game/game'
import { Editor, adjustment, bridgePose } from '../../src/game/editor'
import { crossings, pathTo, floorAt, findSite } from '../../src/game/navigation'
import { decode, Shelf, prefix, validate } from '../../src/game/save'
import { noop, type Event } from '../../src/game/events'
import { watch } from '../../src/game/actions'
import { friendAction } from '../../src/game/journey'

describe('坏档隔离', () => {
  it('读入 14 类损坏世界时不改变已保存的字节或自动备份', () => {
    const data = new Map<string, string>()
    const db = new Shelf({
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => data.set(k, v),
      removeItem: (k) => data.delete(k),
    })
    const healthy = makeWorld('survival', 810)
    db.write(1, healthy)
    const before = [...data]
    const corrupt: ((w: World) => void)[] = [
      (w) => {
        w.objects = w.objects.filter((o) => o.id !== 'chime2')
      },
      (w) => {
        findBy(w, 'camp-hut')!.kind = 'flowers'
      },
      (w) => {
        w.objects.at(-1)!.id = 'lock9'
      },
      (w) => {
        w.objects.at(-1)!.id = 'player'
      },
      (w) => {
        findBy(w, 'camp-fire')!.level = 4
      },
      (w) => {
        // 25.5 now lies on the eastern spit. The limit for a player centre is 27.4.
        w.player.x = 27.75
      },
      (w) => {
        w.gates = [false, true, false]
      },
      (w) => {
        w.friends[1].id = 'tuan'
      },
      (w) => {
        w.player.bag.wood = -2
      },
      (w) => {
        w.player.tools.axe = 999
      },
      (w) => {
        w.enemies = w.enemies.filter((b) => b.id !== 'guard')
      },
      (w) => {
        w.ground.height.pop()
      },
      (w) => {
        w.weather = 5
      },
      (w) => {
        w.objects.find((o) => o.id === 'start-wood')!.stock = 0
      },
    ]
    expect(corrupt.length).toBe(14)
    for (const damage of corrupt) {
      const broken = structuredClone(healthy)
      damage(broken)
      expect(() => db.putJSON(1, JSON.stringify(broken))).toThrow()
      expect([...data]).toEqual(before)
    }
    expect(db.read(1).world).toEqual(healthy)
    data.set(prefix + 1, '非法 JSON')
    expect(db.read(1).world).toEqual(healthy)
  })
  it('拒绝混合编辑和会让同一物件出现两次的历史', () => {
    const w = makeWorld('creative', 104)
    const o = w.objects[0]
    w.editor.undo.push({ label: '损坏', old: { ...o }, sea: [0, 0.5] })
    expect(() => validate(w)).toThrow(/冲突/)
    w.editor.undo[0] = { label: '重复', old: { ...o } }
    expect(() => validate(w)).toThrow(/重复/)
    w.editor.undo[0] = { label: '未知坐标', cells: [{ i: 1e9, before: 0, after: 0, soil: 2, newSoil: 1 }] }
    expect(() => validate(w)).toThrow()
  })
})
describe('两种模式共享世界', () => {
  // Report a failing coast independently so the other seeds still get checked.
  it.each(Array.from({ length: 83 }, (_, i) => i + 1))(
    '海岸种子 %i 的地标可达，初始生物或装饰无需整理',
    (seed) => {
      const s = makeWorld('survival', seed)
      const c = toCreative(s, '副本')
      const warnings = c.objects.filter((o) => adjustment(c, o)).map((o) => o.id)
      expect(warnings, `seed ${seed}`).toEqual([])
      for (const id of [
        'wreck',
        'lock0',
        'lock1',
        'lock2',
        'obelisk',
        'tower',
        'chime1',
        'chime2',
        'chime3',
      ]) {
        if (id === 'lock2') s.gates[0] = s.gates[1] = true
        if (id === 'tower') s.gates[2] = true
        const obj = findBy(s, id)!
        const path = pathTo(s, obj, tune.reach - 0.06)
        expect(path.length, `seed ${seed} > ${id}`).toBeGreaterThan(0)
        expect(dist(path.at(-1)!, obj)).toBeLessThan(tune.reach)
      }
    },
    30000,
  )
  it('复制修复过的桥，端点吻合旧路面，每座都能编辑，原生存档保持不变', () => {
    const w = makeWorld('survival', 470)
    w.gates = [true, true, true]
    w.read = true
    const original = JSON.stringify(w)
    const c = toCreative(w, '第二个家')
    const e = new Editor(c)
    expect(c.gates).toEqual([false, false, false])
    for (let i = 0; i < 3; i++) {
      const bridge = findBy(c, `span${i}`)!
      const pose = bridgePose(c, bridge)
      const [a, b] = crossings[i]
      expect(pose.fixedY + dist(a, b) * 0.5 * Math.tan(pose.pitch)).toBeCloseTo(floorAt(w, a), 3)
      expect(pose.fixedY - dist(a, b) * 0.5 * Math.tan(pose.pitch)).toBeCloseTo(floorAt(w, b), 3)
      expect(adjustment(c, bridge)).toBe('')
      e.select(bridge.id)
      expect(e.delete().ok).toBe(true)
      expect(findBy(c, bridge.id)).toBeUndefined()
      e.back()
      expect(findBy(c, bridge.id)).toEqual(bridge)
    }
    expect(decode(JSON.stringify(c))).toEqual(c)
    expect(JSON.stringify(w)).toBe(original)
  })
})
describe('结算与记录', () => {
  it('夜袭出现、守夜、离开时发送场景变更，不遗留敌人或额外损失', () => {
    const w = makeWorld('survival', 209),
      events: Event[] = []
    w.clock = 1440 + tune.warning - 1
    const send = (ev: Event) => events.push(ev)
    advance(w, tune.raidStart - tune.warning + 1, '静息', send)
    expect(events.some((ev) => ev.type === 'notice' && ev.text.includes('21 时'))).toBe(true)
    expect(events.some((ev) => ev.type === 'change' && ev.what === 'world')).toBe(true)
    expect(w.enemies.some((e) => e.raid)).toBe(true)
    const old = { ...w.player.bag }
    events.length = 0
    expect(watch(w, send).ok).toBe(true)
    expect(watch(w, send).ok).toBe(false)
    expect(w.enemies.some((e) => e.raid)).toBe(false)
    expect(events.some((ev) => ev.type === 'change' && ev.what === 'world')).toBe(true)
    expect(w.player.bag).toEqual(old)
  })
  it('岛灵心愿消耗一次，跟随、地图提示、抚摸冷却与羁绊可读回', () => {
    const w = makeWorld('survival', 528)
    const f = w.friends[0]
    w.player.bag.shell = 2
    const g = new Game(w)
    expect(friendAction(w, f, 'help', noop).ok).toBe(true)
    expect(friendAction(w, f, 'help', noop).ok).toBe(false)
    expect(w.player.bag.shell).toBe(1)
    expect(w.follower).toBe('tuan')
    expect(friendAction(w, f, 'pet', noop).ok).toBe(true)
    expect(friendAction(w, f, 'pet', noop).ok).toBe(false)
    g.direction = { x: -1, z: 0 }
    for (let i = 0; i < 85; i++) g.tick()
    expect(dist(f, w.player)).toBeLessThan(2)
    expect(f.x).toBeLessThan(0)
    expect(w.journal.some((l) => l.text.includes('已记在地图'))).toBe(true)
    expect(decode(JSON.stringify(w))).toEqual(w)
  })
  it('短暂的寒潮、脱水、奔跑和静止都有带原因的独立记录', () => {
    const w = makeWorld('survival', 16)
    w.weather = 2
    w.player.stats.water = 2
    w.player.stats.temp = 32.2
    advance(w, 3, '奔跑')
    expect(w.journal[0].text).toMatch(/奔跑.*寒潮.*失温.*3 分钟.*内伤.*时/)
    advance(w, 1, '静息')
    expect(w.journal[0].text).toContain('静息')
    expect(w.journal[1].text).toContain('脱水伤身')
  })
})

it('海岸烈日会在持续暴晒后伤身，回到阴凉处能停止累积', () => {
  const w = makeWorld('survival', 44)
  w.clock = 697
  w.player.x = -12
  w.player.z = 9
  advance(w, 30, '静息')
  expect(w.player.stats.injury).toBe(0)
  advance(w, 110, '静息')
  expect(w.player.stats.injury).toBeGreaterThan(0)
  expect(w.player.stats.temp).toBeGreaterThan(tune.hot)
  expect(w.journal.some((l) => l.text.includes('过热'))).toBe(true)
  w.player.x = 12
  advance(w, 60, '静息')
  expect(w.player.stats.temp).toBeLessThan(tune.hot)
  const harm = w.player.stats.injury
  advance(w, 40, '静息')
  expect(w.player.stats.injury).toBe(harm)
})
it('密集布局仍保留通往各设施、登船点和桥头的正常路线', () => {
  const w = makeWorld('survival', 842719)
  const additions = [
    'bed',
    'chest',
    'planter',
    'dewpot',
    'slip',
    'fence',
    'fence',
    'fence',
    'bed',
    'fire',
    'bench',
    'chest',
    'fence',
    'dewpot',
    'fence',
    'fence',
  ]
  for (const kind of additions) {
    const p = findSite(w, kind)
    expect(p).toBeTruthy()
    w.objects.push(object(kind, `b${w.serial++}`, p!.x, p!.z))
  }
  for (const o of w.objects.filter(
    (o) => /^b\d+$/.test(o.id) || ['wreck', 'lock0', 'lock1', 'camp-hut', 'camp-bench'].includes(o.id),
  )) {
    if (dist(o, w.player) > tune.reach)
      expect(pathTo(w, o, tune.reach - 0.06).length, o.id).toBeGreaterThan(0)
  }
})
