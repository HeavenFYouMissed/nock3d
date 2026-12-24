// Metres. Front +x, up +y, right +z.
const P = Math.PI, deg = r => r * 180 / P
const paint = { material: 'matte', color: '#70755a' }
const paint2 = { material: 'matte', color: '#62674c' }
const paint3 = { material: 'matte', color: '#7e8366' }
const dark = { material: 'satin', color: '#54585b' }
const trackM = { material: 'satin', color: '#6b6760' }
const steel = { material: 'satin', color: '#a4a8a8' }
const wire = { material: 'satin', color: '#80807a' }
const rubber = { material: 'rubber', color: '#47494b' }
const wood = { material: 'wood', color: '#94744f' }
const canvas = { material: 'matte', color: '#a39a72' }
const glass = { material: 'glass', color: '#7fb4c4' }
const rust = { material: 'matte', color: '#7b6251' }
const box = (name, size, at, m = paint, o = {}) => ({ name, shape: 'box', size, at, round: 0.012, ...m, ...o })
const cyl = (name, radius, height, at, m = paint, o = {}) => ({ name, shape: 'cylinder', radius, height, at, ...m, ...o })
const tube = (name, path, radius, m = paint, o = {}) => ({ name, shape: 'tube', path, radius, ...m, ...o })
const bolts = (name, at, count, step, r = 0.014, o = {}) => ({ name, shape: 'cylinder', radius: r, height: 0.022, at, repeat: { count, step }, ...paint2, ...o })

