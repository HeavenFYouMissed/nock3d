// terrain.mjs — the ground as a block of land: a grid of heights with sides and a bottom, closed so the cut-away and
// the blueprint treat it like any other solid. No WebGL here (it runs in node for the tests).
//
// A flat board's slab, its ground tiles and its water are blocks too when the scene ripples (ripple.mjs): a box has
// two corners a side, and a wave pushed through its vertices would show nothing. The grid is fine enough for a wave
// (about 64 cells along the longer side, fewer at lower detail), and the block's lines are its own rims, cut at every
// cell, so they bend with the wave in the blueprint too. Its edges are written here (edgeQuads), never searched for:
// buildEdges would weld and compare every facet of the grid.
import { BufferAttribute, BufferGeometry } from 'three'
import { noise } from './nature.mjs'
import { smoothRoute, TERRAIN_LOOKS } from './terrain-kinds.mjs'

const pack = v => Math.max(-127, Math.min(127, Math.round(v * 127)))
const CORNERS = [[-1, 0], [1, 0], [-1, 1], [1, 1]]

/**
 * Lines as the blueprint's line geometry (the layout blueprint.mjs buildEdges writes): 4 vertices per segment, a quad
 * the line shader widens on screen. `segments`: flat array, 7 numbers each (ax, ay, az, bx, by, bz, kind: 2 a crease,
 * always drawn; 4 a lighter form line). The drawing-in sweep runs up the block, from `minY` to `maxY`.
 */
export function edgeQuads (segments, minY, maxY) {
  const total = segments.length / 7
  const ends = new Float32Array(total * 12)
  const others = new Float32Array(total * 12)
  const n1 = new Int8Array(total * 12)
  const n2 = new Int8Array(total * 12)
  const meta = new Float32Array(total * 16)
  const indices = total * 4 > 65535 ? new Uint32Array(total * 6) : new Uint16Array(total * 6)
  const tall = Math.max(maxY - minY, 1e-9)
  for (let k = 0; k < total; k++) {
    const s = k * 7
    const a = [segments[s], segments[s + 1], segments[s + 2]]
    const b = [segments[s + 3], segments[s + 4], segments[s + 5]]
    const kind = segments[s + 6]
    const heights = [(a[1] - minY) / tall, (b[1] - minY) / tall]
    for (let corner = 0; corner < 4; corner++) {
      const v = k * 4 + corner
      ends.set(a, v * 3)
      others.set(b, v * 3)
      n1[v * 3 + 1] = pack(1); n2[v * 3 + 1] = pack(1)
      meta.set([CORNERS[corner][0], CORNERS[corner][1], heights[CORNERS[corner][1]], kind], v * 4)
    }
    indices.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 2, k * 4 + 1, k * 4 + 3], k * 6)
  }
  const out = new BufferGeometry()
  out.setAttribute('position', new BufferAttribute(ends, 3))
  out.setAttribute('figOther', new BufferAttribute(others, 3))
  out.setAttribute('figN1', new BufferAttribute(n1, 3, true))
  out.setAttribute('figN2', new BufferAttribute(n2, 3, true))
  out.setAttribute('figMeta', new BufferAttribute(meta, 4))
  out.setIndex(new BufferAttribute(indices, 1))
  out.computeBoundingBox()
  out.computeBoundingSphere()
  out.userData.edges = total
  return out
}

/** How many cells a block of w × d gets along each side: about `cells` along the longer one, square-ish cells. */
export function blockCells (w, d, cells = 64) {
  const long = Math.max(w, d)
  const nx = Math.max(2, Math.round(cells * w / long))
  const nz = Math.max(2, Math.round(cells * d / long))
  return [nx, nz]
}

/**
 * A closed block w × d, centred on the origin: its top a grid of nx × nz cells at `top[j * (nx + 1) + i]` (local y;
 * a number for a flat top), its bottom flat at `bottom`, four walls between. `colors` (optional, 3 per top vertex, linear
 * RGB) colour the top; the walls and bottom take `side` (a darker earth). Returns a geometry with position, normal, uv,
 * inkNormal (and color), and its lines in userData.lines: the top's rim, the bottom's rim and the four corners, cut at
 * every cell.
 */
