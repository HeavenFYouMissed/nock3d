// hands.mjs: what a hand is, how it closes round something, and where a body can be touched.
// Lengths are shares of a person's height. Along a hand: `way` from the wrist to the fingertips, `n` out of the palm,
// and `up` towards the thumb. A turn is a quaternion [x, y, z, w].
const { PI, sin, cos, hypot, min, max, abs, sqrt, acos } = Math
const D = PI / 180
const clamp = (x, a = 0, b = 1) => min(b, max(a, x))
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k)
const sub = (a, b) => add(a, b, -1)
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0)
const unit = a => { const l = hypot(...a) || 1; return a.map(v => v / l) }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const mix = (a, b, t) => a + (b - a) * t

export const about = (axis, degrees) => { const s = sin(degrees * D / 2); return [...unit(axis).map(v => v * s), cos(degrees * D / 2)] }
export const times = ([a, b, c, d], [e, f, g, h]) => [d * e + a * h + b * g - c * f, d * f - a * g + b * h + c * e, d * g + a * f - b * e + c * h, d * h - a * e - b * f - c * g]
export const turned = (v, q) => { const t = cross(q, v).map(x => 2 * x); return add(add(v, t, q[3]), cross(q, t)) }
export const euler = (yaw, pitch, roll) => times(times(about([0, 1, 0], yaw), about([0, 0, 1], pitch)), about([1, 0, 0], roll))
/** The short way from one turn to another. */
export function between (a, b, t) {
  let d = dot(a, b)
  if (d < 0) { b = b.map(v => -v); d = -d }
  if (d > 0.9995) return unit(a.map((v, i) => mix(v, b[i], t)))
  const angle = acos(d), s = sin(angle)
  return a.map((v, i) => (v * sin((1 - t) * angle) + b[i] * sin(t * angle)) / s)
}
/** The turn whose x, y and z go to three given directions. */
function frame (x, y, z) {
  const m = [x[0], y[1], z[2]], sum = m[0] + m[1] + m[2]
  if (sum > 0) { const s = sqrt(sum + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4] }
  if (m[0] > m[1] && m[0] > m[2]) { const s = sqrt(1 + m[0] - m[1] - m[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s] }
  if (m[1] > m[2]) { const s = sqrt(1 + m[1] - m[0] - m[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s] }
  const s = sqrt(1 + m[2] - m[0] - m[1]) * 2
  return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]
}
/** The right hand (side 1) or the left (-1), its fingers along `way`, its palm to `palm`. */
export function handTurn (way, palm, side) {
  const x = unit(way), z = unit(add(palm, x, -dot(palm, x))).map(v => -side * v)
  return frame(x, cross(z, x), z)
}
/** The turn that lays x along a direction. */
export function along (way) {
  const x = unit(way), y = unit(abs(x[1]) < 0.95 ? add([0, 1, 0], x, -x[1]) : add([1, 0, 0], x, -x[0]))
  return frame(x, y, cross(x, y))
}

// ---- fingers --------------------------------------------------------------------------------------------------------
/** The skin of the palm lies `palm` from the line of the bones; the knuckles are `knuckle` from the wrist. */
export const HAND = {
  palm: 0.0152, knuckle: 0.046, first: 0.0215, last: 0.0215, finger: 0.0076, tip: 0.0068, rows: [-0.0195, -0.0068, 0.0062, 0.0185],
  thumb: [0.017, 0.003, 0.017], thumbLong: 0.03, thumbThick: 0.0085
}
const toLine = (p, a, b) => { const d = sub(b, a), t = clamp(dot(sub(p, a), d) / dot(d, d)); return hypot(...sub(p, add(a, d, t))) }

const closings = new Map()
/** How far the two joints bend for a finger to lie on a round thing of this radius, whose middle is `on` along the palm. */
export function closing (radius, on = clamp(0.026 + radius, 0.036, 0.062)) {
  const key = radius.toFixed(5) + ' ' + on.toFixed(5)
  if (closings.has(key)) return closings.get(key)
  const { palm, knuckle, first, last, finger, tip } = HAND, middle = [on, palm + radius], root = [knuckle, 0]
  const from = (p, angle, long) => add(p, [cos(angle * D), sin(angle * D)], long)
  const free = (a, b, thick) => toLine(middle, a, b) >= radius + thick
  let one = 0
  while (one < 88 && free(root, from(root, one + 0.5, first), finger)) one += 0.5
  const joint = from(root, one, first)
  let two = -one // straight on along the palm, then in
  while (two < 100 && free(joint, from(joint, one + two + 0.5, last), tip) && from(joint, one + two + 0.5, last)[1] > palm + tip - 0.002 * (one + two < 90) - (one + two < 60)) two += 0.5
  // The thumb goes round the near side.
  const near = max(HAND.thumb[0] + 0.0005, on - radius - HAND.thumbThick)
  const grip = { index: [one, two], rest: [one, two], thumb: unit([near + 0.2 * radius - HAND.thumb[0], 0.0235, 0.004]), on }
  closings.set(key, grip)
  return grip
}
const curled = [84, 94]
export const GRIPS = {
  rest: { index: [13, 17], rest: [21, 25], thumb: unit([0.8, 0.24, 0.5]) },
  open: { index: [1, 3], rest: [1, 3], thumb: unit([0.72, 0, 0.7]) },
  fist: { index: curled, rest: curled, thumb: unit([0.62, 0.92, -0.12]) },
  point: { index: [0, 2], rest: curled, thumb: unit([0.62, 0.92, -0.12]) },
  hold: closing(0.021)
}
/** Fingers down on something flat. */
export const FLAT = closing(4, 0.034)
export const mixGrip = (a, b, t) => t <= 0 ? a : t >= 1 ? b : {
  index: a.index.map((v, i) => mix(v, b.index[i], t)), rest: a.rest.map((v, i) => mix(v, b.rest[i], t)), thumb: unit(a.thumb.map((v, i) => mix(v, b.thumb[i], t)))
}

/** The wrist and the turn of a hand whose palm lies on `at`, a point of a surface that faces `n`. */
export function lay ({ at, n, way, on = 0.034, gap = 0.0004 }, side) {
  const w = unit(add(way, n, -dot(way, n)))
  return { wrist: add(add(at, n, HAND.palm + gap), w, -on), turn: handTurn(w, n.map(v => -v), side), way: w, n }
}

// ---- the body as something to touch, and to keep out of ------------------------------------------------------------------
const POWER = 2.5
/** The trunk at a height above the hips: [half depth, half width, how far its middle is in front]. `girth`: rows of person(). */
export function trunk (girth, y) {
  let i = 1
  while (i < girth.length - 1 && girth[i][0] < y) i++
  const [a, b] = [girth[i - 1], girth[i]], t = clamp((y - a[0]) / (b[0] - a[0]))
  return [1, 2, 3].map(k => mix(a[k], b[k], t))
}
/** The front of the trunk at a height and a side, and the way it faces there. */
export function front (girth, y, z) {
  const x = (p, q) => { const [d, s, f] = trunk(girth, p); return f + d * max(0, 1 - abs(q / s) ** POWER) ** (1 / POWER) }, e = 0.004
  return { at: [x(y, z), y, z], n: unit([1, -(x(y + e, z) - x(y - e, z)) / (2 * e), -(x(y, z + e) - x(y, z - e)) / (2 * e)]) }
}
/** How far outside the trunk a point is (below 0: inside), level. */
export function outside (girth, [x, y, z]) {
  if (y > girth.at(-1)[0] || y < girth[0][0] - 0.02) return 1
  const [d, s, f] = trunk(girth, y), far = hypot(x - f, z)
  if (far < 1e-6) return -min(d, s)
  return far * (1 - 1 / ((abs(x - f) / d) ** POWER + (abs(z) / s) ** POWER) ** (1 / POWER))
}
