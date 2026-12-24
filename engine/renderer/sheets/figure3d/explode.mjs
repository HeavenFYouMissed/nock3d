// An assembly drawing's temporary spread. Offsets belong to the view, so closing it restores each current operating pose.
import { Box3, Matrix3, Matrix4, Vector3 } from 'three'
import { axisVector, writtenOn } from './assembly.mjs'
import { displaySupport } from '../../../shared/sheets/cut-support.mjs'

const movable = n => !n.board && !n.mark && !n.effect && !displaySupport(n.name) &&
  !(n.group && n.group.length === 0)
const byId = (nodes, id) => {
  for (const n of nodes || []) {
    if (n.id === id) return n
    const found = n.group && byId(n.group, id)
    if (found) return found
  }
  return null
}

/** One layer of the assembly. A child group travels as a unit; details mounted on a sibling travel with it. */
export function assemblySections (nodes, id) {
  let parent = id ? byId(nodes, id) : null
  if (id && !parent?.group) return []
  if (!id) {
    const objects = nodes.filter(n => n.object && movable(n))
    if (objects.length > 1) {
      parent = objects.find(n => n.object.main)
      if (!parent) return []
    }
  }
  let list = parent ? parent.group : nodes
  while (true) {
    list = list.filter(movable)
    if (list.length !== 1 || !list[0].group) break
    parent = list[0]; list = parent.group
  }
  const sections = new Map()
  for (const node of list) {
    let anchor = node
    const seen = new Set([node])
    for (let next = writtenOn(anchor, list); next && !seen.has(next); next = writtenOn(anchor, list)) {
      anchor = next; seen.add(anchor)
    }
    if (!sections.has(anchor)) sections.set(anchor, { node: anchor, members: [], parent })
    sections.get(anchor).members.push(node.id)
  }
  // In a two-part assembly the mount itself is exactly what the exploded view should explain.
  return sections.size < 2 && list.length > 1
    ? list.map(node => ({ node, members: [node.id], parent }))
    : [...sections.values()]
}

const seconds = 0.9
const ease = u => u * u * (3 - 2 * u)
const unit = (from, to, t) => from + (to - from) * ease(Math.max(0, Math.min(1, t)))

/** Measure in the common assembly frame, separate in axial order, then apply world offsets to the existing mesh holders. */
export function explodeView (figure, sections, axis) {
  const frames = figure.byId.get(sections[0]?.parent?.id)?.frames ?? []
  const references = new Map((frames.length ? frames.map(frame => frame.object) : [figure.root])
    .map(object => [object, object.matrixWorld.clone().invert()]))
  const owners = new Map(sections.flatMap(section => section.members.map(id => [id, section])))
  const measured = new Map(sections.map(section => [section, new Box3()]))
  const rendered = [], instance = new Matrix4(), bounds = new Box3()
  for (const leaf of figure.leaves) {
    if (leaf.eff.scenery || leaf.node.board || !leaf.geometry) continue
    let part = figure.byId.get(leaf.id)
    while (part && !owners.has(part.id) && !displaySupport(part.name)) part = figure.byId.get(part.parentId)
    const section = owners.get(part?.id)
    if (!section || displaySupport(part.name)) continue
    let reference = leaf.parent
    while (reference && !references.has(reference)) reference = reference.parent
    if (!reference) continue
    if (!leaf.geometry.boundingBox) leaf.geometry.computeBoundingBox()
    const box = measured.get(section)
    for (const { holder, solid } of leaf.batches) {
      rendered.push({ holder, reference, section, base: holder.matrix.clone() })
      for (let i = 0; i < solid.count; i++) {
        solid.getMatrixAt(i, instance)
        if (Math.abs(instance.determinant()) < 1e-12) continue
        instance.premultiply(solid.matrixWorld).premultiply(references.get(reference))
        box.union(bounds.copy(leaf.geometry.boundingBox).applyMatrix4(instance))
      }
    }
  }
  const boxes = [...measured].filter(([, box]) => !box.isEmpty()).map(([section, box]) => ({section, box}))
  if (boxes.length < 2) return null
  const centers = new Box3(), whole = new Box3()
  for (const { box } of boxes) { centers.expandByPoint(box.getCenter(new Vector3())); whole.union(box) }
  const spread = centers.getSize(new Vector3())
  const span = whole.getSize(new Vector3())
  const longest = v => ['x', 'y', 'z'].reduce((a, b) => v[b] > v[a] ? b : a)
  const direction = axisVector(axis || sections[0].parent?.object?.axis || sections[0].parent?.axis || longest(spread.lengthSq() > 1e-10 ? spread : span)).normalize()
  const gap = Math.max(span.x, span.y, span.z) * 0.12
  const abs = new Vector3(Math.abs(direction.x), Math.abs(direction.y), Math.abs(direction.z))
  const ordered = boxes.map(({ section, box }) => {
    const at = box.getCenter(new Vector3()).dot(direction)
    const radius = box.getSize(new Vector3()).dot(abs) / 2
    return { section, at, low: at - radius, high: at + radius, shift: 0 }
  }).sort((a,b) => a.at - b.at)
  for (let i = 1; i < ordered.length; i++) {
    const prior = ordered[i - 1], here = ordered[i]
    here.shift = prior.shift + Math.max(0, prior.high - here.low) + gap
  }
  const anchor = ordered[Math.floor((ordered.length - 1) / 2)].shift
  const offsets = new Map(ordered.map(({section, shift}) => [section, shift - anchor]))
  const holders = rendered.filter(item => offsets.get(item.section))
  const localFrame = whole.clone()
  for (const {section, box} of boxes) localFrame.union(box.clone().translate(direction.clone().multiplyScalar(offsets.get(section))))
  const framing = new Box3()
  for (const ref of references.keys()) framing.union(localFrame.clone().applyMatrix4(ref.matrixWorld))
  const inverse = new Matrix3(), vector = new Vector3(), world = new Vector3()
  let from = 0, target = 0, started = 0
  const amount = t => unit(from, target, (t - started) / seconds)
  function restore () { for (const { holder, base } of holders) { holder.matrix.copy(base); holder.matrixWorldNeedsUpdate = true } }
  return {
    framing, amount,
    target: () => target,
    moving: t => from !== target && t - started < seconds,
    set (next, t, instant) {
      if (next === target) return
      from = instant ? next : amount(t)
      target = next; started = t
    },
    restore,
    draw (t) {
      const current = amount(t)
      if (!current) return
      for (const {holder, base, reference, section} of holders) {
        world.copy(direction).applyMatrix3(inverse.setFromMatrix4(reference.matrixWorld))
        vector.copy(world).multiplyScalar(current * offsets.get(section)).applyMatrix3(inverse.setFromMatrix4(holder.parent.matrixWorld).invert())
        holder.matrix.copy(base)
        holder.matrix.elements[12] += vector.x
        holder.matrix.elements[13] += vector.y
        holder.matrix.elements[14] += vector.z
      }
      figure.root.updateMatrixWorld(true)
    }
  }
}
