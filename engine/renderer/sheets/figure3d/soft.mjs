// soft.mjs — soft, organic parts for the shape kernel (shapes.mjs `blob`). Our own code.
// No WebGL: it runs in node for the tests.
//
// Two kinds of blob:
// - Melted: balls ([x, y, z, radius]) and sticks ([startX, startY, startZ, endX, endY, endZ, radius, end radius]) run together into one
//   smooth body (a heart, a kidney, a tooth, a cell budding, vessels joining a chamber). Each one is a distance to its
//   surface; they are joined by a smooth minimum, whose `blend` is how wide the melt between them is. The body is the
//   field's zero surface, meshed by surface nets on a grid: a point in each grid cell the surface crosses (the mean of
//   where it crosses that cell's edges) and a four-sided face across each grid edge it crosses, turned to face out
//   (the field is negative inside). Normals come from the field's slope. A ball or stick only touches the grid cells
//   near it, so a body of many parts costs little more than one of few.
// - Lumpy: a ball (or an ellipsoid by `size`) pushed in and out a little by a smooth seeded noise (a rock, a cloud, a
//   potato, a cell). The same seed always gives the same lumps.
// Both are closed, faced outward.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

/** The primitives as written → a flat list: { stick, ax, ay, az, deltaX, deltaY, deltaZ, inv, r1, r2 }. */
function primitivesOf (balls = [], sticks = []) {
  const list = []
  for (const b of balls) {
    const [x, y, z, r] = b
    if ([x, y, z, r].every(Number.isFinite) && r > 0) list.push({ stick: false, ax: x, ay: y, az: z, deltaX: 0, deltaY: 0, deltaZ: 0, inv: 0, r1: r, r2: r })
  }
  for (const s of sticks) {
    const [startX, startY, startZ, endX, endY, endZ, r1, r2 = r1] = s
    if (![startX, startY, startZ, endX, endY, endZ, r1].every(Number.isFinite) || r1 <= 0) continue
    const deltaX = endX - startX; const deltaY = endY - startY; const deltaZ = endZ - startZ
    const len2 = deltaX * deltaX + deltaY * deltaY + deltaZ * deltaZ
    list.push({ stick: true, ax: startX, ay: startY, az: startZ, deltaX, deltaY, deltaZ, inv: len2 > 1e-12 ? 1 / len2 : 0, r1, r2: Number.isFinite(r2) && r2 > 0 ? r2 : r1 })
  }
  return list
}

/** Signed distance from (x, y, z) to one primitive's surface (a tapered stick's is close enough for meshing). */
function distanceTo (p, x, y, z) {
  const offsetX = x - p.ax; const offsetY = y - p.ay; const offsetZ = z - p.az
  if (!p.stick) return Math.sqrt(offsetX * offsetX + offsetY * offsetY + offsetZ * offsetZ) - p.r1
  let t = (offsetX * p.deltaX + offsetY * p.deltaY + offsetZ * p.deltaZ) * p.inv
  t = t < 0 ? 0 : (t > 1 ? 1 : t)
  const nearestX = offsetX - p.deltaX * t; const nearestY = offsetY - p.deltaY * t; const nearestZ = offsetZ - p.deltaZ * t
  return Math.sqrt(nearestX * nearestX + nearestY * nearestY + nearestZ * nearestZ) - (p.r1 + (p.r2 - p.r1) * t)
}

/** The smooth minimum of two distances: their minimum, pulled in by up to blend/4 where they are within blend. */
function smoothMin (a, b, blend) {
  if (blend <= 0) return a < b ? a : b
  const gap = Math.abs(a - b)
  if (gap >= blend) return a < b ? a : b
  const h = (blend - gap) / blend
  return (a < b ? a : b) - h * h * blend / 4
}

const FAR = 1e9

/**
 * Melted balls and sticks as one closed body. `cells`: grid cells along its longest side. `blend` (default: about
 * two fifths of the parts' mean radius). Returns null when nothing usable was written.
 */
