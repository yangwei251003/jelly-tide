// Sample the live game model, not an approximation fitted to the plot.
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const server = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: 'error',
})
const m = async (name) => await server.ssrLoadModule(`/src/${name}.ts`)
try {
  const { makeWorld, object } = await m('game/state'),
    { Editor, baseY } = await m('game/editor'),
    { N, half } = await m('game/terrain')
  const data = []
  for (const hz of [30, 60, 120]) {
    const w = makeWorld('creative', 834),
      e = new Editor(w),
      g = w.ground,
      p = { x: 0, z: 9.6 },
      pin = object('post', 'marker', p.x, p.z)
    const k = half + (half + 16) * N
    const start = g.height[k]
    e.size = 2.75
    e.strength = 0.45
    e.setTool('raise')
    const trace = []
    const mark = (i) =>
      trace.push([i / hz, g.height[k] - start, e.bed.y[k], baseY(w, pin) - start, e.bed.velocity[k]])
    mark(0)
    e.begin(p, 0.75)
    for (let i = 1; i <= 3.2 * hz; i++) {
      e.advance(1 / hz)
      if (i === 1.2 * hz) e.end()
      mark(i)
    }
    const maxRise = Math.max(
      ...trace
        .slice(1)
        .filter((x) => x[0] <= 1.2)
        .map((row) => row[1] - trace[Math.round(row[0] * hz) - 1][1]),
    )
    const make = (from, op = Math.max) => op(...trace.filter((r) => r[0] >= from).map((r) => r[2]))
    const peak = make(0, Math.min),
      rebound = make(1.2),
      residual = Math.max(make(2.2), -make(2.2, Math.min))
    data.push({ hz, maxRise, peak, rebound, residual, commit: trace.at(-1)[1], trace })
  }
  for (const d of data) {
    const end = d.trace.at(-1)
    assert(d.peak < -0.2 && d.rebound > 0 && d.residual < 0.005 && end[2] === 0)
    assert(
      d.trace.every(
        ([s, y, z, p]) => Math.abs(y + z - p) < 0.00001 && (s < 1.2 || Math.abs(y - d.commit) < 0.0001),
      ),
    )
    assert(Math.abs(d.commit - data[0].commit) < 0.001)
  }
  const rows = ['hz,second,saved_delta,elastic_offset,marker_delta,elastic_speed']
  for (const batch of data)
    for (const row of batch.trace) rows.push([batch.hz, ...row.map((v) => v.toFixed(7))].join(','))
  const focus = data[1]
  const x = (t) => 90 + t * 288
  const path = (index, scale) =>
    focus.trace
      .map((v, j) => `${j ? 'L' : 'M'}${x(v[0]).toFixed(2)} ${scale(v[index]).toFixed(2)}`)
      .join(' ')
  const grid = (nums, scale) =>
    nums
      .map(
        (v) =>
          `<path d="M90 ${scale(v)}H1012" stroke="${v === 0 ? '#7d9e98' : '#d8ded6'}"/><text x="76" y="${scale(v) + 6}" text-anchor="end" class="num">${v}</text>`,
      )
      .join('')
  const time = Array.from({ length: 9 }, (_, i) => i * 0.4)
  const relief = (v) => 338 - 81 * v,
    dent = (v) => 551 - v * 271
  const label = (t, y, col, text) =>
    `<g transform="translate(${x(t)} ${y})"><path d="M0 0H34" stroke="${col}" stroke-width="4"/><text x="45" y="6" fill="${col}">${text}</text></g>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="807" viewBox="0 0 1080 807" role="img" aria-labelledby="t d">
<title id="t">长按抬高地面后松手，永久高度和瞬态位移</title>
<desc id="d">游戏逻辑仿真。60 Hz，1.2 秒松手，地形增高 ${focus.commit}，标桩随弹性地表运动，最后二者贴合。</desc>
<style>text{font:19px 'Microsoft YaHei','Noto Sans CJK SC',sans-serif;fill:#1c4042}.num{font:16px Consolas,monospace;fill:#4a6463}.head{font-size:30px;font-weight:700}.sec{font-size:21px;font-weight:700}.note{font-size:17px;fill:#3c6262}</style>
<rect width="1080" height="807" rx="15" fill="#faf8f0"/>
<text x="48" y="52" class="head">指尖离开后，地形保持，弹性位移逐渐归零</text>
<text x="1012" y="49" text-anchor="end" class="note">果冻屿  /  游戏逻辑仿真　60 Hz</text>
<text x="48" y="99" class="sec">高度变化　·　场景单位</text>
${label(1.8, 93, '#146c6d', '地形增量')}${label(2.5, 93, '#c56f2e', '标桩增量')}
<rect x="90" y="115" width="345.6" height="286" fill="#ede8da"/>
${grid([2.5, 2, 1.5, 1, 0.5, 0, -0.5], relief)}
<path d="${path(1, relief)}" stroke-width="4.5" fill="none" stroke="#146c6d"/>
<path d="${path(3, relief)}" stroke-width="3" fill="none" stroke="#c56f2e" stroke-dasharray="8 4"/>
<text x="110" y="146">按住抬高</text><text x="455" y="170">松手后保留 +${focus.commit.toFixed(3)}</text>
<text x="48" y="461" class="sec">弹性位移　·　接触点相对新地形</text>
<text x="1012" y="458" class="note" text-anchor="end">${focus.hz} Hz 采样　·　每秒 120 次物理积分</text>
<rect x="90" y="486" width="345.6" height="205" fill="#ede8da"/>
${grid([0.2, 0, -0.2, -0.4], dent)}
<path d="${path(2, dent)}" stroke-width="3.5" fill="none" stroke="#136c71"/>
<path d="M435.6 114V401 M435.6 486V691" stroke-width="1.8" stroke="#93603c" stroke-dasharray="6 4"/>
<text class="note" x="108" y="529">向下 ${Math.abs(focus.peak).toFixed(3)}</text>
<text class="note" x="503" y="510">回弹峰值 +${focus.rebound.toFixed(3)}</text>
<text class="note" x="737" y="609">松手 1 秒后最大残差 ${focus.residual.toFixed(4)}</text>
${time.map((t) => `<text text-anchor="middle" class="num" x="${x(t)}" y="717">${t.toFixed(1)} s</text>`).join('')}
<text x="48" y="772" class="note">种子 834　·　半径 2.75　·　强度 45%　·　压力输入 0.75　·　按住 1.2 秒　·　标桩位于笔刷中心</text>
</svg>`
  await mkdir('docs/physics', { recursive: true })
  await writeFile('docs/physics/contact.svg', svg)
  await writeFile('docs/physics/contact.csv', `${rows.join('\n')}\n`)
  console.table(
    data.map(({ hz, maxRise, peak, rebound, residual, commit }) => ({
      hz,
      maxRise,
      peak,
      rebound,
      residual,
      commit,
    })),
  )
} finally {
  await server.close()
}
