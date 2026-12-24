// story.mjs — a scene's story in the build: routes worked out from where parts really stand, crowds that march member
// by member, motions that wait for another to end, and Play.
//
// Everything stays declarative: the figure says `route: ["bridge", "gate"]`, `stagger: 0.3`, `after: "soldiers"` (schema.mjs) and this works out the rest
// once the scene is laid out (build.mjs calls resolveStory after layout.mjs, so the places are the real ones):
//
//   1. Movers: a part or group whose advance has a route or a stagger. Its members are its copies (a kit's crowd: each
//      spot of the spread, all of a member's pieces together; a row's copies) or, for a group written with copies, each
//      copy of the group; else it is one member itself. A mover whose members are its copies no longer moves as a block
//      (its advance is marked `members`); each copy carries its own march (copy.march, on the mover's clock).
//   2. The way (the spine), from the front of the crowd: each named stop is that part's box as it stands. One it can
//      stand on (a bridge, a road, a tile of ground: its top no higher than about half a member) is crossed end to end
//      along its length, stepping up onto it; one it cannot (a gate, a wall) is walked up to and stopped in front of, a
//      member's half width and a little more short of its face. [x, y, z] stops are places in the scene.
//   3. Each member follows the spine where it stands in the crowd (offset pursuit: its place beside and behind the front
//      turns with the way), squeezed across to fit a bridge and spread back in front of a narrow gate, so a wide crowd
//      funnels over a bridge instead of walking on the water. It sets off `stagger` seconds after the one in front (with
//      a little give), at the crowd's steady pace, faces its way, and people walk (a bob and a sway; motion.mjs).
//   4. `after`: a part's motion starts only once every once-only motion of the part it names (its own, what is inside
//      it, or a group it is in) has ended; build.mjs update asks `ready` before starting it. The story records when each
//      once-only motion first started (item.storyAt, on the motion clock); `planPlay` lays those out again from now
//      (motion.mjs planReplay) as cues (item.cue, on the build clock), so Play replays the story in the order it was told.
//
// One owner of facing per copy (with the jointed figures): a marching copy is turned to its way here (its
// march: copy.march, marchTurn) and its rig adds no turn of its own; it gets copy.travel = { moving, speed, heading,
// distance, walk } as it is posed (build.mjs poseLeaf), which the rig's walk reads. Everything else that travels (an
// ordinary advance, a flow, a marching group's frames) is read by the build's chainTravel (travel.mjs), which the rig
// turns to face.
//
// Methods read before writing this (open references, none of their code is here): offset pursuit and path following
// as steering behaviours (yuka's OffsetPursuitBehavior and FollowPathBehavior: a follower keeps its offset in the
// leader's own frame and looks ahead along the path; it arrives, slowing, at the last point); stagger by order in a
// group (anime.js v3 `stagger`: each one's delay a fixed step times its rank from the front).
import { Box3, Quaternion, Vector3 } from 'three'
import { KITS } from './kits.mjs'
import { isOnce, MARCH, memberLag, motionLength, polylineLength } from './motion.mjs'
import { resolveRipple } from './ripple.mjs'
import { placeSlug } from './schema.mjs'

const Y = new Vector3(0, 1, 0)
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const share = v => (v <= 0 ? 0 : v >= 1 ? 1 : v) // a share, 0..1
const isMarch = m => m.type === 'advance' && !m.loop && !m.members && !m.march && (m.route || m.stagger !== undefined)

/** The entry a route stop or an after names: by id, by name, or by the id a name makes ("Main gate" → main-gate). */
export function entryNamed ({ byId, named }, name) {
  const text = String(name)
  const want = text.toLowerCase()
  if (byId.has(text)) return byId.get(text)
  if (byId.has(want)) return byId.get(want)
  if (named.has(want)) return named.get(want)
  const slug = placeSlug(text)
  if (byId.has(slug)) return byId.get(slug)
  for (const entry of byId.values()) if (entry.name && placeSlug(entry.name) === slug) return entry
  return null
}

