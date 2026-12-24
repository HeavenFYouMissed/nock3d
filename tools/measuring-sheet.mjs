// measuring-sheet.mjs — a shape made elsewhere, measured piece by piece, for whoever builds it again in shapes of our own:
// what each piece is made of, where it is and how big, which are the same mirrored, which are round, and cross sections as
// short lists of points.
import { apart, samePoints } from './pieces.mjs'

const AXES = 'xyz'
const r = (v, k = 1e4) => { const n = Math.round(v * k) / k; return n === 0 ? 0 : n }

/** A line of points with those left out that lie within `off` of the straight way between their neighbours. */
export function thinned (points, off) {
  if (points.length < 3) return points
  const keep = new Uint8Array(points.length); keep[0] = keep[points.length - 1] = 1
  const closed = Math.hypot(...points[0].map((v, k) => v - points.at(-1)[k])) < 1e-9
  const todo = []
  if (closed) { let far = 0, best = -1; points.forEach((p, i) => { const d = Math.hypot(...p.map((v, k) => v - points[0][k])); if (d > best) { best = d; far = i } }); keep[far] = 1; todo.push([0, far], [far, points.length - 1]) } else todo.push([0, points.length - 1])
  while (todo.length) {
    const [a, b] = todo.pop(), A = points[a], along = points[b].map((v, k) => v - A[k]), ll = along.reduce((sum, v) => sum + v * v, 0)
    let far = -1, best = off
    for (let i = a + 1; i < b; i++) { const w = points[i].map((v, k) => v - A[k]), t = ll ? Math.min(1, Math.max(0, w.reduce((sum, v, k) => sum + v * along[k], 0) / ll)) : 0, d = Math.hypot(...w.map((v, k) => v - t * along[k])); if (d > best) { best = d; far = i } }
    if (far > 0) { keep[far] = 1; todo.push([a, far], [far, b]) }
  }
  return points.filter((_, i) => keep[i])
}

