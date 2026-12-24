// motion-mend.mjs — mends a motion written where it would move the wrong thing, before the figure is checked
// (parseFigure, beside readLooseStrips). Pure. → { input, mended }: the scene as given (the same object) when nothing
// was mended, else a copy, and plain sentences for each mend (the agent hears them).
//
// What it is for: a car's four wheels in one group, and the spin written on the group. A group turns about its own middle,
// so the wheels would go round under the car like plates on a turntable. A fan is the same shape of writing and is right (its blades ring a hub that sits on the axis), so the
// rule tells the two apart by what the group holds:
//   - keep the spin on a group that has a ring (`around`), a round part sitting on the spin axis (a hub or shaft), or
//     that is a whole object of the scene (a root part: the object turning as one);
//   - otherwise, when every placed part of the group stands off the axis, the spin comes off the group: a round part in
//     it (a wheel, a roller, a gear) turns on its own axle instead, the rest stay still, and one sentence says so.
// A round part spun about a letter that is neither its own axis nor the one it lies along would wobble like a coin; it
// is spun on its own axle instead.

import { shapeAxis } from './shapes.mjs'
import { LIMITS, plainCopy } from './schema.mjs'

const isNodeish = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
const DEG = Math.PI / 180
const motionsOf = node => (Array.isArray(node.move) ? node.move : node.move ? [node.move] : Array.isArray(node.motion) ? node.motion : node.motion ? [node.motion] : [])
const who = node => node.name || node.id || 'a part'
const isSpin = m => isNodeish(m) && m.type === 'spin'

/** A node's own axis letter as it stands in its group, after its turn ('x'|'y'|'z'), or null for a shape with none. */
function standingAxis (node) {
  const own = shapeAxis(node)
  if (!own) return null
  const t = Array.isArray(node.turn) ? node.turn.map(d => (Number(d) || 0) * DEG) : [0, 0, 0]
  // Rotate the unit vector by Euler XYZ (as settle.mjs turnOf does), then read the dominant axis.
  let [x, y, z] = AXES[own]
  const rx = ([a, b, c]) => [a, b * Math.cos(t[0]) - c * Math.sin(t[0]), b * Math.sin(t[0]) + c * Math.cos(t[0])]
  const ry = ([a, b, c]) => [a * Math.cos(t[1]) + c * Math.sin(t[1]), b, -a * Math.sin(t[1]) + c * Math.cos(t[1])]
  const rz = ([a, b, c]) => [a * Math.cos(t[2]) - b * Math.sin(t[2]), a * Math.sin(t[2]) + b * Math.cos(t[2]), c]
  ;[x, y, z] = rz(ry(rx([x, y, z])))
  const best = [['x', Math.abs(x)], ['y', Math.abs(y)], ['z', Math.abs(z)]].sort((a, b) => b[1] - a[1])[0]
  return best[1] > 0.999 ? best[0] : null
}

/** Distance of a point from the axis line through the origin. */
function offAxis (at, axis) {
  const [x, y, z] = at
  return axis === 'x' ? Math.hypot(y, z) : axis === 'y' ? Math.hypot(x, z) : Math.hypot(x, y)
}

/**
 * Reads a group spin that would carry parts round like a turntable, and a round part spun about a letter that would
 * wobble it, and mends them. → { input, mended } (see the file header).
 */