// ---------- track belt ----------
const ZT = 1.40, TH = 0.03, N = 13
const road = [-2.1, -1.4, -0.7, 0, 0.7, 1.4, 2.1]
const RY = 0.42, RC = 0.355, IC = 0.29
const SPR = [-2.95, 0.70], IDL = [2.95, 0.70]
function belt(p) {
  const RS = N * p / (2 * P)
  const c = [[-2.1, RY, RC], [2.1, RY, RC], [...IDL, IC], [...SPR, RS]]
  const n = c.map((a, i) => { const b = c[(i + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1]
    return Math.atan2(dy, dx) - Math.acos((a[2] - b[2]) / Math.hypot(dx, dy)) })
  const segs = []
  c.forEach((a, i) => { const b = c[(i + 1) % 4], q = (k, w) => [k[0] + k[2] * Math.cos(w), k[1] + k[2] * Math.sin(w)]
    const s = q(a, n[i]), e = q(b, n[i])
    segs.push({ line: true, s, e, len: Math.hypot(e[0] - s[0], e[1] - s[1]), n: n[i] })
    let d = n[(i + 1) % 4] - n[i]; while (d < 0) d += 2 * P; while (d >= 2 * P) d -= 2 * P
    segs.push({ c: b, a0: n[i], d, len: d * b[2], idx: (i + 1) % 4 }) })
  return { segs, L: segs.reduce((t, s) => t + s.len, 0), RS }
}
let pitch = 0.155
const count = Math.round(belt(pitch).L / pitch)
{ let lo = 0.14, hi = 0.17; for (let i = 0; i < 60; i++) { pitch = (lo + hi) / 2; belt(pitch).L / pitch > count ? lo = pitch : hi = pitch } }
const B = belt(pitch), links = []
let toothPhase = 0
for (let i = 0; i < count; i++) {
  let s = i * pitch
  for (const g of B.segs) {
    if (s > g.len) { s -= g.len; continue }
    if (g.line) links.push([g.s[0] + (g.e[0] - g.s[0]) * s / g.len, g.s[1] + (g.e[1] - g.s[1]) * s / g.len, deg(g.n) + 90])
    else { const a = g.a0 + s / g.c[2]; if (g.idx === 3) toothPhase = a
      links.push([g.c[0] + g.c[2] * Math.cos(a), g.c[1] + g.c[2] * Math.sin(a), deg(a) + 90]) }
    break
  }
}
const topY = x => { const t = B.segs[4]; return t.s[1] + (t.e[1] - t.s[1]) * (x - t.s[0]) / (t.e[0] - t.s[0]) }
const linkParts = links.map(([x, y, a], i) => ({
  name: `Track link ${i + 1}`, shape: 'extrude', depth: 0.39, at: [x, y, ZT], turn: [0, 0, a], ...trackM,
  outline: [[-0.066, 0.03], [0.066, 0.03], [0.07, -0.022], [0.034, -0.03], [0.026, -0.058], [-0.026, -0.058], [-0.034, -0.03], [-0.07, -0.022]],
  join: [{ shape: 'box', size: [0.084, 0.05, 0.075], at: [0, 0, 0.215], mirror: 'z' },
    { shape: 'extrude', depth: 0.045, at: [0, 0, 0], outline: [[-0.045, 0.02], [0.045, 0.02], [0.018, 0.095], [-0.018, 0.095]] }]
}))
// ---------- wheels ----------
const lathe = (name, profile, m, o) => ({ name, shape: 'lathe', axis: 'z', profile, ...m, ...o })
const ring = (r, ri, h, r0 = 0.012) => [[ri, -h / 2], [r - r0, -h / 2], [r, -h / 2 + r0], [r, h / 2 - r0], [r - r0, h / 2], [ri, h / 2], [ri, -h / 2]]
const wheel = (name, x, y, r, n = 8) => ({ name, at: [x, y, ZT], group: [
  { name: 'Tyre', shape: 'pipe', axis: 'z', radius: r, innerRadius: r - 0.055, height: 0.135, round: 0.012, at: [0, 0, 0.112], mirror: 'z', ...rubber },
  { name: 'Wheel disc', shape: 'cylinder', axis: 'z', radius: r - 0.045, height: 0.12, at: [0, 0, 0.108], mirror: 'z', ...paint,
    cut: [{ shape: 'pipe', axis: 'z', radius: r - 0.075, innerRadius: 0.115, height: 0.07, at: [0, 0, 0.055] }, { shape: 'cylinder', axis: 'z', radius: 0.028, height: 0.4, at: [0, (r + 0.04) / 2, 0], around: { count: n, axis: 'z', center: [0, 0, 0] } }] },
  { name: 'Hub cap', shape: 'cylinder', axis: 'z', radius: 0.07, height: 0.06, round: 0.015, at: [0, 0, 0.185], ...paint2 },
  { name: 'Wheel nut', shape: 'cylinder', axis: 'z', radius: 0.013, height: 0.03, at: [0.093, 0, 0.175], around: { count: n, axis: 'z', center: [0, 0, 0] }, ...steel },
  { name: 'Axle', shape: 'cylinder', axis: 'z', radius: 0.045, height: 0.55, at: [0, 0, -0.1], ...dark }
] })
const RR = B.RS - 0.04, tooth = [[RR - 0.03, -0.038], [RR, -0.034], [B.RS + 0.028, -0.013], [B.RS + 0.028, 0.013], [RR, 0.034], [RR - 0.03, 0.038]]
const running = [
  ...linkParts,
  ...road.map((x, i) => wheel(`Road wheel ${i + 1}`, x, RY, RC - TH + 0.002)),
  ...road.map((x, i) => ({ name: `Swing arm ${i + 1}`, shape: 'capsule', between: [[x + 0.3, 0.55, 1.12], [x, RY, 1.17]], radius: 0.05, ...dark })),
  wheel('Idler', IDL[0], IDL[1], IC - TH + 0.002, 6),
  ...[-1.75, -0.35, 1.05, 2.45].map((x, i) => ({ name: `Return roller ${i + 1}`, at: [x, topY(x) - TH - 0.108, ZT], group: [
    cyl('Roller', 0.11, 0.13, [0, 0, 0.11], rubber, { axis: 'z', mirror: 'z', round: 0.01 }),
    cyl('Roller cap', 0.06, 0.03, [0, 0, 0.185], paint, { axis: 'z' }),
    cyl('Roller axle', 0.028, 0.5, [0, 0, -0.1], dark, { axis: 'z' })] })),
  { name: 'Drive sprocket', at: [SPR[0], SPR[1], ZT], group: [
    { name: 'Sprocket ring', shape: 'pipe', axis: 'z', radius: RR, innerRadius: 0.12, height: 0.032, at: [0, 0, 0.225], mirror: 'z', ...paint3 },
    ...[1, -1].map(q => ({ name: q > 0 ? 'Sprocket teeth outer' : 'Sprocket teeth inner', shape: 'extrude', depth: 0.03, outline: tooth, at: [0, 0, q * 0.225], turn: [0, 0, 0], ...steel })).flatMap(t => Array.from({ length: N }, (_, i) => ({ ...t, name: `${t.name} ${i + 1}`, turn: [0, 0, deg(toothPhase + (i + 0.5) * 2 * P / N)] }))),
    cyl('Sprocket drum', 0.17, 0.46, [0, 0, 0], paint2, { axis: 'z' }),
    cyl('Sprocket hub', 0.115, 0.05, [0, 0, 0.245], paint, { axis: 'z', round: 0.015 }),
    cyl('Sprocket bolt', 0.014, 0.03, [0.2, 0, 0.245], dark, { axis: 'z', around: { count: 13, axis: 'z', center: [0, 0, 0] } }),
    cyl('Final drive', 0.21, 0.14, [0, 0, -0.29], paint2, { axis: 'z', round: 0.02 })] },
  // skirts
  ...[0, 1, 2, 3, 4, 5].map(i => { const x = -2.125 + i * 0.85; return { name: `Skirt ${i + 1}`, at: [x, 1.055, 1.694], group: [
    { name: 'Skirt plate', shape: 'extrude', depth: 0.05, bevel: 0.008, ...(i % 2 ? paint : paint3),
      outline: [[-0.418, 0.29], [0.418, 0.29], [0.418, -0.2], [0.34, -0.27], [-0.34, -0.27], [-0.418, -0.2]] },
    { name: 'Skirt bolt', shape: 'cylinder', axis: 'z', radius: 0.018, height: 0.025, at: [-0.32, 0.235, 0.032], repeat: { count: 4, step: [0.2133, 0, 0] }, ...paint2 },
    box('Skirt rib', [0.62, 0.035, 0.03], [0, 0.0, 0.03], paint2),
    box('Skirt handle', [0.1, 0.02, 0.03], [0, -0.15, 0.035], dark)] } })
  ,
  { name: 'Front mudguard', shape: 'extrude', depth: 0.55, at: [0, 0, 1.405], ...paint,
    outline: [[2.75, 1.135], [3.22, 1.135], [3.37, 1.09], [3.45, 1.0], [3.48, 0.84], [3.455, 0.835], [3.425, 0.99], [3.35, 1.068], [3.215, 1.11], [2.75, 1.108]] },
  box('Mudguard rib', [0.42, 0.02, 0.025], [3.02, 1.142, 1.655], paint2),
  box('Rear mud flap', [0.03, 0.34, 0.53], [-3.425, 0.96, 1.40], rubber),
]
// ---------- hull ----------
const hull = { name: 'Hull', shape: 'extrude', depth: 3.36, bevel: 0.012, ...paint, at: [0, 0, 0],
  outline: [[3.02, 1.10], [2.15, 1.5], [-3.3, 1.5], [-3.46, 1.10]] }
const GA = deg(Math.atan2(0.4, 0.87))
const tub = { name: 'Lower hull', shape: 'extrude', depth: 2.2, bevel: 0.012, ...paint,
  outline: [[2.96, 1.118], [3.49, 0.874], [3.0, 0.36], [-3.0, 0.36], [-3.42, 0.72], [-3.42, 1.15], [0, 1.15]] }
const link0 = { shape: 'extrude', depth: 0.39, ...trackM, turn: [0, 0, 180],
  outline: linkParts[0].outline, join: linkParts[0].join }
const glacis = { name: 'Glacis fittings', at: [2.6, 1.2931, 0], turn: [0, 0, -GA], group: [
  // local x runs down the slope; edge of deck about -0.49, nose about +0.98
  { name: 'Splash rail', shape: 'box', between: [[0.12, 0.025, 0], [-0.1, 0.025, 0.95]], size: [0.02, 0.07, 0.02], ...paint2, mirror: 'z' },
  ...[-1, 1].flatMap(s => [{ name: s > 0 ? 'Headlight right' : 'Headlight left', at: [0.12, 0, s * 1.33], group: [
    box('Lamp base', [0.2, 0.05, 0.36], [-0.02, 0.015, 0], paint2),
    { name: 'Lamp shell', at: [0, 0.115, 0], turn: [0, 0, GA], group: [
      cyl('Lamp body', 0.078, 0.14, [-0.03, 0, -0.085], paint, { axis: 'x', round: 0.02 }),
      cyl('Lamp rim', 0.084, 0.02, [0.04, 0, -0.085], steel, { axis: 'x' }),
      { name: 'Lamp lens', shape: 'sphere', size: [0.05, 0.14, 0.14], at: [0.045, 0, -0.085], material: 'glow', color: '#fff0c2' },
      cyl('Blackout lamp', 0.045, 0.12, [-0.03, -0.02, 0.085], paint, { axis: 'x', round: 0.015 }),
      { name: 'Blackout lens', shape: 'sphere', size: [0.03, 0.08, 0.08], at: [0.028, -0.02, 0.085], material: 'glass', color: '#d06a3c' }] },
    tube('Lamp guard', [[0.17, 0, -0.17], [0.19, 0.19, -0.17], [-0.06, 0.24, -0.17], [-0.1, 0, -0.17]], 0.011, dark, { repeat: { count: 3, step: [0, 0, 0.17] } }),
    tube('Lamp guard bar', [[0.178, 0.12, -0.17], [0.178, 0.12, 0.17]], 0.009, dark)] }]),
  ...[-2, -1, 0, 1, 2].map(i => ({ ...link0, name: `Spare link ${i + 3}`, at: [0.54, 0.033, i * 0.155], turn: [0, 90, 0] , outline: link0.outline.map(([x, y]) => [x, -y]).reverse(),
     join: [link0.join[0]] })),
  box('Spare link bar', [0.03, 0.03, 0.86], [0.54, 0.1, 0], paint2),
  box('Spare link bracket', [0.05, 0.11, 0.03], [0.54, 0.05, -0.42], paint2, { mirror: 'z' }),
  tube('Front tow cable', [[0.86, 0.03, 0.72], [0.6, 0.03, 0.78], [0.25, 0.03, 0.75], [0.14, 0.03, 0.55], [0.25, 0.03, 0.28], [0.22, 0.03, 0], [0.25, 0.03, -0.28], [0.14, 0.03, -0.55], [0.25, 0.03, -0.75], [0.6, 0.03, -0.78], [0.86, 0.03, -0.72]], 0.021, wire),
  { name: 'Front cable eye', shape: 'torus', axis: 'y', radius: 0.05, tube: 0.018, at: [0.9, 0.022, 0.715], mirror: 'z', ...dark },
  box('Cable clamp', [0.05, 0.05, 0.07], [0.62, 0.025, 0.78], paint2, { mirror: 'z' }),
  bolts('Glacis bolt', [-0.4, 0.004, -1.5], 4, [0, 0, 0.2], 0.014, { mirror: 'z' }),
  { name: 'Lifting eye', shape: 'torus', radius: 0.05, tube: 0.015, at: [-0.34, 0.03, 1.0], mirror: 'z', ...dark }
] }
const lowSlope = deg(Math.atan2(0.514, 0.49))
const nose = [
  ...[-0.72, 0.72].map((z, i) => ({ name: `Front tow hook ${i + 1}`, at: [3.32, 0.70, z], group: [
    box('Tow lug', [0.24, 0.13, 0.04], [0.02, 0, -0.05], paint2, { mirror: 'z' }),
    cyl('Tow pin', 0.022, 0.2, [0.09, 0, 0], steel, { axis: 'z' }),
    tube('Shackle', [[0.09, 0, -0.022], [0.17, -0.06, -0.05], [0.21, -0.14, 0], [0.17, -0.06, 0.05], [0.09, 0, 0.022]], 0.019, steel)] })),
  { name: 'Nose weld', shape: 'weld', path: [[3.488, 0.874, -1.08], [3.488, 0.874, 1.08]], width: 0.035, height: 0.015, ...paint2 },
  bolts('Belly bolt', [3.17, 0.545, -0.45], 7, [0, 0, 0.15], 0.018, { turn: [0, 0, lowSlope - 180] }),
]
const D = 1.5
const louvre = (name, x, z, w, len) => ({ name, at: [x, D, z], group: [
  { name: 'Grille frame', shape: 'box', size: [len, 0.05, w], at: [0, 0.02, 0], ...paint2, cut: [{ shape: 'box', size: [len - 0.08, 0.036, w - 0.08], at: [0, 0.02, 0] }] },
  box('Grille screen', [len - 0.06, 0.012, w - 0.06], [0, 0.008, 0], dark),
  { name: 'Grille slat', shape: 'box', size: [0.026, 0.01, w - 0.06], turn: [0, 0, 55], at: [-(len - 0.14) / 2, 0.026, 0], repeat: { count: 10, step: [(len - 0.14) / 9, 0, 0] }, ...paint3 },
] })
const hatch = (name, x, y, z, r, o = {}) => ({ name, at: [x, y, z], group: [
  cyl('Hatch ring', r + 0.045, 0.05, [0, 0.02, 0], paint2, { round: 0.01 }),
  cyl('Hatch lid', r, 0.05, [0, 0.055, 0], paint3, { round: 0.02 }),
  tube('Hatch handle', [[-0.02, 0.07, -0.06], [-0.02, 0.115, -0.05], [-0.02, 0.115, 0.05], [-0.02, 0.07, 0.06]], 0.01, dark),
  box('Hatch hinge', [0.09, 0.05, 0.06], [-r - 0.005, 0.06, -0.08], paint2, { mirror: 'z' }),
  cyl('Hinge pin', 0.014, 0.26, [-r - 0.02, 0.085, 0], steel, { axis: 'z' }), ...(o.more || [])] })
const scope = (name, x, y, z, yaw = 0) => ({ name, at: [x, y, z], turn: [0, yaw, 0], group: [
  { name: 'Periscope hood', shape: 'extrude', depth: 0.15, outline: [[-0.06, -0.03], [0.05, -0.03], [0.05, 0.085], [-0.03, 0.085], [-0.06, 0.05]], bevel: 0.006, ...paint2 },
  box('Periscope glass', [0.012, 0.055, 0.115], [0.05, 0.045, 0], glass, { round: 0.002 })] })
const toolbox = (name, x, z, l, h = 0.2, w = 0.3, m = paint3) => ({ name, at: [x, D, z], group: [
  box('Box body', [l, h, w], [0, h / 2 - 0.005, 0], m, { round: 0.015 }),
  box('Box lid', [l + 0.02, 0.03, w + 0.02], [0, h, 0], paint, { round: 0.01 }),
  box('Box latch', [0.045, 0.07, 0.018], [-l * 0.28, h - 0.03, Math.sign(z) * (w / 2 + 0.005)], steel, { round: 0.004, repeat: { count: 2, step: [l * 0.56, 0, 0] } }),
  box('Box strap', [0.03, 0.014, w + 0.03], [-l * 0.28, h + 0.014, 0], paint2, { round: 0.004, repeat: { count: 2, step: [l * 0.56, 0, 0] } })] })
const clamps = (name, xs, z, w = 0.07, h = 0.06) => xs.map((x, i) => box(`${name} ${i + 1}`, [0.045, h, w], [x, D + h / 2 - 0.006, z], paint2))
const cable = (name, s) => [
  tube(name, [[2.0, D + 0.03, s * 1.61], [1.2, D + 0.03, s * 1.62], [0, D + 0.03, s * 1.61], [-1.2, D + 0.03, s * 1.62], [-2.4, D + 0.03, s * 1.61], [-2.85, D + 0.03, s * 1.59], [-2.98, D + 0.03, s * 1.45], [-2.85, D + 0.03, s * 1.30], [-2.55, D + 0.03, s * 1.29]], 0.022, wire),
  { name: name + ' eye', shape: 'torus', axis: 'y', radius: 0.05, tube: 0.018, at: [2.06, D + 0.022, s * 1.605], ...dark },
  { name: name + ' eye rear', shape: 'torus', axis: 'y', radius: 0.05, tube: 0.018, at: [-2.49, D + 0.022, s * 1.29], ...dark },
  ...clamps(name + ' clamp', [1.75, 0.95, -0.15, -1.25, -2.3], s * 1.615)]
const deck = [
  hatch('Driver hatch', 1.78, D, 0.55, 0.22),
  scope('Driver periscope 1', 2.06, D + 0.02, 0.55), scope('Driver periscope 2', 1.99, D + 0.02, 0.8, -40), scope('Driver periscope 3', 1.99, D + 0.02, 0.3, 40),
  hatch('Bow hatch', 1.78, D, -0.55, 0.22), scope('Bow periscope', 2.06, D + 0.02, -0.55),
  louvre('Engine grille right', -2.62, 0.72, 0.72, 0.86), louvre('Engine grille left', -2.62, -0.72, 0.72, 0.86),
  box('Engine cover', [0.86, 0.045, 0.6], [-2.62, D + 0.015, 0], paint3),
  bolts('Engine cover bolt', [-2.98, D + 0.042, -0.25], 5, [0.18, 0, 0]), bolts('Engine cover bolt b', [-2.98, D + 0.042, 0.25], 5, [0.18, 0, 0]),
  tube('Engine cover handle', [[-2.7, D + 0.03, -0.12], [-2.7, D + 0.085, -0.1], [-2.7, D + 0.085, 0.1], [-2.7, D + 0.03, 0.12]], 0.012, dark, { repeat: { count: 2, step: [0.2, 0, 0] } }),
  cyl('Fuel cap', 0.09, 0.05, [-3.17, D + 0.015, 0.95], paint2, { mirror: 'z', round: 0.01 }),
  box('Fuel cap grip', [0.12, 0.03, 0.025], [-3.17, D + 0.05, 0.95], steel, { mirror: 'z' }),
  // left: boxes + cable
  toolbox('Left box 1', 1.05, -1.42, 0.8, 0.2, 0.26), toolbox('Left box 2', 0.1, -1.42, 0.85, 0.17, 0.26), toolbox('Left box 3', -1.75, -1.42, 0.8, 0.2, 0.26),
  ...cable('Tow cable left', -1),
  // right: boxes, tools
  toolbox('Right box 1', 1.5, 1.46, 0.75, 0.2, 0.32), toolbox('Right box 2', -2.05, 1.46, 0.8, 0.22, 0.32), toolbox('Right box 3', -2.85, 1.46, 0.6, 0.17, 0.32),
  { name: 'Shovel', at: [-0.2, D + 0.045, 1.60], group: [
    cyl('Shovel shaft', 0.017, 1.05, [0, 0, 0], wood, { axis: 'x' }),
    { name: 'Shovel blade', shape: 'extrude', depth: 0.014, turn: [90, 0, 0], at: [0.62, 0, 0], ...steel, outline: [[-0.13, -0.075], [0.08, -0.08], [0.17, 0], [0.08, 0.08], [-0.13, 0.075]] },
    cyl('Shovel grip', 0.015, 0.13, [-0.53, 0, 0], wood, { axis: 'z' })] },
  { name: 'Axe', at: [-0.35, D + 0.045, 1.44], group: [
    cyl('Axe handle', 0.018, 0.85, [0, 0, 0], wood, { axis: 'x' }),
    { name: 'Axe head', shape: 'extrude', depth: 0.035, turn: [90, 0, 0], at: [0.39, 0, 0], ...steel, outline: [[-0.04, -0.05], [0.04, -0.05], [0.04, 0.03], [0.075, 0.1], [-0.075, 0.1], [-0.04, 0.03]] }] },
  { name: 'Crowbar', shape: 'tube', path: [[-1.45, D + 0.04, 1.33], [-1.3, D + 0.04, 1.33], [0.6, D + 0.04, 1.33], [0.7, D + 0.04, 1.35], [0.73, D + 0.04, 1.41]], radius: 0.015, ...dark },
  { name: 'Sledge hammer', at: [-1.15, D + 0.05, 1.56], group: [cyl('Hammer handle', 0.017, 0.6, [0, 0, 0], wood, { axis: 'x' }), box('Hammer head', [0.08, 0.08, 0.18], [-0.3, 0, 0], steel)] },
  ...clamps('Tool clamp', [-0.55, 0.1], 1.465, 0.36, 0.075), ...clamps('Hammer clamp', [-1.05], 1.56, 0.09, 0.08), ...clamps('Bar clamp', [-1.25], 1.33),
]
const rear = [
  ...[-0.68, 0.68].map((z, i) => ({ name: `Exhaust ${i + 1}`, at: [-3.5, 1.27, z], group: [
    cyl('Muffler', 0.105, 0.62, [-0.07, 0, 0], rust, { axis: 'z', round: 0.03 }),
    { name: 'Muffler band', shape: 'cylinder', axis: 'z', radius: 0.112, height: 0.03, at: [-0.07, 0, -0.2], repeat: { count: 3, step: [0, 0, 0.2] }, ...dark },
    box('Muffler bracket', [0.12, 0.05, 0.04], [0.03, 0, -0.2], paint2, { repeat: { count: 3, step: [0, 0, 0.2] } }),
    { name: 'Exhaust pipe', shape: 'pipe', radius: 0.05, innerRadius: 0.038, height: 0.26, at: [-0.09, 0.2, Math.sign(z) * 0.2], ...rust },
    { name: 'Exhaust tip', shape: 'pipe', axis: [-1, 0.55, 0], radius: 0.052, innerRadius: 0.04, height: 0.17, at: [-0.155, 0.355, Math.sign(z) * 0.2], ...rust }] })),
  ...[-0.72, 0.72].map((z, i) => ({ name: `Rear tow hook ${i + 1}`, at: [-3.44, 0.88, z], group: [
    box('Tow lug', [0.2, 0.13, 0.04], [-0.03, 0, -0.05], paint2, { mirror: 'z' }), cyl('Tow pin', 0.022, 0.2, [-0.09, 0, 0], steel, { axis: 'z' }),
    tube('Shackle', [[-0.09, 0, -0.022], [-0.13, -0.09, -0.05], [-0.14, -0.18, 0], [-0.13, -0.09, 0.05], [-0.09, 0, 0.022]], 0.019, steel)] })),
  box('Hitch plate', [0.05, 0.24, 0.3], [-3.435, 0.88, 0], paint2), box('Hitch jaw', [0.18, 0.04, 0.12], [-3.52, 0.93, 0], dark), box('Hitch jaw low', [0.18, 0.04, 0.12], [-3.52, 0.83, 0], dark), cyl('Hitch pin', 0.022, 0.2, [-3.56, 0.89, 0], steel),
  box('Phone box', [0.14, 0.24, 0.2], [-3.46, 1.3, 0], paint3), box('Phone box latch', [0.02, 0.05, 0.04], [-3.535, 1.3, 0], steel, { round: 0.004 }),
  ...[-1, 1].flatMap((s, i) => [box(`Tail lamp box ${i + 1}`, [0.1, 0.12, 0.24], [-3.42, 1.34, s * 1.46], paint2),
    cyl(`Tail lamp red ${i + 1}`, 0.038, 0.03, [-3.475, 1.34, s * 1.52], { material: 'glow', color: '#d8402c' }, { axis: 'x' }), cyl(`Tail lamp amber ${i + 1}`, 0.03, 0.03, [-3.475, 1.34, s * 1.415], { material: 'glow', color: '#e8a03a' }, { axis: 'x' })]),
]
// ---------- turret (local y 0 = deck) ----------
const sec = [[1.32, 1.0, 0.12, 0.52], [0.72, 2.3, 0.08, 0.70], [-0.6, 2.4, 0.08, 0.74], [-1.6, 2.0, 0.16, 0.70]]
const roof = x => { for (let i = 0; i < 3; i++) { const a = sec[i], b = sec[i + 1]; if (x <= a[0] && x >= b[0]) return a[3] + (b[3] - a[3]) * (a[0] - x) / (a[0] - b[0]) } return 0.7 }
const GY = 0.36
const cup = { name: 'Commander cupola', at: [-0.3, roof(-0.3), 0.45], group: [
  cyl('Cupola ring', 0.36, 0.12, [0, 0.045, 0], paint, { round: 0.02, radiusTop: 0.33 }),
  ...Array.from({ length: 8 }, (_, i) => { const a = i * P / 4 + P / 8; return scope(`Cupola periscope ${i + 1}`, 0.275 * Math.cos(a), 0.12, -0.275 * Math.sin(a), deg(a)) }),
  cyl('Cupola lid', 0.205, 0.13, [0, 0.13, 0], paint3, { round: 0.03 }),
  tube('Cupola handle', [[0, 0.18, -0.07], [0, 0.235, -0.055], [0, 0.235, 0.055], [0, 0.18, 0.07]], 0.011, dark)] }
const mg = { name: 'Machine gun', at: [0.24, roof(0.24), -0.45], group: [
  cyl('Gun pedestal', 0.05, 0.2, [0, 0.08, 0], paint2), cyl('Gun pedestal foot', 0.09, 0.03, [0, 0.005, 0], paint2),
  box('Gun cradle', [0.22, 0.05, 0.09], [0.02, 0.19, 0], dark),
  box('Gun receiver', [0.46, 0.11, 0.075], [-0.03, 0.26, 0], dark),
  { name: 'Gun jacket', shape: 'cylinder', axis: 'x', radius: 0.028, height: 0.32, at: [0.35, 0.27, 0], ...dark, cut: [{ shape: 'cylinder', axis: 'z', radius: 0.01, height: 0.1, at: [-0.11, 0, 0], repeat: { count: 5, step: [0.055, 0, 0] } }] },
  cyl('Gun barrel', 0.015, 0.75, [0.72, 0.27, 0], dark, { axis: 'x' }), cyl('Gun flash hider', 0.024, 0.08, [1.1, 0.27, 0], dark, { axis: 'x' }),
  box('Ammo box', [0.2, 0.15, 0.11], [0.0, 0.25, -0.09], paint3), box('Ammo tray', [0.18, 0.02, 0.12], [0, 0.175, -0.07], paint2),
  { name: 'Spade grip', shape: 'cylinder', radius: 0.014, height: 0.12, at: [-0.33, 0.26, -0.035], mirror: 'z', ...wood }, box('Grip bridge', [0.1, 0.02, 0.09], [-0.29, 0.3, 0], dark), box('Grip bridge low', [0.1, 0.02, 0.09], [-0.29, 0.225, 0], dark)] }
const gun = { name: 'Main gun', at: [0, GY, 0], group: [
  { name: 'Mantlet', shape: 'loft', at: [0, 0, 0], ...paint2, sections: [{ x: 1.15, width: 0.94, height: 0.44, y: 0, round: 0.15 }, { x: 1.5, width: 0.86, height: 0.42, y: 0, round: 0.2 }, { x: 1.68, width: 0.52, height: 0.32, y: 0, round: 0.35 }] },
  cyl('Mantlet collar', 0.145, 0.24, [1.74, 0, 0], paint, { axis: 'x', round: 0.02 }),
  bolts('Collar bolt', [1.864, 0, 0], 1, [0, 0, 0], 0.012, { axis: 'x', repeat: undefined, at: [1.864, 0.115, 0], around: { count: 10, axis: 'x', center: [1.864, 0, 0] } }),
  cyl('Barrel rear sleeve', 0.098, 1.1, [2.35, 0, 0], paint, { axis: 'x' }),
  { name: 'Bore evacuator', shape: 'lathe', axis: 'x', at: [3.2, 0, 0], ...paint3, profile: [[0, -0.32], [0.09, -0.32], [0.135, -0.24], [0.135, 0.24], [0.085, 0.32], [0, 0.32]] },
  cyl('Barrel front sleeve', 0.083, 1.5, [4.2, 0, 0], paint, { axis: 'x' }),
  ...[2.15, 2.55, 3.75, 4.2, 4.65].map((x, i) => cyl(`Sleeve band ${i + 1}`, x < 3 ? 0.106 : 0.091, 0.035, [x, 0, 0], paint2, { axis: 'x' })),
  { name: 'Barrel muzzle', shape: 'pipe', axis: 'x', radius: 0.07, innerRadius: 0.05, height: 0.4, at: [4.98, 0, 0], ...dark },
  { name: 'Muzzle brake', shape: 'cylinder', axis: 'x', radius: 0.118, height: 0.46, round: 0.02, at: [5.3, 0, 0], ...paint2, inside: '#565a55',
    cut: [{ shape: 'cylinder', axis: 'x', radius: 0.052, height: 1 }, { shape: 'box', size: [0.12, 0.085, 0.5], at: [0, -0.1, 0], repeat: { count: 2, step: [0, 0.18, 0] } }] },
  cyl('Coaxial gun', 0.02, 0.16, [1.72, 0.06, 0.2], dark, { axis: 'x' }),
] }
const smoke = s => ({ name: s > 0 ? 'Smoke launchers right' : 'Smoke launchers left', at: [0.42, 0.36, s * 1.1], group: [
  box('Launcher bracket', [0.5, 0.16, 0.2], [0, 0, s * -0.05], paint2),
  ...[0, 1, 2, 3].flatMap(i => [0, 1].map(j => ({ name: `Launcher tube ${i * 2 + j + 1}`, shape: 'pipe', axis: [0.75, 0.5, s * 0.5], radius: 0.04, innerRadius: 0.03, height: 0.2, at: [-0.16 + i * 0.12, -0.03 + j * 0.1, s * (0.1 - j * 0.02)], ...dark })))] })
const basket = { name: 'Bustle rack', at: [-1.57, 0, 0], group: [
  ...[0.2, 0.38, 0.56].map((y, i) => tube(`Rack rail ${i + 1}`, [[0.06, y, -0.80], [-0.4, y, -0.80], [-0.45, y, -0.75], [-0.45, y, 0], [-0.45, y, 0.75], [-0.4, y, 0.80], [0.06, y, 0.80]], 0.014, paint2)),
  { name: 'Rack post', shape: 'cylinder', radius: 0.013, height: 0.38, at: [-0.45, 0.38, -0.74], repeat: { count: 9, step: [0, 0, 0.185] }, ...paint2 },
  { name: 'Rack side post', shape: 'cylinder', radius: 0.013, height: 0.38, at: [-0.36, 0.38, 0.80], repeat: { count: 3, step: [0.16, 0, 0] }, mirror: 'z', ...paint2 },
  { name: 'Rack floor bar', shape: 'box', size: [0.5, 0.018, 0.03], at: [-0.2, 0.2, -0.75], repeat: { count: 11, step: [0, 0, 0.15] }, ...paint2 },
  { name: 'Jerry can', at: [-0.2, 0.41, 0.49], repeat: { count: 2, step: [0, 0, 0.2] }, group: [
    box('Can', [0.32, 0.4, 0.15], [0, 0, 0], paint3, { round: 0.03 }), cyl('Can cap', 0.03, 0.04, [0.1, 0.21, 0], dark), box('Can grip', [0.14, 0.02, 0.09], [-0.03, 0.225, 0], paint2), box('Can grip post', [0.02, 0.04, 0.08], [-0.03, 0.205, 0], paint2)] },
  cyl('Tarp roll', 0.12, 0.85, [-0.17, 0.33, -0.38], canvas, { axis: 'z', round: 0.03 }), cyl('Bed roll', 0.09, 0.75, [-0.22, 0.525, -0.38], { material: 'matte', color: '#8d7f5c' }, { axis: 'z', round: 0.03 }),
  { name: 'Tarp strap', shape: 'cylinder', axis: 'z', radius: 0.125, height: 0.03, at: [-0.17, 0.33, -0.65], repeat: { count: 3, step: [0, 0, 0.27] }, ...wood },
  box('Ration crate', [0.32, 0.26, 0.32], [-0.2, 0.34, 0.24], wood), box('Crate strap', [0.33, 0.27, 0.03], [-0.2, 0.34, 0.24], dark)] }
const turret = { name: 'Turret', at: [0, D, 0], group: [
  cyl('Turret ring', 1.03, 0.12, [0, 0.04, 0], dark),
  { name: 'Turret shell', shape: 'loft', smooth: false, ...paint, sections: sec.map(([x, width, a, b]) => ({ x, width, height: b - a, y: (a + b) / 2, round: 0, taper: 0.2 })) },
  gun, cup, mg, hatch('Loader hatch', -0.32, roof(-0.32), -0.45, 0.24, { more: [scope('Loader periscope', 0.1, 0.09, 0)] }),
  { name: 'Gunner sight', at: [0.45, roof(0.45), 0.45], group: [
    box('Sight housing', [0.3, 0.22, 0.3], [0, 0.09, 0], paint2, { round: 0.02 }), box('Sight glass', [0.015, 0.11, 0.2], [0.15, 0.115, 0], glass, { round: 0.003 }), box('Sight hood', [0.09, 0.02, 0.28], [0.17, 0.19, 0], paint2), bolts('Sight bolt', [-0.1, 0.205, -0.11], 2, [0, 0, 0.22])] },
  smoke(1), smoke(-1),
  ...[-1, 1].map(s => ({ name: s > 0 ? 'Turret bin right' : 'Turret bin left', at: [-1.09, 0.38, s * 1.06], turn: [0, -s * 11.31, 0], group: [
    box('Bin body', [0.86, 0.3, 0.44], [0, 0, s * -0.07], paint3, { round: 0.015 }), box('Bin lid', [0.88, 0.03, 0.46], [0, 0.15, s * -0.07], paint, { round: 0.008 }),
    box('Bin latch', [0.04, 0.08, 0.02], [-0.3, 0.11, s * 0.155], steel, { round: 0.004, repeat: { count: 3, step: [0.3, 0, 0] } }), box('Bin rib', [0.02, 0.24, 0.02], [-0.15, -0.02, s * 0.152], paint2, { round: 0.003, repeat: { count: 2, step: [0.3, 0, 0] } })] })),
  basket,
  { name: 'Vent dome', shape: 'sphere', half: true, radius: 0.12, at: [-1.0, roof(-1.0) - 0.02, 0.0], ...paint2 }, cyl('Vent skirt', 0.145, 0.03, [-1.0, roof(-1) + 0.005, 0], paint),
  ...[-1, 1].flatMap(s => [cyl(s > 0 ? 'Antenna base right' : 'Antenna base left', 0.045, 0.1, [-1.38, roof(-1.38) + 0.035, s * 0.66], dark, { radiusTop: 0.03 }),
    { name: s > 0 ? 'Antenna spring right' : 'Antenna spring left', shape: 'spring', radius: 0.02, height: 0.1, turns: 6, tube: 0.006, at: [-1.38, roof(-1.38) + 0.13, s * 0.66], ...steel },
    cyl(s > 0 ? 'Antenna right' : 'Antenna left', 0.008, 1.0, [-1.38, roof(-1.38) + 0.58, s * 0.66], dark, { radiusTop: 0.004 })]),
  cyl('Wind sensor mast', 0.014, 0.3, [-1.3, roof(-1.3) + 0.13, 0.25], dark), cyl('Wind sensor head', 0.03, 0.08, [-1.3, roof(-1.3) + 0.3, 0.25], paint2, { round: 0.01 }),
  ...[[0.62, 0.8], [-1.25, 0.72]].map(([x, z], i) => ({ name: `Turret lifting eye ${i + 1}`, shape: 'torus', radius: 0.05, tube: 0.015, at: [x, roof(x) + 0.03, z], mirror: 'z', ...dark })),
  bolts('Roof bolt', [0.6, roof(0.6) + 0.002, -0.3], 5, [0, 0, 0.15]),
] }
export const info = { pitch, count, phase: toothPhase }
export default { title: 'Battle tank', view: { yaw: 40, pitch: 18 }, parts: [
  hull, tub, { name: 'Running gear', mirror: 'z', group: running }, glacis, ...nose, ...deck, ...rear, turret ] }
