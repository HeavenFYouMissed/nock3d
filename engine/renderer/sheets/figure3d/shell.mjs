// shell.mjs — walls for the shape kernel (shapes.mjs): `shell` on any part, and the `patch` shape (a curved sheet
// through a grid of points).
//
// A shell is the part's surface, a second copy of it set inward by the wall's thickness and turned to face the other
// way, and, along every open border (an edge only one face has), a strip joining the two. A closed part comes out
// hollow (the cut-away shows its wall and the empty inside); a sheet (a half sphere's dome, a patch) comes out as a
// solid plate with a rim. Points that share a place (a seam, a hard edge) move together, so the wall never splits.
// Each place moves so that every face meeting there moves in by the same thickness (the faces' planes solved together,
// least squares), so the wall is as thick at a hard rim or a corner as on a flat side.
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Matrix3, Vector3 } from 'three'

/** The geometry with a wall `thickness` thick: a new indexed geometry with position, normal and uv. */
export function shellOf (geometry, thickness) {
  const position = geometry.attributes.position
  const normal = geometry.attributes.normal
  const uv = geometry.attributes.uv
  const n = position.count
  const index = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: n }, (_, i) => i)
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const box = geometry.boundingBox
  const span = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z, 1e-6)
  const q = 2e4 / span
  // Weld by place.
  const weld = new Int32Array(n)
  const ids = new Map()
  const places = []
  for (let i = 0; n > i; i += 1) {
    const key = `${Math.round(position.getX(i) * q)},${Math.round(position.getY(i) * q)},${Math.round(position.getZ(i) * q)}`
    let id = ids.get(key)
    if (id === undefined) {
      id = places.length
      ids.set(key, id)
      places.push({ at: new Vector3().fromBufferAttribute(position, i), m: new Array(9).fill(0), w: 0, sum: new Vector3() })
    }
    weld[i] = id
  }
  // Every face's unit normal, weighted by its angle at each corner, gathered at the corner's place: m = Σ w·n·nᵀ.
  const triangles = []
  const e1 = new Vector3(); const e2 = new Vector3(); const f = new Vector3()
  for (let t = 0; t + 2 < index.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]]
    const w = tri.map(i => weld[i])
    if (w[0] === w[1] || w[1] === w[2] || w[0] === w[2]) continue
    const p = w.map(id => places[id].at)
    f.subVectors(p[1], p[0]).cross(e2.subVectors(p[2], p[0]))
    if (f.lengthSq() < 1e-30) continue
    f.normalize()
    for (let k = 0; 3 > k; k += 1) {
      e1.subVectors(p[(k + 1) % 3], p[k]); e2.subVectors(p[(k + 2) % 3], p[k])
      const angle = e1.angleTo(e2)
      const place = places[w[k]]
      const v = [f.x, f.y, f.z]
      for (let r = 0; 3 > r; r += 1) for (let c = 0; 3 > c; c += 1) place.m[r * 3 + c] += angle * v[r] * v[c]
      place.w += angle
      place.sum.addScaledVector(f, angle)
    }
    triangles.push(tri)
  }
  // Each place moves by d with every face's plane moved in by the thickness: m·d = thickness·Σ w·n (a little held
  // towards none along the ways no face constrains, and never more than three walls deep at a sharp point).
  const solve = new Matrix3(); const step = new Vector3()
  const inward = places.map(place => {
    if (place.w === 0) return new Vector3()
    const m = place.m.slice()
    const hold = place.w * 1e-3
    m[0] += hold; m[4] += hold; m[8] += hold
    solve.set(...m)
    if (Math.abs(solve.determinant()) < 1e-18) return place.sum.clone().normalize().multiplyScalar(-thickness)
    step.copy(place.sum).multiplyScalar(thickness).applyMatrix3(solve.invert())
    if (step.length() > thickness * 3) step.setLength(thickness * 3)
    return step.clone().negate()
  })

  const out = { position: [], normal: [], uv: [] }
  const put = (p, nx, ny, nz, u, v) => { out.position.push(...p.toArray()); out.normal.push(nx, ny, nz); out.uv.push(u, v); return out.position.length / 3 - 1 }
  const own = new Vector3()
  // The outside as it was (vertices 0…n-1), the inside set in (n…2n-1), normals turned round.
  for (let i = 0; n > i; i += 1) put(own.fromBufferAttribute(position, i), normal ? normal.getX(i) : 0, normal ? normal.getY(i) : 0, normal ? normal.getZ(i) : 0, uv?.getX(i) ?? 0, uv?.getY(i) ?? 0)
  for (let i = 0; n > i; i += 1) put(own.fromBufferAttribute(position, i).add(inward[weld[i]]), normal ? -normal.getX(i) : 0, normal ? -normal.getY(i) : 0, normal ? -normal.getZ(i) : 0, uv?.getX(i) ?? 0, uv?.getY(i) ?? 0)
  const faces = []
  for (const [a, b, c] of triangles) faces.push(a, b, c, n + a, n + c, n + b)
  // The open borders, each kept the way its one face runs along it (from → to), closed by a strip.
  const edges = new Map()
  for (const tri of triangles) {
    for (let k = 0; 3 > k; k += 1) {
      const from = tri[k]; const to = tri[(k + 1) % 3]
      const key = weld[from] < weld[to] ? `${weld[from]}:${weld[to]}` : `${weld[to]}:${weld[from]}`
      const seen = edges.get(key)
      if (seen) seen.uses++
      else edges.set(key, { from, to, uses: 1 })
    }
  }
  const A = new Vector3(); const B = new Vector3(); const Ai = new Vector3(); const Bi = new Vector3(); const facing = new Vector3()
  for (const { from, to, uses } of edges.values()) {
    if (uses !== 1) continue
    A.fromBufferAttribute(position, from); B.fromBufferAttribute(position, to)
    Ai.copy(A).add(inward[weld[from]]); Bi.copy(B).add(inward[weld[to]])
    // Two triangles facing out across the border: (B, A, A inside) and (B, A inside, B inside).
    facing.subVectors(A, B).cross(e1.subVectors(Ai, B)).normalize()
    const [b0, a0, ai, bi] = [B, A, Ai, Bi].map((p, k) => put(p, facing.x, facing.y, facing.z, k === 1 || k === 2 ? 1 : 0, k >= 2 ? 1 : 0))
    faces.push(b0, a0, ai, b0, ai, bi)
  }
  const shell = new BufferGeometry()
  shell.setAttribute('position', new BufferAttribute(new Float32Array(out.position), 3))
  shell.setAttribute('normal', new BufferAttribute(new Float32Array(out.normal), 3))
  shell.setAttribute('uv', new BufferAttribute(new Float32Array(out.uv), 2))
  shell.setIndex(faces)
  return shell
}

