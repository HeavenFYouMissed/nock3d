// door-card.mjs — the inside of a door of the Solvane, which goes with it: a padded top, a roll and a panel of stitched leather, the
// rest for the arm with the window keys, the handle to pull it shut by, the lever that opens it, a pocket and a loudspeaker.
import { across, block, body, cord, edge, even, hull, oval, padding, plateOf, stitches, STUFF, table, turnedPart } from './cabin-kit.mjs'

const { hide, dark, thread, black, soft, metal, bright, rubber, warm } = STUFF
// The card stays inside the door's own outline and above the doorway's sill, so that nothing stands past its edge when it is open.
const BACK = table([[205, -470], [260, -555], [300, -585], [380, -578], [440, -560], [541, -520], [640, -482], [738, -440], [800, -412], [830, -398]]), FRONT = table([[205, 470], [260, 515], [300, 548], [380, 572], [600, 592], [830, 575]])
const SHARES = [0, 0.006, 0.02, 0.08, 0.2, 0.35, 0.5, 0.62, 0.72, 0.78, 0.83, 0.88, 0.93, 0.98, 0.994, 1]
/** Ahead, beside the dashboard's end, the card steps back out of its way. */
const step = x => { const t = Math.min(1, Math.max(0, (x - 285) / 115)); return t * t * (3 - 2 * t) }
const place = (x, y, z) => [x, y, z + Math.max(0, 756 - z) * step(x)]
const panel = points => SHARES.map((u, i) => points.map(([y, z]) => { const x = BACK(y) + (FRONT(y) - BACK(y)) * u, p = place(x, y, z); return i === 0 || i === SHARES.length - 1 ? [p[0], y, Math.max(p[2], 790)] : i === 1 || i === SHARES.length - 2 ? [p[0], y, p[2] + 5] : p }))
const along = (y, z, from = 0.03, to = 0.97, n = 24) => Array.from({ length: n + 1 }, (_, i) => place(BACK(y) + (FRONT(y) - BACK(y)) * (from + (to - from) * i / n), y, z))
const LOWER = [[296, 790], [299, 752], [306, 724], [320, 708], [350, 701], [420, 699], [462, 699]], MIDDLE = [[462, 701], [470, 694], [500, 692], [560, 691], [606, 689], [616, 690]], ROLL = [[616, 692], [620, 682], [632, 674], [646, 671], [658, 674], [666, 682], [668, 692]], UPPER = [[668, 693], [676, 690], [712, 690], [748, 692], [756, 694]], TOP = [[755, 696], [760, 686], [772, 681], [788, 682], [802, 689], [812, 702], [820, 724], [826, 756], [828, 792]]

