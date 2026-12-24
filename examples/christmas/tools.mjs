// tools.mjs: what every part of the village is made with. Metres; up +y. Nothing here is drawn by itself.
import { packMesh } from '../../engine/renderer/sheets/figure3d/mesh-data.mjs'

export const { sin, cos, PI, min, max, abs, sqrt, hypot, floor, atan2, exp } = Math
export const D = PI / 180
export const r3 = v => Math.round(v * 1000) / 1000
export const mix = (a, b, t) => a + (b - a) * t
export const clamp = (v, a = 0, b = 1) => min(b, max(a, v))
export const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
/** The same number for the same i every time, 0 to 1. */
export const luck = (i, k = 0) => { const s = sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453; return s - floor(s) }
const corner = (x, y) => luck(x * 1.37 + y * 57.31, 3)
/** Smooth bumps, -1 to 1. */
export const bumps = (x, y) => { const i = floor(x), j = floor(y), u = ease(0, 1, x - i), v = ease(0, 1, y - j); return mix(mix(corner(i, j), corner(i + 1, j), u), mix(corner(i, j + 1), corner(i + 1, j + 1), u), v) * 2 - 1 }

export const box = (name, size, at, look, more) => ({ name, shape: 'box', size: size.map(r3), at: at.map(r3), wire: 'none', ...look, ...more })
export const rod = (name, axis, radius, height, at, look, more) => ({ name, shape: 'cylinder', axis, radius, height: r3(height), at: at.map(r3), wire: 'none', ...look, ...more })
export const tube = (name, path, radius, look, more) => ({ name, shape: 'tube', path: path.map(p => p.map(r3)), radius, wire: 'none', ...look, ...more })
export const between = (name, a, b, radius, look, more) => ({ name, shape: 'capsule', radius, between: [a.map(r3), b.map(r3)], wire: 'none', ...look, ...more })
/** Every name inside starts with this one's, so that no two in the village are the same. */
export const named = (first, parts) => parts.flat(9).filter(Boolean).map(p => ({ ...p, name: `${first} ${p.name}`, ...(p.group ? { group: named(first, p.group) } : {}) }))

export const SNOW = { material: 'lying-snow', wire: 'none' }
export const glow = color => ({ material: 'glow', color, wire: 'none' })
export const matte = color => ({ material: 'matte', color, wire: 'none' })

/** Sheets gathered into one part: add(rows) takes rows of points [x, y, z] and makes a skin over them, its outside where
 *  (next point in the row) x (next row) points. `pad`: rows at the start and the end that only shape the light on their neighbour (two skins that meet). */
