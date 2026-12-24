// inside.mjs — what one sees when the Solvane is opened: its cabin (dash.mjs, console.mjs, seats.mjs, door-card.mjs), a luggage tub
// under the bonnet, a flat six under the engine lid. `plain`: a cabin of simple shapes instead, for a page that has to load fast.
import { floor, overhead, pedals, tunnel } from './console.mjs'
import { column, dashboard } from './dash.mjs'
import { belts, seat } from './seats.mjs'

const { PI, cos, sin, sign, abs } = Math
const dark = { color: '#17181b', material: 'matte' }, black = { color: '#0e0f11', material: 'satin' }, hide = { color: '#7d4c2a', material: 'satin' }, metal = { color: '#a9adb2', material: 'steel' }, iron = { color: '#3b3e43', material: 'satin' }
/** A soft block: rings [x, y, half deep, half wide], one over the other, with corners as round as `e` says. */
const soft = (rings, e = 0.45, n = 28) => ({ shape: 'patch', shell: 0.001, fine: 0.0003, sheets: [rings.map(([x, y, deep, wide]) => Array.from({ length: n + 1 }, (_, i) => { const a = -(i % n) / n * 2 * PI, p = v => sign(v) * abs(v) ** e; return [x + p(cos(a)) * deep, y, p(sin(a)) * wide].map(v => +v.toFixed(4)) }))] })

const shelf = { name: 'Rear shelf', shape: 'extrude', axis: 'y', outline: [[-0.95, 0.8], [-1.1, 0.72], [-1.55, 0.56], [-1.55, -0.56], [-1.1, -0.72], [-0.95, -0.8]], depth: 0.02, at: [0, 0.86, 0], ...dark }
function plainSeat (name, z) {
  return { name, at: [-0.28, 0.24, z], group: [
    { name: `${name} base`, ...soft([[0.05, 0, 0.21, 0.2], [0.05, 0.03, 0.23, 0.22], [0.055, 0.12, 0.25, 0.235], [0.06, 0.155, 0.24, 0.225], [0.06, 0.162, 0.16, 0.14], [0.06, 0.16, 0.01, 0.01]]), ...black },
    { name: `${name} cushion`, ...soft([[0.08, 0.13, 0.2, 0.13], [0.08, 0.17, 0.2, 0.13], [0.08, 0.182, 0.18, 0.115], [0.08, 0.184, 0.01, 0.01]]), ...hide },
    { name: `${name} back`, at: [-0.19, 0.13, 0], turn: [0, 0, 17], group: [
      { name: `${name} shell`, ...soft([[0, 0, 0.06, 0.2], [0, 0.03, 0.07, 0.235], [0, 0.25, 0.065, 0.24], [-0.005, 0.42, 0.055, 0.2], [-0.005, 0.5, 0.05, 0.12], [0, 0.6, 0.05, 0.105], [0, 0.66, 0.04, 0.09], [0, 0.675, 0.01, 0.02]]), ...black },
      { name: `${name} panel`, ...soft([[0.045, 0.06, 0.03, 0.12], [0.05, 0.1, 0.034, 0.13], [0.045, 0.4, 0.028, 0.115], [0.04, 0.52, 0.024, 0.075], [0.04, 0.6, 0.024, 0.07], [0.036, 0.63, 0.012, 0.05]]), ...hide }
    ] }
  ] }
}

/** The cabin with all that belongs in it, or the plain one. `turned`: how the wheel turns over time. */
export const cabin = ({ wheel: turned, plain = false } = {}) => plain ? plainCabin(turned) : [
  { name: 'Cabin front', shape: 'box', size: [0.02, 0.5, 1.5], at: [0.9, 0.45, 0], ...dark }, { name: 'Cabin back', shape: 'box', size: [0.03, 0.66, 1.5], at: [-0.95, 0.54, 0], ...dark }, shelf,
  floor(), pedals(), tunnel(), seat('Driver seat', -1), seat('Passenger seat', 1), dashboard(), ...column(turned), overhead(), ...belts()
]

