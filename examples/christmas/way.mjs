// way.mjs: where the sleigh goes. It stands before the tree, runs over the square, leaves between two houses at the back on
// the left, climbs towards the moon, goes once round the village and comes down where it began.
import { r3, hypot, mix, ease } from './tools.mjs'

const Y = 0.02
const knots = [
  [5.2, 7.6, Y], [2.2, 7.7, Y], [-1.0, 7.4, Y], [-4.2, 6.2, Y], [-6.8, 3.9, Y], [-8.4, 0.9, Y], [-9.6, -2.6, 0.1], [-11.2, -6.2, 1.2], [-13.4, -9.8, 3.4], [-16.6, -13.6, 6.4], [-21.5, -18.2, 10.4], [-28, -24, 15.2], [-35.5, -28.5, 20.8], [-43.5, -32, 26.5], [-53, -33, 31],
  [-62, -24, 33], [-64, -5, 32], [-56, 17, 30], [-38, 33, 27], [-16, 41, 23], [6, 41, 17.6], [22, 35, 12.6], [31, 26, 8.9], [32.5, 17.5, 5.6], [27, 11.5, 2.9], [20.5, 8.6, 1.0], [15.5, 7.7, 0.18], [11.5, 7.5, Y], [8.2, 7.5, Y]
]
const spline = (list, i, t) => { const n = list.length, p = k => list[(i + k + n) % n], h = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3); return [0, 1, 2].map(k => h(p(-1)[k], p(0)[k], p(1)[k], p(2)[k])) }
const STEP = 0.5
export const track = (() => {
  const fine = []; for (let i = 0; i < knots.length; i++) for (let k = 0; k < 60; k++) { const [x, z, y] = spline(knots, i, k / 60); fine.push([x, Math.max(Y, y), z]) }
  const gone = [0]; for (let i = 1; i <= fine.length; i++) { const a = fine[i - 1], b = fine[i % fine.length]; gone.push(gone.at(-1) + hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])) }
  const long = gone.at(-1), count = Math.round(long / STEP), points = []
  for (let n = 0, i = 0; n < count; n++) { const s = n * long / count; while (gone[i + 1] < s) i++; const t = (s - gone[i]) / (gone[i + 1] - gone[i]); points.push(fine[i].map((v, k) => mix(v, fine[(i + 1) % fine.length][k], t))) }
  return { points, long, step: long / count }
})()
/** The way of something `ahead` metres before the sleigh's own middle. */
export function wayOf (ahead) {
  const n = Math.round(ahead / track.step), { points } = track
  return points.map((_, i) => points[(i + n + points.length) % points.length].map(r3))
}
export const SPEED = 9, RAMP = 3.4, START = 15.5
const lap = track.long / SPEED + RAMP
/** Sets off at START, and again each time it has stood for a while. */
export const ride = ahead => ({ type: 'ride', path: wayOf(ahead), closed: true, period: r3(lap), ramp: RAMP, hold: 20, delay: START })
/** Where the sleigh's middle is at a moment, for the cameras. */
export function sleighAt (time, ahead = 0) {
  const t = Math.max(0, time - START), s = t < RAMP ? SPEED * t * t / (2 * RAMP) : SPEED * (t - RAMP / 2), f = (s + ahead) / track.step, i = Math.floor(f), { points } = track, n = points.length
  return points[(i % n + n) % n].map((v, k) => mix(v, points[((i + 1) % n + n) % n][k], f - i))
}
/** Ground covered by the runners: [x, z] every half metre, with 1 where they press and 0 once they have left it. */
export const pressed = [...track.points.slice(-26), ...track.points.slice(0, 40)].map(([x, y, z]) => [x, z, 1 - ease(0.03, 0.22, y)]).filter(p => p[2] > 0)
