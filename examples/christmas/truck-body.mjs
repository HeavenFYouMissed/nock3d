// Old bakery delivery truck, about 1938. Units: metres. Front +x, up +y, right +z.
const C = { green: '#3f7059', dark: '#28483d', pale: '#5a8a72', cream: '#e8d9b4', roof: '#cfc09a', red: '#99402f',
  rubber: '#3b3d40', gap: '#454a4b', frame: '#4b4e50', wood: '#8a6440' }
const paint = (color, wear = 0.06) => ({ material: 'satin', color, wear })
const RUB = { material: 'rubber', color: C.rubber }
const FR = { material: 'matte', color: C.frame }
const CH = { material: 'chrome', wear: 0.08 }
const ST = { material: 'steel', wear: 0.2 }

// ---------- small geometry helpers ----------
const area = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1] }, 0)
// move every side of a convex outline by d (positive = outwards)
const offset = (p, d) => {
  if (area(p) < 0) p = [...p].reverse()
  const line = p.map((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; return [n[0], n[1], n[0] * a[0] + n[1] * a[1] + d] })
  return p.map((_, i) => { const [a, b, c] = line[(i + p.length - 1) % p.length], [e, f, g] = line[i], D = a * f - b * e; return [(c * f - b * g) / D, (a * g - c * e) / D] })
}
const soften = (p, r, n = 5) => p.flatMap((b, i) => {
  const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length]
  const to = q => { const l = Math.hypot(q[0] - b[0], q[1] - b[1]), k = Math.min(r, l * 0.45) / l; return [b[0] + (q[0] - b[0]) * k, b[1] + (q[1] - b[1]) * k] }
  const s = to(a), e = to(c)
  return Array.from({ length: n + 1 }, (_, j) => { const t = j / n, u = 1 - t; return [0, 1].map(k => u * u * s[k] + 2 * u * t * b[k] + t * t * e[k]) })
})
const rect = (w, h, x = 0, y = 0) => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]]
const box = (name, size, at, mat, more = {}) => ({ name, shape: 'box', size, at, ...mat, ...more })
const cyl = (name, axis, radius, height, at, mat, more = {}) => ({ name, shape: 'cylinder', axis, radius, height, at, ...mat, ...more })

// ---------- lettering: own block alphabet, one unit high ----------
const G = {
  H: [[[0, 0], [.2, 0], [.2, .4], [.44, .4], [.44, 0], [.64, 0], [.64, 1], [.44, 1], [.44, .6], [.2, .6], [.2, 1], [0, 1]]],
  I: [[[0, 0], [.2, 0], [.2, 1], [0, 1]]],
  L: [[[0, 0], [.54, 0], [.54, .19], [.2, .19], [.2, 1], [0, 1]]],
  E: [[[0, 0], [.56, 0], [.56, .19], [.2, .19], [.2, .41], [.48, .41], [.48, .59], [.2, .59], [.2, .81], [.56, .81], [.56, 1], [0, 1]]],
  F: [[[0, 0], [.2, 0], [.2, .4], [.48, .4], [.48, .58], [.2, .58], [.2, .81], [.56, .81], [.56, 1], [0, 1]]],
  O: [[[.16, 0], [.5, 0], [.66, .16], [.66, .84], [.5, 1], [.16, 1], [0, .84], [0, .16]], [[.25, .19], [.2, .24], [.2, .76], [.25, .81], [.41, .81], [.46, .76], [.46, .24], [.41, .19]]],
  D: [[[0, 0], [.46, 0], [.64, .18], [.64, .82], [.46, 1], [0, 1]], [[.2, .19], [.2, .81], [.38, .81], [.44, .75], [.44, .25], [.38, .19]]],
  S: [[[.14, 0], [.48, 0], [.62, .14], [.62, .46], [.5, .59], [.2, .59], [.2, .81], [.42, .81], [.42, .7], [.62, .7], [.62, .86], [.48, 1], [.14, 1], [0, .86], [0, .53], [.12, .41], [.42, .41], [.42, .19], [.2, .19], [.2, .3], [0, .3], [0, .14]]],
  B: [[[0, 0], [.5, 0], [.64, .14], [.64, .43], [.56, .51], [.62, .58], [.62, .86], [.48, 1], [0, 1]], [[.2, .18], [.2, .42], [.44, .42], [.44, .18]], [[.2, .6], [.2, .82], [.42, .82], [.42, .6]]],
  R: [[[0, 0], [.2, 0], [.2, .38], [.27, .38], [.44, 0], [.66, 0], [.47, .4], [.62, .54], [.62, .86], [.48, 1], [0, 1]], [[.2, .56], [.2, .82], [.42, .82], [.42, .56]]],
  A: [[[0, 0], [.21, 0], [.26, .2], [.46, .2], [.51, 0], [.72, 0], [.47, 1], [.25, 1]], [[.3, .37], [.36, .72], [.42, .37]]],
  K: [[[0, 0], [.2, 0], [.2, .3], [.28, .41], [.45, 0], [.67, 0], [.42, .58], [.65, 1], [.43, 1], [.2, .6], [.2, 1], [0, 1]]],
  Y: [[[.24, 0], [.44, 0], [.44, .4], [.68, 1], [.46, 1], [.34, .64], [.22, 1], [0, 1], [.24, .4]]]
}
const wide = c => c === ' ' ? 0.3 : Math.max(...G[c][0].map(p => p[0]))
const text = (name, s, h, x, y, z, mat, track = 0.17, depth = 0.016) => {
  const w = [...s].reduce((t, c) => t + wide(c) + track, -track); let at = -w / 2; const out = []
  for (const c of s) {
    if (c !== ' ') out.push({ name: name + ' ' + c, shape: 'extrude', outline: G[c][0].map(p => [(p[0] + at) * h, (p[1] - .5) * h]), holes: G[c].slice(1).map(q => q.map(p => [(p[0] + at) * h, (p[1] - .5) * h])), depth, ...mat })
    at += wide(c) + track
  }
  return { name, at: [x, y, z], group: out }
}

