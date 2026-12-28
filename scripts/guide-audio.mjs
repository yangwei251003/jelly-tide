// Approved Web Audio exports keep the downloadable guide byte-identical between builds.
// Live playback uses the score, never these abbreviated previews.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const folder = 'guide/previews'
const manifest = `${folder}/manifest.json`
const scratch = '.local/soundcheck'
const inputFiles = [
  'scripts/soundcheck.mjs',
  'src/assets/ensemble.ts',
  'src/assets/score.ts',
  'src/core/math.ts',
]
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
const json = async (file) => JSON.parse(await readFile(file, 'utf8'))
const name = (id) => `${String(id + 1).padStart(2, '0')}.mp3`
const argumentsFor = (pcm, mp3) => [
  '-hide_banner',
  '-loglevel',
  'error',
  '-y',
  '-f',
  's16le',
  '-ar',
  '24000',
  '-ac',
  '1',
  '-i',
  pcm,
  '-map_metadata',
  '-1',
  '-af',
  'afade=t=in:st=0:d=0.025,afade=t=out:st=10.6:d=1.4',
  '-t',
  '12',
  '-c:a',
  'libmp3lame',
  '-b:a',
  '64k',
  '-threads',
  '1',
  mp3,
]

export async function previewInputs() {
  const files = await Promise.all(
    inputFiles.map(async (path) => {
      const source = (await readFile(path, 'utf8')).replaceAll('\r\n', '\n')
      return [path, sha(source)]
    }),
  )
  return sha(JSON.stringify([files, argumentsFor('input', 'output')]))
}

async function render(songs) {
  execFileSync(process.execPath, ['scripts/soundcheck.mjs'], { stdio: 'inherit', windowsHide: true })
  const report = await json(`${scratch}/themes.json`)
  assert.equal(report.length, songs.length)
  return Promise.all(
    songs.map(async ({ title }, id) => {
      assert.equal(report[id].id, id)
      assert.equal(report[id].title, title)
      const mp3 = `${scratch}/${name(id)}`
      execFileSync('ffmpeg', argumentsFor(`${scratch}/${id}.pcm`, mp3), { windowsHide: true })
      return readFile(mp3)
    }),
  )
}

export async function prepareGuideAudio(output, songs) {
  const inputSha256 = await previewInputs()
  const record = process.env.TIDE_RECORD_GUIDE === '1'
  const approved = record ? null : await json(manifest)
  const cached = approved?.inputSha256 === inputSha256
  const tracks = cached
    ? await Promise.all(songs.map((_, id) => readFile(`${folder}/${name(id)}`)))
    : await render(songs)
  const clips = tracks.map((data, id) => ({
    id,
    title: songs[id].title,
    file: name(id),
    sha256: sha(data),
    bytes: data.length,
  }))
  const next = { version: 1, inputSha256, clips }
  if (cached) assert.deepEqual(next, approved, 'Preview title, size or digest mismatch in guide/previews')
  async function save(dir) {
    await mkdir(dir, { recursive: true })
    await Promise.all(tracks.map((data, id) => writeFile(`${dir}/${name(id)}`, data)))
  }
  if (record) {
    await save(folder)
    await writeFile(manifest, `${JSON.stringify(next, null, 2)}\n`)
  }
  await save(`${output}/music`)
  console.log(
    'Guide previews',
    tracks.length,
    cached ? 'verified' : record ? 'recorded' : 're-rendered for this build',
  )
}
