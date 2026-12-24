// surface.mjs — a surface as bare triangles: read from a model or a .glb, sampled evenly, and the way from any point to it.
import path from 'node:path'
import { readGlb } from './glb-to-parts.mjs'
import { buildAssembly } from './assembly.mjs'
import { readModel } from './read-model.mjs'

/** Which way a file's front points → turned so that it is +x, as in our models; up stays up. */
const TURNS = { x: ([x, y, z]) => [x, y, z], '-x': ([x, y, z]) => [-x, y, -z], z: ([x, y, z]) => [z, y, -x], '-z': ([x, y, z]) => [-z, y, x] }
export function turnOf (front = 'x') {
  const turn = TURNS[String(front).replace('+', '').toLowerCase()]
  if (!turn) throw new Error(`front: "${front}" is not a way; one of x, -x, z, -z (which way the front points in the file)`)
  return turn
}

/** A .glb's pieces, turned: [{ name, material, positions, normals, corners }], `look(material)` → { color, material }, `finish(material)` → its name. */
export function openGlb (file, front) {
  const turn = turnOf(front), glb = readGlb(file)
  const along = list => { const out = new Array(list.length); for (let i = 0; i < list.length; i += 3) [out[i], out[i + 1], out[i + 2]] = turn([list[i], list[i + 1], list[i + 2]]); return out }
  return { ...glb, pieces: glb.pieces.map(piece => ({ ...piece, positions: along(piece.positions), normals: along(piece.normals) })) }
}

/** Nine numbers a triangle. */
export function flatOf ({ positions, corners }) {
  const flat = new Float64Array(corners.length * 3)
  for (let i = 0; i < corners.length; i++) for (let k = 0; k < 3; k++) flat[3 * i + k] = positions[3 * corners[i] + k]
  return flat
}

/** A model's drawn parts, each with all its copies as they stand at `time`, in the model's own space. */
export async function flatParts (model, time = 0) {
  const { figure, pose, items } = await buildAssembly(model)
  if (figure.state) figure.state.spread = 0
  pose(time)
  const found = new Map()
  const visible = mesh => !mesh || (mesh.visible && visible(mesh.parent))
  for (const { solid, name, backdrop } of items) {
    if (backdrop || !visible(solid.parent)) continue
    const own = name.split(' / ')[1], place = solid.geometry.attributes.position.array, index = solid.geometry.index?.array, w = solid.matrixWorld.elements, copies = solid.instanceMatrix.array
    const count = index?.length ?? place.length / 3, flat = new Float64Array(count * 3 * solid.count)
    for (let c = 0, o = 0; c < solid.count; c++) for (let i = 0; i < count; i++, o += 3) {
      const v = 3 * (index ? index[i] : i), m = 16 * c, [x, y, z] = [0, 1, 2].map(k => copies[m + k] * place[v] + copies[m + 4 + k] * place[v + 1] + copies[m + 8 + k] * place[v + 2] + copies[m + 12 + k])
      for (let k = 0; k < 3; k++) flat[o + k] = w[k] * x + w[4 + k] * y + w[8 + k] * z + w[12 + k]
    }
    if (!found.has(own)) found.set(own, [])
    found.get(own).push(flat)
  }
  figure.dispose()
  return [...found].map(([name, list]) => ({ name, flat: joined(list) }))
}
export function joined (list) {
  const out = new Float64Array(list.reduce((sum, each) => sum + each.length, 0))
  let at = 0
  for (const each of list) { out.set(each, at); at += each.length }
  return out
}

/** Any file → [{ name, flat }]: a model's parts, or a .glb's pieces by node and finish. */
export async function readSurface (file, { front, time } = {}) {
  if (path.extname(file).toLowerCase() !== '.glb') return flatParts(await readModel(file), time)
  const { pieces, finish } = openGlb(file, front), found = new Map()
  for (const piece of pieces) { const name = [piece.name, finish(piece.material)].filter(Boolean).join(', '); found.set(name, [...(found.get(name) ?? []), flatOf(piece)]) }
  return [...found].map(([name, list]) => ({ name, flat: joined(list) }))
}

/** The point of a triangle (nine numbers of `f` from `o` on) nearest to p, into `out` → its distance squared. */
function nearestOn (f, o, px, py, pz, out) {
  const ax = f[o], ay = f[o + 1], az = f[o + 2], ux = f[o + 3] - ax, uy = f[o + 4] - ay, uz = f[o + 5] - az, vx = f[o + 6] - ax, vy = f[o + 7] - ay, vz = f[o + 8] - az
  const wx = px - ax, wy = py - ay, wz = pz - az
  const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, wu = wx * ux + wy * uy + wz * uz, wv = wx * vx + wy * vy + wz * vz
  const det = uu * vv - uv * uv
  let s = -1, t = -1
  if (det > 1e-14 * uu * vv) { s = (vv * wu - uv * wv) / det; t = (uu * wv - uv * wu) / det }
  if (!(s >= 0 && t >= 0 && s + t <= 1)) {
    // Outside it, or it is a mere line: the nearest of its three sides.
    let best = Infinity
    const side = (s0, t0, ds, dt, ex, ey, ez) => { // from corner (s0, t0) along (ds, dt)
      const ee = ex * ex + ey * ey + ez * ez, qx = wx - s0 * ux - t0 * vx, qy = wy - s0 * uy - t0 * vy, qz = wz - s0 * uz - t0 * vz
      const k = ee > 0 ? Math.min(1, Math.max(0, (qx * ex + qy * ey + qz * ez) / ee)) : 0, dx = qx - k * ex, dy = qy - k * ey, dz = qz - k * ez, d = dx * dx + dy * dy + dz * dz
      if (d < best) { best = d; s = s0 + k * ds; t = t0 + k * dt }
    }
    side(0, 0, 1, 0, ux, uy, uz); side(0, 0, 0, 1, vx, vy, vz); side(1, 0, -1, 1, vx - ux, vy - uy, vz - uz)
  }
  out[0] = ax + s * ux + t * vx; out[1] = ay + s * uy + t * vy; out[2] = az + s * uz + t * vz
  return (px - out[0]) ** 2 + (py - out[1]) ** 2 + (pz - out[2]) ** 2
}

