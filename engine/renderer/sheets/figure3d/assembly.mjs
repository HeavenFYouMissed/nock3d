// assembly.mjs — how a figure's parts hang together.
//
// A part written `on` another is that part's child: whatever the parent does, the child does with it (a dome on a
// saucer's hull, flaps on a wing, a bogie on a landing-gear strut). Its place is still found on the parent's surface
// (settle.mjs); here it takes on the parent's motion. An object's main body (the part most of the rest hangs on) carries
// the whole object when it travels or turns: a fuselage pitching up for takeoff lifts its wings and tail with it, a
// saucer's hull flying off takes its rim and lights. Parts that move on their own (a door, a hatch, a wheel) keep their
// own motion on top of what carries them, and never carry what they hang on.
//
// The motion a rider takes is its parent's change from rest in the frame they share: delta = posed · rest⁻¹. A rider
// with a mirror follows its parent's mirror image when the parent has one; one whose parent has none (a wing on the
// fuselage) takes the parent's own motion on both sides, so the plane pitches as one.
//
// Also here: the floor under what travels, and a follow-up move that starts where the last one held.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { motionsOf } from './schema.mjs'

/** Motions of an object's main body that carry the whole object (a spin stays the part's own: a wheel, a rotor). */
export const CARRIES = new Set(['advance', 'pivot', 'orbit', 'track'])
const TRAVELS = new Set(['advance', 'orbit', 'flow', 'ride', 'track'])