// ---------- layout ----------
const FX = 1.85, RX = -1.6, AY = 0.4          // axles; tyre radius 0.40, so they stand on y = 0
const RAKE = 16.3

// ---------- wheels ----------
const tyre = name => ({ name, group: [
  { name: 'Tyre', shape: 'lathe', axis: 'z', smooth: true, ...RUB, profile: [[.225, -.07], [.25, -.088], [.31, -.098], [.36, -.092], [.383, -.074], [.389, -.04], [.389, .04], [.383, .074], [.36, .092], [.31, .098], [.25, .088], [.225, .07], [.225, -.07]] },
  { name: 'Tread', shape: 'box', size: [.036, .016, .062], at: [0, .392, .037], turn: [0, 22, 0], round: .003, around: { count: 44, axis: 'z' }, ...RUB },
  { name: 'Tread inner', shape: 'box', size: [.036, .016, .062], at: [.012, .392, -.037], turn: [0, -22, 0], round: .003, around: { count: 44, axis: 'z' }, ...RUB },
  { name: 'Side ring', shape: 'torus', radius: .33, tube: .006, at: [0, 0, .095], ...RUB }
] })
const rim = { name: 'Rim', shape: 'pipe', axis: 'z', radius: .238, innerRadius: .2, height: .165, ...paint(C.red, .12) }
const disc = z => ({ name: 'Wheel disc', shape: 'cylinder', axis: 'z', radius: .206, height: .024, at: [0, 0, z], ...paint(C.red, .12),
  cut: [{ shape: 'cylinder', axis: 'z', radius: .028, height: .2, at: [0, .155, 0], around: { count: 8, axis: 'z' } }] })
const lugs = z => ({ name: 'Wheel nut', shape: 'cylinder', axis: 'z', radius: .013, height: .03, at: [0, .098, z], around: { count: 6, axis: 'z' }, ...ST })
const cap = (z, r = .075, d = .05) => ({ name: 'Hub cap', shape: 'lathe', axis: 'z', smooth: true, at: [0, 0, z], ...CH, profile: [[0, -.01], [r, -.01], [r, d * .35], [r * .8, d * .75], [r * .45, d], [0, d * 1.05]] })
const wheels = [
  { name: 'Front wheel', at: [FX, AY, .8], mirror: 'z', group: [tyre('Front tyre'), rim, disc(.035), lugs(.055), cap(.047),
    cyl('Brake drum', 'z', .17, .08, [0, 0, -.05], FR)] },
  { name: 'Rear wheels', at: [RX, AY, 0], mirror: 'z', group: [
    { name: 'Outer rear wheel', at: [0, 0, .868], group: [tyre('Outer tyre'), rim, disc(-.03), lugs(-.01), cap(-.018, .078, .085)] },
    { name: 'Inner rear wheel', at: [0, 0, .662], group: [tyre('Inner tyre'), rim, disc(.03)] },
    cyl('Rear brake drum', 'z', .17, .1, [0, 0, .62], FR)] }
]