/** Points numbered once, and triangles between them: { points: [[x, y, z]], triangles: [[a, b, c]] } */
export function netOf (piece) {
  const same = samePoints(), points = [], triangles = []
  for (const { positions, corners } of piece.of) {
    const at = Array.from({ length: positions.length / 3 }, (_, i) => { const p = positions.slice(3 * i, 3 * i + 3), n = same(...p); points[n] ??= p; return n })
    for (let i = 0; i < corners.length; i += 3) { const t = [at[corners[i]], at[corners[i + 1]], at[corners[i + 2]]]; if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) triangles.push(t) }
  }
  return { points, triangles }
}
/** Loose straight pieces [[key, key], …] joined end to end → [[key, …]]; one that closes ends with the key it began with. */
export function chained (pairs) {
  const beside = new Map(), out = []
  const add = (a, b) => { if (!beside.has(a)) beside.set(a, []); beside.get(a).push(b) }
  for (const [a, b] of pairs) if (a !== b) { add(a, b); add(b, a) }
  const take = (a, b) => { beside.get(a).splice(beside.get(a).indexOf(b), 1); beside.get(b).splice(beside.get(b).indexOf(a), 1) }
  const run = from => { const line = [from]; for (let at = from; beside.get(at).length;) { const next = beside.get(at)[0]; take(at, next); line.push(next); at = next } return line }
  for (const [key, list] of beside) if (list.length % 2) while (list.length) out.push(run(key))
  for (const [key, list] of beside) while (list.length) out.push(run(key))
  return out
}
/** Where a flat cut across `axis` at `at` meets the piece → [{ closed, points: [[the two other coordinates], …] }] */
export function section ({ points, triangles }, axis, at, off = 5e-4) {
  const k = AXES.indexOf(axis), others = [0, 1, 2].filter(i => i !== k), found = new Map(), pairs = []
  const side = n => points[n][k] >= at
  const cross = (a, b) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`
    if (!found.has(key)) { const t = (at - points[a][k]) / (points[b][k] - points[a][k]); found.set(key, others.map(i => points[a][i] + t * (points[b][i] - points[a][i]))) }
    return key
  }
  for (const [a, b, c] of triangles) { const cut = [[a, b], [b, c], [c, a]].filter(([p, q]) => side(p) !== side(q)); if (cut.length === 2) pairs.push(cut.map(([p, q]) => cross(p, q))) }
  // A closed line begins at its farthest corner, not somewhere along a side.
  const begun = line => {
    if (line[0] !== line.at(-1)) return line
    const p = line.slice(1)
    const [mx, my] = [0, 1].map(i => p.reduce((sum, key) => sum + found.get(key)[i], 0) / p.length)
    const far = p.map(key => Math.hypot(found.get(key)[0] - mx, found.get(key)[1] - my))
    const at = far.indexOf(Math.max(...far))
    return [...p.slice(at), ...p.slice(0, at + 1)]
  }
  return chained(pairs).map(line => ({ closed: line[0] === line.at(-1), points: thinned(begun(line).map(key => found.get(key)), off).map(p => p.map(v => r(v))) })).filter(line => line.points.length > 1)
}
/** The open edge of a piece, as lines of points; none where it is closed. */
export function rimOf ({ points, triangles }, off = 5e-4) {
  const uses = new Map()
  for (const t of triangles) for (let i = 0; i < 3; i++) { const [a, b] = [t[i], t[(i + 1) % 3]], key = a < b ? `${a},${b}` : `${b},${a}`; uses.set(key, (uses.get(key) ?? 0) + 1) }
  return chained([...uses].filter(([, n]) => n === 1).map(([key]) => key.split(',').map(Number))).map(line => thinned(line.map(n => points[n]), off).map(p => p.map(v => r(v))))
}
/** Whether it is round about an axis through its middle → { axis, profile: [[radius, along the axis], …] } or null */
export function roundOf ({ points, triangles }, middle) {
  if (points.length < 12) return null
  for (const axis of 'zxy') {
    const k = AXES.indexOf(axis), others = [0, 1, 2].filter(i => i !== k), rings = new Map(), of = []
    // A point belongs to the ring at its radius and height, or to one a hair's breadth from there.
    const cell = 4e-4
    points.forEach((p, n) => {
      const [a, b] = others.map(i => p[i] - middle[i]), radius = Math.hypot(a, b), h = p[k] - middle[k], at = [Math.round(radius / cell), Math.round(h / cell)]
      let key
      for (const x of [0, 1, -1]) for (const y of [0, 1, -1]) { const other = `${at[0] + x},${at[1] + y}`, ring = rings.get(other); if (key === undefined && ring && Math.hypot(ring.r / ring.n - radius, ring.h / ring.n - h) < cell / 2) key = other }
      key ??= at.join(); of[n] = key; const ring = rings.get(key) ?? { r: 0, h: 0, n: 0 }; ring.r += radius; ring.h += h; ring.n++; rings.set(key, ring)
    })
    if ([...rings.values()].some(ring => ring.n < 6 && ring.r / ring.n > 1e-3)) continue
    const links = new Set(), pairs = []
    for (const t of triangles) for (let i = 0; i < 3; i++) { const [a, b] = [of[t[i]], of[t[(i + 1) % 3]]].sort(); if (a !== b && !links.has(`${a}|${b}`)) { links.add(`${a}|${b}`); pairs.push([a, b]) } }
    return { axis, profile: chained(pairs).map(line => line.map(key => { const ring = rings.get(key); return [r(ring.r / ring.n), r(ring.h / ring.n)] })) }
  }
  return null
}

/**
 * `pieces`: as openGlb gives them. `every`: from one cross section to the next. `off`: how far a section's points may leave
 * the true line. → [{ piece, of: node names, finishes, triangles, size, middle, closed, mirrorOf?, round?, across, sections }]
 */
export function measuringSheet (pieces, finish, { every = 0.05, off = 5e-4, only } = {}) {
  const nodes = new Map()
  for (const piece of pieces) { if (!nodes.has(piece.name)) nodes.set(piece.name, []); nodes.get(piece.name).push(piece) }
  const list = [...nodes].flatMap(([node, own]) => apart(own).map(piece => ({ ...piece, node }))), rows = []
  list.forEach((piece, n) => {
    const { low, high, triangles } = piece, size = high.map((v, k) => v - low[k]), middle = high.map((v, k) => (v + low[k]) / 2)
    const finishes = {}
    for (const each of piece.of) { const name = finish(each.material) || 'plain'; finishes[name] = (finishes[name] ?? 0) + each.corners.length / 3 }
    const twin = rows.find(row => row.triangles === triangles && !row.mirrorOf && row.middle[2] * middle[2] < -1e-6 && row.size.every((v, k) => Math.abs(v - size[k]) < 1e-3) && [1, 1, -1].every((sign, k) => Math.abs(row.middle[k] - sign * middle[k]) < 1e-3))
    const row = { piece: n + 1, of: piece.node, finishes, triangles, size: size.map(v => r(v)), middle: middle.map(v => r(v)) }
    rows.push(row)
    if (twin) row.mirrorOf = twin.piece
    if (only ? only !== n + 1 : twin) return
    const net = netOf(piece), rim = rimOf(net, off), round = roundOf(net, middle)
    row.closed = !rim.length
    if (rim.length) row.rim = rim
    if (round) { row.round = round; return }
    // A plate is told by its outline: one cut through the middle of its thin side. All else is cut across its long side.
    const order = [0, 1, 2].sort((a, b) => size[a] - size[b]), plate = size[order[0]] < 0.2 * size[order[1]], k = plate ? order[0] : order[2]
    const count = plate ? 1 : Math.max(2, Math.min(200, Math.round(size[k] / every)))
    row.across = AXES[k]
    row.sections = Array.from({ length: count }, (_, i) => low[k] + (i + 0.5) / count * size[k]).map(at => ({ at: r(at), lines: section(net, AXES[k], at, off) }))
  })
  return rows
}

export function saySheet (rows, { full = false } = {}) {
  const list = v => v.map(n => n.toFixed(3)).join(' × '), points = v => v.map(p => `[${p.join(', ')}]`).join(' ')
  return rows.map(row => {
    const what = row.mirrorOf
      ? `the mirror image of piece ${row.mirrorOf}`
      : row.round
        ? `round about ${row.round.axis}: ${row.round.profile.map(points).join(' | ')}`
        : row.sections ? `${row.closed ? 'closed' : 'open'}, ${row.sections.length} cross section${row.sections.length === 1 ? '' : 's'} across ${row.across}` : ''
    const lines = full && row.sections ? row.sections.flatMap(({ at, lines }) => lines.map(line => `    ${row.across} = ${at}${line.closed ? ', closed' : ''}: ${points(line.points)}`)) : []
    return [`${String(row.piece).padStart(4)}  ${row.of}; ${Object.entries(row.finishes).map(([name, n]) => `${name} ${n}`).join(', ')}; ${row.triangles} triangles; ${list(row.size)} at (${row.middle.map(v => v.toFixed(3)).join(', ')}); ${what}`, ...lines].join('\n')
  }).join('\n')
}