export function blockGeometry ({ w, d, nx, nz, top, bottom, colors = null, side = null, lines = true }) {
  const flat = typeof top === 'number'
  const H = (i, j) => (flat ? top : top[j * (nx + 1) + i])
  const X = i => -w / 2 + (w * i) / nx
  const Z = j => -d / 2 + (d * j) / nz
  const topCount = (nx + 1) * (nz + 1)
  const wallCount = 2 * (nx + 1) * 2 + 2 * (nz + 1) * 2
  const count = topCount * 2 + wallCount
  const position = new Float32Array(count * 3)
  const normal = new Float32Array(count * 3)
  const uv = new Float32Array(count * 2)
  const color = colors ? new Float32Array(count * 3) : null
  const index = []
  let v = 0
  const put = (x, y, z, nxv, nyv, nzv, u, w2, rgb) => {
    position[v * 3] = x; position[v * 3 + 1] = y; position[v * 3 + 2] = z
    normal[v * 3] = nxv; normal[v * 3 + 1] = nyv; normal[v * 3 + 2] = nzv
    uv[v * 2] = u; uv[v * 2 + 1] = w2
    if (color && rgb) { color[v * 3] = rgb[0]; color[v * 3 + 1] = rgb[1]; color[v * 3 + 2] = rgb[2] }
    return v++
  }
  const sideRgb = side || [0.3, 0.26, 0.22]
  // The top: normals from the heights (central differences).
  const dx = w / nx
  const dz = d / nz
  const top0 = v
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const gx = (H(Math.min(nx, i + 1), j) - H(Math.max(0, i - 1), j)) / ((Math.min(nx, i + 1) - Math.max(0, i - 1)) * dx)
      const gz = (H(i, Math.min(nz, j + 1)) - H(i, Math.max(0, j - 1))) / ((Math.min(nz, j + 1) - Math.max(0, j - 1)) * dz)
      const len = Math.hypot(gx, 1, gz)
      const c = colors ? [colors[(j * (nx + 1) + i) * 3], colors[(j * (nx + 1) + i) * 3 + 1], colors[(j * (nx + 1) + i) * 3 + 2]] : null
      put(X(i), H(i, j), Z(j), -gx / len, 1 / len, -gz / len, i / nx, 1 - j / nz, c)
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = top0 + j * (nx + 1) + i
      const b = a + 1
      const c = a + (nx + 1)
      const e = c + 1
      index.push(a, c, b, b, c, e)
    }
  }
  // The bottom, facing down: a fan from its middle to the walls' foot (never seen; a grid there would double the count).
  const ring = []
  for (let i = 0; i <= nx; i++) ring.push([i, 0])
  for (let j = 1; j <= nz; j++) ring.push([nx, j])
  for (let i = nx - 1; i >= 0; i--) ring.push([i, nz])
  for (let j = nz - 1; j >= 1; j--) ring.push([0, j])
  const middle = put(0, bottom, 0, 0, -1, 0, 0.5, 0.5, sideRgb)
  const foot = v
  for (const [i, j] of ring) put(X(i), bottom, Z(j), 0, -1, 0, i / nx, 1 - j / nz, sideRgb)
  for (let k = 0; k < ring.length; k++) index.push(middle, foot + k, foot + (k + 1) % ring.length)
  // The walls: a strip along each edge, from the top's rim down to the bottom.
  const wall = (cells, at, outward) => {
    const start = v
    for (let k = 0; k <= cells; k++) {
      const [x, z, h] = at(k)
      put(x, h, z, outward[0], 0, outward[1], k / cells, 1, sideRgb)
      put(x, bottom, z, outward[0], 0, outward[1], k / cells, 0, sideRgb)
    }
    for (let k = 0; k < cells; k++) {
      const a = start + k * 2
      const b = a + 1
      const c = a + 2
      const e = a + 3
      // Facing out: the strips all run towards +x or +z, so the back (-z) and right (+x) walls wind the other way.
      if (outward[1] < 0 || outward[0] > 0) index.push(a, c, b, c, e, b)
      else index.push(a, b, c, c, b, e)
    }
  }
  wall(nx, k => [X(k), -d / 2, H(k, 0)], [0, -1]) // back (-z)
  wall(nx, k => [X(k), d / 2, H(k, nz)], [0, 1]) // front (+z)
  wall(nz, k => [-w / 2, Z(k), H(0, k)], [-1, 0]) // left (-x)
  wall(nz, k => [w / 2, Z(k), H(nx, k)], [1, 0]) // right (+x)

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position.subarray(0, v * 3), 3))
  geometry.setAttribute('normal', new BufferAttribute(normal.subarray(0, v * 3), 3))
  geometry.setAttribute('uv', new BufferAttribute(uv.subarray(0, v * 2), 2))
  geometry.setAttribute('inkNormal', new BufferAttribute(normal.slice(0, v * 3), 3))
  if (color) geometry.setAttribute('color', new BufferAttribute(color.subarray(0, v * 3), 3))
  geometry.setIndex(new BufferAttribute(v > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1))
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  if (lines) {
    let minY = bottom
    let maxY = bottom
    for (let i = 0; i < topCount; i++) maxY = Math.max(maxY, position[i * 3 + 1])
    const segs = []
    const seg = (a, b, kind = 2) => segs.push(a[0], a[1], a[2], b[0], b[1], b[2], kind)
    const rim = (cells, at) => { for (let k = 0; k < cells; k++) { const [x0, z0, h0] = at(k); const [x1, z1, h1] = at(k + 1); seg([x0, h0, z0], [x1, h1, z1]); seg([x0, bottom, z0], [x1, bottom, z1]) } }
    rim(nx, k => [X(k), -d / 2, H(k, 0)])
    rim(nx, k => [X(k), d / 2, H(k, nz)])
    rim(nz, k => [-w / 2, Z(k), H(0, k)])
    rim(nz, k => [w / 2, Z(k), H(nx, k)])
    for (const [i, j] of [[0, 0], [nx, 0], [0, nz], [nx, nz]]) seg([X(i), bottom, Z(j)], [X(i), H(i, j), Z(j)])
    geometry.userData.lines = edgeQuads(segs, minY, maxY)
    geometry.userData.formLines = null
  }
  return geometry
}

