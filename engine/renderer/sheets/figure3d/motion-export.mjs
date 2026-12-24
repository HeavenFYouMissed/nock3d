// motion-export.mjs — a figure's motion as glTF animation (export.mjs puts it in the file).
//
// Nothing here knows how a spin or a crank is worked out: the built figure is posed at one moment after another, exactly
// as it is on screen, and what each moving thing did is read back. So whatever moves on screen (a wheel in a turned
// group, a rod between two cranks, a rider on a rail) moves the same way in the file.
//
//   1. Each moving thing (a group's frame, a part's copy) gets the time its own motion takes to come round (its period),
//      from its motions and those of what it hangs on or rides, and is posed over that time only.
//   2. Its place at time t is written as M(t) · (its place at the start), M a turn, a move and a size about one still
//      point p. glTF knows only a move, a turn and a size a node, and joins two keys by a straight line and an even
//      turn: about p a spin is then exact between its keys, and needs three a turn.
//   3. Keys the line between their neighbours already gives are dropped.
//   4. Things that come round together share a clip ("motion"); what fits no common time gets its own ("motion 2", …),
//      and what happens once is "once". Every clip but "once" can be looped for good; play them all at the same time.
import { AnimationClip, Group, Matrix4, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three'
import { motionLength } from './motion.mjs'
import { onceLength } from './story.mjs'

const CLIP = 30 // seconds a shared clip may last
const LONG = 3600 // and one thing's own turn (an hour hand)
const FREE = 12 // seconds sampled of what never comes round (a figure's walk, a flag)
const PER_CYCLE = 72 // poses read over the quickest cycle
const MOST = 6000 // poses read for one period
const ONCE_STEP = 1 / 30
const ONCE_MOST = 120

/** The seconds one motion takes to come round; Infinity: never (it happens once, or has no fixed time). */
export function periodOf (m) {
  switch (m.type) {
    case 'spin': return m.speed === 0 ? 0 : 1 / Math.abs(m.speed ?? 0.5)
    case 'orbit': return m.speed === 0 ? 0 : 1 / Math.abs(m.speed ?? 0.2)
    case 'slide': case 'swing': return m.period || 2
    case 'pulse': return m.period || 1.2
    case 'flow': return m.period || 4
    case 'ride': return motionLength(m) - (m.delay || 0)
  }
  return Infinity
}

/** The shortest time both `a` and `b` come round in, at most `most`; null when there is none. */
export function commonPeriod (a, b, most) {
  if (!a) return b
  if (!b) return a
  const long = Math.max(a, b)
  const short = Math.min(a, b)
  for (let k = 1; k * long <= most * (1 + 1e-9); k++) {
    const times = k * long / short
    if (Math.abs(times - Math.round(times)) < 1e-4 * Math.max(1, k)) return k * long
  }
  return null
}

const motionsIn = item => [...item.own, ...(item.flow ? [item.flow] : [])]

/** What each item's pose depends on: its own motions and those of what carries it. → Map item → Set of motions */
function dependencies (controller) {
  const { root, leaves, frames, relations } = controller
  const frameOf = new Map(frames.map(frame => [frame.object, frame]))
  const above = item => { const out = []; for (let o = item.batches ? item.parent : item.object.parent; o && o !== root; o = o.parent) if (frameOf.has(o)) out.push(frameOf.get(o)); return out }
  const riding = new Map()
  for (const relation of relations) (riding.get(relation.item) || riding.set(relation.item, []).get(relation.item)).push(relation)
  const known = new Map()
  const inWorld = item => new Set([...of(item), ...above(item).flatMap(frame => [...of(frame)])])
  function of (item) {
    if (known.has(item)) return known.get(item)
    const all = new Set(motionsIn(item))
    known.set(item, all)
    for (const { on, cross } of riding.get(item) || []) {
      for (const m of of(on)) all.add(m)
      if (cross) for (const m of [...inWorld(on), ...above(item).flatMap(frame => [...of(frame)])]) all.add(m)
    }
    return all
  }
  const out = new Map()
  for (const item of [...frames, ...leaves]) out.set(item, of(item))
  for (const leaf of leaves) {
    if (!leaf.link) continue
    const ends = leaf.link.map(id => controller.byId.get(id) || controller.named.get(String(id).toLowerCase())).filter(Boolean)
    out.set(leaf, new Set([...out.get(leaf), ...ends.flatMap(entry => [...entry.frames, ...entry.leaves]).flatMap(item => [...inWorld(item)]), ...above(leaf).flatMap(frame => [...of(frame)])]))
  }
  return out
}

// ---- one thing's places over time → a still point, and keys ------------------------------------------------------------

const TINY = 1e-12
const inverseOf = matrix => matrix.clone().invert()
const worst = (a, b) => { let most = 0; for (let k = 0; k < 16; k++) most = Math.max(most, Math.abs(a.elements[k] - b.elements[k])); return most }

/** The point the changes `list` (matrices) leave most nearly still: least squares, near the origin where any would do. */
export function stillPoint (list) {
  const a = [0, 0, 0, 0, 0, 0, 0, 0, 0]
  const b = [0, 0, 0]
  for (const { elements: e } of list) {
    const m = [e[0] - 1, e[4], e[8], e[1], e[5] - 1, e[9], e[2], e[6], e[10] - 1]
    const t = [e[12], e[13], e[14]]
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) a[i * 3 + j] += m[k * 3 + i] * m[k * 3 + j]
      for (let k = 0; k < 3; k++) b[i] -= m[k * 3 + i] * t[k]
    }
  }
  const lift = Math.max(1e-12, (a[0] + a[4] + a[8]) * 1e-7)
  const m = new Matrix4().set(a[0] + lift, a[1], a[2], 0, a[3], a[4] + lift, a[5], 0, a[6], a[7], a[8] + lift, 0, 0, 0, 0, 1)
  if (Math.abs(m.determinant()) < 1e-200) return new Vector3()
  return new Vector3(...b).applyMatrix4(m.invert())
}