/** How thick a wall may be: a quarter of the part's middle size, so the inside never pushes through itself. */
export function wallLimit (geometry) {
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const size = geometry.boundingBox.getSize(new Vector3())
  return [size.x, size.y, size.z].sort((a, b) => a - b)[1] * 0.25
}

/**
 * A sheet through rows of points ([[x, y, z], …] each row, every row as long as the shortest), drawn smooth through
 * them (a centripetal spline along each row, then down each column) at `across` × `down` points. Open: shapes.mjs gives
 * it its wall.
 */
export function patchSheet (rows, across, down) {
  const width = Math.min(...rows.map(row => row.length))
  const grid = rows.map(row => row.slice(0, width).map(([x, y, z]) => new Vector3(x, y, z)))
  const along = (points, count) => {
    if (points.length === count) return points
    const curve = new CatmullRomCurve3(points, false, 'centripetal')
    return Array.from({ length: count }, (_, k) => curve.getPoint(k / (count - 1)))
  }
  const wide = grid.map(row => along(row, across))
  const cols = Array.from({ length: across }, (_, i) => along(wide.map(row => row[i]), down))
  const positions = new Float32Array(across * down * 3)
  const uvs = new Float32Array(across * down * 2)
  for (let j = 0; down > j; j += 1) {
    for (let i = 0; across > i; i += 1) {
      const p = cols[i][j]
      positions.set([p.x, p.y, p.z], (j * across + i) * 3)
      uvs.set([i / (across - 1), j / (down - 1)], (j * across + i) * 2)
    }
  }
  const index = []
  for (let j = 0; down - 1 > j; j += 1) {
    for (let i = 0; across - 1 > i; i += 1) {
      const a = j * across + i; const b = a + across
      index.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }
  const sheet = new BufferGeometry()
  sheet.setAttribute('position', new BufferAttribute(positions, 3))
  sheet.setAttribute('uv', new BufferAttribute(uvs, 2))
  sheet.setIndex(index)
  sheet.computeVertexNormals()
  return sheet
}