/** Whether entry `id` is `entry` or inside it. */
function inside (byId, entry, id) {
  for (let e = entry; e; e = e.parentId ? byId.get(e.parentId) : null) if (e.id === id) return true
  return false
}
const under = (object, ancestor) => { for (let o = object; o; o = o.parent) if (o === ancestor) return true; return false }
const flat = v => new Vector3(v.x, 0, v.z)
const yawOf = matrix => { const e = matrix.elements; return Math.atan2(-e[2], e[0]) }

/**
 * Works out every march and every after once the scene stands where it will (build.mjs, after the layout, at rest).
 * `measureId(id, box)`: a part's box as posed now; `update()`: poses the rest pose again.
 */
export function resolveStory ({ leaves, frames, byId, named, measureId, update }) {
  const movers = findMovers(leaves, frames)
  // Movers carried member by member stop moving as a block first, so their members' places are measured at home.
  for (const mover of movers) {
    mover.members = membersOf(mover, leaves)
    if (mover.members.kind === 'copies') for (const item of mover.items) item.own = item.own.map(m => (m.type === 'advance' ? { ...m, members: true } : m))
  }
  if (movers.some(mover => mover.members.kind === 'copies')) update()
  for (const mover of movers) marchOf(mover, { leaves, frames, byId, named, measureId })
  linkAfters({ leaves, frames, byId, named })
}

/** Parts and groups whose advance has a route or a stagger: { kind, items, motion, entry }. Copies of one group are one mover. */
function findMovers (leaves, frames) {
  const movers = []
  const seen = new Map() // a group's id and the object its copies hang from → its mover
  for (const frame of frames) {
    const motion = frame.own.find(isMarch)
    if (!motion) continue
    const key = `${frame.id}\u0000${frame.object.parent?.uuid}`
    if (seen.has(key)) { seen.get(key).items.push(frame); continue }
    const mover = { kind: 'frame', items: [frame], motion, id: frame.id }
    seen.set(key, mover)
    movers.push(mover)
  }
  for (const leaf of leaves) {
    const motion = leaf.own.find(isMarch)
    if (motion && !leaf.link && !leaf.flow) movers.push({ kind: 'leaf', items: [leaf], motion, id: leaf.id })
  }
  return movers
}

/** A mover's members: { kind: 'frames', list: [frame] } or { kind: 'copies', list: [{ home, copies: [{ leaf, c }] }] }. */
function membersOf (mover, leaves) {
  if (mover.kind === 'frame') {
    if (mover.items.length > 1) return { kind: 'frames', list: mover.items }
    const frame = mover.items[0]
    const inner = leaves.filter(leaf => !leaf.link && !leaf.flow && under(leaf.parent, frame.object))
    if (!inner.some(leaf => leaf.copies.length > 1)) return { kind: 'frames', list: [frame] }
    return { kind: 'copies', leaves: inner, list: [] }
  }
  return { kind: 'copies', leaves: mover.items, list: [] }
}

/**
 * Whether a mover's members walk (people), or roll, sail and fly (everything else): { walk, legs }. A kit says so with
 * `walks`; one with `legs` swings its own legs as it travels (its walk cycle reads the travel signal), so the march
 * leaves out its bob and sway and keeps only the heading.
 */
function walks (mover, frames) {
  const walker = node => node?.kit === 'person' || Boolean(node?.kit && (KITS[node.kit]?.walks || KITS[node.kit]?.legs))
  const kitOf = item => (walker(item.node) ? item.node : mover.kind === 'frame' ? frames.find(frame => under(frame.object, item.object) && walker(frame.node))?.node : null)
  for (const item of mover.items) {
    const node = kitOf(item)
    if (node) return { walk: true, legs: Boolean(KITS[node.kit]?.legs) }
  }
  return { walk: false, legs: false }
}