/** A flat block (a board's slab, a ground tile, the water) of w × h × d, tessellated for a ripple. */
export function sheetGeometry ({ w, h, d, cells = 64 }) {
  const [nx, nz] = blockCells(w, d, cells)
  return blockGeometry({ w, d, nx, nz, top: h / 2, bottom: -h / 2 })
}

// ---- the land: heights from a few written fields ------------------------------------------------------------------
//
// The figure writes a few fields on the board (board.terrain: hills, plateaus, cliffs,
// valleys, rivers, lakes, a sea level, a seed and how rough the rest is); this turns them into a grid of heights, the
// water that sits in it, its colours (natural or a heat map), its contour lines for the blueprint and a field of points
// (after taylorallenux's particle landscape, MIT: a dense grid of points over the heights, each
// coloured by its height, written here from scratch). Everything is in the board's own space (its middle at 0, 0).

export { TERRAIN_LOOKS }

// The heat map's ramp: one warm hue, dark (low ground, falling back into the dark stage) to light (the tops), even
// steps of lightness (OKLCH L 0.34 to 0.94), so a legend reads it as more and less (dataviz: sequential, one hue).
export const HEAT_RAMP = Object.freeze(['#562a1a', '#833a1a', '#ae4e1a', '#d16d23', '#e99541', '#f7bf77', '#fbe9c6'])
// The natural look's ground: under water, beach, grass, forest, rock, snow.
export const LAND_INK = Object.freeze({ bed: '#5b4d39', beach: '#cdb57e', grass: '#5f8d3c', forest: '#3d672c', rock: '#7b746a', cliff: '#6a6157', snow: '#eef2f5' })

const unit = x => (x < 0 ? 0 : x > 1 ? 1 : x)
const ease = (a, b, x) => { const t = unit((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t
const toLinear = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const rgbOf = hex => [1, 3, 5].map(k => toLinear(parseInt(hex.slice(k, k + 2), 16) / 255))
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]

/** A smooth random value in -1..1 on an integer lattice, the same for the same seed (our own hash). */
function lattice (seed, i, j) {
  let h = Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ Math.imul((seed | 0) + 0x9e37, 0x3c6ef372)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  h ^= h >>> 15
  return ((h >>> 0) / 4294967295) * 2 - 1
}
/** Value noise: the lattice blended with a quintic fade, -1..1. */
export function valueNoise (seed, x, z) {
  const i = Math.floor(x)
  const j = Math.floor(z)
  const fx = x - i
  const fz = z - j
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const v = fz * fz * fz * (fz * (fz * 6 - 15) + 10)
  const a = lattice(seed, i, j)
  const b = lattice(seed, i + 1, j)
  const c = lattice(seed, i, j + 1)
  const e = lattice(seed, i + 1, j + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v
}
/** Layers of it, each finer and fainter: rolling ground with detail on it, -1..1. */
export function layered (seed, x, z, layers = 4) {
  let total = 0
  let weight = 0.5
  let spread = 1
  let sum = 0
  for (let k = 0; k < layers; k++) {
    total += weight * valueNoise(seed + k * 131, x * spread + k * 17.3, z * spread - k * 9.1)
    sum += weight
    weight *= 0.5
    spread *= 2.07
  }
  return total / sum
}

const lengthsOf = line => { const out = [0]; for (let k = 1; k < line.length; k++) out.push(out[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1])); return out }

/**
 * How far each point of a grid is from a line of points, and how far along the line its nearest point is (0..1), out
 * to `reach` (Infinity beyond). Each segment visits only the grid points near it.
 */
function distanceGrid (line, lengths, reach, { nx, nz, w, d }) {
  const row = nx + 1
  const dist = new Float32Array(row * (nz + 1)).fill(Infinity)
  const along = new Float32Array(row * (nz + 1))
  const total = lengths[lengths.length - 1] || 1
  for (let k = 0; k < line.length - 1; k++) {
    const [ax, az] = line[k]
    const [bx, bz] = line[k + 1]
    const dx = bx - ax
    const dz = bz - az
    const len2 = dx * dx + dz * dz || 1e-12
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach + w / 2) / w * nx))
    const i1 = Math.min(nx, Math.ceil((Math.max(ax, bx) + reach + w / 2) / w * nx))
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - reach + d / 2) / d * nz))
    const j1 = Math.min(nz, Math.ceil((Math.max(az, bz) + reach + d / 2) / d * nz))
    for (let j = j0; j <= j1; j++) {
      const z = -d / 2 + (d * j) / nz
      for (let i = i0; i <= i1; i++) {
        const x = -w / 2 + (w * i) / nx
        const t = unit(((x - ax) * dx + (z - az) * dz) / len2)
        const gap = Math.hypot(ax + dx * t - x, az + dz * t - z)
        const cell = j * row + i
        if (gap < dist[cell] && gap <= reach) { dist[cell] = gap; along[cell] = lerp(lengths[k], lengths[k + 1], t) / total }
      }
    }
  }
  return { dist, along }
}

