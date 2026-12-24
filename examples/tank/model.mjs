// A battle tank on the move. Metres and seconds. Front +x, up +y, right +z.
// It stays where it is and the ground goes by. Everything that rolls is worked out from one number, the speed, and from
// the length of one track link, so nothing slips and the whole scene comes round after three laps of the track.

/** What a person asks for. Change a number, save, and it changes while the tank drives on. */
export const SETTINGS = {
  gunLength: 4.6, // metres, from the turret to the muzzle
  turretSize: 1, // 1 as built, 1.2 a fifth bigger
  paint: 'woodland', // woodland, desert or winter
  speed: 2 // metres a second
}

const PAINTS = {
  woodland: { base: '#6b7549', patch: '#8a7a50', dust: '#9a8a68', number: '#ece6d2' },
  desert: { base: '#b89f6c', patch: '#8f6f48', dust: '#c4ae82', number: '#3f3d3a' },
  winter: { base: '#d9dcd6', patch: '#8b938c', dust: '#a89c86', number: '#a8352c' }
}

const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')

export function buildTank (settings = {}) {
const { gunLength: GUN_LENGTH, turretSize: TURRET_SIZE, paint: PAINT, speed: SPEED } = { ...SETTINGS, ...settings }
const paint = PAINTS[PAINT] || PAINTS.woodland
const G = paint.base, G2 = mix(G, '#33372c', 0.22), G3 = mix(G, '#ffffff', 0.07) // the paint, in shade and in light
const HUB = mix(G, paint.dust, 0.5), HUB2 = mix(HUB, '#33372c', 0.2) // wheels, dusty and in one colour
const LOW = mix(G, paint.dust, 0.42), LOW2 = mix(G2, paint.dust, 0.5) // the same lower down, under dust
const TR = '#5b554c', RB = '#45464a', GM = '#4b4f55', CV = '#8a7f5c', WD = '#9a7348'
const camo = { kind: 'camo', color: paint.patch, size: 1.5, amount: 0.42 }
const dusty = { kind: 'camo', color: paint.dust, size: 0.7, amount: 0.5 }
const PATTERN = new Map([[G, camo], [G2, camo], [G3, camo], [LOW, dusty], [LOW2, dusty]])
const D = 180 / Math.PI
const P = (shape, name, o) => { const part = { name, shape, material: 'matte', color: G, ...o }; const pattern = PATTERN.get(part.color); return pattern && part.material === 'matte' ? { ...part, pattern } : part }
const box = (n, size, at, o = {}) => P('box', n, { size, at, ...o })
const cyl = (n, radius, height, at, o = {}) => P('cylinder', n, { radius, height, at, ...o })
const rod = (n, radius, from, to, o = {}) => P('cylinder', n, { radius, from, to, ...o })
const ext = (n, outline, depth, at, o = {}) => P('extrude', n, { outline, depth, at, bevel: 0, ...o })
const tube = (n, path, radius, o = {}) => P('tube', n, { path, radius, ...o })
const grp = (name, group, o = {}) => ({ name, group, ...o })
const steel = { material: 'satin', color: '#77736a' }, gun = { material: 'satin', color: '#565b62' }, rub = { material: 'rubber', color: RB }
const glass = { material: 'glass', color: '#8fc4d8' }

// ---------- the track and the numbers everything rolls by ----------
const TZ = 1.33, TH = 0.022, PAD = 0.02 // the track's middle, half a link's thickness, a rubber pad's height
const LINKS = 84, TEETH = 14 // six turns of the sprocket a lap
const STEPS = 4 // points on the way per link: 336 in all, under the viewer's 400
const WHEEL_LINKS = 14, ROLLER_LINKS = 4 // links that pass in one turn of a road wheel, of a return roller
const EX = 2.95, EY = 0.72
const turnOf = links => links * pitch / (2 * Math.PI) // the radius a wheel rolls at when so many links pass in a turn
let pitch = 0.144, SR, WR, RR, WY, lap // a link's length; the radii of sprocket and idler, road wheel and roller; the wheels' height

/** The way the pins go round, clockwise from the right side: a belt pulled round the wheels, sagging between its rollers. */
function route () {
  SR = turnOf(TEETH); WR = turnOf(WHEEL_LINKS) - TH; RR = turnOf(ROLLER_LINKS) - TH; WY = WR + 2 * TH + PAD
  const pts = []
  for (const [x, y, radius] of [[EX, EY, SR], [-EX, EY, SR], [2, WY, WR + TH], [-2, WY, WR + TH]]) for (let i = 0; i < 1440; i++) pts.push([x + radius * Math.cos(i * Math.PI / 720), y + radius * Math.sin(i * Math.PI / 720)])
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = ps => { const h = []; for (const p of ps) { while (h.length > 1 && cr(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p) } h.pop(); return h }
  const hull = [...half(pts), ...half([...pts].reverse())].reverse()
  // Evenly spaced points along a line that comes back to its start.
  const even = (line, count, bend = y => y) => {
    const c = [...line, line[0]], L = [0]
    for (let i = 1; i < c.length; i++) L.push(L[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]))
    const out = []
    for (let k = 0, j = 0; k < count; k++) { const s = L.at(-1) * k / count; while (L[j + 1] < s) j++; const f = (s - L[j]) / (L[j + 1] - L[j]); out.push([0, 1].map(a => c[j][a] + f * (c[j + 1][a] - c[j][a]))) }
    return [out, L.at(-1)]
  }
  const sup = [-EX, -1.6, 0, 1.6, EX]
  const sag = p => { if (p[1] < EY + SR - 1e-4 || Math.abs(p[0]) >= EX) return p; const i = sup.findIndex(x => x > p[0]), f = (p[0] - sup[i - 1]) / (sup[i] - sup[i - 1]); return [p[0], p[1] - 0.03 * Math.sin(Math.PI * f) ** 2] }
  return even(even(hull, 3000)[0].map(sag), LINKS * STEPS)
}
let loop
for (let i = 0; i < 40; i++) { [loop, lap] = route(); pitch = lap / LINKS }
const LAP = lap / SPEED // seconds the track takes to go round
const ROUND = 3 * LAP // seconds until every wheel, link and stone stands as it did: 252 links, 18 and 63 turns
/** About `seconds`, but coming round with the rest. */
const beat = seconds => seconds < ROUND ? ROUND / Math.round(ROUND / seconds) : ROUND * Math.round(seconds / ROUND)
const roll = links => ({ type: 'spin', axis: 'z', speed: -SPEED / (links * pitch) }) // a wheel that many links go round
/** Something carried along by the track, `ahead` links further on: its own x points in, its y the way the track goes. */
const LAPS = (ahead, z) => {
  const n = loop.length, shift = Math.round(ahead * STEPS)
  return { type: 'flow', closed: true, align: true, count: LINKS, period: LAP, path: loop.map((_, i) => { const [x, y] = loop[(i + shift + n) % n]; return [x, y, z] }) }
}
const h = pitch / 2 - 0.007
const lie = outline => outline.map(([along, out]) => [-out, along]) // drawn along the link, laid along the track
const shoeO = [[-h, -TH], [h, -TH], [h, TH * 0.6], [h - 0.02, TH], [0.022, TH], [0.012, 0.043], [-0.012, 0.043], [-0.022, TH], [-h + 0.02, TH], [-h, TH * 0.6]]
const padO = [[pitch * 0.1, TH - 0.002], [pitch * 0.44, TH - 0.002], [pitch * 0.42, TH + PAD], [pitch * 0.12, TH + PAD]]
const hornO = [[-0.045, -TH + 0.002], [0.045, -TH + 0.002], [0.018, -TH - 0.083], [-0.018, -TH - 0.083]]
const track = grp('Track', [
  ext('Track shoes', lie(shoeO), 0.44, undefined, { color: TR, move: LAPS(0, TZ) }),
  ext('Track pads outside', lie(padO), 0.17, undefined, { ...rub, move: LAPS(0, TZ + 0.115) }),
  ext('Track pads inside', lie(padO), 0.17, undefined, { ...rub, move: LAPS(0, TZ - 0.115) }),
  ext('Track guide horns', lie(hornO), 0.045, undefined, { color: TR, move: LAPS(0, TZ) }),
  cyl('Track pins', 0.017, 0.53, undefined, { axis: 'z', ...steel, move: LAPS(-0.5, TZ) }),
])
// The tooth that stands between two pins now.
const inward = Array.from({ length: LINKS }, (_, k) => loop[k * STEPS]).filter(p => p[0] < -EX).map(p => Math.atan2(p[1] - EY, p[0] + EX))
const bestTooth = inward.sort((a, b) => Math.PI - Math.abs(a) - (Math.PI - Math.abs(b)))[0]
const ring8 = (n, r, z, count, o = {}) => cyl(n, 0.018, 0.03, [r, 0, z], { axis: 'z', ...steel, around: { count, axis: 'z', center: [0, 0, z] }, ...o })
const halfWheel = (n, z) => [
  P('pipe', n + ' tyre', { axis: 'z', radius: WR, innerRadius: 0.285, height: 0.185, round: 0.015, at: [0, 0, z], ...rub }),
  P('pipe', n + ' rim', { axis: 'z', radius: 0.287, innerRadius: 0.245, height: 0.17, at: [0, 0, z], color: HUB2 }),
]
const roadWheel = grp('Road wheels', [
  ...halfWheel('Outer wheel', 0.135), ...halfWheel('Inner wheel', -0.135),
  P('lathe', 'Outer wheel dish', { axis: 'z', profile: [[0, 0.02], [0.25, 0.02], [0.25, 0.05], [0.2, 0.06], [0.13, 0.11], [0, 0.11]], at: [0, 0, 0.06], color: HUB }),
  cyl('Inner wheel dish', 0.25, 0.04, [0, 0, -0.1], { axis: 'z', color: HUB2 }),
  cyl('Wheel hub', 0.085, 0.09, [0, 0, 0.2], { axis: 'z', round: 0.015, color: HUB }),
  cyl('Hub cap', 0.045, 0.02, [0, 0, 0.253], { axis: 'z', ...steel }),
  ring8('Wheel bolts', 0.165, 0.155, 8),
  cyl('Wheel axle', 0.05, 0.5, [0, 0, -0.07], { axis: 'z', ...steel }),
], { at: [-2, WY, TZ], repeat: { count: 6, step: [0.8, 0, 0] }, move: roll(WHEEL_LINKS) })
const arms = grp('Suspension', [
  rod('Swing arm', 0.055, [-2, WY, 1.035], [-1.62, 0.6, 1.035], { color: HUB2, repeat: { count: 6, step: [0.8, 0, 0] } }),
  cyl('Arm pivot', 0.085, 0.12, [-1.62, 0.6, 1.03], { axis: 'z', color: HUB2, repeat: { count: 6, step: [0.8, 0, 0] } }),
])
const pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)], step = 2 * Math.PI / TEETH
const gearO = Array.from({ length: TEETH }, (_, i) => [[SR - 0.035, -0.32], [SR - 0.01, -0.2], [SR + 0.035, -0.1], [SR + 0.035, 0.1], [SR - 0.01, 0.2], [SR - 0.035, 0.32]].map(([r, f]) => pol(r, (i + f) * step))).flat()
const ringO = Array.from({ length: 32 }, (_, i) => pol(0.21, i * Math.PI / 16))
const sprocket = grp('Drive sprocket', [
  ext('Sprocket ring', gearO, 0.035, [0, 0, 0.243], { holes: [ringO], mirror: 'z', turn: [0, 0, bestTooth * D], ...steel }),
  cyl('Sprocket drum', 0.235, 0.36, [0, 0, 0], { axis: 'z', color: HUB2 }),
  cyl('Sprocket plate', 0.25, 0.025, [0, 0, 0.215], { axis: 'z', mirror: 'z', color: HUB }),
  P('lathe', 'Sprocket hub', { axis: 'z', profile: [[0, 0], [0.15, 0], [0.13, 0.05], [0.07, 0.075], [0, 0.075]], at: [0, 0, 0.225], color: HUB }),
  ring8('Sprocket bolts', 0.18, 0.235, 10),
  cyl('Final drive', 0.2, 0.18, [0, 0, -0.29], { axis: 'z', color: HUB2 }),
], { at: [-EX, EY, TZ], move: roll(TEETH) })
const idler = grp('Idler', [
  P('pipe', 'Idler rim', { axis: 'z', radius: SR - TH, innerRadius: 0.25, height: 0.17, at: [0, 0, 0.125], mirror: 'z', round: 0.01, ...steel }),
  cyl('Idler disc', 0.252, 0.03, [0, 0, 0.12], { axis: 'z', mirror: 'z', color: HUB }),
  box('Idler ribs', [0.2, 0.035, 0.05], [0.16, 0, 0.155], { color: HUB2, around: { count: 6, axis: 'z', center: [0, 0, 0.155] } }),
  cyl('Idler hub', 0.085, 0.12, [0, 0, 0.18], { axis: 'z', round: 0.015, color: HUB }),
  cyl('Idler axle', 0.05, 0.52, [0, 0, -0.12], { axis: 'z', ...steel }),
], { at: [EX, EY, TZ], move: roll(TEETH) })
const crank = rod('Idler crank', 0.065, [EX, EY, TZ - 0.27], [EX - 0.32, EY + 0.02, TZ - 0.27], { color: HUB2 })
const rollers = [-1.6, 0, 1.6].map((x, i) => grp('Return roller ' + (i + 1), [
  cyl('Roller tyre ' + (i + 1), RR, 0.14, [0, 0, 0.115], { axis: 'z', mirror: 'z', round: 0.01, ...rub }),
  cyl('Roller hub ' + (i + 1), 0.05, 0.02, [0, 0, 0.19], { axis: 'z', ...steel }),
  cyl('Roller bolts ' + (i + 1), 0.009, 0.02, [0.068, 0, 0.19], { axis: 'z', ...steel, around: { count: 5, axis: 'z', center: [0, 0, 0.19] } }),
  cyl('Roller axle ' + (i + 1), 0.032, 0.56, [0, 0, -0.1], { axis: 'z', ...steel }),
], { at: [x, EY + SR - TH - RR, TZ], move: roll(ROLLER_LINKS) }))
const FY = 1.14, FT = 0.03, FTOP = FY + FT
const skirts = grp('Side skirts', [0, 1, 2, 3, 4].map(i => { const x = -1.94 + i * 0.97, n = 'Skirt ' + (i + 1); return grp(n, [
  box(n + ' panel', [0.95, 0.1, 0.022], [0, 0.085, 0], { round: 0.006, color: i % 2 ? LOW : LOW2 }),
  box(n + ' hinges', [0.09, 0.05, 0.016], [0.3, 0.125, 0.017], { mirror: 'x', color: LOW2 }),
  cyl(n + ' bolts', 0.012, 0.014, [-0.4, 0.06, 0.016], { axis: 'z', ...steel, repeat: { count: 5, step: [0.2, 0, 0] } }),
], { at: [x, 1.022, 1.71] }) }))
const fender = grp('Fender', [
  box('Fender plate', [6.9, FT, 0.72], [0, FY + FT / 2, 1.34], { color: LOW }),
  box('Fender lip', [6.9, 0.05, 0.02], [0, FTOP - 0.01, 1.7], { color: LOW2 }),
  ext('Front mudguard', [[0, 0], [0.03, 0], [0.27, -0.13], [0.36, -0.3], [0.335, -0.3], [0.25, -0.15], [0, -0.03]], 0.68, [3.44, FTOP, 1.35], { color: LOW }),
  ext('Rear mudguard', [[0, 0], [-0.03, 0], [-0.17, -0.08], [-0.19, -0.13], [-0.165, -0.13], [-0.15, -0.1], [0, -0.03]], 0.68, [-3.44, FTOP, 1.35], { color: LOW }),
  box('Rear mud flap', [0.018, 0.3, 0.62], [-3.62, 0.91, 1.35], rub),
])
const running = grp('Running gear', [track, roadWheel, arms, sprocket, idler, crank, ...rollers], { mirror: 'z' })

