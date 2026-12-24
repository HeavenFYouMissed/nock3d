// door-frame.mjs — what one sees of a doorway of the Solvane when its door stands open: a rubber seal all the way round, the trim of
// the pillar behind the door, and the plug that closes the end of the door under its window. Millimetres; the right side, or its mirror.
import { across, body, cord, even, hull, STUFF, table } from './cabin-kit.mjs'
import { DOOR, DOOR_GLASS } from './shell.mjs'

const { dark, black } = STUFF
/** The rear edge of the doorway, height → x and z: along the door's own outline, then along the free edge of its glass. */
const EDGE = [[700, -520, 941], [738, -508, 941], [794, -495, 935], [817, -477, 924], [837, -457, 888], [852, -455, 865], [904, -454, 836], [950, -442, 808], [1000, -456, 786], [1050, -469, 764], [1100, -483, 740], [1150, -496, 713], [1204, -511, 677]]
const X = table(EDGE.map(([y, x]) => [y, x])), Z = table(EDGE.map(([y, , z]) => [y, z])), DEEP = table([[700, 152], [835, 150], [900, 122], [1000, 84], [1204, 66]])
/** How far the trim keeps under the skin where that falls away steeply. */
const UNDER = table([[770, 0], [805, 20], [880, 18], [935, 0]])
const sided = (s, sheets) => s > 0 ? sheets : sheets.map(across)

/** `window`: the middle of the frame round the door's glass, [x, y, z] in metres. */
export function doorFrame (label, window) {
  const s = label === 'right' ? 1 : -1, over = DOOR_GLASS.map(([x, y]) => [x, y]).filter(([x, y]) => x > -400 && y > 950 || x > 500 && y > 850)
  const deepAt = table(window.filter(([x, y]) => y > (x > 0.5 ? 0.852 : 0.95)).map(([x, , z]) => [x * 1000, z * 1000]).sort((a, b) => a[0] - b[0]))
  over.sort((a, b) => b[0] - a[0]) // from the foot of the windscreen's post over the top, then down the pillar, along the sill and up again at the hinges
  // The door's own front end swings in a little as it opens: there the seal keeps out of its way.
  const low = DOOR.filter(([, y]) => y < 780).map(([x, y, z]) => { const l = Math.hypot(x, y - 550), k = x > 480 && y > 330 ? 1 : 0; return [x - x / l * (17 + 12 * k), y - (y - 550) / l * 17, k ? 790 : z - 74] })
  const turn = low.findIndex(([x], i) => i && x > 480 && low[i - 1][0] <= 480), first = low.findIndex(([x]) => x < 0), pillar = [1185, 1140, 1090, 1040, 990, 940, 890, 840].map(y => [X(y) + (y > 920 ? 8 : -8), y, Z(y) - (y > 920 ? 24 : 78)])
  const ring = even([...over.map(([x, y]) => [x, y, deepAt(x) - 13]), ...pillar, ...low.slice(first, turn), ...low.slice(turn), ...low.slice(0, first).filter(([, y]) => y < 760)], 22, true)
  const rows = Array.from({ length: 34 }, (_, i) => 735 + (1206 - 735) * i / 33).map(y => { const f = X(y) + 8 * Math.min(1, Math.max(0, (y - 905) / 45)) - 9 * Math.min(1, Math.max(0, (860 - y) / 60)), x = X(y), z = Z(y), d = DEEP(y), k = UNDER(y); return [[f - 8 - k / 3, y, z - 14 - k], [f - 2, y, z - 18 - k], [f - 2, y, z - d + 12], [Math.min(x - 8, f - 5), y, z - d + 2], [x - 20, y, z - d], [x - 62, y, z - d - 1], [x - 64, y, z - d + 6], [x - 26, y, z - d + 14], [x - 16, y, z - 44 - k], [f - 8 - k / 3, y, z - 14 - k]] })
  return [body(`Door seal ${label}`, black, ...sided(s, [cord(ring, 6.5, { closed: true, n: 8 })])), body(`Pillar trim ${label}`, dark, ...sided(s, [hull(rows)])), postFoot(label)]
}
/** The skins end here in a straight line, under the foot of the windscreen's post: seen from above, [x, z] in metres on the right side. */
export const POST_FOOT = [[0.55, 0.752], [0.644, 0.752], [0.644, 0.808], [0.55, 0.808]]
/** The moulded foot of the windscreen's post: a low step for the door's window to land on, and a flat lap over the body ahead of it. */
export function postFoot (label) {
  const lap = table([[728, 842], [745, 841], [760, 842], [780, 843.5], [800, 844.5], [820, 845]]), low = table([[752, 836], [775, 834], [790, 831], [812, 829]]), back = table([[748, 640], [758, 611], [808, 611], [812, 640]])
  const rows = [728, 736, 744, 748, 753, 758, 768, 778, 788, 798, 808, 812, 818].map(z => { const t = lap(z), b = Math.min(low(z), t), x = back(z), rise = z < 740 ? 4 : 0; return [[x, b - 16, z], [x, b - 3, z], [x + 3, b, z], [Math.max(x + 4, 636), b + (x > 630 ? 2 : 0), z], [641, t + 2 + rise, z], [646, t + 3.5 + rise / 2, z], [662, t + 3.5, z], [668, t + 1, z], [670, t - 6, z], [670, b - 16, z], [x, b - 16, z]] })
  return body(`Post foot ${label}`, dark, ...sided(label === 'right' ? 1 : -1, [hull(rows)]))
}
/** Goes with the door. */
export function doorPlug (label) {
  const ring = x => [[770, 775], [800, 700], [860, 694], [890, 712], [899, 770], [896, 796], [868, 802], [830, 812], [790, 822], [770, 775]].map(([y, z]) => [x + Math.max(0, 850 - z) * 0.1, y, z])
  return body(`Door plug ${label}`, dark, ...sided(label === 'right' ? 1 : -1, [hull([ring(-450), ring(-447), ring(-392)])]))
}
