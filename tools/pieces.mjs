// pieces.mjs — what a model made elsewhere is made of: triangles that share a corner hang together and are one piece.
// Two corners are the same when they lie within `near` of each other; a file writes a corner once for each of its normals.

/** Finds again a point it has seen: a grid of cells `near` wide, and the cells beside it. → (x, y, z) → its number */
export function samePoints (near = 5e-5) {
  const cells = new Map(), points = []
  const key = (i, j, k) => (i * 73856093) ^ (j * 19349663) ^ (k * 83492791)
  return (x, y, z) => {
    const i = Math.floor(x / near), j = Math.floor(y / near), k = Math.floor(z / near)
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      for (const n of cells.get(key(i + a, j + b, k + c)) ?? []) if (Math.hypot(points[3 * n] - x, points[3 * n + 1] - y, points[3 * n + 2] - z) <= near) return n
    }
    const n = points.length / 3, own = key(i, j, k)
    points.push(x, y, z)
    if (cells.has(own)) cells.get(own).push(n); else cells.set(own, [n])
    return n
  }
}

/** The triangles of a piece (numbers of its triangles) as a piece of its own, with only the points they use. */
export function some (piece, triangles) {
  const at = new Map(), out = { ...piece, positions: [], normals: [], corners: [] }
  for (const t of triangles) for (let c = 0; c < 3; c++) {
    const k = piece.corners[3 * t + c]
    if (!at.has(k)) { at.set(k, at.size); for (let i = 0; i < 3; i++) { out.positions.push(piece.positions[3 * k + i]); out.normals.push(piece.normals[3 * k + i]) } }
    out.corners.push(at.get(k))
  }
  return out
}

/**
 * `list`: pieces as readGlb gives them, [{ name, material, positions, normals, corners }]. What touches is one, whatever
 * its finish. → [{ triangles, low, high, of: [a piece for each finish] }], the largest first.
 */
export function apart (list, near) {
  const same = samePoints(near), over = []
  const top = n => { while (over[n] !== n) n = over[n] = over[over[n]]; return n }
  const known = list.map(({ positions }) => Array.from({ length: positions.length / 3 }, (_, i) => { const n = same(positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]); over[n] ??= n; return n }))
  list.forEach(({ corners }, p) => { for (let t = 0; t < corners.length; t += 3) { const a = top(known[p][corners[t]]); over[top(known[p][corners[t + 1]])] = a; over[top(known[p][corners[t + 2]])] = top(a) } })
  const found = new Map()
  list.forEach((piece, p) => {
    for (let t = 0; t < piece.corners.length / 3; t++) {
      const n = top(known[p][piece.corners[3 * t]])
      if (!found.has(n)) found.set(n, new Map())
      const mine = found.get(n)
      if (mine.has(p)) mine.get(p).push(t); else mine.set(p, [t])
    }
  })
  return [...found.values()].map(mine => {
    const of = [...mine].map(([p, triangles]) => some(list[p], triangles)), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
    for (const { positions } of of) for (let i = 0; i < positions.length; i++) { const k = i % 3; if (positions[i] < low[k]) low[k] = positions[i]; if (positions[i] > high[k]) high[k] = positions[i] }
    return { triangles: of.reduce((sum, each) => sum + each.corners.length / 3, 0), low, high, of }
  }).sort((a, b) => b.triangles - a.triangles)
}