// ---------- chassis ----------
const leaf = (name, cx, y, L, rise, t, w) => {
  const n = 14, pt = (i, o) => { const u = i / n * 2 - 1; return [cx + u * L / 2, y + rise * u * u + o] }
  const idx = Array.from({ length: n + 1 }, (_, i) => i)
  return { name, shape: 'extrude', outline: [...idx.map(i => pt(i, 0)), ...idx.reverse().map(i => pt(i, t))], depth: w, ...ST, wear: .35 }
}
const spring = (name, cx, y, L, rise) => ({ name, at: [0, 0, .43], mirror: 'z', group: [
  ...[1, .8, .6, .4].map((k, i) => leaf('Leaf ' + (i + 1), cx, y + .036 - i * .012, L * k, rise * k * k, .0125, .06)),
  box('Spring clamp', [.09, .075, .075], [cx, y + .02, 0], FR, { round: .008 }),
  box('Spring shackle', [.035, .09, .05], [cx - L / 2 + .012, y + rise + .06, 0], FR),
  box('Spring hanger', [.035, .09, .05], [cx + L / 2 - .012, y + rise + .06, 0], FR) ] })
const chassis = [
  box('Frame rail', [5.2, .13, .06], [-.13, .625, .43], FR, { mirror: 'z' }),
  box('Cross member', [.08, .07, .84], [-2.6, .637, 0], FR, { repeat: { count: 5, step: [1.0, 0, 0] } }),
  box('Front cross member', [.08, .1, .84], [2.38, .62, 0], FR),
  spring('Front spring', FX, .425, .86, .06), spring('Rear spring', RX, .44, 1.15, .05),
  box('Front axle beam', [.07, .07, 1.44], [FX, .385, 0], FR, { round: .012 }),
  cyl('Rear axle', 'z', .055, 1.3, [RX, AY, 0], FR),
  { name: 'Differential', shape: 'sphere', size: [.3, .3, .26], at: [RX, AY, 0], ...FR },
  { name: 'Drive shaft', shape: 'cylinder', radius: .034, between: [[RX + .1, .42, 0], [.75, .56, 0]], ...ST },
  box('Gearbox', [.55, .24, .28], [1.0, .6, 0], FR, { round: .04 }),
  box('Engine sump', [.75, .22, .34], [1.75, .6, 0], FR, { round: .04 }),
  { name: 'Track rod', shape: 'cylinder', radius: .014, between: [[FX - .16, .37, -.7], [FX - .16, .37, .7]], ...ST },
  { name: 'Steering arm', shape: 'cylinder', radius: .016, between: [[FX - .17, .37, .69], [FX, .39, .72]], mirror: 'z', ...ST },
  { name: 'Exhaust pipe', shape: 'tube', radius: .026, path: [[1.5, .58, -.14], [1.1, .47, -.28], [.4, .45, -.3], [-.6, .45, -.3], [-1.1, .5, -.3], [-1.35, .565, -.3], [-1.85, .565, -.3], [-2.1, .5, -.3], [-3.0, .43, -.3]], material: 'steel', wear: .5 },
  cyl('Silencer', 'x', .075, .6, [-.35, .45, -.3], { material: 'steel', wear: .55 }, { round: .02 }),
  box('Silencer strap', [.03, .16, .03], [-.35, .57, -.36], FR),
  // fuel tank right, tool box left, both hung from the body floor
  cyl('Fuel tank', 'x', .14, .7, [-.5, .545, .78], paint(C.dark, .12), { round: .03 }),
  { name: 'Tank strap', shape: 'pipe', axis: 'x', radius: .147, innerRadius: .13, height: .035, at: [-.7, .545, .78], repeat: { count: 2, step: [.4, 0, 0] }, ...ST },
  cyl('Tank cap', 'z', .035, .04, [-.5, .56, .925], CH),
  box('Tool box', [.72, .25, .3], [-.5, .57, -.8], { material: 'wood', color: C.wood, wear: 0 }, { round: .01 }),
  box('Tool box lid', [.73, .07, .012], [-.5, .625, -.952], { material: 'wood', color: '#a07a50', wear: 0 }),
  box('Tool box latch', [.05, .07, .012], [-.5, .585, -.96], { material: 'brass', wear: .2 }),
  box('Tool box strap', [.03, .256, .31], [-.76, .57, -.8], ST, { repeat: { count: 2, step: [.52, 0, 0] } })
]

