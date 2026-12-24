// houses.mjs: the houses round the square. One builder, nine different houses: walls with real holes for the windows, a
// lit room behind each, somebody or something in it, a roof with snow on it. Each stands on y = 0, its front to +z.
import { simple, box, rod, tube, between, named, glow, matte, skin, pillow, luck, mix, r3, D, cos, sin, hypot } from './tools.mjs'

const WOOD = { material: 'wood' }, IRON = { material: 'cast-iron' }
const LIT = { bright: ['#ee8a34', '#d9691f'], warm: ['#c4581b', '#a84512'], low: ['#6b2a0a', '#561f07'], blue: ['#33424f', '#26333f'] }

/** What stands in a window: dark against the light, near the pane. x and y from the middle of the opening. */
const THINGS = {
  candle: (w, h, n) => [-0.22, 0.02, 0.24].map((x, i) => [rod(`candle ${i}`, 'y', 0.018, 0.2 + 0.05 * i, [x * w, -h / 2 + 0.12 + 0.025 * i, -0.1], matte('#e9d9b8')), { name: `flame ${i}`, shape: 'sphere', size: [0.03, 0.075, 0.03], at: [x * w, r3(-h / 2 + 0.265 + 0.05 * i), -0.1], ...glow('#ffd98a') }]),
  tree: (w, h, n) => [[0.3, 0], [0.24, 0.2], [0.17, 0.4]].map(([r, y], i) => ({ name: `little fir ${i}`, shape: 'cone', radius: r * w * 0.8, height: h * 0.36, at: [w * 0.12, r3(-h / 2 + h * (0.24 + y)), -0.24], ...matte('#12291c') })).concat(
    Array.from({ length: 9 }, (_, i) => ({ name: `little light ${i}`, shape: 'sphere', radius: 0.02, at: [r3(w * 0.12 + sin(i * 2.4) * w * 0.2 * (1 - i / 11)), r3(-h / 2 + h * (0.14 + i * 0.075)), -0.12], ...glow(['#ff5a34', '#ffe08a', '#59d07a'][i % 3]) }))),
  person: (w, h, n) => [{ name: 'somebody', shape: 'blob', blend: 0.06, balls: [[0, 0.2, 0, 0.1], [0, 0.27, -0.01, 0.075]], sticks: [[-0.13, -0.02, 0, 0.13, -0.02, 0, 0.085, 0.085], [0, 0.0, 0, 0, -h / 2, 0, 0.15, 0.19], [-0.17, -0.04, 0, -0.2, -0.36, 0, 0.055, 0.05], [0.17, -0.04, 0, 0.19, -0.36, 0, 0.055, 0.05]], at: [-w * 0.14, 0, -0.26], ...matte(['#2b1b1c', '#1f2430', '#332016'][n % 3]) }],
  cat: (w, h) => [{ name: 'cat', shape: 'blob', blend: 0.03, balls: [[0, 0.1, 0, 0.075], [0.03, 0.235, 0.01, 0.052]], sticks: [[0, 0.08, 0, 0.02, 0.2, 0, 0.07, 0.04], [0.005, 0.27, 0.01, 0, 0.305, 0.01, 0.018, 0.005], [0.055, 0.27, 0.01, 0.062, 0.305, 0.01, 0.018, 0.005], [-0.06, 0.03, 0, -0.17, 0.02, 0.02, 0.02, 0.014]], at: [w * 0.1, r3(-h / 2 + 0.03), -0.12], ...matte('#161214') }],
  plant: (w, h) => [rod('pot', 'y', 0.07, 0.11, [-w * 0.18, -h / 2 + 0.08, -0.12], matte('#8a4a2c')), { name: 'plant', shape: 'blob', radius: 0.13, lumps: 0.3, seed: 5, at: [-w * 0.18, -h / 2 + 0.22, -0.12], ...matte('#1c3a22') }],
  star: (w, h) => [{ name: 'paper star', shape: 'extrude', depth: 0.03, outline: Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.07 : 0.18, a = i * PI5 + Math.PI / 2; return [r3(cos(a) * r), r3(sin(a) * r)] }), at: [0, h * 0.12, -0.1], ...glow('#ffcf6b') }],
  none: () => []
}
const PI5 = Math.PI / 5