/** One mover's march: its members' places, the way, each member's own path, place in the line, pace and turn. */
function marchOf (mover, { frames, byId, named, measureId }) {
  const m = mover.motion
  const first = mover.items[0]
  // Where each member stands (world), and the matrix from world into the space its own offsets are in.
  const members = []
  if (mover.members.kind === 'frames') {
    for (const frame of mover.members.list) {
      const parent = frame.object.parent
      parent.updateWorldMatrix(true, false)
      const toWorld = parent.matrixWorld.clone().multiply(frame.base)
      const at = new Vector3().setFromMatrixPosition(frame.place)
      members.push({ frame, home: at.clone().applyMatrix4(toWorld), toLocal: toWorld.clone().invert(), at, rest: yawOf(frame.place) })
    }
  } else {
    const byKey = new Map()
    for (const leaf of mover.members.leaves) {
      leaf.parent.updateWorldMatrix(true, false)
      const toLocal = leaf.parent.matrixWorld.clone().invert()
      leaf.copies.forEach((copy, c) => {
        const spot = new Vector3().setFromMatrixPosition(copy.array)
        const home = spot.clone().applyMatrix4(leaf.parent.matrixWorld)
        const key = [home.x, home.y, home.z].map(v => Math.round(v * 1e3)).join(',')
        if (!byKey.has(key)) { const member = { home, copies: [] }; byKey.set(key, member); members.push(member) }
        byKey.get(key).copies.push({ leaf, c, copy, spot, toLocal, rest: yawOf(copy.array) })
      })
    }
    mover.members.list = members
  }
  if (!members.length) return
  // The crowd's size: how tall a member is, and half the room each takes across the ground.
  const box = measureId(mover.id, new Box3())
  const size = box.isEmpty() ? new Vector3(1, 1, 1) : box.getSize(new Vector3())
  const height = Math.max(size.y, 1e-3)
  let half
  if (members.length > 1) {
    const near = members.map((a, i) => Math.min(...members.filter((_, j) => j !== i).map(b => Math.hypot(a.home.x - b.home.x, a.home.z - b.home.z))))
    near.sort((a, b) => a - b)
    half = Math.min(near[Math.floor(near.length / 2)] / 2, Math.max(size.x, size.z) / 2)
  } else half = Math.max(size.x, size.z) / 2
  half = Math.max(half, 1e-3)
  const centre = members.reduce((sum, member) => sum.add(member.home), new Vector3()).multiplyScalar(1 / members.length)
  const ground = Math.min(...members.map(member => member.home.y))
  // The way from the middle of the crowd, and which way it first heads: the crowd's own across and along.
  const toWorld = mover.kind === 'frame' ? first.object.parent.matrixWorld.clone().multiply(first.base) : first.parent.matrixWorld.clone()
  // Each part inside a stop, as it stands: a bridge is crossed on its deck, never on its rails.
  const pieces = id => [...byId.values()].filter(e => e.leaves.length && inside(byId, e, id)).map(e => measureId(e.id, new Box3())).filter(b => !b.isEmpty())
  const way = spineOf({ m, from: centre.clone().setY(ground), toWorld, ground, height, half, lookup: name => entryNamed({ byId, named }, name), measureId, pieces })
  let forward = null
  for (const p of way.points.slice(1)) { const d = flat(p.clone().sub(way.points[0])); if (d.lengthSq() > 1e-6) { forward = d.normalize(); break } }
  forward ||= new Vector3(1, 0, 0).transformDirection(toWorld).setY(0).normalize()
  if (forward.lengthSq() < 1e-9) forward.set(1, 0, 0)
  const across = new Vector3(forward.z, 0, -forward.x).negate() // +z when the crowd faces +x (a part's right)
  for (const member of members) {
    const d = member.home.clone().sub(centre)
    member.along = d.dot(forward)
    member.side = d.dot(across)
    member.lift = member.home.y - ground
  }
  const front = Math.max(...members.map(member => member.along))
  const widest = Math.max(1e-6, ...members.map(member => Math.abs(member.side)))
  way.points[0] = centre.clone().setY(ground).addScaledVector(forward, front)
  const spineLength = polylineLength(way.points.map(p => p.toArray()))
  const period = m.period || 6
  const pace = spineLength > 1e-6 ? spineLength / period : 0
  // Front first, then across: each a little after the one before.
  const order = [...members].sort((a, b) => b.along - a.along || a.side - b.side)
  const stagger = m.stagger ?? (members.length > 1 && m.route ? MARCH.stagger : 0)
  const walker = walks(mover, frames)
  let lagMax = 0
  order.forEach((member, rank) => {
    const path = memberPath(way, member, { front, widest })
    const length = polylineLength(path.map(p => p.toArray()))
    const lag = memberLag(rank, stagger, members.length)
    const run = pace > 0 ? Math.min(1.6 * period, Math.max(0.6 * period, length / pace)) : period
    lagMax = Math.max(lagMax, lag + run - period)
    const march = { walk: walker.walk, ...(walker.legs ? { legs: true } : {}), height, phase: (rank * 2.399) % Math.PI }
    const own = local => {
      const offset = path.map(p => p.clone().applyMatrix4(local.toLocal).sub(local.from).toArray().map(v => Math.round(v * 1e5) / 1e5))
      const out = { type: 'advance', path: offset, period: Math.round(run * 1e4) / 1e4, delay: Math.round(((m.delay || 0) + lag) * 1e4) / 1e4, march }
      if (m.after !== undefined) out.after = m.after
      return out
    }
    if (member.frame) {
      const motion = own({ toLocal: member.toLocal, from: member.at })
      member.frame.own = member.frame.own.map(x => (x.type === 'advance' ? motion : x))
      member.frame.marchPivot = member.at
      member.frame.marchRest = member.rest
    } else {
      for (const piece of member.copies) {
        piece.copy.march = own({ toLocal: piece.toLocal, from: piece.spot })
        piece.copy.spot = piece.spot
        piece.copy.rest = piece.rest
        piece.leaf.marchBy = first // whose clock the members keep
      }
    }
  })
  if (mover.members.kind === 'copies') {
    for (const item of mover.items) item.own = item.own.map(x => (x.type === 'advance' ? { ...x, lagMax: Math.round(Math.max(0, lagMax) * 1e4) / 1e4 } : x))
  }
}

