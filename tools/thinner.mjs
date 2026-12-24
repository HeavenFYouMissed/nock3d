// thinner.mjs — a scene made lighter for a phone: the same parts, names and places, drawn with fewer triangles.
//   thinner(parts, { within: 0.004 })    surfaces move by about `within` metres at most (a number, or { all, 'part name': … })
// Triangles made by another program (shape: 'mesh') are thinned by meshoptimizer's simplifier; a skin of sheets is drawn once,
// here, and thinned the same way. All else is as written, drawn with `detail: 'low'`.
import { MeshoptSimplifier as simplifier } from '../engine/vendor/meshoptimizer/meshopt_simplifier.mjs'
import { packMesh, unpackMesh } from '../engine/renderer/sheets/figure3d/mesh-data.mjs'
import { skinned, trimmed } from '../engine/renderer/sheets/figure3d/skin.mjs'

await simplifier.ready
/** One packed mesh → a packed mesh with no point further off than `within`, and no creases where there were none. */
export function thinMesh (data, within) {
  const { positions, normals, corners } = unpackMesh(data)
  const [kept] = simplifier.simplifyWithAttributes(corners, positions, 3, normals, 3, [0.5, 0.5, 0.5], null, 0, within, ['ErrorAbsolute', 'Prune'])
  if (!kept.length || kept.length >= corners.length) return data
  const place = new Map(), at = [], ways = [], own = new Uint32Array(kept.length)
  kept.forEach((corner, n) => {
    if (!place.has(corner)) { place.set(corner, place.size); for (let k = 0; k < 3; k++) { at.push(positions[corner * 3 + k]); ways.push(normals[corner * 3 + k]) } }
    own[n] = place.get(corner)
  })
  return packMesh({ positions: at, normals: ways, corners: own })
}

const LARGE = 0.6 // metres: a skin longer than this is seen from behind too, through an open door
/** A patch of sheets → the same part as thinned triangles: without the wall behind it, with its back where that is seen. */
function thinSkin ({ sheets, corner, trim, fine, shell, smooth, ...part }, within) {
  const { position, normal, index } = (trim ?? []).reduce(trimmed, skinned(sheets, { corner, least: within / 2 }))
  if (!index.length) return null
  const { positions, normals, corners } = unpackMesh(thinMesh(packMesh({ positions: position, normals: normal, corners: index }), within / 2))
  const span = Math.max(...[0, 1, 2].map(k => { let low = Infinity, high = -Infinity; for (let i = k; i < positions.length; i += 3) { low = Math.min(low, positions[i]); high = Math.max(high, positions[i]) } return high - low }))
  const count = positions.length / 3, back = shell && span > LARGE
  const all = back ? { positions: [...positions, ...positions], normals: [...normals, ...normals.map(v => -v)], corners: [...corners, ...corners.map((_, n) => count + corners[n - n % 3 + 2 - n % 3])] } : { positions, normals, corners }
  return { ...part, shape: 'mesh', data: packMesh(all) }
}

export function thinner (parts, { within = 0.004 } = {}) {
  const done = new Map(), limit = (name, up) => (typeof within === 'number' ? within : within[name]) ?? up
  const thin = (data, off) => { const key = `${off} ${data}`; if (!done.has(key)) done.set(key, thinMesh(data, off)); return done.get(key) }
  const walk = (list, up, scale) => list.map(part => {
    const off = limit(part.name, up), grown = scale * (typeof part.scale === 'number' ? part.scale : 1), own = off / grown
    if (off && part.sheets && !part.cut && !part.join) { const skin = thinSkin(part, own); if (skin) return skin }
    return { ...part, ...(off && part.data && { data: thin(part.data, own) }), ...(part.group && { group: walk(part.group, off, grown) }) }
  })
  return walk(parts, typeof within === 'number' ? within : within.all, 1)
}
