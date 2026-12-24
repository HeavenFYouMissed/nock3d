// gap.mjs — how far apart two sets of triangles are, or how deep one stands in the other.
import { Box3, Triangle, Vector3 } from 'three'

/** A tree of boxes over `flat` (nine numbers a triangle). */
function treeOf (flat) {
  const count = flat.length / 9, order = Uint32Array.from({ length: count }, (_, i) => i), middle = axis => i => flat[9 * i + axis] + flat[9 * i + 3 + axis] + flat[9 * i + 6 + axis]
  const make = (from, to) => {
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
    for (let k = from; k < to; k++) for (let j = 0; j < 9; j++) { const v = flat[9 * order[k] + j], a = j % 3; if (v < box[a]) box[a] = v; if (v > box[a + 3]) box[a + 3] = v }
    if (to - from <= 6) return { box, from, to }
    const wide = [0, 1, 2].map(a => box[a + 3] - box[a]), axis = wide.indexOf(Math.max(...wide)), at = middle(axis)
    order.subarray(from, to).sort((a, b) => at(a) - at(b))
    const half = (from + to) >> 1
    return { box, low: make(from, half), high: make(half, to) }
  }
  return { flat, order, top: make(0, count) }
}
const apart = (a, b) => Math.hypot(...[0, 1, 2].map(k => Math.max(0, a[k] - b[k + 3], b[k] - a[k + 3])))