/**
 * The written terrain → every field with its default, in the board's space. `size`: the board's [w, d]; `at`: its
 * middle [x, z] (written places are the scene's; they are moved into the board's own space here).
 */
export function resolveTerrain (written = {}, size = [10, 10], at = [0, 0]) {
  const [w, d] = size
  const span = Math.min(w, d)
  const height = written.height ?? span * 0.16
  const here = p => [p[0] - at[0], p[1] - at[1]]
  return {
    look: TERRAIN_LOOKS.includes(written.look) ? written.look : 'natural',
    seed: Math.round(written.seed ?? 7),
    height,
    roughness: unit(written.roughness ?? 0.45),
    hills: (written.hills || []).map(h => ({ at: here(h.at), height: h.height ?? height, size: h.size ?? span * 0.2 })),
    plateaus: (written.plateaus || []).map(p => ({ at: here(p.at), height: p.height ?? height * 0.6, size: p.size ?? span * 0.14 })),
    cliffs: (written.cliffs || []).map(c => ({ from: here(c.from), to: here(c.to), height: c.height ?? height * 0.5, high: c.high ? here(c.high) : null })),
    valleys: (written.valleys || []).map(v => ({ route: v.route.map(here), width: v.width ?? span * 0.12, depth: v.depth ?? height * 0.5 })),
    rivers: (written.rivers || []).map(r => ({ route: r.route.map(here), width: r.width ?? span * 0.035, depth: r.depth ?? height * 0.22 })),
    lakes: (written.lakes || []).map(l => ({ at: here(l.at), size: l.size ?? span * 0.1, depth: l.depth ?? height * 0.25 })),
    sea: Number.isFinite(written.water) ? written.water : null,
    contours: written.contours !== false,
    fill: written.fill === true,
    picture: typeof written.picture === 'string' ? written.picture : null,
    invert: written.invert === true,
    span, size: [w, d]
  }
}

const fields = new Map() // the last few terrains made (the build asks for the same one for the land and its water)

// Land from a picture (any image as a heightmap, bright = high): a
// picture by name (terrain-picture.mjs nameTerrainPicture) turned into a grid of
// brightness 0..1 by terrain-picture.mjs in the renderer, kept here by name. Until it is in, the land is the written
// fields alone; once it is, the stage builds the land again (index.mjs).
const pictures = new Map() // name → { w, h, data: Float32Array (0..1, row by row), stamp }
let stamps = 0
/** Keeps a picture's brightness grid under `name` (null forgets it). */
export function setPictureGrid (name, grid) {
  if (!grid) { pictures.delete(name); return }
  pictures.set(name, { w: grid.w, h: grid.h, data: grid.data, stamp: ++stamps })
}
/** The brightness grid kept under `name`, or null. */
export function pictureGrid (name) { return pictures.get(name) || null }
/** A picture's brightness at (u, v), 0..1 across and down it (bilinear). */
function brightness (grid, u, v) {
  const fx = Math.min(grid.w - 1.000001, Math.max(0, u * (grid.w - 1)))
  const fy = Math.min(grid.h - 1.000001, Math.max(0, v * (grid.h - 1)))
  const i = Math.floor(fx)
  const j = Math.floor(fy)
  const a = grid.data[j * grid.w + i]
  const b = grid.data[j * grid.w + i + 1]
  const c = grid.data[(j + 1) * grid.w + i]
  const e = grid.data[(j + 1) * grid.w + i + 1]
  return lerp(lerp(a, b, fx - i), lerp(c, e, fx - i), fy - j)
}

/**
 * The land: heights on a grid of about `cells` cells along the longer side, the rivers' and lakes' water, and a height
 * and water level anywhere. → { nx, nz, w, d, heights, min, max, rivers: [{ line, surface: [y per point], width }],
 * lakes: [{ x, z, size, level }], sea, heightAt(x, z), waterAt(x, z), t (the resolved terrain) }.
 */
