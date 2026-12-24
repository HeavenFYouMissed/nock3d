// sleigh.mjs: the sleigh, the one who drives it, and four reindeer in harness. Metres; each stands on y = 0 with its front
// to +x. The sleigh and each pair ride the same way a few metres apart (way.mjs), so the team bends where the way does.
import { person } from '../../helpers/people.mjs'
import { simple, box, rod, tube, named, glow, matte, skin, r3, mix, luck, sin, cos, PI, max } from './tools.mjs'
import { lantern } from './houses.mjs'
import { ride, START } from './way.mjs'

const RED = { material: 'satin', color: '#b0171b', wire: 'none' }, GILT = { material: 'gold', color: '#d9a441', wire: 'none' }, LEATHER = { material: 'satin', color: '#5a2a18', wire: 'none' }, STRAP = { material: 'satin', color: '#6b1a16', wire: 'none' }, FUR = matte('#efe9df'), VELVET = { material: 'matte', color: '#c21a1e', wire: 'none' }
const curl = (cx, cy, r, turns, from, way = 1, n = 26) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = from + way * t * turns * 2 * PI, q = r * (1 - 0.82 * t); return [cx + cos(a) * q, cy + sin(a) * q] })
const smooth = (p, n = 6) => p.flatMap((b, i) => { if (i === p.length - 1) return [b]; const a = p[max(0, i - 1)], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; return Array.from({ length: n }, (_, k) => { const t = k / n; return b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)) }) })

export function present (name, at, [w, h, d], paper, ribbon, turn = [0, 0, 0], pattern) {
  const P = { material: 'paper', color: paper, wire: 'none', ...(pattern ? { pattern } : {}) }, R = { material: 'satin', color: ribbon, wire: 'none' }, b = Math.min(w, d) * 0.16
  return { name, at: at.map(r3), turn, group: [{ name: `${name} box`, shape: 'box', size: [w, h, d], at: [0, h / 2, 0], round: 0.008, ...P }, box(`${name} ribbon`, [b, h + 0.008, d + 0.008], [0, h / 2, 0], R), box(`${name} ribbon across`, [w + 0.008, h + 0.009, b], [0, h / 2, 0], R),
    { name: `${name} bow`, shape: 'blob', blend: 0.012, at: [0, h + 0.012, 0], sticks: [[0, 0.012, 0, b * 1.6, b * 0.9, b * 0.5, b * 0.22, b * 0.55], [0, 0.012, 0, -b * 1.6, b * 0.9, -b * 0.4, b * 0.22, b * 0.55], [0, 0.012, 0, b * 0.6, b * 0.8, -b * 1.5, b * 0.22, b * 0.5], [0, 0.012, 0, -b * 0.6, b * 0.8, b * 1.5, b * 0.22, b * 0.5]].map(s => s.map(r3)), ...R }] }
}