/** Turn, move and size of each matrix in `list`, and how far the worst is from what they give back. */
function split (list) {
  const size = Math.max(1e-9, ...list[0].elements.slice(0, 11).map(Math.abs))
  let off = 0
  let last = null
  const back = new Matrix4()
  const parts = list.map(matrix => {
    const move = new Vector3(); const turn = new Quaternion(); const scale = new Vector3()
    if (Math.abs(matrix.determinant()) < TINY * size ** 3) { move.setFromMatrixPosition(matrix); turn.copy(last || turn); scale.setScalar(1e-5) } else {
      matrix.decompose(move, turn, scale)
      off = Math.max(off, worst(back.compose(move, turn, scale), matrix) / size)
    }
    if (last && turn.dot(last) < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w)
    last = turn
    return { move, turn, scale }
  })
  return { parts, off }
}

/** The indices of the keys to keep: every pose between two of them is within `near(i, a, b, k)` of the line between. */
export function keepKeys (count, near, span = 96) {
  const keep = [0]
  let from = 0
  while (from < count - 1) {
    let to = from + 1
    while (to + 1 < count && to + 1 - from <= span) {
      const next = to + 1
      let fine = true
      for (let i = from + 1; i < next && fine; i++) fine = near(i, from, next, (i - from) / (next - from))
      if (!fine) break
      to = next
    }
    keep.push(to)
    from = to
  }
  return keep
}

/**
 * Where a thing jumps (a flow's copy faded out at the end of its way and in again at the start), a pose is put in just
 * before it lands, going on as it went: so it never slides back across the scene between two keys. → the times, with those
 */
function holdJumps (parts, times, reach) {
  const step = i => parts[i].move.distanceTo(parts[i + 1].move)
  const out = [...times]
  const round = parts[0].move.distanceTo(parts.at(-1).move) < reach * 1e-4 // it comes round: before the first is the last but one
  for (let i = parts.length - 2; i >= (round ? 0 : 1); i--) {
    const before = parts[i ? i - 1 : parts.length - 2]
    const jump = step(i)
    if (jump < reach * 0.02 || jump < 6 * Math.max(before.move.distanceTo(parts[i].move), i + 2 < parts.length ? step(i + 1) : 0)) continue
    const gap = times[i + 1] - times[i]
    const on = (name, k) => parts[i][name].clone().lerp(before[name], -k)
    out.splice(i + 1, 0, times[i + 1] - gap * 0.01)
    const scale = on('scale', 1)
    if (scale.x * parts[i].scale.x <= 0) scale.copy(parts[i].scale).multiplyScalar(1e-3)
    parts.splice(i + 1, 0, { move: on('move', 1), turn: parts[i].turn.clone(), scale })
  }
  return out
}

