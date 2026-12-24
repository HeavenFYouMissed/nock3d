// tail.mjs — the Solvane's tail lamps, our own on the measured line: a glossy red bar right across with a band of light in it,
// and on each side eight slanted blades, all alike and evenly apart.
//   tail({ on: 'drive', name })   → parts, in the car's own metres; 'brake' is far stronger, false is out
const { PI, cos, sin, sqrt, abs, min, max } = Math
const mix = (a, b, t) => a + (b - a) * t
/** The bar's face and middle, by the way out from the car's middle: [z, x, y] in millimetres. */
const BAR = [[0, -2237.5, 728.5], [80, -2236.5, 728.6], [160, -2234.2, 729.3], [240, -2231, 730.6], [320, -2226, 732.4], [400, -2219.3, 734.8], [480, -2210.6, 737.8], [560, -2200, 741.5], [640, -2186, 746.5], [720, -2164.5, 753], [800, -2127, 763.5], [840, -2094, 770]]
const BLADES = [[547, -2198.5, 689], [579, -2193.5, 691.5], [611, -2188, 694.6], [643, -2181, 698.4], [675, -2172.5, 703], [707, -2162.5, 708.6], [739, -2149.5, 714.6], [771, -2132.5, 720]]
/** A point on such a line, smooth between its points and the same on both sides of the car. */
function on (line, z) {
  const f = abs(z) * 1000, i = max(1, min(line.length - 1, line.findIndex(p => p[0] >= f) === -1 ? line.length - 1 : line.findIndex(p => p[0] >= f))), get = n => n < 0 ? [-line[-n][0], ...line[-n].slice(1)] : line[min(n, line.length - 1)]
  const [a, b, c, d] = [i - 2, i - 1, i, i + 1].map(get), t = (f - b[0]) / (c[0] - b[0])
  return [1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3) / 1000)
}
/** Where the paint turns in over the lamp, [z, y]: a dark seal there, or the lettering shows in it as broken bits. */
export const LIP = (() => { const at = Array.from({ length: 41 }, (_, i) => -0.8 + i * 0.04); return [...at.map(z => [z, on(BAR, z)[1] + 0.03]), ...at.reverse().map(z => [z, on(BAR, z)[1] + 0.03 + 0.028 * sqrt(max(0, 1 - (z / 0.8) ** 4))])] })()
/** `out` of the car, square to the line, and `up` from a place on it. */
const spot = (line, z, out, up, slant = 0) => {
  const [x, y] = on(line, z), e = 0.004, dx = (on(line, z + e)[0] - on(line, z - e)[0]) / (2 * e), l = sqrt(1 + dx * dx)
  return [x - out / l, y + up, z + out * dx / l + slant * up].map(v => +v.toFixed(5))
}
/** A strip along a line, its section [out, up] points, with round ends. */
function strip (line, from, to, section, steps, end = 0.01) {
  const cols = Array.from({ length: steps + 1 }, (_, i) => { const t = i / steps; return mix(from, to, mix(t, (1 - cos(PI * t)) / 2, 0.6)) }), mid = (section[0][1] + section.at(-1)[1]) / 2
  return { shape: 'patch', shell: 0.0005, fine: 0.0003, sheets: [section.map(([out, up]) => cols.map(z => { const near = min(z - from, to - z) / end, k = near >= 1 ? 1 : max(0.02, sqrt(1 - (1 - near) ** 2)); return spot(line, z, out * (0.4 + 0.6 * k), mid + (up - mid) * k) }))] }
}
const INWARD = 0.032, REACH = 2.3 // metres: the floor just behind the car, the plate and the exhausts
/** How each state looks, from the deep red at the rim to the core, and how much light it throws on what is near. */
const STATE = { off: { rim: '#4a0a0d', mid: '#5c0c10', core: '#6d1216' }, drive: { rim: '#6e0503', mid: '#b80c05', core: '#f03a1c', bright: 1.05 }, brake: { rim: '#b00a04', mid: '#ff2410', core: '#ff8a5e', bright: 2.2 } }
export const tailState = state => STATE[state === true ? 'drive' : state || 'off']
/** One layer of a lamp: lit it glows (its light on the road comes from one place, `lamp source`); out it is dark red plastic. */
export const layer = (state, which) => { const { bright, ...of } = tailState(state); return bright ? { color: of[which], material: 'glow', lamp: { bright: 0 } } : { color: of[which], material: 'satin' } }
export function tail ({ on: state = true, name = 'Tail' } = {}) {
  const lens = { color: '#3c0608', material: 'paint:#3c0608' }, cover = { color: '#ffd9d4', material: 'clear-glass' }
  const flat = (out, low, high) => [[out - 0.0008, low - 0.0004], [out, low], [out, high], [out - 0.0008, high + 0.0004]]
  const list = [
    { name: `${name} lens`, ...strip(BAR, -0.838, 0.838, [[-0.014, -0.0225], [-0.003, -0.0222], [-0.001, -0.019], [-0.0008, 0], [-0.001, 0.019], [-0.003, 0.0222], [-0.014, 0.0225]], 120, 0.012), ...lens },
    { name: `${name} lens edge`, ...strip(BAR, -0.836, 0.836, [[-0.014, -0.0234], [-0.002, -0.0232], [0.0002, -0.0212], [-0.0008, -0.0196]], 120, 0.012), color: '#120506', material: 'matte' },
    { name: `${name} lamp rim`, ...strip(BAR, -0.831, 0.831, flat(0.0004, -0.0125, 0.0165), 120, 0.011), ...layer(state, 'rim') },
    { name: `${name} lamp band`, ...strip(BAR, -0.826, 0.826, flat(0.0012, -0.0075, 0.0115), 120, 0.008), ...layer(state, 'mid') },
    { name: `${name} lamp core`, ...strip(BAR, -0.82, 0.82, flat(0.002, -0.0022, 0.0062), 120, 0.004), ...layer(state, 'core') },
    // Behind the lens, unseen: so the paint round it stays paint, and the light falls on the mesh, the exhausts and the floor.
    ...(tailState(state).bright ? [{ name: `${name} lamp source`, shape: 'box', size: [0.02, 0.02, 0.3], at: [-2.2375 + INWARD, 0.7285, 0], color: '#d8140a', material: 'glow', lamp: { bright: tailState(state).bright, reach: REACH } }] : []),
    { name: `${name} lamp line`, ...strip(BAR, -0.822, 0.822, [[-0.001, -0.0174], [0.0008, -0.0168], [0.0008, -0.0152], [-0.001, -0.0146]], 120, 0.002), ...layer(state, 'mid') },
    { name: `${name} cover`, ...strip(BAR, -0.836, 0.836, [[-0.002, -0.0212], [0.0034, -0.0196], [0.0052, -0.012], [0.0056, 0], [0.0052, 0.012], [0.0034, 0.0196], [-0.002, 0.0212]], 120, 0.012), ...cover }
  ]
  for (const side of [1, -1]) {
    const label = side > 0 ? 'right' : 'left', [a, b] = side > 0 ? [0.526, 0.793] : [-0.793, -0.526]
    list.push({ name: `${name} tray ${label}`, ...strip(BLADES, a, b, [[-0.009, -0.0185], [-0.006, -0.0182], [-0.0045, -0.016], [-0.0045, 0.016], [-0.006, 0.0182], [-0.009, 0.0185]], 40, 0.01), color: '#1c0507', material: 'paint:#1c0507' })
    BLADES.forEach(([z], n) => {
      const mid = z / 1000 * side, loop = Array.from({ length: 21 }, (_, i) => { const q = i % 20 / 20 * 2 * PI, e = v => Math.sign(v) * abs(v) ** 0.35; return [e(cos(q)) * 0.0118, e(sin(q)) * 0.0128] })
      const ring = (k, out) => loop.map(([w, h]) => spot(BLADES, mid + w * k, out, h * k, 0.42 * side))
      const blade = (what, sheets, look) => list.push({ name: `${name} lamp ${what} ${label} ${n + 1}`, shape: 'patch', shell: 0.0005, fine: 0.0003, sheets: [sheets], ...look })
      blade('blade', [ring(1, -0.008), ring(1, -0.0008), ring(0.93, 0.0004), ring(0.5, 0.0006), ring(0.04, 0.0006)], layer(state, 'rim'))
      blade('blade heart', [ring(0.8, 0.0002), ring(0.76, 0.0011), ring(0.04, 0.0012)], layer(state, 'mid'))
      blade('blade core', [ring(0.46, 0.0008), ring(0.42, 0.0017), ring(0.04, 0.0018)], layer(state, 'core'))
    })
  }
  return list
}
/** The brake: a second, stronger set a hair before the first, there while `move` (from drive()) lets it; `more`: lamps of the car's own that join in. */
export const stopLights = ({ move, name = 'Stop', more = [] }) => ({ name: `${name} lights`, move, at: [-0.0028, 0, 0], group: [
  ...tail({ on: 'brake', name }).filter(part => / lamp /.test(part.name)), ...more.map(part => ({ ...part, name: `${part.name} bright`, ...layer('brake', 'mid') }))
] })
/** Whether a measured piece (its name's finish, middle and size) belongs to the lamps this takes the place of. */
export const ofTail = (finish, [x, y, z], [, , wide]) => /^(red|tail lamp)/.test(finish) && x < -2 && y > 0.66 && y < 0.8 && (wide > 1 || abs(z) > 0.5)