export function terrainField (written, size, at = [0, 0], cells = 128) {
  const picture = written?.picture ? pictures.get(written.picture) || null : null
  const key = JSON.stringify([written, size, at, cells, picture?.stamp ?? 0])
  if (fields.has(key)) return fields.get(key)
  const t = resolveTerrain(written, size, at)
  const [w, d] = t.size
  const [nx, nz] = blockCells(w, d, cells)
  const row = nx + 1
  const heights = new Float32Array(row * (nz + 1))
  const X = i => -w / 2 + (w * i) / nx
  const Z = j => -d / 2 + (d * j) / nz
  const reach = t.span * 0.45
  const layers = 3 + Math.round(t.roughness * 3)
  const amount = t.height * (0.08 + 0.55 * t.roughness)
  // Land first: rolling ground, hills, plateaus, cliffs.
  for (let k = 0; k < heights.length; k++) {
    const i = k % row
    const j = (k - i) / row
    const x = X(i)
    const z = Z(j)
    // The picture's brightness (its top to the board's far side), else rolling ground.
    let h = picture
      ? t.height * (t.invert ? 1 - brightness(picture, (x + w / 2) / w, (z + d / 2) / d) : brightness(picture, (x + w / 2) / w, (z + d / 2) / d)) + amount * 0.08 * layered(t.seed, x / reach, z / reach, 2)
      : amount * (0.5 + 0.5 * layered(t.seed, x / reach, z / reach, layers))
    for (const hill of t.hills) {
      const r = Math.hypot(x - hill.at[0], z - hill.at[1]) / hill.size
      const ridges = 0.78 + 0.44 * (0.5 + 0.5 * layered(t.seed + 3, x / (hill.size * 0.45), z / (hill.size * 0.45), 3))
      h += hill.height * Math.exp(-r * r * 1.6) * ridges
    }
    for (const top of t.plateaus) {
      const r = Math.hypot(x - top.at[0], z - top.at[1])
      const edge = top.size * (1 + 0.12 * valueNoise(t.seed + 5, x / (top.size * 0.35), z / (top.size * 0.35)))
      h = Math.max(h, top.height * ease(edge * 1.18, edge * 0.92, r) + h * 0.25)
    }
    for (const cliff of t.cliffs) {
      const [ax, az] = cliff.from
      const [bx, bz] = cliff.to
      const len = Math.hypot(bx - ax, bz - az) || 1e-6
      const along = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (len * len)
      let side = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / len // left of from → to is above
      if (cliff.high) { const hs = (bx - ax) * (cliff.high[1] - az) - (bz - az) * (cliff.high[0] - ax); if (hs < 0) side = -side }
      const ends = ease(-0.15, 0.04, along) * (1 - ease(0.96, 1.15, along))
      h += cliff.height * ease(-t.span * 0.012, t.span * 0.012, side) * ends
    }
    heights[k] = h
  }
  const step = Math.min(w / nx, d / nz)
  const sample = (x, z) => {
    const fi = Math.min(nx - 1e-6, Math.max(0, (x + w / 2) / w * nx))
    const fj = Math.min(nz - 1e-6, Math.max(0, (z + d / 2) / d * nz))
    const i = Math.floor(fi)
    const j = Math.floor(fj)
    const u = fi - i
    const v = fj - j
    const a = heights[j * row + i]
    const b = heights[j * row + i + 1]
    const c = heights[(j + 1) * row + i]
    const e = heights[(j + 1) * row + i + 1]
    return lerp(lerp(a, b, u), lerp(c, e, u), v)
  }
  // Valleys and rivers: a bed that only ever runs downhill from the first point to the last, the ground falling to it.
  const carve = (route, width, depth, banks, wet) => {
    const line = smoothRoute(route, step)
    const lengths = lengthsOf(line)
    const bed = []
    for (let k = 0; k < line.length; k++) {
      const land = sample(line[k][0], line[k][1]) - depth
      bed.push(k ? Math.min(bed[k - 1] - depth * 0.002, land) : land)
    }
    const total = lengths[lengths.length - 1] || 1
    const bedAt = s => {
      const target = s * total
      let k = 0
      while (k < lengths.length - 2 && lengths[k + 1] < target) k++
      const span = lengths[k + 1] - lengths[k] || 1
      return lerp(bed[k], bed[k + 1] ?? bed[k], unit((target - lengths[k]) / span))
    }
    const half = width / 2
    const near = distanceGrid(line, lengths, half + banks, { nx, nz, w, d })
    for (let k = 0; k < heights.length; k++) {
      const dist = near.dist[k]
      if (!(dist <= half + banks)) continue
      heights[k] = Math.min(heights[k], lerp(bedAt(near.along[k]), heights[k], ease(half, half + banks, dist)))
    }
    if (wet) return { line, lengths, width, half: half + banks * 0.45, surface: bed.map(y => y + depth * 0.3), depth }
    return null
  }
  for (const valley of t.valleys) carve(valley.route, valley.width * 0.5, valley.depth, valley.width, false)
  const rivers = t.rivers.map(river => carve(river.route, river.width, river.depth, river.width * 2.5, true))
  // Lakes: a basin whose water stands just under the lowest point of its rim.
  const lakes = t.lakes.map(lake => {
    const [cx, cz] = lake.at
    let rim = Infinity
    for (let k = 0; k < 48; k++) rim = Math.min(rim, sample(cx + Math.cos(k / 48 * Math.PI * 2) * lake.size * 1.15, cz + Math.sin(k / 48 * Math.PI * 2) * lake.size * 1.15))
    const level = rim - t.height * 0.015
    const floor = level - lake.depth
    for (let k = 0; k < heights.length; k++) {
      const i = k % row
      const j = (k - i) / row
      const r = Math.hypot(X(i) - cx, Z(j) - cz)
      if (r > lake.size * 1.15) continue
      const wobble = lake.size * 0.1 * valueNoise(t.seed + 9, X(i) / (lake.size * 0.4), Z(j) / (lake.size * 0.4))
      heights[k] = Math.min(heights[k], lerp(floor, heights[k], ease(lake.size * 0.55, lake.size * 1.15, r + wobble)))
    }
    return { x: cx, z: cz, size: lake.size, level }
  })
  let min = Infinity
  let max = -Infinity
  for (const h of heights) { if (h < min) min = h; if (h > max) max = h }
  // Each river's water over the grid points its ribbon covers.
  const riverTop = new Float32Array(heights.length).fill(-Infinity)
  for (const river of rivers) {
    const near = distanceGrid(river.line, river.lengths, river.half, { nx, nz, w, d })
    const last = river.line.length - 1
    for (let k = 0; k < heights.length; k++) {
      if (!(near.dist[k] <= river.half)) continue
      const at = near.along[k] * last
      const lo = Math.floor(at)
      riverTop[k] = Math.max(riverTop[k], lerp(river.surface[lo], river.surface[Math.min(last, lo + 1)], at - lo))
    }
  }
  // The water's top at every point of the grid (-Infinity where there is none), worked out once.
  const water = new Float32Array(heights.length)
  for (let k = 0; k < heights.length; k++) {
    const i = k % row
    const x = X(i)
    const z = Z((k - i) / row)
    let top = t.sea ?? -Infinity
    for (const lake of lakes) if (Math.hypot(x - lake.x, z - lake.z) < lake.size * 1.15) top = Math.max(top, lake.level)
    top = Math.max(top, riverTop[k])
    water[k] = top > heights[k] ? top : -Infinity
  }
  const field = {
    t, nx, nz, w, d, heights, water, min, max, rivers, lakes, sea: t.sea,
    pictureRevision: picture?.stamp ?? 0,
    waiting: written?.picture && !picture ? written.picture : null, // a picture named but not in yet
    heightAt: sample,
    /** The top of the water at (x, z) (the nearest point of the grid's), or -Infinity where there is none. */
    waterAt (x, z) {
      const i = Math.round(Math.min(nx, Math.max(0, (x + w / 2) / w * nx)))
      const j = Math.round(Math.min(nz, Math.max(0, (z + d / 2) / d * nz)))
      const top = water[j * row + i]
      return top > sample(x, z) ? top : -Infinity
    }
  }
  fields.set(key, field)
  if (fields.size > 6) fields.delete(fields.keys().next().value)
  return field
}

