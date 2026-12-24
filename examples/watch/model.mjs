// An open-back pocket watch, 18,000 beats an hour, running in real time (RATE 1): the fourth wheel turns once a minute.
// Plan coordinates (x right, v up) lie flat: world [x, y, -v]. Watch radius 12.5, plate top at y 0.
import * as T from './tools.mjs'
const { TAU, DEG, hyp, disc, seg, union, inter, sub, blend, carve, grow, sector, contour, flat, letters, straight, engrave, swings, J } = T
const RATE = 1, BEAT = 0.4 / RATE // one full swing of the balance (s)
const at = (p, y = 0) => [p[0], y, -p[1]]
const pol = (r, deg, c = [0, 0]) => [c[0] + r * Math.cos(deg * DEG), c[1] + r * Math.sin(deg * DEG)]
const dirOf = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0])
const BOX = [-10.4, -10.4, 10.4, 10.4]

// ---- colours
const RHOD = '#c4c1bb', GOLD = '#f0c465', ROSE = '#ffcb9a', STEEL = '#d5d9de', BLUE = '#1f3fae', RUBY = '#c2113a', INK = '#4a3a1e'

// ---- the train: centres from the pitch radii
const barrel = { n: 84, r: 4.1 }, centreP = { n: 12, r: 4.1 / 7 }, centre = { n: 80, r: 3.2 }, thirdP = { n: 10, r: 0.4 }, third = { n: 75, r: 2.7 }, fourthP = { n: 10, r: 0.36 }, fourth = { n: 80, r: 2.6 }, escP = { n: 8, r: 0.26 }
const C = [0, 0], B = pol(barrel.r + centreP.r, 135)
const Bal = [-2.55, -5.87], E = [1.32, -6.22]
const F = pol(fourth.r + escP.r, 34, E)
const Th = (() => { const d = hyp(...F), a = (3.6 ** 2 - 3.06 ** 2 + d * d) / (2 * d), h = Math.sqrt(3.6 ** 2 - a * a); return [F[0] / d * a - F[1] / d * h, F[1] / d * a + F[0] / d * h] })()
const ER = 1.36, eb = dirOf(E, Bal), P = [E[0] + 1.16 * ER * Math.cos(eb), E[1] + 1.16 * ER * Math.sin(eb)]
const parts = []; const add = (...p) => (parts.push(...p), p[0])

// ---- wheels
const toothed = (n, r, phase, deep = 1) => { const m = 2 * r / n, w = TAU / n, out = []
  for (let i = 0; i < n; i++) { const a = phase + i * w
    for (const [rr, k] of [[r - 1.2 * m * deep, -.27], [r, -.235], [r + .55 * m, -.15], [r + .95 * m, -.05], [r + .95 * m, .05], [r + .55 * m, .15], [r, .235], [r - 1.2 * m * deep, .27]]) out.push([rr * Math.cos(a + k * w), rr * Math.sin(a + k * w)]) }
  return out }
const windows = (n, r0, r1, spoke, turn = 0, rnd = .1) => contour(grow(sub(inter(disc(0, 0, r1 - rnd), (x, y) => r0 + rnd - hyp(x, y)), ...Array.from({ length: n }, (_, i) => seg(0, 0, ...pol(r1 + 1, turn + i * 360 / n), spoke / 2 + rnd))), rnd), [-r1 - .2, -r1 - .2, r1 + .2, r1 + .2], r1 / 70, r1 / 900)
// A crisp flat face over a softly bevelled body (the engine smooths a bevel into the whole flat it borders).
const FACE = { wire: 'none', bevel: 0 }
const wheel = (name, { n, r }, phase, y, thick, spokes) => { const m = 2 * r / n, face = (x, v) => hyp(x, v) - (r - 1.7 * m)
  const spokesOf = grown => Array.from({ length: spokes }, (_, i) => seg(0, 0, ...pol(r * .9, 17 + i * 360 / spokes), r * .0425 + grown))
  const top = contour(union(disc(0, 0, r * .2 - .03), inter(face, (x, v) => r * .84 + .035 - hyp(x, v)), inter(face, union(...spokesOf(-.028)))), [-r, -r, r, r], r / 70, .003)
  return { name, group: [flat(`${name} teeth`, [toothed(n, r, phase), ...windows(spokes, r * .2, r * .84, r * .085, 17)], y, thick, { material: 'metal', color: GOLD, bevel: .018 }), flat(`${name} face`, top, y + thick / 2, .012, { color: 'gold', ...FACE })] } }