/**
 * The way a crowd's front takes (world points from `from`), with how far the crowd squeezes across at each point
 * (1 as it stands) and how far its rows spread back (1 as they stand): see the header, 2.
 */
function spineOf ({ m, from, toWorld, ground, height, half, lookup, measureId, pieces }) {
  const points = [from.clone()]
  const squeeze = [1]
  const spread = [1]
  const decks = [] // the boxes it walks over (a member's feet are on top of whichever it stands on)
  if (!m.route) {
    // A path: offsets from where it stands, in the mover's directions, cut short where the layout cut its reach.
    const linear = toWorld.clone().setPosition(0, 0, 0)
    const way = (m.path || [[0, 0, 0]]).map(p => new Vector3(...p))
    const offsets = way.map(p => p.clone().sub(way[0]).applyMatrix4(linear))
    const reach = share(m.reach ?? 1)
    let left = polylineLength(offsets.map(p => p.toArray())) * reach
    for (let i = 1; i < offsets.length && left > 1e-9; i++) {
      const l = offsets[i].distanceTo(offsets[i - 1])
      const end = l <= left ? offsets[i] : offsets[i - 1].clone().lerp(offsets[i], left / l)
      points.push(from.clone().add(end)); squeeze.push(1); spread.push(1)
      left -= l
    }
    return { points, squeeze, spread, decks }
  }
  const gap = 0.1 * height
  const route = m.route
  route.forEach((stop, i) => {
    const last = i === route.length - 1
    const prev = points[points.length - 1]
    if (Array.isArray(stop)) { points.push(new Vector3(...stop)); squeeze.push(1); spread.push(1); return }
    const entry = lookup(stop)
    if (!entry) return
    const box = measureId(entry.id, new Box3())
    if (box.isEmpty()) return
    const size = box.getSize(new Vector3())
    const mid = box.getCenter(new Vector3())
    // Something it can stand on: its widest piece is low (a bridge's deck, a road, a tile of ground), not a wall or a gate.
    const low = b => b.max.y <= ground + 0.6 * height && b.max.y >= ground - 0.5 * height
    const own = pieces(entry.id)
    const footprint = b => (b.max.x - b.min.x) * (b.max.z - b.min.z)
    const widest = own.reduce((best, b) => (!best || footprint(b) > footprint(best) ? b : best), null) || box
    const deck = low(widest)
    if (deck) decks.push(...own.filter(low))
    if (deck && !last) {
      // Across it, end to end along its length (a bridge spans its moat), stepping up onto it.
      const heading = flat(mid.clone().sub(prev))
      const alongX = size.x >= 1.25 * size.z ? true : size.z >= 1.25 * size.x ? false : Math.abs(heading.x) >= Math.abs(heading.z)
      const axis = alongX ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1)
      const reach = (alongX ? size.x : size.z) / 2
      const wide = alongX ? size.z : size.x
      // Its points stay at the ground's height: each member steps up onto the deck where it stands (memberPath).
      let a = mid.clone().addScaledVector(axis, -(reach - half * 0.5)).setY(ground)
      let b = mid.clone().addScaledVector(axis, reach - half * 0.5).setY(ground)
      if (flat(b.clone().sub(prev)).length() < flat(a.clone().sub(prev)).length()) [a, b] = [b, a]
      const out = b.clone().sub(a).setY(0).normalize()
      // How far the crowd squeezes across here is worked out per member, once its width is known (memberPath).
      points.push(a.clone().addScaledVector(out, -2 * half), a, b, b.clone().addScaledVector(out, 2 * half))
      for (let k = 0; k < 4; k++) { squeeze.push({ wide, half }); spread.push(1) }
      return
    }
    if (deck && last) {
      points.push(mid.clone().setY(ground))
      // Gathered on it no wider than it is (a deck, a square), its rows spread back to keep their room: never piled up.
      squeeze.push({ wide: Math.max(Math.min(size.x, size.z), 4 * half), half, floor: 0.3, stop: true })
      spread.push(1)
      return
    }
    // Up to it and stopped in front: the ray from where it is towards its middle meets its box (grown by half a member
    // and a little) there.
    const dir = flat(mid.clone().sub(prev))
    if (dir.lengthSq() < 1e-9) return
    dir.normalize()
    const grown = box.clone().expandByVector(new Vector3(half + gap, 0, half + gap))
    let t = 0
    let far = Infinity
    for (const k of ['x', 'z']) {
      if (Math.abs(dir[k]) < 1e-9) continue
      const t1 = (grown.min[k] - prev[k]) / dir[k]
      const t2 = (grown.max[k] - prev[k]) / dir[k]
      t = Math.max(t, Math.min(t1, t2))
      far = Math.min(far, Math.max(t1, t2))
    }
    if (t > far) t = Math.max(0, flat(mid.clone().sub(prev)).length() - Math.max(size.x, size.z) / 2 - half - gap)
    const stopAt = prev.clone().setY(ground).addScaledVector(dir, t)
    const wide = Math.abs(dir.z) * size.x + Math.abs(dir.x) * size.z // its width across the way in
    points.push(stopAt)
    // A crowd gathers in front of it about twice as wide as it is (a narrow gate), its rows spread back to make the room.
    squeeze.push(last ? { wide: wide * 2, half, floor: 0.6, stop: true } : 1)
    spread.push(1)
  })
  return { points, squeeze, spread, decks }
}

