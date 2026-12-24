// ground.mjs: the snow the village stands in. One skin: fine in the square, where feet, hooves, wheels and runners have
// pressed it, coarse on the hills. `HOUSES` keep it level under them and it drifts up against their walls.
import { skin, bumps, ease, mix, max, min, hypot, abs, exp, sin, cos, D, luck, SNOW, atan2 } from './tools.mjs'
import { pressed } from './way.mjs'

export function snowGround ({ houses, walks, wheels = [], bare = [] }) {
  // ---- what presses it, laid on a fine grid first -------------------------------------------------------------------
  const CELL = 0.07, HALF = 14, N = Math.round(HALF * 2 / CELL), press = new Float32Array((N + 1) ** 2), heap = new Float32Array((N + 1) ** 2)
  const stamp = (x, z, reach, how) => {
    const a = [x, z].map(v => Math.floor((v - reach + HALF) / CELL)), b = [x, z].map(v => Math.ceil((v + reach + HALF) / CELL))
    for (let j = max(0, a[1]); j <= min(N, b[1]); j++) for (let i = max(0, a[0]); i <= min(N, b[0]); i++) { const k = j * (N + 1) + i, v = how(i * CELL - HALF - x, j * CELL - HALF - z); if (v < 0) press[k] = min(press[k], v); else heap[k] = max(heap[k], v) }
  }
  const line = (points, side, half, deep) => { // a groove `side` metres beside a way, with a little heap along it
    for (let i = 1; i < points.length; i++) { const [ax, az, p = 1] = points[i - 1], [bx, bz] = points[i], l = hypot(bx - ax, bz - az) || 1, n = Math.ceil(l / 0.045)
      for (let k = 0; k < n; k++) { const t = k / n, x = mix(ax, bx, t) - (bz - az) / l * side, z = mix(az, bz, t) + (bx - ax) / l * side; stamp(x, z, half * 2.6, (dx, dz) => { const d = hypot(dx, dz) / half; return p * (d < 1 ? -deep * (1 - d ** 4) : 0.02 * exp(-((d - 1.5) ** 2) * 6)) }) } }
  }
  const foot = (x, z, turn, long, wide, deep) => { const c = cos(turn), s = sin(turn); stamp(x, z, long * 1.4, (dx, dz) => { const a = (dx * c + dz * s) / long, b = (dz * c - dx * s) / (wide * (1 + 0.25 * a)), d = hypot(a, b); return d < 1 ? -deep * (1 - d ** 6) : 0.014 * exp(-((d - 1.35) ** 2) * 14) }) }
  const steps = (points, { stride = 0.62, apart = 0.11, long = 0.15, wide = 0.06, deep = 0.07, seed = 1 }) => {
    let left = 0, n = 0
    for (let i = 1; i < points.length; i++) { const [ax, az] = points[i - 1], [bx, bz] = points[i], l = hypot(bx - ax, bz - az), turn = atan2(bz - az, bx - ax)
      for (let s = left; s < l; s += stride, n++) { const side = (n % 2 ? 1 : -1) * apart, j = (luck(n, seed) - 0.5) * 0.09; foot(mix(ax, bx, s / l) - sin(turn) * (side + j), mix(az, bz, s / l) + cos(turn) * (side + j), turn + j * 2 + (n % 2 ? 0.12 : -0.12), long, wide, deep); left = s + stride - l } }
  }
  for (const side of [-0.52, 0.52]) line(pressed, side, 0.05, 0.075)
  for (const side of [-0.42, 0.42]) steps(pressed.map(([x, z]) => [x, z]), { stride: 0.46, apart: 0.13, long: 0.075, wide: 0.06, deep: 0.06, seed: side * 10 })
  for (const w of wheels) for (const side of w.sides) line(w.points, side, w.half, w.deep)
  walks.forEach((w, i) => steps(w.points, { seed: i + 3, ...(w.child ? { stride: 0.4, long: 0.11, wide: 0.048, apart: 0.08 } : {}) }))

  for (let k = 0; k < press.length; k++) if (!press[k]) press[k] = heap[k]
  const pressAt = (x, z) => { const i = Math.round((x + HALF) / CELL), j = Math.round((z + HALF) / CELL); return i < 0 || j < 0 || i > N || j > N ? 0 : press[j * (N + 1) + i] }
  // ---- the lie of the land ------------------------------------------------------------------------------------------
  const wallNear = (x, z) => { let least = 9; for (const h of houses) { const c = cos(h.turn * D), s = sin(h.turn * D), dx = x - h.at[0], dz = z - h.at[2], a = abs(dx * c - dz * s) - h.w / 2, b = abs(dx * s + dz * c) - h.d / 2; least = min(least, hypot(max(a, 0), max(b, 0)) + min(0, max(a, b))) } return least }
  const land = (x, z) => {
    const far = hypot(x, z), hill = ease(24, 95, far) * (5.5 + 4 * bumps(x / 34 + 3, z / 34) + 2 * bumps(x / 13, z / 13 + 7)) + ease(60, 170, far) * (13 + 9 * bumps(x / 60 + 1, z / 60 + 4))
    return hill + 0.05 * bumps(x / 2.6, z / 2.6) + 0.018 * bumps(x / 0.7, z / 0.7 + 3) - 0.03
  }
  const height = (x, z) => { const near = wallNear(x, z); let open = 1; for (const [bx, bz, r] of bare) open = min(open, ease(r * 0.6, r * 1.3, hypot(x - bx, z - bz))); return land(x, z) + (near < 1.4 ? 0.2 * open * exp(-max(0, near) / 0.35) * (0.7 + 0.5 * bumps(x * 1.1, z * 1.1)) : 0) }

  const ground = skin(), rows = []
  for (let j = 0; j <= N; j++) rows.push(Array.from({ length: N + 1 }, (_, i) => { const x = i * CELL - HALF, z = j * CELL - HALF; return [x, height(x, z) + press[j * (N + 1) + i], z] }))
  const half = N >> 1, near = skin().add(rows.slice(half - 1), { flip: true, pad: [1, 0] })
  ground.add(rows.slice(0, half + 2), { flip: true, pad: [0, 1] })
  // Round it, rings that widen: square at first, to meet it.
  const rings = 46, round = 220, outer = []
  for (let k = 0; k <= rings; k++) { const t = k / rings, r = HALF * (1 + 13 * t ** 2.4); outer.push(Array.from({ length: round + 1 }, (_, i) => { const a = i / round * 2 * Math.PI, c = cos(a), s = sin(a), square = 1 / max(abs(c), abs(s)), q = mix(square, 1.15, ease(0, 0.5, t)), x = c * r * q, z = s * r * q; return [x, height(x, z) + pressAt(x, z) * 0 - (k ? 0 : 0.03), z] })) }
  ground.add(outer, { closed: true })
  return { parts: [ground.part('Snow ground', SNOW), near.part('Snow ground near', SNOW)], height: (x, z) => height(x, z), top: (x, z) => height(x, z) + pressAt(x, z) }
}