const pinion = (name, { n, r }, phase, y, h) => flat(name, [toothed(n, r, phase, .9)], y, h, { material: 'metal', color: STEEL, bevel: .015 })
const turned = (name, profile, material, color, extra = {}) => ({ name, shape: 'lathe', profile, material, color, ...extra })
const hub = (name, r, y, h) => turned(name, [[0, y - h / 2], [r * .8, y - h / 2], [r, y - h * .35], [r, y + h * .35], [r * .8, y + h / 2], [0, y + h / 2]], 'metal', GOLD)
const arbor = (name, y0, y1, r = .13) => turned(name, [[0, y0], [r * .5, y0], [r * .5, y0 + .12], [r, y0 + .2], [r, y1 - .3], [r * .5, y1 - .22], [r * .5, y1], [0, y1]], 'metal', STEEL)
const spin = turnsPerSecond => ({ type: 'spin', axis: 'y', speed: turnsPerSecond * RATE })
const mesh = (a, b, n) => dirOf(a, b) + Math.PI + Math.PI / n // a gap of the driven, facing the driver
const JTOP = 2.62
// barrel
{
  const spring = (() => { const a = [], b = [], turns = 9.2, N = 330; for (let i = 0; i <= N; i++) { const k = i / N, t = k * turns * TAU, r = .75 + 2.75 * k ** .92; a.push([(r + .055) * Math.cos(t), (r + .055) * Math.sin(t)]); b.push([(r - .055) * Math.cos(t), (r - .055) * Math.sin(t)]) } return [...a, ...b.reverse()] })()
  add({ name: 'Mainspring barrel', at: at(B), move: spin(-1 / 25200), group: [
    flat('Barrel great wheel', [toothed(barrel.n, barrel.r, dirOf(B, C)), Array.from({ length: 60 }, (_, i) => pol(3.5, i * 6))], .55, .34, { material: 'metal', color: GOLD, bevel: .02 }),
    turned('Barrel drum', [[0, .2], [3.72, .2], [3.8, .28], [3.8, 1.36], [3.74, 1.44], [3.6, 1.44], [3.56, 1.38], [3.56, .3], [0, .3]], 'metal', GOLD),
    flat('Mainspring', [spring], .9, .86, { material: 'metal', color: '#7f93b8', bevel: .008 }),
    turned('Barrel arbor', [[0, .3], [.62, .3], [.62, 1.45], [.4, 1.5], [.4, 2.6], [0, 2.6]], 'metal', STEEL)
  ] })
}
add({ name: 'Centre wheel assembly', at: at(C), move: spin(1 / 3600), group: [wheel('Centre wheel', centre, dirOf(C, Th), 1.62, .1, 5), pinion('Centre pinion', centreP, mesh(B, C, 12), .62, .62), hub('Centre hub', .5, 1.63, .22), arbor('Centre arbor', -.2, JTOP, .17)] })
add({ name: 'Third wheel assembly', at: at(Th), move: spin(-1 / 450), group: [wheel('Third wheel', third, dirOf(Th, F), .5, .13, 5), pinion('Third pinion', thirdP, mesh(C, Th, 10), 1.53, .4), hub('Third hub', .4, .52, .28), arbor('Third arbor', -.2, JTOP)] })
add({ name: 'Fourth wheel assembly', at: at(F), move: spin(1 / 60), group: [wheel('Fourth wheel', fourth, dirOf(F, E), 1.15, .12, 5), pinion('Fourth pinion', fourthP, mesh(Th, F, 10), .5, .44), hub('Fourth hub', .36, 1.17, .26), arbor('Fourth arbor', -.2, JTOP, .11)] })

// ---- things that swing. The balance is one plain swing; a jerky beat (the lever's flip, the escape wheel's step) is a few
// swings added up (tools.mjs swings). All of them run on the figure's one clock, so the beat stays together.
const AMP = 2.404826 // the balance turns 137.8 degrees each way
const swinging = (name, q, group) => ({ name, move: swings(q, BEAT), group })