// ---------- nose ----------
const sec = (x, width, lo, hi, round) => ({ x, width, height: hi - lo, y: (hi + lo) / 2, round })
const fender = {
  name: 'Front fender', shape: 'loft', smooth: true, at: [0, 0, .68], mirror: 'z', ...paint(C.dark, .08),
  sections: [sec(2.455, .36, .56, .68, .055), sec(2.42, .46, .52, .79, .12), sec(2.32, .56, .49, .905, .17), sec(2.16, .62, .47, .985, .2), sec(1.95, .64, .46, 1.02, .21), sec(1.75, .64, .455, 1.01, .21), sec(1.55, .64, .45, .945, .2), sec(1.38, .64, .45, .82, .16), sec(1.22, .64, .45, .66, .09), sec(1.08, .64, .45, .54, .035), sec(.98, .64, .45, .515, .025)],
  cut: [{ shape: 'cylinder', axis: 'z', radius: .465, height: .6, at: [FX, AY, .2] },
    { shape: 'box', size: [1.45, .6, .5], at: [1.575, .43, -.35] }]
}
const lampSide = { name: 'Headlamp', at: [2.3, 1.13, .64], mirror: 'z', group: [
  { name: 'Lamp shell', shape: 'lathe', axis: 'x', smooth: true, ...paint(C.dark, .05), profile: [[0, -.27], [.035, -.262], [.075, -.22], [.108, -.14], [.126, -.05], [.13, .02], [0, .02]] },
  { name: 'Lamp ring', shape: 'torus', radius: .124, tube: .014, at: [.022, 0, 0], turn: [0, 90, 0], ...CH },
  { name: 'Lamp lens', shape: 'lathe', axis: 'x', smooth: true, profile: [[0, .01], [.118, .01], [.118, .024], [.09, .038], [.05, .047], [0, .05]], material: 'ceramic', color: '#efe6c4' },
  { name: 'Lens flutes', group: [-3, -2, -1, 0, 1, 2, 3].map(i => { const z = i * .029, h = Math.sqrt(.0128 - z * z); return { name: 'Flute ' + (i + 4), shape: 'tube', radius: .0035, material: 'ceramic', color: '#c9bf9c', path: Array.from({ length: 9 }, (_, k) => { const y = h * (k / 4 - 1), q = Math.hypot(y, z); return [q < .05 ? .05 - .06 * q : q < .09 ? .047 - .225 * (q - .05) : .038 - .5 * (q - .09), y, z] }) } }) },
  { name: 'Lamp stalk', shape: 'cylinder', radius: .028, radiusTop: .036, height: .22, at: [-.07, -.2, 0], ...paint(C.dark) } ] }
