// fit-shapes.mjs — the shape of ours that says a measured piece with the fewest numbers: a box where it is a box, a lathe
// where it is round, an outline where it is a plate, else a skin through those of its own lines that splines need.
import { apart } from './pieces.mjs'
import { chained, netOf, roundOf, section, thinned } from './measuring-sheet.mjs'
import { facesOf, lighter, sheetsOf } from './nets.mjs'

const sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a.reduce((sum, v, k) => sum + v * b[k], 0), len = a => Math.hypot(...a), unit = a => a.map(v => v / (len(a) || 1)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** Three axes at right angles as the turn (degrees, x then y then z, as in `turn`) that takes x, y, z to them. */
export function turnTo ([x, y, z]) {
  const D = 180 / Math.PI, b = Math.asin(Math.min(1, Math.max(-1, z[0])))
  return Math.abs(z[0]) < 0.999999 ? [Math.atan2(-z[1], z[2]) * D, b * D, Math.atan2(-y[0], x[0]) * D] : [Math.atan2(y[2], y[1]) * D, b * D, 0]
}
function facings ({ points, triangles }) {
  const found = []
  for (const [a, b, c] of triangles) { const n = cross(sub(points[b], points[a]), sub(points[c], points[a])), l = len(n); if (l < 1e-12) continue; const u = n.map(v => v / l), same = found.find(each => dot(each.n, u) > 0.9995); if (same) same.area += l; else found.push({ n: u, area: l }) }
  return found.sort((a, b) => b.area - a.area)
}

/** A box, its edges round or not → { size, at, turn, round } or null */
export function asBox (net, off) {
  const all = facings(net), first = all[0]?.n; if (!first) return null
  const other = all.find(({ n }) => Math.abs(dot(n, first)) < 0.02)?.n; if (!other) return null
  let axes = [first, unit(sub(other, first.map(v => v * dot(first, other))))]; axes.push(cross(...axes))
  // The axis nearest x goes first: small turns are easier to read.
  const order = []; for (let k = 0; k < 3; k++) { const n = [0, 1, 2].filter(i => !order.includes(i)).reduce((a, b) => Math.abs(axes[b][k]) > Math.abs(axes[a][k]) ? b : a); order.push(n) }
  axes = order.map((n, k) => axes[n][k] < 0 ? axes[n].map(v => -v) : axes[n]); if (dot(cross(axes[0], axes[1]), axes[2]) < 0) return null
  const range = axes.map(a => { const d = net.points.map(p => dot(p, a)); return [Math.min(...d), Math.max(...d)] }), size = range.map(([a, b]) => b - a), mid = range.map(([a, b]) => (a + b) / 2)
  if (Math.min(...size) < 2e-4) return null
  const local = net.points.map(p => axes.map((a, k) => Math.abs(dot(p, a) - mid[k])))
  let best = { off: Infinity }
  for (let i = 0; i <= 20; i++) {
    const round = Math.min(...size) / 2 * i / 20
    let worst = 0
    for (const p of local) {
      const q = p.map((v, k) => v - size[k] / 2 + round), d = len(q.map(v => Math.max(v, 0))) + Math.min(Math.max(...q), 0) - round
      worst = Math.max(worst, Math.abs(d))
    }
    if (worst < best.off) best = { off: worst, round }
  }
  // All eight corners have to be there: a wedge lies on a box's sides too.
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].every(c => local.some((_, i) => { const p = net.points[i]; return axes.every((a, k) => { const d = dot(p, a) - mid[k]; return (c >> k & 1 ? d : -d) > size[k] / 2 - best.round - 2 * off }) }))
  return best.off <= off && corners ? { size, at: [0, 1, 2].map(k => axes.reduce((sum, a, i) => sum + a[k] * mid[i], 0)), turn: turnTo(axes), round: best.round } : null
}