/** A tidy step for contour lines: 1, 2 or 5 times a power of ten, about `count` of them over `range`. */
export function contourStep (range, count = 10) {
  const raw = Math.max(range, 1e-6) / count
  const power = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map(k => k * power).find(s => s >= raw) || raw
}

/**
 * Lines of equal height across the grid (marching squares): where the ground crosses each of `levels` ([height, kind]),
 * in the cells `inside(x, z)` lets in. Pushes flat 7-tuples for edgeQuads onto `out` (y = the level + `lift`).
 */
function levelLines (field, levels, lift, out, inside = null) {
  const { nx, nz, w, d, heights } = field
  const row = nx + 1
  const cw = w / nx
  const cd = d / nz
  const corner = [0, 0, 0, 0]
  const px = [0, 1, 1, 0]
  const pz = [0, 0, 1, 1]
  for (let c = 0; c < nx * nz; c++) {
    const i = c % nx
    const j = (c - i) / nx
    const x0 = -w / 2 + cw * i
    const z0 = -d / 2 + cd * j
    if (inside && !inside(x0 + cw / 2, z0 + cd / 2)) continue
    corner[0] = heights[j * row + i]; corner[1] = heights[j * row + i + 1]; corner[2] = heights[(j + 1) * row + i + 1]; corner[3] = heights[(j + 1) * row + i]
    const low = Math.min(corner[0], corner[1], corner[2], corner[3])
    const high = Math.max(corner[0], corner[1], corner[2], corner[3])
    for (const [level, kind] of levels) {
      if (level < low || level > high) continue
      let first = null
      for (let e = 0; e < 4; e++) {
        const a = corner[e] - level
        const b = corner[(e + 1) % 4] - level
        if ((a < 0) === (b < 0)) continue
        const f = a / (a - b)
        const x = x0 + cw * lerp(px[e], px[(e + 1) % 4], f)
        const z = z0 + cd * lerp(pz[e], pz[(e + 1) % 4], f)
        // Two crossings make one line; four (a saddle) two, paired round the cell.
        if (first) { out.push(first[0], level + lift, first[1], x, level + lift, z, kind); first = null } else first = [x, z]
      }
    }
  }
  return out
}

/** Contour lines at every `step` from the lowest ground to the highest; every fifth a heavier one. */
export function contourSegments (field, step, lift = 0) {
  const levels = []
  for (let n = Math.ceil(field.min / step); n <= Math.floor(field.max / step); n++) levels.push([n * step, n % 5 === 0 ? 2 : 4])
  return levelLines(field, levels, lift, [])
}

// The floor of a wood: needles and earth, moss where it is damp and level, worn paler where the light falls.
const WOOD_INK = Object.freeze({ litter: '#5a4632', earth: '#40342a', moss: '#4c5a2a', dry: '#8a7449', bank: '#5c5347', bed: '#38342c' })