// ---------- hull ----------
const DECK = 1.70, GX0 = 1.75, GX1 = 3.42, GY1 = 1.2
const sec = (x, w, b, t, taper) => ({ x, width: w, height: t - b, y: (t + b) / 2, round: 0, taper })
const gA = Math.atan2(DECK - GY1, GX1 - GX0)
const hw = y => 1.25 - 0.125 * (y - FTOP + 0.01) / (DECK - FTOP + 0.01)       // half width of the upper hull at a height
const ltub = [[-3.3, 1.18], [-3.3, 0.95], [-2.95, 0.42], [2.65, 0.42], [3.42, 0.98], [3.42, 1.18]]
const nA = Math.atan2(0.98 - 0.42, 3.42 - 2.65), nMid = [3.035, 0.70]
const shackle = (n, z) => grp(n, [
  box(n + ' lug', [0.14, 0.12, 0.05], [0.04, 0, 0], { round: 0.02, color: G2 }),
  P('torus', n + ' ring', { radius: 0.065, tube: 0.017, axis: 'z', turn: undefined, at: [0.1, -0.05, 0], ...steel }),
].map(p => { delete p.turn; return p }))
const headlight = grp('Headlight', [
  box('Headlight foot', [0.1, 0.1, 0.1], [0, 0.04, 0], { color: G2 }),
  cyl('Headlight body', 0.1, 0.13, [0, 0.14, 0], { axis: 'x', round: 0.02, color: G2 }),
  cyl('Headlight lens', 0.088, 0.018, [0.068, 0.14, 0], { axis: 'x', material: 'glow', color: '#fff1c4' }),
  tube('Headlight guard', [[0.13, -0.01, -0.13], [0.13, 0.2, -0.13], [0.13, 0.27, -0.08], [0.13, 0.27, 0.08], [0.13, 0.2, 0.13], [0.13, -0.01, 0.13]], 0.011, { color: G2 }),
  tube('Headlight guard top', [[0.13, 0.27, 0], [0, 0.26, 0], [-0.13, 0.2, 0], [-0.14, -0.01, 0]], 0.011, { color: G2 }),
], { at: [0.45, 0, 0.92], turn: [0, 0, gA * D], mirror: 'z' })
const periscope = (n, at, o = {}) => grp(n, [
  box(n + ' body', [0.11, 0.09, 0.17], [0, 0.045, 0], { round: 0.012, color: G2 }),
  box(n + ' glass', [0.012, 0.045, 0.13], [0.056, 0.052, 0], glass),
], { at, ...o })
const spareLink = (n, o) => grp(n, [
  ext(n + ' shoe', shoeO.map(([a, b]) => [a, b]), 0.42, [0, TH, 0], { color: TR }),
  box(n + ' pads', [pitch * 0.3, 0.02, 0.16], [pitch * 0.27, 2 * TH + 0.008, 0.11], { ...rub, mirror: 'z' }),
], o)
const glacis = grp('Glacis fittings', [
  headlight,
  cyl('Driver hatch ring', 0.31, 0.03, [-0.42, 0.012, 0.45], { color: G2 }),
  cyl('Driver hatch', 0.27, 0.05, [-0.42, 0.045, 0.45], { round: 0.015, color: G3 }),
  tube('Driver hatch handle', [[-0.5, 0.06, 0.38], [-0.5, 0.1, 0.4], [-0.5, 0.1, 0.5], [-0.5, 0.06, 0.52]], 0.01, steel),
  box('Driver hatch hinge', [0.1, 0.06, 0.2], [-0.42, 0.035, 0.75], { round: 0.01, color: G2 }),
  periscope('Driver periscope centre', [-0.04, 0, 0.45]),
  periscope('Driver periscope left', [-0.09, 0, 0.22], { turn: [0, 28, 0] }),
  periscope('Driver periscope right', [-0.09, 0, 0.68], { turn: [0, -28, 0] }),
  box('Splash board', [0.025, 0.1, 1.08], [0.3, 0.045, 0.5], { turn: [0, 16, 0], mirror: 'z', color: G2 }),
  cyl('Glacis bolts', 0.018, 0.02, [0.72, 0.006, -0.96], { ...steel, repeat: { count: 13, step: [0, 0, 0.16] } }),
  grp('Glacis spare links', [0, 1, 2, 3].map(i => spareLink('Glacis spare link ' + (i + 1), { at: [-0.62 + i * (pitch + 0.004), 0, -0.42] })).concat(
    box('Spare link clamp', [0.7, 0.03, 0.035], [-0.385, 0.055, -0.42], { color: G2 }),
    )),
  tube('Glacis grab handle', [[0.4, 0, -0.62], [0.4, 0.07, -0.6], [0.4, 0.07, -0.4], [0.4, 0, -0.38]], 0.012, steel),
], { at: [(GX0 + GX1) / 2, (DECK + GY1) / 2, 0], turn: [0, 0, -gA * D] })
const nose = grp('Nose fittings', [
  { ...shackle('Front tow hook'), at: [0.1, 0.02, 0.72], turn: [0, 0, 90], mirror: 'z' },
  cyl('Nose bolts', 0.018, 0.02, [-0.3, 0, -0.8], { axis: 'y', ...steel, repeat: { count: 9, step: [0, 0, 0.2] } }),
], { at: [0, 0, 0] })
const grille = (n, x, z, L, W, count) => grp(n, [
  box(n + ' well', [L, 0.012, W], [0, 0.004, 0], { material: 'satin', color: '#3d4045' }),
  box(n + ' side frame', [L + 0.05, 0.05, 0.035], [0, 0.02, W / 2], { mirror: 'z', color: G2 }),
  box(n + ' end frame', [0.035, 0.05, W + 0.035], [L / 2, 0.02, 0], { mirror: 'x', color: G2 }),
  box(n + ' slats', [0.022, 0.05, W - 0.02], [-L / 2 + L / (count + 1), 0.028, 0], { color: G, turn: [0, 0, 28], repeat: { count, step: [L / (count + 1), 0, 0] } }),
], { at: [x, DECK, z] })
const engineDeck = grp('Engine deck', [
  grille('Right grille', -2.85, 0.56, 0.72, 0.8, 11), grille('Left grille', -2.85, -0.56, 0.72, 0.8, 11),
  box('Engine access panel', [0.62, 0.022, 1.7], [-2.08, DECK + 0.008, 0], { round: 0.006, color: G3 }),
  cyl('Engine panel bolts', 0.016, 0.03, [-2.34, DECK + 0.012, -0.78], { ...steel, repeat: { count: 9, step: [0, 0, 0.195] } }),
  cyl('Fuel filler cap', 0.075, 0.05, [-1.62, DECK + 0.02, 0.98], { round: 0.012, mirror: 'z', color: G2 }),
  tube('Engine deck handles', [[-1.95, DECK, 0.45], [-1.95, DECK + 0.06, 0.47], [-1.95, DECK + 0.06, 0.63], [-1.95, DECK, 0.65]], 0.011, { ...steel, mirror: 'z' }),
])
// the deck is flat, so that everything on it sits true
const boxBin = (n, x, L, z = 1.46, H = 0.27) => grp(n, [
  box(n + ' body', [L, H, 0.36], [0, H / 2, 0], { round: 0.015, color: G }),
  box(n + ' lid', [L + 0.02, 0.03, 0.385], [0, H + 0.01, 0], { round: 0.008, color: G3 }),
  box(n + ' latches', [0.045, 0.08, 0.018], [L * 0.28, H - 0.03, 0.188], { ...steel, mirror: 'x' }),
  box(n + ' rib', [0.03, H - 0.05, 0.012], [0, H / 2 - 0.02, 0.183], { color: G2 }),
], { at: [x, FTOP, z] })
const cable = (n, s) => { const y = 1.585, z = s * (hw(y) + 0.03); return grp(n, [
  tube(n + ' rope', [[1.5, y, z], [0.9, y, z], [0, y - 0.008, z], [-1, y, z], [-2, y - 0.008, z], [-2.75, y, z]], 0.024, steel),
  P('torus', n + ' front eye', { radius: 0.05, tube: 0.018, axis: 'z', at: [1.565, y, z], ...steel }),
  P('torus', n + ' rear eye', { radius: 0.05, tube: 0.018, axis: 'z', at: [-2.815, y, z], ...steel }),
  cyl(n + ' ferrules', 0.034, 0.12, [1.44, y, z], { axis: 'x', ...gun, repeat: { count: 2, step: [-4.13, 0, 0] } }),
  box(n + ' clips', [0.05, 0.09, 0.075], [1.05, y - 0.002, z - s * 0.008], { round: 0.01, color: G2, repeat: { count: 5, step: [-0.85, 0, 0] } }),
]) }
const tools = grp('Pioneer tools', [
  rod('Shovel handle', 0.018, [1.2, FTOP + 0.05, -1.36], [0.2, FTOP + 0.05, -1.36], { material: 'wood', color: WD }),
  ext('Shovel blade', [[0, -0.05], [0.05, -0.1], [0.24, -0.1], [0.32, 0], [0.24, 0.1], [0.05, 0.1], [0, 0.05]], 0.014, [1.18, FTOP + 0.05, -1.36], { ...gun, turn: [90, 0, 0] }),
  rod('Axe handle', 0.017, [1.05, FTOP + 0.05, -1.55], [0.3, FTOP + 0.05, -1.55], { material: 'wood', color: WD }),
  ext('Axe head', [[-0.035, -0.03], [0.035, -0.03], [0.07, 0.1], [-0.07, 0.1]], 0.035, [1.03, FTOP + 0.05, -1.55], { ...gun, turn: [90, 0, 0] }),
  rod('Crowbar', 0.014, [0.1, FTOP + 0.045, -1.3], [-1.1, FTOP + 0.045, -1.3], steel),
  rod('Sledge handle', 0.018, [0.0, FTOP + 0.055, -1.45], [-0.85, FTOP + 0.055, -1.45], { material: 'wood', color: WD }),
  box('Sledge head', [0.08, 0.085, 0.19], [-0.86, FTOP + 0.055, -1.45], { round: 0.01, ...gun }),
  rod('Track wrench', 0.016, [0.05, FTOP + 0.045, -1.6], [-1.1, FTOP + 0.045, -1.6], steel),
  P('pipe', 'Track wrench ring', { radius: 0.05, innerRadius: 0.026, height: 0.03, at: [-1.12, FTOP + 0.045, -1.6], ...steel }),
  box('Front tool clamps', [0.045, 0.075, 0.27], [0.9, FTOP + 0.035, -1.455], { round: 0.008, color: G2, repeat: { count: 2, step: [-0.5, 0, 0] } }),
  box('Rear tool clamps', [0.045, 0.08, 0.38], [-0.2, FTOP + 0.035, -1.455], { round: 0.008, color: G2, repeat: { count: 2, step: [-0.45, 0, 0] } }),
])
const jack = grp('Jack', [
  box('Jack base', [0.18, 0.2, 0.2], [0.26, 0.1, 0], { round: 0.02, ...gun }),
  cyl('Jack screw', 0.055, 0.5, [-0.05, 0.1, 0], { axis: 'x', ...steel }),
  cyl('Jack head', 0.075, 0.06, [-0.31, 0.1, 0], { axis: 'x', ...gun }),
  box('Jack strap', [0.05, 0.17, 0.16], [-0.12, 0.083, 0], { round: 0.01, color: G2 }),
], { at: [-2.95, FTOP, 1.46] })
const jerry = (n, at, o = {}) => grp(n, [
  box(n + ' can', [0.16, 0.42, 0.32], [0, 0.21, 0], { round: 0.03, color: CV }),
  box(n + ' rib', [0.172, 0.035, 0.25], [0, 0.22, 0], { round: 0.01, color: '#7d7353' }),
  box(n + ' handle', [0.03, 0.03, 0.2], [0, 0.45, 0], { round: 0.01, color: CV }),
  box(n + ' handle posts', [0.03, 0.05, 0.03], [0, 0.43, 0.08], { color: CV, mirror: 'z' }),
], { at, ...o })
const rear = grp('Rear fittings', [
  grp('Exhaust', [
    box('Exhaust housing', [0.16, 0.26, 0.52], [-0.07, 0, 0], { round: 0.025, color: G2 }),
    box('Exhaust louvres', [0.03, 0.018, 0.44], [-0.155, -0.09, 0], { color: G3, turn: [0, 0, 25], repeat: { count: 5, step: [0, 0.045, 0] } }),
    P('pipe', 'Exhaust pipe', { axis: 'x', radius: 0.065, innerRadius: 0.05, height: 0.22, at: [-0.22, 0.0, 0.17], mirror: 'z', material: 'satin', color: '#6b5a50' }),
  ], { at: [-3.42, 1.43, 0.72], mirror: 'z' }),
  grp('Tail light', [
    box('Tail light box', [0.07, 0.09, 0.16], [0, 0.045, 0], { round: 0.01, color: G2 }),
    box('Tail light lens', [0.014, 0.066, 0.135], [-0.037, 0.047, 0], { material: 'glow', color: '#d8402f' }),
  ], { at: [-3.38, FTOP, 1.5], mirror: 'z' }),
  box('Infantry phone box', [0.11, 0.24, 0.2], [-3.46, 1.44, 0.22], { round: 0.015, color: G3 }),
  box('Rear step', [0.12, 0.03, 0.34], [-3.45, 1.3, -0.2], { color: G2 }),
  { ...shackle('Rear tow hook'), at: [-3.33, 1.06, 0.7], turn: [0, 180, 0], mirror: 'z' },
  box('Tow pintle plate', [0.04, 0.2, 0.26], [-3.31, 1.06, 0], { color: G2 }),
  cyl('Tow pintle', 0.05, 0.16, [-3.4, 1.06, 0], { axis: 'x', ...steel }),
  P('torus', 'Tow pintle ring', { axis: 'z', radius: 0.06, tube: 0.018, at: [-3.5, 1.05, 0], ...steel }),
])
const hull = grp('Hull', [
  ext('Lower hull', ltub, 2.0, [0, 0, 0], { color: LOW2 }),
  P('loft', 'Upper hull', { sections: [sec(-3.42, 2.5, FTOP - 0.01, DECK, 0.1), sec(GX0, 2.5, FTOP - 0.01, DECK, 0.1), sec(GX1, 2.5, FTOP - 0.01, GY1, 0.01)], smooth: false, flat: true }),
  box('Nose lip', [0.05, 0.05, 2.5], [3.42, 1.175, 0], { round: 0.012, color: G2 }),
  glacis,
  grp('Lower nose', nose.group, { at: [nMid[0], nMid[1], 0], turn: [0, 0, nA * D - 180] }),
  engineDeck,
  boxBin('Right front bin', 1.35, 0.9), boxBin('Right middle bin', 0.35, 0.95), boxBin('Right rear bin', -0.7, 0.95),
  jerry('Right fuel can', [-1.4, FTOP, 1.46], { repeat: { count: 3, step: [-0.2, 0, 0] } }),
  jack,
  boxBin('Left front bin', 2.05, 0.7), boxBin('Left rear bin', -1.75, 0.95), boxBin('Left tail bin', -2.75, 0.85),
  tools, cable('Right tow cable', 1), cable('Left tow cable', -1),
  rear,
])
for (const p of hull.group) if (/^Left .*bin$/.test(p.name)) { p.at = [p.at[0], p.at[1], -p.at[2]]; p.turn = [0, 180, 0] }