export function meltedBody ({ balls, sticks, blend }, cells) {
  const parts = primitivesOf(balls, sticks)
  if (!parts.length) return null
  const mean = parts.reduce((sum, p) => sum + (p.r1 + p.r2) / 2, 0) / parts.length
  const melt = Number.isFinite(blend) ? Math.max(0, Math.min(blend, mean * 3)) : mean * 0.4
  const lowerBound = [Infinity, Infinity, Infinity]; const upperBound = [-Infinity, -Infinity, -Infinity]
  for (const p of parts) {
    const reach = Math.max(p.r1, p.r2)
    const ends = [[p.ax, p.ay, p.az], [p.ax + p.deltaX, p.ay + p.deltaY, p.az + p.deltaZ]]
    for (const e of ends) for (let k = 0; 3 > k; k += 1) { lowerBound[k] = Math.min(lowerBound[k], e[k] - reach); upperBound[k] = Math.max(upperBound[k], e[k] + reach) }
  }
  // Room round it for the melt to swell the body, and two cells more so the surface never meets the grid's edge.
  const longest = Math.max(upperBound[0] - lowerBound[0], upperBound[1] - lowerBound[1], upperBound[2] - lowerBound[2])
  const step = longest / cells
  const pad = melt * 0.5 + step * 2
  for (let k = 0; 3 > k; k += 1) { lowerBound[k] -= pad; upperBound[k] += pad }
  const n = [0, 1, 2].map(k => Math.max(3, Math.ceil((upperBound[k] - lowerBound[k]) / step) + 1))
  const [nx, ny, nz] = n
  const field = new Float32Array(nx * ny * nz).fill(FAR)
  const at = (i, j, k) => i + nx * (j + ny * k)
  // Each primitive touches only the grid points near it (its reach, the melt and three cells, enough for the slope
  // round every crossed cell); further out it cannot change which side of the surface a point is on.
  for (const p of parts) {
    const reach = Math.max(p.r1, p.r2) + melt + step * 3
    const box = [[p.ax, p.ax + p.deltaX], [p.ay, p.ay + p.deltaY], [p.az, p.az + p.deltaZ]].map(([a, b], k) => [
      Math.max(0, Math.floor((Math.min(a, b) - reach - lowerBound[k]) / step)),
      Math.min(n[k] - 1, Math.ceil((Math.max(a, b) + reach - lowerBound[k]) / step))
    ])
    for (let k = box[2][0]; k <= box[2][1]; k++) {
      const z = lowerBound[2] + k * step
      for (let j = box[1][0]; j <= box[1][1]; j++) {
        const y = lowerBound[1] + j * step
        for (let i = box[0][0]; i <= box[0][1]; i++) {
          const index = at(i, j, k)
          const d = distanceTo(p, lowerBound[0] + i * step, y, z)
          field[index] = field[index] >= FAR ? d : smoothMin(field[index], d, melt)
        }
      }
    }
  }
  return surfaceNets(field, n, lowerBound, step)
}

// A cube's corners (bit 0 x, bit 1 y, bit 2 z) and its twelve edges as corner pairs.
const CORNERS = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]