/** One member's way (world points): the spine, with the member where it stands in the crowd, squeezed and spread there. */
function memberPath (way, member, { front, widest }) {
  const { points, decks } = way
  const squeezeAt = k => {
    const s = way.squeeze[k]
    if (typeof s === 'number') return { s, spread: 1 }
    if (s.stop) {
      // In front of a narrow gate the crowd is no wider than about the gate, its rows spread back to make the room.
      const fit = Math.min(1, Math.max(s.floor, Math.max(s.wide / 2, 2 * s.half) / widest))
      return { s: fit, spread: 1 / fit }
    }
    return { s: Math.min(1, Math.max(s.floor ?? 0.15, (s.wide / 2 - s.half) / widest)), spread: 1 }
  }
  const at = points.map((_, k) => squeezeAt(k))
  const total = polylineLength(points.map(p => p.toArray()))
  const samples = Math.min(120, Math.max(16, Math.ceil(total / 0.2)))
  const cumulative = [0]
  for (let k = 1; k < points.length; k++) cumulative.push(cumulative[k - 1] + points[k].distanceTo(points[k - 1]))
  const out = []
  const look = Math.max(0.6, Math.abs(front - member.along) * 0.5)
  const headingAt = d => {
    const a = pointAt(points, cumulative, Math.max(0, d - look))
    const b = pointAt(points, cumulative, Math.min(total, d + look))
    const dir = flat(b.sub(a))
    return dir.lengthSq() > 1e-9 ? dir.normalize() : null
  }
  let forward = headingAt(0) || new Vector3(1, 0, 0)
  for (let j = 0; j < samples; j++) {
    const d = total * j / (samples - 1)
    const p = pointAt(points, cumulative, d)
    forward = headingAt(d) || forward
    const across = new Vector3(forward.z, 0, -forward.x).negate()
    // Squeeze and spread between the way's points, by length; the spread only on the leg into a stop.
    let k = 1
    while (k < points.length - 1 && cumulative[k] < d) k++
    const span = cumulative[k] - cumulative[k - 1]
    const f = span > 1e-9 ? share((d - cumulative[k - 1]) / span) : 1
    const s = at[k - 1].s + (at[k].s - at[k - 1].s) * f
    const spread = at[k - 1].spread + (at[k].spread - at[k - 1].spread) * f
    const q = p.clone().addScaledVector(forward, (member.along - front) * spread).addScaledVector(across, member.side * s)
    // Its feet on what it stands on: the way's own height, or the top of a deck it is over; and its height in the crowd.
    let y = p.y
    for (const deck of decks) if (q.x >= deck.min.x && q.x <= deck.max.x && q.z >= deck.min.z && q.z <= deck.max.z) y = Math.max(y, deck.max.y)
    q.y = y + member.lift
    out.push(q)
  }
  return out
}

