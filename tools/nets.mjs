// nets.mjs — the lines a surface was drawn with. Most shapes made by hand or by a program are sheets of four-sided faces,
// row by row. Found again, a sheet is told by its rows of points, and mostly by few of them: a spline through a dozen
// rows holds what a file spells out in thousands of triangles.
import { splineAt } from '../engine/renderer/sheets/figure3d/skin.mjs'
import { samePoints } from './pieces.mjs'

/** Triangles that lie in the file as halves of one four-sided face, joined → { points, faces: [[a, b, c, d] or [a, b, c]], of: each face's material } */
export function facesOf (piece) {
  const same = samePoints(), points = [], faces = [], of = [], uses = []
  const read = piece.of.map(({ positions, corners }) => {
    const at = Array.from({ length: positions.length / 3 }, (_, i) => { const p = positions.slice(3 * i, 3 * i + 3), n = same(...p); points[n] ??= p; return n })
    return corners.map(i => { uses[at[i]] = (uses[at[i]] ?? 0) + 1; return at[i] })
  })
  // Where many triangles meet in one point (the middle of a disc, the tip of a dome) each stays by itself: [middle, middle, b, c].
  const pole = v => uses[v] > 8
  read.forEach((c, n) => {
    const from = faces.length
    for (let t = 0; t < c.length;) {
      const one = c.slice(t, t + 3), two = c.slice(t + 3, t + 6), shared = one.filter(v => two.includes(v)), tip = one.findIndex(pole)
      if (tip >= 0 && !(two.length === 3 && shared.length === 2 && !shared.includes(one[tip]))) { faces.push([one[tip], one[tip], one[(tip + 1) % 3], one[(tip + 2) % 3]]); t += 3; continue }
      if (two.length === 3 && shared.length === 2 && new Set(one).size === 3 && new Set(two).size === 3) {
        const alone = one.findIndex(v => !shared.includes(v)), other = two.find(v => !shared.includes(v))
        faces.push([one[alone], one[(alone + 1) % 3], other, one[(alone + 2) % 3]]); t += 6
      } else { if (new Set(one).size === 3) faces.push(one); t += 3 }
    }
    // Triangles left alone that share a side make a face as well.
    const alone = new Map()
    for (let i = from; i < faces.length; i++) if (faces[i].length === 3) for (let k = 0; k < 3; k++) {
      const a = faces[i][k], b = faces[i][(k + 1) % 3], other = alone.get(`${b},${a}`)
      if (other === undefined || faces[other].length !== 3) { alone.set(`${a},${b}`, i); continue }
      const far = faces[other].find(v => v !== a && v !== b), own = faces[i][(k + 2) % 3]
      faces[other] = [own, a, far, b]; faces.splice(i, 1); i--; break
    }
    for (let i = from; i < faces.length; i++) of[i] = piece.of[n].material
  })
  return { points, faces, of }
}

/**
 * The surface as sheets of rows → { sheets: [[[n, …], …], …] (numbers of points), rest: faces that are in none }. Sheets
 * end where the lines of the net do not run on: at a rim, or where other than four faces meet.
 */
