// Compact, non-musical foley for the HTML audio backend. No external samples.
// Make the seam inside an equal-power overlap rather than cutting the loop at
// the loudest point of a wave. Each band is a resonant noise filter.
export function landscapes(rate) {
  const tau = 2 * Math.PI
  let state = 491813
  const noise = () => {
    state = (state * 16807) % 2147483647
    return state / 1073741824 - 1
  }
  const band = (f, q) => {
    const w = (tau * f) / rate,
      a = Math.sin(w) / (2 * q)
    const x = a / (1 + a),
      u = (2 * Math.cos(w)) / (1 + a),
      v = (1 - a) / (1 + a)
    let x1 = 0,
      x2 = 0,
      y1 = 0,
      y2 = 0
    return () => {
      const n = noise(),
        y = x * (n - x2) + u * y1 - v * y2
      x2 = x1
      x1 = n
      y2 = y1
      y1 = y
      return y
    }
  }
  const slow = (t, f, phi = 0) => 0.5 + 0.5 * Math.sin(tau * t * f + phi)
  const loop = (seconds, level, sample) => {
    const n = Math.round(rate * seconds),
      fade = Math.round(rate * 0.24)
    const row = new Float64Array(n + fade)
    for (let i = 0; i < row.length; i++) row[i] = sample((i - fade) / rate)
    let power = 0,
      peak = 0
    for (let j = 0; j < n; j++) {
      let v = row[j + fade]
      if (j >= n - fade) {
        const phase = ((tau / 4) * (j - n + fade)) / fade
        v = v * Math.cos(phase) + row[j - n + fade] * Math.sin(phase)
      }
      row[j] = v
      peak = Math.max(peak, Math.abs(v))
      power += v * v
    }
    const scale = Math.min(level / Math.sqrt(power / n), 0.43 / peak)
    const pcm = Buffer.alloc(n * 2)
    for (let i = 0; i < n; i++) pcm.writeInt16LE(Math.round(row[i] * scale * 32767), i * 2)
    return pcm
  }
  const wind = band(235, 1.7),
    swell = band(485, 0.69),
    foam = band(1950, 0.43)
  const surf = loop(6.24, 0.025, (t) => {
    const rush = slow(t, 0.32, -0.7) ** 2
    return wind() * 0.61 + swell() * (0.39 + 0.9 * rush) + foam() * (0.046 + 0.27 * rush ** 1.9)
  })
  const leaves = band(1500, 1.2),
    grass = band(3850, 18)
  const night = loop(6.96, 0.022, (t) => {
    const chirp = slow(t, 12.7) ** 3 * slow(t, 1.57) ** 5 * slow(t, 0.19)
    return wind() * (0.94 + slow(t, 0.37)) + swell() * 0.13 + leaves() * 0.068 + grass() * 0.43 * chirp
  })
  const spatter = band(3120, 0.58)
  let strike = 0
  const rain = loop(5.76, 0.036, (t) => {
    strike = noise() > 0.997 ? 1 : strike * 0.991
    return (
      wind() * (0.8 + slow(t, 0.21)) +
      swell() * 0.32 +
      spatter() * (0.33 + 0.44 * strike + 0.053 * slow(t, 1.03))
    )
  })
  const hollow = band(149, 5.4),
    drip = band(760, 8.3)
  const cavern = loop(6.72, 0.023, (t) => {
    const drop = [0.57, 0.79, 3.16, 5.44].reduce((s, hit) => {
      const d = t - hit
      return s + (d < 0 ? 0 : Math.exp(-d * 21) * (1 - Math.exp(-d * 195)))
    }, 0)
    return hollow() * (0.95 + slow(t, 0.41) * 0.33) + wind() * 0.27 + drip() * drop * 0.81
  })
  const pulse = loop(3.36, 0.051, (t) => {
    const one = (dt, low) =>
      dt < 0
        ? 0
        : (1 - Math.exp(-dt * 172)) *
          Math.exp(-dt * 22) *
          Math.sin(tau * (low * dt + 2.58 * (1 - Math.exp(-dt * 32))))
    const heart = [0.21, 1.03, 1.88, 2.74].reduce(
      (v, at) => v + one(t - at, 58) + 0.69 * one(t - at - 0.149, 49),
      0,
    )
    return heart + wind() * 0.31 + hollow() * 0.23
  })
  return { surf, night, rain, cavern, pulse }
}