const nose = [
  { name: 'Cowl', shape: 'loft', ...paint(C.green), sections: [sec(1.08, 1.56, .7, 1.5, .1), sec(1.16, 1.5, .7, 1.5, .14), sec(1.25, 1.27, .7, 1.495, .19), sec(1.32, 1.13, .7, 1.49, .2)] },
  { name: 'Hood gap', shape: 'loft', material: 'matte', color: C.gap, sections: [sec(1.30, 1.09, .71, 1.475, .19), sec(1.35, 1.08, .71, 1.47, .19)] },
  { name: 'Hood', shape: 'loft', smooth: true, ...paint(C.green, .05), sections: [sec(1.33, 1.125, .69, 1.488, .2), sec(1.65, 1.02, .69, 1.468, .2), sec(1.98, .88, .69, 1.438, .19), sec(2.29, .75, .69, 1.4, .18)] },
  { name: 'Hood hinge', shape: 'tube', radius: .01, path: [[1.34, 1.489, 0], [1.65, 1.469, 0], [1.98, 1.439, 0], [2.29, 1.401, 0]], ...CH },
  // louvres follow the slope of the hood side
  { name: 'Louvres', at: [1.82, 1.13, .474], turn: [0, 12, 0], mirror: 'z', group: [
    box('Louvre', [.022, .24, .034], [-.3, 0, -.002], paint(C.dark, .04), { round: .009, repeat: { count: 11, step: [.06, 0, 0] } }) ] },
  { name: 'Radiator shell', shape: 'loft', ...CH, sections: [sec(2.27, .79, .62, 1.425, .2), sec(2.39, .77, .62, 1.41, .2)],
    cut: [{ shape: 'loft', sections: [sec(2.2, .65, .69, 1.33, .15), sec(2.45, .65, .69, 1.33, .15)] }] },
  box('Radiator core', [.03, .7, .68], [2.29, 1.01, 0], { material: 'matte', color: C.gap }),
  { name: 'Grille bars', at: [2.372, 0, 0], group: [-6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6].map(i => { const z = i * .046, lo = .67, hi = 1.35; return box('Grille bar', [.022, hi - lo, .014], [0, (lo + hi) / 2, z], CH, { round: .005 }) }) },
  box('Grille centre', [.035, .68, .03], [2.38, 1.01, 0], CH, { round: .01 }),
  box('Grille cross bar', [.02, .02, .67], [2.366, 1.05, 0], CH),
  { name: 'Badge', shape: 'cylinder', axis: 'x', radius: .042, height: .024, at: [2.388, 1.372, 0], ...paint(C.red, 0) },
  { name: 'Radiator cap', shape: 'lathe', smooth: true, at: [2.32, 1.405, 0], ...CH, profile: [[0, 0], [.03, 0], [.03, .03], [.045, .035], [.045, .055], [.02, .065], [.014, .09], [.022, .11], [.012, .135], [0, .14]] },
  fender, lampSide,
  // bumper: two bars tied by clamps, carried by irons from the frame
  ...[.5, .6].map(y => ({ name: 'Front bumper bar', shape: 'tube', radius: .03, path: [[2.42, y, -1.0], [2.53, y, -.88], [2.6, y, -.5], [2.62, y, 0], [2.6, y, .5], [2.53, y, .88], [2.42, y, 1.0]], ...CH })),
  { name: 'Bumper end', shape: 'sphere', radius: .031, at: [2.42, .5, 1.0], repeat: { count: 2, step: [0, .1, 0] }, mirror: 'z', ...CH },
  box('Bumper clamp', [.075, .2, .06], [2.6, .55, .43], CH, { round: .015, mirror: 'z' }),
  box('Bumper iron', [.2, .07, .04], [2.5, .585, .43], FR, { mirror: 'z' }),
  { name: 'Front plate', at: [2.655, .55, 0], group: [box('Plate', [.012, .13, .4], [0, 0, 0], paint(C.cream), { round: .004 }), { name: 'Plate letters', turn: [0, 90, 0], group: [text('Number', 'HB BAKE', .062, 0, 0, .008, paint(C.dark, 0), .17, .008)] }] }
]