/** A tree of boxes over triangles. → { nearest(x, y, z) → { distance, triangle, at } } (the same object each time) */
export function treeOver (flat) {
  const count = flat.length / 9, order = Uint32Array.from({ length: count }, (_, i) => i)
  if (!count) throw new Error('there is no surface to measure')
  const middle = [0, 1, 2].map(k => Float64Array.from(order, i => flat[9 * i + k] + flat[9 * i + 3 + k] + flat[9 * i + 6 + k]))
  const box = [], first = [], last = [], low = [], high = []
  const make = (from, to) => {
    const n = first.length, b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
    for (let k = from; k < to; k++) for (let j = 0, o = 9 * order[k]; j < 9; j++) { const v = flat[o + j], a = j % 3; if (v < b[a]) b[a] = v; if (v > b[a + 3]) b[a + 3] = v }
    box.push(...b); first.push(from); last.push(to); low.push(-1); high.push(-1)
    if (to - from > 6) {
      const wide = [0, 1, 2].map(a => b[a + 3] - b[a]), at = middle[wide.indexOf(Math.max(...wide))], half = (from + to) >> 1
      order.subarray(from, to).sort((p, q) => at[p] - at[q])
      low[n] = make(from, half); high[n] = make(half, to)
    }
    return n
  }
  make(0, count)
  const B = Float64Array.from(box), stack = new Int32Array(128), away = new Float64Array(128), hit = [0, 0, 0], found = { distance: 0, triangle: 0, at: [0, 0, 0] }
  const far = (n, x, y, z) => { const o = 6 * n, dx = Math.max(0, B[o] - x, x - B[o + 3]), dy = Math.max(0, B[o + 1] - y, y - B[o + 4]), dz = Math.max(0, B[o + 2] - z, z - B[o + 5]); return dx * dx + dy * dy + dz * dz }
  return {
    count,
    nearest (x, y, z) {
      let best = Infinity, top = 1
      stack[0] = 0; away[0] = 0
      while (top) {
        const n = stack[--top]
        if (away[top] >= best) continue
        if (low[n] < 0) {
          for (let k = first[n]; k < last[n]; k++) {
            const d = nearestOn(flat, 9 * order[k], x, y, z, hit)
            if (d < best) { best = d; found.triangle = order[k]; found.at[0] = hit[0]; found.at[1] = hit[1]; found.at[2] = hit[2] }
          }
          continue
        }
        const a = far(low[n], x, y, z), b = far(high[n], x, y, z), [near, da, other, db] = a < b ? [low[n], a, high[n], b] : [high[n], b, low[n], a]
        if (db < best) { stack[top] = other; away[top++] = db }
        if (da < best) { stack[top] = near; away[top++] = da }
      }
      found.distance = Math.sqrt(best)
      return found
    }
  }
}

export const areaOf = (f, o) => { const ux = f[o + 3] - f[o], uy = f[o + 4] - f[o + 1], uz = f[o + 5] - f[o + 2], vx = f[o + 6] - f[o], vy = f[o + 7] - f[o + 1], vz = f[o + 8] - f[o + 2]; return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2 }

/** `count` points spread evenly over the surface by area, always the same ones: visit(x, y, z). → the area */
export function spread (flat, count, visit) {
  const sums = new Float64Array(flat.length / 9 + 1)
  for (let t = 0; t < flat.length / 9; t++) sums[t + 1] = sums[t] + areaOf(flat, 9 * t)
  const area = sums.at(-1)
  for (let k = 0, t = 0; k < count && area > 0; k++) {
    const want = (k + 0.5) / count * area
    while (sums[t + 1] < want) t++
    // Two steps that never fall into a pattern together; the far half of the square is folded back onto the triangle.
    let u = (0.5 + k * 0.7548776662466927) % 1, v = (0.5 + k * 0.5698402909980532) % 1
    if (u + v > 1) { u = 1 - u; v = 1 - v }
    const o = 9 * t, w = 1 - u - v
    visit(w * flat[o] + u * flat[o + 3] + v * flat[o + 6], w * flat[o + 1] + u * flat[o + 4] + v * flat[o + 7], w * flat[o + 2] + u * flat[o + 5] + v * flat[o + 8])
  }
  return area
}
