// square.mjs: what stands about: iron lamps, fences, pines, a snowman, a child's sledge, the church on the hill.
import { simple, box, rod, tube, between, named, glow, matte, skin, pillow, r3, mix, luck, sin, cos, PI, D, hypot, atan2 } from './tools.mjs'
import { wreath } from './houses.mjs'
import { present } from './sleigh.mjs'

const IRON = { material: 'cast-iron', wire: 'none' }, OAK = { material: 'wood', color: '#5f4431', wire: 'none' }
export const LAMPS = [[-6.4, 9.6], [-3.4, 10.5], [5.5, 9.4], [10.6, 2.4], [2.9, -9.4], [-10.8, -8.2]]
export function streetLamp (name, [x, y, z]) {
  const cap = skin(); pillow(cap, (u, v) => { const r = 0.2 * v, a = u * 2 * PI; return [cos(a) * r, 3.56 - v * 0.1, sin(a) * r] }, { thick: 0.07, u: 18, v: 6, edge: 0.05, wide: 1, deep: 1, flip: true, rough: 0 })
  return { name, at: [x, y, z], group: named(name, [{ name: 'post', shape: 'lathe', smooth: true, profile: [[0, 0], [0.17, 0], [0.17, 0.1], [0.1, 0.2], [0.075, 0.7], [0.09, 0.76], [0.05, 0.84], [0.04, 2.7], [0.07, 2.78], [0.035, 2.85], [0.05, 3.0], [0, 3.0]], ...IRON }, tube('arm', [[0, 2.55, -0.32], [0, 2.6, 0], [0, 2.55, 0.32]], 0.018, IRON), { name: 'light', shape: 'cylinder', radiusTop: 0.13, radiusBottom: 0.085, height: 0.36, at: [0, 3.2, 0], ...glow('#ffb457') }, { name: 'rib', shape: 'capsule', radius: 0.009, between: [[0.1, 3.0, 0], [0.165, 3.4, 0]], around: { count: 6, center: [0, 0, 0] }, ...IRON }, { name: 'hood', shape: 'cone', radius: 0.21, height: 0.16, at: [0, 3.48, 0], ...IRON }, { name: 'tip', shape: 'sphere', radius: 0.03, at: [0, 3.68, 0], ...IRON }, cap.part('cap snow'),
    { ...wreath('ring of fir', [0, 2.3, 0.07], 0.17) }]) }
}
function fence (name, points, y) {
  const out = [], snow = skin(), wood = skin()
  for (let i = 1; i < points.length; i++) { const [ax, az] = points[i - 1], [bx, bz] = points[i], l = hypot(bx - ax, bz - az), turn = -atan2(bz - az, bx - ax) / D, n = Math.round(l / 0.2), g = (x, z) => y(x, z), m = [(ax + bx) / 2, (az + bz) / 2], h = g(...m)
    out.push(...[0.35, 0.72].map((q, k) => box(`rail ${i} ${k}`, [l, 0.06, 0.035], [m[0], h + q, m[1]], OAK, { turn: [0, r3(turn), 0] })))
    for (let k = 0; k <= n; k++) { const t = k / n, x = mix(ax, bx, t), z = mix(az, bz, t), high = k % 9 ? 0.86 + 0.06 * luck(k, i) : 1.05; wood.block([x, h + high / 2 - 0.05, z], k % 9 ? [0.035, high / 2, 0.011] : [0.055, high / 2, 0.055], turn, (luck(k, i + 3) - 0.5) * 5) }
    const s = sin(turn * D), c = cos(turn * D); pillow(snow, (u, v) => { const a = mix(-l / 2, l / 2, u), b = mix(-0.035, 0.035, v); return [m[0] + a * c + b * s, h + 0.745, m[1] - a * s + b * c] }, { thick: 0.06, seed: i, u: Math.round(l * 5), v: 4, edge: 0.03, wide: l, deep: 0.08, flip: true })
    for (let k = 0; k <= n; k += 9) { const t = k / n, x = mix(ax, bx, t), z = mix(az, bz, t); pillow(snow, (u, v) => [x + (u - 0.5) * 0.15, h + 0.99, z + (v - 0.5) * 0.15], { thick: 0.09, seed: k, u: 6, v: 6, edge: 0.05, wide: 0.15, deep: 0.15, flip: true }) } }
  return { name, group: named(name, [...out, wood.part('pickets', OAK), snow.part('snow')]) }
}
function snowman ([x, y, z]) {
  return { name: 'Snowman', at: [x, y, z], turn: [0, -60, 0], group: named('Snowman', [{ name: 'body', shape: 'blob', blend: 0.05, balls: [[0, 0.36, 0, 0.42], [0.02, 0.92, 0, 0.3], [0.03, 1.34, 0, 0.205]], ...matte('#dfe7f3') }, { name: 'carrot', shape: 'cone', axis: 'x', radius: 0.03, height: 0.2, at: [0.31, 1.34, 0], ...matte('#d2691e') }, ...[-1, 1].map(s => ({ name: `eye ${s}`, shape: 'sphere', radius: 0.02, at: [0.215, 1.41, s * 0.07], ...matte('#15120f') })), ...[0, 1, 2].map(i => ({ name: `button ${i}`, shape: 'sphere', radius: 0.022, at: [r3(0.31 - Math.abs(i - 1) * 0.02), 0.8 + i * 0.12, 0], ...matte('#15120f') })),
    { name: 'scarf', shape: 'torus', axis: 'y', radius: 0.2, tube: 0.05, at: [0.02, 1.14, 0], material: 'cloth', color: '#2f6a4a', wire: 'none' }, between('scarf end', [0.2, 1.12, 0.1], [0.3, 0.78, 0.15], 0.045, { material: 'cloth', color: '#2f6a4a' }), ...[-1, 1].map(s => tube(`arm ${s}`, [[0, 1.0, s * 0.25], [0.05, 1.12, s * 0.5], [0.1, 1.32, s * 0.66]], 0.014, OAK)), ...[-1, 1].map(s => tube(`twig ${s}`, [[0.06, 1.16, s * 0.54], [0.02, 1.28, s * 0.72]], 0.009, OAK)),
    { name: 'hat', shape: 'lathe', smooth: false, profile: [[0, 0.3], [0.15, 0.3], [0.145, 0.03], [0.24, 0.02], [0.24, 0], [0, 0]], at: [0.01, 1.5, 0], turn: [6, 0, 5], ...matte('#1a1a20') }, { name: 'hat band', shape: 'cylinder', radius: 0.151, height: 0.05, at: [0.01, 1.555, 0], turn: [6, 0, 5], material: 'cloth', color: '#9a1c1c', wire: 'none' }]) }
}
function church (at, turn) {
  const wall = { material: 'stone', color: '#5d6070', wire: 'none' }, roof = { material: 'lying-snow', wire: 'none' }
  return { name: 'Church', at, turn: [0, turn, 0], group: named('Church', [box('nave', [7, 6, 13], [0, 3, -8], wall), { name: 'nave roof', shape: 'extrude', outline: [[-4, 0], [4, 0], [0, 4.6]], depth: 13.6, at: [0, 6, -8], ...roof }, box('tower', [4, 13, 4], [0, 6.5, 0], wall), { name: 'spire', shape: 'cone', radius: 3.0, height: 9, at: [0, 17.5, 0], flat: true, ...roof }, box('tower rim', [4.4, 0.3, 4.4], [0, 13.1, 0], roof), { name: 'cross', shape: 'cylinder', radius: 0.06, height: 1.4, at: [0, 22.5, 0], material: 'gold' }, rod('cross arm', 'x', 0.06, 0.8, [0, 22.7, 0], { material: 'gold' }),
    ...[-1, 1].map(s => box(`bell opening ${s}`, [0.7, 1.7, 0.1], [s * 0.8, 10.6, 2.0], glow('#b5551c'))), { name: 'round window', shape: 'cylinder', axis: 'z', radius: 0.75, height: 0.1, at: [0, 6.6, 2.02], ...glow('#d9752a') }, box('church door', [1.5, 2.6, 0.1], [0, 1.6, 2.02], glow('#8a3a12')), ...[0, 1, 2].flatMap(i => [-1, 1].map(s => box(`tall window ${i} ${s}`, [0.1, 3, 0.9], [s * 3.52, 3.2, -4 - i * 3.6], glow(i % 2 ? '#8a3a12' : '#c9651f'))))]) }
}