/**
 * Keys for a list of matrices at `times`. → { before, after, move, turn, scale } where the thing's place is
 * before · T(t) · after and each of move, turn, scale is { times, values } or, when it never changes, { still: […] };
 * null when the matrices never change.
 */
export function keysOf (list, times, { reach = 1 } = {}) {
  const start = list.reduce((best, matrix) => Math.abs(matrix.determinant()) > Math.abs(best.determinant()) * 1.0001 ? matrix : best, list[0])
  if (list.every(matrix => worst(matrix, list[0]) < 1e-7 * Math.max(1, reach))) return null
  const undo = inverseOf(start)
  const about = changes => {
    const p = stillPoint(changes.filter(m => Math.abs(m.determinant()) > TINY))
    const to = new Matrix4().makeTranslation(p); const from = new Matrix4().makeTranslation(-p.x, -p.y, -p.z)
    return { ...split(changes.map(m => m.clone().premultiply(from).multiply(to))), p, to, from }
  }
  // Written as a change of its place (a turn, a move and a size about p); or in the thing's own space (a wheel squashed
  // along one side); or as it stands (a strut that stretches). The first that glTF's three can say.
  let made = about(list.map(m => m.clone().multiply(undo)))
  let form = { before: null, after: made.from.clone().multiply(start), shift: made.p }
  if (made.off > 1e-4) {
    const own = about(list.map(m => undo.clone().multiply(m)))
    if (own.off < made.off) { made = own; form = { before: start, after: own.from, shift: own.p } }
    const whole = split(list)
    if (whole.off < made.off) { made = whole; form = { before: null, after: null, shift: new Vector3() } }
  }
  const { parts } = made
  times = holdJumps(parts, times, reach)
  const far = Math.max(1e-6, reach * 2e-4)
  const v = new Vector3(); const q = new Quaternion()
  const channel = (name, still, near) => {
    if (parts.every(part => still(part[name], parts[0][name]))) return { still: parts[0][name].toArray() }
    const keep = keepKeys(parts.length, near)
    return { times: keep.map(i => times[i]), values: keep.flatMap(i => parts[i][name].toArray()) }
  }
  for (const part of parts) part.move.add(form.shift)
  const close = Math.cos(0.05 * Math.PI / 180 / 2) // a twentieth of a degree
  return {
    ...form,
    off: made.off,
    move: channel('move', (a, b) => a.distanceTo(b) < far * 0.05, (i, a, b, k) => v.lerpVectors(parts[a].move, parts[b].move, k).distanceTo(parts[i].move) < far),
    turn: channel('turn', (a, b) => Math.abs(a.dot(b)) > 1 - 1e-12, (i, a, b, k) => parts[a].turn.dot(parts[b].turn) > 0.35 && Math.abs(q.slerpQuaternions(parts[a].turn, parts[b].turn, k).dot(parts[i].turn)) > close),
    scale: channel('scale', (a, b) => a.distanceTo(b) < 1e-6 * Math.max(1, a.length()), (i, a, b, k) => v.lerpVectors(parts[a].scale, parts[b].scale, k).distanceTo(parts[i].scale) < 1e-3 * Math.max(1e-3, parts[i].scale.length()))
  }
}

// ---- the whole figure ------------------------------------------------------------------------------------------------

/**
 * Reads the figure's motion. → { moved: Map key → { clip, keys }, clips: [{ name, seconds, loops, items }], rough:
 * [names] } or null when nothing moves. key: a frame's Object3D, or `${leaf index}|${batch}|${copy}`. The figure is left
 * posed as it was found, all but the drawing: pose it again.
 */