// escape wheel: fifteen club teeth, let go twice a swing
{
  const club = []; for (let i = 0; i < 15; i++) { const a = i * 24; for (const [r, d] of [[1.0, -8], [1.08, -3.2], [1.2, -.6], [1.355, 1.2], [1.36, 1.7], [1.31, 6.2], [1.27, 6], [1.18, 3.4], [1.09, 2.6], [1.0, 4.5]]) club.push(pol(r, -(a + d))) }
  const step = s => { const u = ((s + .25) % .5 + .5) % .5 - .25; const k = Math.max(0, Math.min(1, u / .13 + .5)); return -(12 * (k * k * (3 - 2 * k) - .5) - 24 * u) * DEG }
  add({ name: 'Escapement wheel', at: at(E), group: [swinging('Escape beat', step, [{ name: 'Escape wheel assembly', move: spin(-1 / 6), group: [
    flat('Escape wheel', [club, ...windows(5, .3, .84, .12, 0, .05)], .62, .12, { color: 'silver', bevel: 0 }),
    pinion('Escape pinion', escP, mesh(F, E, 8), 1.12, .5), hub('Escape hub', .22, .63, .24), arbor('Escape arbor', -.2, JTOP, .08)] }])] })
}
// pallet fork
{
  const toP = eb, loc = ([r, d]) => { const a = toP + d * DEG; return [E[0] + r * Math.cos(a) - P[0], E[1] + r * Math.sin(a) - P[1]] } // fork's own frame, about its arbor
  const reach = hyp(Bal[0] - P[0], Bal[1] - P[1]), u = [(Bal[0] - P[0]) / reach, (Bal[1] - P[1]) / reach], w = [-u[1], u[0]]
  const along = (a, b) => [u[0] * a + w[0] * b, u[1] * a + w[1] * b]
  const A1 = loc([1.44, 31]), A2 = loc([1.44, -31]), end = reach - .5
  const body = sub(blend(.18, disc(0, 0, .24), seg(0, 0, ...along(end - .1, 0), .13, .09), seg(0, 0, ...A1, .15, .13), seg(0, 0, ...A2, .15, .13), seg(...along(end - .1, 0), ...along(end + .17, .15), .08, .05), seg(...along(end - .1, 0), ...along(end + .17, -.15), .08, .05)), disc(...along(end + .15, 0), .085))
  const stone = (name, d, t) => { const p = loc([1.38, d]); return { name, shape: 'box', size: [.34, .27, .13], at: [p[0], .69, -p[1]], turn: [0, (toP + d * DEG) / DEG + t, 0], round: .012, material: 'ceramic', color: RUBY } }
  const flip = s => { const k = Math.tanh(Math.sin(TAU * s) / .22) / Math.tanh(1 / .22); return -7 * DEG * k }
  add({ name: 'Pallet lever', at: at(P), group: [swinging('Lever beat', flip, [flat('Pallet fork', contour(body, [-2.6, -2.6, 2.6, 2.6], .02, .003), .765, .1, { material: 'metal', color: STEEL, bevel: .014 }), stone('Entry pallet stone', 31, 14), stone('Exit pallet stone', -31, 14), arbor('Pallet arbor', -.2, 1.2, .07)])] })
}
// balance
const HY = 2.13
{
  const arms = contour(union(disc(0, 0, .5), ...[0, 120, 240].map(a => seg(0, 0, ...pol(2.6, a + 12), .16, .12))), [-3, -3, 3, 3], .04, .003)
  add({ name: 'Balance', at: at(Bal), group: [{ name: 'Balance wheel', move: { type: 'swing', axis: 'y', angle: AMP / DEG, period: BEAT }, group: [
    turned('Balance rim', [[2.52, 1.3], [2.8, 1.3], [2.85, 1.35], [2.85, 1.75], [2.8, 1.8], [2.52, 1.8], [2.48, 1.76], [2.48, 1.34], [2.52, 1.3]], 'metal', GOLD, { open: true }),
    turned('Balance rim face', [[2.55, 1.79], [2.68, 1.825], [2.79, 1.79]], undefined, 'gold', { open: true, wire: 'none' }),
    flat('Balance arms', arms, 1.55, .14, { material: 'metal', color: GOLD, bevel: .02 }),
    { name: 'Timing screws', shape: 'cylinder', axis: 'x', radius: .1, height: .22, round: .02, at: [2.95, 1.55, 0], around: { count: 18, axis: 'y' }, material: 'metal', color: '#f0c878' },
    arbor('Balance staff', 0, 2.75, .1), hub('Balance hub', .3, 1.62, .3),
    turned('Impulse roller', [[0, .92], [.44, .92], [.44, 1.01], [0, 1.01]], 'metal', STEEL),
    { name: 'Impulse jewel', shape: 'cylinder', radius: .06, height: .26, at: [.37 * Math.cos(dirOf(Bal, P)), .82, -.37 * Math.sin(dirOf(Bal, P))], material: 'ceramic', color: RUBY },
    turned('Hairspring collet', [[0, HY - .1], [.27, HY - .1], [.27, HY + .1], [0, HY + .1]], 'metal', BLUE)
  ] }] })
}
// hairspring: 7 turns of points, each swinging by its share of the balance's angle, a wire drawn between neighbours
{
  const N = 165, turns = 6.75, r0 = .3, r1 = 1.86, out = dirOf(Bal, [-7.4, -4.6]) / DEG
  const homes = [[], [], []], wires = []
  for (let i = 0; i <= N; i++) {
    const k = (i / N) ** .8, f = 1 - k // f: its share of the balance's swing
    const r = r0 + (r1 - r0) * k, a = out * DEG - (1 - k) * turns * TAU, h = f < .25 ? 0 : f < .75 ? 1 : 2, d = (f - h / 2) * AMP
    const j0 = J(0, d), j1 = J(1, d), j2 = J(2, d), c = r * Math.cos(a), s = r * Math.sin(a), move = [], e = .1 * 4 * k * f // the coils open and close as it winds
    const slide = (axis, amp, period, phase) => { if (Math.abs(amp) > 1e-4) move.push({ type: 'slide', axis, distance: 2 * Math.abs(amp), period, phase: amp < 0 ? phase + .5 : phase }) }
    slide('x', -s * 2 * j1 + e * Math.cos(a), BEAT, -.25); slide('z', -c * 2 * j1 - e * Math.sin(a), BEAT, -.25); slide('x', c * 2 * j2, BEAT / 2, 0); slide('z', -s * 2 * j2, BEAT / 2, 0)
    homes[h].push({ name: `Hairspring ${i}`, at: [c * j0, HY, -s * j0], ...(move.length ? { move } : {}), group: [{ name: `Hairspring joint ${i}`, shape: 'sphere', radius: .021, material: 'metal', color: '#3557c8' }] })
    if (i) wires.push({ name: `Hairspring wire ${i}`, shape: 'cylinder', radius: .021, link: [`Hairspring ${i - 1}`, `Hairspring ${i}`], material: 'metal', color: '#3557c8' })
  }
  homes[0].push({ name: 'Hairspring stud', shape: 'cylinder', radius: .1, height: .62, at: [r1 * Math.cos(out * DEG), HY + .2, -r1 * Math.sin(out * DEG)], material: 'metal', color: STEEL })
  const halfway = { name: 'Half swing', move: { type: 'swing', axis: 'y', angle: AMP / DEG / 2, period: BEAT }, group: homes[1] }
  // the inner quarter rides on the balance itself
  parts.find(p => p.name === 'Balance').group[0].group.push(...homes[2])
  add({ name: 'Hairspring', at: at(Bal), group: [...homes[0], halfway] }, { name: 'Hairspring wires', at: at(Bal), group: wires })
}