export function doorCard (label) {
  const s = label === 'right' ? 1 : -1, n = what => `Door ${what} ${label}`, own = sheets => s > 0 ? sheets : sheets.map(across), solid = (what, look, ...sheets) => body(n(what), look, ...own(sheets))
  // A board on the door for whoever looks at it from inside: x runs ahead, y up, z into the cabin.
  const fit = (what, [x, y, z], group, lean = 0) => ({ name: n(what), at: [x, y, z * s].map(v => v / 1000), turn: [0, s > 0 ? 180 : 0, 0], group: [{ name: n(`${what} board`), turn: [-lean, 0, 0], group }] }), ahead = list => s > 0 ? list.map(([a, ...rest]) => [-a, ...rest]).reverse() : list
  const arm = [[-392, 0.3, 584], [-380, 0.72, 583], [-340, 0.96, 578], [-200, 1, 566], [-60, 1, 556], [40, 1, 549], [110, 0.95, 544], [146, 0.7, 541], [160, 0.32, 539]].map(([x, w, y]) => oval(50, 33, 0.62, 20).map(([z, up]) => [x, y - 33 + up * (0.4 + 0.6 * w), 700 - 52 * w + z * w * 1.04]).reverse())
  const pocket = [[-430, 0.1], [-405, 0.7], [-360, 1], [-200, 1.05], [0, 1.05], [90, 1], [128, 0.7], [148, 0.1]].map(([x, w]) => [[322, 703], [329, 690], [343, 666], [366, 648], [400, 640], [418, 639], [424, 643], [420, 652], [380, 668]].map(([y, z]) => [x, y, 703 - (703 - z) * w]))
  const lip = Array.from({ length: 13 }, (_, i) => [-372 + i * 38.5, 405, 703 - 63.6 * (1.02 + 0.02 * Math.sin(i / 4)) - 0.6])
  return [
    solid('card lower', dark, padding(panel(LOWER), [0, 0, 12])), solid('card panel', hide, padding(panel(MIDDLE), [0, 0, 12])), solid('card roll', hide, padding(panel(ROLL), [0, 0, 12])), solid('card upper', dark, padding(panel(UPPER), [0, 0, 12])), solid('card top', dark, padding(panel(TOP), [0, 0, 12])),
    solid('card lines', metal, cord(along(668, 688, 0.012, 0.99), 2), cord(along(757, 689, 0.012, 0.99), 2), cord(along(463, 697, 0.012, 0.99), 1.6)),
    solid('card stitches', thread, ...stitches(along(790, 681), { up: [0, 0.2, -1] }), ...stitches(along(608, 688.4), { up: [0, 0, -1] }), ...stitches(along(474, 693), { up: [0, 0, -1] }), ...stitches(along(745, 691.2), { up: [0, 0, -1] }), ...stitches(lip, { up: [0, 0, -1] })),
    solid('pocket', dark, padding(pocket, [0, 0, 20])), solid('pocket hem', hide, cord([[-430, 420, 700], ...Array.from({ length: 11 }, (_, i) => [-365 + i * 45, 424, 641]), [148, 420, 700]], 3)),
    solid('armrest', dark, hull(arm)), solid('armrest stitches', thread, ...stitches(arm.slice(2, 7).map(([, , , ,]) => null).map((_, i) => { const [x, w, y] = [[-340, 0.96, 578], [-200, 1, 566], [-60, 1, 556], [40, 1, 549], [110, 0.95, 544]][i]; return [x, y - 1.4, 700 - 52 * w - 30] }), { up: [0, 1, -0.4] })), solid('armrest line', metal, cord([[-370, 545, 615], [-340, 542, 600], [-200, 531, 594.6], [-60, 521, 594.6], [40, 514, 594.6], [110, 509, 599], [142, 507, 614]], 1.8)),
    // the handle one pulls it shut by, on two feet of metal
    solid('handle', dark, cord(even([[258, 676, 694], [252, 668, 640], [226, 655, 612], [160, 636, 602], [104, 604, 601], [72, 566, 607], [62, 538, 622]], 16), t => 12.5 + 2.5 * Math.sin(t * Math.PI), { n: 12 })), solid('handle feet', bright, cord([[258.6, 677, 697], [257.4, 675, 684], [256, 673.6, 672]], t => 17 - t * 2, { n: 12 }), cord([[59, 528, 626], [62, 538, 622], [66, 549, 615]], 16.5, { n: 12 })),
    fit('opener', [185, 712, 689], [
      block(n('opener plate'), soft, [196, 50, 8], 12, [0, 0, 0], { bevel: 2 }), body(n('opener edge'), metal, edge(plateOf(195, 49, 11.5), 3.8, 1.4)), block(n('opener well'), rubber, [160, 26, 2], 11, [0, 0, 4]), body(n('opener lever'), bright, cord(even(ahead([[-66, 1, 5], [-40, 1, 13], [20, 0, 17], [66, -1, 15]]), 14), 6, { up: [0, 1, 0], flat: 0.7 }))
    ]),
    fit('keys', [22, 553, 648], [
      block(n('keys plate'), black, [132, 60, 7], 9, [0, 0, 0], { bevel: 1.5 }), body(n('keys edge'), metal, edge(plateOf(131, 59, 8.5), 3, 1.1)), ...[-30, 30].map((x, i) => block(n(`key ${i + 1}`), soft, [44, 34, 8], 6, [x, 0, 5], { bevel: 2 })),
      body(n('key signs'), { ...warm, wire: 'none' }, ...[-30, 30].flatMap(x => [[[-10, -5], [10, -5]], [[-3, 4], [10, 4]], [[-10, -5], [-3, 4]]].map(line => cord(ahead(line.map(([a, b]) => [x + a, b, 9.2])), 0.8, { up: [0, 0, 1], n: 6 }))))
    ], 86),
    fit('speaker', [262, 412, 694], [
      turnedPart(n('speaker case'), soft, [[74, 2], [80, 26], [88, 30], [95, 24], [97, 0], [97, -20]]), turnedPart(n('speaker ring'), metal, [[76, 24], [78, 29], [82, 30], [84, 27]]), turnedPart(n('speaker cloth'), rubber, [[0, 25.4], [22, 25], [24, 23.6], [26, 25], [42, 24], [44, 22.4], [46, 23.8], [62, 22.6], [64, 21], [66, 22.2], [78, 20]])
    ]),
    fit('tweeter', [474, 836, 768], [turnedPart(n('tweeter case'), soft, [[0, 26], [34, 26], [42, 22], [46, 14], [46, 0]]), turnedPart(n('tweeter ring'), bright, [[32, 25], [34, 29], [39, 29], [42, 23]]), turnedPart(n('tweeter dome'), metal, [[0, 33], [9, 31], [15, 26]])])
  ]
}
