// dash.mjs — the Solvane's dashboard: a padded top over two rolls of stitched leather, the hood with its three dials, the screen
// that stands free, the clock, the vents, the glove box, and the steering column with its wheel. Millimetres.
import { words } from '../../helpers/letters.mjs'
import { block, board, body, cord, edge, even, glows, hull, mix, oval, padding, plate, plateOf, skin, stitches, STUFF, table, turnedPart } from './cabin-kit.mjs'

const { PI, cos, sin, abs, max, log, exp } = Math
const { hide, dark, thread, black, soft, metal, bright, rubber, dial: face, white, warm, needle, red } = STUFF

// ---- the padded body: one profile, carried from door to door. It bows away from the middle and comes back at the doors.
const FACE = table([[0, 512], [40, 510], [77, 504], [116, 496], [154, 483], [193, 472], [232, 463], [270, 455], [350, 449], [402, 452], [450, 457], [500, 462], [580, 465], [650, 463], [695, 456], [735, 446]])
const GLASS = table([[0, 1003], [100, 996], [200, 973], [300, 936], [400, 900], [500, 850], [600, 795], [660, 765], [735, 740]])
const LINE = [-735, -715, -665, -600, -530, -450, -375, -300, -230, -165, -100, -45, 0, 45, 100, 165, 230, 300, 375, 450, 530, 600, 665, 715, 735]
const roll = points => LINE.map(z => points.map(([x, y]) => [FACE(abs(z)) + x, y, z]))
const run = ([x, y]) => LINE.map(z => [FACE(abs(z)) + x, y, z])
const FOOT = table([[0, 780], [280, 780], [400, 768]]) // where the skin comes in under the glass the pad dives below it
const PAD = [[1, 780], [0.72, 786], [0.45, 780], [0.24, 767], [0.12, 756], [0.045, 747], [0, 733], [0.02, 722]]
const UPPER = [[96, 727], [91, 722], [78, 720], [62, 716], [46, 710], [34, 702], [30, 694], [40, 688]], ROLL = [[30, 691], [18, 689], [7, 684], [0, 675], [0, 662], [6, 651], [18, 645], [34, 645]]
const LOWER = [[50, 632], [48, 617], [26, 612], [20, 604], [24, 594], [18, 580], [15, 560], [18, 530], [24, 498]], UNDER = [[24, 499], [32, 480], [55, 441], [94, 427], [170, 420]]
const CHEEK = [[640, 792], [580, 798], [505, 788], [458, 762], [441, 735], [436, 700], [438, 560], [444, 500], [470, 440], [520, 414], [630, 408]]
const padded = () => {
  const at = ([share, y]) => LINE.map(z => { const from = FACE(abs(z)) + 94; return [mix(from, GLASS(abs(z)), share), share === 1 ? FOOT(abs(z)) : y, z] })
  const seam = at([0.045, 748.5])
  return [
    body('Dashboard top', dark, padding(LINE.map((z, i) => PAD.map(p => at(p)[i])), [0, -45, 0])), body('Dashboard upper roll', hide, padding(roll(UPPER), [60, -6, 0])), body('Dashboard roll', hide, padding(roll(ROLL), [45, 0, 0])), body('Dashboard lower', hide, padding(roll(LOWER), [60, 0, 0])), body('Dashboard under', dark, padding(roll(UNDER), [40, 40, 0])),
    skin('Dashboard groove', black, roll([[34, 648], [52, 640], [50, 628]])), body('Dashboard trim lines', metal, cord(run([29, 692]), 2), cord(run([19, 610.5]), 2)),
    body('Dashboard stitches', thread, ...stitches(seam, { up: [-0.6, 1, 0] }), ...stitches(run([60, 716.2]), { up: [-0.35, 1, 0] })), body('Dashboard seams', thread, ...stitches(run([3.4, 654.5]), { up: [-1, -0.4, 0] }), ...stitches(run([14.8, 566]), { up: [-1, 0, 0] })),
    // a plain cheek closes it to the door: the rolls end against it
    ...[1, -1].map(s => plate(`Dashboard end ${s > 0 ? 'right' : 'left'}`, dark, CHEEK, 9, [0, 0, s * 737], { bevel: 2.5 }))
  ]
}