/** A flat plate → { outline, holes, depth, at, turn } or null */
export function asPlate (net, off, least) {
  for (const { n } of facings(net).slice(0, 4)) {
    const d = net.points.map(p => dot(p, n)), low = Math.min(...d), high = Math.max(...d)
    if (!d.every(v => v - low < off || high - v < off)) continue
    const x = unit(Math.abs(n[1]) > 0.9 ? [1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]] : cross([0, 1, 0], n)), y = cross(n, x), on = net.triangles.filter(t => t.every(v => high - d[v] < off)), uses = new Map()
    for (const t of on) for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], k = a < b ? `${a},${b}` : `${b},${a}`; uses.set(k, (uses.get(k) ?? 0) + 1) }
    const loops = chained([...uses].filter(([, c]) => c === 1).map(([k]) => k.split(',').map(Number))).filter(line => line[0] === line.at(-1) && line.length > 3).map(line => thinned(line.map(v => [dot(net.points[v], x), dot(net.points[v], y)]), off / 2).slice(0, -1))
    if (!loops.length) continue
    const area = loop => Math.abs(loop.reduce((sum, p, i) => { const q = loop[(i + 1) % loop.length]; return sum + p[0] * q[1] - q[0] * p[1] }, 0))
    loops.sort((a, b) => area(b) - area(a))
    const inside = (p, loop) => { let odd = false; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) { const [a, b] = [loop[i], loop[j]]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) odd = !odd } return odd }
    if (!loops.slice(1).every(loop => inside(loop[0], loops[0]))) continue
    // The far side has to be the same outline: a cup that opens wider at one end is no plate.
    const toLoop = p => Math.min(...loops.flatMap(loop => loop.map((a, i) => { const u = sub(loop[(i + 1) % loop.length], a), t = Math.min(1, Math.max(0, dot(sub(p, a), u) / (dot(u, u) || 1))); return Math.hypot(...p.map((v, k) => v - a[k] - t * u[k])) })))
    if (high - low > off && !net.points.every((p, v) => high - d[v] < off || toLoop([dot(p, x), dot(p, y)]) < 2 * off || net.triangles.every(t => !t.includes(v) || t.every(w => d[w] - low < off)))) continue
    const depth = Math.max(high - low, least), mid = [0, 1].map(k => (Math.min(...loops[0].map(p => p[k])) + Math.max(...loops[0].map(p => p[k]))) / 2), up = high - depth / 2
    return { outline: loops[0].map(p => sub(p, mid)), holes: loops.slice(1).map(loop => loop.map(p => sub(p, mid))), depth, at: [0, 1, 2].map(k => x[k] * mid[0] + y[k] * mid[1] + n[k] * up), turn: turnTo([x, y, n]) }
  }
  return null
}

/** A plate with its edges broken or rounded → the same, with `bevel` */
export function asBevelled (net, off) {
  for (const { n } of facings(net).slice(0, 3)) {
    const x = unit(Math.abs(n[1]) > 0.9 ? [1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]] : cross([0, 1, 0], n))
    const y = cross(n, x)
    const local = net.points.map(p => [dot(p, x), dot(p, y), dot(p, n)])
    const low = Math.min(...local.map(p => p[2]))
    const high = Math.max(...local.map(p => p[2]))
    const half = (high - low) / 2
    const mid = (low + high) / 2
    if (half < 5e-4) continue
    const cut = section({ points: local, triangles: net.triangles }, 'z', mid + half * 0.01, off / 2); if (cut.length !== 1 || !cut[0].closed) continue
    const outline = cut[0].points.slice(0, -1)
    const from = ([px, py]) => {
      let best = Infinity
      for (let i = 0; i < outline.length; i++) {
        const a = outline[i], b = outline[(i + 1) % outline.length], u = sub(b, a), t = Math.min(1, Math.max(0, ((px - a[0]) * u[0] + (py - a[1]) * u[1]) / (dot(u, u) || 1)))
        best = Math.min(best, Math.hypot(px - a[0] - t * u[0], py - a[1] - t * u[1]))
      }
      return best
    }
    const caps = local.filter(p => half - Math.abs(p[2] - mid) < off / 4).map(from); if (!caps.length) continue
    const bevel = Math.min(...caps); if (bevel > half * 0.5) continue
    if (!local.every(p => { const inn = from(p), down = half - Math.abs(p[2] - mid); return inn < off || down < off || Math.abs(inn + down - bevel) < Math.min(bevel * 0.5, off) + off })) continue
    // Cut nearer its ends it must show the same outline, less what the bevel takes there: else it narrows.
    const same = [-0.97, -0.5, 0.5, 0.97].every(k => {
      const down = half * (1 - Math.abs(k)), less = Math.max(0, bevel - down)
      return section({ points: local, triangles: net.triangles }, 'z', mid + half * k, off / 2).every(line => line.points.every(p => Math.abs(from(p) - less) < Math.min(bevel * 0.3, off) + off))
    })
    if (!same) continue
    const c = [0, 1].map(k => (Math.min(...outline.map(p => p[k])) + Math.max(...outline.map(p => p[k]))) / 2)
    return { outline: outline.map(p => sub(p, c)), holes: [], depth: 2 * half, bevel, at: [0, 1, 2].map(k => x[k] * c[0] + y[k] * c[1] + n[k] * mid), turn: turnTo([x, y, n]) }
  }
  return null
}
/** Six flat sides at any angle, the edges between them broken or rounded → its eight corners as sheets, or null */
export function asBlock (net, off) {
  const six = facings(net).slice(0, 6); if (six.length < 6) return null
  const left = [...six], pairs = []
  while (left.length) { const a = left.shift(), i = left.reduce((best, b, i) => dot(a.n, b.n) < dot(a.n, left[best].n) ? i : best, 0), [b] = left.splice(i, 1); if (dot(a.n, b.n) > -0.5) return null; pairs.push([a.n, b.n]) }
  const far = n => Math.max(...net.points.map(p => dot(p, n))), corner = (a, b, c) => { const [p, q, r] = [cross(b, c), cross(c, a), cross(a, b)], det = dot(a, p); return Math.abs(det) < 0.1 ? null : [0, 1, 2].map(k => (far(a) * p[k] + far(b) * q[k] + far(c) * r[k]) / det) }
  if (dot(cross(pairs[0][0], pairs[1][0]), pairs[2][0]) < 0) pairs[2].reverse()
  const [[a, A], [b, B], [c, C]] = pairs, eight = [[A, B, C], [a, B, C], [a, b, C], [A, b, C], [A, B, c], [a, B, c], [a, b, c], [A, b, c]].map(n => corner(...n)); if (eight.includes(null)) return null
  if (!net.points.every(p => Math.min(...six.map(({ n }) => far(n) - dot(p, n))) < off)) return null
  const [p0, p1, p2, p3, q0, q1, q2, q3] = eight
  return [[[p0, p1, p2, p3, p0], [q0, q1, q2, q3, q0]].reverse().map(row => [...row]).reverse(), [[p0, p3], [p1, p2]], [[q0, q1], [q3, q2]]]
}

