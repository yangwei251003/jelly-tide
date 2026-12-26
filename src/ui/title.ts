// The three cut-stroke forms share one worn-ink mask.
const strokes = [
  'M10 4 23 8 75 6 81 2 90 9 86 14 82 47 73 48 73 43 24 45 24 49 15 51ZM22 13 22 24 44 23 44 12ZM55 12 55 23 75 22 76 11ZM23 29 24 40 44 39 44 28ZM55 28 55 39 74 38 74 27Z M4 56 42 54 42 47 55 46 55 54 80 53 87 46 97 57 61 58Q74 73 100 77L89 89Q66 79 55 61L55 95 43 98 44 66Q31 82 2 93L0 89Q23 77 34 59L6 62Z',
  'M4 9Q27 13 22 24L17 27 2 12Z M1 62 11 64 29 33 32 35 19 72 20 90 11 94 6 74Z M26 20 51 18 57 1 71 4 62 18 81 16 88 9 98 20 59 23 39 52 58 51 58 31 71 34 68 50 82 49 88 42 99 53 68 55 68 84Q68 96 51 98Q51 92 37 86L37 83 55 84 58 82 58 55 36 57 30 62 23 52 29 49 48 24 28 26Z M42 61 53 67Q44 78 23 87L21 84Q36 72 42 61ZM74 62Q101 72 96 83L91 86 86 83Q81 70 72 65Z',
  'M2 30 13 34 12 70 17 69 17 10 29 14 26 18 26 68 32 66 32 32 43 35 40 40 39 77 31 80 31 72 9 80 5 84 0 75 3 71ZM50 10 62 14 79 13 87 7 96 18 89 22 84 36 75 38 78 18 60 19 56 47 81 45 87 39 98 47 94 52Q91 91 83 94L70 98Q70 91 54 86L54 82 76 84Q81 77 83 50L54 52 49 57 42 51 46 46ZM43 66 63 64 69 58 78 68 44 71Z',
]
export function titleLogo() {
  return `<svg class="logo" viewBox="0 0 353 112" role="img" aria-label="果冻屿">
 <defs>
  <pattern id="salt" width="31" height="37" patternUnits="userSpaceOnUse">
   <path d="M3 2l11 1-9 .5M20 17l7-1-3 1M12 28l14-1-5 1M1 19l6 1-5-.2" fill="#101010"/>
   <path d="M7 8h1v1H7zM17 4h.7v2h-.7zM28 20h2v.7h-2zM8 34h1v1H8z" fill="#111"/>
  </pattern>
  <mask id="press"><path fill="white" d="M0 0H355V111H0z"/><path fill="url(#salt)" d="M0 0H355V111H0z"/></mask>
  <linearGradient id="ink" x1="0" x2=".1" y1="0" y2="1"><stop stop-color="#fff9df"/><stop offset="1" stop-color="#dbd4b9"/></linearGradient>
 </defs>
 <g mask="url(#press)" fill="url(#ink)" fill-rule="evenodd" transform="translate(10 6) skewX(-5)">
  ${strokes.map((d, i) => `<path transform="translate(${111 * i} ${[1, 4, 0][i]})" d="${d}"/>`).join('')}
 </g>
 <g transform="translate(329 61) rotate(5)"><path fill="#bf4b2b" d="M0 0h21v38H0z"/><path stroke="#ffe3b2" d="M3 3h15v32H3ZM5 7h11M8 7v9m5-9v9M6 11h9M5 22h11M5 27l5-8 5 8M6 29h9" fill="none"/></g>
 </svg>`
}
export function rose() {
  const marks = Array.from(
    { length: 48 },
    (_, i) => `<path transform="rotate(${i * 7.5})" d="M0 -91v${i % 6 ? 3 : 9}"/>`,
  ).join('')
  return `<svg class="tide-rose" viewBox="-100 -100 200 200" aria-hidden="true" fill="none" stroke="currentColor"><circle r="94"/><circle r="78"/><circle r="47" stroke-dasharray="1 4"/>${marks}${Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${i * 45}) scale(${i % 2 ? 0.76 : 1})"><path d="M-8-9 0-89 8-9ZM0-89V-9"/></g>`).join('')}<circle r="9"/></svg>`
}
