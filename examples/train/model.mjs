// "Crimson Express": a 4-6-2 express engine with tender, in metres. Rail top y=0, front +x, right side +z.
const D = Math.PI / 180
const cos = d => Math.cos(d * D), sin = d => Math.sin(d * D)
const used = new Map()
const nm = n => { const k = n.toLowerCase(); const c = (used.get(k) || 0) + 1; used.set(k, c); return c === 1 ? n : `${n} ${c}` }
const part = (shape, name, o) => ({ name: nm(name), shape, ...o })
const box = (n, size, at, o = {}) => part('box', n, { size, at, ...o })
const cyl = (n, radius, height, at, axis, o = {}) => part('cylinder', n, { radius, height, at, axis, ...o })
const rod = (n, a, b, radius, o = {}) => part('cylinder', n, { between: [a, b], radius, ...o })
const ext = (n, outline, depth, at, o = {}) => part('extrude', n, { outline, depth, at, ...o })
const tube = (n, path, radius, o = {}) => part('tube', n, { path, radius, ...o })
const pipe = (n, radius, innerRadius, height, at, axis, o = {}) => part('pipe', n, { radius, innerRadius, height, at, axis, ...o })
const group = (name, group, o = {}) => ({ name: nm(name), group: group.flat(9).filter(Boolean), ...o })
const both = (name, kids) => group(name, kids, { mirror: 'z' })
const rivets = (n, at, step, count, r = 0.013, o = {}) => part('sphere', n, { radius: r, at, repeat: { count, step }, ...BLK, ...o })

// ---- finishes
const CRIM = { material: 'paint:#780c18' }
const BLK = { material: 'satin', color: '#3c4046' }
const SMOKE = { material: 'satin', color: '#43474e' }
const GOLD = { material: 'satin', color: '#e0ac38' }
const BRASS = { material: 'metal', color: '#ffd878' }
const COPPER = { material: 'metal', color: '#f09a6c' }
const STEEL = { material: 'steel', color: '#d3d8de' }
const DULL = { material: 'titanium', color: '#9a9fa7' }
const RED = { material: 'paint:#c3261b' }
const CREAM = { material: 'satin', color: '#efe3c6' }
const WOOD = { material: 'wood', color: '#8a5a34' }

// ---- outlines
const arcPts = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * cos(a), cy + r * sin(a)] })
const rrect = (x0, y0, x1, y1, r, n = 5) => [...arcPts(x1 - r, y1 - r, r, 0, 90, n), ...arcPts(x0 + r, y1 - r, r, 90, 180, n), ...arcPts(x0 + r, y0 + r, r, 180, 270, n), ...arcPts(x1 - r, y0 + r, r, 270, 360, n)]
const ringRect = (n, x0, y0, x1, y1, r, w, z, o = GOLD, d = 0.006) => ext(n, rrect(x0, y0, x1, y1, r), d, [0, 0, z], { holes: [rrect(x0 + w, y0 + w, x1 - w, y1 - w, Math.max(0.01, r - w))], bevel: 0, ...o })
// The same outline twice: a broad black band edged with a fine gold line.
const lining = (n, x0, y0, x1, y1, r, z) => { const s = Math.sign(z); return [ringRect(n + ' black line', x0, y0, x1, y1, r, 0.045, z, { material: 'satin', color: '#2f3237' }), ringRect(n + ' gold line', x0 + 0.045, y0 + 0.045, x1 - 0.045, y1 - 0.045, Math.max(0.02, r - 0.045), 0.016, z + s * 0.002)] }

// ---- running gear numbers
const R = 1.015, AX = R, CR = 0.34, L = 3.2, T = 3, S = -1 / T // one turn of the drivers in T s, rolling forward
const DRV = [2.2, 0, -2.2]
const PHI = { 1: -38, '-1': -128 } // crank angles at rest, right and left a quarter turn apart
const wrap = p => ((p + 180) % 360 + 360) % 360 - 180
const phase = a => wrap(-a) / 360
const BY = 2.9 // boiler centre
const rB = x => 0.93 + (4.55 - x) / 7.25 * 0.11 // barrel radius
const CX = 4.95, CZ = 1.02, VY = 1.62

const spokes = (n, count, r0, r1, w0, w1, depth) => ext('Spokes ' + n, [[-w0 / 2, r0], [w0 / 2, r0], [w1 / 2, r1], [-w1 / 2, r1]], depth, [0, 0, 0], { bevel: depth * 0.28, around: { count, axis: 'z' }, ...CRIM })
function wheel (n, x, r, sg, z, { count = 12, speed = S * R / r, crank = null, main = false, tyre = 0.075 } = {}) {
  const k = []
  k.push(cyl(n + ' hub', r * 0.17 + 0.02, 0.2, [0, 0, 0], 'z', { ...CRIM }))
  k.push(pipe(n + ' tyre', r, r - tyre, 0.135, [0, 0, 0], 'z', { round: 0.012, ...STEEL }))
  k.push(pipe(n + ' flange', r + 0.03, r - tyre, 0.034, [0, 0, -sg * 0.072], 'z', { ...STEEL }))
  k.push(pipe(n + ' rim', r - tyre + 0.002, r - tyre - 0.06, 0.115, [0, 0, 0], 'z', { ...CRIM }))
  k.push(pipe(n + ' rim line', r - tyre - 0.004, r - tyre - 0.02, 0.006, [0, 0, sg * 0.06], 'z', { ...GOLD }))
  k.push(spokes(n, count, r * 0.15, r - tyre - 0.04, r * 0.1, r * 0.055, 0.075))
  k.push(cyl(n + ' axle end', r * 0.1 + 0.01, 0.03, [0, 0, sg * 0.112], 'z', { ...STEEL }))
  k.push(cyl(n + ' axle centre', r * 0.03, 0.012, [0, 0, sg * 0.13], 'z', { ...BLK }))
  if (crank !== null) {
    const px = CR * cos(crank), py = CR * sin(crank)
    k.push(ext(n + ' crank web', [...arcPts(0, 0, 0.19, 90, 270, 8), ...arcPts(CR, 0, 0.135, -90, 90, 8)], 0.15, [0, 0, sg * 0.01], { turn: [0, 0, crank], bevel: 0.02, ...CRIM }))
    const a = main ? 54 : 44, rr = r - tyre - 0.05
    k.push(ext(n + ' balance weight', arcPts(0, 0, rr, 180 - a, 180 + a, 24), 0.12, [0, 0, 0], { turn: [0, 0, crank], bevel: 0.012, ...CRIM }))
    k.push(cyl(n + ' crank pin', 0.062, main ? 0.34 : 0.22, [px, py, sg * (main ? 0.2 : 0.14)], 'z', { ...STEEL }))
    if (main) { // return crank: from the main pin back to a small pin that drives the valve gear
      const e = crank - 90, ex = 0.17 * cos(e), ey = 0.17 * sin(e)
      k.push(part('box', n + ' return crank', { size: [0.11, 1, 0.05], between: [[px, py, sg * 0.37], [ex, ey, sg * 0.37]], round: 0.015, ...STEEL }))
      k.push(cyl(n + ' return crank boss', 0.082, 0.056, [px, py, sg * 0.37], 'z', { ...STEEL }))
      k.push(cyl(n + ' return crank pin', 0.045, 0.14, [ex, ey, sg * 0.42], 'z', { ...STEEL }))
    }
  }
  return group(n, k, { at: [x, r, sg * z], move: { type: 'spin', axis: 'z', speed } })
}
const axle = (n, x, r, w) => cyl(n, 0.085, w, [x, r, 0], 'z', { ...DULL })