/** A window in a wall: `z` 0 is the wall's outer face, the opening w by h round [x, y]. */
function windowIn (name, { x, y, w, h, light = 'warm', in: thing = 'none', panes = [2, 2], shutters, frame = '#d8d2c4', box: flowers, seed = 1, curtains = true, thick = 0.24 }) {
  const [back, low] = LIT[light], F = matte(frame), t = 0.055, out = []
  const lit = light !== 'blue'
  out.push(box('room', [w + 0.2, h + 0.2, 0.03], [0, 0, -0.46], glow(back)))
  if (lit) out.push(box('room low down', [w + 0.2, h * 0.36, 0.02], [0, -h * 0.4, -0.43], glow(low)))
  if (lit) out.push({ name: 'lamp in the room', shape: 'sphere', size: [w * 0.26, w * 0.2, 0.05], at: [r3(w * (luck(seed, 2) - 0.5) * 0.5), r3(h * 0.22), -0.42], ...glow('#ffd08a') })
  if (curtains && lit) for (const s of [-1, 1]) out.push({ name: `curtain ${s}`, shape: 'patch', shell: 0.012, rows: Array.from({ length: 7 }, (_, j) => { const v = j / 6, wide = w * mix(0.14, luck(seed, 4) > 0.5 ? 0.27 : 0.17, Math.abs(v - 0.62) * 2); return Array.from({ length: 13 }, (_, i) => [r3(s * (w / 2 + 0.03 - wide * i / 12)), r3(h / 2 + 0.03 - v * (h + 0.06)), r3(-0.3 + 0.022 * sin(i * 1.9 + j * 0.2))]) }), ...glow(light === 'low' ? '#331206' : seed % 3 ? '#7c2e0e' : '#6f1c10') })
  out.push(...THINGS[thing](w, h, seed).flat())
  for (const s of [-1, 1]) out.push(box(`side ${s}`, [t, h + t, 0.09], [s * (w / 2 - t / 2 + 0.01), 0, -0.1], F), box(`${s > 0 ? 'head' : 'foot'} piece`, [w, t, 0.09], [0, s * (h / 2 - t / 2 + 0.01), -0.1], F))
  for (let i = 1; i < panes[0]; i++) out.push(box(`bar ${i}`, [0.028, h, 0.05], [w * (i / panes[0] - 0.5), 0, -0.1], F))
  for (let j = 1; j < panes[1]; j++) out.push(box(`cross ${j}`, [w, 0.028, 0.05], [0, h * (j / panes[1] - 0.5), -0.1], F))
  // Snow caught in the lower corners of the panes, and on the sill.
  out.push({ name: 'sill', shape: 'box', size: [r3(w + 0.26), 0.07, 0.3], at: [0, r3(-h / 2 - 0.035), 0.03], round: 0.012, ...F })
  const lie = skin(); pillow(lie, (u, v) => [mix(-w / 2 - 0.12, w / 2 + 0.12, u), -h / 2, mix(-0.08, 0.17, v)], { thick: 0.075, seed, u: 14, v: 6, edge: 0.05, wide: w + 0.24, deep: 0.25, flip: true })
  out.push(lie.part('sill snow'))
  out.push(box('lintel', [w + 0.3, 0.1, 0.1], [0, h / 2 + 0.06, 0.03], F))
  if (shutters) for (const s of [-1, 1]) {
    const sw = w / 2 + 0.02, X = s * (w / 2 + sw / 2 + 0.05)
    out.push(box(`shutter ${s}`, [sw, h + 0.06, 0.035], [X, 0, 0.03], { material: 'satin', color: shutters, wear: 0.12 }), ...[-1, 1].map(k => box(`shutter board ${s} ${k}`, [sw - 0.05, 0.07, 0.025], [X, k * h * 0.32, 0.057], { material: 'satin', color: shutters, wear: 0.1 })))
  }
  return { name, at: [r3(x), r3(y), 0], group: named(name, out) }
}

/** The room side of the opening is closed off, so that no light runs behind the walls. */
const hole = ({ x, y, w, h, arch }) => arch ? [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2 - w * 0.2], ...Array.from({ length: 7 }, (_, i) => { const a = (i + 1) / 8 * Math.PI; return [r3(x + cos(a) * w / 2), r3(y + h / 2 - w * 0.2 + sin(a) * w * 0.2)] }), [x - w / 2, y + h / 2 - w * 0.2]] : [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]]

