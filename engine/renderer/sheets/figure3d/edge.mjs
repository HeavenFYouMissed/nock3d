// edge.mjs — a strip along an edge of another part (a flap, a slat, a rudder, an aileron, a trim tab). Pure (no
// three.js).
//
//   { "name": "Flaps", "edge": { "of": "Right wing", "side": "back", "from": 0.15, "to": 0.6, "width": 0.22 } }
//
// The strip is made from the parent's own outline: the points of the edge between `from` and `to`, and the same points
// brought inward by `width`. So it follows a swept or tapered edge exactly, in the parent's frame (the same at and turn),
// and moves, turns and mirrors with it. It is worked out again every time the scene is checked (schema.mjs), so a later
// change of the strip's edge (droop: 30) or of the parent's outline moves it.
//
// Which edge: the sides are judged in the object's own frame after the parent's turn, the way settle.mjs names them:
//   back = the edge facing -x, front = +x (a run of edges facing that way within about 70 degrees is one edge);
//   root = the end of the part nearest the mirror plane (nearest the object's origin when it has no mirror), tip = the far end.
// The outline may be written in either winding.
import { LIMITS, plainCopy } from './schema.mjs'

const DEG = Math.PI / 180

export const EDGE_SIDES = Object.freeze(['back', 'front', 'tip', 'root'])
const WORDS = {
  back: ['back', 'rear', 'aft', 'trailing', 'behind', 'tail'],
  front: ['front', 'leading', 'fore', 'forward', 'nose'],
  tip: ['tip', 'outer', 'end'],
  root: ['root', 'inner', 'base']
}
/** A side written as a word → back | front | tip | root, or null. */
export function edgeSideWord (word) {
  const key = String(word ?? '').trim().toLowerCase().replace(/[^a-z]/g, '').replace(/edge$/, '')
  for (const [side, words] of Object.entries(WORDS)) if (words.includes(key)) return side
  return null
}

// ——— a little 3×3 and 2D math (row-major) ——————————————————————————————————————————————————————————————————————————————
const mul = (a, b) => [0, 1, 2].map(r => [0, 1, 2].map(c => a[r][0] * b[0][c] + a[r][1] * b[1][c] + a[r][2] * b[2][c]))
const apply = (m, v) => [0, 1, 2].map(r => m[r][0] * v[0] + m[r][1] * v[1] + m[r][2] * v[2])
const transpose = m => [0, 1, 2].map(r => [0, 1, 2].map(c => m[c][r]))
const IDENTITY = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
const rx = a => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]]
const ry = a => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]]
const rz = a => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]]
/** The matrix of a turn in degrees, x then y then z as the build reads it (three's 'XYZ': Rx · Ry · Rz). */
const turnMatrix = turn => (Array.isArray(turn) ? mul(mul(rx(turn[0] * DEG), ry(turn[1] * DEG)), rz(turn[2] * DEG)) : IDENTITY)
/** The turn in degrees (three's 'XYZ') of a rotation matrix. */
function turnOfMatrix (m) {
  const y = Math.asin(Math.max(-1, Math.min(1, m[0][2])))
  let x, z
  if (Math.abs(m[0][2]) < 0.9999999) { x = Math.atan2(-m[1][2], m[2][2]); z = Math.atan2(-m[0][1], m[0][0]) } else { x = Math.atan2(m[2][1], m[1][1]); z = 0 }
  return [x, y, z].map(a => Math.round(a / DEG * 1e5) / 1e5 + 0)
}
/** Rotation by `angle` (radians) about the unit axis `a`. */
function about (a, angle) {
  const [x, y, z] = a
  const c = Math.cos(angle); const s = Math.sin(angle); const t = 1 - c
  return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]]
}
const unit2 = v => { const l = Math.hypot(v[0], v[1]); return l > 1e-12 ? [v[0] / l, v[1] / l] : null }
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const finite = v => typeof v === 'number' && Number.isFinite(v)
const round4 = v => Math.round(v * 1e4) / 1e4 + 0