function body () {
  const out = [], Z = 0.5
  // ---- runners: long, turned up in front to a scroll
  const runner = [...smooth([[-1.25, 0.12], [-1.05, 0.045], [-0.6, 0.03], [0.4, 0.03], [0.95, 0.045], [1.32, 0.14], [1.6, 0.36], [1.68, 0.62]]), ...curl(1.5, 0.66, 0.185, 1.15, -0.1)]
  for (const s of [-1, 1]) { const z = s * 0.52
    out.push(tube(`runner ${s}`, runner.map(([x, y]) => [x, y, z]), 0.026, GILT), ...[[-0.85, -0.7, 0.42], [-0.15, -0.15, 0.4], [0.6, 0.45, 0.42]].flatMap(([a, b, y], i) => [tube(`strut ${s} ${i}`, smooth([[a - 0.13, 0.04, z], [a, 0.2, z * 1.02], [b, y, z * 0.92]], 5), 0.02, GILT), tube(`strut curl ${s} ${i}`, curl(a + 0.13, 0.19, 0.1, 1, PI, -1, 16).map(([x, y_]) => [x, y_, z]), 0.012, GILT)]))
  }
  out.push(...[-0.7, -0.15, 0.45].map((x, i) => rod(`cross bar ${i}`, 'z', 0.022, 1.0, [x, 0.4, 0], GILT)))
  // ---- the sides: one swinging line, high behind, low where one steps in, curling up in front
  const rim = smooth([[-1.06, 1.36], [-0.92, 1.28], [-0.74, 1.08], [-0.4, 0.98], [-0.02, 0.96], [0.22, 0.8], [0.5, 0.71], [0.78, 0.8], [0.98, 1.02], [1.06, 1.22]], 5), foot = smooth([[1.08, 1.2], [1.12, 0.92], [1.0, 0.62], [0.72, 0.44], [0.2, 0.4], [-0.4, 0.4], [-0.82, 0.46], [-1.06, 0.7], [-1.12, 1.05]], 5)
  const side = [...rim, ...foot]
  for (const s of [-1, 1]) { const z = s * Z
    out.push({ name: `side ${s}`, shape: 'extrude', outline: side.map(p => p.map(r3)), depth: 0.045, at: [0, 0, z], bevel: 0.01, ...RED })
    out.push(tube(`rim ${s}`, [...curl(-1.02, 1.26, 0.13, 0.9, 2.2, 1, 18).reverse(), ...rim, ...curl(1.0, 1.24, 0.12, 0.95, 0, 1, 18)].map(([x, y]) => [x, y, z]), 0.026, GILT), tube(`lower rim ${s}`, foot.map(([x, y]) => [x, y, z + s * 0.02]), 0.016, GILT))
    // Carving, gilded: scrolls that run out of one stem, leaves along them, a rose where they part.
    const face = z + s * 0.032, vines = [curl(-0.62, 0.74, 0.17, 1.2, -1.2, 1), curl(-0.24, 0.66, 0.13, 1.15, 2.6, -1), curl(0.12, 0.6, 0.11, 1.1, -1.4, 1), curl(0.72, 0.62, 0.11, 1.1, 2.4, -1), curl(0.95, 0.88, 0.1, 1.1, -1.2, 1)]
    vines.forEach((v, i) => out.push(tube(`carving ${s} ${i}`, v.map(([x, y]) => [x, y, face]), 0.0115, GILT), ...[0, 5, 10].map(k => ({ name: `leaf ${s} ${i} ${k}`, shape: 'sphere', size: [0.085 - k * 0.003, 0.034, 0.02], at: [v[k][0] * 1.0 + (v[k][0] - v[12][0]) * 0.2, v[k][1] + (v[k][1] - v[12][1]) * 0.2, face].map(r3), turn: [0, 0, r3(k * 43 + i * 71)], ...GILT }))))
    out.push(tube(`stem ${s}`, smooth([[-0.9, 0.62], [-0.62, 0.5], [-0.2, 0.47], [0.3, 0.46], [0.7, 0.5], [0.95, 0.66]], 6).map(([x, y]) => [x, y, face]), 0.0115, GILT))
    out.push(...Array.from({ length: 6 }, (_, k) => ({ name: `rose ${s} ${k}`, shape: 'sphere', size: [0.05, 0.034, 0.024], at: [r3(-0.43 + cos(k * PI / 3) * 0.032), r3(0.84 + sin(k * PI / 3) * 0.032), face], turn: [0, 0, k * 60], ...GILT })), { name: `rose heart ${s}`, shape: 'sphere', size: [0.03, 0.03, 0.036], at: [-0.43, 0.84, face], ...GILT })
  }
  // ---- floor, dash and back, bent sheets between the sides
  const bent = (name, line, look, by = 0, thick = 0.03) => ({ name, shape: 'patch', shell: thick, rows: line.map(([x, y]) => [-1, -0.6, -0.2, 0.2, 0.6, 1].map(k => [r3(x - by * (1 - k * k)), r3(y + by * 0.4 * (1 - k * k)), r3(k * (Z - 0.02))])), ...look })
  out.push(bent('floor', [[-0.8, 0.45], [-0.2, 0.42], [0.4, 0.42], [0.74, 0.47]], { material: 'wood', color: '#5d3822', wire: 'none' }), bent('dash', smooth([[0.72, 0.46], [0.98, 0.62], [1.1, 0.9], [1.05, 1.2]], 5), RED, -0.03), bent('back', smooth([[-0.8, 0.46], [-1.04, 0.7], [-1.1, 1.04], [-1.04, 1.34]], 5), RED, 0.05), tube('dash rim', [-1, -0.6, -0.2, 0.2, 0.6, 1].map(k => [1.05 + 0.03 * (1 - k * k), 1.21 - 0.012 * (1 - k * k), k * Z]), 0.026, GILT), tube('back rim', [-1, -0.6, -0.2, 0.2, 0.6, 1].map(k => [-1.05 - 0.05 * (1 - k * k), 1.35 + 0.05 * (1 - k * k), k * Z]), 0.026, GILT))
  // ---- the seat: buttoned leather
  const puff = (name, w, d, at, turn, nx, nz) => { const s = skin(); s.add(Array.from({ length: 25 }, (_, j) => Array.from({ length: 41 }, (_, i) => { const u = i / 40, v = j / 24, e = Math.min(1, Math.min(u, 1 - u) * 12, Math.min(v, 1 - v) * 9), b = 0.75 + 0.25 * Math.abs(sin(u * PI * nx) * sin(v * PI * nz)) ** 0.6; return [(v - 0.5) * d, 0.1 * Math.sqrt(e) * b, (u - 0.5) * w] })), { }); return { name, at, turn, group: [s.part(`${name} leather`, LEATHER)] } }
  out.push(box('seat box', [0.55, 0.32, 0.92], [-0.36, 0.6, 0], RED), puff('seat', 0.92, 0.58, [-0.34, 0.76, 0], [0, 0, 0], 4, 2), puff('seat back', 0.92, 0.6, [-0.64, 1.05, 0], [0, 0, -74], 4, 2))
  // ---- behind the seat: the sack, and what did not go into it
  const V = { material: 'matte', color: '#86613f', wire: 'none' }, mouth = i => { const a = i / 18 * 2 * PI; return [r3(-0.89 + cos(a) * (0.24 + 0.022 * sin(a * 5))), r3(1.46 + 0.03 * sin(a * 3 + 1) - 0.05 * cos(a)), r3(0.03 + sin(a) * (0.25 + 0.022 * cos(a * 4)))] }
  // (Open at the top, its edge turned over, too full to be tied.)
  out.push({ name: 'sack', shape: 'blob', blend: 0.05, balls: [[-0.86, 0.95, 0.02, 0.3], [-0.84, 1.16, -0.15, 0.25], [-0.9, 1.14, 0.2, 0.25], [-0.74, 1.08, 0.05, 0.2], [-0.98, 1.24, -0.08, 0.2], [-0.8, 1.26, 0.17, 0.16], [-0.8, 1.02, -0.26, 0.2], [-0.89, 1.3, 0.03, 0.22]], sticks: Array.from({ length: 9 }, (_, i) => { const a = i / 9 * 2 * PI; return [-0.89 + cos(a) * 0.215, 1.44, 0.03 + sin(a) * 0.225, -0.87 + cos(a + 0.25) * 0.24, 1.14, 0.03 + sin(a + 0.25) * 0.26, 0.036, 0.05] }), ...V }, { ...tube('sack edge', Array.from({ length: 19 }, (_, i) => mouth(i % 18)), 0.034, V) },
    present('gift g', [-0.79, 1.41, -0.1], [0.17, 0.2, 0.15], '#8f2028', '#efe2b8', [-14, 24, -16]), present('gift h', [-0.98, 1.4, 0.15], [0.15, 0.24, 0.15], '#33588f', '#dfe5ee', [16, 10, 12]),
    present('gift a', [-0.87, 1.42, 0.06], [0.2, 0.26, 0.2], '#1f5a46', '#e8c35a', [8, 20, 14]), present('gift b', [-0.92, 1.24, -0.36], [0.24, 0.2, 0.2], '#e6dcc4', '#b01c20', [6, 30, 4], { kind: 'checker', color: '#b8342c', size: 0.05 }), present('gift c', [-0.98, 1.2, 0.38], [0.2, 0.26, 0.18], '#274b86', '#dfe5ee', [-8, -20, -6]), present('gift d', [0.62, 0.47, -0.26], [0.26, 0.2, 0.3], '#a8242a', '#efe2b8', [0, 14, 0], { kind: 'stripes', color: '#c94a42', axis: 'x', size: 0.05 }), present('gift e', [0.58, 0.67, -0.28], [0.18, 0.13, 0.2], '#d3b45a', '#1f5a46', [0, -20, 0]), present('gift f', [0.66, 0.47, 0.28], [0.22, 0.28, 0.2], '#3c6f4c', '#d9402f', [0, 32, 0]))
  // Fir along the back, two lanterns on staffs in front, one behind.
  for (const s of [-1, 1]) out.push(tube(`lantern staff ${s}`, smooth([[0.98, 0.9, s * 0.53], [1.12, 1.3, s * 0.56], [1.22, 1.62, s * 0.57], [1.36, 1.66, s * 0.57], [1.4, 1.58, s * 0.57]], 5), 0.014, GILT), lantern(`Lantern ${s}`, [1.4, 1.41, s * 0.57], { high: 0.26, color: '#ffa63c' }))
  out.push(tube('tail staff', smooth([[-1.08, 1.0, 0.3], [-1.24, 1.3, 0.36], [-1.36, 1.4, 0.38], [-1.42, 1.32, 0.38]], 5), 0.012, GILT), lantern('Tail lantern', [-1.42, 1.16, 0.38], { high: 0.24, color: '#ff9a34' }))
  out.push(...[-1, 1].map(s => ({ name: `trace ring sleigh ${s}`, shape: 'torus', radius: 0.03, tube: 0.008, at: [1.12, 0.5, s * 0.4], ...GILT })))
  return simple(named('Sleigh', out), /side -?1$/)
}