// ---- one side of the motion
function motion (sg) {
  const s = sg > 0 ? 'Right' : 'Left', ph = PHI[sg], out = []
  const rest = [CR * cos(ph), AX + CR * sin(ph)]
  DRV.forEach((x, i) => out.push(wheel(`${s} driver ${i + 1}`, x, R, sg, 0.75, { count: 20, speed: S, crank: ph, main: i === 1 })))
  // Coupling rod: circles with the pins without turning (an orbit, with the same turn taken back).
  const zc = 0.925
  const rodBar = (x0, x1) => ext(`${s} coupling rod bar`, [[x0, -0.062], [(x0 + x1) / 2, -0.078], [x1, -0.062], [x1, 0.062], [(x0 + x1) / 2, 0.078], [x0, 0.062]], 0.05, [0, 0, 0], { bevel: 0.008, ...STEEL })
  const flute = (x0, x1) => ext(`${s} coupling rod flute`, rrect(x0, -0.036, x1, 0.036, 0.03, 4), 0.054, [0, 0, 0], { bevel: 0.002, material: 'satin', color: '#6b1a20' })
  out.push(group(`${s} coupling rod`, [
    cyl(`${s} coupling rod main bush`, 0.125, 0.085, [0, 0, 0], 'z', { ...STEEL }),
    cyl(`${s} coupling rod bush`, 0.115, 0.075, [2.2, 0, 0], 'z', { ...STEEL, repeat: { count: 2, step: [-4.4, 0, 0] } }),
    cyl(`${s} coupling rod brass`, 0.075, 0.082, [2.2, 0, 0], 'z', { ...BRASS, repeat: { count: 2, step: [-4.4, 0, 0] } }),
    part('cylinder', `${s} coupling rod nut`, { radius: 0.05, height: 0.05, at: [2.2, 0, sg * 0.05], axis: 'z', ...DULL, repeat: { count: 2, step: [-4.4, 0, 0] } }),
    cyl(`${s} rod oil cup`, 0.026, 0.05, [2.2, 0.13, 0], 'y', { ...BRASS, repeat: { count: 3, step: [-2.2, 0, 0] } }),
    rodBar(0.1, 2.12), rodBar(-2.12, -0.1), flute(0.2, 2.02), flute(-2.02, -0.2)
  ], { at: [rest[0], rest[1], sg * zc], move: [{ type: 'orbit', axis: 'z', center: [0, AX, sg * zc], speed: S }, { type: 'spin', axis: 'z', speed: -S }] }))
  // Points the hinged rods hang from.
  const zr = 1.02
  out.push(group(`${s} big end carrier`, [group(`${s} big end`, [cyl(`${s} big end strap`, 0.15, 0.085, [0, 0, 0], 'z', { ...STEEL }), cyl(`${s} big end brass`, 0.095, 0.094, [0, 0, 0], 'z', { ...BRASS })], { at: [rest[0], rest[1] - AX, 0] })], { at: [0, AX, sg * zr], move: { type: 'spin', axis: 'z', speed: S } }))
  // Crosshead: true crank-and-rod travel.
  out.push(group(`${s} crosshead`, [
    cyl(`${s} crosshead pin`, 0.062, 0.2, [0, 0, 0], 'z', { ...STEEL }),
    box(`${s} crosshead body`, [0.34, 0.24, 0.07], [0.03, 0, sg * 0.062], { round: 0.03, ...STEEL }),
    box(`${s} crosshead inner body`, [0.34, 0.24, 0.05], [0.03, 0, -sg * 0.065], { round: 0.02, ...STEEL }),
    box(`${s} crosshead slipper`, [0.5, 0.05, 0.17], [0.02, 0.14, 0], { mirror: undefined, round: 0.012, ...BRASS }),
    box(`${s} crosshead lower slipper`, [0.5, 0.05, 0.17], [0.02, -0.14, 0], { round: 0.012, ...BRASS }),
    cyl(`${s} piston rod`, 0.045, 1.5, [0.95, 0, 0], 'x', { ...STEEL }),
    cyl(`${s} piston rod cotter`, 0.07, 0.16, [0.24, 0, 0], 'x', { ...STEEL }),
    box(`${s} drop arm`, [0.09, 0.36, 0.04], [0.06, -0.24, sg * 0.12], { round: 0.018, ...STEEL }),
    cyl(`${s} drop arm pin`, 0.036, 0.1, [0.06, -0.38, sg * 0.14], 'z', { ...STEEL })
  ], { at: [L, AX, sg * zr], move: { type: 'slide', axis: 'x', distance: 2 * CR, period: T, phase: phase(ph), rod: L } }))
  const link = (n, a, b, w, t, o = STEEL) => part('box', n, { link: [a, b], size: [w, 1, t], round: Math.min(w, t) * 0.25, ...o })
  out.push(link(`${s} connecting rod`, `${s} big end`, `${s} crosshead`, 0.145, 0.062))
  out.push(link(`${s} connecting rod flute`, `${s} big end`, `${s} crosshead`, 0.078, 0.066, { material: 'satin', color: '#6b1a20' }))
  // Valve gear.
  const zg = 1.17, e = ph - 90
  const mover = (n, at, distance, a, kids) => group(n, kids, { at, move: { type: 'slide', axis: 'x', distance, period: T, phase: phase(a) } })
  const pin = (n, r = 0.05, h = 0.09) => cyl(n, r, h, [0, 0, 0], 'z', { ...STEEL })
  out.push(group(`${s} eccentric carrier`, [group(`${s} eccentric end`, [cyl(`${s} eccentric boss`, 0.078, 0.06, [0, 0, 0], 'z', { ...STEEL })], { at: [0.17 * cos(e), 0.17 * sin(e), 0] })], { at: [0, AX, sg * zg], move: { type: 'spin', axis: 'z', speed: S } }))
  const TX = 1.98, TY = 1.56
  // The expansion link rocks about its trunnion, a quarter turn behind the crank's own slide (a slide starts at its end, a swing in the middle).
  const bar = (n, y) => box(n, [0.13, Math.abs(y), 0.06], [0, y / 2, 0], { round: 0.015, ...STEEL })
  out.push(group(`${s} expansion link`, [
    bar(`${s} expansion link lower`, -0.5), bar(`${s} expansion link upper`, 0.34),
    group(`${s} link foot`, [pin(`${s} link foot pin`, 0.058)], { at: [0, -0.5, 0] }), group(`${s} link head`, [pin(`${s} link head pin`, 0.048)], { at: [0, 0.34, 0] })
  ], { at: [TX, TY, sg * zg], move: { type: 'swing', axis: 'z', angle: 19.9, period: T, phase: phase(e) + 0.25 } }))
  out.push(mover(`${s} die block`, [TX, TY + 0.2, sg * zg], 0.14, e + 180, [box(`${s} die block brass`, [0.12, 0.12, 0.1], [0, 0, 0], { ...BRASS })]))
  out.push(cyl(`${s} link trunnion`, 0.085, 0.16, [TX, TY, sg * (zg)], 'z', { ...STEEL }))
  out.push(link(`${s} eccentric rod`, `${s} eccentric end`, `${s} link foot`, 0.075, 0.04))
  out.push(mover(`${s} lever head`, [3.98, TY + 0.2, sg * zg], 0.13, e + 180, [pin(`${s} lever head pin`, 0.04)]))
  out.push(group(`${s} union end`, [pin(`${s} union end pin`, 0.036)], { at: [L + 0.74, AX - 0.38, sg * zg], move: { type: 'slide', axis: 'x', distance: 2 * CR, period: T, phase: phase(ph), rod: L } }))
  out.push(group(`${s} union start`, [pin(`${s} union start pin`, 0.036)], { at: [L + 0.06, AX - 0.38, sg * zg], move: { type: 'slide', axis: 'x', distance: 2 * CR, period: T, phase: phase(ph), rod: L } }))
  out.push(link(`${s} union link`, `${s} union start`, `${s} union end`, 0.055, 0.035))
  out.push(link(`${s} combination lever`, `${s} union end`, `${s} lever head`, 0.07, 0.04))
  out.push(link(`${s} radius rod`, `${s} die block`, `${s} lever head`, 0.075, 0.045))
  out.push(mover(`${s} valve spindle`, [4.02, VY, sg * CZ], 0.12, e + 180, [cyl(`${s} valve rod`, 0.032, 0.9, [0.42, 0, 0], 'x', { ...STEEL }), box(`${s} valve crosshead`, [0.16, 0.12, 0.1], [0, 0, 0], { ...STEEL }), cyl(`${s} valve crosshead pin`, 0.03, 0.2, [0, 0, sg * 0.08], 'z', { ...STEEL })]))
  // What holds it: slide bars, motion bracket, link bracket.
  out.push(box(`${s} top slide bar`, [1.95, 0.05, 0.13], [3.5, AX + 0.195, sg * zr], { ...STEEL }), box(`${s} bottom slide bar`, [1.95, 0.05, 0.13], [3.5, AX - 0.195, sg * zr], { ...STEEL }))
  out.push(ext(`${s} motion bracket`, [[-0.62, 1.05], [0.62, 1.05], [0.62, 0.92], [0.4, 0.42], [0.4, 0.17], [0.2, 0.17], [0.1, 0.3], [-0.1, 0.3], [-0.2, 0.17], [-0.4, 0.17], [-0.4, 0.42], [-0.62, 0.92]], 0.05, [2.56, AX, sg * 0.72], { axis: 'x', holes: [rrect(-0.32, 0.44, 0.32, 0.86, 0.1, 4)], ...CRIM }))
  out.push(box(`${s} link bracket`, [0.5, 0.08, 0.06], [TX, TY + 0.02, sg * 1.07], { ...BLK }), ext(`${s} link hanger plate`, [[-0.13, -0.12], [0.13, -0.12], [0.16, 0.02], [0.36, 0.52], [-0.36, 0.52], [-0.16, 0.02]], 0.03, [TX, TY, sg * 1.25], { ...CRIM, holes: [[[-0.09, 0.1], [0.09, 0.1], [0.24, 0.46], [-0.24, 0.46]]] }), cyl(`${s} link trunnion cap`, 0.06, 0.03, [TX, TY, sg * 1.275], 'z', { ...BRASS }))
  out.push(rivets(`${s} link hanger rivet`, [TX - 0.3, TY + 0.49, sg * 1.267], [0.12, 0, 0], 6, 0.011, { ...CRIM }))
  return out
}

// ---- cylinders
function cylinderSide (sg) {
  const s = 'Outside', z = sg * CZ, o = []
  o.push(cyl(`${s} cylinder`, 0.36, 1.06, [CX, AX, z], 'x', { round: 0.03, ...CRIM }))
  o.push(box(`${s} steam chest block`, [0.96, 0.72, 0.5], [CX, 1.34, sg * 0.9], { round: 0.05, ...CRIM }))
  o.push(cyl(`${s} valve chest`, 0.215, 1.26, [CX, VY, z], 'x', { round: 0.03, ...CRIM }))
  for (const dx of [-0.42, 0.42]) o.push(cyl(`${s} cylinder black band`, 0.364, 0.05, [CX + dx, AX, z], 'x', { round: 0, ...BLK }), cyl(`${s} cylinder gold band`, 0.366, 0.014, [CX + dx * 0.9, AX, z], 'x', { round: 0, ...GOLD }), cyl(`${s} valve gold band`, 0.219, 0.014, [CX + dx, VY, z], 'x', { round: 0, ...GOLD }))
  for (const [dx, d] of [[0.55, 1], [-0.55, -1]]) {
    o.push(cyl(`${s} cylinder cover`, 0.33, 0.06, [CX + dx, AX, z], 'x', { round: 0.02, ...STEEL }))
    o.push(cyl(`${s} cover boss`, d > 0 ? 0.17 : 0.1, 0.07, [CX + dx + d * 0.05, AX, z], 'x', { ...STEEL }))
    o.push(part('cylinder', `${s} cover bolt`, { radius: 0.02, height: 0.05, axis: 'x', at: [CX + dx + d * 0.035, AX + 0.28, z], around: { count: 14, axis: 'x', center: [CX, AX, z] }, ...DULL }))
    o.push(cyl(`${s} valve cover`, 0.18, 0.05, [CX + dx + d * 0.1, VY, z], 'x', { ...STEEL }))
    o.push(part('cylinder', `${s} valve bolt`, { radius: 0.016, height: 0.04, axis: 'x', at: [CX + dx + d * 0.13, VY + 0.145, z], around: { count: 8, axis: 'x', center: [CX, VY, z] }, ...DULL }))
  }
  o.push(cyl(`${s} tail rod`, 0.055, 0.34, [CX + 0.72, AX, z], 'x', { ...BRASS }))
  for (const dx of [-0.4, 0, 0.4]) o.push(cyl(`${s} drain cock`, 0.028, 0.12, [CX + dx, AX - 0.4, z], 'y', { ...BRASS }), tube(`${s} drain pipe`, [[CX + dx, AX - 0.46, z], [CX + dx + 0.06, AX - 0.52, z], [CX + 0.6, AX - 0.54 - dx * 0.05, z + sg * dx * 0.12], [CX + 0.98, AX - 0.6 - dx * 0.05, z + sg * dx * 0.12]], 0.014, { ...COPPER }))
  o.push(tube(`${s} steam pipe`, [[5.2, 2.86, sg * 0.6], [5.2, 2.84, sg * 0.88], [5.17, 2.68, sg * 1.07], [5.08, 2.35, sg * 1.09], [5.02, 1.72, sg * 1.04]], 0.135, { ...CRIM }))
  o.push(cyl(`${s} steam pipe elbow flange`, 0.2, 0.05, [5.2, 2.85, sg * 0.945], [0, 0.05, 1], { ...CRIM }), part('cylinder', `${s} elbow bolt`, { radius: 0.015, height: 0.04, axis: 'z', at: [5.2, 3.015, sg * 0.965], around: { count: 8, axis: 'z', center: [5.2, 2.85, 0] }, ...DULL }))
  o.push(cyl(`${s} steam pipe flange`, 0.2, 0.05, [5.01, 1.86, sg * 1.03], 'y', { ...CRIM }))
  o.push(part('cylinder', `${s} flange bolt`, { radius: 0.016, height: 0.04, at: [5.18, 1.9, sg * 1.03], around: { count: 8, axis: 'y', center: [5.01, 1.9, sg * 1.03] }, ...DULL }))
  o.push(cyl(`${s} cylinder relief valve`, 0.04, 0.14, [CX + 0.3, 1.86, z + sg * 0.02], 'y', { ...BRASS }))
  return o
}