export function wreath (name, at, r = 0.24) {
  return { name, at: at.map(r3), group: named(name, [
    { name: 'green', shape: 'torus', radius: r, tube: r * 0.26, ...matte('#1d4a2c') },
    ...[0, 1].map(k => { const s = skin(); for (let i = 0; i < 46; i++) { const a = i / 46 * 2 * Math.PI, q = luck(i, k + 2) * 2 * Math.PI, m = [cos(a) * r, sin(a) * r, 0], w = [cos(a) * cos(q) - sin(a) * 0.9, sin(a) * cos(q) + cos(a) * 0.9, sin(q)]; s.cone(m, m.map((v, j) => v + w[j] * r * 0.36), r * 0.07, 0, 4) } return s.part(`needles ${k}`, matte(k ? '#2c6239' : '#173d24')) }),
    { name: 'berries', shape: 'sphere', radius: r * 0.09, at: [r, 0, r * 0.26], around: { count: 7, axis: 'z', center: [0, 0, 0] }, material: 'ceramic', color: '#b3201c', wire: 'none' },
    { name: 'bow', shape: 'blob', blend: 0.02, sticks: [[0, 0, 0, -r * 0.5, r * 0.22, 0, r * 0.1, r * 0.2], [0, 0, 0, r * 0.5, r * 0.22, 0, r * 0.1, r * 0.2], [0, 0, 0, -r * 0.28, -r * 0.7, 0, r * 0.08, r * 0.13], [0, 0, 0, r * 0.3, -r * 0.66, 0, r * 0.08, r * 0.13]], at: [0, r3(-r), r3(r * 0.32)], material: 'cloth', color: '#a81c1c', wire: 'none' }]) }
}

export function lantern (name, at, { high = 0.42, color = '#ffb04a' } = {}) { // hangs from a hook: `at` is its middle
  const k = high / 0.42
  return { name, at: at.map(r3), group: named(name, [
    { name: 'flame', shape: 'sphere', size: [0.09 * k, 0.16 * k, 0.09 * k], ...glow(color) }, rod('foot', 'y', 0.085 * k, 0.03 * k, [0, -0.15 * k, 0], IRON), { name: 'hood', shape: 'cone', radius: 0.12 * k, height: 0.1 * k, at: [0, 0.2 * k, 0], ...IRON },
    { name: 'cage', shape: 'cylinder', radius: 0.007 * k, height: 0.32 * k, at: [0.08 * k, 0, 0], around: { count: 4 }, ...IRON }, { name: 'ring', shape: 'torus', radius: 0.03 * k, tube: 0.006 * k, at: [0, 0.27 * k, 0], ...IRON }]) }
}

export function icicles (name, from, to, count, seed = 1) {
  const all = skin()
  for (let i = 0; i < count * 2; i++) { const t = (i + 0.3 + luck(i, seed) * 0.5) / count / 2, l = 0.05 + 0.34 * luck(i, seed + 3) ** 2.6, a = from.map((v, k) => mix(v, to[k], t)); all.cone(a, [a[0], a[1] - l, a[2]], 0.012 + l * 0.05, 0) }
  return [all.part(name, { material: 'ceramic', color: '#b9cfe6', wire: 'none' })]
}

/**
 * w, d: wide and deep; h: to the eaves; rise: from there to the ridge; ridge: 'z' (the gable looks at the square) or 'x'.
 * front, right, left: windows [{ x, y, w, h, light, in }]; door: { x, w, h, color }; wall: a look; roof: a look.
 */