// ---- the hood over the dials: an arch carried back, high in front and falling to the pad
const ARCH = [[262, 672], [262, 745], [257, 800], [240, 850], [208, 880], [160, 899], [90, 920], [0, 931], [-90, 920], [-160, 899], [-208, 880], [-240, 850], [-257, 800], [-262, 745], [-262, 672]], DIALS = -345
const arch = (x, high, wide = 1, lean = 0) => ARCH.map(([z, y]) => { const h = y < 740 ? y : 740 + (y - 740) * high; return [x + (h - 740) * lean, h, DIALS + z * wide] })
const hood = () => [
  skin('Dial hood', dark, [arch(612, 0.93, 0.955, 0.36), arch(575, 0.955, 0.965, 0.2), arch(549, 0.985, 0.985, 0.04), arch(544, 1, 1, 0.04), arch(551, 1.03, 1.012, 0.04), arch(580, 1.035, 1.012), arch(616, 0.985, 1), arch(652, 0.88, 0.97), arch(690, 0.7, 0.93), arch(721, 0.44, 0.88), arch(748, 0.12, 0.83), arch(775, -0.3, 0.8)]),
  body('Dial hood stitches', thread, ...stitches(arch(566, 1.04, 1.017).slice(1, -1), { up: ([, y, z]) => [-0.15, max(0.05, (y - 760) / 170), (z - DIALS) / 262] })),
  board('Dial panel', [578.5, 812.5, DIALS], 0, 19.9, [
    plate('Dial panel plate', soft, ARCH.map(([z, y]) => [z * 0.96, y < 740 ? -78 : (740 + (y - 740) * 0.935 - 812.5) / 0.94]), 4, [0, 0, -5]),
    body('Dial panel line', metal, edge([[245, -66], [245, -10], [228, 34], [200, 56], [100, 84], [0, 98], [-100, 84], [-200, 56], [-228, 34], [-245, -10], [-245, -66]], -2.6, 0.9))
  ])
]
/** A dial: its marks, 1 every `step` a long one, with numbers, and its needle at `share` of the way round. */
function dial (name, z, r, marks, step, share, number, says) {
  const angle = k => (225 - 270 * k) * PI / 180, bar = (a, from, to, wide, up = 1) => { const [c, s] = [cos(a), sin(a)], [u, v] = [-s * wide / 2, c * wide / 2]; return [[[c * from - u, s * from - v, up], [c * to - u, s * to - v, up]], [[c * from + u, s * from + v, up], [c * to + u, s * to + v, up]]] }
  const every = Array.from({ length: marks + 1 }, (_, n) => ({ n, a: angle(n / marks), long: n % step === 0, late: n / marks > 0.84 })), marked = late => every.filter(one => one.late === late).map(({ a, long }) => bar(a, r * (long ? 0.8 : 0.87), r * 0.94, long ? 1.7 : 0.9))
  const thin = { shell: 0.0004, wire: 'none' }, text = (label, what, high, at, look = white) => words(what, { name: `${name} ${label}`, font: 'nock-small', align: 'middle', high: high / 1000, at: at.map(v => v / 1000), thick: 0.0004, ...look })
  return board(name, [578.5, 812.5, z], 0, 19.9, [
    turnedPart(`${name} face`, face, [[0, -3], [r - 2, -3], [r, 1], [r, -5], [0, -5]]), turnedPart(`${name} ring`, bright, [[r - 1, -2], [r - 0.5, 3], [r + 1.5, 5], [r + 4, 3], [r + 5, -3]]),
    skin(`${name} marks`, { ...white, ...thin }, ...marked(false)), skin(`${name} marks late`, { ...red, ...thin }, ...marked(true)),
    ...every.filter(one => one.long).map(({ n, a }) => text(`number ${n / step}`, number(n / step), r * 0.13, [cos(a) * r * 0.63, sin(a) * r * 0.63 - r * 0.045, 0.6])),
    text('label', says, r * 0.1, [0, -r * 0.5, 0.6], warm),
    { ...body('', needle, cord([bar(angle(share), -r * 0.16, r * 0.84, 0, 3)[0][0], bar(angle(share), 0, r * 0.84, 0, 3)[0][1]], t => 1.5 - t * 0.9, { up: [0, 0, 1], n: 6 })), name: `${name} needle` },
    turnedPart(`${name} cap`, black, [[0, 6], [r * 0.09, 5.6], [r * 0.12, 4], [r * 0.12, -2]])
  ])
}

