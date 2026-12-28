import { dist, point, round3, stream, type Point } from '../core/math'
import { charts } from '../data/charts'
import { headlands } from '../data/headlands'
import { gates, home } from '../data/regions'
import { nodes, radius } from '../data/world'
import type { Placed } from './state'
import { groundY, slope, type Ground } from './terrain'

// Each surveyor's mark is an intended location. A rise in relief may move a
// plant further inland or a shell offshore. The same seed always picks the
// same safe footing, independent of the prop and weather RNG streams.
const bay: Array<[string, number, number]> = [
  ['floatBox', -7.2, 16.8],
  ['bulrush', 7, 15.8],
  ['cane', 11.3, 18.8],
  ['millet', 17.6, 16.3],
  ['limeTree', 20.5, 8.6],
  ['rhizome', 11.6, 7.5],
  ['roost', -18.7, 16.9],
  ['saltPan', -14.5, 17.8],
  ['wreckage', -17.4, 13.1],
  ['hearth', -18.4, 6.6],
  ['bulrush', -9.1, 16.1],
  ['millet', 13.6, 21.8],
  ['cane', -16.1, 15.6],
  ['floatBox', 8.5, 17.5],
  ['hive', -20, -10.1],
  ['logcap', -14, -12.3],
  ['trapper', -11.7, -16.2],
  ['hazel', -17.9, -8.5],
  ['wreckage', 18.6, -10],
  ['hearth', 9, -9.7],
  ['musselBed', -3.8, 18.7],
  ['shrimpGrass', 3.2, 18.9],
  ['tidePool', -9.7, 19.5],
  ['seaGarden', 8.2, 21],
  ['deepShoal', -3.1, 22.4],
  ['urchinBed', 19.9, 23.1],
  ['pearlBed', -19.4, 23.2],
  ['deepShoal', 23.5, 17.9],
  ['musselBed', -23.6, 11.6],
  ['shrimpGrass', -13.5, 22.2],
  ['seaGarden', 14.6, 25],
  ['tidePool', 1.4, 22.2],
]
const clusters = [
  '',
  'floatBox bulrush roost limeTree cane seaGarden musselBed shrimpGrass deepShoal',
  'bulrush millet rhizome cane hive logcap shrimpGrass seaGarden tidePool',
  'hive logcap trapper hazel cane hearth logcap musselBed deepShoal',
  'saltPan millet bulrush roost limeTree saltPan tidePool urchinBed seaGarden',
  'hazel trapper roost cane rhizome millet deepShoal musselBed pearlBed',
  'wreckage floatBox hearth wreckage roost saltPan deepShoal pearlBed tidePool',
  'saltPan floatBox roost limeTree bulrush pearlBed urchinBed shrimpGrass seaGarden deepShoal',
  'hearth trapper wreckage hazel logcap hive musselBed urchinBed',
  'roost cane millet bulrush hazel floatBox deepShoal musselBed shrimpGrass',
  'trapper roost saltPan wreckage floatBox pearlBed urchinBed tidePool deepShoal',
  'hearth wreckage trapper roost logcap saltPan urchinBed pearlBed musselBed',
  'saltPan roost bulrush limeTree floatBox pearlBed deepShoal seaGarden',
  'trapper hearth hazel logcap roost floatBox deepShoal shrimpGrass musselBed',
  'hearth saltPan wreckage cane trapper floatBox urchinBed tidePool pearlBed',
  'trapper wreckage hearth roost hazel deepShoal musselBed urchinBed',
  'rhizome hive cane millet bulrush limeTree logcap shrimpGrass tidePool seaGarden',
  'floatBox wreckage hearth saltPan roost cane pearlBed shrimpGrass deepShoal',
  'hive logcap hazel trapper rhizome wreckage roost seaGarden deepShoal pearlBed',
]
export function localFinds(id: number) {
  return id ? clusters[id].split(' ') : bay.map(([k]) => k)
}
export function populate(
  id: number,
  seed: number,
  g: Ground,
  objects: Placed[],
  enemies: Point[] = [],
  trail?: (p: Point) => number,
) {
  const rng = stream((seed ^ 0x928ee6 ^ Math.imul(id + 1, 60887)) >>> 0)
  const c = charts[id]
  const locations = id
    ? localFinds(id).map((k, n): [string, number, number] => {
        const [x, z] =
          n < 3 || nodes[k].marine
            ? headlands[id][n % 3][1]
            : c.shore[1 + ((n * 5 + id) % (c.shore.length - 1))]
        return [k, x, z]
      })
    : bay
  const spawn = id ? point(c.shore[0][0], c.shore[0][1]) : home
  for (const [i, [kind, x, z]] of locations.entries()) {
    const meta = nodes[kind],
      r = meta.radius,
      wet = !!meta.marine
    // Even at the lowest resolution the marker should sit over its own sand patch.
    for (let j = 0; j < 480; j++) {
      const reach = j < 310 ? Math.sqrt(j / 309) * (id ? (wet ? 10 : 4.5) : 6.8) : 0
      const a = rng() * Math.PI * 2
      const p = point(
        round3(j < 310 ? x + reach * Math.cos(a) : rng() * 50 - 25),
        round3(j < 310 ? z + reach * Math.sin(a) : rng() * 50 - 25),
      )
      if (Math.max(Math.abs(p.x), Math.abs(p.z)) > 26.2 || dist(spawn, p) < (id ? 2.25 : 7.75)) continue
      if (!id && ((z > 0 && p.z < 2.6) || (z < 0 && p.z > -2.7) || gates.some((a) => dist(a, p) < 2.5)))
        continue
      const y = groundY(g, p.x, p.z)
      if (wet) {
        const deep = ['pearlBed', 'urchinBed', 'deepShoal'].includes(kind)
        if (y > (deep ? -0.93 : -0.48) || y < (deep ? -1.8 : -1.16) || slope(g, p.x, p.z, 0.19).range > 0.4)
          continue
      } else if (y < 0.34 || (trail && trail(p) < 1.04) || slope(g, p.x, p.z, 0.23).range > 0.4) continue
      if (enemies.some((e) => dist(e, p) < 1.24)) continue
      if (
        objects.some(
          (o) => dist(o, p) < r + radius(o.kind) * o.scale + (o.id.startsWith('wild-') ? 1.23 : 0.56),
        )
      )
        continue
      objects.push({
        id: `wild-${i}`,
        kind,
        x: p.x,
        z: p.z,
        angle: round3(a),
        scale: round3(0.94 + rng() * 0.14),
        stock: meta.stock,
        next: 0,
        level: 1,
      })
      break
    }
  }
}
