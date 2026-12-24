// A miniature cliffside harbour town at dusk. Units: a person is 0.34 tall. x right, y up, z toward the viewer.
// Every terrace is an arc round the harbour's middle C, so rows of lamps, posts and walls are one node each.
import { more } from './details.mjs'
import { rail, stairs as flight, walkway } from '../../helpers/ways.mjs'

const D = Math.PI / 180
const r3 = n => Math.round(n * 1000) / 1000
const hash = (...p) => { let s = Math.sin(p.reduce((a, v, i) => a + v * [12.9898, 78.233, 37.719, 9.131][i], 0.37)) * 43758.5453; return s - Math.floor(s) }
const noise = (x, y, s = 0) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v)
  return (hash(i, j, s) * (1 - a) + hash(i + 1, j, s) * a) * (1 - b) + (hash(i, j + 1, s) * (1 - a) + hash(i + 1, j + 1, s) * a) * b }

// ---- colour: day colours are written, dusk is graded in -------------------------------------------------------------
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * t)) }
const grey = h => { const [r, g, b] = rgb(h), y = 0.3 * r + 0.59 * g + 0.11 * b; return hex([r, g, b].map(v => v + (y - v) * 0.16)) }
const dusk = (h, k = 1) => mix(h, hex(rgb(grey(h)).map((v, i) => v * [0.53, 0.54, 0.68][i] + [2, 6, 17][i])), k)
const warm = (h, t = 0.35) => mix(dusk(h), '#e08a48', t)
const GLOW = '#ffa94c', AMBER = '#ff8a34'

// ---- small builders -------------------------------------------------------------------------------------------------
const box = (size, at, color, o = {}) => ({ shape: 'box', size: size.map(r3), at: at.map(r3), color, material: 'matte', ...o })
const cyl = (radius, height, at, color, o = {}) => ({ shape: 'cylinder', radius, height, at: at.map(r3), color, material: 'matte', ...o })
const rod = (a, b, radius, color, o = {}) => ({ shape: 'cylinder', between: [a.map(r3), b.map(r3)], radius, color, material: 'matte', ...o })
const glow = (n, color = GLOW) => ({ ...n, material: 'glow', color })
const grp = (group, o = {}) => ({ group: group.flat(9).filter(Boolean), ...o })
/** A flat plate from a ground outline [[x, z]], its top at y. */
const plate = (outline, y, t, color, o = {}) => ({ shape: 'extrude', outline: outline.map(p => p.map(r3)), depth: r3(t), turn: [90, 0, 0], at: [0, r3(y - t / 2), 0], color, material: 'matte', bevel: 0, ...o })

// ---- the harbour's arcs ---------------------------------------------------------------------------------------------
const C = [-2.5, 10]
const P = (r, th) => [C[0] + r * Math.sin(th * D), C[1] - r * Math.cos(th * D)]
const on = (r, th, y, turn = 0) => ({ at: [...P(r, th)].reduce((a, v, i) => (a[i * 2] = r3(v), a), [0, y, 0]), turn: [0, r3(-th + turn), 0] })
/** count copies of a node group along an arc, facing the harbour. */
const ring = (group, r, a, b, count, y, o = {}) => grp(group, { ...on(r, a, y), around: { count, axis: 'y', arc: r3(a - b), center: [C[0], 0, C[1]] }, ...o })
const arcPts = (r, a, b, n = 24) => Array.from({ length: n }, (_, i) => P(r, a + (b - a) * i / (n - 1)))
const strip = (r0, r1, a, b, y, t, color, o) => plate([...arcPts(r0, a, b), ...arcPts(r1, b, a)], y, t, color, o)

/** A closed smooth outline through control points, n points at even steps. */
const loop = (ctrl, n) => { const m = ctrl.length, pts = []
  for (let k = 0; k < m; k++) for (let s = 0; s < 24; s++) { const t = s / 24, [a, b, c, d] = [-1, 0, 1, 2].map(i => ctrl[(k + i + m) % m])
    pts.push([0, 1].map(i => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t))) }
  return even(pts, n) }
const even = (pts, n) => { const L = [0]; const q = [...pts, pts[0]]
  for (let i = 1; i < q.length; i++) L.push(L[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]))
  let j = 1; return Array.from({ length: n }, (_, i) => { const s = L.at(-1) * i / n; while (L[j] < s) j++; const u = (s - L[j - 1]) / (L[j] - L[j - 1] || 1); return [0, 1].map(k => q[j - 1][k] + (q[j][k] - q[j - 1][k]) * u) }) }
const area = p => p.reduce((s, [x, z], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * z }, 0)
const normals = p => { const s = Math.sign(area(p)); return p.map((_, i) => { const a = p[(i - 1 + p.length) % p.length], b = p[(i + 1) % p.length]; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [s * dz / l, -s * dx / l] }) }
const grow = (p, d) => { const n = normals(p); return p.map(([x, z], i) => { const e = typeof d === 'function' ? d(i) : d; return [x + n[i][0] * e, z + n[i][1] * e] }) }
/** The rock face under an outline, faceted, in `parts` sheets (48 points a row is the engine's cap). */
const cliff = (outline, y0, y1, { amp = 0.22, flare = 0.3, rows = 8, parts = 3, seed = 1, color, pattern, calm = () => 1 }) => {
  const n = outline.length, N = normals(outline)
  const at = (i, j) => { i = (i + n) % n; const t = j / (rows - 1); const [x, z] = outline[i]
    const k = calm(x, z)
    const big = (noise(i * 0.23, t * 2.2 + seed, seed) - 0.45) + (k > 0.5 ? 0.9 * (noise(i * 0.12, seed * 1.7 + t * 0.6, seed) - 0.5) : 0), small = hash(i, j, seed) - 0.5
    const shelf = 0.5 * Math.pow(Math.abs(Math.sin((t * (y1 - y0) * 1.9 + noise(i * 0.11, seed) * 2.4))), 3)
    const edge = Math.min(1, (1 - t) * 4)
    const e = (flare * (1 - t) ** 1.6 + amp * edge * (big * 2 + small * 0.75 + shelf)) * k
    const inner = j && j < rows - 1, w = inner ? (hash(i, j, seed + 5) - 0.5 + (j % 2) * 0.5) * 0.3 * k : 0
    let X = x + N[i][0] * e + N[i][1] * w, Z = z + N[i][1] * e - N[i][0] * w; const far = Math.hypot(X, Z); if (far > 9.75) { X *= 9.75 / far; Z *= 9.75 / far }
    return [r3(X), r3(y0 + (y1 - y0) * t + (inner ? (hash(i, j, seed + 9) - 0.5) * 0.75 * (y1 - y0) / rows : 0)), r3(Z)] }
  const step = Math.ceil(n / parts)
  return Array.from({ length: parts }, (_, p) => ({ shape: 'patch', smooth: false, flat: true, shell: 0.04, wire: 'none',
    rows: Array.from({ length: rows }, (_, j) => Array.from({ length: Math.min(step, n - p * step) + 1 }, (_, i) => at(p * step + i, j))),
    color: Array.isArray(color) ? color[0] : color, material: 'ground', ...(pattern ? { pattern } : {}) })) }

