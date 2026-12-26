// Create the tiny, always available version of each sheet. The source sheets remain intact.
import { execFileSync } from 'node:child_process'
import { stat } from 'node:fs/promises'
for (const [file, size] of [
  ['inventory', '278:274'],
  ['models', '384:432'],
]) {
  const output = `src/art/${file}-preview.webp`
  execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-i',
      `src/art/${file}.webp`,
      '-an',
      '-frames:v',
      '1',
      '-vf',
      `scale=${size}:flags=area,format=yuva420p,lut=a=round(val/17)*17`,
      '-c:v',
      'libwebp',
      '-quality',
      '57',
      '-compression_level',
      '4',
      '-threads',
      '1',
      output,
    ],
    { windowsHide: true },
  )
  console.log(output, (await stat(output)).size)
}
