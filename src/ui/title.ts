// Letter forms are drawn on a 100-unit grid, with two icing outlines and a gel core.
const letters = [
  'M22 13 Q21 8 29 8H73Q79 8 79 14V42Q79 47 73 47H27Q22 47 22 42ZM24 27H77M50 10V94M9 61H91M40 63Q28 78 9 84M61 63Q74 78 92 83',
  'M11 16 24 25M10 81 25 54M36 23H91M61 7 36 54H90M67 38V84Q67 96 52 91M42 69 31 82M82 69 93 81',
  'M8 38V76L37 72V36M23 13V73M55 18H93M56 9 49 48H90Q90 68 85 85Q83 96 67 91M45 68H70',
]
const positions = [
  'translate(20 46) rotate(-7 50 50)',
  'translate(123 31) rotate(3 50 50)',
  'translate(229 45) rotate(7 50 50)',
]
const layer = (colour: string, width: number, y: number) =>
  `<g stroke-width="${width}" transform="translate(0 ${y})">${letters.map((path, i) => `<path d="${path}" stroke="${colour || (i === 1 ? 'url(#coral-logo)' : 'url(#mint-logo)')}" transform="${positions[i]}"/>`).join('')}</g>`
export function titleLogo() {
  return `<svg class="logo" role="img" aria-label="果冻屿 · 潮汐手记" viewBox="0 0 350 221">
  <defs>
    <linearGradient id="mint-logo" x1="0" y1="0" x2="0.16" y2="1"><stop stop-color="#63edd8"/><stop offset=".48" stop-color="#26d4be"/><stop offset="1" stop-color="#00afa8"/></linearGradient>
    <linearGradient id="coral-logo" x1="0" y1="0" x2=".12" y2="1"><stop stop-color="#ffbe78"/><stop offset="1" stop-color="#fa746b"/></linearGradient>
  </defs>
  <g stroke-linecap="round" stroke-linejoin="round" fill="none">
    ${layer('#217d91', 29, 6)}${layer('#247c94', 29, 1)}${layer('#fffdf1', 25.5, 1)}
    ${layer('#fdf6d8', 16, 2)}${layer('', 13, 0)}
    <path stroke="#fff" stroke-width="3.1" opacity=".91" d="m40 60 2-5 18-2M138 46l5 4m18 0h10m80 12 1-5M287 60l12 1"/>
    <path d="M72 46Q49 36 49 22q22-5 29 21M78 43Q78 22 101 18Q110 36 78 43Z" fill="#98e95b" stroke="#fffdf1" stroke-width="4"/>
    <path d="M302 26q1.5-8 7-1l6 9 12 1q7 1 1 7l-9 7 1 11q1 7-6 4l-10-7-12 4q-8 2-4-6l3-10-7-10q-4-6 3-6l12 2Z" stroke="#fffdf1" fill="#ffc844" stroke-width="4"/>
    <path d="m296 36 6 .6 3-5" stroke="white" stroke-width="3"/>
    <path d="M28 38q-13-2-12-14 13 0 12 14Zm96-11q-9-11-3-16 10 6 3 16Zm116 1q3-16 15-16 2 15-15 16Z" stroke="#fff" stroke-width="3" fill="#59dcea"/>
    <path d="M58 171 Q175 146 292 171l-12 19 5 18q-110-20-220 0l5-18Z" fill="#167d91" stroke="#167d91" stroke-width="5"/>
    <path d="M58 168 Q175 143 292 168l-12 19 5 18q-110-20-220 0l5-18Z" fill="#fff9db" stroke="#fffefa" stroke-width="4"/>
    <path d="M75 174q101-20 200 0M80 197q95-16 190 0" stroke="#f6c586" stroke-width="1.8" stroke-dasharray="3 4"/>
    <path d="M102 185q-7-6-12 0m158-1q7-6 12 0" stroke="#f59465" stroke-width="3"/>
  </g>
  <g fill="#12697b" stroke="#12697b" stroke-width=".67" text-anchor="middle" font-size="21.5" font-weight="900">
   <text x="126" y="188" transform="rotate(-6 126 184)">潮</text>
   <text x="159" y="186" transform="rotate(-2 159 184)">汐</text>
   <text x="191" y="186" transform="rotate(2 191 184)">手</text>
   <text x="224" y="188" transform="rotate(6 224 184)">记</text>
  </g></svg>`
}
export function bubbles() {
  return `<div class="foam-veil" aria-hidden="true">${[
    [4, 75, 33],
    [39, 17, 35],
    [92, 76, 50],
    [7, 13, 66],
    [34, 85, 21],
    [31, 89, 44],
    [11, 70, 13],
    [90, 24, 23],
    [44, 72, 18],
    [96, 68, 21],
    [40, 21, 12],
    [5, 20, 14],
  ]
    .map(
      ([x, y, s], i) => `<i style="left:${x}%;top:${y}%;--dot:${s}px;animation-delay:-${i * 1.37}s"></i>`,
    )
    .join('')}
  ${[
    [3, 55, 18],
    [43, 27, 23],
    [92, 64, 14],
    [86, 81, 26],
    [11, 88, 21],
    [51, 16, 15],
    [38, 79, 12],
    [31, 17, 14],
    [78, 14, 21],
    [13, 14, 11],
  ]
    .map(
      ([x, y, s], i) => `<b style="left:${x}%;top:${y}%;--dot:${s}px;animation-delay:-${i * 0.57}s"></b>`,
    )
    .join('')}</div>`
}