/** The driver: a seated person (helpers/people.mjs) in a red coat with white fur; his arms are taken off and hung on one
 *  joint, so that he can lift the reins when it is time to go. */
export function santa () {
  const it = person({ name: 'Santa', person: 1.82, age: 'old', top: 'coat', pose: 'sit', build: 1.5, beard: 'full', mood: 'smile', skin: '#efc4a4', look: [6, 2], hair: { style: 'ring', color: '#f1eee8' }, hands: [[0.235, 0.42, 0.06], [0.235, 0.42, -0.06]], colors: { top: '#c21a1e', under: '#b0181c', legs: '#a8171b', boots: '#1d1716', trim: '#d9a441' } })
  const body = it.group, arm = /(sleeve|hand)$/, joint = [0.02, 0.565, 0]
  const arms = body.filter(p => arm.test(p.name)), rest = body.filter(p => !arm.test(p.name) && !/buttons$/.test(p.name)), face = rest.find(p => p.name === 'Santa face')
  for (const p of rest) if (/coat$|shirt$|hips$|leg$|collar$/.test(p.name)) Object.assign(p, { material: 'matte' })
  for (const p of arms) if (/sleeve$/.test(p.name)) p.material = 'matte'; else Object.assign(p, { color: '#1b1716', material: 'matte' })
  const wool = (name, path, r, n = 1) => ({ name, shape: 'blob', blend: 0.02, balls: path.map((p, i) => [...p, r * (0.9 + 0.22 * luck(i, n))].map(r3)), ...FUR })
  const ring = (cx, cy, cz, rx, rz, n, tilt = 0) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI; return [cx + cos(a) * rx, cy + cos(a) * tilt, cz + sin(a) * rz] })
  face.group.push(wool('Santa hat fur', ring(-0.03, 0.705, 0, 0.44, 0.41, 20, 0.05), 0.095), { name: 'Santa hat', shape: 'blob', blend: 0.1, balls: [[-0.03, 0.8, 0, 0.385]], sticks: [[-0.05, 0.95, 0, -0.22, 1.28, 0.06, 0.31, 0.17], [-0.22, 1.28, 0.06, -0.52, 1.3, 0.2, 0.17, 0.1], [-0.52, 1.3, 0.2, -0.72, 1.02, 0.28, 0.1, 0.07]], ...VELVET }, wool('Santa hat ball', [[-0.75, 0.93, 0.29], [-0.79, 0.88, 0.32], [-0.72, 0.87, 0.26], [-0.76, 0.85, 0.3]], 0.085))
  // Big beard, down over the coat.
  face.scale = [face.scale * 1.06, face.scale, face.scale * 1.2]
  face.group.push({ name: 'Santa big beard', shape: 'blob', blend: 0.08, balls: [[0.27, 0.06, 0, 0.23], [0.3, -0.14, 0, 0.24], [0.27, -0.34, 0.02, 0.17]], sticks: [...[-1, 1].flatMap(k => [[0.06, 0.34, k * 0.35, 0.17, 0.05, k * 0.27, 0.075, 0.13], [0.17, 0.05, k * 0.27, 0.28, -0.24, k * 0.16, 0.13, 0.12], [0.45, 0.25, k * 0.03, 0.4, 0.16, k * 0.23, 0.066, 0.028]]), [0.28, -0.34, 0, 0.3, -0.6, 0.03, 0.13, 0.03]], ...matte('#f4f1ea') }, { name: 'Santa cheeks', shape: 'sphere', size: [0.13, 0.15, 0.17], at: [0.345, 0.355, 0.17], mirror: 'z', ...matte('#e08f74') }, { name: 'Santa nose', shape: 'sphere', size: [0.13, 0.12, 0.12], at: [0.5, 0.405, 0], ...matte('#dd8468') })
  const [sx, sy] = [0.012, 0.335]
  rest.push(wool('Santa coat fur', Array.from({ length: 12 }, (_, i) => { const t = i / 11; return [mix(0.105, 0.185, sin(t * PI * 0.62)), mix(0.56, 0.4, t), 0.012] }), 0.027, 2), { name: 'Santa belt', shape: 'torus', axis: 'y', radius: 0.158, tube: 0.017, at: [sx + 0.012, sy + 0.065, 0], scale: [1.02, 1.35, 0.98], material: 'satin', color: '#17110f', wire: 'none' }, { name: 'Santa buckle', shape: 'torus', axis: 'x', radius: 0.026, tube: 0.006, at: [sx + 0.19, sy + 0.066, 0], ...GILT }, wool('Santa collar fur', ring(0.018, 0.6, 0, 0.075, 0.082, 13), 0.024, 5))
  const cuffs = [1, -1].map(s => { const h = arms.find(p => p.name === `Santa ${s > 0 ? 'right' : 'left'} hand`).balls[0]; return wool(`Santa cuff ${s}`, Array.from({ length: 9 }, (_, i) => { const a = i / 9 * 2 * PI; return [h[0] - 0.02 + sin(a) * 0.01, h[1] + cos(a) * 0.03, h[2] + sin(a) * 0.03] }), 0.015, 7) })
  const hands = [1, -1].map(s => { const h = arms.find(p => p.name === `Santa ${s > 0 ? 'right' : 'left'} hand`).balls[0]; return { name: `Rein hand ${s}`, shape: 'sphere', radius: 0.012, at: [h[0] + 0.045, h[1] + 0.012, h[2]].map(r3), ...STRAP } })
  const hung = { name: 'Santa arms', at: joint, move: { type: 'pivot', axis: 'z', angle: 27, period: 1.5, delay: START - 0.9 }, group: [{ name: 'Santa arms again', at: joint.map(v => -v), group: [...arms, ...cuffs, ...hands] }] }
  return { ...it, at: [-0.36, 0.44, 0.08], group: simple([...rest, hung]) }
}

