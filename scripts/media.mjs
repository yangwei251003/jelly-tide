// Optional rebuild of compact recordings for browsers without a Web Audio device.
// Use the game's own mixer in an isolated offline context. No system audio is read.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright'
import { landscapes } from './landscapes.mjs'
import { createServer } from 'vite'
const src = '.local/soundcheck',
  output = 'src/art/radio'
await mkdir(output, { recursive: true })
const old = await stat(`${src}/themes.json`).catch(() => null)
for (const file of ['scripts/soundcheck.mjs', 'src/assets/score.ts', 'src/assets/ensemble.ts']) {
  if (!old || old.mtimeMs < (await stat(file)).mtimeMs || process.env.TIDE_REPACK) {
    execFileSync(process.execPath, ['scripts/soundcheck.mjs'], { stdio: 'inherit', windowsHide: true })
    break
  }
}
const themes = JSON.parse(await readFile(`${src}/themes.json`, 'utf8'))
const hz = 24000
const records = []
async function save(name, pcm, music = false) {
  const path = `${output}/${name}.mp3`
  const samples = pcm.length / 2
  let peak = 0,
    energy = 0
  for (let i = 0; i < samples; i++) {
    const v = pcm.readInt16LE(i * 2) / 32768
    energy += v * v
    peak = Math.max(peak, Math.abs(v))
  }
  const rms = Math.sqrt(energy / samples)
  assert(peak > 0.01 && peak < 0.95 && rms > 0.001, `${name} ${peak} ${rms}`)
  execFileSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-nostdin',
      '-y',
      '-f',
      's16le',
      '-ar',
      String(hz),
      '-ac',
      '1',
      '-i',
      'pipe:0',
      '-map_metadata',
      '-1',
      '-id3v2_version',
      '0',
      '-c:a',
      'libmp3lame',
      '-b:a',
      music ? '56k' : '64k',
      '-threads',
      '1',
      path,
    ],
    { input: pcm, windowsHide: true },
  )
  const file = await readFile(path)
  const decoded = execFileSync(
    'ffmpeg',
    ['-loglevel', 'error', '-nostdin', '-i', path, '-ac', '1', '-ar', String(hz), '-f', 's16le', 'pipe:1'],
    { windowsHide: true, maxBuffer: 5000000 },
  )
  assert(Math.abs(decoded.length - pcm.length) < hz * 0.025, `${name} decode length`)
  records.push({
    name,
    seconds: samples / hz,
    peak,
    rms,
    bytes: file.length,
    sha256: createHash('sha256').update(file).digest('hex'),
  })
}
assert.equal(themes.length, 19)
for (const { id, seconds } of themes) {
  const input = await readFile(`${src}/${id}.pcm`)
  const n = Math.round(hz * seconds),
    pcm = Buffer.from(input.subarray(0, n * 2))
  // Fold reverb and decays across the loop boundary on the first downbeat.
  for (let i = n; i < input.length / 2; i++) {
    const j = (i - n) * 2
    const value = pcm.readInt16LE(j) + input.readInt16LE(i * 2)
    assert(Math.abs(value) < 32767)
    pcm.writeInt16LE(value, j)
  }
  await save(`isle-${String(id).padStart(2, '0')}`, pcm, true)
}
const server = await createServer({
  configFile: false,
  server: { open: false, host: '127.0.0.1', hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
const b = await chromium.launch()
try {
  const p = await b.newPage()
  await p.route('**/offline-mix', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<title>Offline mixer</title>' }),
  )
  await p.goto(`${server.resolvedUrls.local[0]}offline-mix`)
  const table = {
    gel: 0.52,
    'gel-small': 0.52,
    'gel-deep': 0.52,
    paddle: 0.56,
    tap: 0.52,
    bubble: 0.52,
    splash: 0.6,
    pickup: 0.52,
    make: 1.28,
    sleep: 1.66,
    guard: 0.9,
    hurt: 0.57,
    hit: 0.57,
    swing: 0.52,
    arrow: 0.52,
    chime: 1.09,
    error: 0.52,
    wake: 1.23,
    friend: 0.52,
  }
  for (const [cue, seconds] of Object.entries(table)) {
    const data = await p.evaluate(
      async ({ cue, seconds, hz }) => {
        const { Sound } = await import('/src/assets/audio.ts')
        const { defaults } = await import('/src/game/save.ts')
        const c = new OfflineAudioContext(1, Math.round(seconds * hz), hz)
        // Schedule using the same methods as live audio before starting the offline pass.
        Object.defineProperty(c, 'state', { value: 'running', configurable: true })
        const sound = new Sound({ ...defaults })
        sound.ctx = c
        sound.fx = c.createGain()
        sound.fx.connect(c.destination)
        sound.duck = c.createGain()
        sound.noise = c.createBuffer(1, 3 * hz, hz)
        const noise = sound.noise.getChannelData(0)
        let seed = 928827
        const rand = () => {
          seed = (seed * 16807) % 2147483647
          return seed / 2147483647
        }
        for (let i = 0; i < noise.length; i++) noise[i] = rand() * 2 - 1
        const random = Math.random
        Math.random = rand
        try {
          if (cue.startsWith('gel')) sound.duang(cue === 'gel' ? 1 : cue === 'gel-small' ? 0.72 : 1.34)
          else if (cue === 'paddle') sound.paddle()
          else sound.play(cue)
        } finally {
          Math.random = random
          delete c.state
        }
        const pcm = (await c.startRendering()).getChannelData(0)
        const samples = new Int16Array(pcm.length)
        for (let i = 0; i < pcm.length; i++) {
          if (Math.abs(pcm[i]) >= 1) throw Error(`clipping ${cue}`)
          samples[i] = Math.round(32767 * pcm[i])
        }
        const bytes = new Uint8Array(samples.buffer)
        let payload = ''
        for (let i = 0; i < bytes.length; i += 16384)
          payload += String.fromCharCode(...bytes.subarray(i, i + 16384))
        return btoa(payload)
      },
      { cue, seconds, hz },
    )
    await save(cue, Buffer.from(data, 'base64'))
  }
} finally {
  await b.close()
  await server.close()
}
for (const [key, pcm] of Object.entries(landscapes(hz))) await save(`air-${key}`, pcm)
assert.equal(new Set(records.map((r) => r.sha256)).size, records.length)
console.log(
  records.length,
  'recordings',
  records.reduce((n, r) => n + r.bytes, 0),
  'bytes',
)
await writeFile('docs/recordings.json', `${JSON.stringify({ hz, channels: 1, records }, null, 2)}\n`)