// ---- the screen that stands free of the dashboard, tilted to the driver
/** What it shows: the way ahead on a map, and beside it what plays. Metres on the glass. */
function picture () {
  const LIFT = 0.0016, line = (name, path, r, look) => body(`Screen ${name}`, { ...look, wire: 'none' }, cord(even(path.map(([x, y]) => [x * 1000, y * 1000, 1.6]), 12), r * 1000, { up: [1, 0, 0], n: 6 }))
  const text = (name, says, high, at, color) => words(says, { name: `Screen ${name}`, font: 'nock-small', high, at: [...at, LIFT], thick: 0.0004, ...glows(color) })
  const road = glows('#2b4a5a'), pane = (name, [x, y], [w, h], look, lift = LIFT / 2) => ({ name: `Screen ${name}`, shape: 'box', size: [w, h, 0.0008], round: 0, at: [x, y, lift], wire: 'none', ...look })
  return [
    pane('map', [-0.042, -0.004], [0.156, 0.106], glows('#0e2029')),
    line('road 1', [[-0.117, -0.03], [-0.07, -0.022], [-0.03, -0.036], [0.033, -0.03]], 0.0011, road), line('road 2', [[-0.1, 0.046], [-0.088, 0.01], [-0.094, -0.054]], 0.0011, road), line('road 3', [[-0.117, 0.022], [-0.06, 0.03], [-0.01, 0.018], [0.033, 0.028]], 0.0011, road), line('road 4', [[0.012, 0.046], [0.004, 0.005], [0.014, -0.054]], 0.0011, road),
    line('way', [[-0.052, -0.05], [-0.05, -0.024], [-0.036, -0.004], [-0.034, 0.02], [-0.012, 0.03], [0.006, 0.044]], 0.0022, glows('#ffb347')),
    { name: 'Screen arrow', shape: 'extrude', outline: [[0, 0.009], [0.0065, -0.007], [0, -0.0035], [-0.0065, -0.007]], depth: 0.0008, bevel: 0, at: [-0.051, -0.036, 0.0026], wire: 'none', ...glows('#ffffff') },
    text('clock', '7:42', 0.013, [0.046, 0.032], '#eef4f8'), text('way left', '12 km', 0.0085, [0.046, 0.011], '#ffb347'), text('song', 'Night drive', 0.0062, [0.046, -0.012], '#b9c8d2'),
    pane('song bar', [0.081, -0.025], [0.07, 0.0022], road), pane('song so far', [0.066, -0.025], [0.04, 0.0024], glows('#ffb347'), 0.0013)
  ]
}
/** A knob to turn, with a ring of metal and a mark. */
const knob = (name, r, [x, y, z], deep = 14, mark = 0.6) => [turnedPart(`${name} knob`, black, [[0, deep], [r * 0.8, deep], [r * 0.95, deep - 1.5], [r, deep - 4], [r * 1.02, 0]], [x, y, z]), turnedPart(`${name} ring`, bright, [[r * 1.02, 3], [r * 1.18, 2.4], [r * 1.24, 0], [r * 1.24, -3]], [x, y, z]), body(`${name} mark`, white, cord([[x + sin(mark) * r * 0.35, y + cos(mark) * r * 0.35, z + deep + 0.3], [x + sin(mark) * r * 0.8, y + cos(mark) * r * 0.8, z + deep + 0.3]], 0.9, { up: [0, 0, 1] }))]
const screen = () => board('Centre screen', [502.6, 749.7, 125.4], 14.1, 15.5, [
  plate('Screen housing', soft, plateOf(284, 190, 17), 20, [0, -14, -11], { bevel: 3 }), body('Screen edge', metal, edge(plateOf(283, 189, 16.5).map(([x, y]) => [x, y - 14]), -2.5, 1.7)), block('Screen glass', { color: '#071016', material: 'satin' }, [262, 146, 2], 6, [0, 0, 0]),
  block('Screen back', soft, [170, 120, 60], 16, [0, -10, -48]), ...knob('Screen left', 12, [-116, -91, 1]), ...knob('Screen right', 12, [116, -91, 1], 14, -0.5),
  { ...block('Screen buttons', dark, [28, 11, 3], 3, [0, 0, 0]), at: [-0.072, -0.091, 0.001], repeat: { count: 5, step: [0.036, 0, 0] } }, { name: 'Screen button marks', shape: 'box', size: [0.009, 0.0011, 0.0006], round: 0, at: [-0.072, -0.091, 0.0029], repeat: { count: 5, step: [0.036, 0, 0] }, wire: 'none', ...white },
  ...picture()
])
const clock = () => board('Dash clock', [640, 850, 92], 8, 12, [
  turnedPart('Dash clock body', soft, [[0, -46], [30, -42], [44, -28], [49, -8], [49, 0]]), turnedPart('Dash clock ring', bright, [[43, -2], [44, 3], [47, 4.5], [50, 2], [50.5, -4]]), turnedPart('Dash clock face', face, [[0, 0], [44, 0], [44, -4]]),
  body('Dash clock marks', { ...white, wire: 'none' }, ...Array.from({ length: 12 }, (_, n) => { const a = n * PI / 6, [s, c] = [sin(a), cos(a)], from = n % 3 ? 36 : 32; return cord([[s * from, c * from, 1], [s * 40, c * 40, 1]], n % 3 ? 0.6 : 1, { up: [0, 0, 1], n: 6 }) })),
  body('Dash clock hands', { ...white, wire: 'none' }, cord([[0, 0, 2], [-16, -13, 2]], 1.3, { up: [0, 0, 1], n: 6 }), cord([[0, 0, 2.6], [-30, -10, 2.6]], 1, { up: [0, 0, 1], n: 6 })), turnedPart('Dash clock cap', black, [[0, 5], [3, 4.6], [3.6, 1]]),
  { name: 'Dash clock foot', shape: 'cylinder', axis: 'y', radius: 0.02, height: 0.06, at: [0, -0.066, -0.022], ...soft }
])

