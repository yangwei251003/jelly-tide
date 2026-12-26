import { stream, clamp, smooth } from '../core/math'
import type { Chart } from '../data/charts'
let cloudBanks: HTMLCanvasElement[] = []
let lastRatio = 0
// Use square eddies in screen space. One flat, fully opaque layer sits behind
// the turbulent edges so a late GPU upload never reveals the old land.
function bank(seed: number, ratio: number) {
  const canvas = document.createElement('canvas'),
    random = stream(seed)
  canvas.width = Math.round(588 * Math.min(1, ratio))
  canvas.height = Math.round(588 * Math.min(1, 1 / ratio))
  const { width, height } = canvas
  const p = canvas.getContext('2d', { willReadFrequently: true })!
  const noise = document.createElement('canvas'),
    brush = noise.getContext('2d')!
  p.fillStyle = '#868686'
  p.fillRect(0, 0, width, height)
  p.imageSmoothingQuality = 'high'
  for (let level = 6; level <= 384; level *= 2) {
    noise.width = Math.max(3, Math.ceil((level * width) / 588))
    noise.height = Math.max(3, Math.ceil((level * height) / 588))
    const a = brush.createImageData(noise.width, noise.height)
    for (let i = 0; i < a.data.length; i += 4) {
      const v = random() * 255
      a.data[i] = v
      a.data[i + 1] = v
      a.data[i + 2] = v
      a.data[i + 3] = 255
    }
    brush.putImageData(a, 0, 0)
    p.globalAlpha = 0.72 * (6 / level) ** 0.66
    p.drawImage(noise, 0, 0, width, height)
  }
  const c = p.getImageData(0, 0, width, height)
  const map = c.data.slice()
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4,
        d = map[i] / 255
      const up = map[(Math.max(0, y - 8) * width + Math.max(0, x - 3)) * 4] / 255
      const low = map[(Math.min(height - 1, y + 12) * width + Math.min(width - 1, x + 4)) * 4] / 255
      const density = 1 - x / width + d * 0.91 + 0.041 * Math.sin(y / 34) - 0.46
      const alpha = smooth(0.028, 0.46, density)
      const base = clamp(206 + (d - 0.49) * 211 + (d - up) * 237 + (d - low) * 98, 114, 248)
      const cold = (255 - base) * 0.23
      c.data[i] = base - cold
      c.data[i + 1] = base + 1
      c.data[i + 2] = base + cold * 0.93
      c.data[i + 3] = alpha * 255
    }
  p.putImageData(c, 0, 0)
  return canvas
}
export async function throughClouds(chart: Chart, reduced: boolean, change: () => boolean) {
  const curtain = document.createElement('div')
  curtain.className = 'cloud-pass'
  curtain.setAttribute('role', 'status')
  const caption = document.createElement('strong')
  const sector = document.createElement('small')
  sector.textContent = `第 ${String(chart.id + 1).padStart(2, '0')} 海域　·　${chart.coast}`
  caption.append(sector, chart.name)
  const fog = document.createElement('div')
  curtain.append(fog)
  if (!reduced) {
    const ratio = clamp((1.03 * innerWidth) / (1.43 * innerHeight), 0.22, 2.65)
    if (!cloudBanks.length || Math.abs(lastRatio - ratio) > 0.08) {
      lastRatio = ratio
      cloudBanks = [bank(513, ratio), bank(774, ratio)]
    }
    curtain.append(...cloudBanks)
  }
  curtain.append(caption)
  document.body.append(curtain)
  const cover = async (out: boolean) => {
    const span = reduced ? 110 : out ? 765 : 534
    const run = (el: HTMLElement, from: Keyframe, to: Keyframe) =>
      el
        .animate(out ? [to, from] : [from, to], {
          duration: span,
          fill: 'forwards',
          easing: out ? 'cubic-bezier(.38,.06,.49,.95)' : 'ease-in-out',
        })
        .finished.catch(() => {})
    await Promise.all([
      run(fog, { opacity: 0 }, { opacity: 1 }),
      ...(!reduced
        ? cloudBanks.map((a, i) => {
            const k = i ? 1 : -1
            return run(
              a,
              { transform: `translate3d(${k * 103}%, ${k * (out ? 13 : -12)}%,0) scaleX(${-k})` },
              { transform: `translate3d(0,0,0) scaleX(${-k})` },
            )
          })
        : []),
    ])
  }
  try {
    await cover(false)
    const ok = change()
    if (ok) caption.style.opacity = '1'
    await new Promise<void>((done) =>
      requestAnimationFrame(() => requestAnimationFrame(() => window.setTimeout(done, reduced ? 60 : 466))),
    )
    caption.style.opacity = '0'
    await cover(true)
  } finally {
    curtain.remove()
  }
}