/** The number of each point's mirror image across z = 0. */
export function twinsOf (points) {
  const cell = 5e-4, found = new Map(), key = (...p) => p.map(v => Math.round(v / cell)).join()
  points.forEach((p, i) => found.set(key(...p), i))
  return v => { const [x, y, z] = points[v]; for (const a of [0, cell, -cell]) for (const b of [0, cell, -cell]) for (const c of [0, cell, -cell]) { const n = found.get(key(x + a, y + b, -z + c)); if (n !== undefined) return n } }
}
const near = (p, q, off) => Math.abs(p[0] - q[0]) < off && Math.abs(p[1] - q[1]) < off && Math.abs(p[2] + q[2]) < off
/** Sheets that lie the same on both sides told by one side → { whole: rows up to the middle, both: one of two, as: the rest } */
export function halved (sheets, off = 1e-3) {
  const out = { whole: [], both: [], as: [] }, gone = new Set(), across = rows => rows[0].length % 2 && rows.every(row => row.every((p, i) => near(p, row[row.length - 1 - i], off)))
  const turned = rows => rows[0].map((_, i) => rows.map(row => row[i])).reverse()
  sheets.forEach((rows, n) => {
    if (gone.has(n)) return
    for (const own of [rows, turned(rows)]) if (across(own)) return void out.whole.push(own.map(row => row.slice(0, (row.length + 1) / 2)))
    const all = rows.flat(), twin = sheets.findIndex((other, m) => m > n && !gone.has(m) && other.flat().length === all.length && all.every(p => other.some(row => row.some(q => near(p, q, off)))))
    if (twin > 0) { gone.add(twin); out.both.push(rows) } else out.as.push(rows)
  })
  return out
}

/** A piece (apart) → [{ shape, material, …numbers }], one for each finish it has. `off`: how far it may be from the measure. */
export function shapesOf (piece, off, { least = 4e-4 } = {}) {
  const net = netOf(piece), material = piece.of[0].material, single = piece.of.every(each => each.material === material), middle = piece.high.map((v, k) => (v + piece.low[k]) / 2)
  if (single) {
    const box = net.points.length >= 8 && asBox(net, off); if (box) return [{ shape: 'box', material, ...box }]
    const round = roundOf(net, middle); if (round && round.profile.length === 1) return [{ shape: 'lathe', material, at: middle, axis: round.axis, profile: thinned(round.profile[0], off / 3), closed: round.profile[0][0].join() === round.profile[0].at(-1).join() }]
    if (net.points.length !== 4) { const plate = asPlate(net, Math.min(off, 3e-4), least); if (plate) return [{ shape: 'extrude', material, ...plate }] }
    if (net.points.length > 24) {
      const plate = asBevelled(net, off); if (plate) return [{ shape: 'extrude', material, ...plate }]
      const block = asBlock(net, off * 1.5); if (block) return [{ shape: 'patch', material, sheets: block }]
    }
  }
  const faces = facesOf(piece), { sheets, of, rest } = sheetsOf(faces), twin = twinsOf(faces.points), same = faces.points.every((_, v) => twin(v) !== undefined)
  const light = lighter(faces, sheets, off, { fixed: new Set(rest.flat()), ...(same ? { twin } : {}) })
  for (const face of rest) { const [a, b, c, d = c] = face.map(v => faces.points[v]); light.push([[a, b], [d, c]]); of.push(faces.of[faces.faces.indexOf(face)]) }
  return [...new Set(of)].map(own => ({ shape: 'patch', material: own, sheets: light.filter((_, n) => of[n] === own) }))
}
export { apart }