/** How close two names are, for "the nearest part is …": shared letters in order, then shared words. */
export function nearestName (want, candidates) {
  const slug = text => String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const words = slug(want).split(' ').filter(Boolean)
  let best = null
  for (const name of candidates) {
    const other = slug(name).split(' ').filter(Boolean)
    const shared = words.filter(w => other.includes(w) || other.some(o => o.startsWith(w) || w.startsWith(o))).length
    const score = shared / Math.max(1, Math.max(words.length, other.length))
    if (shared && (!best || score > best.score)) best = { name, score }
  }
  return best ? best.name : null
}

/** A box seen as a plate: its two larger sides are the outline, its thinnest the depth; P takes plate axes to box axes. */
function plateOfBox (size) {
  const order = [0, 1, 2].sort((a, b) => size[a] - size[b] || a - b)
  const w = order[0]
  const [u, v] = [order[1], order[2]].sort((a, b) => a - b)
  const col = i => [0, 1, 2].map(k => (k === i ? 1 : 0))
  let P = transpose([col(u), col(v), col(w)]) // columns u, v, w
  const det = P[0][0] * (P[1][1] * P[2][2] - P[1][2] * P[2][1]) - P[0][1] * (P[1][0] * P[2][2] - P[1][2] * P[2][0]) + P[0][2] * (P[1][0] * P[2][1] - P[1][1] * P[2][0])
  if (det < 0) P = transpose([col(u).map(n => -n), col(v), col(w)])
  const a = size[u] / 2; const b = size[v] / 2
  return { outline: [[-a, -b], [a, -b], [a, b], [-a, b]], depth: size[w], P }
}