// ---- heights --------------------------------------------------------------------------------------------------------
const BED = -1.7, Y0 = 0.6, Y1 = 2.0, Y2 = 3.5, Y3 = 5.0, Y4 = 5.75
const RQ = 8.5, R1 = 10.7, R2 = 12.7, R3 = 14.4 // the terraces' front edges
const ROCK = ['#4f536a', '#484f67', '#5a5564']
const MOSS = { kind: 'marble', color: '#41504f', size: 3.2, amount: 0.35 }
const GRASS = dusk('#6f8a4c'), STONE = dusk('#a59a95')

// ---- the tabletop: a turned walnut plinth, a brass band, the sea cast like resin ------------------------------------
const TXT = [[[0, 'M0 0H4V4H1V6H0ZM1 1V3H3V1Z'], [5, 'M0 0H4V6H0ZM1 1V5H3V1Z'], [10, 'M0 0H4V3.5H3.2L4 6H2.9L2.1 3.7H1V6H0ZM1 1V2.7H3V1Z'], [15, 'M0 0H4V1H2.5V6H1.5V1H0Z'],
  [22, 'M0 0H1V5H4V6H0Z'], [27, 'M0 0H1V5H3V0H4V6H0Z'], [32, 'M0 0H1.2L2.5 2.6L3.8 0H5V6H4V2L2.9 4.2H2.1L1 2V6H0Z'], [38, 'M0 0H4V1H1V2.5H3.4V3.5H1V5H4V6H0Z'], [43, 'M0 0H1.1L3 3.8V0H4V6H2.9L1 2.2V6H0Z']]].flat()
  .map(([dx, d]) => d.replace(/([MHL])(-?[\d.]+)/g, (_, c, v) => c + r3(+v + dx))).join('')
const base = [
  grp([box([2.9, 0.44, 0.12], [0, 0, 0], '#b98f52', { material: 'satin', round: 0.03 }), { shape: 'extrude', svg: TXT, size: 2.45, depth: 0.03, bevel: 0, at: [0, 0, 0.07], color: '#3d2a1c', material: 'matte' }], { name: 'Name plate', at: [r3(10.78 * Math.sin(12 * D)), -2.47, r3(10.78 * Math.cos(12 * D))], turn: [0, 12, 0] }),
  { name: 'Walnut plinth', shape: 'lathe', profile: [[0, -2.9], [10.5, -2.9], [10.75, -2.8], [10.78, -2.55], [10.5, -2.38], [10.35, -2.2], [10.35, -1.95], [10.5, -1.82], [10.5, -1.72], [0, -1.72]], material: 'wood', color: '#6b4029' },
  { name: 'Brass band', shape: 'torus', axis: 'y', radius: 10.37, tube: 0.075, at: [0, -2.07, 0], material: 'metal', color: '#c99a4a' },
  cyl(10, 0.08, [0, BED, 0], '#2b4a5c', { name: 'Sea bed' }),
  cyl(9.62, 0.02, [0, -0.07, 0], '#082433', { name: 'Deep water', material: 'ground', wire: 'none' }),
  { name: 'Resin sea', shape: 'cylinder', radius: 10, height: 1.66, round: 0, at: [0, -0.83, 0], material: 'water', color: '#0a3a54', wire: 'none', liquid: { kind: 'pool', width: 5.5, depth: 1.25, height: 1.66, activity: 0.24, level: 1, seconds: 3 } }
]