function pointAt (points, cumulative, d) {
  for (let k = 1; k < points.length; k++) {
    if (d <= cumulative[k] || k === points.length - 1) {
      const span = cumulative[k] - cumulative[k - 1]
      return points[k - 1].clone().lerp(points[k], span > 1e-9 ? share((d - cumulative[k - 1]) / span) : 1)
    }
  }
  return points[0].clone()
}

/** Each motion that waits (`after`): the items it waits for (item.waitFor), and how long each of those runs. */
function linkAfters ({ leaves, frames, byId, named }) {
  const items = [...leaves, ...frames]
  for (const item of items) {
    const names = [...item.own, ...(item.flow ? [item.flow] : [])].map(m => m.after).filter(Boolean)
    if (!names.length) { item.waitFor = null; continue }
    const mine = byId.get(item.id)
    const waitFor = new Set()
    for (const name of names) {
      const entry = entryNamed({ byId, named }, name)
      if (!entry) continue
      for (const other of items) {
        if (other === item || !inStory(other)) continue
        const at = byId.get(other.id)
        if (inside(byId, at, entry.id) && !(mine && inside(byId, at, mine.id))) waitFor.add(other)
      }
      // A group it is in: the ram's swing waits for the ram's own run.
      for (let e = entry.parentId ? byId.get(entry.parentId) : null; e; e = e.parentId ? byId.get(e.parentId) : null) {
        for (const frame of e.frames) if (frame !== item && inStory(frame)) waitFor.add(frame)
      }
    }
    item.waitFor = [...waitFor]
  }
}