/** The chain of outline points that is `side` of a flat parent (from the root end) with the parent's frame: { chain, followed, outline, depth, R, at, world, n } | { error }. */
export function chainOf (parent, side) {
  if (!EDGE_SIDES.includes(side)) return { error: `side: use one of ${EDGE_SIDES.join(', ')}` }
  let outline; let depth; let P = IDENTITY
  if (parent.shape === 'extrude' && Array.isArray(parent.outline) && parent.outline.length >= 3 && parent.outline.every(p => Array.isArray(p) && p.length === 2 && p.every(finite))) {
    outline = parent.outline
    depth = finite(parent.depth) && parent.depth > 0 ? parent.depth : 0.1
    if (parent.axis !== undefined && parent.axis !== 'z' && parent.axis !== '+z') return { error: 'of: the part has an axis of its own; write its turn instead, so the edge can be found' }
  } else if (parent.shape === 'box' && Array.isArray(parent.size) && parent.size.length === 3 && parent.size.every(n => finite(n) && n > 0)) {
    ({ outline, depth, P } = plateOfBox(parent.size))
  } else return { error: 'of: only a flat part with an outline (shape extrude) or a box has an edge to follow' }
  const mirrorAxis = parent.mirror
  const R = mul(turnMatrix(parent.turn), P) // plate axes → the object's frame
  const at = Array.isArray(parent.at) && parent.at.length === 3 && parent.at.every(finite) ? parent.at : [0, 0, 0]
  const to3 = p => apply(R, [p[0], p[1], 0])
  const world = p => { const q = to3(p); return [q[0] + at[0], q[1] + at[1], q[2] + at[2]] }
  // Winding: outward normals either way.
  const n = outline.length
  let area = 0
  for (let i = 0; i < n; i++) { const a = outline[i]; const b = outline[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1] }
  if (Math.abs(area) < 1e-12) return { error: 'of: the part\'s outline has no area' }
  const ccw = area > 0
  const edges = outline.map((a, i) => {
    const b = outline[(i + 1) % n]
    const d = unit2([b[0] - a[0], b[1] - a[1]])
    const out = d ? (ccw ? [d[1], -d[0]] : [-d[1], d[0]]) : [0, 0]
    const o3 = apply(R, [out[0], out[1], 0])
    return { i, a, b, length: dist2(a, b), out, o3 }
  }).filter(e => e.length > 1e-9)
  // How far a point is from the root: the mirror plane, else the object's origin.
  const k = typeof mirrorAxis === 'string' ? 'xyz'.indexOf(mirrorAxis) : -1
  const rootDistance = p => { const w = world(p); return k >= 0 ? Math.abs(w[k]) : Math.hypot(...w) }
  const facing = side === 'back' ? -1 : 1
  let chain = null // points of the edge, from the root end
  let followed = [] // the outline edges it is made of
  if (side === 'back' || side === 'front') {
    const near = e => facing * e.o3[0] > 0.35
    // The longest run of consecutive edges facing that way (the outline is closed, so a run may wrap).
    const flags = edges.map(near)
    const count = edges.length
    let best = null
    for (let s = 0; s < count; s++) {
      if (!flags[s] || flags[(s + count - 1) % count]) continue
      let len = 0; let run = []
      for (let j = s; flags[j % count] && run.length < count; j++) { run.push(edges[j % count]); len += edges[j % count].length }
      if (!best || len > best.len) best = { len, run }
    }
    if (!best && flags.every(Boolean)) best = { len: 1, run: edges }
    if (!best) return { error: `of: the part has no ${side} edge (no edge of its outline faces ${side === 'back' ? 'backward (-x)' : 'forward (+x)'} in the object's frame)` }
    chain = [best.run[0].a, ...best.run.map(e => e.b)]
    followed = best.run
    if (rootDistance(chain[0]) > rootDistance(chain.at(-1))) chain.reverse()
  } else {
    const across = edges.filter(e => Math.abs(e.o3[0]) < 0.7)
    if (!across.length) return { error: `of: the part has no ${side} edge to follow` }
    const pick = across.reduce((m, e) => {
      const mid = rootDistance([(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2])
      const score = side === 'tip' ? mid : -mid
      return !m || score > m.score + 1e-9 || (Math.abs(score - m.score) <= 1e-9 && e.length > m.e.length) ? { e, score } : m
    }, null).e
    chain = [pick.a, pick.b]
    followed = [pick]
    if (world(chain[0])[0] < world(chain[1])[0]) chain.reverse() // from the front (+x) to the back
  }
  return { chain, followed, outline, depth, R, at, world, n }
}

/**
 * The fields a strip needs, worked out from its `edge` and its parent part. `parent`: a part with shape extrude (outline,
 * depth) or box (size). → { fields: { shape, outline, depth, at, turn, mirror?, scale? } } | { error } (a plain sentence).
 */
export function deriveEdge (edge, parent) {
  const side = edge.side
  const found = chainOf(parent, side)
  if (found.error) return found
  const { chain, followed, outline, depth, R, at, n } = found
  const facing = side === 'back' ? -1 : 1
  // The part of the chain between from and to (by length).
  const lengths = []
  let total = 0
  for (let i = 1; i < chain.length; i++) { const l = dist2(chain[i - 1], chain[i]); lengths.push(l); total += l }
  const from = edge.from === undefined ? 0 : edge.from
  const upto = edge.to === undefined ? 1 : edge.to
  const pointAt = f => {
    let want = f * total
    for (let i = 0; i < lengths.length; i++) {
      if (want <= lengths[i] + 1e-12 || i === lengths.length - 1) { const t = lengths[i] > 0 ? Math.min(1, want / lengths[i]) : 0; return [chain[i][0] + (chain[i + 1][0] - chain[i][0]) * t, chain[i][1] + (chain[i + 1][1] - chain[i][1]) * t] }
      want -= lengths[i]
    }
    return chain.at(-1)
  }
  const cut = [pointAt(from)]
  let walked = 0
  for (let i = 0; i < lengths.length; i++) {
    walked += lengths[i]
    if (walked > from * total + 1e-9 && walked < upto * total - 1e-9) cut.push(chain[i + 1])
  }
  cut.push(pointAt(upto))
  if (cut.length < 2 || dist2(cut[0], cut.at(-1)) < 1e-9) return { error: 'from: the strip would be as short as a point; make to larger than from' }
  // Inward, the way the strip reaches: chordwise (along x of the object) for a back or front strip, else straight away
  // from the edge (the mean inward normal of the edges it follows).
  let inward = null
  if (side === 'back' || side === 'front') {
    const local = apply(transpose(R), [-facing, 0, 0])
    if (Math.hypot(local[0], local[1]) > 0.3) inward = unit2([local[0], local[1]])
  }
  if (!inward) {
    const sum = followed.reduce((s2, e) => [s2[0] - e.out[0] * e.length, s2[1] - e.out[1] * e.length], [0, 0])
    inward = unit2(sum)
    if (!inward) return { error: 'of: the edge has no inward direction' }
  }
  const inwardAt = () => inward
  // How far the part reaches inward from a point on its edge (its chord there).
  const reach = (p, d) => {
    let best = Infinity
    const eps = 1e-6
    const s = [p[0] + d[0] * eps, p[1] + d[1] * eps]
    for (let i = 0; i < n; i++) {
      const a = outline[i]; const b = outline[(i + 1) % n]
      const ex = b[0] - a[0]; const ey = b[1] - a[1]
      const den = d[0] * ey - d[1] * ex
      if (Math.abs(den) < 1e-12) continue
      const t = ((a[0] - s[0]) * ey - (a[1] - s[1]) * ex) / den
      const u = ((a[0] - s[0]) * d[1] - (a[1] - s[1]) * d[0]) / den
      if (t > 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 && t < best) best = t
    }
    return Number.isFinite(best) ? best + eps : null
  }
  const raise = finite(edge.raise) && edge.raise >= 0 ? edge.raise : Math.max(0.004, depth * 0.06)
  const outer = []
  const inner = []
  let guess = null
  cut.forEach(p => {
    const d = inwardAt()
    const chord = reach(p, d) ?? (guess ??= Math.max(...outline.map(q => dist2(q, p))))
    const wide = finite(edge.width) && edge.width > 0 ? Math.min(edge.width, chord * 0.95) : chord / 6
    outer.push([p[0] + d[0] * raise, p[1] + d[1] * raise]) // a hair inside the edge, so its end face does not fight the part's
    inner.push([p[0] + d[0] * wide, p[1] + d[1] * wide])
  })
  const flat = [...outer, ...inner.reverse()].map(p => [round4(p[0]), round4(p[1])])
  const fields = { shape: 'extrude', outline: flat, depth: round4(depth + 2 * raise) }
  // The place: the parent's, or, with a droop, the parent's turned about the strip's inner line (the hinge).
  const droop = finite(edge.droop) ? edge.droop : 0
  let rotation = R
  let origin = at
  if (Math.abs(droop) > 1e-9) {
    const h0 = inner.at(-1) // (inner was reversed: its last point is the first cut point)
    const h1 = inner[0]
    const axis2 = unit2([h1[0] - h0[0], h1[1] - h0[1]])
    if (!axis2) return { error: 'droop: the strip has no length to hinge along' }
    const a3 = [axis2[0], axis2[1], 0]
    const free = outer.reduce((s, p) => [s[0] + p[0] / outer.length, s[1] + p[1] / outer.length], [0, 0])
    // Which way is down: the free edge moves toward -y on a flat part, toward +z on an upright one.
    const probe = apply(R, apply(about(a3, DEG), [free[0] - h0[0], free[1] - h0[1], 0]))
    const base = apply(R, [free[0] - h0[0], free[1] - h0[1], 0])
    const normal = apply(R, [0, 0, 1])
    const moved = Math.abs(normal[1]) > 0.5 ? -(probe[1] - base[1]) : probe[2] - base[2]
    const sign = moved >= 0 ? 1 : -1
    const Rh = about(a3, sign * droop * DEG)
    // M = T(at) R T(h) Rh T(-h): rotation R·Rh, translation at + R (h - Rh h).
    const h = [h0[0], h0[1], 0]
    const shift = apply(R, [0, 1, 2].map(i => h[i] - apply(Rh, h)[i]))
    rotation = mul(R, Rh)
    origin = [at[0] + shift[0], at[1] + shift[1], at[2] + shift[2]]
  }
  fields.at = origin.map(round4)
  fields.turn = turnOfMatrix(rotation)
  if (parent.mirror !== undefined) fields.mirror = parent.mirror
  if (parent.scale !== undefined) {
    if (Math.abs(droop) > 1e-9) return { error: 'droop: the part is scaled, so a hinge cannot be worked out; leave its scale out' }
    fields.scale = parent.scale
  }
  return { fields }
}

// ——— a loose strip read as an edge strip ——————————————————————————————————————————————————————————————————————————————
//
// "Wing slats" and "Wing flaps" written as plain boxes with a place of their own stand beside a swept wing, not on its
// edges. Only the safe case is read; the rest is left as written and the agent is told.
// A box is read as a strip on a plate's front or back edge when ALL hold: it is long across the plate's span (z), thin the
// plate's way (y), at least 2.5 times as long as wide; its written turn is nothing or only a small hinge (at most 45
// degrees) about its long way; the plate is a flat horizontal extrude of the same list with the same mirror, and a good
// deal larger than the strip; the strip lies in the plate's thickness band or just under/over it; its centre is near
// the edge; and that edge reaches the strip's footprint and covers its whole span. Nothing about names.

const STRIP_NEAR = 0.3 // of the chord (the airliner: its slats are at 0.03 of it, its flaps at 0.2)

const isNodeish = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const sameMirror = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** The world z of a chain point. */
const worldAt = (found, p) => found.world(p)

/** x of the chain at world z `z` and the arc fraction (0 root … 1 far end) there, or null when z is off the chain. */
function crossAt (found, z) {
  const { chain } = found
  let total = 0
  const lengths = []
  for (let i = 1; i < chain.length; i++) { const l = dist2(chain[i - 1], chain[i]); lengths.push(l); total += l }
  if (!(total > 0)) return null
  let walked = 0
  for (let i = 0; i < lengths.length; i++) {
    const a = worldAt(found, chain[i]); const b = worldAt(found, chain[i + 1])
    const lo = Math.min(a[2], b[2]); const hi = Math.max(a[2], b[2])
    if (z >= lo - 1e-9 && z <= hi + 1e-9 && Math.abs(b[2] - a[2]) > 1e-9) {
      const t = (z - a[2]) / (b[2] - a[2])
      return { x: a[0] + (b[0] - a[0]) * t, fraction: (walked + lengths[i] * t) / total }
    }
    walked += lengths[i]
  }
  return null
}

/** The strip's reading as an edge strip on `plate`, or null. */
function stripOn (node, plate) {
  const size = node.size
  const by = [0, 1, 2].sort((a, b) => size[b] - size[a])
  const [iL, iM] = by
  const front = chainOf(plate, 'front'); const back = chainOf(plate, 'back')
  if (front.error || back.error) return null
  const normal = apply(front.R, [0, 0, 1])
  if (Math.abs(normal[1]) < 0.9) return null // not a horizontal plate
  const extent = Math.max(...front.outline.map(p => Math.abs(p[0])), ...front.outline.map(p => Math.abs(p[1]))) * 2
  if (!(front.depth < 0.2 * extent)) return null
  const thick = front.depth
  const centre = node.at
  if (Math.abs(centre[1] - front.at[1]) > (thick + size[1]) / 2 + thick) return null
  const reachZ = size[iL] / 2
  const cf = crossAt(front, centre[2]); const cb = crossAt(back, centre[2])
  if (!cf || !cb) return null
  const chord = cf.x - cb.x
  if (!(chord > 1e-6)) return null
  // Footprint: a plate a good deal larger than the strip (it is a plate, not another strip).
  let area = 0
  for (let i = 0; i < front.outline.length; i++) { const a = front.outline[i]; const b = front.outline[(i + 1) % front.outline.length]; area += a[0] * b[1] - b[0] * a[1] }
  if (!(Math.abs(area) / 2 >= 3 * size[iM] * size[iL])) return null
  const toFront = Math.abs(centre[0] - cf.x); const toBack = Math.abs(centre[0] - cb.x)
  const side = toFront < toBack ? 'front' : 'back'
  const gap = Math.min(toFront, toBack)
  const width = size[iM]
  if (centre[0] > cf.x + width || centre[0] < cb.x - width || gap > STRIP_NEAR * chord + width / 2) return null
  const found = side === 'front' ? front : back
  // Keep an explicitly placed detail intact when following the edge would shorten it or move it across open space.
  const start = centre[2] - reachZ; const end = centre[2] + reachZ
  const a = crossAt(found, start); const b = crossAt(found, end)
  if (!a || !b) return null
  const edgeX = [a.x, b.x]
  for (const point of found.chain) {
    const [x, , z] = found.world(point)
    if (z > start && z < end) edgeX.push(x)
  }
  const angle = Math.abs(node.turn?.[2] || 0) * DEG
  const halfWidth = (width * Math.cos(angle) + size[1] * Math.sin(angle)) / 2
  if (centre[0] + halfWidth < Math.min(...edgeX) || centre[0] - halfWidth > Math.max(...edgeX)) return null
  const from = Math.min(a.fraction, b.fraction); const to = Math.max(a.fraction, b.fraction)
  if (to - from < 0.02) return null
  return { side, from, to, width, gap, chord }
}

/** Whether a box is the kind of strip this reads: its numbers only. */
function stripLike (node) {
  if (!isNodeish(node) || node.shape !== 'box' || node.edge !== undefined || node.on !== undefined || !Array.isArray(node.at) || node.at.length !== 3 || !node.at.every(finite)) return false
  if (node.group || node.link || node.between || node.spread || node.repeat || node.around || node.axis !== undefined || node.scale !== undefined || node.stream || node.part !== undefined || node.move || node.motion) return false
  const size = node.size
  if (!Array.isArray(size) || size.length !== 3 || !size.every(v => finite(v) && v > 0)) return false
  const by = [0, 1, 2].sort((a, b) => size[b] - size[a])
  if (by[0] !== 2 || by[2] !== 1 || size[by[0]] < 2.5 * size[by[1]]) return false
  const turn = node.turn === undefined ? [0, 0, 0] : node.turn
  return Array.isArray(turn) && turn.length === 3 && turn.every(finite) && turn[0] === 0 && turn[1] === 0 && Math.abs(turn[2]) <= 45
}

/** A box that overhangs a plate's outline without being a safe strip: the share of its plan outside the outline (sampled). */
function overhang (node, plate) {
  const size = node.size
  if (!Array.isArray(size) || size.length !== 3 || !size.every(v => finite(v) && v > 0) || !Array.isArray(node.at) || !node.at.every(finite)) return null
  if (Math.min(...size) > 0.2 * Math.max(...size)) return null // not a thin bar
  const found = chainOf(plate, 'front')
  if (found.error || Math.abs(apply(found.R, [0, 0, 1])[1]) < 0.9) return null
  const polygon = found.outline.map(p => found.world(p))
  const rot = turnMatrix(node.turn)
  const corners = []
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const q = apply(rot, [sx * size[0] / 2, sy * size[1] / 2, sz * size[2] / 2]); corners.push([q[0] + node.at[0], q[2] + node.at[2]]) }
  const xs = corners.map(c => c[0]); const zs = corners.map(c => c[1])
  const inside = (x, z) => { let c = false; for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) { if ((polygon[i][2] > z) !== (polygon[j][2] > z) && x < (polygon[j][0] - polygon[i][0]) * (z - polygon[i][2]) / (polygon[j][2] - polygon[i][2]) + polygon[i][0]) c = !c } return c }
  let inN = 0; let n = 0
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { n++; if (inside(Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * i / 8, Math.min(...zs) + (Math.max(...zs) - Math.min(...zs)) * j / 8)) inN++ }
  return inN > 0 ? 1 - inN / n : null
}

