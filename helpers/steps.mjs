/** A smooth line through [time, value, still?] marks: at rest where still, else on at the speed between its neighbours. */
export function smoothLine (marks) {
  const n = marks.length
  const slope = marks.map(([t, v, still], i) => {
    if (still) return 0
    const a = marks[Math.max(0, i - 1)], b = marks[Math.min(n - 1, i + 1)]
    if (a[0] === t || b[0] === t) return b[0] === a[0] ? 0 : (b[1] - a[1]) / (b[0] - a[0])
    const s0 = (v - a[1]) / (t - a[0]), s1 = (b[1] - v) / (b[0] - t), w = (t - a[0]) / (b[0] - a[0])
    return s0 * (1 - w) + s1 * w
  })
  return t => {
    if (t <= marks[0][0]) return marks[0][1] + slope[0] * (t - marks[0][0])
    if (t >= marks[n - 1][0]) return marks[n - 1][1] + slope[n - 1] * (t - marks[n - 1][0])
    let i = 0
    while (marks[i + 1][0] < t) i++
    const [t0, v0] = marks[i], [t1, v1] = marks[i + 1], d = t1 - t0, u = (t - t0) / d
    return (2 * u ** 3 - 3 * u * u + 1) * v0 + (u ** 3 - 2 * u * u + u) * d * slope[i] + (3 * u * u - 2 * u ** 3) * v1 + (u ** 3 - u * u) * d * slope[i + 1]
  }
}