// ---------- turret ----------
const DIGITS = { 1: [[0.1, 1], [0.4, 1], [0.4, 0], [0.2, 0], [0.2, 0.8], [0.1, 0.8]], 2: [[0, 1], [0.6, 1], [0.6, 0.41], [0.2, 0.41], [0.2, 0.19], [0.6, 0.19], [0.6, 0], [0, 0], [0, 0.6], [0.4, 0.6], [0.4, 0.81], [0, 0.81]], 4: [[0, 1], [0.2, 1], [0.2, 0.5], [0.4, 0.5], [0.4, 1], [0.6, 1], [0.6, 0], [0.4, 0], [0.4, 0.31], [0, 0.31]] }
const TS = [[-2.0, 1.7, 0.32, 0.76, 0.252], [-1.1, 2.35, 0.08, 0.80, 0.298], [0.35, 2.5, 0.08, 0.80, 0.28], [1.45, 1.2, 0.12, 0.62, 0.405]]
const tAt = x => { let i = 0; while (i < TS.length - 2 && x > TS[i + 1][0]) i++; const a = TS[i], b = TS[i + 1], f = (x - a[0]) / (b[0] - a[0]); return [1, 2, 3, 4].map(k => a[k] + f * (b[k] - a[k])) }
const tPt = (x, t) => { const [w, b, top, tp] = tAt(x); return [x, b + t * (top - b), w / 2 * (1 - tp * t)] }
// put things on the sloped side: children see x along the wall, y up the wall, z out of it
function onSide(name, x, t, children, side = 1) {
  const e = 0.01, p = tPt(x, t), a = tPt(x + e, t), b = tPt(x, t + e)
  const u = a.map((v, i) => v - p[i]), v = b.map((q, i) => q - p[i])
  let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n); n = n.map(q => q / l)
  return grp(name, [grp(name + ' seat', children, { turn: [-Math.asin(n[1]) * D, 0, 0] })], { at: [p[0], p[1], p[2] * side], turn: [0, Math.atan2(n[0], n[2] * side) * D, 0] })
}
const both = group => ({ ...group, mirror: 'z' })
const ROOF = 0.80
const cupola = grp('Commander cupola', [
  cyl('Cupola ring', 0.37, 0.14, [0, 0.065, 0], { round: 0.02, color: G2 }),
  grp('Cupola periscope', [
    box('Cupola periscope body', [0.1, 0.09, 0.15], [0, 0, 0], { round: 0.012, color: G }),
    box('Cupola periscope glass', [0.012, 0.045, 0.115], [0.052, 0.005, 0], glass),
  ], { at: [0.32, 0.165, 0], around: { count: 8, axis: 'y', center: [0, 0.165, 0] } }),
  cyl('Commander hatch', 0.245, 0.07, [0, 0.165, 0], { round: 0.02, color: G3 }),
  tube('Commander hatch handle', [[-0.06, 0.19, -0.08], [-0.06, 0.24, -0.06], [-0.06, 0.24, 0.06], [-0.06, 0.19, 0.08]], 0.011, steel),
], { at: [-0.4, ROOF, 0.44] })
const loader = grp('Loader hatch', [
  cyl('Loader hatch ring', 0.33, 0.07, [0, 0.03, 0], { round: 0.012, color: G2 }),
  cyl('Loader hatch cover', 0.27, 0.05, [0, 0.085, 0], { round: 0.018, color: G3 }),
  tube('Loader hatch handle', [[0.06, 0.1, -0.08], [0.06, 0.15, -0.06], [0.06, 0.15, 0.06], [0.06, 0.1, 0.08]], 0.011, steel),
  box('Loader hatch hinge', [0.13, 0.07, 0.22], [-0.3, 0.06, 0], { round: 0.012, color: G2 }),
], { at: [-0.4, ROOF, -0.44] })
const mg = grp('Roof machine gun', [
  cyl('MG pintle base', 0.07, 0.05, [0, 0.02, 0], { color: G2 }),
  cyl('MG pintle', 0.03, 0.26, [0, 0.16, 0], steel),
  box('MG cradle', [0.26, 0.04, 0.1], [0.02, 0.29, 0], { round: 0.008, ...gun }),
  box('MG receiver', [0.52, 0.12, 0.085], [0.0, 0.365, 0], { round: 0.012, ...gun }),
  P('pipe', 'MG jacket', { axis: 'x', radius: 0.034, innerRadius: 0.016, height: 0.26, at: [0.385, 0.375, 0], ...gun }),
  P('pipe', 'MG barrel', { axis: 'x', radius: 0.02, innerRadius: 0.008, height: 0.72, at: [0.72, 0.375, 0], ...gun }),
  P('pipe', 'MG flash hider', { axis: 'x', radius: 0.03, innerRadius: 0.012, height: 0.08, at: [1.1, 0.375, 0], ...gun }),
  box('MG ammo box', [0.24, 0.18, 0.12], [0.02, 0.37, -0.105], { round: 0.012, color: CV }),
  box('MG back plate', [0.03, 0.1, 0.16], [-0.27, 0.365, 0], gun),
  rod('MG grips', 0.014, [-0.28, 0.365, 0.07], [-0.4, 0.365, 0.07], { ...rub, mirror: 'z' }),
  box('MG sight', [0.02, 0.05, 0.015], [0.2, 0.445, 0], gun),
], { at: [0.08, ROOF - 0.005, -0.44], turn: [0, 6, 0], move: { type: 'swing', axis: 'y', angle: 16, period: beat(9), phase: 0.5 } })
const roofY = x => tAt(x)[2]
const far = x => 0.98 + (x - 0.98) * (GUN_LENGTH - 1.43) / 3.18 // a place along the barrel as drawn 4.6 m long → on this one
const gunG = grp('Main gun', [
  P('loft', 'Mantlet', { sections: [{ x: -0.065, width: 0.72, height: 0.4, round: 0.1 }, { x: 0.12, width: 0.74, height: 0.42, round: 0.1 }, { x: 0.36, width: 0.58, height: 0.34, round: 0.2 }], smooth: false, flat: true, color: G2 }),
  cyl('Mantlet collar', 0.175, 0.2, [0.42, 0, 0], { axis: 'x', round: 0.02, color: G }),
  cyl('Mantlet bolts', 0.018, 0.02, [0.523, 0.15, 0], { axis: 'x', ...steel, around: { count: 10, axis: 'x', center: [0.523, 0, 0] } }),
  P('lathe', 'Gun barrel', { axis: 'x', profile: [[0.058, 0.4], [0.135, 0.4], [0.135, 0.95], [0.12, 0.98], [0.115, far(1.95)], [0.092, far(4.16)], [0.058, far(4.16)], [0.058, 0.4]], open: true, color: G }),
  P('lathe', 'Bore evacuator', { axis: 'x', profile: [[0.108, 2.0], [0.15, 2.05], [0.155, 2.12], [0.155, 2.55], [0.15, 2.62], [0.105, 2.68]].map(([r, x]) => [r, x - 2.34 + far(2.34)]), open: true, color: G3 }),
  P('pipe', 'Barrel bands', { axis: 'x', radius: 0.128, innerRadius: 0.1, height: 0.035, at: [far(1.25), 0, 0], color: G2, repeat: { count: 3, step: [far(1.55) - far(1.25), 0, 0] } }),
  P('pipe', 'Barrel front band', { axis: 'x', radius: 0.112, innerRadius: 0.09, height: 0.035, at: [far(3.3), 0, 0], color: G2 }),
  grp('Muzzle brake', [
    P('pipe', 'Brake collar', { axis: 'x', radius: 0.135, innerRadius: 0.06, height: 0.12, at: [0.06, 0, 0], round: 0.01, ...gun }),
    P('pipe', 'Brake baffle', { axis: 'x', radius: 0.15, innerRadius: 0.068, height: 0.045, at: [0.265, 0, 0], round: 0.008, ...gun }),
    P('pipe', 'Brake front ring', { axis: 'x', radius: 0.15, innerRadius: 0.072, height: 0.07, at: [0.455, 0, 0], round: 0.012, ...gun }),
    box('Brake bridges', [0.44, 0.05, 0.09], [0.25, 0.1, 0], { round: 0.012, mirror: 'y', ...gun }),
  ], { at: [far(4.12), 0, 0] }),
  P('pipe', 'Coaxial gun', { axis: 'x', radius: 0.028, innerRadius: 0.012, height: 0.34, at: [0.4, 0.03, 0.225], ...gun }),
  P('pipe', 'Gun sight port', { axis: 'x', radius: 0.042, innerRadius: 0.03, height: 0.1, at: [0.36, 0.06, -0.228], color: G }),
  cyl('Gun sight glass', 0.031, 0.01, [0.395, 0.06, -0.228], { axis: 'x', ...glass }),
], { at: [1.5, 0.37, 0], turn: [0, 0, 1.6], move: { type: 'swing', axis: 'z', angle: 1.3, period: beat(6), phase: 0.1 } })
const smoke = both(onSide('Smoke dischargers', 0.72, 0.52, [
  box('Smoke bracket', [0.5, 0.05, 0.07], [0, 0, 0.03], { color: G2 }),
  ...[0, 1, 2, 3].map(i => grp('Smoke tube ' + (i + 1), [
    P('pipe', 'Smoke tube barrel ' + (i + 1), { axis: 'z', radius: 0.045, innerRadius: 0.035, height: 0.24, at: [0, 0, 0.12], color: G2 }),
    cyl('Smoke tube cap ' + (i + 1), 0.036, 0.02, [0, 0, 0.21], { axis: 'z', ...rub }),
  ], { at: [-0.18 + i * 0.12, 0.02, 0.04], turn: [-14, 12 + i * 8, 0] })),
]))
const sideLinks = both(onSide('Turret spare links', -0.06, 0.46, [
  ...[0, 1, 2, 3].map(i => spareLink('Turret spare link ' + (i + 1), { at: [-0.27 + i * 0.17, 0, 0], turn: [90, 0, 0] })),
  box('Turret link rail', [0.76, 0.035, 0.05], [-0.015, 0.225, 0.02], { color: G2, mirror: 'y' }),
]))
const sideBin = both(onSide('Turret side bin', -1.55, 0.52, [
  box('Turret side bin body', [0.62, 0.3, 0.2], [0, 0, 0.09], { round: 0.02, color: G }),
  box('Turret side bin lid', [0.64, 0.028, 0.215], [0, 0.155, 0.095], { round: 0.008, color: G3 }),
  box('Turret side bin latch', [0.04, 0.07, 0.015], [0.17, 0.12, 0.196], { ...steel, mirror: 'x' }),
]))
const number = (side, at) => onSide(side > 0 ? 'Right number' : 'Left number', at, 0.52, [...'214'].map((d, i) => ext(`${side > 0 ? 'Right' : 'Left'} digit ${i + 1}`, DIGITS[d].map(([x, y]) => [(x - 0.3) * 0.27, (y - 0.5) * 0.27]), 0.006, [(i - 1) * 0.2, 0, 0.003], { color: paint.number, wire: 'none' })), side)
const BX = -2.0
const rail = (n, y) => grp(n, [
  rod(n + ' side', 0.015, [BX + 0.03, y, 0.62], [BX - 0.5, y, 0.62], { color: G2, mirror: 'z' }),
  rod(n + ' back', 0.015, [BX - 0.5, y, -0.635], [BX - 0.5, y, 0.635], { color: G2 }),
])
const basket = grp('Turret basket', [
  rail('Basket lower rail', 0.36), rail('Basket middle rail', 0.52), rail('Basket upper rail', 0.68),
  rod('Basket back posts', 0.013, [BX - 0.5, 0.345, -0.62], [BX - 0.5, 0.695, -0.62], { color: G2, repeat: { count: 6, step: [0, 0, 0.248] } }),
  rod('Basket side posts', 0.013, [BX - 0.25, 0.345, 0.62], [BX - 0.25, 0.695, 0.62], { color: G2, mirror: 'z' }),
  rod('Basket floor bars', 0.012, [BX + 0.03, 0.36, -0.5], [BX - 0.5, 0.36, -0.5], { color: G2, repeat: { count: 9, step: [0, 0, 0.125] } }),
  P('capsule', 'Canvas roll', { axis: 'z', radius: 0.115, length: 0.78, at: [BX - 0.14, 0.485, 0.05], material: 'matte', color: CV }),
  P('capsule', 'Tent roll', { axis: 'z', radius: 0.1, length: 0.72, at: [BX - 0.36, 0.47, 0.08], material: 'matte', color: '#6f7a63' }),
  P('pipe', 'Canvas straps', { axis: 'z', radius: 0.121, innerRadius: 0.108, height: 0.035, at: [BX - 0.14, 0.485, -0.2], material: 'matte', color: '#5e5136', repeat: { count: 2, step: [0, 0, 0.5] } }),
  P('pipe', 'Tent straps', { axis: 'z', radius: 0.106, innerRadius: 0.094, height: 0.035, at: [BX - 0.36, 0.47, -0.17], material: 'matte', color: '#5e5136', repeat: { count: 2, step: [0, 0, 0.5] } }),
])
// Whips: three lengths, each bending a little more than the one it stands on.
const whip = (n, k, phase) => grp(n + ' whip ' + k, [
  cyl(n + ' rod ' + k, 0.013 - k * 0.0025, 0.52, [0, 0.26, 0], gun),
  ...(k < 3 ? [whip(n, k + 1, phase - 0.04)] : [P('sphere', n + ' tip', { radius: 0.014, at: [0, 0.52, 0], ...gun })])
], { at: [0, k > 1 ? 0.515 : 0.14, 0], move: [{ type: 'swing', axis: 'z', angle: 1.5 + k * 0.6, period: beat(1.5), phase }, { type: 'swing', axis: 'x', angle: 0.8 + k * 0.4, period: beat(2.25), phase }] })
const antenna = ['Right', 'Left'].map((n, i) => grp(n + ' antenna', [
  cyl(n + ' antenna base', 0.055, 0.06, [0, 0.025, 0], { color: G2 }),
  P('spring', n + ' antenna spring', { radius: 0.022, height: 0.12, turns: 6, tube: 0.006, at: [0, 0.11, 0], ...steel }),
  whip(n, 1, i * 0.3),
], { at: [-1.7, roofY(-1.7), i ? -0.5 : 0.5], turn: [0, 0, 4] }))
const turret = grp('Turret', [
  cyl('Turret ring', 1.02, 0.1, [0, 0.045, 0], { color: GM, material: 'metal' }),
  P('loft', 'Turret shell', { sections: TS.map(([x, w, b, t, tp]) => sec(x, w, b, t, tp)), smooth: false, flat: true }),
  gunG, cupola, loader, mg,
  grp('Gunner sight', [
    box('Gunner sight housing', [0.34, 0.2, 0.28], [0, 0.09, 0], { round: 0.02, color: G2 }),
    box('Gunner sight window', [0.014, 0.1, 0.19], [0.172, 0.105, 0], glass),
    box('Gunner sight hood', [0.42, 0.022, 0.32], [0.03, 0.2, 0], { round: 0.006, color: G }),
  ], { at: [0.27, ROOF, 0.44] }),
  periscope('Loader periscope', [0.35, ROOF - 0.01, -0.72]),
  P('sphere', 'Ventilator dome', { size: [0.3, 0.16, 0.3], half: true, at: [-1.0, ROOF - 0.005, 0], color: G2 }),
  cyl('Wind sensor mast', 0.018, 0.3, [-1.45, roofY(-1.45) + 0.14, 0], steel),
  cyl('Wind sensor head', 0.035, 0.07, [-1.45, roofY(-1.45) + 0.32, 0], gun),
  P('torus', 'Roof lifting eyes', { axis: 'z', radius: 0.055, tube: 0.016, at: [0.75, roofY(0.75) + 0.02, 0.38], mirror: 'z', ...steel }),
  P('torus', 'Rear lifting eyes', { axis: 'z', radius: 0.055, tube: 0.016, at: [-1.2, roofY(-1.2) + 0.03, 0.72], mirror: 'z', ...steel }),
  smoke, sideLinks, sideBin, basket, ...antenna, number(1, -0.81), number(-1, -0.81),
], { at: [0.1, DECK, 0], scale: TURRET_SIZE, move: { type: 'swing', axis: 'y', angle: 24, period: ROUND, phase: 0.03 } })

