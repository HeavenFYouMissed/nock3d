// The model as the ground somebody walks on: every triangle where it stands, how tall a person is there, how much room
// there is. Run in world-worker.mjs, off the page's own thread; the page itself only asks for a person's height.
import { personHeight, widest } from './person.mjs'
import { buildTree, joinTrees } from './world.mjs'

/** A shape's triangles by themselves. */
function loose ({ place, index }) {
  const count = Math.floor((index ? index.length : place.length / 3) / 3), out = new Float32Array(count * 9)
  for (let i = 0; i < count * 3; i++) { const p = (index ? index[i] : i) * 3; out[i * 3] = place[p]; out[i * 3 + 1] = place[p + 1]; out[i * 3 + 2] = place[p + 2] }
  return out
}
/** Where each copy of an item stands, sixteen numbers each; the ones not there yet left out. */
function * places ({ world: a, copies }) {
  for (let at = 0; at < copies.length; at += 16) {
    const m = new Float64Array(16)
    for (let c = 0; c < 16; c += 4) for (let r = 0; r < 4; r++) m[c + r] = a[r] * copies[at + c] + a[r + 4] * copies[at + c + 1] + a[r + 8] * copies[at + c + 2] + a[r + 12] * copies[at + c + 3]
    const det = m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2])
    if (Math.abs(det) >= 1e-12) yield m
  }
}

/** scene.standing() as one tree. `trees`: Map, a shape's own tree, kept from one reading to the next. */
function planted ({ shapes, items }, trees) {
  const list = []
  items.forEach((item, part) => {
    if (!trees.has(item.shape)) trees.set(item.shape, buildTree(loose(shapes.get(item.shape))))
    for (const world of places(item)) list.push({ tree: trees.get(item.shape), world, part })
  })
  return joinTrees(list)
}

/** A person's height in what stands there (person.mjs). */
export function heightIn (standing, hint, trees = new Map()) {
  if (Number(hint?.person) > 0) return Number(hint.person)
  const items = standing.items.filter(item => !item.laid) // the floor under it says nothing of its size
  const { triangles, parts: of } = planted({ shapes: standing.shapes, items }, trees)
  return personHeight({ triangles, of, names: items.map(item => item.name) }, hint).height
}

/** `passing`: names of what streams past; no ground, unless that is all there is. Nor is an item that `moves`. → { tree (world.mjs), names, person, room } */
export function readGround (standing, hint, passing, trees = new Map()) {
  const firm = standing.items.filter(item => !item.moves && !item.name.split(' / ').some(each => passing.has(each)))
  const items = firm.length ? firm : standing.items
  const tree = planted({ shapes: standing.shapes, items }, trees)
  return { person: heightIn(standing, hint, trees), room: widest({ triangles: tree.triangles, of: tree.parts }), names: items.map(item => item.name), tree }
}