// ---- the land -------------------------------------------------------------------------------------------------------
const front = (r, a, b, n = 9) => arcPts(r, a, b, n)
const back0 = [[3.4, 1.0], [3.7, -1.6], [3.2, -4.6], [1.0, -7.2], [-2.5, -8.4], [-6.1, -7.4], [-8.5, -4.6], [-8.9, -1.2], [-8.5, 1.8]]
const L0 = even([...front(RQ + 0.35, -35, 33), ...back0], 96)
const L1 = even([...front(R1, -31, 27, 14), [3.05, -2.4], [2.75, -4.4], [0.8, -6.85], [-2.5, -7.95], [-5.9, -7.05], [-8.1, -4.4], [-8.62, -1.0]], 96)
const L2 = even([...front(R2, -23, 24, 14), [2.75, -2.6], [2.3, -4.3], [0.5, -6.4], [-2.5, -7.55], [-5.6, -6.65], [-7.75, -4.3], [-7.95, -2.75]], 96)
const L3 = even([...front(R3, -18, 13, 12), [0.75, -5.0], [-0.3, -6.3], [-2.6, -7.15], [-5.6, -6.5], [-7.25, -5.0]], 96)
const L4 = loop([[-1.0, -5.75], [-1.15, -6.7], [-2.5, -7.0], [-3.9, -6.6], [-4.0, -5.7], [-2.5, -5.25]], 44)
const frontCalm = rr => (x, z) => Math.abs(Math.hypot(x - C[0], z - C[1]) - rr) < 0.25 && z > -5 ? 0.35 : 1
const land = [
  cliff(L0, BED, Y0 - 0.05, { rows: 9, parts: 3, seed: 3, amp: 0.3, flare: 0.75, color: ROCK, pattern: MOSS }),
  plate(L0, Y0 - 0.03, 0.1, GRASS),
  cliff(L1, Y0 - 0.1, Y1, { rows: 8, parts: 3, seed: 11, flare: 0.15, color: ROCK[2], pattern: MOSS, calm: frontCalm(R1) }),
  plate(L1, Y1, 0.1, GRASS),
  cliff(L2, Y1 - 0.1, Y2, { rows: 8, parts: 3, seed: 23, flare: 0.12, color: ROCK, pattern: MOSS, calm: frontCalm(R2) }),
  plate(L2, Y2, 0.1, GRASS),
  cliff(L3, Y2 - 0.1, Y3, { rows: 8, parts: 3, seed: 31, flare: 0.12, color: ROCK[2], pattern: MOSS, calm: frontCalm(R3) }),
  plate(L3, Y3, 0.1, GRASS),
  cliff(L4, Y3 - 0.1, Y4, { rows: 5, parts: 1, seed: 41, flare: 0.12, amp: 0.12, color: ROCK, pattern: MOSS }),
  plate(L4, Y4, 0.08, GRASS)
]
const cobble = { kind: 'brick', color: dusk('#6d6470'), size: 0.1, amount: 0.5 }
const masonry = { kind: 'brick', color: dusk('#5d5662'), size: 0.12, amount: 0.6 }
const QA = -36, QB = 33
const quay = [
  strip(RQ, 11.1, QA, QB, Y0, 2.2, STONE, { name: 'Stone quay', pattern: masonry }),
  strip(RQ - 0.05, RQ + 0.2, -33.6, QB, Y0 + 0.035, 0.12, dusk('#c9bcae'), { name: 'Quay coping', bevel: 0.02 }),
  strip(R1 + 0.02, R1 + 0.92, -30, 26, Y1 + 0.03, 0.06, warm('#b3a493', 0.12), { name: 'Middle street', pattern: cobble }),
  strip(R2 + 0.02, R2 + 0.66, -22, 23.5, Y2 + 0.03, 0.06, warm('#b3a493', 0.1), { name: 'Upper street', pattern: cobble }),
  strip(R3 + 0.02, R3 + 0.6, -17, 12, Y3 + 0.03, 0.06, warm('#b3a493', 0.1), { name: 'Top street', pattern: cobble }),
  strip(R1 - 0.13, R1 + 0.1, -29, 25, Y1 - 0.02, Y1 - Y0, dusk('#9a9088'), { name: 'Lower wall', pattern: masonry }), strip(R2 - 0.13, R2 + 0.1, -21, 22.5, Y2 - 0.02, Y2 - Y1, dusk('#9a9088'), { name: 'Middle wall', pattern: masonry }), strip(R3 - 0.13, R3 + 0.1, -16.5, 11, Y3 - 0.02, Y3 - Y2, dusk('#9a9088'), { name: 'Upper wall', pattern: masonry }),
  // paving from the streets to the foot of the next stairs
  strip(R1 + 0.91, R2 - 0.05, -3.9, 3.9, Y1 + 0.03, 0.06, warm('#b3a493', 0.12), { name: 'Middle yard', pattern: cobble }), strip(R2 + 0.65, R3 - 0.05, -16.3, -8.9, Y2 + 0.03, 0.06, warm('#b3a493', 0.1), { name: 'Upper yard', pattern: cobble }),
  // parapets, with gaps where the stairs arrive
  strip(R1, R1 + 0.1, -30, -3.1, Y1 + 0.24, 0.26, STONE, { name: 'Middle parapet', pattern: masonry }), strip(R1, R1 + 0.1, -1.45, 26, Y1 + 0.24, 0.26, STONE, { name: 'Middle parapet 2', pattern: masonry }),
  strip(R2, R2 + 0.1, -22, 2.55, Y2 + 0.24, 0.26, STONE, { name: 'Upper parapet', pattern: masonry }), strip(R2, R2 + 0.1, 3.85, 21.4, Y2 + 0.24, 0.26, STONE, { name: 'Upper parapet 2', pattern: masonry }),
  // the top terrace has a white rail
  ring([cyl(0.01, 0.23, [0, 0.115, 0], dusk('#e8e0d8'))], R3 + 0.06, -17, -10.35, 28, Y3, { name: 'Terrace rail posts' }), ring([cyl(0.01, 0.23, [0, 0.115, 0], dusk('#e8e0d8'))], R3 + 0.06, -8.6, 12, 83, Y3, { name: 'Terrace rail posts 2' }),
  { name: 'Terrace rail', shape: 'tube', path: arcPts(R3 + 0.06, -17, -10.35, 9).map(([x, z]) => [r3(x), Y3 + 0.23, r3(z)]), radius: 0.012, color: dusk('#e8e0d8'), material: 'matte' },
  { name: 'Terrace rail 2', shape: 'tube', path: arcPts(R3 + 0.06, -8.6, 12, 24).map(([x, z]) => [r3(x), Y3 + 0.23, r3(z)]), radius: 0.012, color: dusk('#e8e0d8'), material: 'matte' }
]