// ---------- the ground that goes by, and what the tank leaves in it ----------
const AHEAD = 5.8 // where the ground begins, in front of the tank
const GROUND = lap // how far a stone travels before it is a new stone: a lap of the track
/** Things on the ground, `count` of them evenly along the way, going back as fast as the tank goes forward. */
const passing = (z, count, phase = 0, y = 0) => ({ type: 'flow', count, period: LAP, phase: phase / count, path: [[AHEAD, y, z], [AHEAD - GROUND, y, z]] })
const EARTH = '#8d7c5e', EARTH2 = '#827255', EARTH3 = '#988769'
const patch = (seed, a, b) => Array.from({ length: 48 }, (_, i) => { const t = i / 48 * 2 * Math.PI, k = 1 + 0.14 * Math.sin(3 * t + seed) + 0.09 * Math.sin(5 * t + 2 * seed) + 0.03 * Math.sin(11 * t + seed); return [a * k * Math.cos(t), b * k * Math.sin(t)] })
const lay = (n, seed, a, b, z, count, start, color, high) => ext(n, patch(seed, a, b), 0.008, undefined, { axis: 'y', material: 'ground', color, wire: 'none', move: passing(z, count, start, high) })
// A print for every link that was put down: as long as a link and in step with the pads, so each is left where it was pressed.
const PRINTS = 42, foot = loop.findLastIndex(([x, y], i) => i % 8 === 0 && x > -0.45 && y < WY - WR - TH + 1e-3)
const printX = loop[foot][0] - pitch * 0.27
const prints = grp('Track prints', [
  box('Print bars', [pitch * 0.4, 0.006, 0.44], undefined, { material: 'ground', color: '#6a5b44', wire: 'none', move: { type: 'flow', count: PRINTS, period: LAP * PRINTS / LINKS, path: [[printX, 0.003, TZ], [printX - PRINTS * pitch, 0.003, TZ]] } }),
], { mirror: 'z' })
const ground = grp('Ground', [
  box('Earth', [GROUND + 0.3, 0.3, 6.4], [AHEAD - GROUND / 2, -0.15, 0], { material: 'ground', color: EARTH, round: 0.04 }),
  lay('Pale earth', 1, 0.8, 0.36, 2.35, 4, 0.3, EARTH3, -0.001), lay('Dark earth', 2.4, 0.62, 0.3, -2.4, 5, 0, EARTH2, -0.0015),
  lay('Middle earth', 4, 0.7, 0.32, 0.15, 5, 0.6, EARTH2, -0.0022), lay('Edge earth', 5.2, 0.5, 0.22, 2.8, 5, 0.75, EARTH2, 0), lay('Far edge earth', 0.3, 0.6, 0.2, -2.85, 3, 0.45, EARTH3, 0),
  P('blob', 'Stones', { radius: 0.085, lumps: 0.3, seed: 3, flat: true, material: 'ground', color: '#8d8574', move: passing(2.05, 6, 0.1, 0.03) }),
  P('blob', 'Small stones', { radius: 0.045, lumps: 0.3, seed: 5, flat: true, material: 'ground', color: '#988f7d', move: passing(2.5, 9, 0.6, 0.015) }),
  P('blob', 'Far stones', { radius: 0.07, lumps: 0.3, seed: 8, flat: true, material: 'ground', color: '#857d6e', move: passing(-2.1, 7, 0.3, 0.025) }),
  P('blob', 'Rocks', { radius: 0.17, lumps: 0.3, seed: 11, flat: true, material: 'ground', color: '#7f786b', move: passing(-2.75, 3, 0.8, 0.05) }),
  ...[[2.95, 4, 0], [-2.98, 4, 0.4]].map(([z, count, start], i) => grp('Grass tuft ' + (i + 1), [
    P('cone', 'Grass blades ' + (i + 1), { radius: 0.022, height: 0.34, at: [0.05, 0.15, 0], turn: [0, 0, -20], material: 'matte', color: '#76803f', wire: 'none', around: { count: 9, axis: 'y' } }),
  ], { move: passing(z, count, start) })),
  grp('Marker post', [
    cyl('Post', 0.035, 0.8, [0, 0.4, 0], { material: 'matte', color: '#e9e4d6', pattern: { kind: 'stripes', color: '#b8402f', size: 0.32, axis: 'y' } }),
  ], { move: passing(-2.7, 3, 0) }),
  prints,
])