// ---- plates and bridges
const rim = disc(0, 0, 9.72)
const barrelBridge = carve(.35, inter(rim, blend(1.7, (x, v) => (1.15 + 1.25 * Math.exp(-(((x - B[0]) / 2.1) ** 2)) + .9 / (1 + Math.exp(-(x - 5.5) * 2)) - v) * .85, disc(0, 0, .98))), ((x, y) => { const r = hyp(x - B[0], y - B[1]); return Math.max(r - 3.28, 1.25 - r, -Math.min(...[90, 210, 330].map(a => seg(...B, ...pol(5, a, B), .3)(x, y)))) }), disc(10, 1.3, 1.7))
const trainFoot = sector(0, 0, 8.2, 9.72, -62, 3)
const trainBridge = inter(rim, blend(1.0, trainFoot, seg(8.6, -.6, ...Th, .95, .72), seg(8.0, -4.4, ...F, .9, .68), seg(5.6, -7.6, ...E, .75, .5)))
const cock = inter(rim, blend(.9, sector(0, 0, 8.3, 9.72, -160, -141), seg(-7.4, -4.6, ...Bal, .85, .34), disc(...Bal, .72)))
const TOP = 2.5, THICK = .75, CTOP = 3.12
const bridge = (name, f, y, h) => flat(name, contour(f, BOX, .06, .005), y - h / 2, h, { material: 'metal', color: RHOD, bevel: .09 })
add(turned('Main plate', [[0, -1.2], [9.95, -1.2], [10.02, -1.13], [10.02, -.08], [9.95, 0], [0, 0]], 'titanium', '#a8aeb6'))
for (let j = -21; j <= 21; j++) { const v = j * .45, half = Math.sqrt(Math.max(0, 9.75 ** 2 - v * v)), n = Math.floor(2 * half / .5); if (n < 2) continue
  add({ name: `Perlage ${j + 22}`, shape: 'cone', radius: .36, height: .014, at: [-(n - 1) * .25, .008, -v], turn: [1.1, 0, 1.1], repeat: { count: Math.min(48, n), step: [.5, 0, 0] }, wire: 'none', material: 'titanium', color: '#868c94' }) }