// ---- frames, buffer beam, bogie, trailing truck
const frames = () => {
  const o = []
  const plate = [[6.9, 0.86], [6.9, 1.5], [5.9, 1.62], [-5.0, 1.62], [-7.15, 1.36], [-7.15, 1.02], [-3.5, 0.98], [-3.2, 0.72], [3.0, 0.72], [3.4, 0.98], [6.2, 0.98], [6.5, 0.86]]
  const holes = [[1.1], [-1.1], [3.05]].map(([x]) => rrect(x - 0.28, 1.12, x + 0.28, 1.44, 0.14, 4))
  o.push(ext('Main frame', plate, 0.045, [0, 0, 0.56], { holes, mirror: 'z', ...CRIM }))
  for (const x of [1.1, -1.1, 3.1, -3.6]) o.push(box('Frame stretcher', [0.06, 0.6, 1.1], [x, 1.2, 0], { ...BLK }))
  o.push(box('Front deck', [1.0, 0.04, 1.1], [6.45, 1.34, 0], { round: 0.004, ...BLK }), box('Front deck tread', [0.05, 0.012, 1.0], [6.1, 1.365, 0], { repeat: { count: 9, step: [0.09, 0, 0] }, round: 0.003, ...DULL }))
  o.push(rivets('Frame rivet', [6.8, 1.44, 0.59], [-0.12, 0, 0], 7, 0.014, { mirror: 'z', ...CRIM }))
  for (const x of DRV) o.push(axle('Driving axle', x, R, 1.4), box('Hornblock', [0.34, 0.5, 0.1], [x, R, 0.57], { mirror: 'z', ...BLK }))
  // Brake gear hung between the wheels
  for (const x of [1.13, -1.07, -3.32]) o.push(ext('Brake block', arcPts(0, 0, 1.03, -18, 18, 8).concat(arcPts(0, 0, 1.12, 18, -18, 8)), 0.11, [x + (x < -3 ? 1.12 : 1.07) - 2.14 * 0, R - 0.12, 0.75], { mirror: 'z', turn: [0, 0, 180], ...BLK }), rod('Brake hanger', [x - 0.05, 1.75, 0.68], [x - 0.02, 0.62, 0.68], 0.026, { mirror: 'z', ...BLK }))
  o.push(rod('Brake pull rod', [3.0, 0.5, 0.34], [-3.4, 0.5, 0.34], 0.024, { mirror: 'z', ...DULL }))
  // Sand pipes
  for (const x of [3.3, 1.12, -1.08]) o.push(tube('Sand pipe', [[x, 2.05, 0.82], [x + 0.02, 1.3, 0.86], [x - 0.02, 0.6, 0.84], [x - 0.42, 0.12, 0.76]], 0.02, { mirror: 'z', ...COPPER }))
  // Buffer beam
  o.push(box('Buffer beam', [0.07, 0.46, 2.62], [6.94, 1.1, 0], { round: 0.012, ...RED }))
  o.push(box('Buffer beam edge', [0.074, 0.022, 2.56], [6.943, 1.3, 0], { round: 0.004, ...GOLD }), box('Buffer beam lower edge', [0.074, 0.022, 2.56], [6.943, 0.9, 0], { round: 0.004, ...GOLD }))
  for (const y of [1.255, 0.945]) o.push(rivets('Beam rivet', [6.98, y, -1.22], [0, 0, 0.122], 21, 0.013, { ...RED }))
  o.push(part('lathe', 'Buffer', { axis: 'x', at: [6.97, 1.08, 0.9], mirror: 'z', profile: [[0.2, 0], [0.2, 0.04], [0.13, 0.06], [0.115, 0.3], [0.125, 0.32], [0.125, 0.36], [0.075, 0.36], [0.07, 0.5]], ...BLK }))
  o.push(part('lathe', 'Buffer head', { axis: 'x', at: [7.46, 1.08, 0.9], mirror: 'z', profile: [[0.07, 0], [0.09, 0.012], [0.225, 0.03], [0.235, 0.04], [0.225, 0.052], [0.12, 0.068], [0, 0.074]], material: 'satin', color: '#aeb4bc' }))
  o.push(part('cylinder', 'Buffer bolt', { radius: 0.02, height: 0.03, axis: 'x', at: [7.02, 1.08 + 0.165, 0.9], around: { count: 6, axis: 'x', center: [7, 1.08, 0.9] }, mirror: 'z', ...DULL }))
  o.push(tube('Coupling hook', [[6.95, 1.08, 0], [7.2, 1.08, 0], [7.34, 1.12, 0], [7.36, 1.22, 0], [7.28, 1.24, 0]], 0.036, { ...STEEL }))
  for (let i = 0; i < 3; i++) o.push(part('torus', 'Coupling chain', { radius: 0.075, tube: 0.02, scale: [0.72, 1.25, 1], at: [7.22, 0.98 - i * 0.15, 0], turn: [0, i % 2 ? 0 : 90, 0], ...STEEL }))
  for (const z of [0.42, -0.42]) o.push(tube('Brake hose', [[6.98, 1.2, z], [7.12, 1.24, z], [7.2, 1.1, z], [7.18, 0.8, z * 0.9], [7.08, 0.66, z * 0.8]], 0.032, { material: 'rubber', color: '#4a4d52' }), cyl('Hose coupling', 0.042, 0.07, [7.09, 0.68, z * 0.81], 'x', { ...BRASS }))
  for (const [y, z] of [[1.52, 0.9], [1.52, -0.9]]) o.push(cyl('Lamp iron', 0.02, 0.2, [6.86, y - 0.1, z], 'y', { ...BLK }), box('Head lamp', [0.17, 0.24, 0.18], [6.86, y + 0.05, z], { round: 0.02, material: 'paint:#efe9dc' }), pipe('Head lamp rim', 0.075, 0.055, 0.03, [6.955, y + 0.05, z], 'x', { ...BRASS }), cyl('Head lamp lens', 0.058, 0.02, [6.952, y + 0.05, z], 'x', { material: 'glow', color: '#ffe1a0' }), part('cylinder', 'Head lamp top', { radiusBottom: 0.07, radiusTop: 0.045, height: 0.07, at: [6.86, y + 0.2, z], material: 'paint:#efe9dc' }), part('torus', 'Head lamp handle', { radius: 0.05, tube: 0.009, arc: 180, at: [6.86, y + 0.23, z], turn: [0, 90, 0], ...BLK }))
  // Guard irons
  o.push(tube('Guard iron', [[6.72, 1.0, 0.72], [6.76, 0.5, 0.73], [6.85, 0.12, 0.74]], 0.03, { mirror: 'z', ...BLK }))
  // Bogie
  for (const [i, x] of [3.86, 6.03].entries()) o.push(both('Bogie wheel pair', [wheel(`Bogie wheel ${i + 1}`, x, 0.47, 1, 0.75, { count: 10, tyre: 0.06 })]))
  for (const x of [3.86, 6.03]) o.push(axle('Bogie axle', x, 0.47, 1.4))
  o.push(ext('Bogie frame', [[3.5, 0.5], [3.5, 0.74], [4.3, 0.8], [5.6, 0.8], [6.4, 0.74], [6.4, 0.5], [6.1, 0.38], [5.75, 0.5], [4.15, 0.5], [3.8, 0.38]], 0.05, [0, 0, 0.6], { mirror: 'z', ...BLK }))
  o.push(box('Bogie bolster', [0.5, 0.3, 1.2], [CX, 0.72, 0], { ...BLK }))
  // Trailing truck
  o.push(both('Trailing wheel pair', [wheel('Trailing wheel', -4.55, 0.56, 1, 0.75, { count: 12, tyre: 0.065 })]))
  o.push(axle('Trailing axle', -4.55, 0.56, 2.0))
  o.push(ext('Truck frame', [[-3.6, 0.72], [-3.6, 0.92], [-5.5, 0.92], [-5.5, 0.72], [-4.95, 0.62], [-4.85, 0.36], [-4.25, 0.36], [-4.15, 0.62]], 0.05, [0, 0, 1.0], { mirror: 'z', ...CRIM }))
  o.push(box('Truck arm', [0.1, 0.16, 0.5], [-3.66, 0.82, 0.8], { mirror: 'z', ...BLK }), box('Truck arm', [0.1, 0.16, 0.5], [-5.44, 0.82, 0.8], { mirror: 'z', ...BLK }))
  o.push(axlebox(-4.55, 0.56, 1.04), leaf(-4.55, 1.04, 1.03, 0.5))
  // Ash pan and grate box
  o.push(ext('Ash pan', [[-0.9, 1.72], [0.9, 1.72], [0.9, 1.5], [0.62, 1.12], [-0.62, 1.12], [-0.9, 1.5]], 1.75, [-4.25, 0, 0], { axis: 'x', bevel: 0.015, ...BLK }), box('Foundation ring', [2.0, 0.09, 1.96], [-4.22, 1.72, 0], { round: 0.015, ...DULL }), rivets('Foundation rivet', [-3.3, 1.72, 0.985], [-0.095, 0, 0], 20, 0.016, { mirror: 'z', ...DULL }), box('Ash door', [0.5, 0.16, 0.02], [-3.9, 1.6, 0.905], { repeat: { count: 2, step: [-0.68, 0, 0] }, mirror: 'z', ...DULL }))
  return o
}
const axlebox = (x, y, z) => [box('Axle box', [0.28, 0.3, 0.14], [x, y, z], { round: 0.03, mirror: 'z', ...BLK }), cyl('Axle box cover', 0.085, 0.04, [x, y, z + 0.08], 'z', { mirror: 'z', ...BRASS }), part('cylinder', 'Axle box bolt', { radius: 0.013, height: 0.03, axis: 'z', at: [x + 0.1, y + 0.1, z + 0.075], around: { count: 4, axis: 'z', center: [x, y, z] }, mirror: 'z', ...DULL })]
const leaf = (x, y, z, half) => [0, 1, 2, 3, 4].map(i => { const h = half * (1 - i * 0.17); return ext('Leaf spring', [...[-1, -0.5, 0, 0.5, 1].map(k => [k * h, 0.07 * k * k * (h / half) ** 2 - i * 0.022]), ...[1, 0.5, 0, -0.5, -1].map(k => [k * h, 0.07 * k * k * (h / half) ** 2 - i * 0.022 + 0.019])], 0.09, [x, y, z], { bevel: 0.003, mirror: 'z', ...DULL }) }).concat([box('Spring buckle', [0.09, 0.15, 0.12], [x, y - 0.035, z], { mirror: 'z', ...BLK }), rod('Spring hanger', [x + half * 0.97, y + 0.09, z], [x + half * 0.97, y - 0.16, z], 0.017, { mirror: 'z', ...DULL }), rod('Spring hanger', [x - half * 0.97, y + 0.09, z], [x - half * 0.97, y - 0.16, z], 0.017, { mirror: 'z', ...DULL })])

