// solid.mjs — real cutting: one closed solid out of a part and the shapes cut from it, joined to it or kept in common
// with it. Built on the vendored solid kernel (engine/vendor/manifold-3d, Apache-2.0). No WebGL: it runs in Node.
//
// What a part says (schema.mjs readSolid): solid: { join, intersect, cut }, each a list of parts written in the part's own
// space, as a group's children are in the group's. They work in that order: join, then intersect, then cut. A cutter may be a
// group, may repeat, and may itself be cut. build.mjs hands this module the shapes and places; settle.mjs never sees a cutter,
// so nothing moves one. A group's cut goes through every part in it (throughGroup); a group with join: true is one solid.
//
// What comes back is an ordinary shape (position, normal, uv, inkNormal, its lines) and a report in plain words: open, missed,
// nothing left, in pieces. A cut that cannot be done gives back the part uncut, with the reason; it never throws one.
import { BufferAttribute, BufferGeometry, Matrix3, Matrix4, Vector3 } from 'three'
import startKernel from '../../../vendor/manifold-3d/manifold.mjs'
import kernelText from '../../../vendor/manifold-3d/manifold-wasm.mjs'
import { BLUEPRINT, buildEdges } from './blueprint.mjs'
import { addInkNormals, PartTooDetailed } from './shapes.mjs'

// Started once, as the engine loads (about 10 ms), so building a figure stays one plain step.
let kernel = null
let kernelFault = ''
try {
  kernel = await startKernel({ wasmBinary: Uint8Array.from(atob(kernelText), c => c.charCodeAt(0)) })
  kernel.setup()
} catch (error) { kernel = null; kernelFault = String(error?.message || error).split('\n')[0] }

/** The most points one cut part may have; past it the figure is built again at a lower detail. */
export const SOLID_VERTICES = 400_000
// A cutter is made this share of the part larger, so a hole written exactly as deep as its wall goes through it.
const PROUD = 5e-5
const KEPT = 300 // finished cuts kept, for the next save of the file
const KEPT_BYTES = 192e6

const kept = new Map() // key → { data, lines, report, bytes }, oldest first: shared by every figure on the page
let keptBytes = 0