// ---- reindeer ------------------------------------------------------------------------------------------------------
const COATS = [['#b78c6d', '#fffbd7', '#785a45'], ['#a47f65', '#ffe9c6', '#694e3f'], ['#cda17f', '#ffffe5', '#896953'], ['#b18a73', '#fff2d1', '#745846']]
export function reindeer (name, n, z) {
  const [coat, pale, dark] = COATS[n % 4], C = matte(coat), P = matte(pale), K = matte(dark), HORN = { material: 'matte', color: '#8a7258', wire: 'none' }, HOOF = { material: 'satin', color: '#1c1613', wire: 'none' }
  const go = (axis, angle, phase, stride = 2.9) => ({ type: 'swing', axis, angle, stride, phase })
  const torso = { name: 'trunk', shape: 'blob', blend: 0.12, balls: [[0.40, 0.93, 0, 0.235], [0.36, 0.84, 0, 0.215], [0.08, 0.91, 0, 0.245], [-0.24, 0.96, 0, 0.225], [-0.48, 0.97, 0, 0.215]], sticks: [[0.46, 1.08, 0, 0.2, 1.1, 0, 0.13, 0.12], [-0.4, 1.0, 0.09, -0.52, 0.78, 0.12, 0.17, 0.105], [-0.4, 1.0, -0.09, -0.52, 0.78, -0.12, 0.17, 0.105], [0.42, 0.9, 0.11, 0.42, 0.7, 0.125, 0.12, 0.075], [0.42, 0.9, -0.11, 0.42, 0.7, -0.125, 0.12, 0.075]], ...C }
  const belly = { name: 'belly', shape: 'blob', blend: 0.08, sticks: [[0.24, 0.715, 0, -0.22, 0.785, 0, 0.12, 0.1]], ...P }, rump = { name: 'rump', shape: 'blob', blend: 0.05, balls: [[-0.64, 0.96, 0, 0.1], [-0.62, 0.86, 0.055, 0.08], [-0.62, 0.86, -0.055, 0.08]], sticks: [[-0.68, 1.02, 0, -0.76, 0.9, 0, 0.045, 0.03]], ...matte('#d9cfbd') }
  const leg = (front, s) => { const phase = (front ? 0 : 0.5) + (s > 0 ? 0 : 0.5), tag = `${front ? 'fore' : 'hind'} ${s > 0 ? 'right' : 'left'}`, hip = front ? [0.42, 0.74, s * 0.125] : [-0.5, 0.82, s * 0.125]
    const knee = front ? [0.012, -0.3, 0] : [-0.09, -0.36, 0], end = front ? [-0.005, -0.375, 0] : [0.06, -0.395, 0], cannon = front ? [0.03, 0.026] : [0.034, 0.027]
    return { name: `${tag} leg`, at: hip, move: go('z', front ? 27 : 25, phase), group: [
      { name: `${tag} thigh`, shape: 'blob', blend: 0.05, sticks: front ? [[0, 0.06, 0, 0.005, -0.12, 0, 0.085, 0.058], [0.005, -0.12, 0, ...knee, 0.056, 0.042]] : [[0.02, 0.05, 0, 0.05, -0.14, 0, 0.115, 0.075], [0.05, -0.14, 0, ...knee, 0.07, 0.038], [-0.04, -0.02, 0, -0.075, -0.3, 0, 0.055, 0.024]], ...C },
      { name: `${tag} shin`, at: knee, move: go('z', front ? 30 : 24, phase + (front ? 0.3 : 0.22)), group: [{ name: `${tag} cannon`, shape: 'blob', blend: 0.03, balls: [[0, 0, 0, front ? 0.043 : 0.042], [end[0] * 0.82, end[1] * 0.82, 0, 0.034]], sticks: [[0, 0, 0, end[0] * 0.82, end[1] * 0.82, 0, ...cannon]], ...K }, { name: `${tag} sock`, shape: 'blob', blend: 0.02, sticks: [[end[0] * 0.8, end[1] * 0.8, 0, end[0] + 0.015, end[1] + 0.03, 0, 0.036, 0.042]], ...P },
        ...[-1, 1].map(k => ({ name: `${tag} hoof ${k}`, shape: 'sphere', size: [0.115, 0.075, 0.05], at: [r3(end[0] + 0.035), r3(end[1] + 0.005), k * 0.026], turn: [0, -k * 9, -10], ...HOOF }))] }] } }
  // Neck, head and antlers nod a little on their own while it stands.
  const at = [0.5, 1.02, 0], H = (x, y, zz = 0) => [r3(x - at[0]), r3(y - at[1]), zz]
  const neck = { name: 'neck', shape: 'blob', blend: 0.09, sticks: [[...H(0.46, 1.0), ...H(0.72, 1.2), 0.19, 0.125], [...H(0.72, 1.2), ...H(0.86, 1.33), 0.125, 0.105]], ...C }
  const ruff = { name: 'ruff', shape: 'blob', blend: 0.05, sticks: [[...H(0.62, 0.95), ...H(0.84, 1.22), 0.13, 0.085], ...[0, 1, 2, 3, 4, 5].flatMap(i => [-1, 1].map(k => [...H(0.6 + i * 0.045, 0.92 + i * 0.052, k * 0.055), ...H(0.615 + i * 0.048, 0.75 + i * 0.07, k * 0.04), 0.055, 0.016]))], ...P }
  // Long hair hanging under the neck and at the chest.
  const hair = skin(); for (let i = 0; i < 210; i++) { const t = luck(i, n), a = (luck(i, n + 3) - 0.5) * 2.5, r = mix(0.125, 0.08, t), [x, y_] = H(mix(0.6, 0.86, t), mix(0.95, 1.22, t)), p = [x + sin(0.8) * cos(a) * r * 0.75, y_ - cos(a) * r * 0.72, sin(a) * r], l = 0.09 + 0.1 * luck(i, n + 6); hair.cone(p, [p[0] - 0.02 + 0.04 * luck(i, 8), p[1] - l, p[2] * 1.12], 0.016, 0, 4) }
  const head = [hair.part('long hair', P), { name: 'skull', shape: 'blob', blend: 0.055, balls: [[...H(0.9, 1.36), 0.1], [...H(0.965, 1.335), 0.083]], sticks: [[...H(0.95, 1.335), ...H(1.14, 1.225), 0.076, 0.056], [...H(0.93, 1.29), ...H(1.09, 1.2), 0.062, 0.045]], ...C }, { name: 'muzzle', shape: 'blob', blend: 0.03, balls: [[...H(1.165, 1.215), 0.057], [...H(1.15, 1.185), 0.05]], sticks: [[...H(1.16, 1.21, 0.022), ...H(1.12, 1.235, 0.03), 0.045, 0.04], [...H(1.16, 1.21, -0.022), ...H(1.12, 1.235, -0.03), 0.045, 0.04]], ...P },
    { name: 'nose', shape: 'sphere', size: [0.045, 0.05, 0.062], at: H(1.207, 1.228), ...(n === 0 ? glow('#ff2a14') : { material: 'satin', color: '#1d1512', wire: 'none' }) }, ...[-1, 1].flatMap(k => [{ name: `eye ${k}`, shape: 'sphere', size: [0.046, 0.044, 0.028], at: H(0.985, 1.37, r3(k * 0.073)), turn: [0, -k * 20, -20], material: 'ceramic', color: '#120c0a', wire: 'none' }, { name: `nostril ${k}`, shape: 'sphere', size: [0.018, 0.014, 0.01], at: H(1.2, 1.215, k * 0.034), ...matte('#120d0b') }, { name: `mouth ${k}`, shape: 'capsule', radius: 0.004, between: [H(1.2, 1.183, k * 0.03), H(1.11, 1.183, k * 0.052)], ...matte('#2a1d18') },
      { name: `ear ${k}`, shape: 'blob', blend: 0.02, sticks: [[...H(0.86, 1.41, k * 0.08), ...H(0.815, 1.45, k * 0.165), 0.028, 0.036], [...H(0.815, 1.45, k * 0.165), ...H(0.785, 1.465, k * 0.225), 0.034, 0.01]], ...C }])]
  // Antlers: one long beam back and up and then forward, with tines, and a brow tine over the face.
  const horns = [-1, 1].flatMap(k => { const wob = 1 + 0.08 * (luck(n, k + 4) - 0.5), beam = smooth([[0.885, 1.44, 0.045], [0.82, 1.56, 0.12], [0.73, 1.74, 0.2], [0.74, 1.94, 0.26], [0.87, 2.09, 0.27], [0.98, 2.14, 0.23]], 4).map(([x, y, q]) => H(x, 1.42 + (y - 1.42) * wob, r3(q * k)))
    // Tapering all the way, every tine to a point.
    const horn = skin(), limb = (line, ra, rb) => line.slice(1).forEach((p, i) => { const q = line[i], n = line.length - 1; horn.cone(q, p, mix(ra, rb, i / n), mix(ra, rb, (i + 1) / n), 9) })
    limb(beam, 0.023, 0.006)
    for (const [i, dx, dy, dz, r = 0.014] of [[2, 0.2, 0.08, -0.03], [3, 0.16, 0.2, 0.0], [6, 0.13, 0.2, 0.03], [10, -0.12, 0.14, 0.05, 0.011], [13, -0.07, 0.2, 0.03, 0.011], [16, 0.0, 0.19, 0.03, 0.01], [18, 0.07, 0.14, 0.02, 0.009]]) { const b = beam[i]; limb(Array.from({ length: 7 }, (_, t) => { const v = t / 6; return [b[0] + dx * v ** 0.8, b[1] + dy * v ** 1.5, b[2] + k * dz * v] }), r, 0.0015) }
    return [horn.part(`antler ${k}`, HORN), { name: `burr ${k}`, shape: 'sphere', radius: 0.026, at: beam[0], ...HORN }] })
  // ---- harness: a padded collar with bells, a girth and a back strap, a halter
  const hoop = (label, x, y, ry, rz, r, look, lean = 0) => ({ name: label, shape: 'tube', closed: true, path: Array.from({ length: 22 }, (_, i) => { const a = i / 22 * 2 * PI; return [r3(x + sin(a) * lean), r3(y + sin(a) * ry), r3(cos(a) * rz)] }), radius: r, ...look })
  const harness = [hoop('collar', 0.53, 0.97, 0.285, 0.235, 0.036, STRAP, -0.09), hoop('collar gilt', 0.55, 0.97, 0.292, 0.24, 0.011, GILT, -0.09), hoop('girth', 0.12, 0.925, 0.265, 0.26, 0.014, STRAP), ...Array.from({ length: 9 }, (_, i) => { const a = PI + (i + 0.5) / 9 * PI; return { name: `bell ${i}`, shape: 'sphere', radius: 0.026, at: [r3(0.565 + 0.09 * -sin(a) * 1), r3(0.965 + sin(a) * 0.315), r3(cos(a) * 0.262)], ...GILT } }),
    { name: 'saddle', shape: 'patch', shell: 0.018, rows: Array.from({ length: 5 }, (_, j) => Array.from({ length: 13 }, (_, i) => { const a = (i / 12 - 0.5) * 2.1; return [r3(-0.06 + j * 0.09), r3(0.915 + cos(a) * 0.268), r3(sin(a) * 0.268)] })), ...VELVET }, ...[-1, 1].flatMap(k => [tube(`trace ${k}`, [[0.5, 0.86, k * 0.25], [0.1, 0.83, k * 0.275], [-0.4, 0.8, k * 0.25], [-0.72, 0.76, k * 0.23]], 0.013, STRAP), { name: `saddle ring ${k}`, shape: 'torus', radius: 0.024, tube: 0.005, at: [0.12, 1.21, k * 0.09], ...GILT }]), tube('back strap', [[0.44, 1.225, 0], [0.12, 1.2, 0], [-0.3, 1.195, 0], [-0.6, 1.08, 0]], 0.012, STRAP)]
  const halter = [{ name: 'nose band', shape: 'tube', closed: true, path: Array.from({ length: 16 }, (_, i) => { const a = i / 16 * 2 * PI; return H(1.075 + sin(a) * 0.035, 1.245 + sin(a) * 0.072, r3(cos(a) * 0.07)) }), radius: 0.007, ...STRAP }, ...[-1, 1].map(k => tube(`cheek strap ${k}`, [H(1.075, 1.245, k * 0.074), H(0.98, 1.31, k * 0.092), H(0.87, 1.4, k * 0.1)], 0.007, STRAP))]
  return { name, at: [0, 0, z], group: [{ name: `${name} body`, move: go('z', 1.5, 0.1, 1.45), group: simple(named(name, [torso, belly, rump, ...harness, { name: 'head', at, move: { type: 'swing', axis: 'z', angle: 2.6, period: r3(4.1 + n * 0.83), phase: n * 0.27 }, group: [neck, ruff, ...head, ...horns, ...halter] }])) }, ...named(name, [leg(true, 1), leg(true, -1), leg(false, 1), leg(false, -1)])] }
}