// ---- stairs: up along the terrace wall, a landing, and back: a real stair has no room to run straight here ----------
/** From the ground of one terrace to the street of the next, whose front is at radius `r`; `s` along the wall from angle `th`. */
const ascent = (name, th, r, y0, y1, s, { rise, deep = 0.3 } = {}) => {
  const n = [Math.sin(th * D), -Math.cos(th * D)], at = (q, s, y) => [r3(C[0] + n[0] * q - n[1] * s), r3(y), r3(C[1] + n[1] * q + n[0] * s)]
  const wide = 0.29, far = r - 0.15 - wide / 2, yard = [[far - wide / 2, s], [r + 0.03, s], [r + 0.03, s + deep], [far - wide / 2, s + deep]].map(([q, s]) => at(q, s, 0)).map(([x, , z]) => [x, z])
  const look = { color: STONE, pattern: masonry }, bars = { person: 0.34, color: '#39405c', material: 'satin' }
  return grp([
    flight({ ...look, color: warm('#d2c5b4', 0.16), person: 0.34, name: `${name} flight`, width: wide, rise, turn: 'left', against: true, rails: true, railColor: bars.color, from: at(far - wide, s, y0), to: at(far, s, y1) }),
    grp([plate(yard, y1, y1 - y0, STONE, { name: `${name} head`, pattern: masonry }),
      ...rail(`${name} head`, [at(far - wide / 2 + 0.015, s, y1), at(far - wide / 2 + 0.015, s + deep - 0.015, y1), at(r - 0.06, s + deep - 0.015, y1)], bars)], { name: `${name} top` })
  ], { name })
}
const flights = [ascent('Quay stairs', -6.1, R1, Y0, Y1 + 0.03, 0.58), ascent('Middle stairs', 0, R2, Y1 + 0.03, Y2 + 0.03, 0.58, { rise: 0.0375, deep: 0.26 }), ascent('Upper stairs', -12.2, R3, Y2 + 0.03, Y3 + 0.03, 0.5, { rise: 0.0375 })]

