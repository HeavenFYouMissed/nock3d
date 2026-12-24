// Drawing helpers for the watch: signed-distance outlines, engraving, clean loops, a beat as a few swings.
export const TAU = Math.PI * 2, DEG = Math.PI / 180
export const hyp = Math.hypot
// ---------- signed distance shapes (plan view: x right, v up; world z = -v)
export const disc = (cx, cy, r) => (x, y) => hyp(x - cx, y - cy) - r
export const seg = (ax, ay, bx, by, r, r2 = r) => (x, y) => {
  const dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
  return hyp(x - ax - dx * k, y - ay - dy * k) - (r + (r2 - r) * k)
}
export const line = (pts, r) => union(...pts.slice(1).map((p, i) => seg(...pts[i], ...p, r)))
export const union = (...f) => (x, y) => { let m = Infinity; for (const g of f) { const d = g(x, y); if (d < m) m = d } return m }
export const inter = (...f) => (x, y) => { let m = -Infinity; for (const g of f) { const d = g(x, y); if (d > m) m = d } return m }
export const sub = (a, ...b) => (x, y) => { let m = a(x, y); for (const g of b) { const d = -g(x, y); if (d > m) m = d } return m }
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4 }
export const blend = (k, ...f) => (x, y) => f.reduce((m, g) => smin(m, g(x, y), k), 1e3)
export const carve = (k, a, ...b) => (x, y) => b.reduce((m, g) => -smin(-m, g(x, y), k), a(x, y))
export const grow = (f, d) => (x, y) => f(x, y) - d
export const half = (px, py, nx, ny) => (x, y) => (x - px) * nx + (y - py) * ny // outside where positive
// ring sector: radius r0..r1, angles a0..a1 (degrees)
export const sector = (cx, cy, r0, r1, a0, a1) => (x, y) => {
  const dx = x - cx, dy = y - cy, r = hyp(dx, dy); const m = (a0 + a1) / 2 * DEG, h = (a1 - a0) / 2 * DEG
  let a = Math.atan2(dy, dx) - m; a = Math.abs(((a + Math.PI) % TAU + TAU) % TAU - Math.PI)
  const side = a < h + Math.PI / 2 && h < Math.PI ? r * Math.sin(a - h) : r
  return Math.max(r - r1, r0 - r, a <= h ? -r * Math.sin(Math.min(h - a, Math.PI / 2)) : side)
}
// ---------- outline of f < 0 by marching squares, then simplified
export function contour (f, [x0, y0, x1, y1], g = 0.05, tol = 0.006) {
  const nx = Math.ceil((x1 - x0) / g), ny = Math.ceil((y1 - y0) / g)
  const val = new Float64Array((nx + 1) * (ny + 1)); const id = (i, j) => j * (nx + 1) + i
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) val[id(i, j)] = (i === 0 || j === 0 || i === nx || j === ny) ? 1 : f(x0 + i * g, y0 + j * g) || 1e-9
  const pts = new Map(), next = new Map()
  const cross = (i, j, h) => { // h: horizontal edge (i,j)-(i+1,j), else vertical
    const key = id(i, j) * 2 + (h ? 1 : 0)
    if (!pts.has(key)) { const a = val[id(i, j)], b = h ? val[id(i + 1, j)] : val[id(i, j + 1)]; const t = a / (a - b); pts.set(key, h ? [x0 + (i + t) * g, y0 + j * g] : [x0 + i * g, y0 + (j + t) * g]) }
    return key
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = val[id(i, j)] < 0, b = val[id(i + 1, j)] < 0, c = val[id(i + 1, j + 1)] < 0, d = val[id(i, j + 1)] < 0
    const code = a + 2 * b + 4 * c + 8 * d; if (code === 0 || code === 15) continue
    const B = () => cross(i, j, true), R = () => cross(i + 1, j, false), T = () => cross(i, j + 1, true), L = () => cross(i, j, false)
    const go = (p, q) => next.set(p, q) // inside kept on the left
    switch (code) { case 1: go(B(), L()); break; case 2: go(R(), B()); break; case 3: go(R(), L()); break; case 4: go(T(), R()); break
      case 5: go(B(), L()); go(T(), R()); break; case 6: go(T(), B()); break; case 7: go(T(), L()); break; case 8: go(L(), T()); break
      case 9: go(B(), T()); break; case 10: go(L(), T()); go(R(), B()); break; case 11: go(R(), T()); break; case 12: go(L(), R()); break
      case 13: go(B(), R()); break; case 14: go(L(), B()); break }
  }
  const loops = []
  while (next.size) { const start = next.keys().next().value; const loop = []; let k = start; while (next.has(k)) { loop.push(pts.get(k)); const n = next.get(k); next.delete(k); k = n } if (loop.length > 5) loops.push(simplify(loop, tol)) }
  return loops.filter(l => l.length > 2 && Math.abs(area(l)) > g * g * 2)
}
export const area = l => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2
function simplify (loop, tol) {
  const rdp = (a, b, out) => { const [ax, ay] = loop[a], [bx, by] = loop[b % loop.length]; let far = -1, best = tol
    const L = hyp(bx - ax, by - ay)
    for (let i = a + 1; i < b; i++) { const [x, y] = loop[i]; const d = L < 1e-9 ? hyp(x - ax, y - ay) : Math.abs((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / L; if (d > best) { best = d; far = i } }
    if (far < 0) { out.push(loop[a]); return } rdp(a, far, out); rdp(far, b, out) }
  const out = []; const m = loop.length >> 1; rdp(0, m, out); rdp(m, loop.length, out); return out
}
// ---------- loops → an extrude lying flat, its middle where the loops really are
export function flat (name, loops, y, depth, extra = {}) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity
  for (const l of loops) for (const [x, v] of l) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, v); d = Math.max(d, v) }
  const size = Math.max(c - a, d - b), k = Math.min(400, 9000 / size)
  const n = q => Math.round(q * k)
  const svg = loops.map(l => 'M' + l.map(([x, v]) => `${n(x)} ${n(-v)}`).join(' ') + 'Z').join('')
  if (svg.length > 8000) throw new Error(`${name}: svg ${svg.length}`)
  return { name, shape: 'extrude', axis: 'y', svg, size, depth, at: [(a + c) / 2, y, -(b + d) / 2], ...extra }
}
// ---------- letters: strokes on a 4 x 6 cell
// '~' a round stroke (its corners cut to a curve), '!' a heavy stem
const G = { A: '0,0 2,6|!2,6 4,0|.7,2 3.3,2|-.5,0 .5,0|3.4,0 4.6,0', B: '!.4,0 .4,6|~.4,6 2,6 3.7,6 3.7,3.2 2,3.2 .4,3.2|~.4,3.2 2.2,3.2 4.1,3.2 4.1,0 2.2,0 .4,0|-.3,0 .4,0|-.3,6 .4,6', D: '!.4,0 .4,6|~.4,6 1.4,6 4.2,6 4.2,0 1.4,0 .4,0|-.3,0 .4,0|-.3,6 .4,6',
  E: '!.4,0 .4,6|-.3,6 3.5,6 3.6,5|-.3,0 3.6,0 3.8,1.1|.4,3.1 2.6,3.1|2.6,2.6 2.6,3.6', C: '~3.7,4.6 3.5,6 2.1,6 .1,6 .1,3 .1,0 2.1,0 3.5,0 3.7,1.4', K: '!.4,0 .4,6|3.7,6 .6,2.6|!1.5,3.6 3.9,0|-.3,0 1.1,0|-.3,6 1.1,6|3,6 4.3,6|3.2,0 4.6,0', O: '~2,6 .2,6 .2,3 .2,0 2,0|~2,0 3.8,0 3.8,3 3.8,6 2,6', J: '~2.4,6 2.4,2 2.4,0 1.2,0 .1,0 .1,1.2|1.6,6 3.2,6', L: '!.4,0 .4,6|-.3,6 1.1,6|-.3,0 3.4,0 3.6,1.2', N: '.4,0 .4,6|!.4,6 3.8,0|3.8,0 3.8,6|-.3,0 1.1,0|3.1,6 4.5,6|-.3,6 .4,6',
  S: '~3.5,4.7 3.4,6 2,6 .3,6 .3,3.4 2,3.1 3.9,2.8 3.9,0 2,0 .3,0 .1,1.4', T: '!2,0 2,6|0,5 0,6 4,6 4,5|1.3,0 2.7,0', U: '!.4,6 .4,2|~.4,2 .4,0 2,0 3.6,0 3.6,2|3.6,2 3.6,6|-.3,6 1.1,6|2.9,6 4.3,6', W: '!0,6 1.3,0|1.3,0 2.6,5|!2.6,5 3.9,0|3.9,0 5.2,6|-.6,6 .6,6|4.6,6 5.8,6', 1: '!1.2,0 1.2,6|.3,4.9 1.2,6|.5,0 1.9,0', 3: '~.2,4.8 .4,6 1.9,6 3.6,6 3.6,3.2 1.9,3.2 1.4,3.2|~1.4,3.2 2,3.2 3.9,3.2 3.9,0 1.9,0 .3,0 .1,1.3', 7: '.1,5 0,6 4,6|!4,6 1.5,0' }
