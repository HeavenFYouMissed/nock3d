// glb-to-parts.mjs — a model made elsewhere (a .glb file) as parts to stand in a scene: one part for each of its finishes.
//   node tools/glb-to-parts.mjs model.glb parts.json.gz [--name "Name"]
// The file holds { name, box, triangles, parts }. In a model: JSON.parse(zlib.gunzipSync(fs.readFileSync(file))).parts
// Shapes and colours come over; pictures on surfaces, motion and lights do not.
import fs from 'node:fs'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { packMesh } from '../engine/renderer/sheets/figure3d/mesh-data.mjs'

const MOST = 90_000 // points in one part (shapes.mjs PART_VERTICES is a little more)
/** A .glb read → { pieces: [{ name, material, positions, normals, corners }], each in its place, partsOf(pieces, name) → parts, look and finish of a material }. */
export function readGlb (from) {
const b = fs.readFileSync(from)
if (b.toString('latin1', 0, 4) !== 'glTF') throw new Error(`${from} is not a .glb`)
const long = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + long)), data = b.subarray(28 + long)
const packed = j.extensionsRequired?.find(name => /draco|meshopt/i.test(name))
if (packed) throw new Error(`${from} is compressed (${packed}), which is not read here: save it again without compression`)
if (j.bufferViews?.some(view => view.buffer || j.buffers?.[0]?.uri !== undefined)) throw new Error(`${from} keeps its shapes in another file: save it again as one .glb with everything in it`)
const READ = { 5120: ['readInt8', 1, 127], 5121: ['readUInt8', 1, 255], 5122: ['readInt16LE', 2, 32767], 5123: ['readUInt16LE', 2, 65535], 5125: ['readUInt32LE', 4, 1], 5126: ['readFloatLE', 4, 1] }
function list (index, wide) {
  const a = j.accessors[index], view = j.bufferViews[a.bufferView], [read, size, whole] = READ[a.componentType]
  const start = (view.byteOffset || 0) + (a.byteOffset || 0), step = view.byteStride || size * wide, out = new Float64Array(a.count * wide)
  for (let i = 0; i < a.count; i++) for (let k = 0; k < wide; k++) out[i * wide + k] = data[read](start + i * step + k * size) / (a.normalized ? whole : 1)
  return out
}
const times = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o }
function matrixOf ({ matrix, translation: t = [0, 0, 0], rotation: [x, y, z, w] = [0, 0, 0, 1], scale: s = [1, 1, 1] }) {
  if (matrix) return matrix
  return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1]
}

/** No normals in the file: each triangle lies flat, with corners of its own. */
function flatWays (place) {
  const way = new Float64Array(place.length)
  for (let o = 0; o < place.length; o += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = place.subarray(o, o + 9), ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], size = Math.hypot(...n) || 1
    for (let k = 0; k < 9; k++) way[o + k] = n[k % 3] / size
  }
  return way
}

const pieces = []
function add (mesh, m, name) {
  // A normal goes by the matrix turned inside out; its cofactors do that, mirrored ones too.
  const c = [m[5] * m[10] - m[6] * m[9], m[6] * m[8] - m[4] * m[10], m[4] * m[9] - m[5] * m[8], m[9] * m[2] - m[10] * m[1], m[10] * m[0] - m[8] * m[2], m[8] * m[1] - m[9] * m[0], m[1] * m[6] - m[2] * m[5], m[2] * m[4] - m[0] * m[6], m[0] * m[5] - m[1] * m[4]]
  const flip = m[0] * c[0] + m[1] * c[1] + m[2] * c[2] < 0
  for (const p of mesh.primitives) {
    if ((p.mode ?? 4) !== 4) continue
    let place = list(p.attributes.POSITION, 3), corners = p.indices === undefined ? Array.from({ length: place.length / 3 }, (_, i) => i) : [...list(p.indices, 1)]
    const bare = p.attributes.NORMAL === undefined
    if (bare) { place = Float64Array.from({ length: corners.length * 3 }, (_, i) => place[corners[Math.floor(i / 3)] * 3 + i % 3]); corners = corners.map((_, i) => i) }
    const way = bare ? flatWays(place) : list(p.attributes.NORMAL, 3), count = place.length / 3
    const positions = new Array(place.length), normals = new Array(place.length)
    for (let i = 0; i < count; i++) {
      const [x, y, z] = place.subarray(i * 3), [u, v, w] = way.subarray(i * 3)
      const n = [c[0] * u + c[3] * v + c[6] * w, c[1] * u + c[4] * v + c[7] * w, c[2] * u + c[5] * v + c[8] * w], size = (Math.hypot(...n) || 1) * (flip ? -1 : 1)
      for (let k = 0; k < 3; k++) { const at = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]; positions[i * 3 + k] = at; normals[i * 3 + k] = n[k] / size }
    }
    if (flip) for (let i = 0; i < corners.length; i += 3) [corners[i], corners[i + 1]] = [corners[i + 1], corners[i]]
    pieces.push({ name, material: p.material, positions, normals, corners })
  }
}
const walk = (index, above) => { const node = j.nodes[index], here = times(above, matrixOf(node)); if (node.mesh !== undefined) add(j.meshes[node.mesh], here, node.name); for (const child of node.children || []) walk(child, here) }
for (const index of j.scenes[j.scene || 0].nodes) walk(index, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])

