// console.mjs — between and round the seats: the floor with its mats, the pedals, the tunnel that climbs to the screen with its
// lever, knob, tray and armrest, and overhead the lining, the visors and the mirror. Millimetres.
import { words } from '../../helpers/letters.mjs'
import { block, board, body, cord, edge, even, hull, mix, oval, plate, plateOf, skin, stitches, STUFF, turnedPart } from './cabin-kit.mjs'

const { hide, dark, thread, suede, carpet, black, soft, metal, bright, rubber, mirror, white, warm } = STUFF, { hypot, max, atan2, asin, PI } = Math
const text = (name, says, high, at, look = warm) => words(says, { name, font: 'nock-small', align: 'middle', high: high / 1000, at: at.map(v => v / 1000), thick: 0.0005, ...look })

// ---- the floor: a tub that rises to the sills and to the toe board
// The car's own underside comes up to 174 within.
const TUB = [[748, 330], [738, 250], [716, 200], [680, 182], [600, 178], [400, 178], [150, 178], [0, 178]], toe = x => x < 545 ? 0 : x < 640 ? (x - 545) * 0.75 : 71 + (x - 640) * 1.9
export const floor = () => ({ name: 'Cabin floor', group: [
  skin('Cabin floor carpet', carpet, [-870, -600, -300, 0, 300, 480, 545, 590, 640, 700, 760].map(x => { const half = TUB.map(([z, y]) => [x, max(y, 178 + toe(x)), z]); return [...half.map(([a, b, z]) => [a, b, -z]), ...half.slice(0, -1).reverse()].reverse() }).reverse()),
  ...[1, -1].flatMap(s => { const side = s > 0 ? 'right' : 'left', out = [[45, 178], [30, 200], [28, 560], [48, 586], [420, 586], [500, 570], [528, 540], [530, 230], [505, 185], [470, 172]], raised = out.map(([x, z]) => [x, 190, s * z]); return [
    { name: `Mat ${side}`, shape: 'extrude', axis: 'y', outline: out.map(([x, z]) => [x / 1000, -s * z / 1000]), depth: 0.009, bevel: 0.002, at: [0, 0.1845, 0], color: '#58585e', material: 'matte' }, body(`Mat ${side} hem`, hide, cord(even(raised, 26, true).slice(0, -1), 4, { closed: true })) ] })
] })

/** A pedal: a plate of metal with raised bars of rubber, on its arm. */
const pedal = (name, at, back, [w, h], bars, arm) => ({ name, group: [
  board(`${name} foot`, at, 0, back, [block(`${name} plate`, bright, [w, h, 6], 9, [0, 0, 0]), body(`${name} grips`, rubber, ...bars.map(([a, b, c, d]) => cord([[a, b, 3], [c, d, 3]], 3.6, { up: [0, 0, 1], flat: 1.2 }))), block(`${name} back`, black, [w - 12, h - 12, 8], 6, [0, 0, -7])]), ...(arm ? [body(`${name} arm`, metal, cord(even(arm, 25), 7))] : [])
] })
export const pedals = () => ({ name: 'Pedals', group: [
  pedal('Foot rest', [560, 262, -565], 48, [66, 190], [-18, 0, 18].map(x => [x, -78, x, 78])),
  pedal('Brake pedal', [548, 288, -335], 24, [108, 78], [-22, 0, 22].flatMap(y => [[-40, y, -8, y], [8, y, 40, y]]), [[556, 290, -335], [592, 340, -335], [612, 410, -336], [618, 500, -338]]),
  pedal('Accelerator', [566, 268, -222], 32, [50, 150], [-54, -36, -18, 0, 18, 36, 54].map(y => [-14, y - 3, 14, y + 3]), [[582, 290, -222], [612, 350, -222], [626, 420, -224], [630, 500, -226]])
] })

