// take-apart.mjs — the two tanks made elsewhere, from the .glb their agents handed in, with what turns and runs apart from
// the rest (drive.mjs moves it). No point of either is changed; they only face the way ours do: forward is +x.
//   node examples/showroom/race/take-apart.mjs <the folder with bob-tank-1 and blender-tank-1>
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { readGlb } from '../../../tools/glb-to-parts.mjs'

const from = process.argv[2], here = path.dirname(fileURLToPath(import.meta.url))
const middle = ({ positions }) => { const sum = [0, 0, 0]; positions.forEach((v, i) => { sum[i % 3] += v }); return sum.map(v => v * 3 / positions.length) }
const ahead = list => { const out = new Array(list.length); for (let i = 0; i < list.length; i += 3) { out[i] = list[i + 2]; out[i + 1] = list[i + 1]; out[i + 2] = -list[i] } return out }
/** The points and corners of some triangles of a piece. */
function some (piece, wanted) {
  const at = new Map(), out = { ...piece, positions: [], normals: [], corners: [] }
  for (let t = 0; t < piece.corners.length; t += 3) {
    if (!wanted(t / 3, piece.corners.slice(t, t + 3))) continue
    for (const k of piece.corners.slice(t, t + 3)) {
      if (!at.has(k)) { at.set(k, at.size); out.positions.push(...piece.positions.slice(k * 3, k * 3 + 3)); out.normals.push(...piece.normals.slice(k * 3, k * 3 + 3)) }
      out.corners.push(at.get(k))
    }
  }
  return out
}
/** Moved by -[x, y] and then turned by -angle about z. */
function placed (piece, [x, y], angle = 0) {
  const c = Math.cos(-angle), s = Math.sin(-angle), out = { ...piece, positions: [...piece.positions], normals: [...piece.normals] }
  for (let i = 0; i < out.positions.length; i += 3) {
    const [px, py, nx, ny] = [piece.positions[i] - x, piece.positions[i + 1] - y, piece.normals[i], piece.normals[i + 1]]
    out.positions[i] = c * px - s * py; out.positions[i + 1] = s * px + c * py; out.normals[i] = c * nx - s * ny; out.normals[i + 1] = s * nx + c * ny
  }
  return out
}

/** The belt a row of the same link makes → [[x, y, angle of the way it runs]], the way the track runs when the tank goes ahead. */
function belt (links) {
  const spots = links.map(middle), far = links[0].positions.length / 3 >> 1
  const lean = links.map(({ positions: p }) => Math.atan2(p[far * 3 + 1] - p[1], p[far * 3] - p[0])) // the same two points of each
  const N = spots.length, low = spots.reduce((best, spot, n) => spot[1] < spots[best][1] ? n : best, 0)
  const back = spots[(low + 1) % N][0] < spots[(low + N - 1) % N][0] // the run on the ground goes back
  const next = n => spots[(n + (back ? 1 : N - 1)) % N], before = n => spots[(n + (back ? N - 1 : 1)) % N]
  const way = Math.atan2(next(low)[1] - before(low)[1], next(low)[0] - before(low)[0])
  const row = spots.map(([x, y], n) => [x, y, way + lean[n] - lean[low]])
  return back ? row : [row[0], ...row.slice(1).reverse()]
}

const TANKS = {
  Blender: {
    file: 'blender-tank-1/model.glb', turret: { at: [0, 1.62, 0] },
    turrets (name, turret) { return turret.has(name) },
    links: pieces => { const of = side => pieces.filter(({ name }) => new RegExp(`^Track link ${side} \\d`).test(name)); return [of('left'), of('right')] },
    turning: /^(Road wheel (tyre|disc|hub cap|bolts|axle)|Hub cap bolts|Idler|Sprocket|Return roller (outer|inner|hub))\b/,
    wheels: [...[0, 1, 2, 3, 4, 5, 6].map(i => ({ name: `Road wheel ${i + 1}`, at: [2.1 - 0.725 * i, 0.402], radius: 0.33 })), { name: 'Idler', at: [2.95, 0.76] }, { name: 'Sprocket', at: [-3.05, 0.76] },
      ...[2, 0.75, -0.5, -1.75].map((x, i) => ({ name: `Return roller ${i + 1}`, at: [x, 0.992 + i * 0.0023], radius: 0.1 }))]
  },
  Bob: {
    file: 'bob-tank-1/model.glb', turret: { at: [-0.1, 1.57, 0] },
    // Everything its agent wrote from the turret on stands on it.
    turrets: (name, _, order) => order.indexOf(name) >= order.indexOf('turret'),
    links: pieces => ['left', 'right'].map(side => {
      const rows = ['track', 'pads'].map(kind => { const piece = pieces.find(({ name }) => name === `${kind}_${side}`), each = piece.corners.length / 3 / 96; return Array.from({ length: 96 }, (_, n) => some(piece, t => Math.floor(t / each) === n)) })
      return Object.assign(rows[0], { also: rows[1] })
    }),
    turning: /^(wheel_|axles$|idlers$|idler_axles$|sprocket_|return_rollers$|roller_axles$)/,
    wheels: [...[-2.34, -1.56, -0.78, 0, 0.78, 1.56, 2.34].map((x, i) => ({ name: `Road wheel ${i + 1}`, at: [x, 0.405], radius: 0.326 })), { name: 'Idler', at: [3.1305, 0.7] }, { name: 'Sprocket', at: [-3.12, 0.7] },
      ...[1.95, 0.39, -1.17, -2.73].map((x, i) => ({ name: `Return roller ${i + 1}`, at: [x, 0.888], radius: 0.1 }))]
  }
}
/** The names of everything under the node with a turret's name. */
function under (file, called) {
  const b = fs.readFileSync(file), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))), out = new Set()
  const walk = (node, inside) => { const here = inside || called.test(node.name); if (here) out.add(node.name); for (const child of node.children || []) walk(j.nodes[child], here) }
  for (const index of j.scenes[j.scene || 0].nodes) walk(j.nodes[index], false)
  return out
}