const slug = text => String(text ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export const plain = node => !node.board && !node.link && !node.between && !node.spread && !node.stream && !motionsOf(node).some(m => m?.type === 'flow' || m?.type === 'ride')

/** The sibling a part is written on (`on`, by id or name), or null. */
export function writtenOn (node, siblings, index) {
  if (node.on === undefined || node.on === null) return null
  const want = slug(node.on)
  if (!want) return null
  const first = index?.get(want)
  if (index && first !== node) return first || null
  return siblings.find(other => other !== node && (slug(other.id) === want || slug(other.name) === want)) || null
}

// Keep the first matching sibling in written order, whether its id or its name matched.
// A self-reference still needs the original search to skip that one sibling.
export function attachmentIndex (list) {
  const index = new Map()
  for (const node of list) {
    for (const key of [slug(node.id), slug(node.name)]) if (key && !index.has(key)) index.set(key, node)
  }
  return index
}

/** How many parts hang on `node` in `hangs` (child → parent), however deep. */
function hangingOn (node, hangs) {
  let count = 0
  for (const child of hangs.keys()) {
    for (let p = hangs.get(child); p; p = hangs.get(p)) if (p === node) { count++; break }
  }
  return count
}

/**
 * The part an object hangs on: the one most of its parts hang on, however deep (one at least; the first written of
 * equals), or, when none of its parts is written on another, its first part. Null for fewer than two parts.
 */
export function mainBodyOf (list, hangs) {
  const solid = list.filter(plain)
  if (solid.length < 2) return null
  let best = null
  for (const node of solid) {
    const count = hangingOn(node, hangs)
    if (count && (!best || count > best.count)) best = { node, count }
  }
  if (best) return best.node
  return solid[0]
}

/** A long translation of a fixed piece carries its object; articulated pieces remain independent. */
export function travelDriver (node) {
  if (/\b(door|lid|hatch|wheel|rotor|blade|lever|piston)\b/i.test(node.name || node.id || '')) return false
  const extent = Math.max(1, ...(Array.isArray(node.size) ? node.size : [node.size || 0]), 2 * (node.radius || 0), node.height || 0, node.length || 0)
  return motionsOf(node).some(m => m.type === 'advance' && m.path?.some(p =>
    Math.hypot(...p.map((v, axis) => v - m.path[0][axis])) > extent * 2))
}

/**
 * Who rides whom in one list of siblings → { hangs: Map child → parent, main, skipped: [{ node, why }] }. A part written
 * on another rides its original instance (a loop is left where it closes). Mirrored children also follow the reflected
 * instance. In an object's own list, when its main body travels or turns (CARRIES), every part that
 * hangs on nothing rides the main body too, but one with a trip of its own.
 */
export function ridersOf (list, { object = false } = {}) {
  const hangs = new Map()
  const skipped = []
  const index = list.length > 8 && list.some(n => n.on != null) ? attachmentIndex(list) : null
  for (const node of list) {
    const parent = writtenOn(node, list, index)
    if (!parent || !plain(node) || !plain(parent)) continue
    let loop = false
    for (let p = parent; p; p = hangs.get(p)) if (p === node) { loop = true; break }
    if (loop) { skipped.push({ node, why: 'loop' }); continue }
    hangs.set(node, parent)
  }
  let main = null
  if (object) {
    main = mainBodyOf(list, hangs)
    const driver = list.find(node => node !== main && plain(node) && !node.mirror && travelDriver(node))
    if (main && driver && !motionsOf(main).some(m => CARRIES.has(m?.type))) {
      hangs.delete(driver)
      hangs.set(main, driver)
      main = driver
    }
    if (main && motionsOf(main).some(m => CARRIES.has(m?.type))) {
      for (const node of list) {
        if (node === main || hangs.has(node) || !plain(node)) continue
        if (main.mirror && !node.mirror) continue
        // Something with a trip of its own (a tractor being lifted under a saucer) is its own traveller, not a loose part.
        if (motionsOf(node).some(m => TRAVELS.has(m?.type))) continue
        hangs.set(node, main)
      }
    } else main = null
  }
  return { hangs, main, skipped }
}

/** How many parents up a rider's chain goes (1 for one riding a part that rides nothing). */
export function rideDepth (node, hangs) {
  let depth = 0
  for (let p = hangs.get(node); p && depth < 64; p = hangs.get(p)) depth++
  return depth
}

// What riding carries: where a part is and which way it is turned. A pulse or a glow is the part's own (a heart's
// chambers each beat for themselves), and a flow's copies travel their own way.
const RIDES = new Set(['spin', 'swing', 'pivot', 'slide', 'advance', 'orbit', 'track'])
export const motionKey = motion => JSON.stringify(motion, (key, value) => value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : value)
/**
 * A rider's own motions without the ones its parent already has: riding carries those, so a copy would run twice (blades
 * written with their hub's spin, a dome with its hull's travel).
 */
export function ownBesides (motions, parent) {
  if (!parent) return motions
  const theirs = new Set(motionsOf(parent).filter(m => RIDES.has(m?.type)).map(motionKey))
  return motions.filter(m => !theirs.has(motionKey(m)))
}

/** A parent's change from rest: posed · rest⁻¹, into `out`. */
export function deltaOf (posed, rest, out = new Matrix4()) {
  return out.copy(rest).invert().premultiply(posed)
}

/**
 * The delta one side of a rider takes. `delta`: the parent's, in the frame they share. `mirror`: the reflection of the
 * rider's side (null for its first side). `parentMirrored`: whether the parent has a mirror image for that side to
 * follow. `instance`: true for a part's instance matrix (inside its side's reflection), false for a group's frame
 * (whose own matrix carries the reflection).
 */
export function sideDelta (delta, mirror, parentMirrored, instance, out = new Matrix4()) {
  out.copy(delta)
  if (!mirror) return out
  // The motion that side makes in the shared frame: the parent's own, or its mirror image's (M·delta·M). An instance
  // inside the reflection M takes M·that·M (M is its own inverse).
  if (parentMirrored) out.premultiply(mirror).multiply(mirror)
  if (instance) out.premultiply(mirror).multiply(mirror)
  return out
}

/** How far up something whose lowest point is at `bottom` must go to stand on the floor at `floorY` (0 when it does). */
export const floorLift = (bottom, floorY) => (Number.isFinite(bottom) && Number.isFinite(floorY) && bottom < floorY - 1e-4 ? floorY - bottom : 0)

const SLIDE_NEAR = 0.02

/**
 * An advance's path is offsets from where the part stands ([0, 0, 0] first). A model often writes where the part is and
 * where it should go instead: the first point is the part's own `at`. Then every point is read as a place in the space
 * `at` is written in (the first point taken off all of them). `at` at the origin, a path already starting at [0, 0, 0],
 * a path of one point and a route are left alone. → { move, read: names of the changed motions' count } (move is the
 * same object when nothing changed).
 */
export function readSlide (move, at) {
  if (!Array.isArray(at) || at.length !== 3 || !at.every(Number.isFinite) || at.every(v => Math.abs(v) < 1e-6)) return { move, read: false }
  let read = false
  const fix = m => {
    if (m?.type !== 'advance' || m.route || !Array.isArray(m.path) || m.path.length < 2 || !Array.isArray(m.path[0]) || m.path[0].length !== 3) return m
    if (!m.path[0].every((v, k) => Math.abs(v - at[k]) <= SLIDE_NEAR)) return m
    read = true
    return { ...m, path: m.path.map(p => p.map((v, k) => Math.round((v - at[k]) * 1e4) / 1e4)) }
  }
  const out = Array.isArray(move) ? move.map(fix) : fix(move)
  return { move: out, read }
}

/**
 * A follow-up travel on something that already went somewhere and stayed there starts from where it stands (else
 * a tractor lifted by a beam and set down would jump back first). `before`: its move until now (one
 * motion or a list), `next`: the new one. A new path that starts at the old end (written from where it was built) is
 * left alone; one that starts anywhere else is read from the old end. → the new move, its path shifted when it had to be.
 */
export function fromHeldEnd (before, next, at = null) {
  // A path written as places in the scene (it starts where the part stands now: its at plus the old end) is read as
  // places first (readSlide's rule, here against the place it holds), then from the old end as above.
  const held = motionsOf({ move: before }).find(m => m?.type === 'advance' && m.loop === false && Array.isArray(m.path) && m.path.length)
  const end = held?.path[held.path.length - 1]
  if (!Array.isArray(end) || end.every(v => Math.abs(v) < 1e-6)) return next
  const shift = m => {
    if (m?.type !== 'advance' || !Array.isArray(m.path) || !m.path.length) return m
    if (JSON.stringify(m.path) === JSON.stringify(held.path)) return m // the same trip again: a replay
    if (Array.isArray(at) && at.length === 3 && at.some(v => Math.abs(v) > 1e-6) && m.path.length >= 2 && Array.isArray(m.path[0]) && m.path[0].every((v, k) => Math.abs(v - ((at[k] ?? 0) + (end[k] ?? 0))) <= SLIDE_NEAR)) {
      return { ...m, path: m.path.map(p => p.map((v, k) => Math.round((v - (at[k] ?? 0)) * 1e4) / 1e4)) } // places in the scene: offsets from `at`
    }
    if (m.path[0].every((v, a) => Math.abs(v - (end[a] ?? 0)) < 1e-3)) return m
    return { ...m, path: m.path.map(p => p.map((v, a) => Math.round((v + (end[a] ?? 0)) * 1e4) / 1e4)) }
  }
  return Array.isArray(next) ? next.map(shift) : shift(next)
}

/** Direction encoded by a checked part axis. Kept separate from the object's centre line. */
export function axisVector (axis) {
  if (Array.isArray(axis)) return new Vector3(...axis).normalize()
  const direction = new Vector3()
  const letter = String(axis || 'y').slice(-1)
  direction.setComponent('xyz'.indexOf(letter), String(axis).startsWith('-') ? -1 : 1)
  return direction
}

/** Remove only a redundant alignment; a profile's roll remains part of its turn. */
export function singleTurn (node, natural) {
  if (!node.axis || !node.turn || !natural || node.between || node.link) return node
  const base = axisVector(natural)
  const desired = axisVector(node.axis)
  const rotated = base.clone().applyEuler(new Euler(...node.turn.map(angle => angle * Math.PI / 180)))
  if (Math.abs(base.dot(desired)) > 0.9999 || Math.abs(rotated.dot(desired)) < 0.9999) return node
  // Retain the full written rotation, including roll, and let the kernel keep its natural orientation.
  const { axis, ...once } = node
  return once
}

/** Quarter turns interpret vector scale in the containing frame; all other scales retain local semantics. */
export function placementScale (node) {
  const scale = node.scale
  if (!Array.isArray(scale) || !node.shape || !node.turn?.some(Boolean) || !node.turn.every(angle => Math.abs(angle / 90 - Math.round(angle / 90)) < 1e-8)) return scale
  const rotation = new Quaternion().setFromEuler(new Euler(...node.turn.map(angle => angle * Math.PI / 180)))
  return ['x', 'y', 'z'].map(letter => {
    const components = axisVector(letter).applyQuaternion(rotation).toArray().map(Math.abs)
    return scale[components.indexOf(Math.max(...components))]
  })
}