/** Each top vertex's colour (linear RGB, 3 per vertex) in the terrain's look. */
export function terrainColors (field, look = field.t.look) {
  const { nx, nz, w, d, heights, min, max } = field
  const row = nx + 1
  const out = new Float32Array(heights.length * 3)
  const range = Math.max(max - min, 1e-6)
  const ramp = HEAT_RAMP.map(rgbOf)
  const wood = Object.fromEntries(Object.entries(WOOD_INK).map(([k, v]) => [k, rgbOf(v)]))
  const ink = Object.fromEntries(Object.entries(LAND_INK).map(([k, v]) => [k, rgbOf(v)]))
  const dx = w / nx
  const dz = d / nz
  for (let k = 0; k < heights.length; k++) {
    const h = heights[k]
    const f = (h - min) / range
    let rgb
    if (look !== 'natural' && look !== 'woodland') {
      const at = f * (ramp.length - 1)
      const lo = Math.min(ramp.length - 2, Math.floor(at))
      rgb = mixRgb(ramp[lo], ramp[lo + 1], at - lo)
    } else {
      const i = k % row
      const j = (k - i) / row
      const x = -w / 2 + dx * i
      const z = -d / 2 + dz * j
      const gx = (heights[j * row + Math.min(nx, i + 1)] - heights[j * row + Math.max(0, i - 1)]) / (2 * dx)
      const gz = (heights[Math.min(nz, j + 1) * row + i] - heights[Math.max(0, j - 1) * row + i]) / (2 * dz)
      const steep = unit((Math.hypot(gx, gz) - 0.5) / 0.9)
      const water = field.water[k]
      const shore = Math.max(field.sea ?? -Infinity, ...field.lakes.filter(l => Math.hypot(x - l.x, z - l.z) < l.size * 1.6).map(l => l.level))
      rgb = mixRgb(ink.grass, ink.forest, ease(0.25, 0.55, f))
      rgb = mixRgb(rgb, ink.rock, ease(0.62, 0.8, f))
      rgb = mixRgb(rgb, ink.snow, ease(0.86, 0.94, f))
      rgb = mixRgb(rgb, ink.cliff, steep)
      if (Number.isFinite(shore)) rgb = mixRgb(ink.beach, rgb, ease(field.t.height * 0.01, field.t.height * 0.06, h - shore))
      if (water > -Infinity) rgb = ink.bed
      if (look === 'woodland') {
        const seed = field.t.seed; const broad = noise(x * 0.16, 0, z * 0.16, seed) * 0.65 + noise(x * 0.5, 0, z * 0.5, seed + 1) * 0.35; const small = noise(x * 1.5, 0, z * 1.5, seed + 2)
        rgb = mixRgb(wood.litter, wood.earth, small * 0.8)
        rgb = mixRgb(rgb, wood.moss, ease(0.42, 0.62, broad + small * 0.16) * (1 - steep))
        rgb = mixRgb(rgb, wood.dry, ease(0.6, 0.8, 1 - broad + (small - 0.5) * 0.4) * 0.75)
        rgb = mixRgb(rgb, wood.bank, steep * 0.8)
        if (Number.isFinite(shore)) rgb = mixRgb(wood.bank, rgb, ease(0, field.t.height * 0.06, h - shore))
        if (water > -Infinity) rgb = wood.bed
      }
    }
    out.set(rgb, k * 3)
  }
  return out
}

/**
 * The terrain as a block of land (blockGeometry): its top the heights, coloured in its look; its lines the rims and,
 * in the blueprint, the contour lines drawn in from the valleys up.
 */
export function terrainGeometry (field, { thickness = null } = {}) {
  const { nx, nz, w, d, heights, min, max } = field
  const bottom = min - (thickness ?? Math.max(field.t.span * 0.03, (max - min) * 0.15))
  const geometry = blockGeometry({ w, d, nx, nz, top: heights, bottom, colors: terrainColors(field), side: rgbOf('#3b342c') })
  if (field.t.contours) {
    const old = geometry.userData.lines
    const rims = []
    // The rims again (the block's own lines), then the contours.
    const meta = old.attributes.figMeta.array
    const a = old.attributes.position.array
    const b = old.attributes.figOther.array
    for (let k = 0; k < old.userData.edges; k++) rims.push(a[k * 12], a[k * 12 + 1], a[k * 12 + 2], b[k * 12], b[k * 12 + 1], b[k * 12 + 2], meta[k * 16 + 3])
    old.dispose()
    const lines = [...rims, ...contourSegments(field, contourStep(max - min, 12), field.t.span * 0.0015)]
    geometry.userData.lines = edgeQuads(lines, bottom, max)
  }
  geometry.userData.terrain = field
  return geometry
}

/**
 * Water lying flat at `level` over every cell of the grid it covers (`inside(x, z)`: the cells it may cover), as one
 * open sheet the size of the grid's cells, so it ripples; its line is the shore (where the ground meets it).
 */