// ---- boiler
const boiler = () => {
  const o = []
  // Smokebox
  o.push(cyl('Smokebox', 0.955, 1.85, [5.45, BY, 0], 'x', { round: 0.012, ...SMOKE }))
  o.push(cyl('Smokebox front ring', 0.985, 0.07, [6.36, BY, 0], 'x', { round: 0.025, ...SMOKE }))
  for (const x of [6.22, 4.62]) o.push(part('sphere', 'Smokebox rivet', { radius: 0.0145, at: [x, BY + 0.956, 0], around: { count: 48, axis: 'x', center: [x, BY, 0] }, ...SMOKE }), part('sphere', 'Smokebox rivet', { radius: 0.0145, at: [x - 0.055, BY + 0.956 * cos(3.75), 0.956 * sin(3.75)], around: { count: 48, axis: 'x', center: [x, BY, 0] }, ...SMOKE }))
  for (const a of [28, -28]) o.push(part('sphere', 'Smokebox seam rivet', { radius: 0.0145, at: [6.1, BY + 0.956 * cos(a), 0.956 * sin(a)], repeat: { count: 18, step: [-0.085, 0, 0] }, ...SMOKE }))
  o.push(part('sphere', 'Front ring rivet', { radius: 0.015, at: [6.397, BY + 0.925, 0], around: { count: 48, axis: 'x', center: [6.4, BY, 0] }, ...SMOKE }))
  o.push(part('lathe', 'Smokebox door', { axis: 'x', at: [6.385, BY, 0], smooth: true, profile: [[0, 0.17], [0.2, 0.163], [0.42, 0.135], [0.62, 0.085], [0.77, 0.03], [0.8, 0], [0.8, -0.02]], ...SMOKE }))
  o.push(part('torus', 'Door seal ring', { axis: 'x', radius: 0.8, tube: 0.018, at: [6.395, BY, 0], ...STEEL }))
  for (const y of [0.27, -0.27]) o.push(tube('Door hinge strap', [[6.47, BY + y, 0.79], [6.505, BY + y, 0.6], [6.555, BY + y, 0.34], [6.575, BY + y, 0.06], [6.56, BY + y, -0.2]], 0.03, { ...STEEL }), cyl('Hinge knuckle', 0.045, 0.13, [6.45, BY + y, 0.83], 'y', { ...STEEL }))
  o.push(cyl('Hinge pin', 0.02, 0.76, [6.45, BY, 0.83], 'y', { ...STEEL }))
  o.push(cyl('Door dart', 0.045, 0.16, [6.6, BY, 0], 'x', { ...BRASS }), part('torus', 'Door handwheel', { axis: 'x', radius: 0.15, tube: 0.016, at: [6.63, BY, 0], ...STEEL }), cyl('Handwheel spoke', 0.011, 0.3, [6.63, BY, 0], 'y', { around: { count: 3, axis: 'x', center: [6.63, BY, 0], arc: 180 }, ...STEEL }), rod('Door dart handle', [6.68, BY, 0], [6.68, BY - 0.25, 0.09], 0.016, { ...STEEL }))
  o.push(part('cylinder', 'Door clamp', { radius: 0.022, height: 0.05, axis: 'x', at: [6.42, BY + 0.855, 0], around: { count: 12, axis: 'x', center: [6.42, BY, 0] }, ...STEEL }))
  o.push(tube('Door handrail', arcPts(0, BY, 0.62, 28, 152, 14).map(([z, y]) => [6.56 - 0.0 * z, y, z]), 0.016, { ...STEEL }))
  for (const a of [40, 90, 140]) o.push(rod('Door rail post', [6.44, BY + 0.62 * sin(a), 0.62 * cos(a)], [6.565, BY + 0.62 * sin(a), 0.62 * cos(a)], 0.018, { ...STEEL }))
  o.push(ext('Front number plate', rrect(-0.33, -0.09, 0.33, 0.09, 0.03), 0.03, [6.56, BY + 0.4, 0], { axis: 'x', ...RED }), ...digits('2026', 6.58, BY + 0.4, 0, 0.115))
  o.push(cyl('Top lamp bracket', 0.03, 0.12, [6.3, BY + 0.98, 0], 'y', { ...SMOKE }), box('Top lamp', [0.17, 0.24, 0.18], [6.3, BY + 1.13, 0], { round: 0.02, material: 'paint:#efe9dc' }), pipe('Top lamp rim', 0.075, 0.055, 0.03, [6.395, BY + 1.13, 0], 'x', { ...BRASS }), cyl('Top lamp lens', 0.058, 0.02, [6.392, BY + 1.13, 0], 'x', { material: 'glow', color: '#ffe1a0' }), part('cylinder', 'Top lamp cap', { radiusBottom: 0.07, radiusTop: 0.045, height: 0.07, at: [6.3, BY + 1.28, 0], material: 'paint:#efe9dc' }))
  // Saddle
  o.push(ext('Smokebox saddle', [[-0.62, 1.2], [0.62, 1.2], [0.66, 1.75], [0.86, 2.42], [0.5, 2.2], [0, 2.05], [-0.5, 2.2], [-0.86, 2.42], [-0.66, 1.75]], 1.3, [5.4, 0, 0], { axis: 'x', ...BLK }))
  for (const x of [6.06, 4.74]) o.push(rivets('Saddle rivet', [x + (x > 5 ? 0 : 0), 1.32, 0.655], [0, 0.085, 0.0032], 6, 0.013, { mirror: 'z' }))
  // Barrel and firebox
  o.push(part('cylinder', 'Boiler barrel', { radiusTop: 0.93, radiusBottom: 1.04, height: 7.3, at: [0.93, BY, 0], axis: 'x', round: 0, ...CRIM }))
  for (const x of [4.5, 3.05, 1.6, 0.15, -1.3, -2.62]) {
    o.push(cyl('Boiler band', rB(x) + 0.008, 0.075, [x, BY, 0], 'x', { round: 0.004, material: 'satin', color: '#33363c' }))
    for (const d of [0.05, -0.05]) o.push(cyl('Boiler band gold', rB(x) + 0.0095, 0.014, [x + d, BY, 0], 'x', { round: 0, ...GOLD }))
  }
  const fb = (x, w, h, y, r) => ({ x, width: w, height: h, y, round: r })
  const top = 3.93
  o.push(part('loft', 'Firebox', { sections: [fb(-2.68, 2.09, 2.08, BY, 1), fb(-2.95, 2.1, 2.09, BY - 0.01, 0.62), fb(-3.15, 2.12, top - 1.78, (top + 1.78) / 2, 0.42), fb(-5.25, 2.12, top - 0.06 - 1.6, (top - 0.06 + 1.6) / 2, 0.42)], ...CRIM }))
  for (const x of [-3.2, -5.1]) { const t = x < -5 ? 0.056 : 0; o.push(part('loft', 'Firebox band', { sections: [fb(x - 0.035, 2.14, top - 1.7 - t, (top + 1.7 - t) / 2 + 0.005, 0.42), fb(x + 0.035, 2.14, top - 1.7 - t, (top + 1.7 - t) / 2 + 0.005, 0.42)], material: 'satin', color: '#33363c' }), ...[-1, 1].map(d => part('loft', 'Firebox gold band', { sections: [fb(x + d * 0.05 - 0.007, 2.143, top - 1.7 - t, (top + 1.7 - t) / 2 + 0.007, 0.42), fb(x + d * 0.05 + 0.007, 2.143, top - 1.7 - t, (top + 1.7 - t) / 2 + 0.007, 0.42)], ...GOLD }))) }
  for (const x of [-3.7, -4.15, -4.6]) o.push(cyl('Washout plug', 0.045, 0.05, [x, 3.28, 1.055], 'z', { mirror: 'z', ...BRASS }), part('cylinder', 'Washout plug head', { radius: 0.022, height: 0.05, at: [x, 3.28, 1.09], axis: 'z', mirror: 'z', ...BRASS }))
  // Chimney with a copper cap
  o.push(part('lathe', 'Chimney', { at: [5.45, 0, 0], open: true, smooth: false, profile: [[0.47, 3.68], [0.43, 3.78], [0.36, 3.86], [0.315, 3.95], [0.295, 4.1], [0.3, 4.3], [0.24, 4.3], [0.23, 3.7]], ...SMOKE }))
  o.push(part('lathe', 'Chimney cap', { at: [5.45, 0, 0], open: true, profile: [[0.302, 4.25], [0.315, 4.27], [0.312, 4.31], [0.33, 4.36], [0.372, 4.41], [0.385, 4.44], [0.375, 4.47], [0.33, 4.48], [0.262, 4.47], [0.25, 4.3]], ...COPPER }))
  o.push(cyl('Chimney bore', 0.24, 0.02, [5.45, 4.12, 0], 'y', { material: 'rubber', color: '#3a3d42' }))
  o.push(part('sphere', 'Chimney rivet', { radius: 0.014, at: [5.85, 3.83, 0], around: { count: 16, axis: 'y', center: [5.45, 3.83, 0] }, ...SMOKE }))
  // Dome: polished brass
  o.push(part('lathe', 'Steam dome', { at: [1.0, 0, 0], smooth: true, profile: [[0.52, 3.6], [0.5, 3.76], [0.43, 3.86], [0.4, 3.94], [0.39, 4.02], [0.365, 4.12], [0.31, 4.22], [0.22, 4.3], [0.11, 4.345], [0, 4.355]], ...BRASS }))
  o.push(part('lathe', 'Top feed cover', { at: [3.0, 0, 0], smooth: true, profile: [[0.33, 3.6], [0.31, 3.8], [0.25, 3.9], [0.22, 3.98], [0.12, 4.03], [0, 4.04]], ...CRIM }))
  { const sg = 1; o.push(both('Feed', [cyl('Clack valve', 0.07, 0.2, [3.0, 3.82, sg * 0.33], 'z', { ...BRASS }), tube('Feed pipe', [[3.0, 3.82, sg * 0.42], [2.98, 3.78, sg * 0.6], [2.96, 3.5, sg * 0.83], [2.94, 3.0, sg * 1.02], [2.92, 2.5, sg * 0.96], [2.9, 2.16, sg * 0.8]], 0.036, { ...COPPER })])) }
  // Safety valves and whistle
  for (const z of [0.17, -0.17]) o.push(part('lathe', 'Safety valve', { at: [-3.7, 3.9, z], profile: [[0.12, 0], [0.12, 0.05], [0.075, 0.07], [0.07, 0.24], [0.09, 0.26], [0.09, 0.3], [0.04, 0.32], [0.03, 0.4], [0, 0.41]], ...BRASS }))
  o.push(cyl('Safety valve base', 0.3, 0.05, [-3.7, 3.93, 0], 'y', { scale: [1, 1, 1.25], ...CRIM }))
  o.push(cyl('Whistle stem', 0.022, 0.24, [-4.75, 4.0, 0.25], 'y', { ...BRASS }), part('lathe', 'Whistle', { at: [-4.75, 4.1, 0.25], profile: [[0.045, 0], [0.05, 0.03], [0.02, 0.05], [0.02, 0.07], [0.048, 0.08], [0.048, 0.24], [0.02, 0.27], [0, 0.28]], ...BRASS }))
  // Handrails, their posts, and the pipes along the boiler
  const outer = o
  { const sg = 1, o = []
    const hy = 3.42, hz = x => Math.sqrt(rB(x) ** 2 - 0.52 ** 2)
    const rz = x => 0.9 + (6.3 - x) / 9.7 * 0.25 // a dead straight rail that clears the firebox shoulder
    o.push(rod('Boiler handrail', [6.3, hy, rz(6.3)], [-5.17, hy, rz(-5.17)], 0.019, { ...STEEL }), part('sphere', 'Handrail end', { radius: 0.03, at: [6.3, hy, rz(6.3)], ...STEEL }))
    for (const x of [6.15, 4.9, 3.7, 2.3, 0.85, -0.6, -2.0, -3.4, -4.9]) o.push(rod('Handrail post', [x, hy - 0.01, x < -2.7 ? 1.02 : hz(Math.min(x, 4.55)) - 0.03], [x, hy, rz(x)], 0.017, { ...STEEL }), part('sphere', 'Handrail knob', { radius: 0.031, at: [x, hy, rz(x)], ...STEEL }))
    o.push(tube('Ejector pipe', [[-5.2, 2.95, sg * 1.14], [-3.2, 2.95, sg * 1.14], [-2.4, 2.95, sg * 1.12], [3.9, 2.95, sg * 1.03], [4.45, 2.955, sg * 1.035], [4.66, 2.96, sg * 1.03], [4.78, 2.965, sg * 0.98], [4.8, 2.97, sg * 0.85]], sg > 0 ? 0.05 : 0.034, { ...COPPER }))
    o.push(cyl('Ejector flange', 0.1, 0.04, [4.795, 2.968, 0.965], 'z', { ...COPPER }))
    for (const x of [-4.4, -2.2, -0.8, 0.7, 2.3, 3.7]) o.push(pipe('Pipe clip', 0.066, 0.045, 0.045, [x, 2.95, sg * (x < -2.3 ? 1.135 : 1.12 - (x + 2.4) / 6.3 * 0.09)], 'x', { ...DULL }))
    for (const [i, y] of [2.74, 2.68, 2.62].entries()) o.push(tube('Oil pipe', [[-5.2, y, sg * 1.1], [-2.6, y, sg * 1.08], [1.0, y - 0.01, sg * 1.02], [3.6 - i * 0.05, y, sg * 0.99], [4.2 - i * 0.05, y - 0.12, sg * 1.02], [4.55 - i * 0.05, y - 0.55, sg * (1.02 + i * 0.03)], [4.62 + i * 0.12, 1.8, sg * 1.06]], 0.0125, { ...COPPER }))
    outer.push(both('Boiler side fittings', o))
  }
  return o
}
function digits (text, x, y, z0, h) { return [group('Front number', numerals(text, h, CREAM), { at: [x, y, z0], turn: [0, 90, 0] })] }
// Numerals cut from one plate each, in a cell 0.6 wide and 1 high.
const NUM = {
  0: { o: rrect(0, 0, 0.6, 1, 0.25, 5), h: rrect(0.17, 0.17, 0.43, 0.83, 0.12, 5) },
  2: { o: [[0, 0], [0.6, 0], [0.6, 0.17], [0.25, 0.17], [0.5, 0.45], ...arcPts(0.3, 0.7, 0.3, -20, 180, 14), [0.17, 0.7], ...arcPts(0.3, 0.7, 0.13, 180, -30, 10), [0, 0.13]] },
  6: { o: [...arcPts(0.3, 0.3, 0.3, 120, -180, 18).reverse().slice(0, -1), ...[[0.16, 0.56], [0.36, 1], [0.17, 1], [0.03, 0.62], [0, 0.42]]].filter((_, i) => true), h: arcPts(0.3, 0.3, 0.13, 0, 345, 12) }
}
NUM[6].o = [...arcPts(0.3, 0.3, 0.3, 180, 455, 18), [0.45, 1], [0.24, 1], [0.05, 0.55], [0, 0.42]]
const numerals = (text, h, o) => [...text].map((c, i) => ext('Numeral ' + c, NUM[c].o.map(([u, v]) => [(u - 0.3) * h, (v - 0.5) * h]), 0.01, [(i - (text.length - 1) / 2) * h * 0.8, 0, 0], { bevel: 0.001, ...(NUM[c].h ? { holes: [NUM[c].h.map(([u, v]) => [(u - 0.3) * h, (v - 0.5) * h])] } : {}), ...o }))
// Letters for the tender and the name plate, [x, y] in a cell 1 high.
const GL = {
  N: { w: 0.78, o: [[0, 0], [0.2, 0], [0.2, 0.62], [0.56, 0], [0.78, 0], [0.78, 1], [0.58, 1], [0.58, 0.38], [0.22, 1], [0, 1]] },
  O: { w: 0.86, o: arcPts(0.43, 0.5, 0.5, 0, 345, 23).map(([x, y]) => [0.43 + (x - 0.43) * 0.86, y]), h: arcPts(0.43, 0.5, 0.3, 0, 345, 23).map(([x, y]) => [0.43 + (x - 0.43) * 0.8, y]) },
  C: { w: 0.8, o: [...arcPts(0.43, 0.5, 0.5, 42, 318, 20), ...arcPts(0.43, 0.5, 0.29, 318, 42, 16)].map(([x, y]) => [0.43 + (x - 0.43) * 0.88, y]) },
  K: { w: 0.8, o: [[0, 0], [0.2, 0], [0.2, 0.34], [0.31, 0.46], [0.55, 0], [0.8, 0], [0.45, 0.62], [0.78, 1], [0.52, 1], [0.2, 0.62], [0.2, 1], [0, 1]] }
}
function word (text, h, depth, gap, o) {
  let x = 0; const cells = [...text].map(c => { const at = x; x += GL[c].w * h + gap; return [c, at] }); const W = x - gap
  return cells.map(([c, at]) => ext(`Letter ${c}`, GL[c].o.map(([u, v]) => [u * h, (v - 0.5) * h]), depth, [at - W / 2, 0, 0], { bevel: Math.min(0.004, depth * 0.2), ...(GL[c].h ? { holes: [GL[c].h.map(([u, v]) => [u * h, (v - 0.5) * h])] } : {}), ...o }))
}