const round3 = n => Math.round(n * 1000) / 1000 + 0
const place = p => `[${p.map(round3).join(', ')}]`
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`

/** A geometry's triangles moved by `matrix`, faced outward again when it mirrors: { points, normals, uvs, tints, corners }. */
function moved (geometry, matrix, tint) {
  const { position, normal, uv, figTint } = geometry.attributes
  const n = position.count
  const points = new Float32Array(n * 3); const normals = new Float32Array(n * 3); const uvs = new Float32Array(n * 2); const tints = tint || figTint ? new Float32Array(n * 4) : null
  const v = new Vector3()
  const turn = new Matrix3().getNormalMatrix(matrix)
  const flip = matrix.determinant() < 0
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(matrix).toArray(points, i * 3)
    v.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize().toArray(normals, i * 3)
    if (uv) { uvs[i * 2] = uv.getX(i); uvs[i * 2 + 1] = uv.getY(i) }
    if (figTint && figTint.getW(i) > 0) tints.set([figTint.getX(i), figTint.getY(i), figTint.getZ(i), figTint.getW(i)], i * 4)
    else if (tint) tints.set([...tint, 1], i * 4)
  }
  const { start, count: length } = geometry.drawRange
  const all = geometry.index ? geometry.index.count : n
  const end = Math.min(all, start + length)
  const corners = new Uint32Array(Math.max(0, end - start))
  for (let i = start; i < end; i++) corners[i - start] = geometry.index ? geometry.index.getX(i) : i
  if (flip) for (let i = 0; i < corners.length; i += 3) [corners[i], corners[i + 1]] = [corners[i + 1], corners[i]]
  return { points, normals, uvs, tints, corners }
}

/** Points at one place taken as one, slivers dropped, and every edge with no partner: { corners, first, open: [[x, y, z], …] }. */
function welded ({ points, corners }) {
  const box = boxOf(points)
  const span = Math.max(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2], 1e-9)
  const cell = span * 2e-6
  const ids = new Map()
  const first = new Uint32Array(points.length / 3)
  for (let i = 0; i < first.length; i++) {
    // Two points a hair apart can fall either side of a cell's edge: the cells round it are asked too.
    const [x, y, z] = [points[i * 3] / cell, points[i * 3 + 1] / cell, points[i * 3 + 2] / cell]
    const [a, b, c] = [Math.floor(x), Math.floor(y), Math.floor(z)]
    let found
    for (const p of x - a < 0.5 ? [a, a - 1] : [a, a + 1]) for (const q of y - b < 0.5 ? [b, b - 1] : [b, b + 1]) for (const r of z - c < 0.5 ? [c, c - 1] : [c, c + 1]) { if (found === undefined) found = ids.get(`${p},${q},${r}`) }
    if (found === undefined) { found = i; ids.set(`${a},${b},${c}`, i) }
    first[i] = found
  }
  const good = []
  const edges = new Map()
  const size = first.length
  for (let t = 0; t < corners.length; t += 3) {
    const [a, b, c] = [first[corners[t]], first[corners[t + 1]], first[corners[t + 2]]]
    if (a === b || b === c || a === c) continue
    good.push(corners[t], corners[t + 1], corners[t + 2])
    for (const [u, w] of [[a, b], [b, c], [c, a]]) { const key = u < w ? u * size + w : w * size + u; edges.set(key, (edges.get(key) || 0) + (u < w ? 1 : -1)) }
  }
  const open = []
  for (const [key, sum] of edges) if (sum !== 0) { const [u, w] = [Math.floor(key / size), key % size]; open.push([0, 1, 2].map(k => (points[u * 3 + k] + points[w * 3 + k]) / 2)) }
  return { corners: Uint32Array.from(good), first, open }
}

function boxOf (points) {
  const min = [Infinity, Infinity, Infinity]; const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < points.length; i++) { const k = i % 3; if (points[i] < min[k]) min[k] = points[i]; if (points[i] > max[k]) max[k] = points[i] }
  return { min, max }
}
const meets = (a, b) => [0, 1, 2].every(k => a.min[k] <= b.max[k] && b.min[k] <= a.max[k])
const gap = (a, b) => Math.hypot(...[0, 1, 2].map(k => Math.max(0, a.min[k] - b.max[k], b.min[k] - a.max[k])))
const shifted = (box, by) => ({ min: box.min.map((v, k) => v + by[k]), max: box.max.map((v, k) => v + by[k]) })
const around = boxes => ({ min: [0, 1, 2].map(k => Math.min(...boxes.map(b => b.min[k]))), max: [0, 1, 2].map(k => Math.max(...boxes.map(b => b.max[k]))) })

/** A closed solid in the kernel, or { open } (the edges with no partner) when the shape is not one. */
function solidFrom (mesh, tinted) {
  const n = mesh.points.length / 3
  const width = tinted ? 12 : 8
  const properties = new Float32Array(n * width)
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { properties[i * width + k] = mesh.points[i * 3 + k]; properties[i * width + 3 + k] = mesh.normals[i * 3 + k] }
    properties[i * width + 6] = mesh.uvs[i * 2]; properties[i * width + 7] = mesh.uvs[i * 2 + 1]
    if (mesh.tints) for (let k = 0; k < 4; k++) properties[i * width + 8 + k] = mesh.tints[i * 4 + k]
  }
  const id = kernel.Manifold.reserveIDs(1) // its faces are told from the others' by it
  const named = { numProp: width, vertProperties: properties, runOriginalID: Uint32Array.of(id) }
  const attempt = shape => {
    let solid = null
    try { solid = new kernel.Manifold(shape()) } catch { return null }
    // Nothing in it, or inside out (the kernel would cut the world out of it).
    if (solid.status() === 'NoError' && !solid.isEmpty() && solid.volume() > 0) return { solid, id }
    solid.delete()
    return null
  }
  const quick = attempt(() => new kernel.Mesh({ ...named, triVerts: mesh.corners, runIndex: Uint32Array.of(0, mesh.corners.length) }).merge())
  if (quick) return quick
  // Seams a hair apart, slivers: joined with a wider reach. Still open: say where.
  const { corners, first, open } = welded(mesh)
  if (open.length) return { open }
  const from = []; const to = []
  for (let i = 0; i < n; i++) {
    if (first[i] === i) continue
    from.push(i); to.push(first[i])
    for (let k = 0; k < 3; k++) properties[i * width + k] = properties[first[i] * width + k]
  }
  return attempt(() => new kernel.Mesh({ ...named, triVerts: corners, runIndex: Uint32Array.of(0, corners.length), mergeFromVert: Uint32Array.from(from), mergeToVert: Uint32Array.from(to) })) || { open: [[0, 0, 0]], odd: true }
}

/** The kernel's result as arrays, normals the right way out on a cut's faces. */
function shapeOf (mesh) {
  const { numProp: width, vertProperties: from, triVerts } = mesh
  const n = from.length / width
  const points = new Float32Array(n * 3); const normals = new Float32Array(n * 3); const uvs = new Float32Array(n * 2)
  const tints = width > 8 ? new Float32Array(n * 4) : null
  for (let i = 0; i < n; i++) {
    const o = i * width
    points.set(from.subarray(o, o + 3), i * 3)
    const length = Math.hypot(from[o + 3], from[o + 4], from[o + 5]) || 1
    for (let k = 0; k < 3; k++) normals[i * 3 + k] = from[o + 3 + k] / length
    uvs.set(from.subarray(o + 6, o + 8), i * 2)
    if (tints) tints.set(from.subarray(o + 8, o + 12), i * 4)
  }
  const turned = new Uint8Array(n)
  for (let run = 0; run < mesh.runOriginalID.length; run++) {
    if (!mesh.backside(run)) continue
    for (let i = mesh.runIndex[run]; i < mesh.runIndex[run + 1]; i++) {
      const v = triVerts[i]
      if (turned[v]) continue
      turned[v] = 1
      for (let k = 0; k < 3; k++) normals[v * 3 + k] *= -1
    }
  }
  return { points, normals, uvs, tints, corners: Uint32Array.from(triVerts) }
}

/** How many separate pieces a solid is in. */
function piecesIn (solid) {
  const pieces = solid.decompose()
  for (const piece of pieces) piece.delete()
  return pieces.length
}

function geometryFrom ({ points, normals, uvs, tints, corners }) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(points, 3))
  geometry.setAttribute('normal', new BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2))
  if (tints) geometry.setAttribute('figTint', new BufferAttribute(tints, 4))
  geometry.setIndex(new BufferAttribute(corners, 1))
  return geometry
}

/**
 * Cuts one part. `name`: for the sentences. `body`: [{ geometry, matrices, tint }], what the part is before anything is done to it (one
 * shape as a rule; every member of a joined group; every copy of a row a group's cut goes through). `steps`: [{ op: 'join' |
 * 'intersect' | 'cut', tools: [{ name, path, copies: [{ geometry, matrix, tint }] }] }]. `at`: the part's own place, to tell a tool
 * written in the scene's coordinates. `quick`: the shape alone, nothing counted (a part's sharp version, for its lines).
 * → { mesh (arrays, or null: the part stays as it is), report }.
 */
export function carve ({ name, body, steps, at = null, through = false, quick = false }) {
  const report = { part: name, done: false, closed: null, problems: [], notes: [], cutters: 0, copies: 0, missed: [], pieces: null, holes: null, triangles: 0, empty: false }
  const problem = text => report.problems.push(`"${name}": ${text}`)
  if (!kernel) { problem(`cutting is not available here (${kernelFault || 'its program did not start'}); shown uncut`); return { mesh: null, report } }
  const bin = []
  const keep = solid => { bin.push(solid); return solid }
  try {
    const tinted = body.some(b => b.tint || b.geometry.attributes.figTint) || steps.some(s => s.tools.some(t => t.copies.some(c => c.tint || c.geometry.attributes.figTint)))
    const members = []
    const boxes = []
    for (const { geometry, matrices, tint, name: member } of body) {
      for (const matrix of matrices) {
        const mesh = moved(geometry, matrix, tint)
        const made = solidFrom(mesh, tinted)
        if (!made.solid) {
          report.closed = false
          problem(`${member ? `"${member}" in it` : 'it'} is not a closed solid (${made.odd ? 'its faces cross or face inward' : `${count(made.open.length, 'open edge')}, one near ${place(made.open[0])}`}), so it cannot be cut; ${openHelp(geometry)}; shown uncut`)
          return { mesh: null, report }
        }
        members.push(keep(made.solid))
        boxes.push(boxOf(mesh.points))
      }
    }
    report.closed = true
    let solid = members.length > 1 ? keep(kernel.Manifold.union(members)) : members[0]
    const box = around(boxes)
    const size = Math.max(...[0, 1, 2].map(k => box.max[k] - box.min[k]))
    let reach = box
    const rims = new Map(); const rimTints = new Map() // the cutters whose edges are rounded, by the kernel's number for them
    let result = null // the finished mesh, when the last step has read it already
    let changed = body.length > 1 || body[0].matrices.length > 1
    for (const { op, tools } of steps) {
      result = null
      const word = op === 'cut' ? 'cut' : op === 'join' ? 'join' : 'intersect'
      const cutting = []
      for (const tool of tools) {
        report.cutters++
        const solids = []
        const toolBoxes = []
        let open = null
        for (const copy of tool.copies) {
          report.copies++
          const mesh = moved(copy.geometry, op === 'cut' ? copy.matrix.clone().multiply(prouder(copy.geometry, copy.matrix, size)) : copy.matrix, copy.tint)
          const toolBox = boxOf(mesh.points)
          toolBoxes.push(toolBox)
          if (op !== 'join' && !meets(toolBox, reach)) { solids.push(null); continue }
          const made = solidFrom(mesh, tinted)
          if (!made.solid) { open = { made, geometry: copy.geometry }; break }
          keep(made.solid)
          solids.push(made)
          const rim = op !== 'cut' || quick ? 0 : copy.rim ?? Math.min(size * RIM, 0.15 * least(box), 0.08 * least(toolBox))
          if (rim > 0) { rims.set(made.id, rim); if (copy.tint) rimTints.set(made.id, copy.tint) }
        }
        if (open) { problem(`${word} "${tool.name}" is not a closed solid (${open.made.odd ? 'its faces cross or face inward' : count(open.made.open.length, 'open edge')}); ${openHelp(open.geometry)}; left out`); continue }
        cutting.push({ tool, solids, boxes: toolBoxes })
      }
      if (op === 'join') {
        const pieces = cutting.flatMap(c => c.solids)
        if (!pieces.length) continue
        solid = keep(kernel.Manifold.union([solid, ...pieces.map(p => p.solid)]))
        reach = around([reach, ...cutting.flatMap(c => c.boxes)])
        changed = true
        continue
      }
      if (op === 'intersect') {
        for (const { tool, solids } of cutting) {
          const pieces = solids.filter(Boolean).map(p => p.solid)
          const next = pieces.length ? keep(solid.intersect(pieces.length > 1 ? keep(kernel.Manifold.union(pieces)) : pieces[0])) : null
          if (!next || next.isEmpty()) {
            report.empty = true
            if (!through) problem(`intersect "${tool.name}" has nothing in common with it, so nothing would be left; shown uncut`)
            return { mesh: null, report }
          }
          solid = next
          changed = true
        }
        continue
      }
      const pieces = cutting.flatMap(c => c.solids).filter(Boolean)
      const before = solid
      if (pieces.length) solid = keep(kernel.Manifold.difference([solid, ...pieces.map(p => p.solid)]))
      if (solid.isEmpty()) {
        report.empty = true
        if (!through) problem(`${tools.length === 1 ? `cut "${tools[0].name}" takes` : 'its cuts take'} all of it away; shown uncut`)
        return { mesh: null, report }
      }
      // A cutter none of whose faces is left on the result took nothing, or lies inside another one's cut: asked exactly.
      if (quick) { changed = changed || pieces.length > 0; continue }
      result = pieces.length ? solid.getMesh() : null
      const shows = new Set(result ? [...result.runOriginalID].filter((_, run) => result.runIndex[run + 1] > result.runIndex[run]) : [])
      for (const { tool, solids, boxes: toolBoxes } of cutting) {
        const missed = []
        solids.forEach((piece, k) => {
          if (piece && shows.has(piece.id)) return
          if (piece && !keep(before.intersect(piece.solid)).isEmpty()) return
          missed.push(k)
        })
        if (missed.length < solids.length) changed = true
        if (!missed.length) continue
        report.missed.push({ path: tool.path, copies: missed })
        if (through) continue
        const nearest = missed.reduce((a, b) => gap(toolBoxes[a], reach) <= gap(toolBoxes[b], reach) ? a : b)
        const off = gap(toolBoxes[nearest], reach)
        const all = missed.length === solids.length
        const inScene = at && at.some(v => Math.abs(v) > size * 0.01) && toolBoxes.every(b => meets(shifted(b, at.map(v => -v)), reach))
        problem(`cut "${tool.name}" misses it${all ? '' : ` with ${count(missed.length, 'copy', 'copies')} of ${solids.length}`} (${off > 0 ? `${round3(off)} away; ` : ''}it is at ${place(centreOf(toolBoxes[nearest]))}, the part reaches from ${place(reach.min)} to ${place(reach.max)}${inScene ? `). A cutter's at is measured from the part's own middle, not the scene's: take the part's at ${place(at)} off it` : ', measured from the part\'s own middle)'}`)
      }
    }
    if (changed && !quick && rims.size) {
      const eased = easeMouths(solid, result || solid.getMesh(), rims, rimTints, tinted, size, keep)
      // A rounding never breaks a part up: where it would, the edges stay sharp.
      if (eased && piecesIn(eased.solid) <= piecesIn(solid)) { solid = eased.solid; result = null }
    }
    if (!changed) return { mesh: null, report } // nothing reached it: the plain shape is the answer
    const mesh = shapeOf(result || solid.getMesh())
    if (quick) return { mesh, report }
    report.done = true
    report.triangles = mesh.corners.length / 3
    report.volume = solid.volume()
    report.pieces = piecesIn(solid)
    report.holes = report.pieces === 1 ? Math.max(0, solid.genus()) : null
    if (report.pieces > 1 && !through) {
      const said = `in ${report.pieces} separate pieces`
      if (steps.some(s => s.op === 'join') || body.length > 1) problem(`it is ${said}: something joined to it does not touch the rest`)
      else report.notes.push(`"${name}" is now ${said}`)
    }
    return { mesh, report }
  } catch (error) {
    problem(`the cut could not be made (${String(error?.message || error).split('\n')[0]}); shown uncut`)
    return { mesh: null, report }
  } finally { for (const solid of new Set(bin)) { try { solid.delete() } catch {} } }
}

/**
 * Rounds the edges some cutters left (`rims`: Map source id → size; `most`: the part's own). Every edge where a cutter's face meets another face
 * and the solid sticks out is followed round its mouth, and a thin moulding with a hollow quarter round is taken off
 * along it. → { solid, mesh }, or null when there is no such edge or it did not come out whole.
 */
const RIM = 0.004 // of the part's size: the hair of rounding a cut's edge gets when its cutter says no rim, so it catches the light
function easeMouths (solid, mesh, rims, tints, tinted, most, keep) {
  const { numProp: width, vertProperties: from, triVerts, mergeFromVert, mergeToVert } = mesh
  const same = Uint32Array.from({ length: from.length / width }, (_, i) => i)
  for (let i = 0; i < mergeFromVert.length; i++) same[mergeFromVert[i]] = mergeToVert[i]
  const rootOf = v => { while (same[v] !== v) v = same[v]; return v }
  const total = same.length
  const at = v => new Vector3(from[v * width], from[v * width + 1], from[v * width + 2])
  // Each edge by its two ends in one direction, with the face beside it.
  const beside = new Map()
  for (let run = 0; run < mesh.runOriginalID.length; run++) {
    const id = mesh.runOriginalID[run]
    for (let i = mesh.runIndex[run]; i < mesh.runIndex[run + 1]; i += 3) {
      const v = [rootOf(triVerts[i]), rootOf(triVerts[i + 1]), rootOf(triVerts[i + 2])]
      for (let k = 0; k < 3; k++) beside.set(v[k] * total + v[(k + 1) % 3], { id, far: v[(k + 2) % 3] })
    }
  }
  const starts = new Map()
  let some = false
  for (const [key, mine] of beside) {
    const size = rims.get(mine.id)
    if (!size) continue
    const [a, b] = [Math.floor(key / total), key % total]
    const other = beside.get(b * total + a)
    if (!other || other.id === mine.id || (rims.has(other.id) && other.id < mine.id)) continue
    const [p, q] = [at(a), at(b)]
    const along = q.clone().sub(p)
    const length = along.length()
    if (length < 1e-9) continue
    along.divideScalar(length)
    const into = far => { const d = at(far).sub(p); return d.addScaledVector(along, -d.dot(along)).normalize() }
    const [wall, face] = [into(mine.far), into(other.far)]
    // The wall's outward normal, to tell an edge that sticks out from an inside corner; nearly flat ones are left alone.
    const normal = along.clone().cross(wall)
    if (normal.dot(face) > -0.17 || wall.dot(face) < -0.94) continue
    if (!starts.has(a)) starts.set(a, [])
    starts.get(a).push({ a, b, wall, face, size, id: mine.id })
    some = true
  }
  if (!some) return null
  const ends = new Set([...starts.values()].flat().map(edge => edge.b))
  const mouldings = []
  const follow = first => {
    const chain = []
    for (let edge = first; edge;) {
      chain.push(edge)
      const next = starts.get(edge.b)
      edge = next?.length ? next.splice(Math.max(0, next.findIndex(e => e.id === edge.id)), 1)[0] : null
    }
    return chain
  }
  // Open runs from their beginnings first, then the rings.
  for (const pass of [true, false]) for (const [vertex, list] of starts) while (list.length && (!pass || !ends.has(vertex))) mouldings.push(follow(list.pop()))
  const cutters = []
  for (const chain of mouldings) {
    const closed = chain.at(-1).b === chain[0].a
    const { size, id } = chain[0]
    // A moulding: its places, and at each the way along the face and down the wall, turned halfway between its two edges.
    const stops = []
    const halfway = (one, two) => { const sum = one.clone().add(two); return sum.multiplyScalar(1 / Math.max(0.35, 1 + one.dot(two))) }
    chain.forEach((edge, i) => { const last = i ? chain[i - 1] : closed ? chain.at(-1) : edge; stops.push({ p: at(edge.a), face: halfway(last.face, edge.face), wall: halfway(last.wall, edge.wall) }) })
    if (!closed) { const edge = chain.at(-1); stops.push({ p: at(edge.b), face: edge.face, wall: edge.wall }) }
    const kept = stops.filter((stop, i) => !i || (!closed && i === stops.length - 1) || stop.p.distanceTo(stops[i - 1].p) > size * 0.02)
    if (kept.length < (closed ? 3 : 2)) continue
    const steps = size > most * 0.008 ? 4 : 1 // a hair's rounding is one flat strip, shaded round
    const ring = steps + 2
    const points = new Float32Array(kept.length * ring * 3)
    const normals = new Float32Array(points.length)
    kept.forEach(({ p, face, wall }, i) => {
      const [a, b] = [face.clone().multiplyScalar(size), wall.clone().multiplyScalar(size)]
      const put = (k, v, n) => { v.clone().add(p).toArray(points, (i * ring + k) * 3); n.toArray(normals, (i * ring + k) * 3) }
      const out = a.clone().add(b).multiplyScalar(-0.35)
      put(0, out, out.clone().normalize())
      // A quarter round in the plane of the two ways: an ellipse where they are not square, touching both.
      for (let k = 0; k <= steps; k++) {
        const t = k / steps * Math.PI / 2
        const v = a.clone().multiplyScalar(1 - Math.sin(t)).addScaledVector(b, 1 - Math.cos(t))
        // The solid's outward normal there, turned round because this is a cutter.
        const slope = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, -Math.sin(t))
        const side = a.clone().cross(b)
        put(k + 1, v, slope.cross(side).normalize().negate())
      }
    })
    const corners = []
    const spans = closed ? kept.length : kept.length - 1
    for (let i = 0; i < spans; i++) for (let k = 0; k < ring; k++) {
      const [p, q, r, s] = [i * ring + k, i * ring + (k + 1) % ring, ((i + 1) % kept.length) * ring + k, ((i + 1) % kept.length) * ring + (k + 1) % ring]
      corners.push(p, r, q, q, r, s)
    }
    if (!closed) for (let k = 1; k < ring - 1; k++) { corners.push(0, k, k + 1); const e = (kept.length - 1) * ring; corners.push(e, e + k + 1, e + k) }
    const paint = tints.get(id)
    const mould = { points, normals, uvs: new Float32Array(points.length / 3 * 2), tints: paint ? Float32Array.from({ length: points.length / 3 * 4 }, (_, i) => i % 4 === 3 ? 1 : paint[i % 4]) : null, corners: Uint32Array.from(corners) }
    let made = solidFrom(mould, tinted)
    if (!made.solid) { for (let i = 0; i < corners.length; i += 3) [mould.corners[i], mould.corners[i + 1]] = [mould.corners[i + 1], mould.corners[i]]; made = solidFrom(mould, tinted) }
    if (made.solid) cutters.push(keep(made.solid))
  }
  if (!cutters.length) return null
  const eased = keep(kernel.Manifold.difference([solid, ...cutters]))
  if (eased.isEmpty()) return null
  // Two mouths that nearly touch leave crumbs between them: nothing anyone asked for.
  const pieces = eased.decompose().map(keep)
  const whole = pieces.length > 1 ? pieces.filter(piece => piece.volume() > eased.volume() * 1e-3) : pieces
  return { solid: whole.length === pieces.length ? eased : keep(kernel.Manifold.union(whole)) }
}

const least = box => Math.min(...box.min.map((v, k) => box.max[k] - v))
const centreOf = box => box.min.map((v, k) => (v + box.max[k]) / 2)
const openHelp = geometry => geometry.userData.sheet ? 'give it a thickness with shell' : 'close its outline, or give it a wall with shell'

/** A cutter a hair larger about its own middle, whatever its size and turn. */
function prouder (geometry, matrix, size) {
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const centre = geometry.boundingBox.getCenter(new Vector3())
  const span = geometry.boundingBox.getSize(new Vector3())
  const scale = new Vector3().setFromMatrixScale(matrix)
  const more = [0, 1, 2].map(k => 1 + 2 * size * PROUD / Math.max(1e-9, span.getComponent(k) * Math.abs(scale.getComponent(k))))
  return new Matrix4().makeTranslation(centre.x, centre.y, centre.z).multiply(new Matrix4().makeScale(...more)).multiply(new Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z))
}

/**
 * A cut part's shape, kept for the next build and the next figure, whatever the part is called. `at`: where it stands (text). `make(sharp)` gives carve's arguments, only called when the
 * answer is not known yet; sharp: with no
 * rounding, for the part's lines. `plain()`: the part uncut.
 * → { geometry, report }: geometry is plain()'s own when nothing was cut.
 */
export function carved (key, { name, at }, make, plain) {
  let known = kept.get(key)
  // A sentence about a cutter in the wrong place names the part's own place: said again when the part has moved.
  if (known && (known.at !== at || known.report.part !== name) && known.report.problems.length) { kept.delete(key); keptBytes -= known.bytes; known = null }
  if (known) { kept.delete(key); kept.set(key, known) } else {
    const started = performance.now()
    const { mesh, report } = carve(make(false))
    if (mesh && mesh.points.length / 3 > SOLID_VERTICES) throw new PartTooDetailed('cut', mesh.points.length / 3, SOLID_VERTICES)
    let edges = null
    if (mesh) {
      const sharp = make(true)
      edges = buildEdges(geometryFrom((sharp && carve({ ...sharp, quick: true }).mesh) || mesh), { crease: BLUEPRINT.crease.flat })
      mesh.ink = addInkNormals(geometryFrom(mesh)).attributes.inkNormal.array
    }
    report.ms = Math.round((performance.now() - started) * 10) / 10
    const bytes = [...Object.values(mesh || {}), ...Object.values(edges?.attributes || {}).map(a => a.array)].reduce((sum, a) => sum + (a?.byteLength || 0), 0)
    known = { mesh, edges, report, bytes, at }
    kept.set(key, known)
    keptBytes += bytes
    for (const [old, { bytes: size }] of kept) { if (old === key || (kept.size <= KEPT && keptBytes <= KEPT_BYTES)) break; kept.delete(old); keptBytes -= size }
    return { geometry: mesh ? shapeFrom(known) : plain(), report: { ...report, kept: false } }
  }
  return { geometry: known.mesh ? shapeFrom(known) : plain(), report: { ...called(known.report, name), kept: true } }
}

const called = (report, name) => report.part === name ? report : { ...report, part: name, notes: report.notes.map(note => note.replace(`"${report.part}"`, () => `"${name}"`)) }

/** A shape round carve's arrays: they are shared, and each figure frees its own shape. */
export function shapeFrom ({ mesh, edges = null }) {
  const geometry = geometryFrom(mesh)
  if (mesh.ink) geometry.setAttribute('inkNormal', new BufferAttribute(mesh.ink, 3))
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  if (!edges) return geometry
  const lines = new BufferGeometry()
  for (const [name, { array, itemSize, normalized }] of Object.entries(edges.attributes)) lines.setAttribute(name, new BufferAttribute(array, itemSize, normalized))
  lines.setIndex(new BufferAttribute(edges.index.array, 1))
  lines.boundingBox = edges.boundingBox.clone()
  lines.boundingSphere = edges.boundingSphere.clone()
  lines.userData.edges = edges.userData.edges
  if (edges.userData.recesses) lines.userData.recesses = edges.userData.recesses
  geometry.userData.lines = lines
  return geometry
}

/** For the tests and the measurements: forget every finished cut. */
export function forgetCuts () { kept.clear(); keptBytes = 0 }
export const cuttingHere = () => Boolean(kernel)