/**
 * Reads the loose strips of a scene as edge strips. → { input, mended } where input is the scene as given when nothing was
 * read (the same object), else a copy with each strip turned into { name, edge: { of, side, from, to, width, droop? }, … };
 * mended: the plain sentences (a read strip, and a box that sticks out past a plate's edge but was left as written).
 */
export function readLooseStrips (input) {
  if (!isNodeish(input)) return { input, mended: [] }
  const lists = []
  const gather = (list, depth = 0) => {
    if (!Array.isArray(list) || depth > LIMITS.depth + 2) return
    lists.push(list)
    for (const node of list) if (isNodeish(node)) { gather(node.group, depth + 1); gather(node.parts, depth + 1) }
  }
  gather(input.parts); gather(input.objects)
  const wanted = lists.filter(list => list.some(node => isNodeish(node) && node.shape === 'extrude' && Array.isArray(node.outline)) && list.some(node => isNodeish(node) && node.shape === 'box' && node.on === undefined && node.edge === undefined))
  if (!wanted.length) return { input, mended: [] }
  const work = plainCopy(input)
  const copies = []
  const gatherWork = (list, depth = 0) => {
    if (!Array.isArray(list) || depth > LIMITS.depth + 2) return
    copies.push(list)
    for (const node of list) if (isNodeish(node)) { gatherWork(node.group, depth + 1); gatherWork(node.parts, depth + 1) }
  }
  gatherWork(work.parts); gatherWork(work.objects)
  const mended = []
  let changed = false
  for (const list of copies) {
    for (const node of list) {
      if (!isNodeish(node) || node.shape !== 'box') continue
      const plates = list.filter(other => other !== node && isNodeish(other) && other.shape === 'extrude' && other.edge === undefined && Array.isArray(other.outline) && (other.id || other.name) && sameMirror(other.mirror, node.mirror))
      if (!plates.length) continue
      const name = node.name || node.id || 'a box'
      if (stripLike(node)) {
        let best = null
        for (const plate of plates) { const read = stripOn(node, plate); if (read && (!best || read.gap < best.read.gap)) best = { plate, read } }
        if (best) {
          const droop = node.turn?.[2] || 0
          const edge = { of: best.plate.id || best.plate.name, side: best.read.side, from: Math.round(best.read.from * 1000) / 1000, to: Math.round(best.read.to * 1000) / 1000, width: Math.round(best.read.width * 1000) / 1000 }
          // A hinge about the span turned the strip's z the way a positive angle puts a back strip's free edge down.
          if (droop) edge.droop = best.read.side === 'back' ? droop : -droop
          for (const key of ['shape', 'size', 'at', 'turn', 'mirror']) delete node[key]
          node.edge = edge
          changed = true
          mended.push(`read "${name}" as a strip on the ${best.read.side} edge of "${best.plate.name || best.plate.id}"${droop ? `, keeping its ${Math.abs(droop)} degree hinge` : ''}`)
          continue
        }
      }
      // Not a safe strip: told, not moved.
      for (const plate of plates) {
        const out = overhang(node, plate)
        if (out !== null && out > 0.15) { mended.push(`"${name}" sticks out past the edge of "${plate.name || plate.id}"; if it is a flap, slat or aileron, put it on the edge (edge: { of, side, from, to, width })`); break }
      }
    }
  }
  return { input: changed ? work : input, mended }
}
