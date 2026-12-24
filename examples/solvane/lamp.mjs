// lamp.mjs — the Solvane's headlamp, our own: a clear dome flush with a smooth collar of the wing, a black frame with a light
// band, five small daytime lights in a row, a mirrored bowl and a projector with a real lens behind the glass.
//   headlamp({ on: 'off' | 'day' | 'beam', paint })   → parts of the right one, in the car's own metres
//   headlamps({ … })                                 both of them
//   LAMP_CUT                                          the hole it needs in the skin (a patch's `trim`)
import { flipped } from './skins.mjs'
import { MIDDLE, OUT, ROUND, SIDE, UP } from './lamp-place.mjs'

const { PI, cos, sin, max, min } = Math
const DEEPER = 0.022 // it sits this much lower in the wing than its measured rim, so that the collar need not climb so far
const GAP = 0.0035, TOP = 0.017 // the dark joint round the glass; how high the dome stands over the plane
const N = 96, mm = v => v / 1000
const circle = Array.from({ length: N + 1 }, (_, i) => i % N / N * 2 * PI)
const fine = Array.from({ length: 361 }, (_, i) => i % 360 / 360 * 2 * PI)
/** One column of the table at any angle, on a smooth curve through its rows. */
const round = (k, a) => {
  const f = ((a / (2 * PI)) % 1 + 1) % 1 * ROUND.length, i = Math.floor(f), t = f - i, [p, q, r, s] = [-1, 0, 1, 2].map(n => ROUND[(i + n + ROUND.length) % ROUND.length][k])
  return 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3)
}
const rim = a => mm(round(0, a)), high = a => mm(round(1, a)) - DEEPER
/** A point of the lamp: angle round it, distance from its middle, height over its plane → the car's metres. */
const spot = (a, r, h) => MIDDLE.map((v, k) => +(v + OUT[k] * h + UP[k] * r * cos(a) + SIDE[k] * r * sin(a)).toFixed(5))
const mix = (a, b, t) => a + (b - a) * t
/** Rings from outside in, each angle → [radius, height], as one skin that closes on itself. */
const rings = (list, angles = circle) => ({ shape: 'patch', sheets: [list.map(ring => angles.map(a => spot(a, ...ring(a))))], shell: 0.0008, fine: 0.0002 })
const steps = (n, of) => Array.from({ length: n + 1 }, (_, i) => of(i / n))
const dome = (a, s) => mix(TOP, high(a), s ** 2.3) // the glass, s of the way out from the middle

export const LAMP_CUT = { axis: 'y', keep: 'outside', side: [0.5, 1.05], outline: circle.slice(0, -1).map(a => { const [x, , z] = spot(a, mm(round(2, a)) - 0.002, mm(round(3, a)) + 0.002 * round(4, a)); return [x, z] }) }

/** Whether something with its middle here belongs to a lamp as it was measured (either side). */
export const within = ([x, y, z]) => { const d = [x, y, Math.abs(z)].map((v, k) => v - MIDDLE[k]); return Math.abs(d[0] * OUT[0] + d[1] * OUT[1] + d[2] * OUT[2]) < 0.13 && Math.hypot(...d) < 0.24 }

/** Both of them. */
export const headlamps = ({ name = 'Headlamp', ...rest } = {}) => ['right', 'left'].flatMap(side => headlamp({ ...rest, name: `${name} ${side}` }).map(part => side === 'right' ? part
  : { ...flipped(part), ...(part.lamp?.aim && { lamp: { ...part.lamp, aim: [part.lamp.aim[0], part.lamp.aim[1], -part.lamp.aim[2]] } }) }))