// ---------- cab ----------
const cabLine = [[.2, .7], [1.15, .7], [1.15, 1.5], [.98, 2.08], [.88, 2.17], [.32, 2.18], [.2, 2.08]]
const doorLine = [[.3, .765], [1.06, .765], [1.06, 1.48], [.91, 2.02], [.3, 2.02]]
const winLine = [[.375, 1.5], [.985, 1.5], [.86, 1.95], [.375, 1.95]]
const paneZ = .33
const screenRing = (name, w, h, t, d, mat) => ({ name, shape: 'extrude', outline: soften(rect(w, h), .05), holes: [soften(rect(w - 2 * t, h - 2 * t), .04)], depth: d, ...mat })
const cab = [
  { name: 'Cab shell', shape: 'extrude', outline: soften(cabLine, .1), depth: 1.6, bevel: .03, ...paint(C.green, 0), inside: '#6b6f62',
    cut: [
      { shape: 'extrude', outline: soften(offset(cabLine, -.055), .08), depth: 1.46 },
      { shape: 'extrude', outline: soften(offset(doorLine, .012), .05), depth: 2 },
      { shape: 'box', size: [.34, .44, .6], at: [1.065, 1.79, paneZ], turn: [0, 0, RAKE] },
      { shape: 'box', size: [.34, .44, .6], at: [1.065, 1.79, -paneZ], turn: [0, 0, RAKE] } ] },
  { name: 'Windscreen', at: [1.065, 1.79, paneZ], turn: [0, 0, RAKE], mirror: 'z', group: [
    box('Pane', [.012, .43, .59], [-.02, 0, 0], { material: 'clear-glass', color: '#b9ced0' }),
    { name: 'Screen seal', turn: [0, 90, 0], group: [screenRing('Seal', .63, .47, .028, .03, RUB)] },
    { name: 'Wiper', at: [.022, 0, 0], group: [
      { name: 'Wiper arm', shape: 'cylinder', radius: .006, between: [[.004, .225, .06], [.012, .02, -.03]], ...ST },
      { name: 'Wiper blade', shape: 'cylinder', radius: .007, between: [[.0, .13, -.085], [.0, -.15, .05]], ...RUB },
      cyl('Wiper pivot', 'x', .014, .04, [0, .225, .06], CH) ] } ] },
  { name: 'Sun visor', shape: 'extrude', depth: 1.36, outline: [[.955, 2.105], [1.13, 2.045], [1.135, 2.057], [.95, 2.14]], ...paint(C.dark, .05) },
  { name: 'Door', at: [0, 0, .787], mirror: 'z', group: [
    { name: 'Door panel', shape: 'extrude', outline: soften(doorLine, .05), holes: [soften(winLine, .05)], depth: .05, ...paint(C.green, 0) },
    { name: 'Door glass', shape: 'extrude', outline: offset(winLine, .012), depth: .012, material: 'clear-glass', color: '#b9ced0' },
    { name: 'Window seal', shape: 'extrude', at: [0, 0, .022], outline: soften(offset(winLine, .012), .055), holes: [soften(offset(winLine, -.012), .045)], depth: .018, ...RUB },
    box('Door belt', [.745, .035, .022], [.68, 1.44, .028], paint(C.cream, .05), { round: .008 }),
    box('Door handle', [.13, .022, .022], [.42, 1.36, .062], CH, { round: .01 }),
    cyl('Handle boss', 'z', .02, .05, [.47, 1.36, .04], CH),
    cyl('Door lock', 'z', .01, .01, [.36, 1.30, .028], CH),
    { name: 'Hinge', shape: 'cylinder', radius: .015, height: .1, at: [1.064, .92, .025], repeat: { count: 2, step: [0, .4, 0] }, ...paint(C.dark) },
    { name: 'Mirror arm', shape: 'tube', radius: .009, path: [[1.04, 1.40, .02], [1.09, 1.45, .12], [1.1, 1.62, .19], [1.1, 1.7, .2]], ...CH },
    { name: 'Mirror', shape: 'cylinder', axis: 'x', radius: .085, height: .022, at: [1.1, 1.76, .2], round: .008, ...paint(C.dark, 0) },
    { name: 'Mirror face', shape: 'cylinder', axis: 'x', radius: .075, height: .006, at: [1.088, 1.76, .2], material: 'chrome', wear: 0 }
  ] },
  // inside
  box('Seat base', [.46, .3, 1.36], [.55, .9, 0], { material: 'matte', color: '#7a5038' }, { round: .04 }),
  box('Seat back', [.13, .62, 1.36], [.34, 1.28, 0], { material: 'matte', color: '#8a5c40' }, { round: .05, turn: [0, 0, 8] }),
  box('Dash', [.14, .2, 1.44], [1.05, 1.4, 0], paint(C.dark, 0), { round: .03 }),
  { name: 'Steering wheel', at: [.86, 1.5, -.36], turn: [0, 0, 32], group: [
    { name: 'Wheel rim', shape: 'torus', radius: .19, tube: .013, turn: [90, 0, 0], material: 'plastic', color: '#4a3a30' },
    { name: 'Spoke', shape: 'cylinder', axis: 'x', radius: .008, height: .37, ...ST },
    { name: 'Spoke across', shape: 'cylinder', axis: 'z', radius: .008, height: .37, ...ST },
    { name: 'Column', shape: 'cylinder', radius: .018, height: .4, at: [0, -.19, 0], ...ST } ] },
  // sills and running boards
  box('Sill', [1.0, .24, .05], [.62, .6, .74], paint(C.dark), { mirror: 'z' }),
  { name: 'Running board', mirror: 'z', group: [
    box('Board', [.91, .045, .3], [.545, .487, .86], paint(C.dark, .15), { round: .012 }),
    box('Board rib', [.82, .012, .014], [.54, .512, .77], RUB, { round: .004, repeat: { count: 7, step: [0, 0, .032] } }),
    box('Board bracket', [.05, .05, .5], [.3, .47, .64], FR, { repeat: { count: 2, step: [.55, 0, 0] } }),
    box('Bracket leg', [.05, .13, .05], [.3, .52, .43], FR, { repeat: { count: 2, step: [.55, 0, 0] } }) ] },
  { name: 'Roof lamp', shape: 'sphere', size: [.09, .06, .06], at: [.8, 2.185, .5], mirror: 'z', material: 'ceramic', color: '#e8a040' }
]

