// Original eight-bar statements for the expedition. Each column is one
// eighth note. Letters a..f are scale degrees above 9, '-' holds a note
// and '.' is a rest. Bass, counterline and percussion are separate voices.
const modes = {
  ionian: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  natural: [0, 2, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  flat2: [0, 1, 3, 5, 7, 8, 10],
  mix: [0, 2, 4, 5, 7, 9, 10],
  raised7: [0, 2, 3, 5, 7, 8, 11],
  open: [0, 2, 4, 7, 9],
} as const
export type Voice =
  'flute' | 'bell' | 'wood' | 'bowed' | 'zither' | 'nylon' | 'kalimba' | 'bass' | 'drum' | 'brush'
export type Song = {
  title: string
  root: number
  pulse: number
  tone: keyof typeof modes
  lead: Voice
  pluck: Voice
  floor: number[]
  part: string[]
  beat: string
  tension: number
}
function chart(
  title: string,
  root: number,
  pulse: number,
  tone: keyof typeof modes,
  lead: Voice,
  pluck: Voice,
  bass: string,
  beat: string,
  part: string,
  tension: number,
): Song {
  return {
    title,
    root,
    pulse,
    tone,
    lead,
    pluck,
    floor: bass.split(' ').map(Number),
    beat,
    part: part.split(' '),
    tension,
  }
}
export const songs: Song[] = [
  // 00. Home. Warm six-string pickup in 6/8. Rocking thirds on the return.
  chart(
    '收帆以后',
    60,
    83,
    'ionian',
    'nylon',
    'kalimba',
    '0 3 5 4 2 3 4 0',
    '0..4.2',
    '2--.45 7-42-- ..45-7 6--1-. 2.4-86 7-35-- 42-1.4 0----.',
    0.04,
  ),
  // 01. Shallow water. Off-beat glass reflections.
  chart(
    '浪尖拾白',
    58,
    96,
    'open',
    'bell',
    'nylon',
    '0 2 3 1 0 3 2 0',
    '0.21..2.',
    '..32-14- 5---.6.5 4.23..1. 2----... .13-2.43 6---54-3 2-..134- 5----...',
    0.02,
  ),
  // 02. Reeds. Three-note breath and a low hollow echo.
  chart(
    '苇隙的眼睛',
    62,
    68,
    'dorian',
    'flute',
    'wood',
    '0 0 5 3 1 5 4 0',
    '.0.224',
    '4-5.2- 1----. .2-67- 5.37-- 8-.5-3 2--.10 41-..2 0---..',
    0.39,
  ),
  // 03. Bent pines; alternate groups of three and two in seven.
  chart(
    '松针下的足迹',
    57,
    82,
    'natural',
    'wood',
    'zither',
    '0 5 3 4 0 2 6 0',
    '0..2.4.',
    '0.4.5-4 2--.1.2 35-.4-- ..21-.. 4.72-45 9---7.4 6.32-1- 0---...',
    0.49,
  ),
  // 04. Salt pools. Long, bright suspended fourths.
  chart(
    '盐田里落日两次',
    60,
    72,
    'lydian',
    'kalimba',
    'nylon',
    '0 1 2 3 4 1 4 0',
    '0..42..4',
    '4--.3-2. .1.3-56. 7---.5-4 3-.4--.. 8-7.4-5. 6.5-31-. 4---.21- 0-----..',
    0.08,
  ),
  // 05. Antiphonal calls across the pass.
  chart(
    '两侧的风',
    59,
    79,
    'mix',
    'flute',
    'zither',
    '0 6 3 2 5 3 6 0',
    '0.2.04..',
    '.74-24.. .63-1-.. 35.7--8. 4----... ..54-7-9 a--5-..3 6..13-4. 2--0--..',
    0.27,
  ),
  // 06. Wrecks. A halting low string in five.
  chart(
    '沉舱敲击',
    55,
    64,
    'flat2',
    'bowed',
    'wood',
    '0 1 0 6 3 1 4 0',
    '0.4..',
    '0--.1 2.1-- 4---. .36-2 3--5. 8721. 4-.61 0----',
    0.68,
  ),
  // 07. Atoll. A circular kalimba pattern, displaced by one eighth.
  chart(
    '珊瑚环流',
    59,
    104,
    'open',
    'kalimba',
    'bell',
    '0 1 2 3 1 4 2 0',
    '0.2.21',
    '3.15-. .415-. 25-3.2 6--4-. .1.241 4-63-4 .253-1 5--...',
    0.14,
  ),
  // 08. Ash. Long rests leave space for falling embers.
  chart(
    '微火未灭',
    56,
    61,
    'raised7',
    'zither',
    'bowed',
    '0 5 4 0 3 1 4 0',
    '0...2.4.',
    '0----.42 5-.2---- 46.7-6-. 4-----.. 35-.7--8 .5.21--. 4-26...1 0----...',
    0.74,
  ),
  // 09. Storm under a seven-beat phrase.
  chart(
    '迎着逆浪',
    58,
    110,
    'dorian',
    'bowed',
    'wood',
    '0 3 5 6 2 0 4 0',
    '0.2.04.',
    '02.4-20 .3-5.87 5-7--.4 36-8--. .29-7.4 50..42. 461-2-1 0---0..',
    0.71,
  ),
  // 10. Whale gate. A deep, incomplete call, answered by harmonics.
  chart(
    '鲸骨下的回声',
    54,
    70,
    'natural',
    'bowed',
    'bell',
    '0 3 5 4 0 6 1 0',
    '0..4..',
    '4---20 3-5--. ..72-5 1----. 7.4--0 63-.86 5--2-1 0-----',
    0.78,
  ),
  // 11. Mines. Quiet chimes ringing over a minor second.
  chart(
    '盲井',
    57,
    56,
    'flat2',
    'bell',
    'wood',
    '0 4 1 0 6 1 4 0',
    '0...2..4',
    '.1--...4 64---... 1-3.2-1. ..0---.4 .3---6-8 7-1---.. 4-.6..21 0----...',
    0.81,
  ),
  // 12. Stone forest. Double-struck sympathetic tones.
  chart(
    '折光',
    61,
    93,
    'lydian',
    'zither',
    'bell',
    '0 4 1 2 3 2 4 0',
    '0...4..2..',
    '3-43..7-65 4--.2-6-.. .15-8...61 2----4-... 35.37--53. 9---6-2-.. 4.9376--42 0-----....',
    0.36,
  ),
  // 13. Glacier rest. A wandering woodwind in three.
  chart(
    '雪线的红围巾',
    60,
    66,
    'natural',
    'flute',
    'kalimba',
    '0 5 2 3 6 3 4 0',
    '0.4..2',
    '7---.6 5-2-4. .24-68 a----. 83-6.7 5.37-2 4--..1 2-0---',
    0.26,
  ),
  // 14. Black sand. Uneven triplets on a brittle line.
  chart(
    '缆车最后一班',
    55,
    107,
    'raised7',
    'wood',
    'bowed',
    '0 4 6 5 1 0 4 0',
    '0..42.0..4',
    '0.20.4-1.2 46-.12..4. 6---.78.64 .2.5--..4. 1-.3.65.1. 2-0..46-7. 8.6-.4--12 0-4-.0-...',
    0.76,
  ),
  // 15. The high receiver. Chime against a descending low tone.
  chart(
    '失声的天台',
    56,
    60,
    'dorian',
    'bell',
    'bowed',
    '0 6 5 4 3 0 1 0',
    '0..2.4.',
    '7----.4 6--.38- ..5--2. 4-61--- 3-.5.7- 9---.20 1---42. 0----..',
    0.84,
  ),
  // 16. Tidal gardens. A low nylon answer to two short calls.
  chart(
    '雨棚下的药草',
    62,
    87,
    'mix',
    'nylon',
    'flute',
    '0 2 6 3 1 5 4 0',
    '0.2..4.2',
    '2-14..2- ..46-9-8 6.31--.. 5---.73. 1-45..8- ..75-235 4-6.1--2 0----...',
    0.03,
  ),
  // 17. The lightship. Two bells, then a lilting five-step bass.
  chart(
    '守灯航班',
    59,
    94,
    'natural',
    'kalimba',
    'zither',
    '0 6 3 5 0 2 4 0',
    '0.24.',
    '4-2.4 6-3.. 5.3.7 9---5 7-4.2 9-6.2 41-2. 0--..',
    0.42,
  ),
  // 18. A last radio transmission. Open intervals after the rain.
  chart(
    '雨停之后',
    60,
    76,
    'open',
    'flute',
    'nylon',
    '0 2 1 3 4 2 1 0',
    '0.2...21',
    '..24--.1 23.5-73. 1---.2-4 6-53--.. .45--.24 2----64. 31..25-1 0------.',
    0.12,
  ),
]
export const timbres: Record<Voice, string> = {
  bell: '玻璃琴',
  flute: '木笛',
  nylon: '尼龙弦',
  wood: '木琴',
  kalimba: '拇指琴',
  bowed: '弓弦',
  zither: '拨弦',
  bass: '低音',
  drum: '手鼓',
  brush: '沙刷',
}
export function scoreName(id: number) {
  const s = songs[id] ?? songs[0]
  return `《${s.title}》 · ${timbres[s.lead]}与${timbres[s.pluck]}`
}

export interface Note {
  voice: Voice
  hz: number
  delay: number
  duration: number
  strength: number
  pan: number
}
export const eighth = (s: Song) => 30 / s.pulse
function noteHz(s: Song, n: number, octave: number) {
  const scale = modes[s.tone]
  const cycle = Math.floor(n / scale.length)
  const midi = s.root + (octave + cycle) * 12 + scale[n - cycle * scale.length]
  return 440 * 2 ** ((midi - 69) / 12)
}
// A / answer / open space / return. Stress introduces rhythmic accents
// and a pulse an octave below the melody without changing the clock.
export function arrange(s: Song, index: number, night: boolean, tension: number) {
  const beats = s.beat.length
  const q = index % beats
  const phase = Math.floor(index / (beats * 8)) % 4
  const bar = Math.floor(index / beats) % 8
  const reply = phase === 1 || phase === 3
  const sparse = phase === 2
  const root = s.floor[bar]
  const note = s.part[bar][q]
  const beat = eighth(s)
  const chord = s.beat[q]
  const mood = (1 - tension * 0.32) * (night ? 0.786 : 1)
  const back = s.tension > 0.52
  const notes: Note[] = []
  const emit = (voice: Voice, n: number, oct: number, len: number, vol: number, pan = 0, delay = 0) => {
    notes.push({
      voice,
      hz: noteHz(s, n, oct),
      duration: beat * len,
      strength: vol,
      pan,
      delay: beat * delay,
    })
  }
  if (!q) {
    const oct = root >= 4 ? -2 : -1
    emit('bass', root, oct, beats * 1.13, 0.196)
    emit('bowed', root + 4, oct, beats * 0.946, (back ? 0.104 : 0.067) * mood, -0.225, 0.06)
    if (reply && !night) emit('bowed', root + 2, oct, beats * 0.81, 0.06, 0.3, 0.47)
  }
  if (note !== '.' && note !== '-' && (!sparse || bar % 2)) {
    let held = 1
    while (s.part[bar][q + held] === '-') held++
    const n = parseInt(note, 16)
    const lead = phase === 1 && bar >= 4 ? s.pluck : s.lead
    const floor = (back && lead === 'bowed') || (night && n >= 4) ? -1 : 0
    const length = lead === 'bowed' || lead === 'flute' ? held + 0.51 : held + 1.15
    emit(lead, n, floor, length, 0.279 * mood * (q === 0 ? 1 : 0.916), reply ? -0.171 : 0.176)
    if (phase === 3 && (held > 2 || !q)) {
      emit(s.pluck, n, -1, held + 1.28, 0.113 * mood, -0.36, 0.46)
    }
  }
  if (chord !== '.' && (!sparse || q !== 0)) {
    const key = root + Number(chord)
    const pitch = key >= 7 ? -2 : -1
    const arpeggio = phase === 2 || (reply && bar >= 4) ? s.lead : s.pluck
    emit(
      arpeggio,
      key,
      pitch,
      sparse ? 3.5 : 2.23,
      mood * (sparse ? 0.177 : q ? 0.135 : 0.079),
      q % 2 ? 0.32 : -0.34,
      q % 2 ? 0.079 : 0.04,
    )
  }
  if ((q === 0 || q === Math.floor(beats * 0.5)) && tension > 0.17) {
    emit('drum', root, -2, 1.56, tension * (q ? 0.212 : 0.329))
    if (q === 0 && tension > 0.68) emit('drum', root, -2, 1.06, tension * 0.173, 0, 0.598)
  }
  if (q % 2 === 1 && tension > 0.31) emit('brush', root, 0, 0.48, tension * 0.061, 0.27, 0.08)
  if (tension > 0.78 && (q === beats - 1 || q === 1))
    emit('wood', root + 4, -1, 1.29, tension * 0.103, -0.235)
  return notes
}