export function headlamp ({ on = 'day', paint = '#5d6a78', name = 'Headlamp' } = {}) {
  const day = on !== 'off', beam = on === 'beam', part = (label, shape, look) => ({ name: `${name} ${label}`, ...shape, ...look })
  const black = { color: '#0c0d0f', material: 'satin' }, mirror = { color: '#aeb6bd', material: 'chrome' }, bright = { color: '#eef1f3', material: 'chrome' }, clear = { color: '#eef4f6', material: 'clear-glass' }
  const light = day ? { color: '#f2f6ff', material: 'glow', lamp: { bright: 0.25 } } : { color: '#dde3e8', material: 'satin' }
  // From the wing up to the glass on one curve that leaves the wing the way the wing goes.
  const collar = t => a => {
    const from = mm(round(2, a)), to = rim(a) + GAP, wide = from - to, h0 = mm(round(3, a)), h1 = high(a) - 0.0005, s0 = -round(4, a) * wide, s1 = 0.3 * wide
    return [mix(from, to, t), h0 * (2 * t ** 3 - 3 * t * t + 1) + s0 * (t ** 3 - 2 * t * t + t) + h1 * (3 * t * t - 2 * t ** 3) + s1 * (t ** 3 - t * t)]
  }
  const list = [
    part('collar', rings([...steps(16, collar), a => [rim(a) + GAP - 0.0006, high(a) - 0.012]]), { color: paint, material: `paint:${paint}`, wire: 'none' }), // it is one skin with the wing: no line where they meet
    part('seal', rings([a => [rim(a) + GAP + 0.002, high(a) - 0.0075], a => [rim(a) + GAP * 0.6, high(a) - 0.0035], a => [rim(a), high(a) - 0.0035], a => [rim(a) - 0.002, high(a) - 0.0075]]), { color: '#0b0c0d', material: 'rubber' }),
    part('cover', rings([a => [rim(a) - 0.0002, high(a) - 0.006], ...steps(14, t => a => { const s = 1 - 0.985 * t; return [rim(a) * s, dome(a, s)] })]), clear),
    // black frame, stepping down to the mirrored bowl
    part('frame', rings([a => [rim(a) * 0.985, high(a) - 0.007], a => [rim(a) * 0.93, high(a) - 0.0105], a => [rim(a) * 0.85, high(a) - 0.013], a => [rim(a) * 0.8, high(a) - 0.016], a => [rim(a) * 0.785, high(a) - 0.026]]), black),
    part('bowl', rings(steps(14, t => a => { const s = mix(0.79, 0.02, t); return [rim(a) * s, mix(-0.082, high(a) - 0.022, (s / 0.79) ** 1.9) + 0.00055 * cos(36 * a) * min(1, 6 * t, 2.5 * (1 - t))] }), fine), mirror)
  ]
  // the light band in the frame: round the outer side and the front, in three lengths
  ;[[18, 84], [92, 150], [158, 214]].forEach(([from, to], n) => list.push(part(`band ${n + 1}`, rings([[-0.023, 0], [-0.021, 0.0055], [-0.011, 0.007], [0.011, 0.007], [0.021, 0.0055], [0.023, 0]].reverse().map(([s, h]) => a => {
    const end = min(a - from * PI / 180, to * PI / 180 - a) * rim(a) / (0.022 * rim(a)), k = max(0.02, Math.sqrt(max(0, 1 - max(0, 1 - end) ** 2))) // its ends are round
    return [rim(a) * (0.902 + s * k), high(a) - 0.0135 + h * (0.6 + 0.4 * k)]
  }), steps(72, t => mix(from, to, (1 - cos(PI * t)) / 2) * PI / 180)), light)))
  // five daytime lights in a black tray across the top, evenly along one line, each its own little box with a lens
  const line = steps(120, t => { const u = mix(0.104, 0.127, t) + 0.034 * t * (1 - t), v = mix(-0.053, 0.079, t); return { a: Math.atan2(v, u), u, v, far: 0 } })
  line.forEach((p, i) => { if (i) p.far = line[i - 1].far + Math.hypot(p.u - line[i - 1].u, p.v - line[i - 1].v) })
  const going = far => { const i = max(1, line.findIndex(p => p.far >= far)), p = line[i - 1], q = line[i], t = (far - p.far) / (q.far - p.far), l = Math.hypot(q.u - p.u, q.v - p.v); return { a: mix(p.a, q.a, t), u: mix(p.u, q.u, t), v: mix(p.v, q.v, t), way: [(q.u - p.u) / l, (q.v - p.v) / l] } }
  const flat = (u, v, h) => MIDDLE.map((m, k) => +(m + OUT[k] * h + UP[k] * u + SIDE[k] * v).toFixed(5))
  const long = line.at(-1).far, box = (middle, half, deep, floor, top, soft) => {
        const loop = Array.from({ length: 21 }, (_, i) => { const q = i % 20 / 20 * 2 * PI, e = w => Math.sign(w) * Math.abs(w) ** 0.4; return [e(cos(q)) * half, e(sin(q)) * deep] })
    const ring = (k, h) => loop.map(([d, w]) => { const f = going(min(long, max(0, middle + d * k))), [gx, gy] = f.way; return flat(f.u - gy * w * k, f.v + gx * w * k, high(f.a) - 0.018 + h) })
    return { shape: 'patch', sheets: [[ring(1, floor), ring(1, top - soft), ring(0.94, top), ring(0.5, top + soft * 0.5), ring(0.04, top + soft * 0.6)]], shell: 0.0004, fine: 0.0002 }
  }
  list.push(part('tray', box(long / 2, long / 2 - 0.002, 0.0165, -0.03, 0.0015, 0.0012), black))
  for (let n = 0; n < 5; n++) { const middle = long / 2 + (n - 2) * long * 0.187; list.push(part(`daylight ${n + 1} case`, box(middle, 0.0112, 0.0112, -0.004, 0.0055, 0.0008), bright), part(`daylight ${n + 1}`, box(middle, 0.0094, 0.0094, 0, 0.0085, 0.0014), light)) }
  // the projector looks straight ahead; its lens stays under the dome
  const at = spot(PI, 0.047, -0.026), along = (points, look, label, shut) => part(label, { shape: 'lathe', axis: 'x', smooth: true, ...(!shut && { open: true }), profile: points, at }, look)
  list.push(
    along([[0.037, -0.07], [0.039, -0.004], [0.0385, 0.001], [0.0355, 0.002], [0.0345, -0.002], [0.0335, -0.012]], black, 'projector'),
    along([[0.0352, 0.0022], [0.0345, 0.0035], [0.0325, 0.0035], [0.0315, 0.001], [0.031, -0.004]], bright, 'projector ring'),
    along([[0.032, -0.008], [0.027, -0.022], [0.018, -0.034], [0.009, -0.039], [0.0005, -0.04], [0.0005, -0.043], [0.02, -0.037], [0.0333, -0.02], [0.0335, -0.008]], { color: '#46525f', material: 'chrome' }, 'projector mirror', true),
    along([[0.0312, -0.0045], [0.0285, -0.0045], [0.028, -0.0055]], bright, 'lens seat'),
    along([[0.0312, -0.004], [0.0305, 0.001], [0.027, 0.0055], [0.021, 0.0095], [0.013, 0.012], [0.006, 0.0129], [0.0005, 0.013]], beam ? { color: '#fffaf0', material: 'glow', lamp: { bright: 0.01 } } : { color: '#cfe0f5', material: 'clear-glass' }, 'lens'),
    { name: `${name} burner`, shape: 'sphere', radius: 0.0125, at: [at[0] - 0.024, at[1], at[2]], ...(beam ? { color: '#fff7e6', material: 'glow', lamp: { beam: 36, aim: [1, -0.23, 0.05], reach: 30, bright: 0.3 } } : { color: '#dfe8f2', material: 'chrome' }) }
  )
  return list
}