add(bridge('Barrel bridge', barrelBridge, TOP, THICK), bridge('Train bridge', trainBridge, TOP, THICK), bridge('Balance cock', cock, CTOP, .5))
for (const [f, y] of [[barrelBridge, TOP], [trainBridge, TOP]]) add(flat(`Bridge feet ${y}${f === trainBridge ? 'b' : ''}`, contour(grow(inter(f, (x, v) => 9.05 - hyp(x, v)), -.04), BOX, .06, .005), (TOP - THICK) / 2, TOP - THICK, { material: 'metal', color: RHOD, bevel: .02 }))
add(flat('Cock foot', contour(grow(inter(cock, (x, v) => 8.2 - hyp(x, v)), -.04), BOX, .06, .005), (CTOP - .5) / 2, CTOP - .5, { material: 'metal', color: RHOD, bevel: .02 }))
// Geneva stripes: every stripe a shallow flute of four leaning blades, cut to the bridges just inside their polished edges
{
  const w = .84, n = 4, both = grow(union(barrelBridge, trainBridge), -.13), lean = [-5.4, -1.8, 1.8, 5.4]
  for (let i = -12; i <= 12; i++) for (let q = 0; q < n; q++) { const x = i * w + (q - 1.5) * w / n; const loops = contour(inter(both, a => Math.abs(a - x) - w / n / 2), [x - w / 4, -10, x + w / 4, 10], .03, .004)
    if (loops.length) add(flat(`Geneva stripe ${i + 13} ${q + 1}`, loops, TOP + (q % 3 ? -.004 : .008), .07, { turn: [0, 0, lean[q]], color: 'steel', ...FACE })) }
}
add(flat('Cock face', contour(grow(cock, -.11), BOX, .05, .005), CTOP + .004, .03, { color: 'steel', ...FACE }))
// pallet cock, a slim finger under the balance
{
  const foot = [.55, -8.75], f = inter(rim, blend(.5, disc(...foot, .62), seg(...foot, ...P, .4, .27)))
  add(flat('Pallet cock', contour(f, [-2, -10, 2, -5], .03, .004), 1.08, .22, { material: 'metal', color: STEEL, bevel: .04 }), { name: 'Pallet cock foot', shape: 'cylinder', radius: .56, height: .98, at: at(foot, .49), material: 'metal', color: STEEL })
}
// ---- jewels in gold chatons, blued screws
const jewel = (name, p, y, r = .3, gold = true) => add({ name, at: at(p, y), group: [
  ...(gold ? [turned(`${name} chaton`, [[r, -.04], [r + .17, -.04], [r + .17, .05], [r + .13, .09], [r + .03, .09], [r, .05], [r, -.04]], 'metal', GOLD, { open: true })] : []),
  turned(`${name} ruby`, [[0, .02], [.09, .02], [.12, .03], [r * .7, .1], [r * .9, .09], [r, .04], [r, -.04], [0, -.04]], 'ceramic', RUBY), { name: `${name} pivot`, shape: 'sphere', radius: .07, at: [0, .02, 0], material: 'metal', color: STEEL }] })