// ---- the tunnel: its two padded rails, told together, and what lies between them
const L = [[-715, 415, -98], [-600, 428, -101], [-300, 439, -104], [0, 448, -105], [150, 450, -105], [250, 451, -105], [315, 454, -103], [360, 463, -96], [398, 486, -80], [430, 520, -60], [458, 566, -42], [482, 612, -32], [502, 655, -28]]
const R = [[-715, 415, 98], [-600, 428, 101], [-300, 439, 104], [0, 448, 105], [150, 450, 105], [245, 451, 106], [300, 454, 114], [335, 462, 134], [362, 483, 164], [388, 520, 204], [410, 566, 238], [428, 612, 260], [442, 655, 270]]
const top = (k, u) => { const i = Math.min(L.length - 2, Math.floor(k)), at = (list, n) => mix(list[i], list[i + 1], k - i)[n], p = [0, 1, 2].map(n => mix(at(L, n), at(R, n), u)); return p }
const upOf = (k, u) => { const [a, b, c, d] = [top(k - 0.2, u), top(k + 0.2, u), top(k, u - 0.05), top(k, u + 0.05)], p = b.map((v, n) => v - a[n]), q = d.map((v, n) => v - c[n]), n = [q[1] * p[2] - q[2] * p[1], q[2] * p[0] - q[0] * p[2], q[0] * p[1] - q[1] * p[0]], l = hypot(...n); return n.map(v => v / l) }
/** A board that lies on the tunnel's top at (k, u), and stands `lift` out of it. */
const onTop = (name, k, u, lift, group) => { const p = top(k, u), n = upOf(k, u); return board(name, p.map((v, i) => v + n[i] * lift), atan2(-n[2], -n[0]) * 180 / PI, asin(n[1]) * 180 / PI, group) }
const flat = (name, [x, y, z], group) => board(name, [x, y, z], 0, 90, group)