const chaikin = p => { for (let k = 0; k < 3; k++) p = [p[0], ...p.slice(1).flatMap((q, i) => [[p[i][0] * .75 + q[0] * .25, p[i][1] * .75 + q[1] * .25], [p[i][0] * .25 + q[0] * .75, p[i][1] * .25 + q[1] * .75]]), p[p.length - 1]]; return p }
const W = { J: 3.2, L: 3.6, W: 5.2, E: 3.7, 1: 2.4 }
// each letter's own loops at height h; place(s) → [x, v, angle] along the baseline
export function letters (text, h, weight, place) {
  const u = h / 6; let s = 0; const list = []
  for (const ch of text) { if (ch === ' ') { s += 3 * u; continue } list.push([ch, s]); s += ((W[ch] ?? 4) + 1.5) * u }
  const total = s - 1.5 * u
  return list.map(([ch, at]) => {
    const f = union(...G[ch].split('|').map(p => { const q = p.replace(/^[~!]/, '').split(' ').map(q => q.split(',').map(n => +n * u)); return line(p[0] === '~' ? chaikin(q) : q, p[0] === '!' ? weight * 1.9 : weight) }))
    const w = (W[ch] ?? 4) * u; const [px, pv, a] = place(at + w / 2 - total / 2); const c = Math.cos(a), z = Math.sin(a)
    return contour(f, [-1.2 * u - weight * 2, -weight * 3, w + u + weight * 3, h + weight * 3], h / 34, h / 260).map(l => l.map(([x, y]) => [px + (x - w / 2) * c - y * z, pv + (x - w / 2) * z + y * c]))
  })
}
export const straight = (x, v, a = 0) => s => [x + s * Math.cos(a), v + s * Math.sin(a), a]
export const onArc = (r, mid, top = true) => s => { const a = mid * DEG - (top ? 1 : -1) * s / r; return [r * Math.cos(a), r * Math.sin(a), a - (top ? 1 : -1) * Math.PI / 2] }
// ---------- a beat q(s) (radians; s: 0 to 1 over one period; it must be odd: q(-s) = -q(s)) as the few sine swings that
// make it, the largest first. Swings on one part add up, so any back-and-forth can be written this way.
export function swings (q, period, most = 8) {
  const N = 2000, list = []
  for (let k = 1; k <= 40; k++) { let b = 0; for (let i = 0; i < N; i++) { const s = (i + .5) / N; b += q(s) * Math.sin(k * TAU * s) * 2 / N } list.push([k, b / DEG]) }
  return list.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, most).filter(([, a]) => Math.abs(a) > .02).map(([k, angle]) => ({ type: 'swing', axis: 'y', angle: Math.round(angle * 1e4) / 1e4, period: period / k }))
}
export const J = (n, x) => { let s = 0; const N = 400; for (let i = 0; i < N; i++) { const t = Math.PI * (i + .5) / N; s += Math.cos(n * t - x * Math.sin(t)) } return s / N }

/** Letters and lines cut into metal: one flat dark inlay, in as many pieces as the engine's 8000-character path allows. */
export function engrave (name, groups, y, extra) { const out = []; let bag = [], size = 0
  const done = () => { if (bag.length) out.push(flat(`${name} ${out.length + 1}`, bag, y, .02, { bevel: 0, wire: 'none', ...extra })); bag = []; size = 0 }
  for (const loops of groups) { const n = loops.reduce((s, l) => s + l.length, 0) * 10.4; if (size + n > 7800) done(); bag.push(...loops); size += n }
  done(); return out }

/** A scroll: runs off at a heading and winds up tighter and tighter, thinning as it goes. */
export function scroll (x, y, heading, size, dir, w, wind = 2.1) { const p = [[x, y]]; let a = heading; const n = 60
  for (let i = 0; i < n; i++) { const k = i / n, step = size * 3.4 / n * (1 - .72 * k); a += dir * wind * TAU / n * (.28 + 1.45 * k); x += Math.cos(a) * step; y += Math.sin(a) * step; p.push([x, y]) }
  return union(...p.slice(1).map((q, i) => seg(...p[i], ...q, w * (1 - .55 * i / n))), disc(x, y, w * 1.5)) }
