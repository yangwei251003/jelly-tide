import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { decode, migrate, validate } from '../../src/game/save'
import { retrieve, expand, fileJSON } from '../../src/game/snapshots'
import { localFinds } from '../../src/game/foraging'
import { travel } from '../../src/game/voyage'
import { chartTerrain } from '../../src/game/islands'
import type { World } from '../../src/game/state'

const load = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, 'utf8'))
const seed = load('shores')
const first = load('legacy')
const stored = (data: Record<string, string>, id: string) => {
  const raw = retrieve({ getItem: (k) => data[k], setItem: () => {}, removeItem: () => {} }, id, data[id])
  const old = JSON.parse(raw)
  expand(old)
  return old as World
}
const home = (w: World) => (w.atlas.current ? w.atlas.maps.find((m) => !m.id)! : w)

for (const [name, raw] of Object.entries({
  '1.0 生存': stored(first, 'jelly.tide.v2.1'),
  '1.0 创造': stored(first, 'jelly.tide.v2.4'),
  '2.0 生存': stored(seed, 'survival'),
  '2.0 创造': stored(seed, 'creative'),
})) {
  it(`${name} · 旧海岸、背包与天气保留，补给只追加到生存母岛一次`, () => {
    const w = decode(JSON.stringify(raw))
    const before = migrate(structuredClone(raw))
    expect(w.ground).toEqual(before.ground)
    expect(w.player).toEqual(before.player)
    expect(w.weather).toBe(before.weather)
    expect(w.editor).toEqual(before.editor)
    expect(w.atlas.visited).toEqual(before.atlas.visited)
    expect(home(w).objects.slice(0, home(before).objects.length)).toEqual(home(before).objects)
    if (w.mode === 'creative') expect(home(w).objects).toEqual(home(before).objects)
    else {
      const plants = new Set(
        home(w)
          .objects.filter((o) => o.id.startsWith('wild-'))
          .map((o) => o.kind),
      )
      expect(plants).toEqual(new Set(localFinds(0)))
    }
    expect(decode(fileJSON(w))).toEqual(w)
    if (!w.atlas.maps.length) return
    for (const remembered of before.atlas.maps) {
      expect(travel(w, remembered.id).ok).toBe(true)
      expect(w.ground).toEqual(remembered.ground ?? chartTerrain(w.seed, remembered.id, null))
      expect(w.editor.undo).toEqual(remembered.undo)
      validate(w)
    }
    expect(travel(w, before.atlas.current).ok).toBe(true)
    expect(w.ground).toEqual(before.ground)
  })
}
it('旧版生存在外岛存档，驻留营地保留全部物件并获得新资源', () => {
  const w = migrate(stored(seed, 'survival'))
  expect(travel(w, 1).ok).toBe(true)
  const old = structuredClone(w) as Partial<World>
  delete old.passage
  old.saveVersion = 3
  const v = decode(JSON.stringify(old))
  expect(v.atlas.current).toBe(1)
  expect(v.objects).toEqual(w.objects)
  expect(travel(v, 0).ok).toBe(true)
  expect(v.objects.slice(0, home(w).objects.length)).toEqual(home(w).objects)
  expect(v.objects.length).toBeGreaterThan(home(w).objects.length)
  expect(decode(fileJSON(v))).toEqual(v)
})