// ---------- cargo body ----------
const BX = -1.35, BL = 2.9, BACK = BX - BL / 2, LOW = [.68, 1.32], UP = [1.3, 2.46]
const mid = r => (r[0] + r[1]) / 2, len = r => r[1] - r[0]
const doorCut = y => ({ shape: 'box', size: [.12, 1.55, 1.68], at: [BACK - BX, 1.57 - y, 0] })
const arch = z => ({ shape: 'cylinder', axis: 'z', radius: .475, height: .55, at: [RX - BX, AY - mid(LOW), z] })
const ring = (R, r, a) => { const n = 26, A = i => (a + (180 - 2 * a) * i / n) * Math.PI / 180, id = Array.from({ length: n + 1 }, (_, i) => i); return [...id.map(i => [R * Math.cos(A(i)), R * Math.sin(A(i))]), ...id.reverse().map(i => [r * Math.cos(A(i)), r * Math.sin(A(i))])] }
const side = [ // everything on one flank, z measured from the body middle
  text('Hollis', 'HOLLIS', .4, BX, 2.03, .997, paint(C.dark, 0), .2, .014),
  text('Bakery', 'BAKERY', .25, BX, 1.6, .997, paint(C.red, 0), .26, .014),
  text('Fresh', 'FRESH DAILY', .125, BX, 1.14, 1.002, paint(C.cream, 0), .26, .014),
  box('Sign rule', [.42, .022, .02], [BX - 1.0, 1.6, .992], paint(C.red, .04)),
  box('Sign rule front', [.42, .022, .02], [BX + 1.0, 1.6, .992], paint(C.red, .04))
]
const body = [
  box('Body lower', [BL, len(LOW), 2.0], [BX, mid(LOW), 0], paint(C.green, .07), { round: .035, inside: C.gap, cut: [arch(.76), arch(-.76), doorCut(mid(LOW))] }),
  box('Body upper', [BL - .01, len(UP), 1.99], [BX, mid(UP), 0], paint(C.cream, .035), { round: .035, inside: C.gap, cut: [doorCut(mid(UP))] }),
  box('Roof', [BL + .16, .19, 2.08], [BX, 2.505, 0], paint(C.roof, .04), { round: .08 }),
  box('Roof bow', [.05, .02, 1.9], [-2.45, 2.602, 0], paint(C.roof, .04), { round: .009, repeat: { count: 5, step: [.55, 0, 0] } }),
  box('Drip rail', [BL + .1, .035, 2.11], [BX, 2.425, 0], paint(C.dark, .05), { round: .012 }),
  // belt: split so it does not cross the rear doors
  box('Belt side', [BL + .03, .06, .05], [BX, 1.31, .995], paint(C.dark, .05), { round: .015, mirror: 'z' }),
  box('Belt front', [.05, .06, 2.03], [.1, 1.31, 0], paint(C.dark, .05), { round: .015 }),
  box('Belt back', [.05, .06, .16], [BACK, 1.31, .935], paint(C.dark, .05), { round: .015, mirror: 'z' }),
  box('Bottom rail', [1.07, .05, .04], [-.455, .705, .995], paint(C.dark, .12), { round: .012, mirror: 'z' }),
  box('Bottom rail rear', [.56, .05, .04], [-2.5, .705, .995], paint(C.dark, .12), { round: .012, mirror: 'z' }),
  // upright battens at the ends of each side
  box('Batten', [.05, 1.08, .026], [-2.72, 1.88, .998], paint(C.roof, .05), { round: .009, mirror: 'z' }),
  box('Batten front', [.05, 1.08, .026], [.02, 1.88, .998], paint(C.roof, .05), { round: .009, mirror: 'z' }),
  box('Lower rib', [.035, .5, .022], [-2.72, 1.03, 1.0], paint(C.pale, .06), { round: .008, mirror: 'z' }),
  box('Lower rib front', [.035, .5, .022], [.02, 1.03, 1.0], paint(C.pale, .06), { round: .008, mirror: 'z' }),
  { name: 'Rivet', shape: 'sphere', radius: .01, at: [-2.72, 1.42, 1.011], repeat: { count: 7, step: [0, .15, 0] }, mirror: 'z', ...ST },
  { name: 'Rivet front', shape: 'sphere', radius: .01, at: [.02, 1.42, 1.011], repeat: { count: 7, step: [0, .15, 0] }, mirror: 'z', ...ST },
  { name: 'Rear fender', shape: 'extrude', at: [RX, AY, 1.02], outline: ring(.565, .468, 31), depth: .15, bevel: .025, mirror: 'z', ...paint(C.dark, .1) },
  { name: 'Right side', group: side },
  { name: 'Left side', at: [2 * BX, 0, 0], turn: [0, 180, 0], group: side },
  { name: 'Roof vent', at: [-1.625, 2.585, 0], group: [cyl('Vent neck', 'y', .11, .1, [0, .03, 0], paint(C.roof)), { name: 'Vent cap', shape: 'lathe', smooth: true, at: [0, .08, 0], profile: [[0, 0], [.17, 0], [.17, .015], [.1, .05], [0, .062]], ...ST }] },
  { name: 'Marker lamp', shape: 'sphere', size: [.05, .05, .08], at: [.18, 2.51, .8], mirror: 'z', material: 'ceramic', color: '#e8a040' },

  // rear doors
  { name: 'Rear door', at: [BACK, 0, .417], mirror: 'z', group: [
    box('Door lower', [.05, .5, .82], [.02, 1.057, 0], paint(C.green, .08), { round: .008 }),
    box('Door upper', [.05, 1.025, .82], [.02, 1.82, 0], paint(C.cream, .06), { round: .008, cut: [{ shape: 'box', size: [.2, .36, .46], at: [0, .2, 0] }] }),
    box('Door belt rear', [.05, .06, .815], [.012, 1.31, 0], paint(C.dark, .05), { round: .012 }),
    { name: 'Rear window', shape: 'box', size: [.014, .38, .48], at: [.02, 2.02, 0], material: 'tinted-glass', color: '#5c7076' },
    { name: 'Rear window seal', at: [-.006, 2.02, 0], turn: [0, 90, 0], group: [screenRing('Seal', .5, .4, .028, .026, RUB)] },
    box('Pressed panel', [.02, .34, .62], [-.004, 1.055, 0], paint(C.pale, .06), { round: .008 }),
    { name: 'Strap hinge', at: [-.012, 1.05, 0], repeat: { count: 3, step: [0, .6, 0] }, group: [
      box('Strap', [.018, .045, .28], [0, 0, .27], ST, { round: .006 }),
      cyl('Hinge pin', 'y', .017, .09, [0, 0, .417], ST) ] },
    { name: 'Lock rod', shape: 'cylinder', radius: .012, height: 1.42, at: [-.03, 1.57, -.33], ...ST },
    box('Rod guide', [.045, .035, .055], [-.018, .95, -.33], ST, { round: .006, repeat: { count: 3, step: [0, .62, 0] } })
  ] },
  { name: 'Rear handle', at: [BACK - .042, 1.42, .23], mirror: 'z', group: [
    box('Grip bar', [.02, .03, .2], [0, 0, 0], CH, { round: .008 }), cyl('Grip post', 'x', .01, .055, [.022, 0, -.075], CH, { repeat: { count: 2, step: [0, 0, .15] } }) ] },
  { name: 'Tail lamp', at: [BACK, 1.0, .925], mirror: 'z', group: [
    cyl('Tail housing', 'x', .052, .07, [-.02, 0, 0], CH, { round: .008 }), cyl('Tail lens', 'x', .042, .03, [-.05, 0, 0], { material: 'ceramic', color: '#b3261c' }, { round: .01 }),
    cyl('Reflector', 'x', .028, .024, [-.004, -.13, 0], { material: 'ceramic', color: '#d9862a' }) ] },
  // step bumper
  box('Rear step', [.2, .05, 1.7], [-2.93, .53, 0], ST, { round: .012 }),
  box('Step tread', [.03, .012, 1.6], [-2.99, .558, 0], RUB, { repeat: { count: 3, step: [.06, 0, 0] } }),
  box('Step iron', [.36, .05, .05], [-2.74, .53, .43], FR, { mirror: 'z' }),
  box('Step iron leg', [.05, .1, .05], [-2.65, .57, .43], FR, { mirror: 'z' }),
  { name: 'Rear plate', at: [BACK - .05, .745, 0], turn: [0, -90, 0], group: [box('Plate', [.4, .11, .012], [0, 0, 0], paint(C.cream), { round: .004 }), box('Plate bracket', [.12, .06, .07], [0, 0, -.035], FR), text('Number', 'HB BAKE', .058, 0, 0, .008, paint(C.dark, 0), .17, .008)] },
  box('Mud flap', [.014, .36, .4], [-2.2, .5, .77], RUB, { mirror: 'z' })
]

export default { title: 'Hollis Bakery delivery truck', light: 'studio', view: { yaw: 35, pitch: 18 }, parts: [
  { name: 'Wheels', group: wheels }, { name: 'Chassis', group: chassis }, { name: 'Nose', group: nose }, { name: 'Cab', group: cab }, { name: 'Body', group: body } ] }