const screw = (name, p, y, r = .3, turn = 0) => { const a = turn * DEG, s = .13 * r; const D = side => contour(inter(disc(0, 0, r), (x, v) => side * (x * Math.sin(a) - v * Math.cos(a)) + s), [-r * 1.2, -r * 1.2, r * 1.2, r * 1.2], r / 24, r / 300)
  add({ name, at: at(p, y), group: [{ name: `${name} head`, shape: 'cylinder', radius: r * .97, height: .1, at: [0, .05, 0], material: 'metal', color: '#16286e' }, flat(`${name} slot`, [...D(1), ...D(-1)], .13, .08, { material: 'metal', color: BLUE, bevel: .02 }),
    turned(`${name} sink`, [[r + .02, .0], [r + .1, 0], [r + .1, .055], [r + .02, .02]], 'metal', STEEL, { open: true })] }) }
const T1 = TOP + .04
jewel('Centre jewel', C, T1, .34); jewel('Third jewel', Th, T1); jewel('Fourth jewel', F, T1); jewel('Escape jewel', E, T1, .22)
jewel('Balance cap jewel', Bal, CTOP, .32)
screw('Barrel bridge screw 1', [-9.0, 2.1], T1, .36, 25); screw('Barrel bridge screw 2', [8.0, 3.7], T1, .36, 70); screw('Barrel bridge screw 3', pol(9.0, 118), T1, .36, -40); screw('Barrel bridge screw 4', pol(9.0, 62), T1, .36, 10)
screw('Train bridge screw 1', pol(8.95, -2), T1, .34, 40); screw('Train bridge screw 2', pol(8.95, -30), T1, .34, -15); screw('Train bridge screw 3', pol(8.95, -56), T1, .34, 80)
jewel('Pallet jewel', P, 1.2, .15, false); screw('Pallet cock screw', [.55, -8.75], 1.19, .27, 20)
for (const [i, d] of [[1, 181], [2, -101]]) screw(`Case clamp screw ${i}`, pol(9.25, d), .03, .34, 40 * i)
screw('Cock screw', [-7.6, -4.6], CTOP, .42, 35)
// ---- winding work on the bridge
const RY = TOP + .2
{
  const saw = (n, r, d, ph) => Array.from({ length: n }, (_, i) => [pol(r - d, ph + i * 360 / n), pol(r, ph + (i + .3) * 360 / n), pol(r, ph + (i + .5) * 360 / n), pol(r - d, ph + (i + .8) * 360 / n)]).flat()
  const K = pol(4.55, Math.atan2(6.36 - B[1], -B[0]) / DEG, B)
  add({ name: 'Ratchet wheel', at: at(B), group: [flat('Ratchet teeth', [saw(56, 3.02, .17, 0), ...windows(3, 1.05, 2.45, .5, 30, .15)], RY, .2, { material: 'metal', color: STEEL, bevel: .02 }), flat('Ratchet face', [Array.from({ length: 120 }, (_, i) => pol(2.8, i * 3)), ...windows(3, 1.0, 2.5, .44, 30, .15)], RY + .1, .014, { color: 'silver', ...FACE }), turned('Ratchet boss', [[0, RY], [.95, RY], [.95, RY + .14], [.88, RY + .2], [0, RY + .2]], 'metal', STEEL)] })
  screw('Ratchet screw', B, RY + .2, .6, 60)
  add(flat('Crown wheel', [saw(30, 1.6, .17, 4).map(([x, v]) => [x + K[0], v + K[1]])], RY, .2, { material: 'metal', color: STEEL, bevel: .02 }), turned('Crown wheel snailing', [[0, RY], [1.38, RY], ...Array.from({ length: 12 }, (_, i) => [[1.38 - i * .045, RY + .102], [1.345 - i * .045, RY + .118]]).flat(), [0, RY + .11]], undefined, 'silver', { at: at(K), wire: 'none' }), turned('Crown wheel cap', [[0, RY + .1], [.82, RY + .1], [.82, RY + .2], [.76, RY + .25], [0, RY + .25]], 'metal', STEEL, { at: at(K) }))
  screw('Crown wheel screw', K, RY + .24, .42, -20)
}
// click and its blued spring
{
  const q = pol(3.95, 172, B), tip = pol(2.98, 160, B)
  add(flat('Click', contour(blend(.25, disc(...q, .42), seg(...q, ...tip, .3, .07)), BOX, .03, .004), RY, .18, { material: 'metal', color: STEEL, bevel: .025 }))
  screw('Click screw', q, RY + .08, .24, 15)
  add({ name: 'Click spring', shape: 'tube', radius: .045, path: [pol(4.35, 172, B), pol(4.5, 160, B), pol(4.15, 140, B), pol(3.75, 128, B), pol(3.6, 122, B)].map(p => at(p, RY - .02)), material: 'metal', color: BLUE })
  screw('Click spring screw', pol(3.75, 118, B), T1, .2, 50)
}
// regulator on the cock: ring, pointer, swan-neck spring, and the scale it reads
{
  const to = dirOf(Bal, [-7.4, -4.6]), dir = (r, d = 0) => [Bal[0] + r * Math.cos(to + d * DEG), Bal[1] + r * Math.sin(to + d * DEG)]
  add(flat('Regulator', contour(sub(blend(.12, disc(...Bal, .68), seg(...Bal, ...dir(2.15, 5), .1, .035), seg(...Bal, ...dir(1.05, 180), .13, .1)), disc(...Bal, .5)), BOX, .025, .003), CTOP + .08, .07, { material: 'metal', color: STEEL, bevel: .015 }))
  add(flat('Regulator face', contour(sub(union(disc(...Bal, .64), seg(...Bal, ...dir(2.1, 5), .055, .012)), disc(...Bal, .54)), BOX, .02, .003), CTOP + .112, .014, { color: 'silver', ...FACE }))
  const ticks = [-12, -8, -4, 0, 4, 8, 12, 16].map(d => contour(seg(...dir(2.28, d - 2), ...dir(d % 8 ? 2.44 : 2.56, d - 2), .016), BOX, .012, .002))
  // a laurel: one stem up the arm, two that part round the screw
  const S = [-7.6, -4.6], laurel = (pt, n, leaf) => { const f = []; let p = pt(0); for (let i = 1; i <= n * 2; i++) { const q = pt(i / n / 2), h = dirOf(p, q); f.push(seg(...p, ...q, .014)); if (i % 2) for (const k of [-1, 1]) { const a = h + k * .75; f.push(seg(q[0] + .05 * Math.cos(a), q[1] + .05 * Math.sin(a), q[0] + leaf * Math.cos(a), q[1] + leaf * Math.sin(a), .045, .008)) } p = q } return union(...f) }
  const back = dirOf(S, Bal)
  const vine = [laurel(k => dir(4.35 - 1.5 * k, 1.5 * Math.sin(k * 6)), 9, .24), ...[-1, 1].map(k => laurel(u => { const a = back + k * (.5 + u * 1.75); return [S[0] + .82 * Math.cos(a), S[1] + .82 * Math.sin(a)] }, 8, .2))].flatMap(f => [contour(inter(grow(cock, -.24), f), [-9.7, -8, -3.5, -2], .015, .002)])
  const edge = contour(inter(grow(cock, -.2), sub(() => -1, grow(cock, -.235)), (x, v) => 2.75 - hyp(x - Bal[0], v - Bal[1])), [-9.8, -8, -3.5, -2], .015, .003)
  add(...engrave('Cock engraving', [...ticks, ...vine, edge], CTOP + .024, { material: 'metal', color: INK }))
}
// engraving on the bridge
add(...engrave('Maker', letters('NOCK3D', .9, .042, straight(4.7, 4.9)), T1 + .012, { material: 'metal', color: INK }),
  ...engrave('Jewel count', letters('17 JEWELS', .42, .021, straight(4.7, 4.1)), T1 + .012, { material: 'metal', color: INK }),
  ...engrave('Adjusted', letters('ADJUSTED', .34, .017, straight(4.7, 3.42)), T1 + .012, { material: 'metal', color: INK }))
