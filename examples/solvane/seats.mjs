// seats.mjs — a seat of the Solvane: one shell with bolsters that rise beside the legs and the ribs, a pleated panel of tan leather
// in it from the knees to the head, seams, the buckle beside the console. Millimetres.
import { block, body, cord, even, hull, skin, stitches, STUFF } from './cabin-kit.mjs'

const { hide, dark, thread, soft, metal, bright, black, belt, rubber } = STUFF, { hypot } = Math
// Where the panel runs, from under the knees over the seat and up the back round the head: [x, y, half the panel's width, how high
// the bolsters stand, half the seat's width, how thick it is there].
const LINE = [
  [172, 182, 112, 0, 196, 16], [208, 232, 118, 8, 206, 22], [214, 290, 119, 20, 212, 28], [178, 320, 118, 42, 215, 42], [119, 323, 116, 66, 217, 66], [21, 313, 115, 84, 218, 96], [-80, 296, 115, 92, 218, 104], [-150, 287, 115, 97, 218, 100], [-215, 300, 115, 104, 218, 92], [-265, 328, 114, 110, 218, 88],
  [-303, 374, 113, 114, 218, 86], [-327, 450, 113, 114, 218, 84], [-346, 552, 113, 112, 219, 80], [-373, 652, 112, 108, 219, 76], [-405, 765, 109, 100, 215, 73], [-437, 862, 104, 82, 203, 70], [-461, 950, 95, 52, 178, 64], [-483, 1028, 84, 26, 144, 60], [-504, 1094, 73, 14, 121, 62], [-522, 1134, 66, 9, 109, 58],
  [-547, 1157, 58, 5, 99, 40], [-574, 1156, 51, 2, 90, 24], [-590, 1134, 46, 0, 84, 12], [-590, 1108, 42, 0, 76, 6], [-572, 1086, 38, 0, 66, 4]
]
const facing = LINE.map((_, i) => { const [a, b] = [LINE[Math.max(0, i - 1)], LINE[Math.min(LINE.length - 1, i + 1)]], [u, v] = [b[0] - a[0], b[1] - a[1]], l = hypot(u, v); return [v / l, -u / l] })
/** The point `out` of the panel's line at station k (between stations too), `z` beside its middle. */
const on = (k, out, z) => { const i = Math.min(LINE.length - 2, Math.floor(k)), t = k - i, at = j => [LINE[j][0] + facing[j][0] * out, LINE[j][1] + facing[j][1] * out], [a, b] = [at(i), at(i + 1)]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z] }
const between = (k, n) => { const i = Math.min(LINE.length - 2, Math.floor(k)); return LINE[i][n] + (LINE[i + 1][n] - LINE[i][n]) * (k - i) }

