import { readGround } from './ground.mjs'

const shapes = new Map(), trees = new Map() // each shape is sent once, and its tree made once
self.onmessage = ({ data: { round, fresh, items, hint, passing } }) => {
  for (const [id, shape] of fresh) shapes.set(id, shape)
  const used = new Set(items.map(item => item.shape))
  for (const id of shapes.keys()) if (!used.has(id)) { shapes.delete(id); trees.delete(id) }
  const ground = readGround({ shapes, items }, hint, passing, trees), { tree } = ground
  self.postMessage({ round, ground }, [tree.triangles.buffer, tree.parts.buffer, tree.bounds.buffer, tree.links.buffer])
}
