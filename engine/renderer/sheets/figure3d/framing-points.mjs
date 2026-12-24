// Geometry-space samples shared by every instance; transformed only when measuring a pose.
import { Box3, Vector3 } from 'three'
const saved = new WeakMap()
const BUDGET = 600
const scratch = new Vector3()

/** What is kept for a geometry: { flat: its points as x, y, z in a row, middle and half: their box }, or null. */
function samples (geometry) {
  const position = geometry.getAttribute('position')
  if (!position?.count) return null
  const prior = saved.get(geometry)
  if (prior?.attribute === position && prior.version === position.version) return prior
  const selected = new Set()
  if (position.count <= BUDGET) {
    for (let vertex = 0; vertex < position.count; vertex++) selected.add(vertex)
  } else {
    // Include extrema in axis and diagonal directions before filling across the mesh.
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) for (const dz of [-1, 0, 1]) {
      if (!(dx || dy || dz)) continue
      let best = -Infinity, index = 0
      for (let vertex = 0; vertex < position.count; vertex++) {
        const score = position.getX(vertex) * dx + position.getY(vertex) * dy + position.getZ(vertex) * dz
        if (score > best) { best = score; index = vertex }
      }
      selected.add(index)
    }
    const remaining = BUDGET - selected.size
    for (let slot = 0; slot < remaining; slot++) selected.add(Math.floor(slot * (position.count - 1) / Math.max(1, remaining - 1)))
  }
  // One corner is written once for every face that meets there: it counts once here.
  const points = new Map()
  for (const vertex of selected) {
    const point = [position.getX(vertex), position.getY(vertex), position.getZ(vertex)]
    points.set(point.join(), point)
  }
  const flat = new Float64Array([...points.values()].flat())
  const box = new Box3()
  for (const point of points.values()) box.expandByPoint(scratch.fromArray(point))
  const kept = { attribute: position, version: position.version, flat, middle: box.getCenter(new Vector3()), half: box.getSize(new Vector3()).multiplyScalar(0.5) }
  saved.set(geometry, kept)
  return kept
}

/** The points themselves, [x, y, z] each. */
export function framingPoints (geometry) {
  const { flat } = samples(geometry) || { flat: [] }
  return Array.from({ length: flat.length / 3 }, (_, n) => [flat[n * 3], flat[n * 3 + 1], flat[n * 3 + 2]])
}

/** Whether a piece placed by `transform` lies wholly inside `box`: then none of its points can widen it. */
export function liesInside (box, geometry, transform) {
  if (box.isEmpty()) return false
  const kept = samples(geometry)
  if (!kept) return false
  const { middle: m, half: h } = kept
  const e = transform.elements
  for (let k = 0; k < 3; k++) {
    const at = e[k] * m.x + e[k + 4] * m.y + e[k + 8] * m.z + e[k + 12]
    const out = Math.abs(e[k]) * h.x + Math.abs(e[k + 4]) * h.y + Math.abs(e[k + 8]) * h.z
    if (at - out < box.min.getComponent(k) || at + out > box.max.getComponent(k)) return false
  }
  return true
}

export function includeGeometry (box, geometry, transform) {
  const kept = samples(geometry)
  if (!kept) return box
  const { flat } = kept
  const { min, max } = box
  const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = transform.elements
  let x0 = min.x, y0 = min.y, z0 = min.z, x1 = max.x, y1 = max.y, z1 = max.z
  for (let n = 0; n < flat.length; n += 3) {
    const p = flat[n], q = flat[n + 1], r = flat[n + 2]
    const X = a * p + d * q + g * r + x, Y = b * p + e * q + h * r + y, Z = c * p + f * q + i * r + z
    if (X < x0) x0 = X
    if (X > x1) x1 = X
    if (Y < y0) y0 = Y
    if (Y > y1) y1 = Y
    if (Z < z0) z0 = Z
    if (Z > z1) z1 = Z
  }
  min.set(x0, y0, z0)
  max.set(x1, y1, z1)
  return box
}

// A single cuboid puts a round body's widest point at its nearest depth. Smaller depth slabs keep the
// conservative fit of a box without making the subject shrink to fit those empty foreground corners.
export function includeDepthSlices (slices, start, span, geometry, transform) {
  const { flat } = samples(geometry) || { flat: [] }
  for (let n = 0; n < flat.length; n += 3) {
    scratch.fromArray(flat, n).applyMatrix4(transform)
    const index = Math.max(0, Math.min(slices.length - 1, Math.floor((scratch.z - start) * slices.length / span)))
    slices[index].expandByPoint(scratch)
  }
}