/** The zero surface of a sampled field (negative inside) as an indexed, outward-facing mesh. */
export function surfaceNets (field, [nx, ny, nz], lowerBound, step) {
  const at = (i, j, k) => i + nx * (j + ny * k)
  const cellIndex = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1)
  const cellAt = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k)
  const positions = []; const normals = []
  const value = new Float32Array(8)
  // The field's slope at a grid point (central differences, one-sided at the grid's edge).
  const slope = (i, j, k, out) => {
    const f = (a, b, c) => field[at(a, b, c)]
    const sx = i > 0 && i < nx - 1 ? (f(i + 1, j, k) - f(i - 1, j, k)) / 2 : (i > 0 ? f(i, j, k) - f(i - 1, j, k) : f(i + 1, j, k) - f(i, j, k))
    const sy = j > 0 && j < ny - 1 ? (f(i, j + 1, k) - f(i, j - 1, k)) / 2 : (j > 0 ? f(i, j, k) - f(i, j - 1, k) : f(i, j + 1, k) - f(i, j, k))
    const sz = k > 0 && k < nz - 1 ? (f(i, j, k + 1) - f(i, j, k - 1)) / 2 : (k > 0 ? f(i, j, k) - f(i, j, k - 1) : f(i, j, k + 1) - f(i, j, k))
    out[0] = sx; out[1] = sy; out[2] = sz
  }
  const g = [0, 0, 0]
  for (let k = 0; nz - 1 > k; k += 1) {
    for (let j = 0; ny - 1 > j; j += 1) {
      for (let i = 0; nx - 1 > i; i += 1) {
        let below = 0
        for (let c = 0; 8 > c; c += 1) { value[c] = field[at(i + CORNERS[c][0], j + CORNERS[c][1], k + CORNERS[c][2])]; if (value[c] < 0) below++ }
        if (below === 0 || below === 8) continue
        // Where the surface crosses this cell's edges, averaged: the cell's point (in cell units).
        let sx = 0; let sy = 0; let sz = 0; let crossings = 0
        for (const [a, b] of EDGES) {
          const va = value[a]; const vb = value[b]
          if ((va < 0) === (vb < 0)) continue
          const t = va / (va - vb)
          sx += CORNERS[a][0] + (CORNERS[b][0] - CORNERS[a][0]) * t
          sy += CORNERS[a][1] + (CORNERS[b][1] - CORNERS[a][1]) * t
          sz += CORNERS[a][2] + (CORNERS[b][2] - CORNERS[a][2]) * t
          crossings++
        }
        const u = sx / crossings; const v = sy / crossings; const w = sz / crossings
        // Its normal: the slope at the cell's corners, blended by where the point sits (trilinear).
        let gx = 0; let gy = 0; let gz = 0
        for (let c = 0; 8 > c; c += 1) {
          const [ci, cj, ck] = CORNERS[c]
          const weight = (ci ? u : 1 - u) * (cj ? v : 1 - v) * (ck ? w : 1 - w)
          slope(i + ci, j + cj, k + ck, g)
          gx += g[0] * weight; gy += g[1] * weight; gz += g[2] * weight
        }
        const length = Math.hypot(gx, gy, gz) || 1
        cellIndex[cellAt(i, j, k)] = positions.length / 3
        positions.push(lowerBound[0] + (i + u) * step, lowerBound[1] + (j + v) * step, lowerBound[2] + (k + w) * step)
        normals.push(gx / length, gy / length, gz / length)
      }
    }
  }
  // A face across every grid edge the surface crosses, made of the four cells round that edge. Seen from the outside
  // (the edge's end that is outside), the cells go round counter-clockwise.
  const index = []
  const face = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) index.push(...[a, c, b], ...[a, d, c])
    else index.push(...[a, b, c], ...[a, c, d])
  }
  const cell = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) ? -1 : cellIndex[cellAt(i, j, k)]
  for (let k = 0; nz > k; k += 1) {
    for (let j = 0; ny > j; j += 1) {
      for (let i = 0; nx > i; i += 1) {
        const inside = field[at(i, j, k)] < 0
        // Along x: the cells round it lie in the y-z plane (y, then z, turns toward +x).
        if (i < nx - 1 && (field[at(i + 1, j, k)] < 0) !== inside) face(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k), !inside)
        // Along y: in the z-x plane.
        if (j < ny - 1 && (field[at(i, j + 1, k)] < 0) !== inside) face(cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1), !inside)
        // Along z: in the x-y plane.
        if (k < nz - 1 && (field[at(i, j, k + 1)] < 0) !== inside) face(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k), !inside)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setIndex(positions.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(index), 1) : new BufferAttribute(new Uint16Array(index), 1))
  return geometry
}

/** A small seeded random source (the same seed, the same numbers). */
function seeded (seed) {
  let s = (Math.floor(seed) * 2654435761 + 1013904223) >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * A lumpy ball of radii rx, ry, rz: a subdivided icosahedron whose points are pushed out or in by up to `lumps` of
 * their distance (a sum of a few waves in seeded directions, so it is smooth and the same every time).
 */
export function lumpyBody ({ rx, ry, rz, lumps, seed }, detail) {
  const ball = new IcosahedronGeometry(1, detail)
  ball.deleteAttribute('normal')
  ball.deleteAttribute('uv')
  const geometry = mergeVertices(ball)
  ball.dispose()
  const random = seeded(seed)
  const waves = Array.from({ length: 5 }, () => {
    const a = random() * Math.PI * 2; const b = Math.acos(2 * random() - 1)
    return { x: Math.sin(b) * Math.cos(a), y: Math.cos(b), z: Math.sin(b) * Math.sin(a), f: 1.6 + random() * 2.2, phase: random() * Math.PI * 2 }
  })
  const position = geometry.attributes.position
  for (let i = 0; position.count > i; i += 1) {
    const x = position.getX(i); const y = position.getY(i); const z = position.getZ(i)
    let bump = 0
    for (const w of waves) bump += Math.sin((x * w.x + y * w.y + z * w.z) * w.f + w.phase)
    const k = 1 + lumps * bump / waves.length * 1.6
    position.setXYZ(i, x * rx * k, y * ry * k, z * rz * k)
  }
  geometry.computeVertexNormals()
  return geometry
}