export function skin () {
  const positions = [], normals = [], corners = []
  return {
    add (rows, { flip = false, closed = false, pad = [0, 0] } = {}) {
      const first = positions.length / 3, n = rows.length, m = rows[0].length, at = (j, i) => rows[clamp(j, 0, n - 1)][closed ? (i % (m - 1) + m - 1) % (m - 1) : clamp(i, 0, m - 1)]
      for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) {
        positions.push(...rows[j][i])
        const a = at(j, i + 1), b = at(j, i - 1), c = at(j + 1, i), d = at(j - 1, i), u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]
        const w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = (hypot(...w) || 1) * (flip ? -1 : 1)
        normals.push(w[0] / l, w[1] / l, w[2] / l)
        if (i < m - 1 && j < n - 1 - pad[1] && j >= pad[0]) { const k = first + j * m + i; corners.push(...(flip ? [k, k + m, k + 1, k + 1, k + m, k + m + 1] : [k, k + 1, k + m, k + 1, k + m + 1, k + m])) }
      }
      return this
    },
    /** A rod or a cone from a to b, `ra` and `rb` thick, open at its ends. */
    cone (a, b, ra, rb = 0, n = 7) {
      const w = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...w) || 1, d = w.map(v => v / l), q = abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
      let u = [q[1] * d[2] - q[2] * d[1], q[2] * d[0] - q[0] * d[2], q[0] * d[1] - q[1] * d[0]]; const k = hypot(...u); u = u.map(v => v / k)
      const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], first = positions.length / 3
      for (let e = 0; e < 2; e++) for (let i = 0; i <= n; i++) { const t = i / n * 2 * PI, r = e ? rb : ra, p = e ? b : a; for (let j = 0; j < 3; j++) { const o = u[j] * cos(t) + v[j] * sin(t); positions.push(p[j] + o * r); normals.push(o) } }
      for (let i = 0; i < n; i++) { const j = first + i, m = j + n + 1; corners.push(j, j + 1, m, j + 1, m + 1, m) }
      return this
    },
    /** A box: its middle, its half sizes and the way its x looks (degrees about y), leaning `roll` degrees. */
    block ([x, y, z], [w, h, d], turn = 0, roll = 0) {
      const c = cos(turn * D), s = sin(turn * D), cr = cos(roll * D), sr = sin(roll * D), put = ([a, b, e]) => { const A = a * cr - b * sr, B = a * sr + b * cr; return [A * c + e * s, B, e * c - A * s] }
      for (const [n, u, v] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]]) { const first = positions.length / 3, N = put(n); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = put([0, 1, 2].map(k => (n[k] + u[k] * a + v[k] * b) * [w, h, d][k])); positions.push(p[0] + x, p[1] + y, p[2] + z); normals.push(...N) } corners.push(first, first + 1, first + 2, first, first + 2, first + 3) }
      return this
    },
    ball ([x, y, z], r, n = 20) {
      return this.add(Array.from({ length: n / 2 + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => { const a = j / n * 2 * PI + 1e-3 * (j ? j === n / 2 ? -1 : 0 : 1), b = i / n * 2 * PI; return [x + sin(a) * cos(b) * r, y + cos(a) * r, z + sin(a) * sin(b) * r] })), { closed: true, flip: true })
    },
    part (name, look = SNOW, more) { return { name, shape: 'mesh', data: packMesh({ positions, normals, corners }), ...look, ...more } },
    get empty () { return !corners.length }
  }
}

/** Snow that lies on something: a soft pillow over a rectangle, thick in the middle and round at its edge. `place(u, v)`
 *  gives the point under it (u and v 0 to 1) and `up` the way it lies thick. */
export function pillow (into, place, { thick = 0.16, seed = 1, u: nu = 24, v: nv = 12, rough = 0.35, up = [0, 1, 0], flip, edge = 0.07, wide = 1, deep = 1 } = {}) {
  const steps = n => { const list = []; for (let i = 0; i <= n; i++) { const t = i / n; list.push(t) } return [0, 0.004, 0.015, ...list.slice(1, -1).map(t => mix(0.035, 0.965, t)), 0.985, 0.996, 1] }
  const us = steps(nu), vs = steps(nv)
  const side = (t, size) => { const d = min(t, 1 - t) * size / (edge * 2); return d >= 1 ? 1 : sqrt(1 - (1 - d) ** 2) }
  into.add(vs.map(v => us.map(u => {
    const p = place(u, v), h = thick * side(u, wide) * side(v, deep) * (1 + rough * bumps(u * wide * 1.6 + seed * 9, v * deep * 1.6 + seed * 5))
    return [p[0] + up[0] * h, p[1] + up[1] * h, p[2] + up[2] * h]
  })), { flip })
}

/** Small things in plain finishes: a finish that ages by the part (gold, iron, worn paint) is a drawing of its own for each
 *  piece, and two thousand of those are what makes a village slow. `keep`: the names that stay as written. */
const PLAIN = { gold: ['metal', '#d9a441'], brass: ['metal', '#b98a3c'], chrome: ['metal', '#dde2e8'], steel: ['metal', '#8b919a'], 'cast-iron': ['matte', '#1a1b20'], stone: ['matte', '#6d6f78'], wood: ['matte', '#6b4a30'], cloth: ['matte', '#8a6a50'] }
export const simple = (parts, keep = /^$/) => parts.map(p => {
  if (p.group) return { ...p, group: simple(p.group, keep) }
  if (keep.test(p.name)) return p
  const { wear, finish, ...rest } = p, to = PLAIN[p.material]
  return to ? { ...rest, material: to[0], color: p.color ?? to[1] } : p.material === 'satin' ? rest : p
})