// ---- case
add(turned('Case', [[0, -2.7], [9.2, -2.7], [10.8, -2.5], [11.8, -1.9], [12.3, -1.1], [12.45, -.3], [12.45, 1.0], [12.3, 1.6], [12.0, 2.3], [11.9, 2.6], [11.95, 2.75], [11.85, 3.1], [11.5, 3.45], [11.0, 3.6], [10.7, 3.55], [10.5, 3.3], [10.4, 2.7], [10.1, 2.4], [10.1, -1.3], [0, -1.3]], 'metal', ROSE))
add({ name: 'Case knurl', group: Array.from({ length: 5 }, (_, i) => ({ name: `Coin edge ${i + 1}`, turn: [0, i * 360 / 48 / 5, 0], group: [{ name: `Coin rib ${i + 1}`, shape: 'capsule', radius: .13, length: .9, at: [12.42, .35, 0], around: { count: 48, axis: 'y' }, material: 'metal', color: ROSE }] })) })
add({ name: 'Case hinge', at: [-12.35, 2.2, 0], group: [{ name: 'Hinge knuckle', shape: 'cylinder', axis: 'z', radius: .42, height: .95, round: .05, at: [0, 0, -2], repeat: { count: 5, step: [0, 0, 1] }, material: 'metal', color: ROSE }, { name: 'Hinge pin', shape: 'cylinder', axis: 'z', radius: .2, height: 5.3, material: 'metal', color: STEEL }] })
add({ name: 'Pendant', shape: 'cylinder', axis: 'z', radius: 1.15, height: 1.9, round: .15, at: [0, .4, -12.8], material: 'metal', color: ROSE },
  { name: 'Crown', shape: 'gear', axis: 'z', radius: 1.65, teeth: 36, toothDepth: .14, depth: 1.5, bevel: .12, at: [0, .4, -14.6], material: 'metal', color: ROSE })
