// cabin-kit.mjs — what the cabin's files share: its leathers, metals and plastics, and the few ways its parts are made: skins
// through rows of points, cords, runs of stitches, rounded plates, and boards that face whoever sits before them.
// Millimetres here; parts leave in metres. Front +x, up +y, right +z.
const { PI, cos, sin, sign, abs, hypot, round, min, max } = Math

export const glows = (color, bright = 0) => ({ color, material: 'glow', lamp: { bright } })
export const STUFF = {
  hide: { color: '#7d4c2a', material: 'satin' }, dark: { color: '#1f1f21', material: 'satin' }, thread: { color: '#d09a58', material: 'matte' }, suede: { color: '#2b2b2d', material: 'matte' }, carpet: { color: '#3e3e43', material: 'matte' },
  black: { color: '#0e0f11', material: 'satin' }, soft: { color: '#17181b', material: 'plastic' }, graphite: { color: '#4a4d52', material: 'metal' }, metal: { color: '#9a9da2', material: 'brushed-metal' }, bright: { color: '#c3c6ca', material: 'steel' }, rubber: { color: '#121214', material: 'rubber' },
  belt: { color: '#8e1a14', material: 'matte' }, dial: { color: '#0a0c0f', material: 'satin' }, mirror: { color: '#5c6670', material: 'chrome' }, white: glows('#dfe8f0'), warm: glows('#ffd9a8'), needle: glows('#ff8a3c'), red: glows('#ff5a36')
}
const m = v => +(v / 1000).toFixed(5), meter = list => list.map(v => Array.isArray(v) ? meter(v) : m(v))
const sub = (a, b) => a.map((v, k) => v - b[k]), add = (a, b, t = 1) => a.map((v, k) => v + b[k] * t), len = a => hypot(...a) || 1, unit = a => { const l = len(a); return a.map(v => v / l) }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const mix = (a, b, t) => Array.isArray(a) ? a.map((v, k) => mix(v, b[k], t)) : a + (b - a) * t
/** Reads a table [[at, value], …], even between its entries. */
export const table = list => at => { const n = list.findIndex(([x]) => x >= at); if (n <= 0) return n ? list.at(-1)[1] : list[0][1]; const [a, u] = list[n - 1], [b, v] = list[n]; return mix(u, v, (at - a) / (b - a)) }

/** An open skin through sheets of rows. Its outer face is where a row's way crossed with the way to the next row points. */
export const skin = (name, look, ...sheets) => ({ name, shape: 'patch', sheets: meter(sheets), shell: 0.001, fine: 0.0006, ...look })
/** Closed bodies told as sheets, one part however many they are. */
export const body = (name, look, ...sheets) => ({ name, shape: 'patch', sheets: meter(sheets), fine: 0.0006, ...look })
/** A strip told by the rows of its outer face, made a closed body with a plain back `deep` behind it, [x, y, z]: it needs no wall. */
export const padding = (rows, deep = [0, 0, 0]) => hull(rows.map(row => [...row, add(row.at(-1), deep), add(row[0], deep), row[0]]))
/** The same sheets on the other side of the car. */
export const across = rows => rows.map(row => row.map(([x, y, z]) => [x, y, -z])).reverse()