// ---- running boards, steps, fittings on them
const boards = () => {
  const o = []
  const y = 2.12
  // The board's line in side view: level, then an easy S down to the buffer beam. A strip keeps its width round the bends.
  const run = [[-5.2, y], [5.35, y], ...arcPts(5.35, y - 0.42, 0.42, 82, 34, 8), ...arcPts(6.52, 1.35 + 0.48, 0.48, 214, 262, 8), [6.56, 1.35], [6.95, 1.35]]
  const side = off => run.map(([px, py], i) => { const p = run[Math.max(0, i - 1)], q = run[Math.min(run.length - 1, i + 1)], h = Math.hypot(q[0] - p[0], q[1] - p[1]); return [px + (q[1] - p[1]) / h * -off * -1 * -1, py + (q[0] - p[0]) / h * off] })
  const line = (top, t) => [...side(top), ...side(top - t).reverse()]
  const outer = o
  { const sg = 1, o = []
    o.push(ext('Running board', line(0, 0.035), 0.8, [0, 0, sg * 0.94], { bevel: 0.004, ...BLK }))
    o.push(ext('Running board valance', line(0.012, 0.13), 0.03, [0, 0, sg * 1.335], { bevel: 0.004, ...CRIM }))
    o.push(ext('Valance gold line', line(-0.085, 0.014), 0.008, [0, 0, sg * 1.351], { bevel: 0, ...GOLD }))
    o.push(ext('Valance top gold line', line(-0.012, 0.01), 0.008, [0, 0, sg * 1.351], { bevel: 0, ...GOLD }))
    for (const [x0, n] of [[-5.1, 48], [0.2, 48]]) o.push(rivets('Valance rivet', [x0, y - 0.048, sg * 1.352], [0.11, 0, 0], n, 0.0095, { ...CRIM }))
    for (const x of [-4.4, -1.1, 1.1, 3.3]) o.push(ext('Board bracket', [[0, 0], [0.5, 0], [0.5, -0.05], [0.05, -0.42], [0, -0.42]], 0.03, [x, y - 0.035, sg * 0.6], { axis: 'x', ...(sg > 0 ? { turn: [0, 0, 0] } : {}), scale: sg > 0 ? [1, 1, 1] : [1, 1, 1], ...BLK }))
    outer.push(both('Board fittings', o))
    }
  for (const sg of [1, -1]) {
    // Name plate standing on the board over the middle driver
    const arc = [...arcPts(0, -1.55, 1.98, 114, 66, 16), ...arcPts(0, -1.55, 1.7, 66, 114, 16)]
    o.push(group('Name plate', [ext('Name plate back', arc, 0.03, [0, 0, 0], { ...RED }), ext('Name plate rim', [...arcPts(0, -1.55, 2.0, 114.6, 65.4, 16), ...arcPts(0, -1.55, 1.68, 65.4, 114.6, 16)], 0.024, [0, 0, -0.004], { ...BRASS }), ...'NOCK'.split('').map((c, i) => { const a = 90 - (i - 1.5) * 8.2; return group('Plate letter', word(c, 0.17, 0.02, 0, BRASS), { at: [1.84 * cos(a), -1.55 + 1.84 * sin(a), 0.02], turn: [0, 0, a - 90] }) })], { at: [0, y + 0.02, sg * 1.3], turn: [0, sg > 0 ? 0 : 180, 0] }))
    for (const x of [-0.55, 0.55]) o.push(rod('Name plate stay', [x, y, sg * 1.27], [x, y + 0.24, sg * 1.27], 0.016, { ...BRASS }))
  }
  { const sg = 1, o = []
    // Mechanical lubricators
    for (const x of [1.55, 2.15]) o.push(box('Lubricator', [0.3, 0.2, 0.2], [x, y + 0.13, sg * 1.18], { round: 0.02, ...BLK }), box('Lubricator lid', [0.32, 0.025, 0.22], [x, y + 0.24, sg * 1.18], { round: 0.008, ...BRASS }), part('torus', 'Lubricator wheel', { radius: 0.06, tube: 0.01, at: [x, y + 0.13, sg * 1.3], ...BRASS }), ...[-0.1, -0.05, 0, 0.05, 0.1].map(d => tube('Lubricator pipe', [[x + d, y + 0.08, sg * 1.09], [x + d, y + 0.08, sg * 1.0], [x + d * 1.4, y + 0.2, sg * 0.93], [x + d * 2 + 0.2, y + 0.5, sg * 1.0]], 0.009, { ...COPPER })))
    // Sand box fillers
    for (const x of [3.35, -1.9]) o.push(cyl('Sand filler', 0.075, 0.1, [x, y + 0.05, sg * 1.12], 'y', { ...BLK }), part('sphere', 'Sand filler cap', { radius: 0.085, half: true, at: [x, y + 0.1, sg * 1.12], scale: [1, 0.6, 1], ...BRASS }))
    // Front steps
    o.push(...[0.55, 0.95].map(h => box('Front step', [0.34, 0.03, 0.24], [6.62, h, sg * 1.18], { round: 0.006, ...BLK })), box('Front step hanger', [0.3, 0.8, 0.025], [6.62, 0.92, sg * 1.08], { ...BLK }))
    outer.push(both('Board gear', o))
  }
  // Reach rod (right) and the air pump (left)
  o.push(rod('Reach rod', [-5.6, 2.52, 1.2], [2.0, 2.26, 1.2], 0.024, { ...STEEL }))
  o.push(rod('Reach rod drop', [2.0, 2.27, 1.2], [2.0, 1.78, 1.2], 0.022, { ...STEEL }))
  const px = 3.95
  o.push(box('Air pump foot', [0.36, 0.16, 0.3], [px, 2.2, -1.17], { round: 0.02, ...BLK }), box('Air pump bracket', [0.1, 0.9, 0.34], [px, 2.72, -1.0], { round: 0.02, ...BLK }))
  for (const sg of [-1]) o.push(cyl('Air pump steam cylinder', 0.17, 0.36, [px, 3.0, sg * 1.17], 'y', { ...BLK }), cyl('Air pump air cylinder', 0.18, 0.36, [px, 2.44, sg * 1.17], 'y', { ...BLK }), part('cylinder', 'Air pump fin', { radius: 0.2, height: 0.016, at: [px, 2.29, sg * 1.17], repeat: { count: 8, step: [0, 0.043, 0] }, ...BLK }), cyl('Air pump rod', 0.05, 0.22, [px, 2.72, sg * 1.17], 'y', { ...STEEL }), cyl('Air pump cap', 0.13, 0.06, [px, 3.2, sg * 1.17], 'y', { ...BRASS }), cyl('Air pump band', 0.176, 0.03, [px, 3.0, sg * 1.17], 'y', { ...BRASS }), tube('Air pump pipe', [[px, 3.2, sg * 1.17], [px + 0.02, 3.38, sg * 1.13], [px + 0.2, 3.5, sg * 0.9], [px + 0.62, 3.55, sg * 0.76]], 0.028, { ...COPPER }), tube('Air pump delivery', [[px + 0.16, 2.42, sg * 1.22], [px + 0.32, 2.4, sg * 1.24], [px + 0.36, 2.2, sg * 1.2], [px + 0.3, 1.9, sg * 1.1]], 0.028, { ...COPPER }))
  return o
}