const read = (flat, i, tri) => { tri.a.fromArray(flat, 9 * i); tri.b.fromArray(flat, 9 * i + 3); tri.c.fromArray(flat, 9 * i + 6); return tri }
const corners = ['a', 'b', 'c'], p = new Vector3(), q = new Vector3(), u = new Vector3(), v = new Vector3(), w = new Vector3()
/** The least distance between two straight pieces. */
function edges (a, b, c, d) {
  u.subVectors(b, a); v.subVectors(d, c); w.subVectors(a, c)
  const uu = u.dot(u), vv = v.dot(v), uv = u.dot(v), uw = u.dot(w), vw = v.dot(w), of = uu * vv - uv * uv
  let s = of > 1e-14 ? Math.min(1, Math.max(0, (uv * vw - vv * uw) / of)) : 0
  const t = vv ? Math.min(1, Math.max(0, (uv * s + vw) / vv)) : 0
  s = uu ? Math.min(1, Math.max(0, (uv * t - uw) / uu)) : 0
  return p.copy(a).addScaledVector(u, s).distanceTo(q.copy(c).addScaledVector(v, t))
}
const one = new Triangle(), two = new Triangle(), hit = new Vector3(), way = new Vector3(), n = new Vector3()
/** Where on its way from `a` to `b` a straight piece goes through `tri`, as a share of it; 0: it does not. */
function pierces (a, b, tri) {
  tri.getNormal(n)
  const da = n.dot(way.subVectors(a, tri.a)), db = n.dot(way.subVectors(b, tri.a))
  if (da * db >= 0) return 0
  const share = da / (da - db)
  return tri.containsPoint(hit.copy(a).lerp(b, share)) ? share : 0
}
function between (a, b) {
  let least = Infinity
  for (const k of corners) least = Math.min(least, b.closestPointToPoint(a[k], hit).distanceTo(a[k]), a.closestPointToPoint(b[k], hit).distanceTo(b[k]))
  for (let i = 0; i < 3; i++) {
    const from = a[corners[i]], to = a[corners[(i + 1) % 3]]
    if (pierces(from, to, b) || pierces(b[corners[i]], b[corners[(i + 1) % 3]], a)) return 0
    for (let j = 0; j < 3; j++) least = Math.min(least, edges(from, to, b[corners[j]], b[corners[(j + 1) % 3]]))
  }
  return least
}
const over = (box, x, z) => x >= box[0] && x <= box[3] && z >= box[2] && z <= box[5]
/** Whether a point is inside closed shapes, also ones that overlap: a line up from it leaves more of them than it enters. */
function inside (tree, at) {
  // A hair to the side, so that the line meets no edge.
  const x = at.x + 1.7e-6, z = at.z + 2.3e-6
  let times = 0
  const walk = node => {
    if (!over(node.box, x, z) || node.box[4] < at.y) return
    if (node.low) { walk(node.low); walk(node.high); return }
    for (let k = node.from; k < node.to; k++) {
      const o = 9 * tree.order[k], f = tree.flat
      const ax = f[o] - x, az = f[o + 2] - z, bx = f[o + 3] - x, bz = f[o + 5] - z, cx = f[o + 6] - x, cz = f[o + 8] - z
      const A = bx * cz - bz * cx, B = cx * az - cz * ax, C = ax * bz - az * bx, sum = A + B + C
      if (!((A >= 0 && B >= 0 && C >= 0) || (A <= 0 && B <= 0 && C <= 0)) || Math.abs(sum) < 1e-18) continue
      if ((A * f[o + 1] + B * f[o + 4] + C * f[o + 7]) / sum > at.y) times += sum > 0 ? 1 : -1
    }
  }
  walk(tree.top)
  return times !== 0
}
/** How far a point is from the skin. */
function toSkin (tree, at) {
  let best = Infinity
  const spot = [at.x, at.y, at.z, at.x, at.y, at.z]
  const walk = node => {
    if (apart(node.box, spot) >= best) return
    if (!node.low) { for (let k = node.from; k < node.to; k++) best = Math.min(best, read(tree.flat, tree.order[k], two).closestPointToPoint(at, hit).distanceTo(at)); return }
    const near = [node.low, node.high].sort((a, b) => apart(a.box, spot) - apart(b.box, spot))
    near.forEach(walk)
  }
  walk(tree.top)
  return best
}
const boxOf = flat => { const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < flat.length; i++) { const a = i % 3; if (flat[i] < box[a]) box[a] = flat[i]; if (flat[i] > box[a + 3]) box[a + 3] = flat[i] } return box }
/** Only the triangles nearer to `box` than `most`. */
function near (flat, box, most) {
  const out = [], own = new Array(6)
  for (let i = 0; i < flat.length; i += 9) {
    for (let a = 0; a < 3; a++) { const x = flat[i + a], y = flat[i + 3 + a], z = flat[i + 6 + a]; own[a] = Math.min(x, y, z); own[a + 3] = Math.max(x, y, z) }
    if (apart(own, box) <= most) for (let j = 0; j < 9; j++) out.push(flat[i + j])
  }
  return Float64Array.from(out)
}
/** Some distance between the two that is surely not less than the least: from the corner of `a` nearest to `box`. */
function atMost (a, b, box) {
  let least = Infinity, from = 0
  for (let i = 0; i < a.length; i += 3) { const d = apart([a[i], a[i + 1], a[i + 2], a[i], a[i + 1], a[i + 2]], box); if (d < least) { least = d; from = i } }
  let most = Infinity
  p.fromArray(a, from)
  for (let i = 0; i < b.length; i += 9) most = Math.min(most, read(b, i / 9, one).closestPointToPoint(p, hit).distanceTo(p))
  return most
}
/** How deep the corners of `of` stand in the closed shapes `flat`. */
function depth (of, flat, box) {
  let deepest = 0, tree
  const at = new Vector3(), edge = 1e-6
  for (let i = 0; i < of.length; i += 3) {
    at.fromArray(of, i)
    if (at.x < box[0] + edge || at.x > box[3] - edge || at.y < box[1] + edge || at.y > box[4] - edge || at.z < box[2] + edge || at.z > box[5] - edge) continue
    tree ??= treeOf(flat)
    if (inside(tree, at)) deepest = Math.max(deepest, toSkin(tree, at))
  }
  return deepest
}