// ---- the plain one
function plainCabin (turned) {
  const dash = [[0.42, 0.62], [0.4, 0.7], [0.42, 0.78], [0.5, 0.82], [0.76, 0.8], [0.84, 0.7], [0.88, 0.4], [0.62, 0.4]]
  const face = (n, z, r) => ({ name: `Dial ${n}`, at: [0.418, 0.745, z], turn: [0, 0, 68], group: [{ name: `Dial ${n} rim`, shape: 'torus', radius: r, tube: 0.003, ...metal }, { name: `Dial ${n} face`, shape: 'cylinder', radius: r, height: 0.004, color: '#d8dee4', material: 'matte' }, { name: `Dial ${n} middle`, shape: 'cylinder', radius: r * 0.86, height: 0.006, ...black }] })
  return [
    { name: 'Cabin floor', shape: 'box', size: [1.95, 0.02, 1.52], at: [-0.02, 0.205, 0], ...dark },
    { name: 'Cabin front', shape: 'box', size: [0.02, 0.5, 1.5], at: [0.9, 0.45, 0], ...dark }, { name: 'Cabin back', shape: 'box', size: [0.03, 0.66, 1.5], at: [-0.95, 0.54, 0], ...dark },
    shelf,
    { name: 'Tunnel', ...soft([[0, 0.2, 0.86, 0.13], [0, 0.42, 0.86, 0.115], [0, 0.45, 0.85, 0.1], [0, 0.452, 0.5, 0.02]], 0.3), ...black },
    { name: 'Tunnel top', shape: 'box', size: [0.62, 0.012, 0.15], at: [0.12, 0.455, 0], round: 0.005, ...hide },
    { name: 'Gear knob', shape: 'sphere', radius: 0.024, at: [0.2, 0.56, 0], ...black }, { name: 'Gear stick', shape: 'cylinder', radius: 0.006, height: 0.1, at: [0.195, 0.505, 0], ...metal },
    { name: 'Dashboard', shape: 'extrude', outline: dash, depth: 1.44, bevel: 0.012, ...black },
    { name: 'Dashboard band', shape: 'box', size: [0.012, 0.055, 1.38], at: [0.404, 0.665, 0], turn: [0, 0, -14], round: 0.005, ...hide },
    { name: 'Screen', shape: 'box', size: [0.012, 0.13, 0.24], at: [0.395, 0.72, 0.03], turn: [0, 0, -14], round: 0.004, color: '#12303c', material: 'satin' },
    face(1, -0.27, 0.042), face(2, -0.37, 0.058), face(3, -0.47, 0.042),
    plainSeat('Driver seat', -0.37), plainSeat('Passenger seat', 0.37),
    { name: 'Steering column', at: [0.3, 0.7, -0.37], turn: [0, 0, 22], group: [
      { name: 'Column', shape: 'cylinder', radius: 0.028, height: 0.2, at: [0.1, 0, 0], turn: [0, 0, 90], ...black },
      { name: 'Steering wheel', ...(turned && { move: { type: 'track', keys: turned.map(([at, a]) => ({ at, turn: [a, 0, 0] })) } }), group: [
        { name: 'Wheel rim', shape: 'torus', axis: 'x', radius: 0.17, tube: 0.0145, ...black }, { name: 'Wheel hub', shape: 'cylinder', axis: 'x', radius: 0.045, height: 0.035, ...black },
        ...[0, 180, 270].map((a, n) => ({ name: `Wheel spoke ${n + 1}`, turn: [a, 0, 0], group: [{ name: `Wheel spoke ${n + 1} bar`, shape: 'box', size: [0.012, 0.03, 0.13], at: [0, 0, 0.1], round: 0.004, ...metal }] }))
      ] }
    ] }
  ]
}

