import { describe, it, expect } from 'vitest'
import { charts } from '../../src/data/charts'
import { songs, arrange, eighth } from '../../src/assets/score'
import { makeWorld } from '../../src/game/state'
import { travel } from '../../src/game/voyage'
import { provisions, firstSail, canGuide } from '../../src/game/guide'
import { Game } from '../../src/game/game'
import { decode } from '../../src/game/save'
import { fileJSON } from '../../src/game/snapshots'
import { tension } from '../../src/game/atmosphere'

describe('首航只给出路线，不限制选择', () => {
  it('按剩余目标备料，跨区与提前出海后仍指向可操作的目标', () => {
    const w = makeWorld('survival', 421944)
    const g = new Game(w)
    expect(provisions(w)).toEqual({ wood: 9, stone: 2, vine: 5 })
    expect(g.act({ cmd: 'skip' }).ok).toBe(true)
    expect(firstSail(decode(fileJSON(w)))).toBeUndefined()
    expect(g.act({ cmd: 'guide' }).ok).toBe(true)
    expect(firstSail(w)?.action).toBe('travel:start-wood')
    expect(travel(w, 1).ok).toBe(true)
    expect(firstSail(w)?.action).toBe('travel:target-0')
    w.atlas.steps[1] = 1
    expect(provisions(w)).toEqual({ wood: 1 })
    expect(w.objects.find((o) => o.id === firstSail(w)?.target)?.kind).toBe('drift')
    w.player.bag.wood = 1
    expect(firstSail(w)?.action).toBe('travel:target-1')
    w.atlas.steps[1] = 2
    expect(provisions(w)).toEqual({})
    expect(firstSail(w)?.action).toBe('travel:target-2')
    w.atlas.steps[1] = 3
    expect(canGuide(w)).toBe(false)
    expect(canGuide(makeWorld('creative', 171913))).toBe(false)
  })
  it('采空的漂流木不会困住玩家，负重满时先整理', () => {
    const w = makeWorld('survival', 423)
    w.lesson = 5
    const o = w.objects.find((o) => o.id === 'start-wood')!
    o.stock = 0
    const h = firstSail(w)
    expect(h?.target).not.toBe(o.id)
    expect(w.objects.find((o) => o.id === h?.target)?.kind).toBe('drift')
    w.player.bag.ore = 48
    expect(firstSail(w)?.action).toBe('bag')
  })
})
describe('群岛配乐与危险度', () => {
  it('每张地图独有旋律，四段昼夜编曲的音高、位置和时值有效', () => {
    expect(songs).toHaveLength(charts.length)
    expect(new Set(songs.map((s) => s.title)).size).toBe(charts.length)
    expect(new Set(songs.map((s) => s.part.join(''))).size).toBe(charts.length)
    for (const s of songs) {
      expect(s.part).toHaveLength(8)
      expect(s.part.every((bar) => bar.length === s.beat.length)).toBe(true)
      expect(s.floor).toHaveLength(8)
      let hits = 0
      for (let i = 0; i < s.beat.length * 32; i++) {
        const light = arrange(s, i, false, 0),
          dark = arrange(s, i, true, 1)
        if (light.some((n) => n.voice === 'drum')) throw new Error('休息段出现警戒鼓')
        for (const n of [...light, ...dark]) {
          if (
            !(
              n.hz > 20 &&
              n.hz < 9800 &&
              n.strength > 0 &&
              n.strength < 1 &&
              n.duration > 0 &&
              n.delay >= 0 &&
              n.delay < eighth(s) &&
              Math.abs(n.pan) <= 1
            )
          )
            throw new Error(s.title + JSON.stringify(n))
          if (n.voice === 'drum') hits++
        }
      }
      expect(hits).toBeGreaterThan(20)
    }
  })
  it('危险区与重伤加剧紧张感，营地和自由创造保持安静', () => {
    const w = makeWorld('survival', 7481)
    expect(tension(w)).toBe(0)
    Object.assign(w.player, { x: -8.73, z: -9.56 })
    const forest = tension(w)
    expect(forest).toBeGreaterThan(0.25)
    w.player.stats.hp = 9
    expect(tension(w)).toBeGreaterThan(forest)
    w.mode = 'creative'
    expect(tension(w)).toBe(0)
  })
})