/** A line of points made smooth and cut into even steps of about `step`. */
export function even (path, step, closed = false) {
  const n = path.length, at = i => closed ? path[(i + n) % n] : path[min(n - 1, max(0, i))], fine = []
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < 8; k++) { const t = k / 8, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; fine.push(b.map((v, j) => v + 0.5 * t * (c[j] - a[j] + t * (2 * a[j] - 5 * v + 4 * c[j] - d[j] + t * (3 * (v - c[j]) + d[j] - a[j]))))) }
  fine.push(closed ? path[0] : path.at(-1))
  const far = [0]; for (let i = 1; i < fine.length; i++) far.push(far[i - 1] + len(sub(fine[i], fine[i - 1])))
  const count = max(1, round(far.at(-1) / step)), out = []
  for (let k = 0, i = 1; k <= count; k++) { const s = far.at(-1) * k / count; while (i < far.length - 1 && far[i] < s) i++; out.push(mix(fine[i - 1], fine[i], far[i] === far[i - 1] ? 0 : (s - far[i - 1]) / (far[i] - far[i - 1]))) }
  return out
}
/** A round cord along a path; `flat` squeezes it across, `up` says which way is its height. */
export function cord (path, r, { n = 8, closed = false, up = [0, 1, 0], flat = 1 } = {}) {
  const count = path.length, thick = typeof r === 'function' ? r : () => r
  const rings = path.map((p, i) => {
    const t = unit(sub(path[closed ? (i + 1) % count : min(count - 1, i + 1)], path[closed ? (i - 1 + count) % count : max(0, i - 1)])), hint = abs(dot(t, up)) > 0.95 ? [t[1], t[2], t[0]] : up, u = unit(sub(hint, t.map(v => v * dot(hint, t)))), v = cross(t, u), R = thick(i / (count - 1))
    return Array.from({ length: n + 1 }, (_, k) => { const a = (k % n) / n * 2 * PI; return add(add(p, u, cos(a) * R), v, sin(a) * R * flat) })
  })
  return closed ? [...rings, rings[0]] : [rings[0].map(() => path[0]), ...rings, rings[0].map(() => path.at(-1))]
}
/** A run of single stitches along a path, each a small lens; `up`: out of the leather, one way or a way for a point. */
export function stitches (path, { pitch = 9.5, long = 6.5, wide = 1.1, high = 1.1, up = [0, 1, 0], closed = false } = {}) {
  const points = even(path, pitch, closed)
  return points.slice(0, -1).map((p, i) => {
    const t = unit(sub(points[i + 1], p)), mid = mix(p, points[i + 1], 0.5), hint = typeof up === 'function' ? up(mid) : up, u = unit(sub(hint, t.map(v => v * dot(hint, t)))), v = cross(t, u), a = add(mid, t, -long / 2), b = add(mid, t, long / 2)
    return [Array(4).fill(a), [0, 1, 2, 0].map(k => add(add(mid, u, [1, -0.4, -0.4][k] * high), v, [0, 1, -1][k] * wide)), Array(4).fill(b)]
  })
}
/** A closed body from rings, its ends drawn shut. */
export const hull = rings => [rings[0].map((_, i, all) => mid(all)), ...rings, rings.at(-1).map((_, i, all) => mid(all))]
const mid = ring => [0, 1, 2].map(k => ring.slice(1).reduce((sum, p) => sum + p[k], 0) / (ring.length - 1))
/** Points round an oval as square as `e` is small, [across, up]; the first point is told again at the end. */
export const oval = (w, h, e = 0.5, n = 20) => Array.from({ length: n + 1 }, (_, i) => { const a = (i % n) / n * 2 * PI, p = v => sign(v) * abs(v) ** e; return [p(cos(a)) * w, p(sin(a)) * h] })

/** A rectangle with round corners. */
export const plateOf = (w, h, r, n = 4) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([a, b], q) => Array.from({ length: n + 1 }, (_, i) => { const t = (q + i / n) * PI / 2; return [a * (w / 2 - r) + cos(t) * r, b * (h / 2 - r) + sin(t) * r] }))
/** Cut from an outline; its middle stands at `at`. */
export const plate = (name, look, outline, depth, at = [0, 0, 0], { bevel = 0, ...more } = {}) => ({ name, shape: 'extrude', outline: meter(outline), depth: m(depth), bevel: m(bevel), at: meter(at), ...(more.holes && { holes: meter(more.holes) }), ...look })
export const block = (name, look, [w, h, d], r, at, more) => plate(name, look, plateOf(w, h, r, r < 7 ? 2 : 4), d, at, { bevel: min(2, d / 4), ...more })
/** A thin line round an outline that lies flat. */
export const edge = (outline, z, r = 1.2) => cord(outline.map(([x, y]) => [x, y, z]), r, { closed: true, up: [0, 0, 1], n: 6 })
/** A turned body from its profile, [radius, along]; a profile that never reaches the middle is a ring and closes on itself. */
export function turnedPart (name, look, profile, at = [0, 0, 0], axis = 'z') {
  const whole = profile.some(([r]) => !r), way = whole ? [...(profile[0][0] ? [[0, profile[0][1]]] : []), ...profile, ...(profile.at(-1)[0] ? [[0, profile.at(-1)[1]]] : [])] : [...profile, profile[0]]
  const area = way.reduce((sum, [r, h], i) => { const [q, k] = way[(i + 1) % way.length]; return sum + r * k - q * h }, 0), n = max(...way.map(p => p[0])) < 8 ? 12 : max(...way.map(p => p[0])) < 40 ? 24 : 44, spun = (r, h, t) => ({ z: [r * cos(t), r * sin(t), h], x: [h, r * cos(t), r * sin(t)], y: [r * sin(t), h, r * cos(t)] })[axis]
  return body(name, look, (area < 0 ? way.reverse() : way).map(([r, h]) => Array.from({ length: n + 1 }, (_, i) => add(spun(r, h, (i % n) / n * 2 * PI), at))))
}

/** A board before whoever sits looking ahead: on it x runs to the right, y up and z out of it. `aside`: turned to the left, `back`: leant, in degrees (90: lying). */
export const board = (name, at, aside, back, group) => ({ name, at: meter(at), turn: [0, -90 - aside, 0], group: [{ name: `${name} board`, turn: [-back, 0, 0], group }] })