/** The middle of every stretch that the sides of `of` run between two walls of `tree`: what goes right through has no corner inside. */
function stretches (of, tree) {
  const out = [], from = new Vector3(), to = new Vector3(), at = new Vector3()
  for (let i = 0; i < of.length; i += 9) for (let k = 0; k < 9; k += 3) {
    from.fromArray(of, i + k); to.fromArray(of, i + (k + 3) % 9)
    const box = [0, 1, 2].map(a => Math.min(from.getComponent(a), to.getComponent(a))).concat([0, 1, 2].map(a => Math.max(from.getComponent(a), to.getComponent(a)))), met = []
    const walk = node => {
      if (apart(node.box, box) > 0) return
      if (node.low) { walk(node.low); walk(node.high); return }
      for (let n = node.from; n < node.to; n++) { const share = pierces(from, to, read(tree.flat, tree.order[n], two)); if (share) met.push(share) }
    }
    walk(tree.top)
    if (met.length) [0, ...met.sort((a, b) => a - b), 1].forEach((share, n, all) => { if (n && share - all[n - 1] > 1e-9) out.push(...at.copy(from).lerp(to, (share + all[n - 1]) / 2)) })
  }
  return Float64Array.from(out)
}

/** The gap between two sets of triangles (nine numbers each): above 0 apart, below 0 how deep one is in the other. */
export function gapBetween (a, b) {
  if (!a.length || !b.length) return Infinity
  const boxA = boxOf(a), boxB = boxOf(b), most = Math.min(atMost(a, b, boxB), atMost(b, a, boxA)) + 1e-9
  const someA = near(a, boxB, most), someB = near(b, boxOf(someA), most), A = treeOf(someA), B = treeOf(someB)
  let best = most
  const walk = (x, y) => {
    if (best === 0 || apart(x.box, y.box) >= best) return
    if (!x.low && !y.low) {
      for (let i = x.from; i < x.to; i++) for (let j = y.from; j < y.to; j++) best = Math.min(best, between(read(someA, A.order[i], one), read(someB, B.order[j], two)))
      return
    }
    const size = box => box[3] - box[0] + box[4] - box[1] + box[5] - box[2]
    const pairs = !y.low || (x.low && size(x.box) > size(y.box)) ? [[x.low, y], [x.high, y]] : [[x, y.low], [x, y.high]]
    pairs.sort((s, t) => apart(s[0].box, s[1].box) - apart(t[0].box, t[1].box)).forEach(([s, t]) => walk(s, t))
  }
  walk(A.top, B.top)
  if (apart(boxA, boxB) > 0) return best
  // Skins that do not meet: either all of a piece is inside the other or none of it, so one corner of each tells.
  const whole = best < 1e-6, corner = flat => whole ? flat : Float64Array.from(flat.starts.flatMap(at => [flat[at], flat[at + 1], flat[at + 2]]))
  const deep = Math.max(depth(corner(a), b, boxB), depth(corner(b), a, boxA), ...(whole ? [depth(stretches(someA, B), b, boxB), depth(stretches(someB, A), a, boxA)] : []))
  return deep > 0 ? -deep : best
}

/** The triangles of these meshes as they stand now, nine numbers each. `skip(mesh)`: not this one. */
export function trianglesOf (solids, matrix, seen) {
  const out = [], starts = [], at = new Vector3(), box = new Box3()
  for (const solid of solids) {
    if (!seen(solid.parent)) continue
    const { index, attributes: { position } } = solid.geometry
    for (let i = 0; i < solid.count; i++) {
      solid.getMatrixAt(i, matrix); matrix.premultiply(solid.matrixWorld)
      if (box.copy(solid.geometry.boundingBox).applyMatrix4(matrix).getSize(at).length() < 1e-3) continue // hidden: shrunk to nothing
      starts.push(out.length)
      for (let j = 0; j < (index?.count ?? position.count); j += 3) {
        for (const k of [0, 1, 2]) one[corners[k]].fromBufferAttribute(position, index ? index.getX(j + k) : j + k).applyMatrix4(matrix)
        if (one.getArea() > 1e-14) out.push(...one.a, ...one.b, ...one.c) // none that is only a line
      }
    }
  }
  return Object.assign(Float64Array.from(out), { starts: starts.filter(start => start < out.length) })
}