export function sheetsOf ({ points, faces, of }) {
  const sides = new Map(), key = (a, b) => a < b ? a * 1e6 + b : b * 1e6 + a, beside = points.map(() => new Set())
  faces.forEach((face, n) => face.forEach((a, i) => { const b = face[(i + 1) % face.length], k = key(a, b); if (!sides.has(k)) sides.set(k, []); sides.get(k).push(n); beside[a].add(b); beside[b].add(a) }))
  const four = n => faces[n].length === 4, at = points.map(() => []); faces.forEach((face, n) => face.forEach(v => at[v].push(n)))
  // A side of a face is a border where the net is irregular: walk straight on from every odd point and mark the way.
  const rim = k => { const own = sides.get(k); return own.length !== 2 || !own.every(four) || of?.[own[0]] !== of?.[own[1]] }
  const border = new Set([...sides.keys()].filter(rim)), onRim = points.map(() => false)
  for (const [k, own] of sides) if (own.length !== 2) { onRim[Math.floor(k / 1e6)] = true; onRim[k % 1e6] = true }
  const regular = v => at[v].every(four) && (onRim[v] ? beside[v].size === 3 || (beside[v].size === 2 && at[v].length === 1) : beside[v].size === 4)
  const ahead = (a, b) => { if (!regular(b) || onRim[b]) return null; const near = new Set(at[b].filter(n => faces[n].includes(a)).flatMap(n => faces[n])); return [...beside[b]].find(v => !near.has(v)) ?? null }
  points.forEach((_, v) => { if (!at[v].length || regular(v)) return; for (let b of beside[v]) { let a = v; for (let guard = 0; b != null && guard < 1e5; guard++) { const k = key(a, b); if (border.has(k) && guard) break; border.add(k); [a, b] = [b, ahead(a, b)] } } })
  // Within the borders every patch of faces is a grid. Fill each from one face, step by step; where the fill meets itself
  // the surface runs round: it is cut open there along a line, and filled again.
  const done = new Uint8Array(faces.length), out = [], made = [], rest = [], WAY = [[0, -1], [1, 0], [0, 1], [-1, 0]]
  faces.forEach((face, n) => { if (!four(n)) { done[n] = 1; rest.push(face) } })
  const cutAlong = (a, b) => { for (let [p, q] of [[a, b], [b, a]]) for (let guard = 0; q != null && guard < 1e5; guard++) { const k = key(p, q); if (border.has(k) && guard) break; border.add(k); [p, q] = [q, ahead(p, q)] } }
  const fill = first => {
    const place = new Map([[first, [0, 0]]]), turn = new Map([[first, 0]]), todo = [first]
    for (let q = 0; q < todo.length; q++) {
      const n = todo[q], f = faces[n], [i, j] = place.get(n), t = turn.get(n)
      for (let s = 0; s < 4; s++) {
        const a = f[(t + s) % 4], b = f[(t + s + 1) % 4], k = key(a, b)
        if (a === b || border.has(k)) continue
        const m = sides.get(k).find(x => x !== n); if (m === undefined || done[m]) continue
        // In the neighbour the same side is the opposite one, s + 2, run the other way (faces that turn alike).
        const g = faces[m], p = g.findIndex((v, i) => v === b && g[(i + 1) % 4] === a), to = [i + WAY[s][0], j + WAY[s][1]]
        if (p < 0) continue
        if (place.has(m)) { const at = place.get(m); if (at[0] !== to[0] || at[1] !== to[1]) return { side: [a, b] }; continue }
        turn.set(m, (p - (s + 2) + 8) % 4); place.set(m, to); todo.push(m)
      }
    }
    const all = [...place.values()], low = [0, 1].map(k => Math.min(...all.map(p => p[k]))), high = [0, 1].map(k => Math.max(...all.map(p => p[k]))), tall = high[1] - low[1] + 1, wide = high[0] - low[0] + 1
    const rows = Array.from({ length: tall + 1 }, () => new Array(wide + 1).fill(-1))
    let good = place.size === tall * wide
    for (const [n, [i, j]] of place) { const f = faces[n], t = turn.get(n), x = i - low[0], y = j - low[1]; [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([dx, dy], c) => { const v = f[(t + c) % 4]; if (rows[y + dy][x + dx] !== -1 && rows[y + dy][x + dx] !== v) good = false; rows[y + dy][x + dx] = v }) }
    return { own: [...place.keys()], rows: good ? rows : null }
  }
  faces.forEach((_, first) => {
    if (done[first]) return
    let got = fill(first)
    for (let guard = 0; got.side && guard < 40; guard++) { cutAlong(...got.side); got = fill(first) }
    if (!got.rows) { for (const n of got.own ?? [first]) { done[n] = 1; rest.push(faces[n]) } return }
    for (const n of got.own) done[n] = 1
    out.push(got.rows); made.push(of?.[first])
  })
  return { sheets: out, of: made, rest }
}

// ---- few points for many: which rows and columns a spline needs

const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], beyond = (a, b) => [2 * a[0] - b[0], 2 * a[1] - b[1], 2 * a[2] - b[2]]
const toStraight = (p, a, b) => { const u = minus(b, a), w = minus(p, a), ll = dot(u, u), t = ll ? Math.min(1, Math.max(0, dot(w, u) / ll)) : 0; return Math.hypot(w[0] - t * u[0], w[1] - t * u[1], w[2] - t * u[2]) }

/**
 * The same sheets with only those of their lines that splines need to stay within `off` of every point. A line that runs
 * on in the next sheet is kept or dropped in all of them, so they stay sewn. `twin(n)`: the number of a point's mirror
 * image; lines and their mirror images then go together. → sheets of points
 */