// ---- houses ---------------------------------------------------------------------------------------------------------
const FRAME = dusk('#efe6da'), DARK = '#2c3350'
const pane = (w, h, x, y, z, color = GLOW, o = {}) => glow(box([w, h, 0.02], [x, y, z], color, o), color)
/** A window's frame and glazing bars in one piece: w x h outside, c x r panes. */
const sash = (w, h, c, r, at, color = FRAME, o = {}) => { const m = 0.03, b = 0.017, pw = (w - 2 * m - (c - 1) * b) / c, ph = (h - 2 * m - (r - 1) * b) / r
  return { shape: 'extrude', outline: [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(p => p.map(r3)), depth: 0.035, at: at.map(r3), color, material: 'matte', ...o,
    holes: Array.from({ length: c * r }, (_, k) => { const x = -w / 2 + m + (k % c) * (pw + b), y = -h / 2 + m + Math.floor(k / c) * (ph + b); return [[x, y], [x, y + ph], [x + pw, y + ph], [x + pw, y]].map(p => p.map(r3)) }) } }
const bays = (n, w) => { const gap = w / n; return { gap, x0: -w / 2 + gap / 2 } }
let houseNo = 0
function house (r, th, y, o) {
  const id = ++houseNo, { w = 1.3, d = 1.1, h = 1.2, rh = 0.55, side = false, wall, roof, floors = 1, cols = 3, lit = [], door = -1, shop, shutter, turn = 0, chimney = 0.3, extra = [] } = o
  const W = dusk(wall), R = dusk(roof), a = side ? d / 2 : w / 2, len = side ? w : d, e = 0.12, s = rh / a, t = 0.075
  const across = side ? { turn: [0, 90, 0] } : {}
  const zf = d / 2, ground = 0.62
  const { gap, x0 } = bays(cols, w - 0.12)
  const dx = door * (w / 2 - 0.24)
  const tiles = { kind: 'brick', color: mix(R, '#15182c', 0.45), size: 0.07, amount: 0.75 }
  return grp([
    { shape: 'extrude', outline: [[-a, 0], [a, 0], [a, h], [0, h + rh], [-a, h]].map(p => p.map(r3)), depth: len, ...across, color: W, material: 'matte' },
    box([w + 0.05, 0.13, d + 0.05], [0, 0.065, 0], warm('#8f8478', 0.12)),
    { shape: 'extrude', outline: [[-a - e, h - s * e], [0, h + rh], [a + e, h - s * e], [a + e, h - s * e + t], [0, h + rh + t * 1.25], [-a - e, h - s * e + t]].map(p => p.map(r3)), depth: r3(len + 0.18), ...across, color: R, material: 'matte', pattern: tiles },
    chimney !== null && { shape: 'extrude', outline: [[-0.085, -0.3], [0.085, -0.3], [0.085, 0.16], [0.115, 0.18], [0.115, 0.23], [0.05, 0.23], [0.05, 0.31], [-0.05, 0.31], [-0.05, 0.23], [-0.115, 0.23], [-0.115, 0.18], [-0.085, 0.16]], depth: 0.18, at: (side ? [chimney * w, h + rh * 0.75 + 0.16, -d * 0.18] : [w * 0.24, h + rh * 0.55 + 0.18, -d * chimney]).map(r3), color: dusk('#a0624f'), material: 'matte' },
    // the upper windows: one framed bay, repeated
    grp([
      box([0.21, 0.31, 0.03], [0, 0, 0.0], DARK, { material: 'satin' }), sash(0.25, 0.35, 2, 2, [0, 0, 0.022]), box([0.31, 0.035, 0.08], [0, -0.19, 0.03], FRAME),
      shutter && box([0.048, 0.33, 0.025], [0.151, 0, 0.012], dusk(shutter), { mirror: 'x' })
    ], { name: `Windows ${id}`, at: [r3(x0), ground + 0.28, r3(zf)], repeat: { count: cols, step: [r3(gap), 0, 0] }, ...(floors > 1 ? {} : {}) }),
    lit.map(([c, run = 1, col = GLOW]) => pane(0.19, 0.29, x0 + c * gap, ground + 0.28, zf + 0.01, col, run > 1 ? { repeat: { count: run, step: [r3(gap), 0, 0] } } : {})),
    // the door, its frame and step
    box([0.25, 0.46, 0.04], [dx, 0.23, zf + 0.01], FRAME), box([0.185, 0.405, 0.04], [dx, 0.2325, zf + 0.025], dusk(o.doorColor || '#3f6f78'), { name: `Door ${id}` }), box([0.32, 0.034, 0.12], [dx, 0.017, zf + 0.06], STONE),
    shop ? [ // a wide lit shopfront under a striped awning
      box([w - 0.66, 0.4, 0.04], [-door * 0.2, 0.36, zf + 0.01], dusk(o.doorColor || '#3f6f78')), pane(w - 0.74, 0.32, -door * 0.2, 0.36, zf + 0.026, '#ffc873'),
      box([0.022, 0.32, 0.03], [r3(-door * 0.2 - (w - 0.74) / 4), 0.36, zf + 0.034], dusk(o.doorColor || '#3f6f78'), { repeat: { count: 3, step: [r3((w - 0.74) / 4), 0, 0] } }),
      box([w - 0.6, 0.03, 0.36], [-door * 0.2, 0.6, zf + 0.16], dusk(shop), { turn: [24, 0, 0], pattern: { kind: 'stripes', color: dusk('#f2e8da'), axis: 'x', size: 0.16 } })
    ] : [sash(0.3, 0.34, 2, 1, [dx - door * 0.52, 0.36, zf + 0.018]), pane(0.25, 0.29, dx - door * 0.52, 0.36, zf, id % 3 ? GLOW : AMBER)],
    extra
  ], { name: `House ${id}`, ...on(r, th, y, turn) }) }
const dormer = (w, d, h, rh, x, roof) => [
  { shape: 'extrude', outline: [[-0.17, 0], [0.17, 0], [0.17, 0.26], [0, 0.42], [-0.17, 0.26]], depth: 0.4, at: [x, h + 0.08, d / 2 - 0.24], color: dusk('#d8cbbb'), material: 'matte' },
  { shape: 'extrude', outline: [[-0.23, 0.21], [0, 0.42], [0.23, 0.21], [0.23, 0.26], [0, 0.48], [-0.23, 0.26]], depth: 0.5, at: [x, h + 0.08, d / 2 - 0.22], color: dusk(roof), material: 'matte' },
  pane(0.17, 0.2, x, h + 0.24, d / 2 - 0.035)]
const balcony = (w, z, y) => [box([w, 0.05, 0.3], [0, y, z + 0.15], dusk('#8a5f41')), box([w, 0.03, 0.03], [0, y + 0.21, z + 0.29], dusk('#8a5f41')), box([0.012, 0.21, 0.012], [r3(-w / 2 + 0.02), y + 0.105, z + 0.29], dusk('#8a5f41'), { repeat: { count: 26, step: [r3((w - 0.04) / 25), 0, 0] } })]
const flank = (o, sideX, z = 0.05, y = 0.86, lit = true) => [sash(0.25, 0.35, 2, 2, [sideX * (o / 2 + 0.018), y, z], FRAME, { turn: [0, 90, 0] }), glow(box([0.03, 0.31, 0.21], [sideX * (o / 2 + 0.002), y, z], lit ? GLOW : AMBER), lit ? GLOW : AMBER)]
const rear = (d, x, y = 0.75) => [sash(0.25, 0.35, 2, 2, [x, y, -d / 2 - 0.018]), pane(0.21, 0.31, x, y, -d / 2 - 0.002)]
const RED = '#a8503c', SLATE = '#5a6076', PLUM = '#7d4a4c', TERRA = '#bd6a43'
const town = [
  // the quay row
  house(10.1, -30.5, Y0, { w: 1.25, wall: '#e3b45e', roof: RED, cols: 3, lit: [[0], [2]], door: 1, shutter: '#4d7d74', rh: 0.6, extra: flank(1.25, -1) }),
  house(10.05, -22.6, Y0, { w: 1.55, h: 1.25, side: true, wall: '#d06a50', roof: SLATE, cols: 4, lit: [[1, 2]], door: -1, shop: '#3f7f86', extra: dormer(1.55, 1.1, 1.25, 0.55, 0.3, SLATE) }),
  house(10.1, -14.7, Y0, { w: 1.1, h: 1.45, rh: 0.6, wall: '#7fa6a8', roof: PLUM, cols: 2, lit: [[1]], door: 1, shutter: '#eadfce' }),
  house(10.05, 3.6, Y0, { w: 1.5, h: 1.3, wall: '#e8dcc6', roof: TERRA, cols: 3, rh: 0.7, lit: [[0, 3]], door: 1, shop: '#b4463a', doorColor: '#8d3f36' }),
  house(10.1, 11.6, Y0, { w: 1.2, h: 1.2, side: true, wall: '#c9788a', roof: RED, cols: 3, lit: [[1]], door: -1, shutter: '#efe3d2', chimney: -0.3 }),
  house(10.05, 19.6, Y0, { w: 1.4, h: 1.35, wall: '#6f86b0', roof: SLATE, cols: 3, rh: 0.6, lit: [[0], [2]], door: -1, doorColor: '#d49a4c', extra: flank(1.4, 1) }),
  // the middle row
  house(12.1, -26.5, Y1, { w: 1.15, wall: '#d9cbb4', roof: PLUM, cols: 2, lit: [[0]], door: 1, shutter: '#5a7a96', extra: flank(1.15, -1, 0.1) }),
  house(12.1, -20, Y1, { w: 1.3, side: true, wall: '#8c9f72', roof: TERRA, cols: 3, lit: [[0, 2]], door: -1, chimney: -0.28 }),
  house(12.05, -13.4, Y1, { w: 1.25, h: 1.4, rh: 0.65, wall: '#e0925a', roof: SLATE, cols: 3, lit: [[1]], door: 1, shutter: '#f0e4d0', extra: balcony(1.0, 0.55, 0.62) }),
  house(12.1, -6.9, Y1, { w: 1.15, wall: '#a486ad', roof: RED, cols: 2, lit: [[0, 2]], door: -1 }),
  house(12.05, 7.4, Y1, { w: 1.35, h: 1.3, side: true, wall: '#e6c176', roof: PLUM, cols: 3, lit: [[2]], door: 1, shutter: '#8d4a42', extra: dormer(1.35, 1.1, 1.3, 0.55, -0.25, PLUM) }),
  house(12.1, 14, Y1, { w: 1.1, h: 1.45, rh: 0.65, wall: '#e9e0d2', roof: RED, cols: 2, lit: [[1]], door: -1, shutter: '#44687c' }),
  house(12.05, 20.6, Y1, { w: 1.3, wall: '#c46a55', roof: SLATE, cols: 3, lit: [[0, 2]], door: 1, extra: flank(1.3, 1, 0.05, 0.86, false) }),
  // the upper row
  house(13.9, -19, Y2, { w: 1.2, h: 1.25, wall: '#7d9cb8', roof: RED, cols: 2, lit: [[0]], door: 1, shutter: '#efe2cf', extra: flank(1.2, -1, 0) }),
  house(13.85, -5.8, Y2, { w: 1.4, side: true, wall: '#dfa8a0', roof: SLATE, cols: 3, lit: [[1, 2]], door: -1, extra: dormer(1.4, 1.1, 1.2, 0.55, 0.3, SLATE) }),
  house(13.9, 4.4, Y2, { w: 1.2, h: 1.4, rh: 0.65, wall: '#e8d9b0', roof: TERRA, cols: 3, lit: [[0], [2]], door: 1, shutter: '#6d8a5e' }),
  house(13.9, 10.8, Y2, { w: 1.25, wall: '#8f7fa8', roof: PLUM, side: true, cols: 3, lit: [[1]], door: -1 }),
  // the top
  house(15.25, -14.6, Y3, { w: 1.1, d: 0.95, wall: '#e4d2bd', roof: SLATE, cols: 2, lit: [[1]], door: -1, shutter: '#a34f45', extra: [flank(1.1, -1), rear(0.95, 0.2)] }),
  house(15.4, 7.6, Y3, { w: 1.2, d: 1, side: true, wall: '#d58f62', roof: PLUM, cols: 3, lit: [[0, 2]], door: 1, extra: rear(1, -0.1) })
]

// ---- the chapel on the summit ---------------------------------------------------------------------------------------
const CW = dusk('#efe7dc'), chapel = grp([
  { shape: 'extrude', outline: [[-0.45, 0], [0.45, 0], [0.45, 0.85], [0, 1.4], [-0.45, 0.85]], depth: 1.25, at: [0, 0, -0.1], color: CW, material: 'matte' },
  { shape: 'extrude', outline: [[-0.56, 0.71], [0, 1.4], [0.56, 0.71], [0.56, 0.8], [0, 1.5], [-0.56, 0.8]], depth: 1.4, at: [0, 0, -0.1], color: dusk(SLATE), material: 'matte', pattern: { kind: 'brick', color: '#23263c', size: 0.07, amount: 0.7 } },
  box([0.56, 1.95, 0.56], [0, 0.975, 0.62], CW), box([0.66, 0.07, 0.66], [0, 1.95, 0.62], dusk('#c9bcae')),
  box([0.09, 0.55, 0.09], [-0.22, 2.24, 0.4], CW, { repeat: { count: 2, step: [0.44, 0, 0] } }), box([0.09, 0.55, 0.09], [-0.22, 2.24, 0.84], CW, { repeat: { count: 2, step: [0.44, 0, 0] } }),
  box([0.62, 0.07, 0.62], [0, 2.53, 0.62], dusk('#c9bcae')),
  { shape: 'lathe', profile: [[0.001, 0], [0.13, 0], [0.11, 0.05], [0.075, 0.12], [0.06, 0.2], [0.001, 0.22]], at: [0, 2.13, 0.62], material: 'bronze', color: '#c99a4a' },
  glow({ shape: 'sphere', radius: 0.07, at: [0, 2.42, 0.62] }, AMBER),
  { shape: 'cylinder', radiusBottom: 0.44, radiusTop: 0, height: 1.25, at: [0, 3.19, 0.62], turn: [0, 0, 0], color: dusk(SLATE), material: 'matte', pattern: { kind: 'brick', color: '#23263c', size: 0.07, amount: 0.7 } },
  rod([0, 3.75, 0.62], [0, 4.2, 0.62], 0.018, '#d9a94e', { material: 'metal' }), rod([-0.1, 4.05, 0.62], [0.1, 4.05, 0.62], 0.016, '#d9a94e', { material: 'metal' }),
  { shape: 'extrude', outline: [[-0.13, 0], [0.13, 0], [0.13, 0.32], [0.09, 0.42], [0, 0.48], [-0.09, 0.42], [-0.13, 0.32]], depth: 0.05, name: 'Chapel door', at: [0, 0.02, 0.905], color: dusk('#8a5038'), material: 'wood' },
  glow({ shape: 'cylinder', radius: 0.12, height: 0.04, axis: 'z', at: [0, 1.15, 0.905] }),
  glow({ shape: 'extrude', outline: [[-0.06, 0], [0.06, 0], [0.06, 0.32], [0, 0.42], [-0.06, 0.32]], depth: 0.03, at: [0.455, 0.28, -0.45], turn: [0, 90, 0], repeat: { count: 3, step: [0, 0, 0.32] }, mirror: 'x' }, '#ff9d4a')
], { name: 'Chapel', at: [-2.5, Y4, -6.15] })

// ---- the lighthouse on its rock -------------------------------------------------------------------------------------
const LX = 6.35, LZ = -1.9, YL = 3.5
const LR = loop([[8.35, -1.7], [7.8, -3.5], [6.3, -4.0], [4.75, -3.3], [4.3, -1.7], [4.9, -0.4], [6.4, 0.25], [7.8, -0.2]], 90)
const LTop = loop([[7.8, -1.8], [7.4, -3.0], [6.2, -3.35], [5.0, -2.8], [4.55, -1.7], [4.95, -0.72], [6.3, -0.32], [7.4, -0.75]], 90)
const rockL = [cliff(LR, BED, 1.5, { rows: 11, parts: 2, seed: 53, amp: 0.34, flare: 0.8, color: [ROCK[0], ROCK[1]], pattern: MOSS }), plate(LR, 1.5, 0.08, GRASS),
  cliff(grow(LTop, 0.1), 1.4, YL, { rows: 9, parts: 2, seed: 61, amp: 0.26, flare: 0.3, color: [ROCK[1], ROCK[0]], pattern: MOSS }), plate(grow(LTop, 0.1), YL, 0.08, GRASS, { name: 'Lighthouse green' })]
const WH = '#a5a6c2', TH = 4.3
const beamPlate = (len, half, color) => ({ shape: 'extrude', outline: [[0.44, -0.05], [len, -half], ...[-60, -30, 0, 30, 60].map(a => [len + half * 0.45 * Math.cos(a * D), half * Math.sin(a * D)]), [len, half], [0.44, 0.05]].map(p => p.map(r3)), depth: 0.01, turn: [90, 0, 0], color, material: 'atmosphere', wire: 'none' })
const lighthouse = grp([
  { name: 'Lighthouse foot', shape: 'lathe', profile: [[0, 0], [0.98, 0], [0.98, 0.16], [0.86, 0.2], [0.86, 0.34], [0, 0.34]], color: STONE, material: 'matte', pattern: masonry },
  { name: 'Lighthouse tower', shape: 'lathe', smooth: true, profile: [[0.78, 0.3], [0.66, 0.9], [0.56, 1.8], [0.49, 2.9], [0.45, TH]], shell: 0.08, open: true, color: WH, material: 'satin', pattern: { kind: 'stripes', color: '#7a2836', axis: 'y', size: 1.6 } },
  { shape: 'lathe', profile: [[0, 0], [0.44, 0], [0.5, 0.08], [0.72, 0.16], [0.76, 0.24], [0, 0.24]], at: [0, TH - 0.06, 0], color: dusk('#d8d0cc'), material: 'matte' },
  cyl(0.016, 0.3, [0.71, TH + 0.33, 0], '#3f4560', { around: { count: 16, axis: 'y', center: [0, 0, 0] }, material: 'satin' }),
  { shape: 'torus', axis: 'y', radius: 0.71, tube: 0.02, at: [0, TH + 0.48, 0], repeat: { count: 2, step: [0, -0.13, 0] }, color: '#3f4560', material: 'satin' },
  cyl(0.42, 0.2, [0, TH + 0.28, 0], '#7a2836', { material: 'satin' }),
  glow({ shape: 'lathe', smooth: true, profile: [[0.02, 0], [0.13, 0.04], [0.19, 0.2], [0.19, 0.34], [0.13, 0.5], [0.02, 0.54]], at: [0, TH + 0.4, 0] }, '#fff0b8'),
  { shape: 'cylinder', radius: 0.36, height: 0.58, at: [0, TH + 0.67, 0], material: 'glass', color: '#ffdf9a' },
  cyl(0.018, 0.6, [0.37, TH + 0.67, 0], '#3f4560', { around: { count: 8, axis: 'y', center: [0, 0, 0] }, material: 'satin' }),
  { shape: 'lathe', smooth: true, profile: [[0.5, 0], [0.47, 0.08], [0.34, 0.24], [0.14, 0.36], [0.05, 0.4], [0.05, 0.48], [0.001, 0.5]], at: [0, TH + 0.95, 0], color: '#7a2836', material: 'satin' },
  { shape: 'sphere', radius: 0.07, at: [0, TH + 1.48, 0], material: 'metal', color: '#d9a94e' }, rod([0, TH + 1.5, 0], [0, TH + 1.95, 0], 0.012, '#3f4560'),
  // the turning light
  grp([grp([Array.from({ length: 12 }, (_, i) => ({ ...beamPlate(r3(6.1 - i * 0.47), r3(0.72 * Math.pow(1 - i * 0.075, 1.5)), i < 8 ? '#383633' : '#4a4742'), at: [0, r3(i * 0.004), 0], mirror: 'x' }))], { name: 'Beam fans', around: { count: 3, axis: 'x', arc: 120, center: [0, 0, 0] } })], { name: 'Turning light', at: [0, TH + 0.67, 0], turn: [0, 200, 0], move: { type: 'spin', axis: 'y', speed: 0.07 } }),
  { shape: 'extrude', outline: [[-0.11, 0], [0.11, 0], [0.11, 0.33], [0, 0.44], [-0.11, 0.33]], depth: 0.1, at: [-0.2, 0.32, 0.72], turn: [0, -15, 0], name: 'Lighthouse door', color: dusk('#8d3f36'), material: 'matte' },
  [[-6, 1.35, 0.625], [70, 2.1, 0.55], [8, 2.95, 0.5], [-60, 2.0, 0.55], [180, 1.6, 0.6]].map(([a, y, r]) => grp([box([0.17, 0.27, 0.06], [0, 0, 0], FRAME), pane(0.11, 0.2, 0, 0, 0.03)], { at: [r3(r * Math.sin(a * D)), y, r3(r * Math.cos(a * D))], turn: [0, a, 0] }))
], { name: 'Lighthouse', at: [LX + 0.1, YL, LZ - 0.15] })
const keeper = { ...house(1, 0, YL, { w: 0.95, d: 0.75, h: 1.16, rh: 0.4, side: true, wall: '#e9e0d2', roof: RED, cols: 2, lit: [[1]], door: 1, chimney: -0.3 }), at: [5.28, YL, -1.83], turn: [0, -12, 0] }

// ---- the bridge -----------------------------------------------------------------------------------------------------
// From the middle of the upper street, on the way it is going, to the grass before the keeper's door.
const FROM = P(R2 + 0.38, 21.5), TO = [5.02, -1.04], SPAN = Math.hypot(TO[0] - FROM[0], TO[1] - FROM[1]) / 2, bx = x => r3(x * SPAN / 1.35)
const bridge = grp([
  { shape: 'extrude', outline: [[bx(-1.35), -1.5], [-0.95, -1.5], ...Array.from({ length: 13 }, (_, i) => [r3(-0.95 * Math.cos(i * 15 * D)), r3(-1.2 + 0.95 * Math.sin(i * 15 * D))]), [0.95, -1.5], [bx(1.35), -1.5], [bx(1.35), 0.0], [0, 0.1], [bx(-1.35), 0.0]], depth: 0.74, name: 'Bridge deck', color: STONE, material: 'matte', pattern: masonry },
  { shape: 'extrude', outline: [[bx(-1.35), 0], [0, 0.1], [bx(1.35), 0], [bx(1.35), 0.2], [0, 0.3], [bx(-1.35), 0.2]], depth: 0.08, at: [0, 0, 0.34], name: 'Bridge parapet', mirror: 'z', color: dusk('#c9bcae'), material: 'matte' }
], { name: 'Stone bridge', at: [r3((FROM[0] + TO[0]) / 2), Y2 + 0.032, r3((FROM[1] + TO[1]) / 2)], turn: [0, r3(-Math.atan2(TO[1] - FROM[1], TO[0] - FROM[0]) / D), 0] })
// Three steps up the lighthouse's foot, and a stair to the chapel with a landing before its door.
const step = { width: 0.4, person: 0.34, color: STONE, pattern: masonry }
const LD = -15.5 * D, before = r => [r3(LX + 0.1 + r * Math.sin(LD)), r3(LZ - 0.15 + r * Math.cos(LD))]
const steps = [
  flight({ ...step, name: 'Lighthouse steps', from: [before(1.52)[0], YL, before(1.52)[1]], to: [before(1.12)[0], YL + 0.34, before(1.12)[1]] }),
  walkway({ ...step, name: 'Lighthouse doorstep', thick: 0.34, from: [before(1.12)[0], YL + 0.34, before(1.12)[1]], to: [before(0.8)[0], YL + 0.34, before(0.8)[1]] }),
  flight({ ...step, name: 'Chapel stairs', width: 0.36, from: [-4.24, Y3 + 0.03, -5.06], to: [-3.2, Y4 + 0.02, -5.06], rails: 'right', railColor: dusk('#e8e0d8') }),
  walkway({ ...step, name: 'Chapel landing', width: 0.5, thick: 0.77, rails: 'right', railColor: dusk('#e8e0d8'), from: [-3.2, Y4 + 0.02, -5.13], to: [-2.2, Y4 + 0.02, -5.13] })
]

// ---- lamps, light on the ground, light on the water -----------------------------------------------------------------
const pool = (r, color, y, o = {}) => ({ shape: 'cylinder', radius: r, height: 0.004, at: [0, y, 0], color, material: 'atmosphere', wire: 'none', ...o })
const lamp = (h = 0.95) => [cyl(0.022, h, [0, h / 2, 0], '#39405c'), cyl(0.05, 0.08, [0, 0.04, 0], '#39405c'), glow({ shape: 'cylinder', radiusBottom: 0.045, radiusTop: 0.07, height: 0.14, at: [0, h + 0.07, 0] }, '#ffc46a'), { shape: 'cone', radius: 0.1, height: 0.08, at: [0, h + 0.18, 0], color: '#39405c', material: 'matte' }]
const lamps = [
  ring(lamp(), RQ + 0.42, -33, 29, 9, Y0 + 0.02, { name: 'Quay lamps' }), ring(lamp(0.66), R1 + 0.05, -26.4, 23.6, 6, Y1 + 0.24, { name: 'Middle lamps' }), ring(lamp(0.66), R2 + 0.05, -15.8, 14.5, 4, Y2 + 0.24, { name: 'Upper lamps' }),
  // their reflections, long streaks toward the viewer
  ring([[0.15, 6.6], [0.115, 7.2], [0.08, 8], [0.045, 9]].map(([r, l], i) => pool(r, ['#4e2a1a', '#5a301c', '#6a3c22', '#8a5a34'][i], r3(0.01 + i * 0.003), { scale: [1, 1, l] })), RQ - 1.2, -33, 29, 9, 0, { name: 'Lamp reflections' })
]

export const lib = { D, r3, hash, noise, dusk, warm, mix, box, cyl, rod, glow, grp, plate, P, on, ring, arcPts, strip, loop, even, normals, grow, cliff, pane, pool, C, GLOW, AMBER, STONE, ROCK, MOSS, GRASS, FRAME, masonry, Y0, Y1, Y2, Y3, Y4, RQ, R1, R2, R3, BED, L0, LR }
const parts = [base, land, quay, flights, town, chapel, rockL, lighthouse, keeper, bridge, steps, lamps, more(lib)].flat(9).filter(Boolean)
let serial = 0
const clean = n => { n.name ||= `item ${++serial}`; for (const k of Object.keys(n)) if (n[k] === null || n[k] === undefined) delete n[k]; n.group?.forEach(clean); return n }
parts.forEach(clean)
export const count = (list => { let nodes = 0, copies = 0; const walk = (l, m) => { for (const n of l) { nodes++; const c = m * (n.repeat?.count || 1) * (n.around?.count || 1) * (n.mirror ? 2 : 1); n.group ? walk(n.group, c) : copies += c } }; walk(list, 1); return { nodes, copies } })(parts)
// Where one sets out on foot: the quay, the town in front.
export const walk = { person: 0.34, from: [-3.66, 0.6, 7.37], look: [-4.78, 0.9, 4.59], not: ['Trawler Marie', 'Trawler Rosa'] }
export default { title: 'Harbour town at dusk', mode: 'showpiece', view: { yaw: 14, pitch: 22, turn: 'sway' }, detail: 'high', parts }
