// Render the actual instrument graph, not a substitute MIDI or sample.
// Does not read microphone input or change the device volume.
import { mkdir, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const folder = '.local/soundcheck'
await mkdir(folder, { recursive: true })
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', open: false, hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
const browser = await chromium.launch()
try {
  const p = await browser.newPage()
  await p.route('**/mix-room', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<title>Audio renderer</title>' }),
  )
  await p.goto(`${server.resolvedUrls.local[0]}mix-room`)
  const report = []
  for (let id = 0; id < 19; id++) {
    const v = await p.evaluate(async (id) => {
      const { Ensemble } = await import('/src/assets/ensemble.ts')
      const { arrange, songs, eighth } = await import('/src/assets/score.ts')
      const s = songs[id]
      const rate = 24000
      const len = s.beat.length * 8
      const seconds = eighth(s) * len
      const c = new OfflineAudioContext(1, Math.ceil((seconds + 2) * rate), rate)
      const noise = c.createBuffer(1, 3 * rate, rate),
        array = noise.getChannelData(0)
      let seed = 98212
      for (let i = 0; i < array.length; i++) {
        seed = (seed * 16807) % 2147483647
        array[i] = seed / 1073741824 - 1
      }
      const band = new Ensemble(c, noise)
      const out = c.createGain()
      out.gain.value = 0.96
      out.connect(c.destination)
      const drum = new Set()
      for (let i = 0; i < len; i++)
        for (const n of arrange(s, i, false, s.tension * 0.658)) {
          drum.add(n.voice)
          band.sound(i * eighth(s), n, out, true)
        }
      const data = (await c.startRendering()).getChannelData(0)
      let energy = 0,
        peak = 0,
        b = 0,
        gap = 0
      const bin = new Int16Array(data.length)
      for (let i = 0; i < data.length; i++) {
        const v = data[i]
        energy += v * v
        peak = Math.max(peak, Math.abs(v))
        if (i < seconds * rate) {
          b = Math.abs(v) < 0.0001 ? b + 1 : 0
          gap = Math.max(gap, b)
        }
        bin[i] = Math.max(-32767, Math.min(32767, Math.round(v * 32767)))
      }
      const bytes = new Uint8Array(bin.buffer)
      const list = []
      for (let i = 0; i < bytes.length; i += 0x4000)
        list.push(String.fromCharCode(...bytes.subarray(i, i + 0x4000)))
      return {
        id,
        title: s.title,
        seconds,
        instruments: [...drum],
        rms: Math.sqrt(energy / data.length),
        peak,
        gap: gap / rate,
        pcm: btoa(list.join('')),
      }
    }, id)
    const { pcm, ...row } = v
    await writeFile(`${folder}/${id}.pcm`, Buffer.from(pcm, 'base64'))
    console.log(id, row.title, ...[row.rms, row.peak, row.gap].map((n) => n.toFixed(4)))
    assert(row.rms > 0.005 && row.rms < 0.4 && row.peak < 0.97 && row.gap < 1.48)
    report.push(row)
  }
  assert.equal(new Set(report.map((v) => v.title)).size, 19)
  await writeFile(`${folder}/themes.json`, JSON.stringify(report, null, 2))
} finally {
  await browser.close()
  await server.close()
}