// ---- cab
const cab = () => {
  const o = []
  const x0 = -5.2, x1 = -7.05, y0 = 1.3, ye = 3.28, w = 1.36
  const side = [[x0, y0], [x0, ye], [x1, ye], [x1, 3.12], ...arcPts(x1, 2.62, 0.5, 78, 12, 7).map(([x, y]) => [x - 0.0, y]), [x1 + 0.5, 2.3], ...arcPts(x1 + 0.02, 2.24, 0.48, 0, -62, 6), [x1, 1.8], [x1, y0]]
  const outer = o
  for (const sg of [1, -1]) o.push(group('Cab number', plateNumber('2026', 0.2), { at: [-5.86, 2.11, sg * (w + 0.026)], turn: [0, sg > 0 ? 0 : 180, 0] }))
  { const sg = 1, o = []
    o.push(ext('Cab side', side, 0.04, [0, 0, sg * w], { holes: [rrect(-6.42, 2.42, -5.95, 3.08, 0.05, 4), rrect(-5.87, 2.42, -5.38, 3.08, 0.05, 4)], bevel: 0.004, ...CRIM }))
    for (const [a, b] of [[-6.42, -5.95], [-5.87, -5.38]]) o.push(ringRect('Cab window frame', a - 0.03, 2.39, b + 0.03, 3.11, 0.06, 0.035, sg * (w + 0.026), BRASS, 0.02), box('Cab pane', [b - a, 0.66, 0.012], [(a + b) / 2, 2.75, sg * w], { round: 0.002, material: 'glass', color: '#5f6c72' }))
    o.push(...lining('Cab', x1 + 0.08, 1.42, x0 - 0.08, 1.78, 0.06, sg * (w + 0.021)))
    o.push(...lining('Cab panel', -6.42, 1.9, x0 - 0.08, 2.32, 0.06, sg * (w + 0.021)))
    o.push(rivets('Cab rivet', [x0 - 0.035, 1.38, sg * (w + 0.022)], [0, 0.083, 0], 23, 0.0105, { ...CRIM }), rivets('Cab eave rivet', [x0 - 0.1, 3.23, sg * (w + 0.022)], [-0.085, 0, 0], 21, 0.0105, { ...CRIM }))
    o.push(tube('Cab handrail', [[x1 + 0.04, 1.42, sg * (w + 0.02)], [x1 - 0.07, 1.55, sg * (w + 0.03)], [x1 - 0.07, 2.9, sg * (w + 0.03)], [x1 + 0.04, 3.16, sg * (w + 0.02)]], 0.018, { ...BRASS }))
    o.push(box('Cab step hanger', [0.5, 0.95, 0.03], [-6.7, 0.86, sg * 1.2], { ...BLK }), ...[0.42, 0.78, 1.12].map(h => box('Cab step', [0.5, 0.03, 0.24], [-6.7, h, sg * 1.28], { round: 0.006, ...BLK })))
    o.push(box('Cab seat', [0.42, 0.07, 0.36], [-6.0, 2.32, sg * 1.1], { round: 0.03, material: 'plastic', color: '#3c5544' }), box('Cab seat back', [0.06, 0.4, 0.36], [-6.22, 2.55, sg * 1.1], { round: 0.025, material: 'plastic', color: '#3c5544' }), box('Cab seat post', [0.08, 0.5, 0.08], [-6.0, 2.04, sg * 1.1], { ...BLK }))
    // Injectors and pipes under the cab
    o.push(part('lathe', 'Injector', { axis: 'x', at: [-5.75, 1.08, sg * 1.12], profile: [[0.05, -0.28], [0.08, -0.2], [0.05, -0.12], [0.1, 0], [0.05, 0.12], [0.08, 0.2], [0.05, 0.3]], ...BRASS }), tube('Injector steam pipe', [[-5.45, 1.08, sg * 1.12], [-5.2, 1.1, sg * 1.13], [-5.05, 1.4, sg * 1.2], [-5.04, 1.98, sg * 1.18]], 0.034, { ...COPPER }), tube('Injector feed pipe', [[-6.02, 1.08, sg * 1.12], [-6.3, 1.05, sg * 1.1], [-6.6, 0.95, sg * 1.0], [-7.3, 0.92, sg * 0.95]], 0.04, { ...COPPER }), tube('Injector overflow', [[-5.75, 1.0, sg * 1.12], [-5.75, 0.8, sg * 1.13], [-5.7, 0.55, sg * 1.13]], 0.024, { ...COPPER }), tube('Delivery pipe', [[-5.6, 1.16, sg * 1.18], [-5.3, 1.3, sg * 1.2], [-4.9, 1.86, sg * 1.12], [-4.4, 1.96, sg * 1.1], [-3.4, 1.96, sg * 1.08], [2.5, 1.985, sg * 1.02], [2.86, 2.06, sg * 0.86], [2.9, 2.2, sg * 0.79]], 0.03, { ...COPPER }))
    outer.push(both('Cab sides', o))
  }
  // Front plate with the round-topped spectacle windows, and the roof
  const roofR = 1.78, roofY = 2.22, ang = 52
  const front = [[-w, y0 + 0.5], [w, y0 + 0.5], [w, ye], ...arcPts(0, roofY, roofR - 0.04, 90 - ang + 3, 90 + ang - 3, 20).filter(([, y]) => y >= ye), [-w, ye]]
  o.push(ext('Cab front', front, 0.04, [x0, 0, 0], { axis: 'x', holes: [1, -1].map(k => rrect(Math.min(k * 1.2, k * 1.325), 2.6, Math.max(k * 1.2, k * 1.325), 3.12, 0.04, 4)), bevel: 0.004, ...CRIM }))
  for (const k of [1, -1]) o.push(box('Spectacle glass', [0.012, 0.52, 0.125], [x0, 2.86, k * 1.262], { round: 0.002, material: 'glass', color: '#5f6c72' }))
  o.push(ext('Cab roof', [...arcPts(0, roofY, roofR, 90 - ang, 90 + ang, 28), ...arcPts(0, roofY, roofR - 0.04, 90 + ang, 90 - ang, 28)], 2.35, [-6.25, 0, 0], { axis: 'x', bevel: 0.006, ...SMOKE }))
  o.push(ext('Cab ceiling', [...arcPts(0, roofY, roofR - 0.045, 90 - ang + 1, 90 + ang - 1, 28), ...arcPts(0, roofY, roofR - 0.06, 90 + ang - 1, 90 - ang + 1, 28)], 2.1, [-6.27, 0, 0], { axis: 'x', bevel: 0.002, ...CREAM }))
  for (const x of [-5.12, -5.9, -6.68, -7.38]) o.push(ext('Roof rib', [...arcPts(0, roofY, roofR + 0.014, 90 - ang, 90 + ang, 28), ...arcPts(0, roofY, roofR - 0.01, 90 + ang, 90 - ang, 28)], 0.05, [x, 0, 0], { axis: 'x', bevel: 0.004, ...SMOKE }))
  for (const x of [-5.12, -5.9, -6.68, -7.38]) o.push(part('sphere', 'Roof rivet', { radius: 0.012, at: [x, roofY + (roofR + 0.016) * cos(ang - 2), -(roofR + 0.016) * sin(ang - 2)], around: { count: 33, axis: 'x', center: [x, roofY, 0], arc: (2 * ang - 4) * 33 / 32 }, ...SMOKE }))
  o.push(box('Roof ventilator', [0.7, 0.06, 0.75], [-6.28, roofY + roofR + 0.045, 0], { round: 0.02, ...SMOKE }))
  o.push(tube('Roof gutter', [[-5.05, roofY + (roofR + 0.012) * cos(ang - 6), (roofR + 0.02) * sin(ang - 6)], [-7.42, roofY + (roofR + 0.012) * cos(ang - 6), (roofR + 0.02) * sin(ang - 6)]], 0.016, { mirror: 'z', ...SMOKE }))
  // Floor
  o.push(box('Cab floor', [1.95, 0.05, 2.64], [-6.2, 1.78, 0], { round: 0.005, ...BLK }), box('Floor board', [0.2, 0.03, 2.4], [-5.75, 1.82, 0], { repeat: { count: 6, step: [-0.225, 0, 0] }, round: 0.006, ...WOOD }))
  o.push(box('Drag beam', [0.08, 0.4, 2.4], [-7.12, 1.1, 0], { ...BLK }))
  // Backhead
  o.push(ext('Backhead', [[-0.92, 1.8], [0.92, 1.8], [1.0, 2.3], [1.0, 3.2], ...arcPts(0.55, 3.35, 0.45, 0, 90, 6), ...arcPts(-0.55, 3.35, 0.45, 90, 180, 6), [-1.0, 3.2], [-1.0, 2.3]], 0.3, [-5.3, 0, 0], { axis: 'x', bevel: 0.06, ...SMOKE }))
  const f = -5.46
  o.push(ext('Fire hole ring', rrect(-0.27, -0.19, 0.27, 0.19, 0.16, 6), 0.05, [f, 2.2, 0], { axis: 'x', holes: [rrect(-0.2, -0.125, 0.2, 0.125, 0.11, 6)], ...STEEL }), ext('Fire glow', rrect(-0.21, -0.13, 0.21, 0.13, 0.11, 6), 0.02, [f, 2.2, 0], { axis: 'x', material: 'glow', color: '#ff6a14' }), ext('Fire heart', rrect(-0.13, -0.1, 0.13, 0.03, 0.06, 6), 0.02, [f - 0.006, 2.2, 0], { axis: 'x', material: 'glow', color: '#ffd873' }), part('sphere', 'Backhead stay', { radius: 0.014, at: [f + 0.012, 1.92, -0.8], repeat: { count: 9, step: [0, 0, 0.2] }, ...SMOKE }), part('sphere', 'Backhead stay', { radius: 0.014, at: [f + 0.012, 2.53, -0.8], repeat: { count: 9, step: [0, 0, 0.2] }, ...SMOKE }), box('Fire door', [0.035, 0.34, 0.24], [f - 0.04, 2.2, 0.36], { round: 0.02, ...BLK }), box('Fire door', [0.035, 0.34, 0.24], [f - 0.04, 2.2, -0.36], { round: 0.02, ...BLK }), box('Fire door rail', [0.05, 0.035, 1.1], [f - 0.03, 2.4, 0], { ...STEEL }), box('Fire door rail', [0.05, 0.035, 1.1], [f - 0.03, 2.0, 0], { ...STEEL }))
  for (const [y, z, r] of [[3.36, 0.0, 0.13], [3.3, 0.36, 0.1], [3.3, -0.36, 0.1], [3.08, 0.62, 0.075], [3.08, -0.62, 0.075]]) o.push(cyl('Gauge case', r, 0.07, [f - 0.06, y, z], 'x', { ...BRASS }), cyl('Gauge face', r * 0.84, 0.012, [f - 0.098, y, z], 'x', { round: 0.001, material: 'satin', color: '#f4efe2' }), box('Gauge needle', [0.008, r * 0.8, 0.012], [f - 0.108, y + r * 0.2, z + r * 0.12], { turn: [28, 0, 0], round: 0.002, ...RED }), cyl('Gauge pin', r * 0.09, 0.02, [f - 0.106, y, z], 'x', { ...BLK }))
  for (const z of [0.24, -0.24]) o.push(cyl('Water glass', 0.022, 0.34, [f - 0.09, 2.84, z], 'y', { material: 'glass', color: '#d9f0f8' }), cyl('Water level', 0.014, 0.18, [f - 0.09, 2.77, z], 'y', { material: 'satin', color: '#4b9ac0' }), ...[2.66, 3.02].map(y => cyl('Water glass fitting', 0.038, 0.06, [f - 0.09, y, z], 'y', { ...BRASS })), ...[2.66, 3.02].map(y => cyl('Water glass cock', 0.02, 0.12, [f - 0.05, y, z], 'x', { ...BRASS })))
  o.push(cyl('Regulator boss', 0.1, 0.09, [f - 0.03, 2.84, 0], 'x', { ...BRASS }), rod('Regulator handle', [f - 0.11, 2.84, 0], [f - 0.13, 3.06, 0.5], 0.02, { ...STEEL }), rod('Regulator handle', [f - 0.11, 2.84, 0], [f - 0.13, 2.62, -0.5], 0.02, { ...STEEL }), part('sphere', 'Regulator knob', { radius: 0.035, at: [f - 0.13, 3.06, 0.5], ...RED }), part('sphere', 'Regulator knob', { radius: 0.035, at: [f - 0.13, 2.62, -0.5], ...RED }))
  for (const [y, z] of [[3.56, 0.2], [3.56, -0.2], [3.52, 0.48], [3.52, -0.48], [2.66, 0.8], [2.66, -0.8], [2.42, 0.84], [2.42, -0.84]]) o.push(cyl('Valve stem', 0.016, 0.16, [f - 0.06, y, z], 'x', { ...BRASS }), part('torus', 'Valve wheel', { axis: 'x', radius: 0.055, tube: 0.012, at: [f - 0.14, y, z], ...RED }), part('cylinder', 'Valve wheel spoke', { radius: 0.007, height: 0.11, at: [f - 0.14, y, z], around: { count: 2, axis: 'x', center: [f - 0.14, y, z], arc: 180 }, ...RED }))
  o.push(cyl('Steam manifold', 0.05, 1.2, [f - 0.03, 3.62, 0], 'z', { ...BRASS }))
  for (const sg of [1, -1]) o.push(tube('Cab pipe', [[f - 0.03, 3.6, sg * 0.5], [f - 0.05, 3.45, sg * 0.7], [f - 0.05, 3.0, sg * 0.88], [f - 0.05, 2.4, sg * 0.95], [f, 1.85, sg * 0.96]], 0.022, { ...COPPER }), tube('Cab gauge pipe', [[f - 0.02, 3.6, sg * 0.3], [f - 0.05, 3.5, sg * 0.36], [f - 0.03, 3.38, sg * 0.36]], 0.012, { ...COPPER }), tube('Cab gauge pipe', [[f - 0.02, 3.6, sg * 0.42], [f - 0.05, 3.4, sg * 0.6], [f - 0.03, 3.14, sg * 0.62]], 0.012, { ...COPPER }))
  // Reversing screw on the driver's side
  o.push(box('Reverser stand', [0.5, 0.75, 0.12], [-5.75, 2.15, 0.98], { round: 0.03, ...BLK }), part('torus', 'Reverser wheel', { axis: 'x', radius: 0.19, tube: 0.017, at: [-6.05, 2.55, 0.98], ...STEEL }), cyl('Reverser spoke', 0.012, 0.38, [-6.05, 2.55, 0.98], 'y', { around: { count: 3, axis: 'x', center: [-6.05, 2.55, 0.98], arc: 180 }, ...STEEL }), cyl('Reverser screw', 0.03, 0.62, [-5.78, 2.55, 0.98], 'x', { ...BRASS }))
  return o
}
function plateNumber (text, h) { return numerals(text, h, GOLD) }