export function floodGeometry (field, level, inside = () => true) {
  const { nx, nz, w, d, heights } = field
  const row = nx + 1
  const X = i => -w / 2 + (w * i) / nx
  const Z = j => -d / 2 + (d * j) / nz
  const position = []
  const index = []
  const used = new Map()
  const vertex = (i, j) => {
    const k = j * row + i
    if (!used.has(k)) { used.set(k, position.length / 3); position.push(X(i), level, Z(j)) }
    return used.get(k)
  }
  for (let c = 0; c < nx * nz; c++) {
    const i = c % nx
    const j = (c - i) / nx
    const low = Math.min(heights[j * row + i], heights[j * row + i + 1], heights[(j + 1) * row + i], heights[(j + 1) * row + i + 1])
    if (low >= level || !inside(X(i) + w / nx / 2, Z(j) + d / nz / 2)) continue
    const a = vertex(i, j)
    const b = vertex(i + 1, j)
    const e = vertex(i + 1, j + 1)
    const f = vertex(i, j + 1)
    index.push(a, f, b, b, f, e)
  }
  return openSheet(position, index, levelLines(field, [[level, 2]], 0, [], inside), level)
}

/** A river's water: a ribbon along its line, each point at its own height (it runs downhill), as wide as its banks. */
export function riverGeometry (river) {
  const position = []
  const index = []
  const uv = []
  const { line, surface, half } = river
  const lengths = lengthsOf(line)
  for (let k = 0; k < line.length; k++) {
    const p = line[Math.max(0, k - 1)]
    const q = line[Math.min(line.length - 1, k + 1)]
    const tx = q[0] - p[0]
    const tz = q[1] - p[1]
    const len = Math.hypot(tx, tz) || 1
    const sx = -tz / len * half
    const sz = tx / len * half
    position.push(line[k][0] + sx, surface[k], line[k][1] + sz, line[k][0] - sx, surface[k], line[k][1] - sz)
    uv.push(lengths[k], 0, lengths[k], 1)
    if (k) { const a = (k - 1) * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
  }
  // Its banks' lines, one each side.
  const sides = []
  for (let k = 0; k + 1 < line.length; k++) {
    for (const side of [0, 1]) {
      const a = (k * 2 + side) * 3
      const b = ((k + 1) * 2 + side) * 3
      sides.push(position[a], position[a + 1], position[a + 2], position[b], position[b + 1], position[b + 2], 4)
    }
  }
  const geometry = openSheet(position, index, sides, Math.min(...surface), uv)
  geometry.userData.flow = { length: lengths[lengths.length - 1] }
  return geometry
}

function openSheet (position, index, lines, minY, uv = null) {
  const count = position.length / 3
  const geometry = new BufferGeometry()
  const normal = new Float32Array(count * 3)
  for (let k = 0; k < count; k++) normal[k * 3 + 1] = 1
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('normal', new BufferAttribute(normal, 3))
  geometry.setAttribute('inkNormal', new BufferAttribute(normal.slice(), 3))
  geometry.setAttribute('uv', new BufferAttribute(uv ? new Float32Array(uv) : new Float32Array(count * 2), 2))
  geometry.setIndex(new BufferAttribute(count > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1))
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  let top = minY
  for (let k = 1; k < position.length; k += 3) top = Math.max(top, position[k])
  geometry.userData.lines = edgeQuads(lines, minY - 1e-3, top + 1e-3)
  geometry.userData.formLines = null
  return geometry
}

/**
 * The points look (the particle landscape): a dense grid of points over the heights, a little jittered, each with
 * its colour (the heat ramp) and how high it is (0..1, for the drawing-in sweep). About `count` points.
 */
export function terrainPoints (field, count = 40000) {
  const { w, d, min, max } = field
  const across = Math.round(Math.sqrt(count * w / d))
  const deep = Math.round(count / Math.max(across, 1))
  const position = new Float32Array(across * deep * 3)
  const color = new Float32Array(across * deep * 3)
  const rise = new Float32Array(across * deep)
  const ramp = HEAT_RAMP.map(rgbOf)
  const range = Math.max(max - min, 1e-6)
  let n = 0
  for (let k = 0; k < across * deep; k++) {
    const i = k % across
    const j = (k - i) / across
    const jx = 0.35 * lattice(field.t.seed + 21, i, j)
    const jz = 0.35 * lattice(field.t.seed + 22, i, j)
    const x = -w / 2 + (i + 0.5 + jx) * w / across
    const z = -d / 2 + (j + 0.5 + jz) * d / deep
    const h = Math.max(field.heightAt(x, z), field.waterAt(x, z))
    const f = (h - min) / range
    // Points glow on a dark block: the low ground starts a third of the way up the ramp, or it is lost in the dark.
    const at = (0.3 + 0.7 * f) * (ramp.length - 1)
    const lo = Math.min(ramp.length - 2, Math.floor(at))
    const wet = field.waterAt(x, z) > -Infinity
    const rgb = wet ? rgbOf('#4fa3d9') : mixRgb(ramp[lo], ramp[lo + 1], at - lo)
    position.set([x, h, z], n * 3)
    color.set(rgb, n * 3)
    rise[n] = f
    n++
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('color', new BufferAttribute(color, 3))
  geometry.setAttribute('figRise', new BufferAttribute(rise, 1))
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
