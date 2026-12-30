import { freshPosts } from './tideposts'
import { firstDive } from './reefs'

// The same tide profile drives world generation, encounter decisions, UI
// forecasts and physical effort. Creative worlds use the middle coastline.
export type Difficulty = 0 | 1 | 2
export const tides = [
  {
    name: '静湾',
    summary: '宽阔滩岸，野兽易退，物资消耗较慢。',
    shelf: 1.36,
    rough: 0.35,
    vigilance: 0.85,
    pace: 0.83,
    damage: 0.63,
    hunger: 0.79,
    hazard: 0.75,
    aim: 0.08,
    effort: 0.72,
  },
  {
    name: '荒野',
    summary: '按天气备粮，观察兽群的动作与攻击方向。',
    shelf: 1.19,
    rough: 0.75,
    vigilance: 1,
    pace: 1,
    damage: 1,
    hunger: 1,
    hazard: 1,
    aim: 0.34,
    effort: 1,
  },
  {
    name: '逆潮',
    summary: '乱礁与暗沟，野兽会截路。风雨中游泳更费力。',
    shelf: 1.09,
    rough: 1.24,
    vigilance: 1.13,
    pace: 1.105,
    damage: 1.18,
    hunger: 1.13,
    hazard: 1.21,
    aim: 0.7,
    effort: 1.19,
  },
] as const
export function freshPassage(level: Difficulty = 1) {
  return {
    level,
    oldShores: [] as number[],
    pinned: [] as string[],
    byWeight: false,
    guide: true,
    stamina: 100,
    wet: 0,
    strokes: 0,
    crossed: [] as number[],
    frights: [] as number[],
    diving: firstDive(),
    posts: freshPosts(),
    fairways: [] as number[],
  }
}
export type Passage = ReturnType<typeof freshPassage>