export function tunnel () {
  const count = L.length, inset = (list, by, up) => list.map((p, k) => { const q = list === L ? top(k, 0) : top(k, 1), o = list === L ? top(k, 0.5) : top(k, 0.5), l = hypot(...o.map((v, i) => v - q[i])), n = upOf(Math.min(count - 1.21, Math.max(0.21, k)), 0.5); return q.map((v, i) => v + (o[i] - v) / l * by + n[i] * up) })
  const wall = (list, s) => list.map(([x, y, z], k) => { const foot = s < 0 ? [132, 132, 132, 132, 132, 132, 130, 124, 112, 104, 100, 98, 96][k] : [132, 132, 132, 132, 132, 134, 142, 156, 174, 190, 200, 206, 208][k], out = z + s * 11; return [[x, y - 2, out], [x, y - 24, out + s * 2], [x, mix(y, 140, 0.36), mix(out, s * foot, 0.4) + s * 2], [x, mix(y, 140, 0.4), mix(out, s * foot, 0.44) - s * 1], [x, mix(y, 140, 0.44), mix(out, s * foot, 0.48) + s * 2], [x, mix(y, 140, 0.75), mix(out, s * foot, 0.8) + s * 2], [x, 138, s * foot]] })
  const seam = (list, s) => wall(list, s).map(row => row[2].map((v, i) => i === 2 ? v + s * 0.6 : v + (i === 1 ? 7 : 0)))
  const lid = [[-572, 0.42], [-560, 0.8], [-535, 0.97], [-300, 1], [-60, 1], [0, 0.96], [28, 0.8], [44, 0.42]].map(([x, h]) => [[-94, 449], [-98, 456], [-101, 463], [-104, 474], [-103, 484], [-99, 494], [-89, 502], [-76, 505], [-40, 507], [0, 507.5], [40, 507], [76, 505], [89, 502], [99, 494], [103, 484], [104, 474], [101, 463], [98, 456], [94, 449], [0, 447], [-94, 449]].map(([z, y]) => [x, 449 + (y - 449) * h, z * (h < 0.9 ? 0.96 : 1)]))
  return { name: 'Gear console', group: [
    skin('Console top', hide, L.map((_, k) => [0, 0.06, 0.28, 0.5, 0.72, 0.94, 1].map((u, i) => { const n = upOf(Math.min(count - 1.21, Math.max(0.21, k)), 0.5); return top(k, u).map((v, j) => v - n[j] * (i === 0 || i === 6 ? 3 : i === 3 ? 1 : 0)) })).map(row => row.reverse())),
    skin('Console sides', hide, wall(L, -1), wall(R, 1).map(row => [...row].reverse())), body('Console rails', dark, cord(even(L, 40), 11.5, { n: 12 }), cord(even(R, 40), 11.5, { n: 12 })),
    body('Console trim lines', metal, cord(even(inset(L, 15, 0.6), 40), 1.7), cord(even(inset(R, 15, 0.6), 40), 1.7)),
    body('Console stitches', thread, ...stitches(inset(L, 20, 0.4), { up: [-0.3, 1, 0] }), ...stitches(inset(R, 20, 0.4), { up: [-0.3, 1, 0] })), body('Console side stitches', thread, ...stitches(seam(L, -1), { up: [0, 0, -1] }), ...stitches(seam(R, 1), { up: [0, 0, 1] })),
    { name: 'Console end', shape: 'box', size: [0.01, 0.28, 0.24], at: [-0.717, 0.275, 0], ...dark },
    // the lever: its plate, the gate it runs in, what it can be put to
    flat('Gear lever plate', [235, 451, 0], [
      block('Gear plate', black, [146, 138, 9], 26, [0, 0, 1.5], { bevel: 2 }), body('Gear plate edge', metal, edge(plateOf(145, 137, 25.5), 4.6, 1.7)), block('Gear gate', rubber, [40, 88, 3], 18, [4, -2, 6]), body('Gear gate edge', metal, edge(plateOf(41, 89, 18.5).map(([x, y]) => [x + 4, y - 2]), 7, 1)),
      text('Gear sign R', 'R', 11, [-46, 24, 6.4]), text('Gear sign N', 'N', 11, [-46, -4, 6.4]), text('Gear sign D', 'D', 11, [-46, -32, 6.4]), block('Gear keys', dark, [22, 17, 4], 4, [48, 24, 7]), block('Gear keys 2', dark, [22, 17, 4], 4, [48, 0, 7]), block('Gear keys 3', dark, [22, 17, 4], 4, [48, -24, 7]),
      body('Gear key signs', { ...white, wire: 'none' }, ...[24, 0, -24].map(y => cord([[43, y, 9.4], [53, y, 9.4]], 0.7, { up: [0, 0, 1], n: 6 })))
    ]),
    { name: 'Gear lever', at: [0.232, 0.452, 0.004], turn: [0, 0, -7], group: [
      turnedPart('Gear lever boot', dark, [[0, 26], [10, 24], [13, 14], [19, 9], [23, 2], [23, 0]], [0, 0, 0], 'y'), turnedPart('Gear lever stem', bright, [[0, 66], [8.5, 66], [8, 40], [9.5, 20]], [0, 0, 0], 'y'), turnedPart('Gear lever collar', metal, [[0, 66], [17, 66], [18.5, 63], [17.5, 57], [10, 54]], [0, 0, 0], 'y'),
      body('Gear lever knob', dark, hull([[64, 0.62, 0], [70, 0.8, 0], [84, 0.88, 1], [104, 0.94, 3], [120, 1, 5], [131, 0.96, 6], [137, 0.82, 6]].map(([y, w, x]) => oval(33 * w, 25 * w, 0.8, 20).map(([a, b]) => [x + a, y + a * 0.16, b]).reverse()))),
      body('Gear lever stitches', thread, ...stitches([[24.5, 74, 9], [29, 98, 9.8], [36, 124, 9.6]].map(([x, y, z]) => [-x + 8, y - 4, z]), { up: [-1, 0, 0.4], pitch: 7 }), ...stitches([[24.5, 74, -9], [29, 98, -9.8], [36, 124, -9.6]].map(([x, y, z]) => [-x + 8, y - 4, z]), { up: [-1, 0, -0.4], pitch: 7 })),
      { name: 'Gear lever cap', at: [0.006, 0.137, 0], turn: [0, 0, 9], group: [turnedPart('Gear lever cap itself', bright, [[0, 3], [14, 2.6], [17.5, 1], [18, -3]], [0, 0, 0], 'y')] }
    ] },
    // the turning knob for how the car drives
    flat('Drive knob', [108, 450, 0], [
      block('Drive knob plate', black, [150, 84, 9], 12, [0, 0, 1.5], { bevel: 2 }), body('Drive knob plate edge', metal, edge(plateOf(149, 83, 11.5), 4.6, 1.4)), turnedPart('Drive knob itself', soft, [[0, 30], [17, 30], [20, 28], [22, 24], [23, 6]]), turnedPart('Drive knob ring', bright, [[23, 5], [25, 9], [28, 8], [29, 5]]),
      { name: 'Drive knob ridges', shape: 'box', size: [0.0018, 0.0018, 0.019], round: 0, turn: [0, 0, 45], at: [0, 0.0226, 0.0165], around: { count: 30, axis: 'z' }, ...metal }, body('Drive knob mark', { ...warm, wire: 'none' }, cord([[0, 9, 30.4], [0, 16, 30.4]], 1, { up: [0, 0, 1] })),
      text('Drive sign P', 'P', 10, [-52, 6, 6.4]), body('Drive signs', { ...warm, wire: 'none' }, cord([[46, 8, 6.4], [53, 14, 6.4], [60, 8, 6.4]], 1, { up: [0, 0, 1], n: 6 })), block('Drive key left', dark, [30, 9, 3], 3, [-52, -20, 6]), block('Drive key right', dark, [30, 9, 3], 3, [52, -20, 6])
    ]),
    // the tray under the screen: a mat for a telephone, a lip that holds it, two sockets
    onTop('Tray', 9.35, 0.5, 3, [
      block('Tray frame', soft, [172, 104, 12], 12, [0, 0, 0], { bevel: 3 }), body('Tray edge', metal, edge(plateOf(171, 103, 11.5), 3.6, 1.2)), block('Tray mat', rubber, [146, 62, 2], 7, [0, 13, 6.4], { bevel: 0.6 }), body('Tray light', { ...warm, wire: 'none' }, cord([[-28, -11, 8], [28, -11, 8]], 1.3, { up: [0, 0, 1], n: 6 })),
      block('Tray socket left', metal, [22, 9, 2], 4, [-24, -36, 6.2], { bevel: 0.5 }), block('Tray socket right', metal, [22, 9, 2], 4, [24, -36, 6.2], { bevel: 0.5 }), block('Tray socket left hole', rubber, [14, 4, 1], 1.9, [-24, -36, 7.2], { bevel: 0 }), block('Tray socket right hole', rubber, [14, 4, 1], 1.9, [24, -36, 7.2], { bevel: 0 })
    ]),
    // the lid between the seats, to rest an arm on
    body('Armrest lid', dark, hull(lid)), body('Armrest stitches', thread, ...[1, -1].flatMap(s => stitches([[-528, 505, s * 72], [-300, 507, s * 72], [-60, 507, s * 72], [0, 504.6, s * 72]]))), body('Armrest line', metal, ...[1, -1].map(s => cord([[-560, 459, s * 100.5], [-300, 460, s * 101], [0, 459, s * 101], [30, 456, s * 98]], 1.8))),
    block('Armrest catch', bright, [16, 12, 48], 4, [46, 463, 0])
  ] }
}

