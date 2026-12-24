// mesh-data.mjs — triangles as one line of text, for a part whose shape was made by another program (shape: 'mesh').
// Pure: no three.js, no DOM; the same in node and on the page.
//
// Packed: how many points, how many corners (two whole numbers); the low corner of its box and one step along each axis
// (six floats); then each point's place in 65,535 steps a side, its normal in signed bytes, and three corners a triangle.
const HEAD = 32
const SIZE = (points, corners) => HEAD + points * 12 + corners * 4

const bytesOf = text => {
  if (typeof Buffer !== 'undefined') { const b = Buffer.from(text, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
  const raw = atob(text), out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out.buffer
}

/** { positions, normals, corners } (flat lists) → text. */
export function packMesh ({ positions, normals, corners }) {
  const points = positions.length / 3, low = [0, 1, 2].map(() => Infinity), high = [0, 1, 2].map(() => -Infinity)
  for (let i = 0; i < positions.length; i++) { const v = positions[i], k = i % 3; if (v < low[k]) low[k] = v; if (v > high[k]) high[k] = v }
  const step = low.map((v, k) => (high[k] - v) / 65535 || 1e-9)
  const buffer = new ArrayBuffer(SIZE(points, corners.length))
  new Uint32Array(buffer, 0, 2).set([points, corners.length])
  new Float32Array(buffer, 8, 6).set([...low, ...step])
  const places = new Uint16Array(buffer, HEAD, points * 4), ways = new Int8Array(buffer, HEAD + points * 8, points * 4)
  for (let i = 0; i < points; i++) for (let k = 0; k < 3; k++) { places[i * 4 + k] = Math.round((positions[i * 3 + k] - low[k]) / step[k]); ways[i * 4 + k] = Math.round(normals[i * 3 + k] * 127) }
  new Uint32Array(buffer, HEAD + points * 12, corners.length).set(corners)
  return Buffer.from(buffer).toString('base64')
}

/** How many points, how many corners, and its box, without reading the rest. */
export function readMeshHead (text) {
  const buffer = bytesOf(text.slice(0, 44)), [points, corners] = new Uint32Array(buffer, 0, 2), [x, y, z, a, b, c] = new Float32Array(buffer, 8, 6)
  return { points, corners, low: [x, y, z], high: [x + a * 65535, y + b * 65535, z + c * 65535], step: [a, b, c] }
}

/** What is wrong with it, or null. */
export function meshProblem (text) {
  if (typeof text !== 'string' || text.length < 44) return 'is the packed text tools/glb-to-parts.mjs makes'
  try {
    const { points, corners, low, high } = readMeshHead(text)
    if (!points || !corners || corners % 3 || ![...low, ...high].every(Number.isFinite)) return 'holds no triangles'
    return Math.ceil(SIZE(points, corners) / 3) * 4 === text.length ? null : 'is not whole: some of it is missing'
  } catch { return 'cannot be read' }
}

export function unpackMesh (text) {
  const buffer = bytesOf(text), { points, corners, low, step } = readMeshHead(text)
  const places = new Uint16Array(buffer, HEAD, points * 4), ways = new Int8Array(buffer, HEAD + points * 8, points * 4)
  const positions = new Float32Array(points * 3), normals = new Float32Array(points * 3)
  for (let i = 0; i < points; i++) {
    const long = Math.hypot(ways[i * 4], ways[i * 4 + 1], ways[i * 4 + 2]) || 1
    for (let k = 0; k < 3; k++) { positions[i * 3 + k] = low[k] + places[i * 4 + k] * step[k]; normals[i * 3 + k] = ways[i * 4 + k] / long }
  }
  const list = new Uint32Array(buffer, HEAD + points * 12, corners).slice()
  for (let i = 0; i < corners; i++) if (list[i] >= points) list[i] = 0 // never outside the points there are
  return { positions, normals, corners: list }
}
