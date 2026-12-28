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
  const p = canvas.getContext('2d')!
  // Build the noise field in ordinary memory. Reading a canvas that had just
  // been resampled seven times forced the GPU to finish the whole scene.
  const map = new Float32Array(width * height).fill(134)
  const column = new Int16Array(width),
    fraction = new Float32Array(width)
  for (let level = 6; level <= 384; level *= 2) {
    const w = Math.max(3, Math.ceil((level * width) / 588))
    const h = Math.max(3, Math.ceil((level * height) / 588))
    const grain = new Uint8Array(w * h)
    for (let i = 0; i < grain.length; i++) grain[i] = Math.round(random() * 255)
    const opacity = 0.72 * (6 / level) ** 0.66
    for (let x = 0; x < width; x++) {
      const u = clamp(((x + 0.5) * w) / width - 0.5, 0, w - 1)
      column[x] = Math.min(w - 2, Math.floor(u))
      fraction[x] = smooth(0, 1, u - column[x])
    }
    for (let y = 0, i = 0; y < height; y++) {
      const v = clamp(((y + 0.5) * h) / height - 0.5, 0, h - 1)
      const row = Math.min(h - 2, Math.floor(v)),
        fy = smooth(0, 1, v - row)
      for (let x = 0; x < width; x++, i++) {
        const a = row * w + column[x],
          b = a + w
        const top = grain[a] + fraction[x] * (grain[a + 1] - grain[a])
        const bottom = grain[b] + fraction[x] * (grain[b + 1] - grain[b])
        map[i] += (top + fy * (bottom - top) - map[i]) * opacity
      }
    }
  }
  const c = p.createImageData(width, height)
  for (let y = 0; y < height; y++) {
    const curl = 0.041 * Math.sin(y / 34)
    const upper = Math.max(0, y - 8) * width,
      lower = Math.min(height - 1, y + 12) * width
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4,
        d = map[y * width + x] / 255
      const up = map[upper + Math.max(0, x - 3)] / 255
      const low = map[lower + Math.min(width - 1, x + 4)] / 255
      const density = 1 - x / width + d * 0.91 + curl - 0.46
      const alpha = smooth(0.028, 0.46, density)
      const base = clamp(206 + (d - 0.49) * 211 + (d - up) * 237 + (d - low) * 98, 114, 248)
      const cold = (255 - base) * 0.23
      c.data[i] = base - cold
      c.data[i + 1] = base + 1
      c.data[i + 2] = base + cold * 0.93
      c.data[i + 3] = alpha * 255
    }
  }
  p.putImageData(c, 0, 0)
  return canvas
}
// Keep at most two textures. Prepare at most one per idle slice while the
// sailor reads the chart, and finish synchronously on an immediate launch.
const aspect = () => clamp((1.03 * innerWidth) / (1.43 * innerHeight), 0.22, 2.65)
let queued = false
function nextBank() {
  const ratio = aspect()
  if (!cloudBanks.length || Math.abs(lastRatio - ratio) > 0.08) {
    lastRatio = ratio
    cloudBanks = []
  }
  if (cloudBanks.length < 2) cloudBanks.push(bank(cloudBanks.length ? 774 : 513, lastRatio))
}
export function prepareClouds() {
  if (queued || (cloudBanks.length === 2 && Math.abs(lastRatio - aspect()) <= 0.08)) return
  queued = true
  const step = () => {
    queued = false
    if (document.hidden || document.querySelector('.cloud-pass')) return
    nextBank()
    prepareClouds()
  }
  if (typeof requestIdleCallback === 'function') requestIdleCallback(step, { timeout: 420 })
  else window.setTimeout(step, 80)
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
    nextBank()
    nextBank()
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
