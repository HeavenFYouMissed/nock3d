// layout.mjs — a scene of several objects, laid out so they stand apart. Our own code,
// on three's Box3. Called by the build once the rest pose is posed (it measures real boxes), before the bounds, the
// cut and the links are worked out. It only sets matrices the build owns (each object's holder, a top frame's place,
// a traveller's path or motion); the spec is never changed, so the same spec always lays out the same way.
//
//   1. Size: an object without its own scale is brought to read beside the main subject (no bigger than 1.25 times
//      it, no smaller than a tenth of it). Not on a board, and not an object made only of kits: those are built to
//      one toy scale (a person is 1 tall) and keep it, so a squad stays the size of its boat.
//   2. Attached objects hang from what they touch (their holder moves into its frame, so they go where it goes):
//      touches (at a point, or beside it on the right), sits-on (on top), wraps (round its centre).
//   3. Free objects that stay where they are (they may spin, swell or slide in place) stand apart: the main subject
//      keeps its place, an object without `at` goes beside the row (right, then left), and then any two that still
//      overlap are pushed apart along x or z, whichever is shorter. Not on a board: the board's places are the scene's
//      own. Nothing is dropped or lifted: a submarine floats.
//   4. Travellers (an object that orbits or flows along a path) are kept out of the solid ones: a path is pushed out
//      of every box (grown by the traveller's own half size) and smoothed; an orbit's radius moves out past whatever
//      it would cross; a slide is shortened until it clears.
import { Box3, CatmullRomCurve3, Matrix4, Vector3 } from 'three'
import { motionsOf } from './schema.mjs'
import { alongPolyline } from './motion.mjs'

export const SIZE_RANGE = Object.freeze({ min: 0.1, max: 1.25 })
const AXIS = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) }

const longest = box => { const s = box.getSize(new Vector3()); return Math.max(s.x, s.y, s.z, 1e-6) }
const overlaps = (a, b, eps) => a.max.x - b.min.x > eps && b.max.x - a.min.x > eps && a.max.y - b.min.y > eps && b.max.y - a.min.y > eps && a.max.z - b.min.z > eps && b.max.z - a.min.z > eps
const shifted = (box, offset) => box.clone().translate(offset)
const under = (leaf, ancestor) => { for (let o = leaf.parent; o; o = o.parent) if (o === ancestor) return true; return false }

/** How an object moves as a whole: 'orbit' or 'flow' (it travels), 'slide' (in place, but it sweeps), or null. */
function travelOf (node) {
  const types = motionsOf(node).map(m => m.type)
  if (types.includes('flow')) return 'flow'
  if (types.includes('orbit')) return 'orbit'
  if (types.includes('slide')) return 'slide'
  // A route is worked out from where things stand and stops in front of what is in its way (story.mjs): never cut.
  // (A glide, the stage's own move for a part put somewhere else, ends exactly where it was put: never cut.)
  if (motionsOf(node).some(m => m.type === 'advance' && !m.route && !m.glide)) return 'advance'
  return null
}