export function seat (name, side) {
  const c = side * 355, own = list => list.map(([x, y, z]) => [x, y, c + z])
  const shell = LINE.map(([, , wide, high, out, deep], k) => {
    const half = [[0, -10], [wide - 4, -7], [wide + 3, high * 0.1 - 2], [wide + (out - wide) * 0.24, high * 0.7 + 1], [wide + (out - wide) * 0.5, high + 2], [wide + (out - wide) * 0.76, high * 0.9 + 1], [out - 3, high * 0.52], [out, -deep * 0.1], [out - 4, -deep * 0.55], [out - 20, -deep * 0.92], [out * 0.55, -deep], [0, -deep]]
    return own([...half.map(([z, h]) => on(k, h, z)), ...half.slice(1, -1).reverse().map(([z, h]) => on(k, h, -z)), on(k, -10, 0)])
  })
  // The panel, a padded pleat every hand's breadth less two fingers; plain at the knees' edge and at the head.
  const rows = [], FROM = 1.6, TO = 21, line = []; let far = 0
  for (let k = FROM; k <= TO + 1e-9; k += 0.05) { const p = on(k, 0, 0), q = line.at(-1)?.p ?? p; far += hypot(p[0] - q[0], p[1] - q[1]); line.push({ k, p, far }) }
  const at = s => { const n = Math.max(1, line.findIndex(one => one.far >= s)); const [a, b] = [line[n - 1], line[n]]; return a.k + (b.k - a.k) * (s - a.far) / (b.far - a.far) }, PLEATS = 22, pitch = far / PLEATS, seams = []
  for (let n = 0; n <= PLEATS; n++) { if (n && n < PLEATS) seams.push(at(n * pitch)); for (const [t, up] of n < PLEATS ? [[0, 0], [0.16, 4], [0.5, 6.5], [0.84, 4]] : [[0, 0]]) { const k = at(Math.min(far - 0.001, (n + t) * pitch)), w = between(k, 2); rows.push(own([-1, -0.94, -0.5, 0, 0.5, 0.94, 1, -1].map((u, i) => on(k, i === 0 || i > 5 ? -7 : up + 1 - Math.abs(u) * 2, u * w)))) } }
  const rim = s => own(Array.from({ length: 41 }, (_, i) => FROM + (TO - FROM) * i / 40).map(k => on(k, -0.5, s * (between(k, 2) + 1))))
  const crest = s => own(Array.from({ length: 30 }, (_, i) => 2 + (17.5 - 2) * i / 29).map(k => { const [w, h, o] = [2, 3, 4].map(n => between(k, n)); return on(k, h * 0.72 + 2.2, s * (w + (o - w) * 0.25)) }))
  const inner = s => ([x, y, z]) => { const [u, v] = y > 380 ? [0.75, 0.2] : [0.1, 0.8]; return [u, v, -s * 0.7] }
  const rail = z => block(`${name} rail ${z > 0 ? 'right' : 'left'}`, metal, [680, 20, 26], 5, [-200, 188, c + z]), hip = -side // the buckle stands towards the console
  return { name, group: [
    body(`${name} shell`, dark, hull(shell).reverse()), body(`${name} panel`, hide, hull(rows).reverse()), body(`${name} piping`, black, cord(rim(1), 3.2), cord(rim(-1), 3.2)),
    body(`${name} stitches`, thread, ...[1, -1].flatMap(s => stitches(crest(s), { up: inner(s) }))), body(`${name} seams`, thread, ...seams.filter(k => k < 18.5).flatMap(k => { const w = between(k, 2) - 7, [nx, ny] = facing[Math.round(k)]; return stitches(own([on(k, 0.9, -w), on(k, 0.9, 0), on(k, 0.9, w)]), { pitch: 13, long: 8, up: [nx, ny, 0] }) })),
    block(`${name} base`, soft, [560, 28, 330], 8, [-105, 211, c], { bevel: 4 }), rail(106), rail(-106),
    body(`${name} lever`, metal, cord(even([[150, 205, c - side * 60], [215, 200, c - side * 60], [222, 200, c], [215, 200, c + side * 60], [150, 205, c + side * 60]], 24), 5)),
    block(`${name} belt reel`, soft, [78, 96, 40], 14, [-502, 292, side * 652], { bevel: 5 }), // the buckle on its stalk
    { name: `${name} buckle`, at: [-0.155, 0.35, (c + hip * 223) / 1000], turn: [0, 0, 8], group: [block(`${name} buckle itself`, soft, [44, 78, 16], 7, [0, 24, 0], { bevel: 4 }), block(`${name} buckle button`, belt, [30, 9, 12], 3, [0, 62, 0]), body(`${name} buckle stalk`, rubber, cord([[0, -130, 0], [2, -60, 0], [0, -10, 0]], 7))] }
  ] }
}
/** The belt beside a seat: down its pillar to the reel, its tongue half way. It hangs from the roof and goes with it. */
export const belts = () => [1, -1].map(side => { const name = `Roof belt ${side > 0 ? 'right' : 'left'}`; return { name, group: [
  skin(`${name} strap`, belt, even([[-505, 1078, side * 648], [-505, 1050, side * 652], [-503, 800, side * 654], [-502, 560, side * 654], [-502, 330, side * 653]], 60).map(([x, y, z]) => [[x + 23 * side, y, z], [x, y, z - side * 1.5], [x - 23 * side, y, z]])),
  block(`${name} loop`, soft, [66, 26, 10], 8, [-505, 1082, side * 650], { bevel: 3 }), block(`${name} tongue`, bright, [54, 34, 5], 6, [-503, 720, side * 654], { bevel: 1 })
] } })