export function team () {
  const pairs = [[3.05, 2], [5.35, 0]], strap = { ...STRAP, radius: 0.012 }
  const parts = [{ name: 'Sleigh and driver', move: ride(0), group: [...body(), santa(), { name: 'Snow behind the runners', effect: 'dust', at: [-1.3, 0.05, 0], size: 0.7, amount: 0.32, color: '#9fb4da' }] }]
  pairs.forEach(([ahead, n], i) => parts.push({ name: `Pair ${i + 1}`, move: ride(ahead), group: simple([reindeer(`Reindeer ${n + 1}`, n, 0.46), reindeer(`Reindeer ${n + 2}`, n + 1, -0.46),
    { name: `yoke ${i}`, shape: 'capsule', radius: 0.022, between: [[-0.86, 0.6, -0.5], [-0.86, 0.6, 0.5]], ...GILT }, ...[-1, 1].flatMap(s => [lantern(`Team lantern ${i} ${s}`, [-0.86, 0.86, s * 0.62], { high: 0.24, color: '#ffb055' }), tube(`team lantern arm ${i} ${s}`, [[-0.86, 0.6, s * 0.5], [-0.86, 0.75, s * 0.53], [-0.86, 1.05, s * 0.56], [-0.86, 1.03, s * 0.62]], 0.01, GILT), { name: `yoke end ${i} ${s}`, shape: 'sphere', radius: 0.036, at: [-0.86, 0.6, s * 0.5], ...GILT }, { name: `yoke eye ${i} ${s}`, shape: 'torus', radius: 0.028, tube: 0.007, at: [-0.9, 0.6, s * 0.38], ...GILT }, tube(`yoke strap ${i} ${s}`, [[-0.86, 0.6, s * 0.46], [-0.7, 0.72, s * 0.24]], 0.01, STRAP), tube(`yoke strap out ${i} ${s}`, [[-0.86, 0.6, s * 0.48], [-0.7, 0.72, s * 0.68]], 0.01, STRAP)]),
    ...[-1, 1].map(s => ({ name: `rein ring ${i} ${s}`, shape: 'torus', radius: 0.018, tube: 0.004, at: [0.12, 1.22, s * 0.37], ...GILT }))]) }))
  const link = (name, a, b) => ({ name, shape: 'cylinder', link: [a, b], ...strap })
  for (const s of [-1, 1]) parts.push(link(`Long trace ${s}`, `Sleigh trace ring sleigh ${s}`, `yoke eye 0 ${s}`), link(`Fore trace ${s}`, `yoke eye 0 ${s}`, `yoke eye 1 ${s}`), { ...link(`Rein ${s}`, `Rein hand ${s}`, `rein ring 0 ${s}`), radius: 0.007 }, { ...link(`Fore rein ${s}`, `rein ring 0 ${s}`, `rein ring 1 ${s}`), radius: 0.007 })
  return parts
}
