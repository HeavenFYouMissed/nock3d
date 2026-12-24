// skin.mjs — one smooth surface through several sheets of points (`patch` with `sheets`): a car's body, a hull, a
// fuselage, anything that no single sheet of rows covers.
//
// Each sheet is rows of points, like a patch. Points at one place are one point, so sheets that share the points of a
// border are sewn together there, and a line that ends at the border runs on in the next sheet. Every line is a centripetal
// Catmull-Rom spline (it goes through its points and does not swing where they stand close together after wide gaps), and
// a face between four points is what such splines give across it. A line that turns sharper than `corner` degrees at a point
// has a corner there: an edge stays an edge. Where a surface ends its lines end as a patch's do.
//
// The numbers of points a face is drawn with follow how much it bends: a flat door costs two triangles, a wheel arch many.

export const CORNER = 50
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.sqrt(dot(a, a))
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const beyond = (a, b) => [2 * a[0] - b[0], 2 * a[1] - b[1], 2 * a[2] - b[2]]

/** The point at t (0 … 1) from b to c of the centripetal spline through a, b, c, d. */
export function splineAt (a, b, c, d, t) {
  if (t === 0) return b; if (t === 1) return c
  const away = (p, q) => Math.sqrt(len(sub(p, q)))
  let d0 = away(a, b), d1 = away(b, c), d2 = away(c, d)
  if (d1 < 1e-7) return b
  if (d0 < 1e-7) d0 = d1; if (d2 < 1e-7) d2 = d1
  const t2 = t * t, t3 = t2 * t, out = [0, 0, 0]
  for (let k = 0; k < 3; k++) {
    const m1 = ((b[k] - a[k]) / d0 - (c[k] - a[k]) / (d0 + d1) + (c[k] - b[k]) / d1) * d1, m2 = ((c[k] - b[k]) / d1 - (d[k] - b[k]) / (d1 + d2) + (d[k] - c[k]) / d2) * d1
    out[k] = b[k] + m1 * t + (-3 * b[k] + 3 * c[k] - 2 * m1 - m2) * t2 + (2 * b[k] - 2 * c[k] + m1 + m2) * t3
  }
  return out
}

/** The sheets as one net: points once each, faces of four, and for a side of a face the next point of its line. */
export function sewn (sheets, corner = CORNER) {
  let low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  for (const rows of sheets) for (const row of rows) for (const p of row) for (let k = 0; k < 3; k++) { low[k] = Math.min(low[k], p[k]); high[k] = Math.max(high[k], p[k]) }
  const span = Math.max(1e-9, ...sub(high, low)), one = span * 1e-5, seen = new Map(), points = [], faces = [], places = []
  // (Kept by columns: x and y as one number, less than 100,010 of each; most of the nine about a point are empty.)
  const [x0, y0] = low.map(v => Math.round(v / one) - 2)
  const number = p => {
    const x = Math.round(p[0] / one) - x0, y = Math.round(p[1] / one) - y0, z = Math.round(p[2] / one)
    for (let i = x - 1; i <= x + 1; i++) for (let j = y - 1; j <= y + 1; j++) {
      const column = seen.get(i * 100010 + j); if (!column) continue
      for (let k = z - 1; k <= z + 1; k++) { const n = column.get(k); if (n !== undefined && len(sub(points[n], p)) <= one) return n }
    }
    const own = x * 100010 + y; if (!seen.has(own)) seen.set(own, new Map())
    seen.get(own).set(z, points.length); points.push(p); return points.length - 1
  }
  for (const rows of sheets) {
    const wide = Math.min(...rows.map(row => row.length)), at = rows.map(row => row.slice(0, wide).map(number))
    for (let j = 0; j + 1 < at.length; j++) for (let i = 0; i + 1 < wide; i++) { faces.push([at[j][i], at[j][i + 1], at[j + 1][i + 1], at[j + 1][i]]); places.push([i / (wide - 1), j / (at.length - 1), (i + 1) / (wide - 1), (j + 1) / (at.length - 1)]) }
  }
  const key = (a, b) => a < b ? a * points.length + b : b * points.length + a, sides = new Map(), beside = points.map(() => new Set()), around = points.map(() => [])
  faces.forEach((face, n) => { for (let i = 0; i < 4; i++) { const a = face[i], b = face[(i + 1) % 4]; if (a === b) continue; const k = key(a, b); if (!sides.has(k)) sides.set(k, []); sides.get(k).push(n); beside[a].add(b); beside[b].add(a) } for (const v of new Set(face)) around[v].push(n) })
  const least = Math.cos(corner * Math.PI / 180), known = new Map()
  /** Where the line from a to b runs on to beyond b; -1 where it ends or has a corner. */
  const on = (a, b) => {
    const k = a * points.length + b; if (known.has(k)) return known.get(k)
    let next = -1
    if (a !== b) {
      const near = new Set(); for (const n of around[b]) if (faces[n].includes(a)) for (const v of faces[n]) near.add(v)
      const far = [...beside[b]].filter(v => !near.has(v))
      if (far.length === 1) { const u = sub(points[b], points[a]), w = sub(points[far[0]], points[b]); if (dot(u, w) > least * len(u) * len(w)) next = far[0] }
    }
    known.set(k, next); return next
  }
  return { points, faces, places, sides, key, on, span, closed: [...sides.values()].every(own => own.length === 2) }
}

