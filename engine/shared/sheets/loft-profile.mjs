// Shared local profile math for the loft kernel and fitted glazing. No renderer dependency.

/** A point on a loft section. x is longitudinal, y up, z width; theta starts on -z. */
export function loftPoint ([x, width, height, y = 0, round = 1, taper = 0], theta) {
  const exponent = Math.max(0.12, Math.min(1, round))
  const c = Math.cos(theta), s = Math.sin(theta)
  const py = Math.sign(s) * Math.abs(s) ** exponent * Math.max(height, 0) / 2
  const pz = Math.sign(c) * Math.abs(c) ** exponent * Math.max(width, 0) / 2
  const narrow = height > 0 ? 1 - Math.max(0, Math.min(0.9, taper)) * (py / height + 0.5) : 1
  return [x, y + py, -pz * narrow]
}

/** A monotone cubic through (xs[i], ys[i]) (Fritsch–Carlson): smooth, and never beyond its neighbouring values. */
export function monotoneCubic (xs, ys) {
  const n = xs.length
  const d = []
  for (let i = 0; n - 1 > i; i += 1) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]))
  const m = new Array(n)
  m[0] = d[0]; m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2
  for (let i = 0; n - 1 > i; i += 1) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue }
    const a = m[i] / d[i]; const b = m[i + 1] / d[i]
    const r = a * a + b * b
    if (r > 9) { const t = 3 / Math.sqrt(r); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i] }
  }
  return x => {
    let i = 0
    while (i < n - 2 && x > xs[i + 1]) i++
    const hgt = xs[i + 1] - xs[i]
    const t = Math.max(0, Math.min(1, (x - xs[i]) / hgt))
    const t2 = t * t; const t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * hgt * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * hgt * m[i + 1]
  }
}