export function * layoutObjectsSteps ({ objects, leaves, named, measure, travels, flowPath, update, toyScale = false }) {
  for (const object of objects) object.travel = travelOf(object.node)
  // Which object every name belongs to, for attach targets; and each object's root (what it hangs from, in the end).
  const ownerOf = new Map()
  for (const object of objects) {
    const walk = list => { for (const n of list) { if (n.name) ownerOf.set(n.name.toLowerCase(), object); if (n.group) walk(n.group) } }
    walk([object.node])
  }
  for (const object of objects) {
    let at = object
    for (let steps = 0; at?.attach && steps <= objects.length; steps++) at = ownerOf.get(at.attach.to.toLowerCase()) || null
    object.root = at && !at.attach ? at : null // null: hangs from loose parts (scenery), placed with them
  }

  // One fixed root has no neighbours, attachments or route to lay out.
  if (objects.length === 1 && !objects[0].attach && !objects[0].travel) return

  // An object's own box at rest: a traveller's first copy, or every part that stays put.
  const ownBox = object => {
    const box = new Box3()
    if (object.travel === 'flow' || object.travel === 'orbit') measure(box, leaf => leaf.owner === object && under(leaf, object.top[0].object))
    else measure(box, leaf => leaf.owner === object && !travels(leaf))
    if (box.isEmpty()) measure(box, leaf => leaf.owner === object)
    return box
  }
  // A root with everything attached to it.
  const unitBox = object => {
    const box = ownBox(object)
    measure(box, leaf => leaf.owner && leaf.owner !== object && leaf.owner.root === object && !travels(leaf))
    return box
  }

  // 1. Size.
  const main = objects.find(o => o.main) || objects[0]
  const boxes = new Map()
  for (const o of objects) { yield; boxes.set(o, ownBox(o)) }
  const mainLong = longest(boxes.get(main))
  let rescaled = false
  for (const object of objects) {
    if (object === main || object.attach || object.node.scale !== undefined) continue
    if (toyScale || object.node.group.every(node => node.kit)) continue
    const ratio = longest(boxes.get(object)) / mainLong
    const k = ratio > SIZE_RANGE.max ? SIZE_RANGE.max / ratio : (ratio < SIZE_RANGE.min ? SIZE_RANGE.min / ratio : 1)
    if (k === 1) continue
    object.scale = k
    const scale = new Matrix4().makeScale(k, k, k)
    for (const frame of object.top) frame.place = frame.place.clone().multiply(scale)
    rescaled = true
  }
  if (rescaled) { update(); for (const o of objects) { yield; boxes.set(o, ownBox(o)) } }
  const gap = mainLong * 0.08

  // 2. Attachments, targets first.
  const placed = new Set(objects.filter(o => !o.attach))
  let pending = objects.filter(o => o.attach)
  while (pending.length) {
    const ready = pending.filter(o => { const target = ownerOf.get(o.attach.to.toLowerCase()); return !target || placed.has(target) })
    if (!ready.length) break // a ring; the schema refuses those
    for (const object of ready) { attach(object); placed.add(object) }
    pending = pending.filter(o => !ready.includes(o))
  }
  function attach (object) {
    const entry = named.get(object.attach.to.toLowerCase())
    if (!entry) return
    const targetOwner = (entry.frames[0] || entry.leaves[0])?.owner || null
    let frame
    const box = new Box3()
    if (entry.frames.length) {
      frame = entry.frames[0].object
      measure(box, leaf => under(leaf, frame) && leaf.owner === targetOwner && !travels(leaf))
    } else {
      const leaf = entry.leaves[0]
      if (!leaf) return
      frame = leaf.parent
      measure(box, l => l === leaf)
    }
    if (box.isEmpty()) return
    frame.updateWorldMatrix(true, false)
    const local = box.applyMatrix4(frame.matrixWorld.clone().invert())
    const tc = local.getCenter(new Vector3())
    const mine = boxes.get(object)
    const mc = mine.getCenter(new Vector3())
    const at = object.attach.at ? new Vector3(...object.attach.at) : new Vector3()
    const contact = object.attach.contact || 'touches'
    if (contact === 'wraps') object.offset.copy(tc).add(at)
    else if (contact === 'sits-on') object.offset.set(tc.x - mc.x + at.x, local.max.y - mine.min.y + at.y, tc.z - mc.z + at.z)
    else if (object.attach.at) object.offset.copy(at)
    else object.offset.set(local.max.x - mine.min.x, local.min.y - mine.min.y, tc.z - mc.z)
    frame.add(object.holder)
    object.holder.matrix.makeTranslation(object.offset.x, object.offset.y, object.offset.z)
    object.holder.matrixWorldNeedsUpdate = true
  }
  update()
  yield

  // 3. Free objects that stay put stand apart. Not on a board: there every place is the scene's own, in the board's
  // coordinates (ships in a harbour, a car's frame, wheels and body written over one another), and an object written
  // with no place of its own stands where its parts say.
  const roots = objects.filter(o => !o.attach)
  const still = roots.filter(o => o.travel !== 'flow' && o.travel !== 'orbit')
  if (still.length > 1 && !toyScale) {
    const anchor = still.includes(main) ? main : still[0]
    const rest = new Map(still.map(o => [o, sweptBox(o, unitBox(o))]))
    const anchorBox = rest.get(anchor)
    const anchorCentre = anchorBox.getCenter(new Vector3())
    let right = anchorBox.max.x
    let left = anchorBox.min.x
    let side = 1
    for (const object of still) {
      if (object === anchor || object.node.at) continue
      const box = rest.get(object)
      const c = box.getCenter(new Vector3())
      const dx = side > 0 ? right + gap - box.min.x : left - gap - box.max.x
      object.offset.set(dx, 0, anchorCentre.z - c.z)
      if (side > 0) right = box.max.x + dx; else left = box.min.x + dx
      side = -side
    }
    const eps = mainLong * 1e-4
    for (let round = 0; round < 12; round++) {
      let moved = false
      for (let i = 1; i < still.length; i++) {
        yield
        for (let j = 0; j < i; j++) {
          let fixed = still[j]
          let mover = still[i]
          if (mover === anchor) [fixed, mover] = [mover, fixed]
          // A frozen object (frozen.mjs) stands where its at says: the other one moves; two frozen ones never move.
          if (mover.node.frozen && !fixed.node.frozen) [fixed, mover] = [mover, fixed]
          if (mover.node.frozen) continue
          const a = shifted(rest.get(fixed), fixed.offset).expandByScalar(gap / 2)
          const b = shifted(rest.get(mover), mover.offset).expandByScalar(gap / 2)
          if (!overlaps(a, b, eps)) continue
          const ways = [[a.max.x - b.min.x, 'x', 1], [b.max.x - a.min.x, 'x', -1], [a.max.z - b.min.z, 'z', 1], [b.max.z - a.min.z, 'z', -1]]
          ways.sort((p, q) => p[0] - q[0])
          const [amount, axis, sign] = ways[0]
          mover.offset[axis] += sign * (amount + eps * 2)
          moved = true
        }
      }
      if (!moved) break
    }
    for (const object of still) object.holder.matrix.makeTranslation(object.offset.x, object.offset.y, object.offset.z)
    update()
    yield
  }

  // 4. Travellers and sliders keep out of everything solid that is not their own.
  const obstacles = []
  for (const object of still) { yield; obstacles.push({ owner: object, box: unitBox(object) }) }
  for (const leaf of leaves) {
    // The board and its ground are what everything stands on, not something to keep out of.
    if (leaf.owner || travels(leaf) || !leaf.batches.length || leaf.node.board) continue
    yield
    const box = measure(new Box3(), l => l === leaf)
    if (!box.isEmpty()) obstacles.push({ owner: null, box })
  }
  for (const object of roots) {
    if (!object.travel) continue
    const others = obstacles.filter(o => o.owner !== object).map(o => o.box)
    if (!others.length) continue
    const mine = ownBox(object)
    const reach = longest(mine) / 2 + gap / 2
    if (object.travel === 'flow') routePath(object, others, reach)
    else if (object.travel === 'orbit') routeOrbit(object, others, reach, mine)
    else if (object.travel === 'advance') clampAdvance(object, others, mine)
    else clampSlide(object, others, mine)
  }
  update()
  yield

  /** A slider's box over its whole travel, from its rest box (the rest pose is at one end of the slide). */
  function sweptBox (object, box, distance = null) {
    if (object.travel !== 'slide') return box
    const frame = object.top[0]
    const slide = frame.own.find(m => m.type === 'slide')
    const d = distance ?? slide.distance
    const dir = AXIS[slide.axis || 'y'].clone().transformDirection(frame.object.matrixWorld)
    const base = shifted(box, dir.clone().multiplyScalar(-slide.distance / 2)) // the middle of its travel
    return shifted(base, dir.clone().multiplyScalar(d / 2)).union(shifted(base, dir.clone().multiplyScalar(-d / 2)))
  }

  function clampSlide (object, others, box) {
    const hits = d => others.some(o => overlaps(sweptBox(object, box, d), o, gap * 0.05))
    const slide = object.top[0].own.find(m => m.type === 'slide')
    if (!hits(slide.distance)) return
    let lo = 0
    let hi = slide.distance
    for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (hits(mid)) hi = mid; else lo = mid }
    for (const frame of object.top) frame.own = frame.own.map(m => m === slide || (m.type === 'slide' && m.axis === slide.axis) ? { ...m, distance: lo } : m)
    object.clamped = { distance: lo, was: slide.distance }
  }

  /**
   * An advance that would run through something stops short of it (a cart at a wall): its reach is cut. Only by what it
   * would pass through: a way that ends in or on a thing is going there and goes all the way (a plane coming down onto
   * the runway of its island, a board into its case). What it stands in at the start is not in its way either.
   */
  function clampAdvance (object, all, box) {
    const advance = object.top[0].own.find(m => m.type === 'advance')
    const start = alongPolyline(advance.path, 0)
    const at = u => { const p = alongPolyline(advance.path, u); return new Vector3(p[0] - start[0], p[1] - start[1], p[2] - start[2]) }
    // It stops a little short (a twentieth of the gap) across the ground; standing on something is not a hit.
    const margin = gap * 0.05
    const near = (a, b) => a.max.y - b.min.y > margin && b.max.y - a.min.y > margin &&
      a.max.x - b.min.x > -margin && b.max.x - a.min.x > -margin && a.max.z - b.min.z > -margin && b.max.z - a.min.z > -margin
    const ended = shifted(box, at(1))
    const others = all.filter(o => !near(box, o) && !near(ended, o))
    const hits = u => {
      for (let k = 1; k <= 24; k++) if (others.some(o => near(shifted(box, at(u * k / 24)), o))) return true
      return false
    }
    if (!others.length || !hits(1)) return
    let lo = 0
    let hi = 1
    for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (hits(mid)) hi = mid; else lo = mid }
    for (const frame of object.top) frame.own = frame.own.map(m => m.type === 'advance' ? { ...m, reach: lo } : m)
    object.clamped = { reach: lo }
  }

  function routeOrbit (object, others, reach, box) {
    const frame = object.top[0]
    const orbit = frame.own.find(m => m.type === 'orbit')
    const axisName = orbit.axis || 'y'
    const axis = AXIS[axisName]
    const parent = frame.object.parent
    parent.updateWorldMatrix(true, false)
    const toLocal = parent.matrixWorld.clone().invert()
    const centre = new Vector3(...(orbit.center || [0, 0, 0]))
    const p = box.getCenter(new Vector3()).applyMatrix4(toLocal)
    const rel = p.clone().sub(centre)
    const along = rel.dot(axis)
    const radial = rel.clone().addScaledVector(axis, -along)
    let r = radial.length()
    const dir = r > 1e-9 ? radial.divideScalar(r) : new Vector3(axisName === 'x' ? 0 : 1, 0, axisName === 'x' ? 1 : 0)
    const [u, v] = axisName === 'x' ? ['y', 'z'] : axisName === 'y' ? ['x', 'z'] : ['x', 'y']
    const blocked = []
    for (const world of others) {
      const b = world.clone().applyMatrix4(toLocal).expandByScalar(reach)
      if (along + centre[axisName] < b.min[axisName] || along + centre[axisName] > b.max[axisName]) continue
      const du = Math.max(0, b.min[u] - centre[u], centre[u] - b.max[u])
      const dv = Math.max(0, b.min[v] - centre[v], centre[v] - b.max[v])
      const far = Math.hypot(Math.max(Math.abs(b.min[u] - centre[u]), Math.abs(b.max[u] - centre[u])), Math.max(Math.abs(b.min[v] - centre[v]), Math.abs(b.max[v] - centre[v])))
      blocked.push([Math.hypot(du, dv), far])
    }
    blocked.sort((a, b) => a[0] - b[0])
    const merged = []
    for (const span of blocked) { const last = merged[merged.length - 1]; if (last && span[0] <= last[1]) last[1] = Math.max(last[1], span[1]); else merged.push([...span]) }
    const hit = merged.find(([lo, hi]) => r > lo && r < hi)
    if (!hit) return
    const next = hit[0] > reach && r - hit[0] < hit[1] - r ? hit[0] : hit[1]
    const shift = dir.clone().multiplyScalar(next - r)
    for (const f of object.top) { f.place = f.place.clone(); f.place.elements[12] += shift.x; f.place.elements[13] += shift.y; f.place.elements[14] += shift.z }
    object.routed = { radius: next, was: r }
    r = next
  }

  function routePath (object, others, reach) {
    const frame = object.top[0]
    const parent = frame.object.parent
    parent.updateWorldMatrix(true, false)
    const toLocal = parent.matrixWorld.clone().invert()
    const walls = others.map(b => b.clone().applyMatrix4(toLocal).expandByScalar(reach))
    const curve = flowPath(frame)
    let points = curve.getSpacedPoints(72)
    const push = list => {
      let changed = false
      for (const p of list) {
        for (let round = 0; round < 4; round++) {
          const wall = walls.find(b => b.containsPoint(p))
          if (!wall) break
          // Out through the nearest side or the top; never down through the floor.
          const ways = [[wall.max.x - p.x, 'x', wall.max.x], [p.x - wall.min.x, 'x', wall.min.x], [wall.max.z - p.z, 'z', wall.max.z], [p.z - wall.min.z, 'z', wall.min.z], [wall.max.y - p.y, 'y', wall.max.y]]
          ways.sort((a, b) => a[0] - b[0])
          const [, axis, to] = ways[0]
          p[axis] = to + Math.sign(to - wall.getCenter(new Vector3())[axis]) * reach * 0.02
          changed = true
        }
      }
      return changed
    }
    const smooth = list => list.map((p, i) => i === 0 || i === list.length - 1 ? p.clone() : p.clone().multiplyScalar(0.5).addScaledVector(list[i - 1], 0.25).addScaledVector(list[i + 1], 0.25))
    if (!push(points)) return
    for (let k = 0; k < 6; k++) { points = smooth(points); push(points) }
    let next = new CatmullRomCurve3(points.filter((_, i) => i % 2 === 0 || i === points.length - 1), false, 'centripetal')
    // The curve between the kept points can cut a corner: check it densely and keep the dense line if it does.
    const dense = next.getSpacedPoints(90)
    if (push(dense)) next = new CatmullRomCurve3(dense, false, 'catmullrom', 0)
    for (const f of object.top) f.path = next
    object.routed = { points: next.points.length }
  }
}