const shut = new WeakMap() // sheets → { corner: whether they close all round }: asked for again and again, and they never change
export function closes (sheets, corner = CORNER) {
  if (!shut.has(sheets)) shut.set(sheets, {})
  return shut.get(sheets)[corner] ??= sewn(sheets, corner).closed
}

/** The surface as triangles: { position, normal, uv, index, closed }. `fine`: the most a drawn side may stand off the true line, as a share of the whole; never less than `least`, in the model's own measure. */
export function skinned (sheets, { corner = CORNER, fine = 2e-4, least: enough = 0, most = 8 } = {}) {
  const net = sewn(sheets, corner), { points: P, faces, places, sides, key, on, span } = net
  const ahead = (a, b) => { const n = on(a, b); return n < 0 ? beyond(P[b], P[a]) : P[n] } // the point after b on the line from a
  const curve = (a, b, t) => a < b ? splineAt(ahead(b, a), P[a], P[b], ahead(a, b), t) : splineAt(ahead(a, b), P[b], P[a], ahead(b, a), 1 - t)
  // Sides that lie opposite each other in a face get the same number of steps, all along the strip.
  const up = new Map(), root = k => { let r = k; while (up.get(r) !== r) r = up.get(r); while (up.get(k) !== r) { const n = up.get(k); up.set(k, r); k = n } return r }
  for (const k of sides.keys()) up.set(k, k)
  const side = (face, i) => { const a = face[i], b = face[(i + 1) % 4]; return a === b ? null : key(a, b) }
  for (const face of faces) for (const i of [0, 1]) { const a = side(face, i), b = side(face, i + 2); if (a !== null && b !== null) up.set(root(a), root(b)) }
  const steps = new Map()
  for (const k of sides.keys()) {
    const a = Math.floor(k / P.length), b = k % P.length; let off = 0
    for (const t of [0.25, 0.5, 0.75]) { const p = curve(a, b, t); off = Math.max(off, len(sub(p, P[a].map((v, i) => v + t * (P[b][i] - v))))) }
    const r = root(k); steps.set(r, Math.max(steps.get(r) ?? 1, Math.min(most, Math.ceil(Math.sqrt(off / Math.max(enough, fine * span))))))
  }
  const position = P.map(p => p), uv = [], corners = [], along = new Map()
  const onSide = (a, b, s, n) => {
    if (s === 0) return a
    if (s === n) return b
    if (a > b) { [a, b] = [b, a]; s = n - s }
    const id = (a * P.length + b) * (most + 1) + s
    let at = along.get(id)
    if (at === undefined) { at = position.length; position.push(curve(a, b, s / n)); along.set(id, at) }
    return at
  }
  faces.forEach((face, f) => {
    const [a, b, c, d] = face, n = steps.get(root(side(face, 0) ?? side(face, 2))), m = steps.get(root(side(face, 1) ?? side(face, 3)))
    // The 16 points about the face; the outer corners only matter inside it.
    const A = P[a], B = P[b], C = P[c], D = P[d], e = [ahead(d, a), ahead(c, b)], h = [ahead(a, d), ahead(b, c)], l = [ahead(b, a), ahead(c, d)], r = [ahead(a, b), ahead(d, c)]
    const outer = (p, q, o, na, nb) => { if (na >= 0 && nb >= 0) { const x = on(na, nb); if (x >= 0) return P[x] } return [0, 1, 2].map(k => p[k] + q[k] - o[k]) }
    const wide = [[outer(e[0], l[0], A, on(c, b), on(d, a)), e[0], e[1], outer(e[1], r[0], B, on(d, a), on(c, b))], [l[0], A, B, r[0]], [l[1], D, C, r[1]], [outer(h[0], l[1], D, on(b, c), on(a, d)), h[0], h[1], outer(h[1], r[1], C, on(a, d), on(b, c))]]
    const at = []
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      let v
      if (j === 0) v = onSide(a, b, i, n); else if (j === m) v = onSide(d, c, i, n); else if (i === 0) v = onSide(a, d, j, m); else if (i === n) v = onSide(b, c, j, m)
      else { v = position.length; position.push(splineAt(...wide.map(row => splineAt(...row, i / n)), j / m)) }
      const [u0, v0, u1, v1] = places[f]; uv[v] ??= [u0 + (u1 - u0) * i / n, v0 + (v1 - v0) * j / m]
      at.push(v)
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const p = at[j * (n + 1) + i], q = at[j * (n + 1) + i + 1], s = at[(j + 1) * (n + 1) + i + 1], t = at[(j + 1) * (n + 1) + i]
      if (p !== q && q !== s && p !== s) corners.push(p, q, s)
      if (p !== s && s !== t && p !== t) corners.push(p, s, t)
    }
  })
  // Smooth over what is one bend, sharp at an edge: a point's faces that stand steeper to each other each keep their own light.
  const count = corners.length / 3, facing = [], meet = position.map(() => [])
  for (let f = 0; f < count; f++) { const [a, b, c] = corners.slice(3 * f, 3 * f + 3); facing.push(cross(sub(position[b], position[a]), sub(position[c], position[a]))); meet[a].push(f); meet[b].push(f); meet[c].push(f) }
  const out = { position: [], normal: [], uv: [], index: [] }, least = Math.cos(Math.min(corner, 60) * Math.PI / 180), given = new Map()
  const units = facing.map(n => { const l = len(n) || 1; return n.map(v => v / l) })
  for (let i = 0; i < corners.length; i++) {
    const v = corners[i], f = Math.floor(i / 3), own = units[f]; let x = 0, y = 0, z = 0
    for (const g of meet[v]) if (g === f || dot(units[g], own) > least) { const way = facing[g]; x += way[0]; y += way[1]; z += way[2] }
    const l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l
    const id = ((v * 1001 + Math.round(x * 500) + 500) * 1001 + Math.round(y * 500) + 500) * 1001 + Math.round(z * 500) + 500 // the point, and its way to a five-hundredth
    let at = given.get(id); if (at === undefined) { at = out.position.length / 3; given.set(id, at); const p = position[v], t = uv[v]; out.position.push(p[0], p[1], p[2]); out.normal.push(x, y, z); out.uv.push(t[0], t[1]) }
    out.index.push(at)
  }
  return { ...out, closed: net.closed }
}