export function house (name, { at, turn, w, d, h, rise, ridge = 'z', wall, base, roof = { material: 'tiles', color: '#5d3a33' }, front = [], right = [], left = [], door, timber, corners, chimney, trim = '#6b4a33', shutters, over = 0.34, snow = 0.2, seed = 1, wire, ice = 1, extra = [] }) {
  const T = 0.24, out = [], gable = ridge === 'z', tall = h + rise
  const look = { wire: 'none', ...wall }
  const wallOf = (label, wide, peak, holes, place, rot) => {
    const line = [[-wide / 2, 0], [wide / 2, 0], [wide / 2, h], ...(peak ? [[0, tall]] : []), [-wide / 2, h]]
    const cuts = holes.map(hole); if (label === 'front' && door) cuts.push(hole({ x: door.x, y: door.h / 2 + 0.11, w: door.w, h: door.h, arch: door.arch }))
    out.push({ name: `${label} wall`, at: place, turn: [0, rot, 0], group: [{ name: `${label} wall itself`, shape: 'extrude', outline: line, holes: cuts, depth: T, at: [0, 0, -T / 2], ...look }, ...holes.map((one, i) => windowIn(`${label} window ${i + 1}`, { shutters, seed: seed * 7 + i + label.length, ...one }))] })
  }
  wallOf('front', w, gable, front, [0, 0, d / 2], 0)
  wallOf('right', d - 2 * T, !gable, right, [w / 2, 0, 0], 90)
  wallOf('left', d - 2 * T, !gable, left, [-w / 2, 0, 0], -90)
  wallOf('back', w, gable, [], [0, 0, -d / 2], 180)
  out.push(box('floor in the dark', [w - 0.5, 0.1, d - 0.5], [0, h - 0.1, 0], matte('#15100e')))
  if (base) for (const [s, a] of [['front', [w + 0.1, 0.42, 0.1, 0, d / 2 + 0.02]], ['right', [0.1, 0.42, d + 0.1, w / 2 + 0.02, 0]], ['left', [0.1, 0.42, d + 0.1, -w / 2 - 0.02, 0]]]) {
    if (s === 'front' && door) for (const k of [-1, 1]) { const edge = door.x + k * (door.w / 2 + 0.1), far = k * (w / 2 + 0.05); out.push(box(`foot front ${k}`, [Math.abs(far - edge), 0.42, 0.1], [(far + edge) / 2, 0.21, d / 2 + 0.02], base)) } else out.push(box(`foot ${s}`, a.slice(0, 3), [a[3], 0.21, a[4]], base))
  }
  // ---- timber on the walls
  if (timber) {
    const B = { material: 'wood', color: timber }, z = d / 2 + 0.025, b = 0.17
    const beam = (n, a, c, wide = b) => { const l = hypot(c[0] - a[0], c[1] - a[1]); out.push({ name: `beam ${n}`, shape: 'box', size: [r3(l), wide, 0.08], at: [r3((a[0] + c[0]) / 2), r3((a[1] + c[1]) / 2), z], turn: [0, 0, r3(Math.atan2(c[1] - a[1], c[0] - a[0]) / D)], round: 0.012, wire: 'none', ...B }) }
    const free = (x, y0, y1) => !front.some(f => Math.abs(f.x - x) < f.w / 2 + 0.2 && y1 > f.y - f.h / 2 && y0 < f.y + f.h / 2) && !(door && Math.abs(door.x - x) < door.w / 2 + 0.2 && y0 < door.h)
    const floors = [0.45, ...(h > 4 ? [h / 2 + 0.1] : []), h]
    floors.forEach((y, i) => { if (!(i === 0 && door)) beam(`level ${i}`, [-w / 2, y], [w / 2, y], 0.2); else { beam('level 0 a', [-w / 2, y], [door.x - door.w / 2 - 0.12, y], 0.2); beam('level 0 b', [door.x + door.w / 2 + 0.12, y], [w / 2, y], 0.2) } })
    for (let i = 0; i < floors.length - 1; i++) { const posts = Math.round(w / 1.05); for (let k = 0; k <= posts; k++) { const x = mix(-w / 2 + b / 2, w / 2 - b / 2, k / posts); if (free(x, floors[i], floors[i + 1])) beam(`post ${i} ${k}`, [x, floors[i]], [x, floors[i + 1]]) } for (const s of [-1, 1]) if (free(s * (w / 2 - 0.5), floors[i], floors[i + 1])) beam(`brace ${i} ${s}`, [s * (w / 2 - 0.1), floors[i] + 0.1], [s * (w / 2 - 0.95), floors[i + 1] - 0.1], 0.13) }
    if (gable) { const m = h + rise * 0.42, half = w / 2 * (1 - 0.42); beam('collar', [-half, m], [half, m], 0.15); beam('king', [0, m], [0, tall - 0.15], 0.15); for (const s of [-1, 1]) beam(`strut ${s}`, [s * half * 0.9, h + 0.1], [s * half * 0.42, m], 0.13) }
  }
  if (corners) for (const s of [-1, 1]) out.push(box(`corner ${s}`, [0.2, h, 0.2], [s * (w / 2 - 0.06), h / 2, d / 2 - 0.05], corners))
  // ---- the door
  if (door) {
    const { x, w: dw, h: dh, color } = door, z = d / 2
    out.push({ name: 'door', at: [x, 0.11, z], group: named('door', [
      box('leaf', [dw, dh, 0.06], [0, dh / 2, -0.12], { material: 'satin', color, wear: 0.12 }), ...[-1, 1].flatMap(s => [box(`frame ${s}`, [0.11, dh + 0.08, 0.14], [s * (dw / 2 + 0.05), dh / 2, 0], matte(trim)), box(`panel ${s}`, [dw * 0.36, dh * 0.34, 0.03], [s * dw * 0.23, dh * 0.24, -0.08], { material: 'satin', color, wear: 0.05 })]),
      box('head', [dw + 0.34, 0.14, 0.18], [0, dh + 0.06, 0.02], matte(trim)), ...(door.glass === false ? [] : [box('light', [dw * 0.62, dh * 0.26, 0.02], [0, dh * 0.72, -0.08], glow('#c96f1f')), box('light bar', [0.03, dh * 0.26, 0.03], [0, dh * 0.72, -0.075], matte(trim)), box('light cross', [dw * 0.62, 0.03, 0.03], [0, dh * 0.72, -0.075], matte(trim))]),
      { name: 'knob', shape: 'sphere', radius: 0.035, at: [dw * 0.38, dh * 0.46, -0.05], material: 'brass', wire: 'none' }, { name: 'step', shape: 'box', size: [dw + 0.5, 0.14, 0.55], at: [0, -0.06, 0.24], round: 0.03, material: 'stone', finish: 'smooth', color: '#7d7f86', wire: 'none' }]) })
    if (door.wreath) out.push(wreath('Wreath', [x, 0.11 + dh * (door.glass === false ? 0.66 : 0.46), z - 0.03], 0.2))
    if (door.lamp) { const s = door.lamp, X = x + s * (dw / 2 + 0.38); out.push(lantern('Door lantern', [X, dh * 0.86, z + 0.27], { high: 0.36 }), tube('Lantern arm', [[X, dh * 0.86 + 0.42, z - 0.02], [X, dh * 0.86 + 0.47, z + 0.13], [X, dh * 0.86 + 0.27, z + 0.27]], 0.012, IRON)) }
    if (door.roof) { const lie = skin(), W = dw + 1, y = dh + 0.62; out.push({ name: 'porch', shape: 'box', size: [r3(W), 0.08, 0.95], at: [x, r3(y - 0.02), r3(z + 0.42)], turn: [18, 0, 0], ...WOOD, color: trim, wire: 'none' }, ...[-1, 1].map(s => between(`porch arm ${s}`, [x + s * W * 0.42, y - 0.75, z], [x + s * W * 0.42, y - 0.16, z + 0.72], 0.045, { ...WOOD, color: trim }))); pillow(lie, (u, v) => [mix(-W / 2 - 0.04, W / 2 + 0.04, u) + x, y + 0.17 - v * 0.31, z - 0.03 + v * 0.96], { thick: 0.17, seed, u: 18, v: 8, edge: 0.08, wide: W, deep: 1, flip: true }); out.push(lie.part('porch snow')) }
  }
  // ---- the roof: two slopes, a bargeboard, and the snow on them
  const run = (gable ? w : d) / 2, long = (gable ? d : w) + 2 * over, slope = Math.atan2(rise, run), eave = 0.42, length = (run + eave * cos(slope)) / cos(slope) - 0, low = h - eave * sin(slope)
  const P = (across, y, along) => gable ? [across, y, along] : [along, y, across]
  const slabs = [-1, 1].map(s => ({ name: `slope ${s}`, shape: 'box', size: (gable ? [length, 0.12, long] : [long, 0.12, length]).map(r3), at: P(s * length * cos(slope) / 2, (tall + tall - length * sin(slope)) / 2 + 0.05, 0).map(r3), turn: (gable ? [0, 0, -s * slope / D] : [s * slope / D, 0, 0]).map(r3), wire: 'none', ...roof }))
  out.push(...slabs)
  for (const e of [-1, 1]) for (const s of [-1, 1]) { const a = P(0, tall + 0.0, e * (long / 2 - 0.03)), b = P(s * length * cos(slope), tall - length * sin(slope), e * (long / 2 - 0.03)), m = a.map((v, k) => (v + b[k]) / 2); out.push({ name: `bargeboard ${e} ${s}`, shape: 'box', size: gable ? [r3(length), 0.2, 0.06] : [0.06, 0.2, r3(length)], at: [m[0], m[1] + 0.0, m[2]].map(r3), turn: (gable ? [0, 0, -s * slope / D] : [s * slope / D, 0, 0]).map(r3), ...matte(trim) }) }
  const lie = skin(), over_ = 0.03
  pillow(lie, (u, v) => { const across = mix(-1, 1, v) * (length * cos(slope) + 0.02), sag = 0.10 * Math.exp(-((across / 0.32) ** 2)); return P(across, tall + 0.11 - Math.abs(across) * Math.tan(slope) - sag, mix(-long / 2 - over_, long / 2 + over_, u)) }, { thick: snow * 1.25, seed, u: Math.round(long * 7), v: Math.round(length * 11), edge: 0.12, wide: long, deep: length * 2, rough: 0.45, flip: gable })
  out.push(lie.part('Roof snow'))
  if (ice) for (const s of [-1, 1]) { const y = tall - length * sin(slope) + 0.02, x = s * length * cos(slope) - s * 0.02; if (gable || s > 0) out.push(...icicles(`icicle ${s}`, P(x, y, -long / 2 + 0.1), P(x, y, long / 2 - 0.1), gable ? 9 : 17, seed + s)) }
  if (gable && ice) for (const s of [-1, 1]) out.push(...icicles(`front icicle ${s}`, [s * 0.5, tall - 0.12 - 0.5 * Math.tan(slope), d / 2 + over], [s * run, h - 0.12, d / 2 + over], 7, seed + s + 8))
  // ---- the chimney
  if (chimney) { const { x, z, high = 1.1, wide = 0.6, smoke } = chimney, y0 = tall - Math.abs(gable ? x : z) * Math.tan(slope) - 0.3, top = tall + high, lid = skin()
    out.push(box('chimney', [wide, top - y0, wide * 0.8], [x, (top + y0) / 2, z], { material: 'brick', color: '#7c4436' }), box('chimney head', [wide + 0.14, 0.12, wide * 0.8 + 0.14], [x, top, z], { material: 'stone', finish: 'smooth', color: '#6d6a6c' }), ...[-1, 1].map(s => rod(`chimney pot ${s}`, 'y', 0.09, 0.26, [x + s * wide * 0.22, top + 0.18, z], matte('#8a4f38'))))
    pillow(lid, (u, v) => [mix(-wide / 2 - 0.07, wide / 2 + 0.07, u) + x, top + 0.06, mix(-wide * 0.4 - 0.07, wide * 0.4 + 0.07, v) + z], { thick: 0.09, seed, u: 10, v: 8, edge: 0.06, wide, deep: wide, flip: true }); out.push(lid.part('chimney snow'))
    if (smoke) out.push({ name: 'smoke', effect: 'smoke', at: [x, r3(top + 0.35), z], size: smoke, amount: 0.32, color: '#66719a', wind: [0.35, 0, 0.12] }) }
  // ---- a string of small bulbs along the gable or the eaves
  if (wire) { const line = gable ? [[-w / 2 - 0.3, h - 0.2], [0, tall + 0.02], [w / 2 + 0.3, h - 0.2]] : [[-w / 2 - 0.2, low - 0.02], [w / 2 + 0.2, low - 0.02]], z = gable ? d / 2 + over + 0.05 : d / 2 + eave * cos(slope) + 0.08, spots = []
    for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], n = Math.round(hypot(b[0] - a[0], b[1] - a[1]) / 0.42); for (let k = i === 1 ? 0 : 1; k <= n; k++) spots.push([mix(a[0], b[0], k / n), mix(a[1], b[1], k / n) - 0.05, z]) }
    out.push(...spots.map((p, i) => ({ name: `small bulb ${i}`, shape: 'sphere', size: [0.05, 0.075, 0.05], at: p.map(r3), ...glow(Array.isArray(wire) ? wire[i % wire.length] : wire) })), tube('lamp wire', spots.flatMap((p, i) => i ? [[(p[0] + spots[i - 1][0]) / 2, (p[1] + spots[i - 1][1]) / 2 + 0.0, z], [p[0], p[1] + 0.05, z]] : [[p[0], p[1] + 0.05, z]]), 0.007, matte('#101815'))) }
  out.push(...extra)
  return { name, at: at.map(r3), turn: [0, turn, 0], group: simple(named(name, out), /wall itself$|slope|chimney$|door leaf$/) }
}
