import { expect, it } from 'vitest'
import { amount, items, vitals, type Stat } from '../../src/data/catalog'
import { charts, cacheId } from '../../src/data/charts'
import { freshPosts, posts } from '../../src/data/tideposts'
import { decode } from '../../src/game/save'
import { fileJSON } from '../../src/game/snapshots'
import { day, makeWorld, toCreative, type World } from '../../src/game/state'
import { Game } from '../../src/game/game'
import { postTime, resolvePost, postLabel } from '../../src/game/tideposts'
import { missionAt, investigate, startAt, setExploring, travel, unlocked } from '../../src/game/voyage'
import { pass } from '../../src/game/navigation'

function find(w: World) {
  const o = missionAt(w, cacheId)!
  for (let k = 0; k < 36; k++) {
    const q = { x: o.x + 1.1 * Math.cos(k * 0.2), z: o.z + 1.1 * Math.sin(k * 0.2) }
    if (!pass(w, q)) continue
    Object.assign(w.player, q)
    return
  }
  throw Error('记录点周围无落脚地')
}
function outer(id = 1) {
  const w = makeWorld('survival', 127984)
  for (let i = charts[id].from; i; i = charts[i].from) w.atlas.steps[i] = charts[i].jobs.length
  expect(travel(w, id).ok).toBe(true)
  find(w)
  expect(investigate(w, cacheId, undefined).ok).toBe(true)
  return w
}
it('每座外岛有独立抉择。逐岛检查两条分支、返访、收益与解锁边界', () => {
  expect(posts).toHaveLength(charts.length - 1)
  expect(new Set(posts.map((p) => p.name)).size).toBe(18)
  expect(new Set(posts.flatMap((p) => [p.restored, p.taken])).size).toBe(36)
  for (const [index, p] of posts.entries()) {
    const id = index + 1,
      w = outer(id)
    for (const goods of [p.cost, p.stores, p.salvage]) {
      for (const [k, n] of Object.entries(goods)) {
        expect(items[k], `${p.name} / ${k}`).toBeDefined()
        expect(n).toBeGreaterThan(0)
      }
    }
    for (const k of Object.keys(p.use)) expect(vitals[k as Stat]).toBeDefined()
    const start = w.clock,
      steps = [...w.atlas.steps]
    w.player.bag = {}
    expect(resolvePost(w, 'repair').ok).toBe(false)
    expect(w.clock).toBe(start)
    expect(postLabel(w)).toBe('待抉择')
    const dismantled = structuredClone(w)
    expect(resolvePost(dismantled, 'strip').ok, p.name).toBe(true)
    expect(dismantled.player.bag).toEqual(p.salvage)
    expect(dismantled.clock - start).toBe(7)
    expect(dismantled.passage.posts[id]).toBe(-1)
    expect(resolvePost(dismantled, 'strip').ok).toBe(false)
    expect(resolvePost(dismantled, 'repair').ok).toBe(false)
    expect(resolvePost(dismantled, 'visit').ok).toBe(false)
    expect(resolvePost(dismantled, 'reset').ok).toBe(false)
    w.player.bag = { ...p.cost }
    if (id % 2 === 0) w.passage.diving.finds = [3 * id + 1, 3 * id + 2]
    const t = postTime(w, 'repair')
    expect(t).toBe(id % 2 === 0 ? 9 : 18)
    expect(resolvePost(w, 'repair').ok, p.name).toBe(true)
    expect(w.player.bag).toEqual(p.stores)
    expect(w.clock - start).toBe(t)
    expect(w.passage.posts[id]).toBe(day(w))
    expect(postLabel(w)).toBe('今日已领')
    for (const choice of ['repair', 'strip', 'visit', 'reset'] as const)
      expect(resolvePost(w, choice).ok).toBe(false)
    w.clock += 1440
    expect(postLabel(w)).toBe('可补给')
    expect(resolvePost(w, 'visit').ok).toBe(true)
    for (const [k, n] of Object.entries(p.stores)) expect(amount(w.player.bag, k)).toBe(2 * n)
    expect(resolvePost(w, 'visit').ok).toBe(false)
    expect(w.atlas.steps).toEqual(steps)
    expect(w.clock - start).toBe(1443 + t)
  }
})
it('未读、远程、战斗、潜在救援和双击不扣错资源。游戏指令与自动存档同时生效', () => {
  const w = makeWorld('survival', 127984),
    g = new Game(w)
  const work = () => g.act({ cmd: 'post', choice: 'repair' }).ok
  expect(work()).toBe(false)
  expect(travel(w, 1).ok).toBe(true)
  const landing = { x: w.player.x, z: w.player.z }
  w.player.bag = { wood: 1 }
  find(w)
  expect(work()).toBe(false)
  expect(g.act({ cmd: 'survey', id: cacheId }).ok).toBe(true)
  Object.assign(w.player, landing)
  expect(work()).toBe(false)
  find(w)
  w.player.attack = 0.25
  expect(work()).toBe(false)
  expect(w.player.bag.wood).toBe(1)
  w.player.attack = 0
  const rescue = structuredClone(w)
  Object.assign(rescue.player.stats, { hp: 0.001, food: 0, water: 0, injury: 99 })
  expect(resolvePost(rescue, 'repair').ok).toBe(false)
  expect(rescue.passage.posts[1]).toBe(0)
  expect(rescue.player.bag.wood).toBe(1)
  g.flush()
  expect(work()).toBe(true)
  expect(work()).toBe(false)
  expect(g.flush().filter((e) => e.type === 'auto')).toHaveLength(1)
  expect(unlocked(w, 2)).toBe(false)
  const resumed = decode(fileJSON(w))
  expect(postLabel(resumed)).toBe('今日已领')
  expect(resolvePost(resumed, 'visit').ok).toBe(false)
  expect(travel(resumed, 0).ok).toBe(true)
  expect(travel(resumed, 1).ok).toBe(true)
  expect(postLabel(resumed)).toBe('今日已领')
})
it('创造能在最远外岛独立选择、复原与重读，不扣时间和材料，也不继承生存抉择', () => {
  const live = outer()
  resolvePost(live, 'strip')
  const before = fileJSON(live)
  const w = startAt(toCreative(live, '再出发'), 18)
  expect(w.passage.posts).toEqual(freshPosts())
  setExploring(w, true)
  find(w)
  expect(investigate(w, cacheId, undefined).ok).toBe(true)
  const time = w.clock,
    player = structuredClone(w.player)
  for (const choice of ['repair', 'reset', 'strip'] as const) expect(resolvePost(w, choice).ok).toBe(true)
  expect(decode(fileJSON(w)).passage.posts[18]).toBe(-1)
  expect(w.player).toEqual(player)
  expect(w.clock).toBe(time)
  expect(fileJSON(live)).toBe(before)
})
it('旧档补空表。拒收空值、越界、未来的补给日和未读遗物上的进度', () => {
  const w = outer(),
    raw = JSON.parse(fileJSON(w))
  delete raw.passage.posts
  expect(decode(JSON.stringify(raw)).passage.posts).toEqual(freshPosts())
  for (const invalid of [
    null,
    [],
    [-1, ...freshPosts()],
    ...[
      [1, 0.1],
      [1, 2],
      [2, -1],
      [0, 1],
      [1, -2],
    ].map(([i, n]) => {
      const p = freshPosts()
      p[i] = n
      return p
    }),
  ]) {
    raw.passage.posts = invalid
    expect(() => decode(JSON.stringify(raw))).toThrow()
  }
})