export function lighter ({ points }, sheets, off, { corner = 50, twin, fixed } = {}) {
  const up = new Map(), root = k => { while (up.get(k) !== k) k = up.get(k); return k }, join = (a, b) => up.set(root(a), root(b))
  const across = new Map(), held = new Set(), least = Math.cos(corner * Math.PI / 180)
  const meets = (v, id) => { if (!across.has(v)) across.set(v, id); else join(across.get(v), id) }
  sheets.forEach((rows, s) => { const tall = rows.length, wide = rows[0].length; for (let j = 0; j < tall; j++) up.set(`${s}r${j}`, `${s}r${j}`); for (let i = 0; i < wide; i++) up.set(`${s}c${i}`, `${s}c${i}`) })
  sheets.forEach((rows, s) => {
    const tall = rows.length, wide = rows[0].length
    for (let j = 1; j < tall - 1; j++) for (const i of [0, wide - 1]) meets(rows[j][i], `${s}r${j}`)
    for (let i = 1; i < wide - 1; i++) for (const j of [0, tall - 1]) meets(rows[j][i], `${s}c${i}`)
    for (const id of [`${s}r0`, `${s}r${tall - 1}`, `${s}c0`, `${s}c${wide - 1}`]) held.add(id)
  })
  // A corner of one sheet may lie along the side of another: the line there stays.
  sheets.forEach(rows => { for (const v of [rows[0][0], rows[0].at(-1), rows.at(-1)[0], rows.at(-1).at(-1)]) if (across.has(v)) held.add(across.get(v)) })
  if (fixed) sheets.forEach((rows, s) => rows.forEach((row, j) => row.forEach((v, i) => { if (fixed.has(v)) { held.add(`${s}r${j}`); held.add(`${s}c${i}`) } })))
  if (twin) {
    const whose = new Map(); sheets.forEach((rows, s) => rows.forEach((row, j) => row.forEach((v, i) => { if (!whose.has(v)) whose.set(v, []); whose.get(v).push([s, j, i]) })))
    sheets.forEach((rows, s) => { const lines = [...rows.map((row, j) => [`${s}r${j}`, row]), ...rows[0].map((_, i) => [`${s}c${i}`, rows.map(row => row[i])])]
      for (const [id, line] of lines) {
        const mid = line.length >> 1, a = twin(line[mid]), b = twin(line[mid ? mid - 1 : 1])
        if (a === undefined || b === undefined) continue
        for (const [t, j, i] of whose.get(a)) for (const [t2, j2, i2] of whose.get(b)) if (t === t2) {
          if (j === j2 && Math.abs(i - i2) === 1) join(id, `${t}r${j}`); else if (i === i2 && Math.abs(j - j2) === 1) join(id, `${t}c${i}`)
        }
      }
    })
  }
  const keep = new Set([...held].map(root))
  const lines = sheets.flatMap((rows, s) => [...rows.map(row => ({ at: row, ids: row.map((_, i) => root(`${s}c${i}`)) })), ...rows[0].map((_, i) => ({ at: rows.map(row => row[i]), ids: rows.map((_, j) => root(`${s}r${j}`)) }))]).map(line => ({ p: line.at.map(v => points[v]), ids: line.ids }))
  // The farthest that a dropped line's point lies from the spline through the kept ones.
  const measure = line => {
    const { p, ids } = line, own = ids.flatMap((id, i) => keep.has(id) ? [i] : []); line.worst = []
    const turns = k => { const a = p[own[k - 1]], b = p[own[k]], c = p[own[k + 1]], u = minus(b, a), w = minus(c, b); return dot(u, w) < least * Math.hypot(...u) * Math.hypot(...w) }
    for (let k = 0; k + 1 < own.length; k++) {
      if (own[k + 1] - own[k] < 2) continue
      const b = p[own[k]], c = p[own[k + 1]], a = k && !turns(k) ? p[own[k - 1]] : beyond(b, c), d = k + 2 < own.length && !turns(k + 1) ? p[own[k + 2]] : beyond(c, b), drawn = Array.from({ length: 9 }, (_, t) => splineAt(a, b, c, d, t / 8))
      for (let i = own[k] + 1; i < own[k + 1]; i++) { let best = Infinity; for (let t = 0; t < 8; t++) best = Math.min(best, toStraight(p[i], drawn[t], drawn[t + 1])); line.worst.push([ids[i], best]) }
    }
  }
  lines.forEach(measure)
  for (;;) {
    const worst = new Map(); for (const line of lines) for (const [id, d] of line.worst) if (d > (worst.get(id) ?? off)) worst.set(id, d)
    if (!worst.size) break
    // The worst first, and with it others nearly as bad that no line has near it.
    const [id] = [...worst].reduce((a, b) => b[1] > a[1] ? b : a); keep.add(id)
    for (const line of lines) if (line.ids.includes(id)) measure(line)
  }
  return sheets.map((rows, s) => rows.filter((_, j) => keep.has(root(`${s}r${j}`))).map(row => row.filter((_, i) => keep.has(root(`${s}c${i}`))).map(v => points[v])))
}