/** A row of points round an opening, [a, b, height], carried `down` and drawn in towards the middle by `in_`. */
export const round = (loop, place) => { const mid = [0, 1].map(k => loop.reduce((s, p) => s + p[k], 0) / loop.length)
  return ([in_, down]) => [...loop, loop[0]].map(([a, b, h]) => { const l = Math.hypot(a - mid[0], b - mid[1]); return place((a - (a - mid[0]) / l * in_) / 1000, (b - (b - mid[1]) / l * in_) / 1000, (h - down) / 1000) }) }
/** The turned-in edge of an opening, or of what closes it. */
export const lip = (name, loop, place, steps, look) => ({ name, shape: 'patch', shell: 0.0008, fine: 0.0003, corner: 40, sheets: [steps.map(round(loop, place))], ...look })

export const luggage = loop => {
  const place = (x, z, y) => [x, y, z], [low, high] = [Math.min(...loop.map(p => p[0])) / 1000, Math.max(...loop.map(p => p[0])) / 1000], mid = (low + high) / 2 - 0.04
  return [{ name: 'Luggage tub', ...soft([[mid, 0.56, 0.5, 0.37], [mid, 0.34, 0.46, 0.35], [mid, 0.31, 0.44, 0.33], [mid, 0.305, 0.02, 0.02]], 0.35, 40), ...dark },
    { name: 'Luggage deck', shape: 'patch', shell: 0.0008, sheets: [[round(loop, place)([28, 34]), Array.from({ length: loop.length + 1 }, (_, i) => { const [a, b] = loop[i % loop.length], x = a / 1000 - mid, z = b / 1000, w = Math.atan2(z / 0.37, x / 0.5), p = v => sign(v) * abs(v) ** 0.35; return [mid + p(cos(w)) * 0.5, 0.56, p(sin(w)) * 0.37] })]], ...black }]
}

export function engine () {
  const list = [
    { name: 'Engine bay floor', shape: 'box', size: [0.56, 0.02, 1.2], at: [-1.88, 0.52, 0], ...dark },
    { name: 'Engine block', shape: 'box', size: [0.4, 0.16, 0.5], at: [-1.86, 0.61, 0], round: 0.03, ...metal },
    { name: 'Air box', ...soft([[-1.86, 0.74, 0.09, 0.2], [-1.86, 0.76, 0.1, 0.22], [-1.86, 0.82, 0.1, 0.22], [-1.86, 0.845, 0.08, 0.2], [-1.86, 0.848, 0.01, 0.02]], 0.4), ...black },
    { name: 'Air box band', shape: 'box', size: [0.05, 0.004, 0.3], at: [-1.86, 0.848, 0], round: 0.002, color: '#a8181c', material: 'satin' }
  ]
  for (const side of [1, -1]) {
    const tag = side > 0 ? 'right' : 'left'
    list.push({ name: `Cam cover ${tag}`, shape: 'box', size: [0.44, 0.1, 0.16], at: [-1.86, 0.63, side * 0.4], turn: [side * 12, 0, 0], round: 0.03, color: '#8e1418', material: 'satin' })
    for (let n = 0; n < 3; n++) {
      const x = -1.99 + n * 0.13
      list.push({ name: `Runner ${tag} ${n + 1}`, shape: 'tube', path: [[x, 0.8, side * 0.2], [x, 0.815, side * 0.29], [x, 0.77, side * 0.36], [x, 0.68, side * 0.385]], radius: 0.026, ...metal },
        { name: `Coil ${tag} ${n + 1}`, shape: 'cylinder', radius: 0.018, height: 0.03, at: [x + 0.05, 0.69, side * 0.4], ...black })
    }
  }
  return [...list, { name: 'Oil cap', shape: 'cylinder', radius: 0.026, height: 0.03, at: [-1.7, 0.71, 0.18], color: '#d9b02a', material: 'satin' }, { name: 'Alternator', shape: 'cylinder', axis: 'x', radius: 0.055, height: 0.1, at: [-2.06, 0.66, 0.2], ...iron }, { name: 'Belt pulley', shape: 'cylinder', axis: 'x', radius: 0.07, height: 0.03, at: [-2.1, 0.62, 0], ...iron }]
}