/** A finish in our words, its colour as it was. */
function look (index) {
  const m = j.materials?.[index] || {}, { baseColorFactor: [r, g, b, a] = [1, 1, 1, 1], metallicFactor = 1, roughnessFactor = 1 } = m.pbrMetallicRoughness || {}
  const hex = rgb => '#' + rgb.map(v => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('')
  const material = Math.max(...(m.emissiveFactor || [0])) > 0.5 ? 'glow' : a < 0.9 || m.extensions?.KHR_materials_transmission ? 'glass' : metallicFactor > 0.5 ? (roughnessFactor < 0.35 ? 'steel' : 'metal') : roughnessFactor < 0.5 ? 'satin' : 'matte'
  return { color: hex(material === 'glow' ? m.emissiveFactor : [r, g, b]), material }
}
function partsOf (chosen, name) {
const finishes = new Map(), parts = []
for (const piece of chosen) { if (!finishes.has(piece.material)) finishes.set(piece.material, []); finishes.get(piece.material).push(piece) }
for (const [index, pieces] of finishes) {
  const called = (j.materials?.[index]?.name || `finish ${parts.length + 1}`).replace(/[_\s]+/g, ' ')
  let now = null, sheet = 0
  const close = () => { if (now) parts.push({ name: `${name}, ${called}${sheet++ ? ` ${sheet}` : ''}`, shape: 'mesh', data: packMesh(now), ...look(index), wire: 'none' }); now = null }
  for (const piece of pieces) {
    // The same point with the same normal is written once.
    if (now && now.positions.length / 3 + piece.positions.length / 3 > MOST) close()
    now ||= { positions: [], normals: [], corners: [], seen: new Map() }
    const at = []
    for (let i = 0; i < piece.positions.length; i += 3) {
      const key = [0, 1, 2].map(k => `${Math.round(piece.positions[i + k] * 1e4)},${Math.round(piece.normals[i + k] * 60)}`).join()
      if (!now.seen.has(key)) { now.seen.set(key, now.positions.length / 3); for (let k = 0; k < 3; k++) { now.positions.push(piece.positions[i + k]); now.normals.push(piece.normals[i + k]) } }
      at.push(now.seen.get(key))
    }
    for (let i = 0; i < piece.corners.length; i += 3) { const [p, q, r] = piece.corners.slice(i, i + 3).map(k => at[k]); if (p !== q && q !== r && p !== r) now.corners.push(p, q, r) }
  }
  close()
}
return parts
}
return { pieces, partsOf, look, finish: index => (j.materials?.[index]?.name || '').replace(/[_\s]+/g, ' ') }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), named = args.indexOf('--name'), name = named >= 0 ? args.splice(named, 2)[1] : 'Model'
  const [from, to] = args, { pieces, partsOf } = readGlb(from), parts = partsOf(pieces, name)
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
  let triangles = 0
  for (const { positions, corners } of pieces) {
    triangles += corners.length / 3
    for (let i = 0; i < positions.length; i++) { const k = i % 3; box[k] = Math.min(box[k], positions[i]); box[k + 3] = Math.max(box[k + 3], positions[i]) }
  }
  const out = JSON.stringify({ name, box: box.map(v => Math.round(v * 1e3) / 1e3), triangles, parts })
  fs.writeFileSync(to, to.endsWith('.gz') ? zlib.gzipSync(out, { level: 9 }) : out)
  console.log(`${to}: ${parts.length} parts, ${triangles} triangles, box ${box.map(v => v.toFixed(2)).join(' ')}, ${(out.length / 1e6).toFixed(1)} MB as text, ${(fs.statSync(to).size / 1e6).toFixed(1)} MB on disk`)
}