export function readMotion (controller) {
  if (controller.frames.some(frame => frame.node.actor)) throw Error('GLB does not export acting. Use motion: false for a still or film the shots.')
  const { leaves, frames, state } = controller
  if (controller.next) return null
  const items = [...frames, ...leaves]
  const needs = dependencies(controller)
  const loose = controller.shifting // a floor, a hill or a ripple that lifts things: anything may move with anything
  const everything = new Set(items.flatMap(motionsIn))
  if (!everything.size) return null
  const waiting = item => Boolean(item.waitFor)
  const late = new Set(items.filter(waiting).flatMap(motionsIn))
  const once = m => late.has(m) || (motionLength(m) !== null && m.type !== 'ride')

  // Things with the same time to come round are posed together.
  const groups = new Map()
  for (const item of items) {
    const list = [...(loose ? everything : needs.get(item))].filter(m => periodOf(m) !== 0)
    if (!list.length && !item.marchBy && !item.rig) continue
    let period
    if (list.some(once) || item.marchBy) period = 'once'
    else {
      period = item.rig ? null : 0
      for (const m of list) if (period !== null) { const p = periodOf(m); period = p === Infinity ? null : commonPeriod(period, p, list.length === 1 ? LONG : CLIP * 4) }
      if (period === null || period > LONG) period = 'free'
    }
    const key = typeof period === 'number' ? period.toFixed(6) : period
    const group = groups.get(key) || { period, items: [], quick: Infinity }
    groups.set(key, group)
    group.items.push(item)
    for (const m of list) { const p = periodOf(m); if (Number.isFinite(p)) group.quick = Math.min(group.quick, p) }
  }
  if (!groups.size) return null

  // The figure's own state, put back at the end.
  const kept = items.map(item => ({ item, motionStart: item.motionStart, cue: item.cue, storyAt: item.storyAt, pendingStart: item.pendingStart, start: item.start, copies: item.copies?.map(copy => ({ copy, start: copy.start, seenStart: copy.seenStart })) }))
  const calm = state.calm
  const now = 1e7 // every piece long since whole, every one going long since gone
  const poses = new Map() // key → [Matrix4]
  const record = item => {
    if (!item.batches) { (poses.get(item.object) || poses.set(item.object, []).get(item.object)).push(item.object.matrix.clone()); return }
    const leaf = leaves.indexOf(item)
    item.batches.forEach((batch, b) => item.copies.forEach((_, c) => {
      const key = `${leaf}|${b}|${c}`
      const matrix = new Matrix4()
      batch.solid.getMatrixAt(c, matrix)
      ;(poses.get(key) || poses.set(key, []).get(key)).push(matrix)
    }))
  }
  const read = [] // { key, seconds, loops, times, list }
  const riders = new Set(controller.relations.map(relation => relation.item))
  try {
    state.calm = false
    for (const leaf of leaves) for (const copy of leaf.copies) copy.seenStart = copy.start // whole as they are: none starts again
    for (const [, group] of [...groups].sort(([a], [b]) => (a === 'once') - (b === 'once'))) {
      poses.clear()
      const times = []
      if (group.period === 'once') {
        for (const item of items) {
          item.motionStart = null
          item.cue = null
          if (item.batches) { if (item.copies.some(copy => copy.start !== null)) item.pendingStart ??= 0 }
        }
        let end = Infinity
        for (let k = 0; k * ONCE_STEP <= Math.min(end + ONCE_STEP, ONCE_MOST); k++) {
          controller.update(now, k * ONCE_STEP)
          for (const item of group.items) record(item)
          times.push(k * ONCE_STEP)
          const story = items.filter(item => motionsIn(item).some(once))
          if (story.every(item => item.motionStart !== null || (item.batches ? item.pendingStart == null : item.start == null))) end = Math.max(0, ...story.filter(item => item.motionStart !== null).map(item => item.motionStart + onceLength(item)))
        }
      } else {
        const seconds = group.period === 'free' ? FREE : group.period
        for (const item of items) if (item.motionStart !== null || motionsIn(item).length || item.rig) item.motionStart = 0
        let count = Math.min(MOST, Math.max(PER_CYCLE, Math.ceil(PER_CYCLE * seconds / Math.min(seconds, group.quick))))
        // A flow's copies start again one after another: a pose is read at each of those moments, not just around it.
        let starts = 1
        const flows = group.items.some(item => item.flow?.type === 'flow')
        for (const item of group.items) for (const m of needs.get(item)) if (m.type === 'flow') starts = commonPeriod(starts, Math.round(seconds / periodOf(m) * (item.flowCount || 1)), MOST) || starts
        count = Math.min(MOST, Math.ceil(count / starts) * starts)
        // Things that lean on nothing else are posed alone; the rest needs the whole figure posed.
        const whole = loose || group.items.some(item => item.link || item.rig || riders.has(item))
        const delay = Math.max(0, ...group.items.flatMap(item => [...needs.get(item)]).map(m => m.delay || 0))
        const from = (delay ? Math.ceil(delay / seconds - 1e-9) * seconds : 0) + (flows ? seconds * 3e-4 : 0) // past every wait, where it comes round; with a flow a hair on, since a copy just starting has no size and no place yet
        for (let k = 0; k <= count; k++) {
          const time = seconds * k / count
          if (whole) controller.update(now, from + time)
          for (const item of group.items) { if (!whole) controller.poseItem(item, now, from + time); record(item) }
          times.push(time)
        }
      }
      for (const [key, list] of poses) {
        const loops = typeof group.period === 'number'
        read.push({ key, seconds: times.at(-1), loops, once: group.period === 'once', times, list: [...list] })
      }
    }
  } finally {
    state.calm = calm
    for (const { item, copies, ...was } of kept) {
      for (const [name, value] of Object.entries(was)) if (value !== undefined || name in item) item[name] = value
      for (const { copy, start, seenStart } of copies || []) { copy.start = start; copy.seenStart = seenStart }
    }
  }

  // Keys, and one clip for all that comes round together.
  const moved = new Map()
  const clips = []
  const rough = new Set()
  const nameOf = key => { if (typeof key !== 'string') return frames.find(frame => frame.object === key)?.node.name; const leaf = leaves[Number(key.split('|')[0])]; return leaf.node.name || leaf.id }
  const alike = new Map() // the same change of place under the same parent: one node for all of them
  const found = []
  for (const { key, seconds, loops, once: single, times, list } of read) {
    const keys = keysOf(list, times, { reach: controller.radius })
    if (!keys) { found.push({ key, still: list[0] }); continue }
    if (keys.off > 1e-3) rough.add(nameOf(key) || 'part')
    found.push({ key, seconds, loops, single, keys })
  }
  for (const seconds of [...new Set(found.filter(f => f.loops && f.keys).map(f => f.seconds))].sort((a, b) => a - b)) {
    const home = clips.find(clip => clip.loops && commonPeriod(clip.seconds, seconds, Math.max(CLIP, clip.seconds, seconds)) !== null && commonPeriod(clip.seconds, seconds, Math.max(CLIP, clip.seconds, seconds)) <= CLIP)
    if (home) home.seconds = commonPeriod(home.seconds, seconds, CLIP)
    else clips.push({ seconds, loops: true, periods: [] })
    ;(home || clips.at(-1)).periods.push(seconds)
  }
  const free = found.find(f => !f.loops && !f.single && f.keys)
  if (free) clips.push({ seconds: free.seconds, loops: false })
  const single = found.find(f => f.single && f.keys)
  if (single) clips.push({ seconds: single.seconds, loops: false, once: true })
  let serial = 0
  for (const clip of clips) clip.name = clip.once ? 'once' : serial++ ? `motion ${serial}` : 'motion'
  for (const f of found) {
    if (!f.keys) { moved.set(f.key, { still: f.still }); continue }
    const clip = clips.find(c => f.single ? c.once : f.loops ? c.periods?.includes(f.seconds) : !c.loops && !c.once)
    const print = f.keys.before ? f.key : JSON.stringify([f.seconds, f.keys.move, f.keys.turn, f.keys.scale], (_, value) => typeof value === 'number' ? Math.round(value * 1e5) / 1e5 : value)
    moved.set(f.key, { clip, seconds: f.seconds, keys: f.keys, print, alike })
  }
  return { moved, clips, rough: [...rough] }
}