export function surroundings (y) {
  const on = ([x, z], up = 0) => [x, r3(y(x, z) + up), z], parts = []
  LAMPS.forEach((p, i) => parts.push(streetLamp(`Street lamp ${i + 1}`, on(p))))
  parts.push(fence('Fence left', [[-11.8, 3.6], [-12.4, 1.9]], y), fence('Fence back', [[-4.6, -11.0], [-3.2, -11.9]], y), fence('Fence right', [[13.6, 8.8], [12.8, 11.6], [10.6, 13.8]], y), fence('Fence near', [[-13.6, 11.2], [-12.4, 13.4]], y))
  parts.push(snowman(on([-7.6, -1.9 + 9.6])))
  // Presents under the tree, on a sledge.
  parts.push({ name: 'Sledge', at: on([-4.3, -2.3], 0.02), turn: [0, 62, 0], group: named('Sledge', [...[-1, 1].flatMap(s => [tube(`runner ${s}`, [[-0.5, 0.03, s * 0.2], [0.35, 0.03, s * 0.2], [0.55, 0.12, s * 0.2], [0.58, 0.25, s * 0.2]], 0.016, { material: 'steel' }), ...[-0.3, 0.25].map(x => rod(`leg ${s} ${x}`, 'y', 0.016, 0.18, [x, 0.12, s * 0.2], OAK))]), ...[-0.18, -0.06, 0.06, 0.18].map(z => box(`slat ${z}`, [1.05, 0.022, 0.09], [0, 0.22, z], { material: 'wood', color: '#a8703c' })), present('box one', [-0.22, 0.235, 0], [0.34, 0.24, 0.34], '#9a1d22', '#ecd9a4', [0, 12, 0]), present('box two', [0.18, 0.235, 0.02], [0.28, 0.17, 0.3], '#22513d', '#d9a441', [0, -14, 0]), present('box three', [-0.2, 0.48, 0.02], [0.2, 0.14, 0.2], '#e2d6ba', '#a81c1c', [0, 34, 0]), tube('cord', [[0.58, 0.25, -0.2], [0.8, 0.06, -0.05], [0.95, 0.03, 0.1], [0.8, 0.05, 0.2], [0.58, 0.25, 0.2]], 0.007, { material: 'cloth', color: '#b59a68' })]) })
  // Pines: a few big ones close to the houses, woods on the hills.
  const pines = [[-12.6, -13.0, 6.5], [-3.4, -19.5, 8.5], [5.2, -20.5, 7.5], [15.2, -11.2, 8], [21.5, 1.2, 7], [19.4, 11.8, 9], [-19.8, 3.4, 8], [-22.5, 13.5, 9.5], [-3.2, 25.6, 8], [11.4, 21.5, 8.5], [-15.4, 17.5, 7], [-24.5, -11, 7]]
  pines.forEach(([x, z, high], i) => parts.push({ name: `Pine ${i + 1}`, kit: 'pine', seed: 2 + i % 3, height: high, top: 'snow', at: on([x, z], -0.1), turn: [0, i * 77, 0] }))
  const wood = (name, cx, cz, rx, rz, count, seed) => { for (let i = 0; i < count; i++) { const a = luck(i, seed) * 2 * PI, r = Math.sqrt(luck(i, seed + 1)), x = cx + cos(a) * r * rx, z = cz + sin(a) * r * rz; if (hypot(x, z) > 28 && hypot(x - 21, z + 51) > 11) parts.push({ name: `${name} ${i + 1}`, kit: 'pine', surrounds: true, seed: 1 + i % 2, fine: 'far', height: r3(6 + 5 * luck(i, seed + 2)), top: 'snow', at: on([x, z], -0.2).map(r3), turn: [0, r3(i * 77 % 360), 0] }) } }
  wood('Wood behind', 2, -52, 26, 12, 34, 3); wood('Wood right', 55, -20, 14, 30, 30, 9); wood('Wood left', -52, 6, 12, 26, 26, 14); wood('Wood near', 6, 58, 40, 14, 26, 20)
  parts.push({ ...church(on([19, -44], -0.3), -22), surrounds: true })
  return simple(parts)
}