// ---- overhead: the roof's own bend, a finger below it: [x, height in the middle]; how much lower it lies further out
const ROOF = [[-600, 1241], [-500, 1258], [-400, 1269], [-300, 1274], [-200, 1277], [-100, 1278], [0, 1277], [90, 1272], [170, 1258], [235, 1240]], FALL = [[0, 0], [150, 2.5], [300, 10], [400, 19], [500, 31], [560, 32], [610, 37], [640, 50]]
const under = (x, z) => { const i = Math.max(0, Math.min(ROOF.length - 2, ROOF.findIndex(p => p[0] >= x) - 1)), h = mix(ROOF[i][1], ROOF[i + 1][1], (x - ROOF[i][0]) / (ROOF[i + 1][0] - ROOF[i][0])), n = Math.max(1, FALL.findIndex(p => p[0] >= Math.abs(z))); return h - (1 + max(0, x - 100) / 150) * mix(FALL[n - 1][1], FALL[n][1], (Math.abs(z) - FALL[n - 1][0]) / (FALL[n][0] - FALL[n - 1][0])) }
export const overhead = () => ({ name: 'Roof trim', group: [
  skin('Headliner', suede, ROOF.map(([x]) => { const at = z => { const back = x - max(0, x) * 0.62 * (z / 640) ** 2; return [back, under(back, z), z] }; return [...FALL].reverse().map(([z]) => at(-z)).concat(FALL.slice(1).map(([z]) => at(z))) })),
  ...[1, -1].flatMap(s => { const side = s > 0 ? 'right' : 'left', out = [[58, 130], [62, 145], [52, 452], [42, 468], [-52, 474], [-64, 460], [-66, 145], [-58, 130]], y = 1251
    return [{ name: `Visor ${side}`, at: [0.1, y / 1000 - 0.012, s * 0.31], turn: [s * 3.4, 0, -7], group: [{ name: `Visor ${side} itself`, shape: 'extrude', axis: 'y', outline: out.map(([x, z]) => [x / 1000, -s * (z - 310) / 1000]), depth: 0.016, bevel: 0.005, ...suede }, body(`Visor ${side} stitches`, thread, ...stitches(out.map(([x, z]) => [x * 0.88, -8.2, s * (z - 310) * 0.955]), { closed: true, up: [0, -1, 0] }))] }] }),
  block('Roof lamp', soft, [84, 16, 84], 7, [120, 1262, 0], { bevel: 5 }), body('Roof lamp glass', { ...warm, wire: 'none' }, ...[1, -1].map(s => cord([[104, 1253.6, s * 22], [138, 1253.6, s * 22]], 4, { up: [0, 1, 0], flat: 1.6 }))),
  body('Mirror stalk', soft, cord(even([[196, 1250, -10], [232, 1240, -20], [250, 1226, -38], [252, 1212, -45]], 10), t => 11 - t * 3)),
  board('Driving mirror', [243, 1200, -45], 14, -7, [plate('Driving mirror case', soft, plateOf(246, 74, 22, 7), 22, [0, 0, -12], { bevel: 7 }), plate('Driving mirror glass', mirror, plateOf(236, 64, 18, 7), 2, [0, 0, 0.4]), body('Driving mirror rim', metal, edge(plateOf(239, 67, 19.5, 7), 0.2, 1.5))])
] })