// ---------- all of it, and how it moves ----------
const air = [-SPEED * 0.8, 0, 0] // what hangs in the air stays behind
const fumes = [1, -1].map(s => ({ name: s > 0 ? 'Right exhaust smoke' : 'Left exhaust smoke', effect: 'steam', at: [-3.78, 1.45, s * 0.72], size: 0.4, amount: 0.3, color: '#94908a', wind: air }))
const dust = [1, -1].map(s => ({ name: s > 0 ? 'Right track dust' : 'Left track dust', effect: 'dust', at: [-2.5, 0.03, s * TZ], size: 0.7, amount: 0.35, color: '#b3a07c', wind: air }))
// The hull nods and rolls on its springs; the tracks stay on the ground.
const body = grp('Body', [grp('Body seat', [hull, grp('Fenders', [skirts, fender], { mirror: 'z' }), turret, ...fumes], { at: [0, -0.9, 0] })], {
  at: [0, 0.9, 0],
  move: [{ type: 'swing', axis: 'z', angle: 0.4, period: beat(2.6) }, { type: 'swing', axis: 'z', angle: 0.15, period: beat(1.2), phase: 0.3 }, { type: 'swing', axis: 'x', angle: 0.3, period: beat(3.6), phase: 0.2 }]
})
return { title: 'Battle tank', mode: 'showpiece', view: { yaw: 35, pitch: 16, turn: 'still' }, parts: [grp('Battle tank', [running, body]), ground, ...dust] }
}

export default buildTank()

// For the viewer: a person beside it, in metres.
export const walk = { person: 1.75, from: [5, 0, 2.6], look: [0, 1.3, 0], sizes: false } // a machine: its seats are bearings