// ---- tender
const tender = () => {
  const o = []
  const a = -7.75, b = -14.0, mid = (a + b) / 2, len = a - b, w = 1.3, y0 = 1.42
  o.push(box('Tender platform', [len + 0.3, 0.07, 2.68], [mid, 1.38, 0], { round: 0.01, ...BLK }))
  o.push(box('Tender valance', [len + 0.3, 0.14, 0.03], [mid, 1.33, 1.34], { mirror: 'z', round: 0.004, ...CRIM }), box('Tender valance gold line', [len + 0.28, 0.013, 0.008], [mid, 1.285, 1.357], { mirror: 'z', round: 0, ...GOLD }))
  // Side sheets that flare out to a coping, over a tank
  const sheet = [[0, y0], [0, 2.86], [0.025, 2.98], [0.085, 3.08], [0.16, 3.13], [0.165, 3.1], [0.11, 3.05], [0.058, 2.96], [-0.012, 2.86], [-0.035, y0]]
  for (const sg of [1, -1]) o.push(ext('Tender side', sheet.map(([u, y]) => [-sg * u, y]), len, [mid, 0, sg * w], { axis: 'x', bevel: 0.004, ...CRIM }), tube('Tender coping', [[a, 3.125, sg * (w + 0.165)], [b, 3.125, sg * (w + 0.165)]], 0.02, { ...BRASS }))
  o.push(box('Tender back', [0.04, 1.55, 2 * w], [b + 0.02, y0 + 0.77, 0], { round: 0.004, ...CRIM }))
  o.push(box('Water tank', [len - 0.1, 1.2, 2 * w - 0.08], [mid, y0 + 0.6, 0], { round: 0.01, ...CRIM }), box('Tank top', [2.7, 0.06, 2 * w - 0.04], [b + 1.4, 2.86, 0], { round: 0.01, ...BLK }))
  o.push(box('Coal bulkhead', [0.05, 0.62, 2 * w - 0.02], [-11.25, 3.02, 0], { ...CRIM }), box('Coal front', [0.05, 1.7, 2 * w - 0.02], [-8.1, 2.28, 0], { ...CRIM }))
  o.push(box('Coal door', [0.04, 0.8, 0.7], [-8.06, 2.0, 0], { round: 0.01, ...BLK }), box('Coal door strap', [0.03, 0.05, 0.74], [-8.03, 1.8, 0], { repeat: { count: 2, step: [0, 0.4, 0] }, ...STEEL }), box('Footplate', [0.9, 0.05, 2.5], [-7.45, 1.76, 0], { round: 0.005, ...WOOD }))
  o.push(cyl('Hand brake', 0.022, 1.0, [-7.9, 2.0, 0.85], 'y', { ...STEEL }), part('torus', 'Hand brake wheel', { axis: 'y', radius: 0.15, tube: 0.016, at: [-7.9, 2.52, 0.85], ...BRASS }))
  for (const sg of [1, -1]) {
    const z = sg * (w + 0.003)
    o.push(...lining('Tender', b + 0.12, y0 + 0.13, a - 0.12, 2.82, 0.1, z))
    o.push(group('Tender name', word('NOCK', 0.56, 0.014, 0.34, GOLD), { at: [mid, 2.12, sg * (w + 0.008)], turn: [0, sg > 0 ? 0 : 180, 0] }))
    o.push(group('Tender name shade', word('NOCK', 0.56, 0.01, 0.34, { material: 'satin', color: '#33161a' }), { at: [mid + sg * 0.022, 2.098, sg * (w + 0.003)], turn: [0, sg > 0 ? 0 : 180, 0] }))
    for (const [x, n] of [[a - 0.06, 44], [a - 0.06 - 44 * 0.07, 45]]) for (const y of [y0 + 0.05, 2.87]) o.push(rivets('Tender rivet', [x, y, z + (y > 2.8 ? sg * 0.004 : 0)], [-0.07, 0, 0], n, 0.0105, { ...CRIM }))
    for (const x of [a - 0.05, b + 0.05]) o.push(rivets('Tender end rivet', [x, y0 + 0.13, z], [0, 0.075, 0], 18, 0.0105, { ...CRIM }))
    o.push(tube('Tender handrail', [[a - 0.05, 1.52, sg * 1.3], [a + 0.08, 1.65, sg * 1.34], [a + 0.08, 2.75, sg * 1.34], [a - 0.05, 2.86, sg * 1.3]], 0.018, { ...BRASS }))
    o.push(box('Tender step hanger', [0.45, 0.8, 0.03], [-8.05, 0.95, sg * 1.2], { ...BLK }), ...[0.5, 0.88].map(h => box('Tender step', [0.45, 0.03, 0.24], [-8.05, h, sg * 1.28], { round: 0.006, ...BLK })))
  }
  // Frames, wheels, boxes, springs
  const wx = [-9.05, -10.9, -12.75]
  const lobe = x => [[x + 0.62, 1.3], [x + 0.62, 1.02], [x + 0.36, 0.82], [x + 0.26, 0.42], [x - 0.26, 0.42], [x - 0.36, 0.82], [x - 0.62, 1.02], [x - 0.62, 1.3]]
  const lower = wx.flatMap(x => lobe(x).slice(1, -1))
  o.push(ext('Tender frame', [[-7.75, 1.32], [-7.75, 1.02], ...lower, [-14.05, 1.02], [-14.05, 1.32]], 0.045, [0, 0, 1.0], { mirror: 'z', ...CRIM }))
  for (const x of wx) { o.push(both('Tender wheel pair', [wheel('Tender wheel', x, 0.62, 1, 0.75, { count: 12, tyre: 0.07 })])); o.push(axle('Tender axle', x, 0.62, 2.0), axlebox(x, 0.62, 1.06), leaf(x, 1.12, 1.09, 0.56)) }
  o.push(box('Tender inner frame', [6.1, 0.2, 0.08], [mid, 1.22, 0.4], { mirror: 'z', ...BLK }))
  // Coal
  const rnd = seeded(7)
  const nc = 44, coalY = (u, v) => 2.86 + 0.62 * Math.pow(Math.max(0, (1 - u ** 4) * (1 - v ** 4)), 0.8) * (0.8 + 0.2 * Math.sin(u * 5 + v * 3))
  o.push(part('patch', 'Coal heap', { smooth: false, shell: 0.02, rows: Array.from({ length: nc }, (_, i) => Array.from({ length: nc }, (_, j) => { const u = i / (nc - 1) * 2 - 1, v = j / (nc - 1) * 2 - 1, e = Math.abs(u) === 1 || Math.abs(v) === 1; return [-9.67 + u * 1.53 + (e ? 0 : (rnd() - 0.5) * 0.05), coalY(u, v) + (rnd() - 0.5) * 0.15, v * 1.27 + (e ? 0 : (rnd() - 0.5) * 0.04)] })), material: 'satin', color: '#3b3e44' }))
  for (let i = 0; i < 21; i++) { const u = rnd() * 1.8 - 0.9, v = rnd() * 0.85, r = 0.06 + rnd() * 0.1; o.push(part('polyhedron', 'Coal', { radius: r, faces: rnd() > 0.5 ? 12 : 20, repeat: { count: 2, step: [-u * 0.9, coalY(-u * 0.2, v) - coalY(u, v), 0] }, mirror: 'z', at: [-9.67 + u * 1.5, coalY(u, v) + r * 0.15, 0.06 + v * 1.15], turn: [rnd() * 180, rnd() * 180, rnd() * 180].map(Math.round), scale: [1, 0.7 + rnd() * 0.3, 0.75 + rnd() * 0.4], material: 'satin', color: ['#3a3d42', '#474a51', '#54575e'][i % 3] })) }
  // Back: filler, ladder, lamps, buffers
  o.push(cyl('Water filler', 0.27, 0.14, [-12.9, 2.95, 0], 'y', { ...BLK }), cyl('Water filler lid', 0.29, 0.04, [-12.9, 3.04, 0], 'y', { ...BRASS }), box('Water filler clamp', [0.64, 0.03, 0.06], [-12.9, 3.075, 0], { ...STEEL }))
  o.push(rod('Tender ladder rail', [b - 0.1, 1.1, 0.55], [b - 0.1, 3.3, 0.55], 0.018, { repeat: { count: 2, step: [0, 0, 0.36] }, ...STEEL }), cyl('Tender ladder rung', 0.014, 0.36, [b - 0.1, 1.25, 0.73], 'z', { repeat: { count: 7, step: [0, 0.28, 0] }, ...STEEL }))
  for (const [x, dz] of [[b - 0.006, 0]]) o.push(ext('Tender back gold line', rrect(-1.12, y0 + 0.13, 1.12, 2.82, 0.1), 0.012, [x, 0, dz], { axis: 'x', bevel: 0, holes: [rrect(-1.1, y0 + 0.15, 1.1, 2.8, 0.085)], ...GOLD }))
  o.push(part('sphere', 'Tender back rivet', { radius: 0.0115, at: [b - 0.002, y0 + 0.05, 1.23], mirror: 'z', repeat: { count: 20, step: [0, 0.075, 0] }, ...CRIM }), part('sphere', 'Tender back rivet', { radius: 0.0115, at: [b - 0.002, 2.9, -1.2], repeat: { count: 33, step: [0, 0, 0.075] }, ...CRIM }))
  o.push(box('Rear buffer beam', [0.07, 0.46, 2.62], [b - 0.07, 1.1, 0], { round: 0.012, ...RED }))
  o.push(part('lathe', 'Rear buffer', { axis: '-x', at: [b - 0.1, 1.08, 0.9], mirror: 'z', profile: [[0.2, 0], [0.2, 0.04], [0.13, 0.06], [0.115, 0.3], [0.125, 0.32], [0.125, 0.36], [0.075, 0.36], [0.07, 0.44], [0.225, 0.46], [0.235, 0.48], [0.2, 0.505], [0, 0.52]], material: 'satin', color: '#7d838b' }))
  o.push(box('Tail lamp', [0.17, 0.24, 0.18], [b - 0.14, 1.55, -0.8], { round: 0.02, ...RED }), cyl('Tail lamp lens', 0.058, 0.02, [b - 0.235, 1.55, -0.8], 'x', { material: 'glow', color: '#ff3a24' }))
  return o
}
function seeded (s) { return () => { s = (s * 16807) % 2147483647; return s / 2147483647 } }

