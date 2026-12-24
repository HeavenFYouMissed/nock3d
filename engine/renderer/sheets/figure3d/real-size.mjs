// real-size.mjs — how many metres one of the scene's units is, so that a brick on a wall is a brick's size beside the
// people in front of it. The figure's `person` (how tall one is in this
// model) says it exactly, or else the first person standing in it; without one an object is taken to be about as long as a
// small house wall, which gives any object a sensible amount of grain.
import { Box3, Matrix4, Vector3 } from 'three'

/** A person, in metres (the size every table of ours goes by). */
export const PERSON = 1.75
const USUAL = 4 // an object's longest part, in metres, when nobody stands by to measure it
const PEOPLE = new Set(['person', 'man', 'woman', 'sailor', 'fisherman', 'keeper', 'walker', 'villager', 'worker', 'soldier'])
const isPerson = node => node.kit === 'person' || (node.group && PEOPLE.has(String(node.name || '').toLowerCase().replace(/[\s\d]+$/, '').split(/\s+/).at(-1)))

const memo = new WeakMap()
/** The height of the first person among `parts`, in the scene's units, or 0. */
function personIn (parts, measured, placed) {
  if (memo.has(parts)) return memo.get(parts)
  let tall = 0
  const box = new Box3(); const one = new Box3()
  const gather = (node, at) => {
    const here = at.clone().multiply(placed(node))
    if (node.group) { for (const child of node.group) gather(child, here); return }
    const size = measured(node)
    if (size) box.union(one.copy(size).applyMatrix4(here))
  }
  const find = (list, at) => {
    for (const node of list) {
      if (tall) return
      if (isPerson(node)) { box.makeEmpty(); gather(node, at); if (!box.isEmpty()) tall = box.max.y - box.min.y; continue }
      if (node.group) find(node.group, at.clone().multiply(placed(node)))
    }
  }
  find(parts, new Matrix4())
  memo.set(parts, tall)
  return tall
}

/** Metres in one unit for the object `top`. `tall`: the figure's `person`. `measured(node)`: its geometry's box; `placed(node)`: its matrix. */
export function metresIn (parts, top, measured, placed, tall = 0) {
  const person = tall || personIn(parts, measured, placed)
  if (person > 0) return PERSON / person
  let long = 0
  const walk = (node, at) => {
    const here = at.clone().multiply(placed(node))
    if (node.group) { for (const child of node.group) walk(child, here); return }
    const size = measured(node)?.getSize(new Vector3()).multiply(new Vector3().setFromMatrixScale(here))
    if (size) long = Math.max(long, size.x, size.y, size.z)
  }
  walk(top, new Matrix4())
  return USUAL / Math.max(long, 1e-6)
}

// Painted assemblies share a ruler, including loose parts of one model. A
// separate object in a scene gets its own. Without a person the usual four
// metres apply to the assembly as a whole, never to each fitting.
export function paintSize (bounds, parts, measured, placed, tall = 0) {
  const span = Math.max(1e-6, ...bounds.getSize(new Vector3()).toArray())
  const person = tall || personIn(parts, measured, placed)
  const metre = person > 0 ? PERSON / person : USUAL / span
  return { bounds, metre, chip: Math.max(0.00045, Math.min(0.055, span * metre * 0.0055)) }
}