for (const [name, tank] of Object.entries(TANKS)) {
  const file = path.join(from, tank.file), { pieces: all, partsOf } = readGlb(file), turret = under(file, /^Turret \(/), order = all.map(piece => piece.name)
  const pieces = all.map(piece => ({ ...piece, positions: ahead(piece.positions), normals: ahead(piece.normals) }))
  const sides = tank.links(pieces), runs = sides.map(belt), stations = runs[0]
  // Both tracks are one belt, seen from the side: a link stands for the two.
  if (runs[1].some(([x, y], n) => Math.hypot(x - stations[n][0], y - stations[n][1]) > 0.004)) throw new Error(`${name}: the two tracks do not run alike`)
  const [x, y, way] = stations[0], link = sides.flatMap(side => [side[0], ...(side.also ? [side.also[0]] : [])]).map(piece => placed(piece, [x, y], way))
  const linked = new Set(sides.flatMap(side => side.map(piece => piece.name)).concat('pads_left', 'pads_right'))
  const wheels = tank.wheels.map(wheel => ({ ...wheel, pieces: [] })), still = [], up = []
  for (const piece of pieces) {
    if (linked.has(piece.name)) continue
    if (tank.turrets(piece.name, turret, order)) { up.push(piece); continue }
    if (!tank.turning.test(piece.name)) { still.push(piece); continue }
    const nearest = corners => { const px = corners.reduce((sum, k) => sum + piece.positions[k * 3], 0) / corners.length, py = corners.reduce((sum, k) => sum + piece.positions[k * 3 + 1], 0) / corners.length; let best = 0; wheels.forEach(({ at }, n) => { if (Math.hypot(px - at[0], py - at[1]) < Math.hypot(px - wheels[best].at[0], py - wheels[best].at[1])) best = n }); return best }
    // By the whole wheel where a wheel is a piece of its own; else by each triangle's place.
    const alone = name === 'Blender', whole = alone ? nearest(piece.corners) : -1
    wheels.forEach((wheel, n) => { const own = alone ? (whole === n ? piece : null) : some(piece, (_, corners) => nearest(corners) === n); if (own?.corners.length) wheel.pieces.push(placed(own, wheel.at)) })
  }
  const [tx, ty] = tank.turret.at
  const out = {
    name, still: partsOf(still, name), turret: { at: tank.turret.at, parts: partsOf(up.map(piece => placed(piece, [tx, ty])), `${name} turret`) },
    links: { at: stations.map(each => each.map(v => Math.round(v * 1e5) / 1e5)), parts: partsOf(link, `${name} track`) },
    wheels: wheels.map(({ pieces: own, ...wheel }) => ({ ...wheel, parts: partsOf(own, `${name} ${wheel.name}`) }))
  }
  const count = list => list.reduce((sum, piece) => sum + piece.corners.length / 3, 0)
  const total = count(all), kept = count(still) + count(up) + count(link) * stations.length + wheels.reduce((sum, wheel) => sum + count(wheel.pieces), 0)
  if (total !== kept) throw new Error(`${name}: ${total} triangles came in and ${kept} went out`)
  const to = path.join(here, `${name.toLowerCase()}-tank.json.gz`)
  fs.writeFileSync(to, zlib.gzipSync(JSON.stringify(out), { level: 9 }))
  console.log(`${to}: ${total} triangles, ${stations.length} links, ${(fs.statSync(to).size / 1e6).toFixed(1)} MB; still ${out.still.length}, turret ${out.turret.parts.length}, a link ${out.links.parts.length}, wheels ${out.wheels.map(w => w.parts.length).join(' ')}`)
}