// ---- vents: a frame, slats that lean, upright vanes with a peg to push them by
function vent (name, at, aside, back, [w, h], count, pegs) {
  const step = (h - 14) / count, out = plateOf(w, h, 11), hole = plateOf(w - 18, h - 18, 6)
  return board(name, at, aside, back, [
    plate(`${name} frame`, soft, out, 60, [0, 0, -30], { holes: [hole], bevel: 2 }), body(`${name} trim`, metal, edge(plateOf(w - 13, h - 13, 8), 0.4, 1.5)), plate(`${name} depth`, rubber, plateOf(w - 14, h - 14, 6), 2, [0, 0, -44]),
    { name: `${name} slats`, shape: 'box', size: [w - 18, 1.8, 17].map(v => v / 1000), turn: [18, 0, 0], round: 0, at: [0, -(count - 1) / 2 * step / 1000, -0.013], repeat: { count, step: [0, step / 1000, 0] }, ...black },
    ...pegs.flatMap((x, n) => [{ name: `${name} vane ${n + 1}`, shape: 'box', size: [0.0025, (h - 20) / 1000, 0.016], round: 0, at: [x / 1000, 0, -0.03], ...black }, block(`${name} peg ${n + 1}`, bright, [15, 7, 6], 3, [x, 0, -2])])
  ])
}

// ---- the glove box and what the driver finds below the dials
const glovebox = () => board('Glove box', [437, 536, 490], 0, 0, [
  block('Glove box case', dark, [372, 172, 80], 16, [0, 0, -44], { bevel: 5 }), block('Glove box door', hide, [336, 134, 16], 12, [0, 0, 0], { bevel: 4 }), body('Glove box stitches', thread, ...stitches(plateOf(316, 114, 8).map(([x, y]) => [x, y, 8]), { closed: true, up: [0, 0, 1] })),
  block('Glove box handle well', rubber, [136, 30, 3], 12, [0, 12, 8]), body('Glove box handle', bright, cord(even([[-58, 12, 8], [-52, 12, 17], [0, 13, 20], [52, 12, 17], [58, 12, 8]], 12), 5.5, { up: [0, 1, 0] })), turnedPart('Glove box lock', black, [[0, 11], [6, 11], [7, 9], [7, 6]], [98, 12, 0])
])
const knees = () => board('Knee panel', [452, 545, -366], 0, 0, [
  block('Knee panel plate', soft, [544, 156, 40], 24, [0, 0, -21], { bevel: 5 }), body('Knee panel line', metal, edge(plateOf(520, 132, 15), -0.6, 0.9)), ...knob('Lamp switch', 20, [-204, 4, 0], 18, -0.7), turnedPart('Knee speaker', rubber, [[0, 0.5], [21, 0.5], [22, 2]], [204, 4, 0]), turnedPart('Knee speaker ring', metal, [[21, 0], [22, 3], [24.5, 3], [25.5, 0]], [204, 4, 0]),
  body('Lamp switch signs', { ...warm, wire: 'none' }, ...[-46, 0, 46].map(a => { const t = a * PI / 180; return cord([[-204 + sin(t) * 29, 4 + cos(t) * 29, 0], [-204 + sin(t) * 33, 4 + cos(t) * 33, 0]], 0.9, { up: [0, 0, 1], n: 6 }) }))
])
const start = () => board('Start button', [476, 662, -160], 4, 8, [turnedPart('Start button ring', bright, [[15, 4], [17, 6], [20, 5], [21, 0], [21, -6]]), turnedPart('Start button cap', black, [[0, 5], [13, 5], [14.5, 3.5], [15, 0]]), body('Start button sign', { ...needle, wire: 'none' }, cord(even(Array.from({ length: 9 }, (_, n) => { const a = (40 + n * 35) * PI / 180; return [sin(a) * 6.5, cos(a) * 6.5, 5.4] }), 3), 0.7, { up: [0, 0, 1], n: 6 }), cord([[0, 1.5, 5.4], [0, 8, 5.4]], 0.7, { up: [0, 0, 1], n: 6 }))])

