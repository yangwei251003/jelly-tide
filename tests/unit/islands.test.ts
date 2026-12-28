import { it, expect, describe } from 'vitest'
import { charts, site, goalId, cacheId } from '../../src/data/charts'
import { nodes } from '../../src/data/world'
import { dist, point } from '../../src/core/math'
import { pathTo, pass } from '../../src/game/navigation'
import { makeWorld, findBy, origin } from '../../src/game/state'
import { Game } from '../../src/game/game'
import { adjustment, Editor } from '../../src/game/editor'
import {
  travel,
  startAt,
  unlocked,
  setExploring,
  explored,
  investigate,
  permitNeeded,
} from '../../src/game/voyage'
import { generateIsland } from '../../src/game/islands'
import { decode, Shelf, validate, prefix } from '../../src/game/save'
import { advance, condition } from '../../src/game/time'
import { hazardAt } from '../../src/game/climate'

function shelf() {
  const data = new Map<string, string>()
  return {
    db: new Shelf({
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => data.set(k, v),
      removeItem: (k) => data.delete(k),
    }),
    data,
  }
}
describe('群岛远征', () => {
  it('逐岛校验路径、资源和边界，连线必须能在生成的三角面上行走', () => {
    expect(charts.length).toBe(19)
    const unique = new Set<string>()
    for (const c of charts) {
      expect(charts[c.id]).toBe(c)
      if (!c.id) continue
      expect(c.from).toBeLessThan(c.id)
      expect(c.jobs.length).toBeGreaterThanOrEqual(3)
      unique.add(JSON.stringify(c.trails.map((path) => path.map((i) => c.shore[i].slice(0, 2)))))
      for (const seed of [1, 842719, 472046, 0xffffffff]) {
        const w = Object.assign(makeWorld('survival', seed), generateIsland(seed, c.id))
        w.atlas.current = c.id
        expect(
          w.objects.filter((o) => adjustment(w, o)).map((o) => o.id),
          `${c.name} · ${seed} · 初始落点`,
        ).toEqual([])
        Object.assign(w.player, origin(w))
        expect(pass(w, w.player)).toBe(true)
        for (const k of c.sources)
          expect(
            w.objects.some((o) => o.kind === k),
            c.name + k,
          ).toBe(true)
        for (const [n] of c.danger) expect(hazardAt(w, site(c, n))).toBe(c.risk)
        for (const o of w.enemies) expect(pass(w, o), c.name + o.id).toBe(true)
        const targets = w.objects
          .filter((o) => nodes[o.kind] || o.id.startsWith('target-') || o.id === cacheId)
          .sort((a, b) => Number(!!nodes[a.kind]?.marine) - Number(!!nodes[b.kind]?.marine))
        const prev = point(w.player.x, w.player.z)
        for (const o of targets) {
          const swim = !!nodes[o.kind]?.marine || !pass(w, prev)
          const range = nodes[o.kind]?.marine ? 0.79 : 1.78
          const path = pathTo(w, o, range, prev, swim)
          if (dist(prev, o) > range) expect(path.length, c.name + o.id).toBeGreaterThan(0)
          for (const v of path) {
            for (const t of [0.25, 0.5, 0.75, 1]) {
              const p = point(prev.x + (v.x - prev.x) * t, prev.z + (v.z - prev.z) * t)
              if (!pass(w, p, w.objects, 0, swim))
                throw new Error(`${c.id} ${seed} ${o.id} 中途阻断 ${p.x} ${p.z}`)
            }
            Object.assign(prev, v)
          }
          expect(dist(o, prev)).toBeLessThanOrEqual(range + 0.001)
        }
      }
    }
    expect(unique.size).toBe(18)
  }, 120000)
  it.each([false, true])(
    '无生存档或部分解锁，首次可进每一关，独立回读 · 有档 %s',
    (existing) => {
      const { db, data } = shelf()
      if (existing) {
        const w = makeWorld('survival', 9821)
        expect(travel(w, 17).ok).toBe(false)
        expect(travel(w, 1).ok).toBe(true)
        for (const [i, j] of charts[1].jobs.entries()) {
          Object.assign(w.player, site(charts[1], j.at))
          if (i === 1) w.player.bag.wood = 1
          expect(investigate(w, goalId(i), undefined).ok).toBe(true)
        }
        expect(unlocked(w, 2)).toBe(true)
        expect(unlocked(w, 3)).toBe(false)
        expect(permitNeeded(w, 'boat')).toBe(true)
        db.write(1, w)
        db.register(w)
      }
      const before = data.get(prefix + 1),
        book = data.get(`${prefix}book`)
      for (const c of charts) {
        const w = startAt(makeWorld('creative', 99), c.id)
        expect(w.atlas.current).toBe(c.id)
        expect(w.atlas.visited).toEqual([c.id])
        expect(charts.every((z) => unlocked(w, z.id))).toBe(true)
        expect(explored(w, c.id)).toBe(0)
        if (c.id) {
          setExploring(w, true)
          Object.assign(w.player, site(c, c.jobs[0].at))
          expect(investigate(w, goalId(0), c.jobs[0].test?.answer).ok).toBe(true)
          expect(explored(w, c.id)).toBeGreaterThan(0)
        }
        db.write(3, w)
        db.register(w)
        expect(db.read(3).world!.atlas).toEqual(w.atlas)
        expect(data.get(prefix + 1)).toBe(before)
        expect(data.get(`${prefix}book`)).toBe(book)
      }
    },
    60000,
  )
  it('连续跳转、撤销与回读后，海床和笔画归属于各自的岛', () => {
    const w = startAt(makeWorld('creative', 761), 15)
    const e = new Editor(w)
    const before = w.ground.height.slice()
    e.setTool('raise')
    e.begin(origin(w))
    e.end()
    const first = w.ground.height.slice()
    expect(first).not.toEqual(before)
    for (const c of charts) {
      if (c.id === 15) continue
      expect(travel(w, c.id).ok).toBe(true)
      expect(w.editor.undo).toHaveLength(0)
      const edit = new Editor(w)
      edit.setTool('lower')
      edit.begin(origin(w))
      edit.end()
    }
    const { db } = shelf()
    db.write(4, w)
    const loaded = db.read(4).world!
    expect(travel(loaded, 15).ok).toBe(true)
    expect(loaded.ground.height).toEqual(first)
    const edit = new Editor(loaded)
    expect(edit.back().ok).toBe(true)
    expect(loaded.ground.height).toEqual(before)
    const m = loaded.atlas.maps[0]
    m.id = loaded.atlas.current
    expect(() => validate(loaded)).toThrow()
  }, 30000)
  it('无敌漫游保留每个关卡的事件、谜题与记录', () => {
    const w = makeWorld('creative', 678)
    setExploring(w, true)
    for (const c of charts.slice(1)) {
      expect(travel(w, c.id).ok).toBe(true)
      const g = new Game(w)
      for (const [i, job] of c.jobs.entries()) {
        Object.assign(w.player, site(c, job.at))
        if (job.test) {
          expect(g.act({ cmd: 'survey', id: goalId(i), answer: (job.test.answer + 1) % 3 }).ok).toBe(false)
          expect(w.atlas.steps[c.id]).toBe(i)
        }
        expect(g.act({ cmd: 'survey', id: goalId(i), answer: job.test?.answer }).ok).toBe(true)
      }
      Object.assign(w.player, findBy(w, cacheId) ? site(c, c.find[0]) : origin(w))
      expect(g.act({ cmd: 'survey', id: cacheId }).ok).toBe(true)
      expect(explored(w, c.id)).toBe(100)
      const enemy = w.enemies[0]
      w.player.x = enemy.x + 0.16
      w.player.z = enemy.z
      for (let k = 0; k < 360; k++) g.tick()
      expect(w.player.stats.hp).toBe(100)
      expect(w.player.stats.wound).toBe(0)
    }
    expect(w.atlas.found).toHaveLength(18)
    expect(w.atlas.visited).toHaveLength(19)
    expect(decode(JSON.stringify(w)).atlas.steps).toEqual(w.atlas.steps)
  }, 30000)
  it('旧版世界保留原结局条件和画笔，损坏的分岛数据不被接受', () => {
    const base = makeWorld('survival', 1098)
    base.lesson = 5
    base.gates[0] = true
    base.boat = 1
    const old = JSON.parse(JSON.stringify(base))
    delete old.atlas
    delete old.editor.exploring
    old.saveVersion = 2
    const m = decode(JSON.stringify(old))
    expect(permitNeeded(m, 'boat')).toBe(false)
    expect(m.boat).toBe(1)
    expect(m.gates[0]).toBe(true)
    expect(travel(m, 1).ok).toBe(true)
    expect(travel(m, 0).ok).toBe(true)
    validate(m)
    m.atlas.maps[0].objects = m.atlas.maps[0].objects.filter((o) => o.id !== 'landing')
    expect(() => decode(JSON.stringify(m))).toThrow()
  })
  it('环境风险与实际消耗一致，昏迷送回本岛，不瞬移到海上', () => {
    const w = makeWorld('survival', 8972)
    travel(w, 1)
    Object.assign(w.player, site(charts[1], 4))
    w.clock = 720
    const high = condition(w)
    w.clock = 1320
    expect(high.rate.water).toBeLessThan(condition(w).rate.water)
    w.player.stats.hp = 0.02
    w.player.stats.water = 0
    expect(advance(w, 4, '走动')).toBe(false)
    expect(dist(origin(w), w.player)).toBe(0)
    validate(w)
  })
})