// ---- track
const track = () => {
  const o = [], X0 = -15.1, X1 = 8.1, len = X1 - X0, mid = (X0 + X1) / 2
  const railOut = [[-0.07, -0.16], [0.07, -0.16], [0.07, -0.145], [0.012, -0.128], [0.01, -0.045], [0.036, -0.032], [0.036, -0.006], [0.028, 0], [-0.028, 0], [-0.036, -0.006], [-0.036, -0.032], [-0.01, -0.045], [-0.012, -0.128], [-0.07, -0.145]]
  o.push(ext('Rail', railOut, len, [mid, 0, 0.755], { axis: 'x', bevel: 0.002, mirror: 'z', ...STEEL }))
  const n = 36, step = (len - 0.4) / (n - 1)
  o.push(group('Sleepers', [
    box('Sleeper', [0.25, 0.14, 2.62], [0, -0.245, 0], { round: 0.015, ...WOOD, color: '#6d4c33' }),
    box('Rail chair', [0.2, 0.05, 0.36], [0, -0.155, 0.755], { round: 0.012, mirror: 'z', ...BLK }),
    box('Rail clip', [0.12, 0.075, 0.07], [0, -0.115, 0.835], { round: 0.012, mirror: 'z', ...BLK }),
    box('Rail wedge', [0.12, 0.075, 0.07], [0, -0.115, 0.675], { round: 0.012, mirror: 'z', ...WOOD }),
    cyl('Chair bolt', 0.017, 0.05, [0.06, -0.12, 0.9], 'y', { mirror: 'z', ...DULL }), cyl('Chair bolt', 0.017, 0.05, [-0.06, -0.12, 0.62], 'y', { mirror: 'z', ...DULL })
  ], { at: [X0 + 0.2, 0, 0], repeat: { count: n, step: [step, 0, 0] } }))
  // Ballast: one rough sheet with periodic ends, laid six times, and loose stones on it.
  const rnd = seeded(42), tones = ['#7d7a75', '#8e8a84', '#66645f', '#9a958c', '#5c5a57', '#857c70'], A = 48, tile = len / 6
  const prof = z => { const k = Math.abs(z); return k < 1.72 ? -0.25 : -0.25 - (k - 1.72) / 0.5 * 0.36 }
  const noise = Array.from({ length: A - 1 }, () => Array.from({ length: A }, () => [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]))
  o.push(part('patch', 'Ballast bed', { smooth: false, shell: 0.02, at: [X0, 0, 0], repeat: { count: 6, step: [tile, 0, 0] }, rows: Array.from({ length: A }, (_, i) => Array.from({ length: A }, (_, j) => { const z = -2.22 + 4.44 * j / (A - 1), q = noise[i % (A - 1)][j], e = i === 0 || i === A - 1; return [i / (A - 1) * tile + (e ? 0 : q[0] * 0.05), prof(z) + q[1] * 0.095, z + q[2] * 0.05] })), material: 'ground', color: '#6f6b65', pattern: { kind: 'camo', color: '#847f77', size: 0.14, amount: 0.5 } }))
  o.push(ext('Ballast end', [[-2.2, -0.62], [2.2, -0.62], [1.7, -0.27], [-1.7, -0.27]], 0.04, [X0 + 0.02, 0, 0], { axis: 'x', material: 'ground', color: '#6d675f' }), ext('Ballast end', [[-2.2, -0.62], [2.2, -0.62], [1.7, -0.27], [-1.7, -0.27]], 0.04, [X1 - 0.02, 0, 0], { axis: 'x', material: 'ground', color: '#6d675f' }))
  const stone = (i, count, area) => part('polyhedron', 'Ballast stone', { radius: 0.045 + (i % 5) * 0.009, faces: [12, 20, 8, 12][i % 4], turn: [rnd() * 180, rnd() * 180, rnd() * 180].map(Math.round), scale: [1, 0.7 + rnd() * 0.3, 0.8], at: [0, 0, area[1] < 1 ? (rnd() - 0.5) * 0.52 : (rnd() - 0.5) * 0.3], spread: { count, area, formation: 'scatter', seed: 11 + i * 7, keep: 0.05 }, material: 'ground', color: tones[i % 6] })
  o.push(group('Ballast top', Array.from({ length: 14 }, (_, i) => stone(i, 60, [len - 0.4, 3.7])), { at: [mid, -0.225, 0] }))
  o.push(group('Ballast shoulder', Array.from({ length: 13 }, (_, i) => stone(i + 20, 60, [len - 0.4, 0.08])), { at: [mid, -0.42, 1.98], turn: [35.8, 0, 0], mirror: 'z' }))
  // A walnut plinth with a brass plate
  o.push(box('Plinth', [len + 0.36, 0.5, 4.86], [mid, -0.86, 0], { round: 0.05, material: 'wood', color: '#4b2d1e' }), box('Plinth foot', [len + 0.62, 0.14, 5.12], [mid, -1.12, 0], { round: 0.05, material: 'wood', color: '#3f2619' }), box('Plinth brass line', [len + 0.1, 0.03, 4.58], [mid, -0.605, 0], { round: 0.005, ...BRASS }))
  for (const sg of [1, -1]) o.push(group('Plinth plate', [ext('Plate', rrect(-1.1, -0.15, 1.1, 0.15, 0.05), 0.03, [0, 0, 0], { ...BRASS }), group('Plate words', word('NOCK', 0.17, 0.012, 0.05, { material: 'satin', color: '#3b2418' }), { at: [-0.42, 0, 0.018] }), group('Plate year', numerals('2026', 0.17, { material: 'satin', color: '#3b2418' }), { at: [0.62, 0, 0.018] })], { at: [mid, -0.85, sg * 2.44], turn: [0, sg > 0 ? 0 : 180, 0] }))
  return o
}

const steam = () => [
  { name: 'Exhaust steam', effect: 'steam', at: [5.45, 4.5, 0], size: 0.75, amount: 0.75 },
  { name: 'Safety valve steam', effect: 'steam', at: [-3.7, 4.3, 0.17], size: 0.2, amount: 0.4 }
]

const only = (globalThis.process?.env?.ONLY || '').split(',').filter(Boolean)
const all = {
  engine: () => group('Engine', [boiler(), frames(), both('Cylinders', cylinderSide(1)), boards()]),
  motion: () => group('Motion', [motion(1), motion(-1)]),
  cab: () => group('Cab', cab()),
  tender: () => group('Tender', tender()),
  track: () => group('Track', track()),
  steam: () => group('Steam', steam())
}
export default {
  title: 'Crimson Express, a 4-6-2 steam locomotive',
  mode: 'showpiece',
  detail: 'high',
  view: { yaw: 52, pitch: 7 },
  parts: [group('Locomotive', Object.keys(all).filter(k => !only.length || only.includes(k)).map(k => all[k]()))]
}