export const dashboard = () => ({ name: 'Dashboard', group: [
  ...padded(), ...hood(), dial('Dial 1', -467.5, 46, 32, 4, 0.02, n => String(n * 10), 'l/100'), dial('Dial 2', DIALS, 70, 40, 5, 0.14, n => String(n), 'x1000'), dial('Dial 3', -222.5, 46, 24, 6, 0.6, n => ['C', '70', '90', '110', 'H'][n], 'oil'), clock(), screen(),
  vent('Vent right', [430, 752, 415], 0, 18, [306, 92], 7, [-62, 52]), vent('Vent left', [440, 753, -652], -10, 12, [150, 92], 7, [0]), glovebox(), knees(), start(),
  ...[1, -1].map(s => ({ name: `Defroster ${s > 0 ? 'right' : 'left'}`, shape: 'box', size: [0.03, 0.004, 0.0035], round: 0, at: [0.86, 0.7838, s > 0 ? 0.06 : -0.29], repeat: { count: 24, step: [0, 0, 0.01] }, wire: 'none', ...rubber })),
  board('Dash speaker', [660, 777, 430], 0, 79, [turnedPart('Dash speaker cloth', rubber, [[0, 1.5], [44, 1.5], [45, -4]]), turnedPart('Dash speaker ring', metal, [[44, 0], [45, 3], [48, 2.6], [49, -4]])])
] })