export function readGroupSpins (input) {
  if (!isNodeish(input)) return { input, mended: [] }
  const roots = new Set()
  const lists = []
  const gather = (list, depth = 0, root = false) => {
    if (!Array.isArray(list) || depth > LIMITS.depth + 2) return
    lists.push(list)
    for (const node of list) {
      if (!isNodeish(node)) continue
      if (root) roots.add(node)
      gather(node.group, depth + 1)
      gather(node.parts, depth + 1, Array.isArray(node.parts)) // an object of objects: its parts are its roots
    }
  }
  gather(input.parts, 0, true); gather(input.objects, 0, false)
  const wanted = lists.some(list => list.some(node => isNodeish(node) && (
    (Array.isArray(node.group) && !roots.has(node) && motionsOf(node).some(isSpin)) ||
    (node.shape && shapeAxis(node) && motionsOf(node).some(m => isSpin(m) && m.axis && m.axis !== shapeAxis(node) && m.axis !== standingAxis(node)))
  )))
  if (!wanted) return { input, mended: [] }
  const work = plainCopy(input)
  const mended = []
  let changed = false
  const workRoots = new Set()
  const walk = (list, depth = 0, root = false) => {
    if (!Array.isArray(list) || depth > LIMITS.depth + 2) return
    for (const node of list) {
      if (!isNodeish(node)) continue
      if (root) workRoots.add(node)
      if (Array.isArray(node.group) && !workRoots.has(node)) mendGroupSpin(node)
      else if (node.shape) mendCoinSpin(node)
      walk(node.group, depth + 1)
      walk(node.parts, depth + 1, Array.isArray(node.parts))
    }
  }
  function setMotions (node, list) {
    const key = node.move !== undefined ? 'move' : 'motion'
    if (!list.length) delete node[key]
    else node[key] = list.length === 1 ? list[0] : list
    changed = true
  }
  function mendCoinSpin (node) {
    const own = shapeAxis(node)
    if (!own) return
    const standing = standingAxis(node)
    const motions = motionsOf(node)
    const bad = motions.find(m => isSpin(m) && m.axis && m.axis !== own && m.axis !== standing)
    if (!bad) return
    setMotions(node, motions.map(m => (m === bad ? { ...m, axis: own } : m)))
    mended.push(`${who(node)}: spun about "${bad.axis}" it would wobble like a coin; a round part turns on its own axle, so it spins about its "${own}"`)
  }
  function mendGroupSpin (group) {
    const motions = motionsOf(group)
    const spins = motions.filter(isSpin)
    if (!spins.length) return
    const children = group.group.filter(isNodeish)
    if (children.some(child => child.around)) return // a ring round the axis: a rotor, a wheel of blades
    for (const spin of spins) {
      const axis = ['x', 'y', 'z'].includes(spin.axis) ? spin.axis : 'y'
      // Where each part stands in the group: its at (riders on another part stand with it).
      const byName = new Map(children.map(child => [String(child.id || child.name || '').toLowerCase(), child]))
      const placeOf = (child, depth = 0) => {
        if (Array.isArray(child.at) && child.at.length === 3 && child.at.every(Number.isFinite)) return child.at
        const on = typeof child.on === 'string' ? byName.get(child.on.trim().toLowerCase()) : null
        if (on && on !== child && depth < 4) return placeOf(on, depth + 1)
        return Array.isArray(child.at) ? null : [0, 0, 0]
      }
      const placed = children.map(child => ({ child, at: placeOf(child) })).filter(entry => entry.at)
      if (!placed.length) return
      // A single assembly hung off the axis (a car on a loop) is carried round it on purpose.
      if (placed.length === 1 && Array.isArray(placed[0].child.group)) continue
      const spread = Math.max(...placed.map(entry => Math.hypot(...entry.at)))
      const near = Math.max(0.05, spread * 0.12)
      // A round part on the axis is a hub or a shaft: the group is a rotor, and turning it as one is right.
      if (placed.some(entry => shapeAxis(entry.child) && offAxis(entry.at, axis) <= near)) return
      if (!placed.every(entry => offAxis(entry.at, axis) > near)) return
      // Every part stands off the axis: the spin comes off the group; the round parts turn on their own axles.
      const rolling = []
      for (const { child } of placed) {
        const own = shapeAxis(child)
        if (!own || motionsOf(child).some(isSpin)) continue
        setMotions(child, [...motionsOf(child), { type: 'spin', axis: own, speed: spin.speed ?? 0.5 }])
        rolling.push(who(child))
      }
      setMotions(group, motionsOf(group).filter(m => m !== spin))
      const parts = placed.length
      mended.push(rolling.length
        ? `${who(group)}: a spin on the whole group would carry its ${parts} parts round its middle like a turntable (none sits on the axis); ${rolling.join(', ')} now turn on their own axles and the rest stay still`
        : `${who(group)}: a spin on the whole group would carry its ${parts} parts round its middle like a turntable (none sits on the axis), and none of them is round; nothing turns`)
    }
  }
  walk(work.parts, 0, true); walk(work.objects, 0, false)
  return { input: changed ? work : input, mended }
}
