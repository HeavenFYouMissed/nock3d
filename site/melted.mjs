// melted.mjs: a model for a page that has to be quick: what flies in together and looks alike becomes one part, as finished
// triangles. The car's 849 parts become 247. Glass, real lamps and whatever moves or comes to its place by itself stay as
// they are written.
//   await melted(parts, { within: 0.005 })     within: metres a surface may be off
import { buildAssembly } from '../tools/assembly.mjs'
import { thinMesh, thinner } from '../tools/thinner.mjs'
import { packMesh } from '../engine/renderer/sheets/figure3d/mesh-data.mjs'

const LOOK = ['color', 'material', 'finish', 'wear', 'lamp']
const stays = part => part.move || part.assemble || /glass/.test(part.material) || part.lamp?.bright
// Brushed metal shines along its brushing, and a mesh has no such direction on the faces that stand edge-on: plain metal then.
const lookOf = part => Object.fromEntries(LOOK.filter(key => part[key] !== undefined).map(key => [key, part[key] === 'brushed-metal' ? 'metal' : part[key]]))

/** The triangles of some parts as they stand, all copies: by look. */
async function trianglesOf (parts) {
  const looks = new Map()
  let count = 0
  const named = list => list.map(part => { // every leaf under a name of its own
    if (part.group) return { ...part, group: named(part.group) }
    const name = `melt ${++count}`
    looks.set(name, lookOf(part))
    return { ...part, name }
  })
  const { figure, items } = await buildAssembly({ title: 'Melt', detail: 'low', parts: named(parts) })
  figure.root.updateMatrixWorld(true)
  const found = new Map()
  for (const { solid, name } of items) {
    const look = looks.get(name.split(' / ')[1]), key = JSON.stringify(look), { position, normal } = solid.geometry.attributes, index = solid.geometry.index?.array
    if (!found.has(key)) found.set(key, { look, positions: [], normals: [], corners: [] })
    const { positions, normals, corners } = found.get(key), w = solid.matrixWorld.elements
    for (let c = 0; c < solid.count; c++) {
      const from = positions.length / 3, own = solid.instanceMatrix.array.slice(16 * c, 16 * c + 16)
      const m = [0, 1, 2, 3].map(col => [0, 1, 2].map(row => [0, 1, 2, 3].reduce((sum, k) => sum + w[4 * k + row] * own[4 * col + k], 0))) // its four columns
      const turned = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[1][0] * (m[0][1] * m[2][2] - m[0][2] * m[2][1]) + m[2][0] * (m[0][1] * m[1][2] - m[0][2] * m[1][1]) < 0
      for (let i = 0; i < position.count; i++) {
        const p = [position.getX(i), position.getY(i), position.getZ(i)], n = [normal.getX(i), normal.getY(i), normal.getZ(i)]
        const way = [0, 1, 2].map(row => m[0][row] * n[0] + m[1][row] * n[1] + m[2][row] * n[2]), long = Math.hypot(...way) || 1
        for (let row = 0; row < 3; row++) { positions.push(m[0][row] * p[0] + m[1][row] * p[1] + m[2][row] * p[2] + m[3][row]); normals.push(way[row] / long) }
      }
      const all = index ?? Array.from({ length: position.count }, (_, i) => i)
      for (let i = 0; i < all.length; i += 3) corners.push(from + all[i], from + all[i + (turned ? 2 : 1)], from + all[i + (turned ? 1 : 2)])
    }
  }
  figure.dispose()
  return [...found.values()]
}

/** Points that are the same, in place and direction, are one point. */
function welded ({ positions, normals, corners }) {
  const found = new Map(), own = { positions: [], normals: [], corners: [] }
  own.corners = corners.map(corner => {
    const at = [0, 1, 2].map(k => positions[corner * 3 + k]), way = [0, 1, 2].map(k => normals[corner * 3 + k]), key = [...at.map(v => Math.round(v * 1e4)), ...way.map(v => Math.round(v * 20))].join()
    if (!found.has(key)) { found.set(key, found.size); own.positions.push(...at); own.normals.push(...way) }
    return found.get(key)
  })
  return own
}

const MANY = 40 // a group of so many is melted by itself, where it stands: four wheels alike are in the file once
const own = part => part.group && (part.move || part.assemble || part.group.length >= MANY)
const nameless = part => { const { name, ...rest } = part; return part.group ? { ...rest, group: part.group.map(nameless) } : rest }

export async function melted (parts, { within, done = new Map() }) {
  /** What of a list stands still in what carries it, or what does not, each with the groups it sits in. */
  const split = (list, still) => list.flatMap(part => {
    if (part.group && !own(part)) { const group = split(part.group, still); return group.length ? [{ ...part, group }] : [] }
    return Boolean(!part.group && !stays(part)) === still ? [part] : []
  })
  const out = []
  for (const carrier of parts) {
    if (!carrier.group) { out.push(...thinner([carrier], { within })); continue }
    if (!own(carrier)) { out.push({ ...carrier, group: await melted(carrier.group, { within, done }) }); continue }
    const still = split(carrier.group, true), key = JSON.stringify(still.map(nameless))
    if (still.length && !done.has(key)) {
      done.set(key, (await trianglesOf(thinner(still, { within }))).map(({ look, ...mesh }) => ({ shape: 'mesh', data: thinMesh(packMesh(welded(mesh)), within), ...look })))
    }
    const pieces = (done.get(key) || []).map((piece, n) => ({ name: `${carrier.name} piece ${n + 1}`, ...piece }))
    out.push({ ...carrier, group: [...pieces, ...await melted(split(carrier.group, false), { within, done })] })
  }
  return out
}