// ---- the column with its stalks and paddles, and the wheel, flat below
const COLUMN = { at: [0.306, 0.813, -0.345], tilt: -15.6 }
const RIM = Array.from({ length: 60 }, (_, i) => { const a = i / 60 * 2 * PI, y = 173 * sin(a) + 4, k = 7; return [0, k * log(exp(y / k) + exp(-139 / k)), 172 * cos(a)] })
const ownBadge = [[-15, 10], [-9, 10], [0, -5], [9, 10], [15, 10], [0, -14]]
function wheelParts () {
  const front = (name, look, outline, depth, x, more) => ({ name, turn: [0, -90, 0], group: [plate(`${name} plate`, look, outline, depth, [0, 0, -x], more)] }) // drawn as the driver sees it; x: how far ahead
  const other = outline => outline.map(([a, b]) => [-a, b]).reverse(), both = (name, look, outline, depth, x, more) => [front(`${name} right`, look, outline, depth, x, more), front(`${name} left`, look, other(outline), depth, x, more)]
  const inner = (grow, x) => RIM.map(([, y, z]) => { const l = Math.hypot(y, z); return [x, y - y / l * grow, z - z / l * grow] })
  const SPOKE = [[46, -44], [58, -38], [96, -27], [130, -24], [150, -17], [158, -6], [158, 2], [148, 18], [137, 27], [118, 36], [90, 42], [70, 46], [54, 48], [40, 44]], KEYS = [[75, 27], [81, 31], [92, 29], [111, 25], [121, 20], [130, 9], [137, -4], [134, -10], [124, -13], [100, -14], [79, -15], [75, -8]]
  return [
    body('Steering wheel rim', { ...dark, fine: 0.0003 }, cord(RIM, 17.5, { n: 12, closed: true, up: [1, 0, 0] })), body('Steering wheel stitches', thread, ...stitches(inner(16, -8), { pitch: 7, long: 5, closed: true, up: ([, y, z]) => [-0.45, -y / 170, -z / 170] })),
    ...both('Steering wheel spoke', metal, SPOKE, 13, -10, { bevel: 2.5 }), ...both('Steering wheel key field', rubber, KEYS, 4, -18, { bevel: 1 }), ...both('Steering wheel lower spoke', metal, [[7, -146], [33, -147], [37, -116], [48, -80], [64, -44], [40, -38], [21, -74], [11, -108]], 13, -8, { bevel: 2.5 }),
    ...[1, -1].flatMap(s => [[89, 16, 24], [114, 11, 20], [89, -4, 24], [115, -4, 22]].map(([z, y, w], n) => front(`Steering wheel key ${s > 0 ? 'right' : 'left'} ${n + 1}`, black, plateOf(w, 15, 3.5).map(([a, b]) => [a + s * z, b + y - 0.1 * (z - 89)]), 4, -21, { bevel: 1 }))),
    { name: 'Steering wheel key signs', turn: [0, -90, 0], group: [body('Steering wheel key signs lit', { ...white, wire: 'none' }, ...[1, -1].flatMap(s => [[[86, 16], [92, 16]], [[89, 13], [89, 19]], [[86, -4], [92, -4]], [[111, 9], [114, 13], [117, 9]], [[112, -2], [115, -6], [118, -2]]].map(path => cord(path.map(([a, b]) => [a * s, b, 23.4]), 0.6, { up: [0, 0, 1], n: 6 }))))] },
    turnedPart('Steering wheel hub', soft, [[0, 26], [58, 26], [66, 14], [70, 0], [69, -14], [64, -28], [58, -37], [54, -39]], [0, 0, 0], 'x'), turnedPart('Steering wheel hub ring', bright, [[49.5, -39], [51, -43], [54, -43], [55.5, -39]], [0, 0, 0], 'x'), turnedPart('Steering wheel pad', dark, [[50, -38], [49, -43], [43, -47], [28, -50], [0, -51]], [0, 0, 0], 'x'),
    front('Steering wheel badge', bright, ownBadge, 2.4, -51.5, { bevel: 0.6 }), front('Steering wheel clip', metal, plateOf(74, 25, 9), 11, -14.5, { bevel: 3 })
  ].map(part => /clip$/.test(part.name) ? { ...part, at: [0, -0.1405, 0] } : part)
}
export function column (turned) {
  const ring = (x, y, high, wide, e = 0.62) => oval(wide, high, e, 20).map(([z, up]) => [x, y + up, z - 345]).reverse()
  const paddle = [[92, 34], [112, 44], [126, 34], [129, 6], [125, -36], [116, -56], [103, -52], [98, -14]]
  return [
    { name: 'Column shroud', group: [body('Column shroud itself', soft, hull([ring(356, 782, 28, 44), ring(366, 780, 44, 58), ring(400, 768, 56, 70), ring(440, 748, 62, 84), ring(480, 716, 80, 98), ring(530, 672, 96, 108), ring(585, 650, 96, 112)])), body('Column shroud seam', metal, cord([[363, 772, -404], [400, 756, -416.5], [440, 736, -430], [500, 700, -447]], 1), cord([[363, 772, -286], [400, 756, -273.5], [440, 736, -260], [500, 700, -243]], 1))] },
    { name: 'Steering column', at: COLUMN.at, turn: [0, 0, COLUMN.tilt], group: [
      turnedPart('Steering column sleeve', soft, [[0, 20], [44, 20], [50, 30], [52, 70], [48, 110]], [0, 0, 0], 'x'),
      ...[1, -1].flatMap(s => { const side = s > 0 ? 'right' : 'left'; return [{ name: `Paddle ${side}`, turn: [0, -90, 0], group: [plate(`Paddle ${side} plate`, STUFF.graphite, s > 0 ? paddle : paddle.map(([a, b]) => [-a, b]).reverse(), 4, [0, 0, -34], { bevel: 1 })] }, body(`Stalk ${side}`, soft, cord(even([[72, -4, s * 40], [66, -2, s * 90], [58, 4, s * 150], [54, 8, s * 200]], 14), t => 7.5 + t * 2, { up: [0, 1, 0], n: 10 })), body(`Stalk ${side} band`, metal, cord([[56.4, 6, s * 176], [55.6, 6.8, s * 184]], 9.7, { n: 10 }))] }),
      { name: 'Steering wheel', ...(turned && { move: { type: 'track', keys: turned.map(([at, a]) => ({ at, turn: [a, 0, 0] })) } }), group: wheelParts() }
    ] }
  ]
}
