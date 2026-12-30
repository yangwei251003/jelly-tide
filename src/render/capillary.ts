import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three'

// A periodic, signed slope field. Use integer wind vectors so the four edges
// meet exactly. Construct once in CPU memory, never on a stroke or a frame.
// RG = two derivatives, B = height, A = light focused by converging slopes.
export function windSpectrum() {
  const n = 128
  const phases = new Float32Array(n)
  for (let i = 0; i < n; i++) phases[i] = Math.sin((i * Math.PI * 2) / n)
  const harmonics = [
    [1, 3, 0.52, 21],
    [0, 5, 0.41, 90],
    [-3, 4, 0.45, 57],
    [4, 7, 0.43, 36],
    [1, 9, 0.3, 1],
    [-4, 11, 0.31, 103],
    [6, 9, 0.3, 9],
    [-8, 3, 0.21, 82],
    [11, 12, 0.24, 40],
    [-7, 16, 0.25, 22],
    [2, 17, 0.22, 71],
    [5, 21, 0.16, 117],
    [-12, 18, 0.14, 47],
  ]
  const slopes = new Float32Array(n * n * 4)
  for (const [x, y, weight, phase] of harmonics) {
    const k = weight / Math.hypot(x, y)
    for (let j = 0, offset = 0; j < n; j++) {
      for (let i = 0, f = phase + y * j; i < n; i++, f += x, offset += 4) {
        const d = phases[(f + n / 4) & (n - 1)] * k
        const h = phases[f & (n - 1)] * k
        slopes[offset] += x * d
        slopes[offset + 1] += y * d
        slopes[offset + 2] += h
        slopes[offset + 3] += (x * x + y * y) * h
      }
    }
  }
  const map = new Uint8ClampedArray(slopes.length)
  for (let k = 0; k < map.length; k += 4) {
    map[k] = 128 + slopes[k] * 154
    map[k + 1] = 128 + slopes[k + 1] * 77
    map[k + 2] = 128 + slopes[k + 2] * 384
    map[k + 3] = 128 + slopes[k + 3] * 6.8
  }
  const field = new DataTexture(new Uint8Array(map.buffer), n, n, RGBAFormat)
  field.magFilter = LinearFilter
  field.minFilter = LinearMipmapLinearFilter
  field.wrapS = field.wrapT = RepeatWrapping
  field.generateMipmaps = true
  field.needsUpdate = true
  return field
}