add({ name: 'Bow', shape: 'torus', axis: 'y', radius: 2.75, tube: .34, at: [0, .4, -14.9], material: 'metal', color: ROSE })
// ---- a walnut stand; the watch leans back in it
const LEAN = 42, onBack = (z, y = -2.74) => [y * Math.sin(LEAN * DEG) + z * Math.cos(LEAN * DEG), y * Math.cos(LEAN * DEG) - z * Math.sin(LEAN * DEG)] // → world [z, y]
// where the leaning case touches down: the lowest point of its edge
const [LOW, FOOT] = [[-2.7, 9.2], [-2.5, 10.8], [-1.9, 11.8], [-1.1, 12.3], [-.3, 12.45], [1.0, 12.45]].map(([y, r]) => { const [z, h] = onBack(r, y); return [h, z] }).sort((a, b) => a[0] - b[0])[0]
const bed = LOW + .05, side = [[FOOT + 4.2, bed - 1.4], [FOOT + 4.2, bed - .3], [FOOT + 3.5, bed + .75], [FOOT + 2.7, bed + .75], [FOOT + 1.6, bed], [FOOT - .8, bed], onBack(9.6), onBack(-4.5), onBack(-5.2, -3.3), onBack(-4.8, -4.3), [-6.4, bed + 4.5], [-7.8, bed + 1.2], [-9.4, bed - .2], [-9.4, bed - 1.4]]
const stand = { name: 'Walnut stand', shape: 'extrude', axis: 'x', outline: side.map(([z, y]) => [-z, y]), depth: 12, bevel: .3, material: 'wood', color: '#7a4a2c' }
const model = { title: 'Pocket watch movement, 18,000 beats an hour', mode: 'showpiece', detail: 'high', view: { yaw: -8, pitch: 22, turn: 'sway' }, parts: [{ name: 'Pocket watch', turn: [LEAN, 0, 0], group: parts }, stand] }
export default model
if (process.argv[2] === 'count') { let n = 0, c = 0; const w = (l, k) => l.forEach(p => { n++; const m = k * (p.repeat?.count || 1) * (p.around?.count || 1); p.group ? w(p.group, m) : c += m }); w(model.parts, 1); console.log({ nodes: n, instances: c }) }