/**
 * A surface cut along an outline, as a door is cut out of a car's side: `axis` is the way the cut goes, `outline` its
 * points in the two other coordinates ([x, y] for z, [x, z] for y, [z, y] for x), `keep` 'inside' or 'outside'; `side` 1 or
 * -1 cuts only what lies on that side of 0 along the axis, [low, high] only what lies between those. Triangles are halved near the line first, side by side the
 * same way, so no gap opens between neighbours; then those the line crosses are cut on it.
 */
export function trimmed ({ position, normal, uv, index, ...rest }, { axis, outline, keep = 'inside', side = 0 }) {
  const [U, V, W] = { z: [0, 1, 2], y: [0, 2, 1], x: [2, 1, 0] }[axis], P = position.slice(), N = normal.slice(), T = uv.slice()
  const spans = [0, 1].map(k => Math.max(...outline.map(p => p[k])) - Math.min(...outline.map(p => p[k]))), least = Math.max(...spans) / 60
  /** How far inside the outline (less than 0: outside) a point is. */
  const depth = (x, y) => {
    let best = Infinity, near = Infinity, inn = false
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [ax, ay] = outline[j], [bx, by] = outline[i], ux = bx - ax, uy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1)))
      const dx = x - ax - t * ux, dy = y - ay - t * uy; if (dx * dx + dy * dy < near) { best = Math.min(best, Math.hypot(dx, dy)); near = best * best * 1.000001 } // (a hair more: hypot has the last word)
      if ((ay > y) !== (by > y) && x < ux * (y - ay) / uy + ax) inn = !inn
    }
    return inn ? best : -best
  }
  const known = [], at = v => known[v] ??= depth(P[3 * v + U], P[3 * v + V]), beyond = w => Array.isArray(side) ? w < side[0] || w > side[1] : side && w * side < 0, out = v => beyond(P[3 * v + W])
  const mids = new Map()
  const between = (a, b, t) => { // the same point whichever way round, and whichever of the doubled corners it hangs on
    if (a > b) { [a, b] = [b, a]; t = 1 - t } const id = `${a},${b}`; if (mids.has(id)) return mids.get(id)
    const v = P.length / 3; for (let k = 0; k < 3; k++) { P.push(P[3 * a + k] + t * (P[3 * b + k] - P[3 * a + k])); N.push(N[3 * a + k] + t * (N[3 * b + k] - N[3 * a + k])) }
    const l = Math.hypot(N[3 * v], N[3 * v + 1], N[3 * v + 2]) || 1; for (let k = 0; k < 3; k++) N[3 * v + k] /= l
    for (let k = 0; k < 2; k++) T.push(T[2 * a + k] + t * (T[2 * b + k] - T[2 * a + k])); mids.set(id, v); return v
  }
  const long = (a, b) => { const x = P[3 * a] - P[3 * b], y = P[3 * a + 1] - P[3 * b + 1], z = P[3 * a + 2] - P[3 * b + 2]; return x * x + y * y + z * z < least * least * 0.999999 ? 0 : Math.hypot(x, y, z) } // (0: too short to halve)
  let faces = []; for (let i = 0; i < index.length; i += 3) faces.push(index.slice(i, i + 3))
  for (let round = 0; round < 12; round++) {
    let split = false; const next = [], near = (a, b) => { const l = long(a, b); return l > least && Math.min(Math.abs(at(a)), Math.abs(at(b))) < l && !(out(a) && out(b)) }
    for (const face of faces) {
      if (face.length > 3) { next.push(face); continue } // asked in an earlier round: its sides stay as they are
      const [a, b, c] = face, m = [[a, b], [b, c], [c, a]].map(([p, q]) => near(p, q) ? between(p, q, 0.5) : -1), n = m.filter(v => v >= 0).length; if (n) split = true
      if (!n) next.push([a, b, c, 0])
      else if (n === 3) next.push([a, m[0], m[2]], [m[0], b, m[1]], [m[2], m[1], c], [m[0], m[1], m[2]])
      else {
        const three = [a, b, c]
        const i = n === 1 ? m.findIndex(v => v >= 0) : (m.findIndex(v => v < 0) + 1) % 3
        const [p, q, r] = [three[i], three[(i + 1) % 3], three[(i + 2) % 3]]
        const x = m[i]
        const y = m[(i + 1) % 3]
        if (n === 1) next.push([p, x, r], [x, q, r]); else next.push([p, x, y], [x, q, y], [p, y, r])
      }
    }
    faces = next; if (!split) break
  }
  mids.clear()
  const sign = keep === 'inside' ? 1 : -1, corners = []
  for (const [first, second, third] of faces) {
    const three = [first, second, third]
    if (beyond(three.reduce((sum, v) => sum + P[3 * v + W], 0) / 3)) { if (sign < 0) corners.push(...three); continue }
    const d = three.map(v => (at(v) || 1e-9) * sign), up = d.filter(v => v > 0).length
    if (up === 3) corners.push(...three); if (up === 0 || up === 3) continue
    const i = d.findIndex(v => up === 1 ? v > 0 : v < 0), [a, b, c] = [three[i], three[(i + 1) % 3], three[(i + 2) % 3]], x = between(a, b, d[i] / (d[i] - d[(i + 1) % 3])), y = between(a, c, d[i] / (d[i] - d[(i + 2) % 3]))
    if (up === 1) corners.push(a, x, y); else corners.push(x, b, c, x, c, y)
  }
  const used = new Map(), result = { position: [], normal: [], uv: [], index: [] }
  for (const v of corners) { let n = used.get(v); if (n === undefined) { n = used.size; used.set(v, n); result.position.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]); result.normal.push(N[3 * v], N[3 * v + 1], N[3 * v + 2]); result.uv.push(T[2 * v], T[2 * v + 1]) } result.index.push(n) }
  return { ...rest, ...result, closed: false }
}