/**
 * Builds the nodes that move. `at(object)`: the group a thing inside `object` (a scene object of the built figure) is
 * put in, with the still matrix from there to it. `copy(leafIndex, batchIndex, c, batch)`: the same for one copy of a part.
 * → { at, copy, animations () }
 */
export function motionNodes (controller, motion, top) {
  const nodes = new Map()
  const tracks = new Map()
  const homes = new Map([[controller.root, { node: top, matrix: new Matrix4() }]])
  const place = (home, moved, name) => {
    const { keys, clip, seconds, print } = moved
    // Nothing between the parent node and this one but still matrices: they go into the node's own `before`.
    const before = new Matrix4().copy(home.matrix)
    if (keys.before) before.multiply(keys.before)
    const id = `${home.node.uuid}|${before.elements.map(v => Math.round(v * 1e6)).join()}|${print}`
    let node = nodes.get(id)
    if (!node) {
      let parent = home.node
      if (worst(before, new Matrix4()) > 1e-9) {
        parent = new Group()
        parent.name = `${name} place`
        parent.matrixAutoUpdate = false
        parent.matrix.copy(before)
        home.node.add(parent)
      }
      node = new Group()
      node.name = `${name} moving`
      node.userData.moving = true
      const first = channel => channel.still || channel.values.slice(0, channel === keys.turn ? 4 : 3)
      node.position.fromArray(first(keys.move)); node.quaternion.fromArray(first(keys.turn)); node.scale.fromArray(first(keys.scale))
      node.updateMatrix()
      node.matrixAutoUpdate = false
      parent.add(node)
      nodes.set(id, node)
      // The clip may be several of its rounds long.
      const rounds = clip.loops ? Math.round(clip.seconds / seconds) : 1
      const list = tracks.get(clip) || tracks.set(clip, []).get(clip)
      for (const [property, Track, channel, width] of [['position', VectorKeyframeTrack, keys.move, 3], ['quaternion', QuaternionKeyframeTrack, keys.turn, 4], ['scale', VectorKeyframeTrack, keys.scale, 3]]) {
        if (channel.still) continue
        const times = []; const values = []
        // A whole turn ends as the same way round written with the other sign: keep each round next to the last.
        const flip = width === 4 && channel.values.slice(0, 4).reduce((sum, v, i) => sum + v * channel.values[channel.values.length - 4 + i], 0) < 0 ? -1 : 1
        for (let r = 0; r < rounds; r++) {
          channel.times.forEach((time, i) => {
            if (r && !i) return
            times.push(r * seconds + time)
            for (let k = 0; k < width; k++) values.push(channel.values[i * width + k] * (r % 2 ? flip : 1))
          })
        }
        list.push(new Track(`${node.uuid}.${property}`, times, values))
      }
    }
    return { node, matrix: keys.after ? keys.after.clone() : new Matrix4() }
  }
  const frameName = new Map(controller.frames.map(frame => [frame.object, frame.node.name || frame.id]))
  function at (object) {
    if (homes.has(object)) return homes.get(object)
    const above = at(object.parent)
    const moved = motion?.moved.get(object)
    const home = moved?.keys ? place(above, moved, frameName.get(object) || 'group') : { node: above.node, matrix: above.matrix.clone().multiply(moved?.still || object.matrix) }
    homes.set(object, home)
    return home
  }
  function copy (leafIndex, batchIndex, c, batch, matrix) {
    const above = at(batch.solid)
    const moved = motion?.moved.get(`${leafIndex}|${batchIndex}|${c}`)
    const leaf = controller.leaves[leafIndex]
    if (moved?.keys) return place(above, moved, leaf.node.name || leaf.id || 'part')
    return { node: above.node, matrix: above.matrix.clone().multiply(moved?.still || matrix) }
  }
  return {
    at,
    copy,
    /** Whether this copy moves (one that has faded out for the moment is still in the file). */
    moves: (leafIndex, batchIndex, c) => Boolean(motion?.moved.get(`${leafIndex}|${batchIndex}|${c}`)?.keys),
    animations: () => (motion?.clips || []).filter(clip => tracks.get(clip)?.length).map(clip => new AnimationClip(clip.name, clip.seconds, tracks.get(clip)))
  }
}