/** How long an item's once-only motions run from its start (s); 0 when it has none. */
export function onceLength (item) {
  let longest = rippleLength(item) ?? 0
  for (const m of item.own) { const length = motionLength(m); if (length !== null) longest = Math.max(longest, length) }
  return longest
}

/**
 * A ripple from a part (ripple.mjs: a blast's shock, a pin's pulse) runs once from its part's motion start, so it is a
 * step of the story like a once-only motion: Play starts it again in its place, and `after` can wait for it.
 */
function rippleLength (item) {
  if (!item.node?.ripple) return null
  try { const r = resolveRipple(item.node.ripple); return r.delay + r.duration } catch { return null }
}

/** Whether an item is a step of the story: a once-only motion of its own (advance, pivot, a registered effect) or a ripple. */
export const inStory = item => item.own.some(isOnce) || rippleLength(item) !== null

/**
 * Whether an item may start moving now (build.mjs update): its Play cue has come (`now`, the build clock), and what it
 * waits for (after) has started and ended on the motion clock.
 */
export function ready (item, now, motionTime) {
  if (item.cue != null && now < item.cue) return false
  if (!item.waitFor) return true
  for (const other of item.waitFor) {
    if (other.motionStart === null || other.cue != null) return false
    if (motionTime < other.motionStart + onceLength(other) - 1e-6) return false
  }
  return true
}

const turnQ = new Quaternion()
const swayQ = new Quaternion()
const swayAxis = new Vector3()
const pivotTo = new Vector3()
/**
 * A member's turn to face its way and its walker's sway, about its own place `pivot` (in its parent's space), as a matrix
 * into `out`: it faces `pose.heading`, from `rest` (the way it faced as built), by `pose.turn` of the way round.
 */
export function marchTurn (out, pose, pivot, rest = 0) {
  if (!pose || (pose.heading === null && !pose.sway)) return out.identity()
  const turn = pose.heading === null ? 0 : wrap(pose.heading - rest) * pose.turn
  turnQ.setFromAxisAngle(Y, turn)
  if (pose.sway) {
    const facing = rest + turn
    swayAxis.set(Math.cos(facing), 0, -Math.sin(facing))
    turnQ.premultiply(swayQ.setFromAxisAngle(swayAxis, pose.sway))
  }
  out.makeRotationFromQuaternion(turnQ)
  pivotTo.copy(pivot).applyMatrix4(out)
  return out.setPosition(pivot.x - pivotTo.x, pivot.y - pivotTo.y, pivot.z - pivotTo.z)
}

/**
 * Play: the story told so far (every part whose once-only motion has started: item.storyAt), and `extras` (anything
 * else with a part in it: { at (motion clock), length, play(seconds from now) }), laid out again from `now` in the order
 * they came (motion.mjs planReplay). Each part goes back to the start of its way and waits for its cue. Returns
 * { steps, length } (s), or null when there is nothing to play.
 */
export function planPlay (items, now, extras = [], plan) {
  const story = items.filter(item => item.storyAt != null && inStory(item))
  const others = extras.filter(extra => extra && Number.isFinite(extra.at) && typeof extra.play === 'function')
  if (!story.length && !others.length) return null
  const entries = [...story.map(item => ({ at: item.storyAt, length: onceLength(item) })), ...others.map(extra => ({ at: extra.at, length: extra.length }))]
  const { starts, length } = plan(entries)
  const breath = 0.6 // everything back where it began, for a moment, before it plays
  story.forEach((item, k) => { item.motionStart = null; item.cue = now + breath + starts[k] })
  others.forEach((extra, k) => { try { extra.play(breath + starts[story.length + k]) } catch {} })
  return { steps: new Set(starts.map(s => Math.round(s * 100))).size, length: breath + length }
}
