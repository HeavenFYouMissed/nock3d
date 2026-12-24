// motion.mjs — the figure's timing, as pure functions of time.
//
// Everything here takes seconds since a thing started and returns where it is, with no state, so a hidden sheet
// that comes back simply asks for the current time, and the tests can ask for any moment.

import { CatmullRomCurve3, Euler, Matrix4, Vector3 } from 'three'
import { fitLine, RANGE } from '../../../shared/sheets/line-pacer.mjs'
import { sideUp } from './assembly-ways.mjs'
import { tuning } from './tuning.mjs'

const TAU = Math.PI * 2

/** Unit step response of a damped spring (0 → 1, overshooting a little and settling), at `t` seconds. */
export function springStep (t, omega = 13, zeta = 0.58) {
  if (t <= 0) return 0
  const wd = omega * Math.sqrt(1 - zeta * zeta)
  return 1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + (zeta * omega / wd) * Math.sin(wd * t))
}

/** How long a part takes to grow in and settle (s). */
export const GROW_SECONDS = 0.95
/** How long a part takes to shrink away when a beat is taken back (s). */
export const SHRINK_SECONDS = 0.22

/** A part's scale while it grows in: 0 → a small overshoot → 1. `calm` (reduced motion): a short ease, no overshoot. */
export function growScale (t, calm = false) {
  if (t <= 0) return 0
  if (calm) return t >= 0.3 ? 1 : easeOut(t / 0.3)
  if (t >= GROW_SECONDS) return 1
  return Math.max(0, springStep(t))
}

/**
 * The centre stage sets each piece down whole:
 * a quick pop from nothing to a touch past full size and back, `seconds` long (POP.seconds; down to POP.least when the
 * pieces of a sentence come closer than that). `calm` (reduced motion): an ease with no overshoot.
 */
export const POP = Object.freeze({ seconds: 0.25, least: 0.12, over: 1.4 })
export function popScale (t, seconds = POP.seconds, calm = false) {
  if (t <= 0) return 0
  const u = t / Math.max(seconds, 1e-3)
  if (u >= 1) return 1
  if (calm) return easeOut(u)
  const k = u - 1 // a back-out ease: past 1 near the end, then settling on it
  return 1 + (POP.over + 1) * k * k * k + POP.over * k * k
}

export function shrinkScale (t) {
  if (t <= 0) return 1
  if (t >= SHRINK_SECONDS) return 0
  const k = t / SHRINK_SECONDS
  return 1 - k * k
}

export const easeOut = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)
export const easeInOut = t => { const k = Math.min(1, Math.max(0, t)); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2 }

/**
 * The stage's pace: authored parts (generated copies share their source) drawn one after another across the words that bring
 * it, with line-pacer.mjs fitLine. `piece`: its natural spacing when the words leave room.
 * `least`: the closest two pieces come when a sentence is crowded. `rush`: how long the pieces of a sentence already
 * heard take, in order. `alone`: the longest a batch takes when no words are known (no voice).
 */
export const PACE = Object.freeze({ piece: 0.66, least: 0.012, rush: 1.2, alone: 3.5 })
/** How far (s) a cascade of the builder's arriving pieces may run behind the newest one before it is squeezed. */
export const ARRIVAL_BEHIND = 3

/**
 * When each of `count` pieces starts (seconds on the figure's clock), none before `now` or `after` (the pieces queued
 * before them). `end`: when the words bringing them stop being heard (null: not known). `draw`: how long one piece
 * takes to draw in, so the last one is done with the words. `stretch`: false keeps a few pieces at their natural pace.
 */
export function paceStarts (count, { now, end = null, after = null, draw = 0.5, stretch = true, arrival = false } = {}) {
  if (!(count > 0)) return []
  const begin = Math.max(now, Number.isFinite(after) ? after : now)
  const evenly = total => Array.from({ length: count }, (_, k) => begin + (count > 1 ? total * k / (count - 1) : 0))
  // The build pace (tuning.buildPace, 1 as written): 2 lays the pieces twice as fast.
  const pace = Math.max(tuning.buildPace, 0.01)
  const piece = PACE.piece / pace
  // The builder's pieces arriving on no words (arrival): each one PACE.piece after the last, the whole cascade at most
  // ARRIVAL_BEHIND behind the newest arrival (then squeezed, never below POP.least apart), so a streamed build is seen
  // being built and never trails its own text by more than that.
  if (arrival && !Number.isFinite(end)) {
    const natural = (count - 1) * piece
    return evenly(natural <= ARRIVAL_BEHIND ? natural : Math.max((count - 1) * POP.least, ARRIVAL_BEHIND))
  }
  if (!Number.isFinite(end)) return evenly(Math.min((count - 1) * piece, PACE.alone / pace))
  const room = end - RANGE.tail - draw - begin
  // Already heard (or about to be): quickly, in order, so they end near their words.
  if (room < 0.3) return evenly(Math.min((count - 1) * piece * RANGE.rush, PACE.rush / pace))
  // The pieces' natural spacing, stretched or squeezed to the words left by the one law the sheets' marks follow
  // (line-pacer.mjs fitLine): the same range, lead and tail as the 2D strokes.
  const natural = (count - 1) * piece
  const { scale } = fitLine(natural, { begin, end: end - draw, slow: RANGE.stageSlow }) // the pen's calmer ceiling is the pen's alone
  // stretch: false (the centre stage): a few pieces in a long sentence keep their natural pace, not spread to fill it.
  if (!stretch && scale > 1) return evenly(natural)
  // More than even the hurried pace fits: a quicker ripple, down to `least` apart, still ending with the words.
  if (natural * scale > room) return evenly(Math.max(room, (count - 1) * PACE.least))
  return evenly(natural * scale)
}

/** The same for pieces that come as they are written, straight after those already queued: done by `end` where it can be. */
export function writtenStarts (count, { now, end = null, after = null }) {
  const begin = Math.max(now, after ?? now), gaps = Math.max(count - 1, 1)
  const step = Math.min(PACE.piece / 2, Math.max(PACE.least, ((end ?? Infinity) - begin) / gaps))
  return Array.from({ length: count }, (_, k) => begin + k * step)
}

/** The gap between parts that appear on the same beat, and between copies of one part (s). */
export function stagger (parts) {
  return { part: Math.min(0.14, 1.5 / Math.max(1, parts)), copy: 0.045 }
}

/**
 * A motion's own time: `tau` less the seconds it waits before it starts (its `delay`); below 0 it has not started.
 * `shift`: seconds an edit to its pace put it ahead (carryPace); never written by a model.
 */
const ownTime = (m, tau) => tau - (m.delay || 0) + (m.shift || 0)

/** How often a motion that goes on for good comes round (a second; a spin going back: below 0), or null: another kind. */
const paceOf = m => {
  if (m.after) return null
  switch (m.type) {
    case 'spin': return m.speed ?? 0.5
    case 'orbit': return m.speed ?? 0.2
    case 'swing': case 'slide': return 1 / (m.period || 2)
    case 'pulse': return 1 / (m.period || 1.2)
    case 'flow': return 1 / (m.period || 4)
  }
  return null
}
/**
 * Motions given another pace while they run go on from where they are: `after` as it must run from `clock` (seconds on
 * the figure's clock) on, so that nothing jumps, or null when they are not the same motions at another pace. Everything
 * sped up by the same share at one moment (a tank's wheels, its track and the ground) stays in step.
 */
export function carryPace (before, after, clock) {
  if (before.length !== after.length) return null
  const out = []
  for (const [i, m] of after.entries()) {
    const old = before[i]
    const was = paceOf(old)
    const is = paceOf(m)
    if (old.type !== m.type || was === null || is === null || !(was / is > 0) || !Number.isFinite(was / is)) return null
    const shift = Math.max(0, ownTime(old, clock)) * was / is - (clock - (m.delay || 0))
    out.push(Math.abs(shift) > 1e-9 ? { ...m, shift } : m)
  }
  return out
}

// ---- the story: motions that happen once, in order, and play out again --------------------------
// A scene with a story should play it out: soldiers march to a castle,
// cross its bridge, the gate gives. Declarative, as everything here: the model says where things go (a route by the
// names of parts), who goes after whom (`after`) and how a crowd spreads out in time (`stagger`); the build works out
// the coordinates (story.mjs) and these functions say where each member is at any moment.

/** A pivot that waits for somebody: to come near, or to press what `press` names. */
export const waits = m => Boolean(m?.near || m?.press)
/**
 * Motions that happen once and end, by type → how long one runs (s, without its delay; null when it keeps going). They
 * make up a scene's story: what `after` waits for and what Play plays again. Another kind of once-only thing (a burst,
 * a ripple) joins with registerOnce.
 */
const ONCE = new Map([
  // A crowd's march ends when its last member arrives (lagMax: how much later than `period` that is, set by the build).
  ['advance', m => (m.loop ? null : (m.period || 6) + (m.lagMax || 0))],
  ['pivot', m => waits(m) ? 0 : m.period || 2],
  ['track', m => m.keys?.at(-1)?.at ?? 0]
])
export function registerOnce (type, length) { if (typeof type === 'string' && typeof length === 'function') ONCE.set(type, length) }
/** Duration including delay, or null for continuous motion without a timed lap. */
export function motionLength (m) {
  const run = m?.type === 'ride' ? rideSeconds(m) + (m.hold || 0) : ONCE.get(m?.type)?.(m)
  return run == null ? null : (m.delay || 0) + run
}
export const isOnce = m => m?.type !== 'ride' && !waits(m) && motionLength(m) !== null

/**
 * A march: how a crowd or a row walks a way ("a crowd that marches, not a rigid block"). `ramp`: the
 * share of its time it takes to get going and to stop; `turn`: seconds to face its way as it sets off; `look`: how far
 * ahead and behind (scene units) its heading is read, so a corner is turned, not snapped; a walker's `bob` (a share of
 * its height) and side `sway` (radians) once a `stride` (a share of its height). `stagger`: the seconds between members
 * when a route is given and none is said.
 */
export const MARCH = Object.freeze({ ramp: 0.14, turn: 0.45, look: 0.35, bob: 0.07, sway: 0.06, stride: 0.5, stagger: 0.3 })
const clamp01 = v => (v <= 0 ? 0 : v >= 1 ? 1 : v) // 0..1

/** A march's pace, 0 → 1 over its time `k` (0..1): it walks off, keeps a steady pace, and slows to a stop. */
export function marchEase (k, ramp = MARCH.ramp) {
  const t = clamp01(k)
  const top = 1 / (1 - ramp) // the steady pace, so the whole way is covered in the time
  if (t < ramp) return top * t * t / (2 * ramp)
  if (t > 1 - ramp) { const r = 1 - t; return 1 - top * r * r / (2 * ramp) }
  return top * (t - ramp / 2)
}
/** The march's pace at `k` as a share of the steady pace (0 standing, 1 walking). */
const marchPace = (k, ramp = MARCH.ramp) => (k <= 0 || k >= 1 ? 0 : Math.min(1, k / ramp, (1 - k) / ramp))

/** A polyline's length. */
export function polylineLength (points) {
  let total = 0
  for (let i = 1; i < points.length; i++) total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2])
  return total
}

/** Which way a path heads at `u` across the ground: radians about +y from +x (three's turn: +x towards -z). */
function headingAt (path, u, length) {
  const d = Math.min(0.5, MARCH.look / Math.max(length, 1e-6))
  const a = alongPolyline(path, Math.max(0, u - d))
  const b = alongPolyline(path, Math.min(1, u + d))
  let dx = b[0] - a[0]
  let dz = b[2] - a[2]
  if (dx * dx + dz * dz < 1e-12) {
    // Standing at an end: the way of the nearest leg that goes anywhere across the ground.
    const order = u < 0.5 ? path.map((_, i) => i) : path.map((_, i) => path.length - 1 - i)
    for (let k = 1; k < order.length; k++) {
      const p = path[Math.min(order[k], order[k - 1])]
      const q = path[Math.max(order[k], order[k - 1])]
      dx = q[0] - p[0]; dz = q[2] - p[2]
      if (dx * dx + dz * dz > 1e-12) break
    }
  }
  return dx * dx + dz * dz > 1e-12 ? Math.atan2(-dz, dx) : null
}

/**
 * One member of a march at `tau` seconds after its mover started: m = { path (offsets from where it stands), period,
 * delay (its place in the line), march: { walk, height, phase } }. Returns
 *   offset [x, y, z]  where its way has taken it (the walker's bob in y);
 *   heading           which way it faces (radians about +y from +x, in the path's own space), or null (it goes nowhere);
 *   turn (0..1)       how far it has turned towards that heading (it turns as it sets off, and stays turned);
 *   sway              a walker's side to side lean (radians about its heading);
 * and the travel signal a walk cycle reads (kits): moving, speed (units a second), distance (walked so far), walk.
 * `calm` (Reduce Motion): it is where it ends up, standing.
 */
export function marchPose (m, tau, calm = false) {
  const path = m.path || [[0, 0, 0]]
  const period = m.period || 6
  const length = polylineLength(path)
  const t = ownTime(m, tau)
  const k = calm ? 1 : clamp01(t / period)
  const u = calm ? 1 : marchEase(k)
  const offset = alongPolyline(path, u)
  const heading = headingAt(path, u, length)
  const moving = !calm && k > 0 && k < 1
  const speed = moving ? length / period / (1 - MARCH.ramp) * marchPace(k) : 0
  const distance = u * length
  const walk = Boolean(m.march?.walk)
  let sway = 0
  // A kit with legs swings them itself (its walk cycle reads speed and distance): no bob or sway from the march.
  if (walk && moving && !m.march.legs) {
    const height = m.march.height || 1
    const step = Math.PI * distance / (MARCH.stride * height) + (m.march.phase || 0)
    // Easing in and out of the stride with the pace, so it never jumps at either end.
    const ease = marchPace(k)
    offset[1] += MARCH.bob * height * Math.abs(Math.sin(step)) * ease
    sway = MARCH.sway * Math.sin(step) * ease
  }
  return { offset, heading, turn: calm ? 1 : clamp01(t / MARCH.turn), sway, moving, speed, distance, walk }
}

/** The member order of a crowd: `stagger` seconds a member, front first, with a little give so it is never a drill. */
export function memberLag (rank, stagger, seed = 0) {
  if (rank <= 0 || !(stagger > 0)) return 0
  const give = ((Math.sin((rank + 1) * 12.9898 + seed * 78.233) * 43758.5453) % 1 + 1) % 1 // 0..1, the same each time
  return Math.max(0, stagger * (rank + (give - 0.5) * 0.6))
}

/**
 * Play: the story's entries ({ at: when it began in the lesson (s, any one clock), length: how long it ran (s) }) laid
 * out again from 0, in the order they came. Entries begun together (within `together` s) stay together; each later
 * group comes after the one before as it did in the lesson, but never waits longer than for that group to end and a
 * `breath` more (the minutes of talk between two steps are left out). Returns each entry's start (s from Play) and the
 * whole length. Open to anything with a start and a length: motions, a ripple, a burst.
 */
export function planReplay (entries, { together = 0.25, breath = 0.5 } = {}) {
  const order = entries.map((entry, i) => ({ i, at: Number(entry.at) || 0, length: Math.max(0, Number(entry.length) || 0) })).sort((a, b) => a.at - b.at || a.i - b.i)
  const starts = new Array(entries.length).fill(0)
  let groupAt = null // the lesson time the group began
  let groupStart = 0 // its start in the replay
  let groupEnd = 0 // when everything begun so far ends, in the replay
  let length = 0
  for (const item of order) {
    if (groupAt === null) { groupAt = item.at; groupStart = 0 } else if (item.at - groupAt > together) {
      groupStart = groupStart + Math.min(item.at - groupAt, Math.max(0, groupEnd - groupStart) + breath)
      groupAt = item.at
    }
    starts[item.i] = groupStart
    groupEnd = Math.max(groupEnd, groupStart + item.length)
    length = Math.max(length, groupEnd)
  }
  return { starts, length }
}

/**
 * Where an advance has taken a part, `tau` seconds after it started: an offset [x, y, z] along its path (offsets from
 * where it stands, in its parent's directions) and how visible it is. One way: it waits `delay`, goes once, eased in and
 * out over `period`, then holds at the end; `reach` (0..1, set by the layout when the way is blocked) stops it short.
 * `loop`: round again at a steady pace, fading at the ends (unseen while it waits). `calm` (Reduce Motion): a one-way
 * advance is simply where it ends up.
 */
export function advanceOffset (m, tau, calm = false) {
  const path = m.path || [[0, 0, 0]]
  const period = m.period || 6
  const reach = m.reach ?? 1
  const t = ownTime(m, tau)
  let u
  let fade = 1
  if (m.loop) {
    u = t < 0 ? 0 : ((t / period) % 1 + 1) % 1
    fade = Math.max(0, Math.min(1, u / 0.08, (1 - u) / 0.08))
  } else u = calm ? 1 : easeInOut(t / period)
  return { offset: alongPolyline(path, u * reach), fade }
}

/** How far each door (a pivot with `near` or `press`) is open now, 0 to 1: index.mjs sets it as a visitor comes, goes and presses. */
export const doorsOpen = new WeakMap()
/** How long a spin with `rests` has stood still so far (s): the renderer keeps it. */
export const stoodStill = new WeakMap()

/** How far a pivot has turned (radians), `tau` seconds after its part started: it waits, turns once, and holds there. */
export function pivotAngle (m, tau, calm = false) {
  if (waits(m)) return (m.angle || 0) * Math.PI / 180 * easeInOut(doorsOpen.get(m) || 0)
  const k = calm ? 1 : easeInOut(ownTime(m, tau) / (m.period || 2))
  return (m.angle || 0) * Math.PI / 180 * k
}

/** How far a swing is from its middle (radians), `t` seconds into it: `angle` degrees each way, a sine of `period` s. */
export function swingAngle (m, t) {
  return (m.angle || 0) * Math.PI / 180 * Math.sin(TAU * (t / (m.period || 2) + (m.phase || 0)))
}

/** The point a fraction `u` (0..1) of the way along a polyline, by length. */
export function alongPolyline (points, u) {
  if (points.length === 1) return [...points[0]]
  const lengths = []
  let total = 0
  for (let i = 1; i < points.length; i++) {
    const l = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1], points[i][2] - points[i - 1][2])
    lengths.push(l)
    total += l
  }
  let want = Math.min(1, Math.max(0, u)) * total
  for (let i = 1; i < points.length; i++) {
    const l = lengths[i - 1]
    if (want <= l || i === points.length - 1) {
      const k = l > 0 ? Math.min(1, want / l) : 1
      return [0, 1, 2].map(a => points[i - 1][a] + (points[i][a] - points[i - 1][a]) * k)
    }
    want -= l
  }
  return [...points[points.length - 1]]
}

const tracks = new WeakMap()
/** A track's keys with nothing left out: a key keeps what the one before it said. */
function trackRows (keys) {
  let rows = tracks.get(keys)
  if (!rows) {
    let last = [0, 0, 0, 0, 0, 0, 1]
    rows = keys.map(key => ({ at: key.at, to: last = [...(key.by || last.slice(0, 3)), ...(key.turn || last.slice(3, 6)), key.scale ?? last[6]] }))
    tracks.set(keys, rows)
  }
  return rows
}
/** Where a track is `t` seconds in: { by: [x, y, z], turn: degrees about x, y, z, scale }. It holds at both ends. */
export function trackPose (m, t) {
  const rows = trackRows(m.keys)
  const out = to => ({ by: to.slice(0, 3), turn: to.slice(3, 6), scale: Math.max(0, to[6]) })
  if (t <= rows[0].at) return out(rows[0].to)
  if (t >= rows.at(-1).at) return out(rows.at(-1).to)
  let lo = 0, hi = rows.length - 1
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (rows[mid].at <= t) lo = mid; else hi = mid }
  const a = rows[lo], b = rows[hi], span = b.at - a.at, k = (t - a.at) / span
  if (!m.smooth) return out(a.to.map((v, i) => v + (b.to[i] - v) * k))
  // Its speed at a key is that of the bend through the key and the two beside it, held down so that it never goes past
  // either (Fritsch and Carlson 1980: none where the way turns round or rests, else three times the slower side at most).
  const speed = (n, i) => {
    const was = rows[n - 1], is = rows[n], next = rows[n + 1]
    const before = was && (is.to[i] - was.to[i]) / (is.at - was.at), after = next && (next.to[i] - is.to[i]) / (next.at - is.at)
    if (!was || !next) return was ? before : after
    if (before * after <= 0) return 0
    const bend = (before * (next.at - is.at) + after * (is.at - was.at)) / (next.at - was.at)
    return Math.sign(bend) * Math.min(Math.abs(bend), 3 * Math.abs(before), 3 * Math.abs(after))
  }
  return out(a.to.map((v, i) => (2 * k ** 3 - 3 * k * k + 1) * v + (3 * k * k - 2 * k ** 3) * b.to[i] + span * ((k ** 3 - 2 * k * k + k) * speed(lo, i) + (k ** 3 - k * k) * speed(hi, i))))
}

/**
 * One part's own motions at `tau` seconds after it started moving. Returns the pose they add on top of its place:
 * { spin: [{ axis, angle, once? }], slide: [{ axis, offset }], orbit: [{ axis, center, angle }], advance: [x, y, z] | null,
 * scale, glow, march }. Flow is placed by the builder (it needs the path); see flowPhase. `march`: a marching member's
 * pose (marchPose: its heading, turn, sway, speed and how far it has walked). An ordinary advance's travel is read by
 * the build's chainTravel (travel.mjs). An advance marked `members` is carried by its members one by one, not as a block.
 * `clock`: the figure's one clock, read by every motion that goes on for good (spin, swing, slide, orbit, pulse), so parts
 * that work together stay together however far apart they appeared; `tau` is for what happens once.
 */
export function motionPose (motions, tau, calm = false, clock = tau) {
  const pose = { spin: [], slide: [], orbit: [], advance: null, scale: 1, glow: 1, march: null, track: [] }
  for (const m of motions) {
    // Each waits its own delay; a one-way motion (advance, pivot) reads the delay itself.
    const t = Math.max(0, ownTime(m, clock))
    switch (m.type) {
      case 'advance': {
        if (m.members) break
        if (m.march) {
          pose.march = marchPose(m, tau, calm)
          pose.advance = pose.march.offset
          break
        }
        const { offset, fade } = advanceOffset(m, tau, calm)
        pose.advance = offset
        pose.scale *= fade
        break
      }
      case 'track': {
        const at = trackPose(m, ownTime(m, clock))
        pose.track.push(at)
        pose.advance = pose.advance ? pose.advance.map((v, i) => v + at.by[i]) : at.by
        pose.scale *= at.scale
        break
      }
      case 'pivot': pose.spin.push({ axis: m.axis || 'y', angle: pivotAngle(m, tau, calm), once: true }); break
      case 'spin': pose.spin.push({ axis: m.axis || 'y', angle: TAU * (m.speed ?? 0.5) * (t - (stoodStill.get(m) || 0)) }); break
      case 'swing': pose.spin.push({ axis: m.axis || 'y', angle: swingAngle(m, t) }); break
      case 'orbit': pose.orbit.push({ axis: m.axis || 'y', center: m.center || [0, 0, 0], angle: TAU * (m.speed ?? 0.2) * t }); break
      case 'slide': {
        const r = (m.distance || 0) / 2
        const theta = TAU * (t / (m.period || 2) + (m.phase || 0))
        let offset = r * Math.cos(theta)
        if (m.rod) offset = r * Math.cos(theta) + Math.sqrt(Math.max(0, m.rod * m.rod - r * r * Math.sin(theta) ** 2)) - m.rod
        pose.slide.push({ axis: m.axis || 'y', offset })
        break
      }
      case 'pulse': {
        const wave = 0.5 - 0.5 * Math.cos(TAU * t / (m.period || 1.2))
        pose.scale *= 1 + (m.amount ?? 0.08) * wave
        if (m.glow) pose.glow *= 0.55 + 0.9 * wave
        break
      }
    }
  }
  return pose
}

/**
 * Where copy `index` of `count` is along a flow (0..1) at `tau`, and how visible it is (fading in and out at the ends).
 * `delay`: seconds before the first copy sets off; none is seen until then. `closed`: round a loop (a track's links, a
 * chain): there is no end to fade at, and a copy that waits stands in its place.
 */
export function flowPhase (index, count, tau, period = 4, delay = 0, closed = false) {
  if (tau < delay && !closed) return { u: 0, fade: 0 }
  const u = ((Math.max(0, tau - delay) / period + index / count) % 1 + 1) % 1
  if (closed) return { u, fade: 1 }
  const fade = Math.min(1, u / 0.1, (1 - u) / 0.1)
  return { u, fade: Math.max(0, fade) }
}

const RIDE_STEPS = 400
const rideSeconds = m => m.period ?? (m.speed ? 1 / m.speed : 9)

/**
 * A lap has two clocks: travel time and the pause at the summit. Integrate ds/v over
 * equal arc-length intervals, then normalise travel alone to the requested seconds.
 * Accept raw points for a standalone table or the very curve used for placement.
 */
export function rideTable (points, options = {}) {
  const { gravity = false, hold = 0, ramp = 0, closed = points.closed ?? false, up = new Vector3(0, 1, 0) } = options
  const curve = Array.isArray(points)
    ? new CatmullRomCurve3(points.map(p => p.isVector3 ? p : new Vector3(...p)), closed, 'centripetal')
    : points
  const travel = rideSeconds(options)
  const period = travel + hold
  const n = RIDE_STEPS
  const heights = curve.getSpacedPoints(n).map(p => p.dot(up))
  const top = Math.max(...heights)
  const summit = heights.indexOf(top)
  const crawl = Math.max(1e-9, 0.15 * curve.getLength() / travel)
  const speeds = heights.map(h => gravity ? Math.sqrt(crawl ** 2 + 2 * 9.81 * (top - h)) : 1)
  const times = new Float64Array(n + 1)
  // ds is constant and cancels when scaling the sum.
  for (let i = 1; i <= n; i++) times[i] = times[i - 1] + 2 / (speeds[i - 1] + speeds[i])
  for (let i = 1; i <= n; i++) times[i] *= travel / times[n]
  function uAt (tau) {
    let t = Math.max(0, tau)
    if (closed) t %= period
    if (ramp > 0) { // from rest, evenly quicker for `ramp` seconds, then steady; a lap slows down again and waits `hold` where it began
      if (t >= travel) return closed ? 0 : 1
      const r = Math.min(ramp, travel / 2); const steady = travel - (closed ? r : r / 2); const left = travel - t
      return (t < r ? t * t / (2 * r) : closed && left < r ? steady - left * left / (2 * r) : t - r / 2) / steady
    }
    if (t >= times[summit]) {
      if (t < times[summit] + hold) return summit / n
      t -= hold
    }
    if (t >= travel) return 1
    let lo = 0
    let hi = n
    while (hi - lo > 1) {
      const mid = (hi + lo) >> 1
      if (times[mid] <= t) lo = mid
      else hi = mid
    }
    return (lo + (t - times[lo]) / (times[hi] - times[lo])) / n
  }
  return { period, uAt }
}

/** What goes along a path of its own keeps its head up, however the path climbs and turns: a normal for each step. */
export function uprightFrames (curve, up = new Vector3(0, 1, 0)) {
  return Array.from({ length: RIDE_STEPS + 1 }, (_, i) => { const way = curve.getTangentAt(i / RIDE_STEPS); return up.clone().addScaledVector(way, -up.dot(way)).normalize() })
}

const frameCache = new WeakMap()
/** Rotate Three's transported frame by one constant roll so the first normal points
 * as close to world up as possible. Re-aiming at up every step would flip in a loop. */
export function rideFrames (curve, closed = curve.closed, up = new Vector3(0, 1, 0)) {
  const cached = frameCache.get(curve)
  if (cached && cached.closed === closed && cached.up.equals(up)) return cached.frames
  const frames = curve.computeFrenetFrames(RIDE_STEPS, closed)
  const { normals, binormals, tangents } = frames
  const roll = Math.atan2(up.dot(binormals[0]), up.dot(normals[0]))
  for (let i = 0; i <= RIDE_STEPS; i++) {
    normals[i].applyAxisAngle(tangents[i], roll)
    binormals[i].crossVectors(tangents[i], normals[i])
  }
  frameCache.set(curve, { closed, up: up.clone(), frames })
  return frames
}

/** The longest cycle among a figure's motions (s), for playing them once under reduced motion. */
export function longestCycle (motions) {
  let longest = 0
  let lap = 0
  for (const m of motions) {
    if (m.type === 'ride') { lap = Math.max(lap, motionLength(m)); continue }
    const wait = m.delay || 0
    if (m.type === 'spin' || m.type === 'orbit') longest = Math.max(longest, wait + 1 / Math.max(0.05, Math.abs(m.speed ?? 0.5)))
    else longest = Math.max(longest, motionLength(m) ?? wait + (m.period || (m.type === 'advance' ? 6 : 2)))
  }
  return Math.max(lap, Math.min(10, Math.max(longest, 2)))
}

/** The idle turn: spin (a slow full turn) or sway (a slow swing either side), as an azimuth rate at time `t` (rad/s). */
export function idleTurnRate (mode, t) {
  if (mode === 'still') return 0
  if (mode === 'sway') return 0.42 * tuning.swayWidth * Math.cos(TAU * t / 11) * (TAU / 11) // ±0.42 rad (tuning.swayWidth: its multiplier), an 11 s swing
  return TAU / 36 // a full turn in 36 s
}

export const DRAG_HOLD_SECONDS = 4 // resumes 4 s after the drag
/** After a drag, the idle turn waits, then eases back in: a 0..1 weight `t` seconds after the drag ended. */
export function resumeWeight (t, wait = DRAG_HOLD_SECONDS, ease = 1) {
  if (t <= wait) return 0
  return easeInOut((t - wait) / ease)
}

// ---- assembly: a group comes to its place in the way its kind of part does ----------------------------------------
//
// Every way is worked out backwards from the finished place, in the frame the group's own `at` is written in, and is
// exactly the identity from its last moment on: the finished model is never a rounding away.
const soft = t => t * t * (3 - 2 * t)
/** 0 to 1 at an even speed, with a short soft start and end: what runs along a line keeps pace with a camera. */
const steady = (t, r = 0.12) => (t < r ? t * t / (2 * r) : t > 1 - r ? 1 - r - (1 - t) ** 2 / (2 * r) : t - r / 2) / (1 - r)
const whenPast = f => f <= 0 ? 0 : f >= 1 ? 1 : 0.06 + 0.88 * f
/** How much of the way is left: it comes up to `gap` (a share), waits there to be seen, and closes softly. */
const seating = (u, gap) => u < 0.6 ? 1 - (1 - gap) * soft(u / 0.6) : u < 0.7 ? gap : gap * (1 - soft((u - 0.7) / 0.3))

/**
 * One copy's way: pose(time, out, spread) sets `out`, the matrix between its place in the row and the group's own
 * place, and says whether it is there to be seen. `station`: its coordinate along spec.axis. `row`: its place in its
 * row. `place`: the group's own. A hinged group hangs open on its joint before its time; the others are not there yet.
 */
export function assemblyTrack (spec, station, { row = new Matrix4(), place = new Matrix4() } = {}) {
  const { way = 'slide', start = 0, pace = 0, order = 0, duration = 1, reverse, over = 0.003 } = spec
  const begin = start + order + pace * station
  const end = reverse == null ? begin + duration : reverse - begin
  const share = time => ((reverse == null ? time : reverse - time) - begin) / duration
  const line = spec.line?.map(p => new Vector3(...p))
  const along = line && line[1].clone().sub(line[0]).normalize()

  const points = spec.from && [spec.from, ...(spec.via || []), [0, 0, 0]].map(p => new Vector3(...p))
  const lengths = [0]
  for (let k = 1; k < points?.length; k++) lengths.push(lengths[k - 1] + points[k].distanceTo(points[k - 1]))
  const length = lengths.at(-1)
  const onWay = (distance, out) => {
    let k = 1
    while (k < points.length - 1 && lengths[k] <= distance) k++
    return out.lerpVectors(points[k - 1], points[k], (distance - lengths[k - 1]) / (lengths[k] - lengths[k - 1]))
  }
  const offset = new Vector3()
  const about = (point, rotation, out) => out.makeTranslation(...point).multiply(rotation).multiply(step.makeTranslation(-point.x, -point.y, -point.z))
  const step = new Matrix4(), rotation = new Matrix4()

  const ways = {
    slide (u, out) {
      if (!length) return
      const t = over ? Math.min(1, u / 0.83) : u
      const fraction = spec.ease === 'out' ? easeOut(t) : soft(t)
      if (t === 1) offset.copy(points.at(-2)).normalize().multiplyScalar(-Math.min(over, length * 0.025) * Math.sin(Math.PI * (u - 0.83) / 0.17) ** 2)
      else onWay(fraction * length, offset)
      out.makeTranslation(offset)
    },
    seat (u, out) {
      if (!length) return
      const gap = (spec.gap ?? length * 0.12) / length
      const left = seating(u, gap)
      onWay((1 - left) * length, offset)
      out.makeTranslation(offset)
      // It is in line by the time it waits at the gap, so what closes last is a straight joint.
      const tilt = Math.max(0, (left - gap) / (1 - gap))
      if (spec.turn && tilt > 0) {
        rotation.makeRotationFromEuler(new Euler(...spec.turn.map(a => a * tilt * TAU / 360)))
        const at = new Vector3().setFromMatrixPosition(place)
        out.multiply(about(at, rotation, new Matrix4()))
      }
    },
    hinge (u, out) {
      rotation.makeRotationAxis(along, spec.angle * seating(Math.max(0, u), 0.05) * TAU / 360)
      about(line[0], rotation, out)
    },
    grow (u, out) {
      const s = Math.max(1e-3, steady(u)) - 1, { x, y, z } = along
      rotation.set(1 + s * x * x, s * x * y, s * x * z, 0, s * x * y, 1 + s * y * y, s * y * z, 0, s * x * z, s * y * z, 1 + s * z * z, 0, 0, 0, 0, 1)
      about(line[0], rotation, out)
    },
    unroll: spec.way === 'unroll' && unrolling(spec, line, along, row, place)
  }
  function pose (time, out, spread = null) {
    out.identity()
    if (spread != null) {
      // Pulled apart by hand: what came from somewhere goes back there, what turns on a joint opens.
      if (points) out.makeTranslation(offset.copy(points[0]).multiplyScalar(spread))
      else if (way === 'hinge') about(line[0], rotation.makeRotationAxis(along, spec.angle * spread * TAU / 360), out)
      return true
    }
    const u = share(time)
    if (u >= 1) return true
    if (u < 0 && way !== 'hinge') return false
    ways[way](u, out)
    return true
  }
  const meets = way === 'seat' ? 0.7 : way === 'slide' ? 0.6 : ways.unroll ? ways.unroll.met : 0
  return { pose, begin, end, lands: begin + duration * meets, on: ways.unroll?.on ?? true,
    // The moment what runs along a line has gone by a point beside it.
    ...((way === 'grow' || way === 'unroll') && reverse == null && { passes: point => begin + duration * whenPast(offset.copy(point).sub(line[0]).dot(along) / line[0].distanceTo(line[1])) }) }
}

// A roll of thickness: what is still wound lies on a spiral whose outer turn touches the ground just where the flat part
// ends, so a piece is laid down without slipping. How far in the spiral a piece sits depends on the piece alone.
function unrolling (spec, line, along, row, place) {
  const whole = line[0].distanceTo(line[1]), up = new Vector3(...sideUp(spec)), aside = new Vector3().crossVectors(along, up)
  const outer = spec.roll ?? whole * 0.02, core = outer * 0.3
  const thick = Math.PI * (outer ** 2 - core ** 2) / whole
  const rest = new Vector3().setFromMatrixPosition(place).applyMatrix4(row)
  const s = rest.sub(line[0]).dot(along)
  const spot = line[0].clone().addScaledVector(along, s)
  const wound = left => Math.sqrt(core ** 2 + Math.max(0, left) * thick / Math.PI)
  const back = row.clone().invert(), turn = new Matrix4(), shift = new Matrix4(), at = new Vector3()
  const lay = (u, out) => {
    const front = whole * steady(u)
    if (s <= front) return
    const big = wound(whole - front), r = wound(whole - s), angle = TAU * (big - r) / thick
    at.copy(line[0]).addScaledVector(along, front + r * Math.sin(angle)).addScaledVector(up, big - r * Math.cos(angle))
    out.copy(back).multiply(turn.makeTranslation(at)).multiply(shift.makeRotationAxis(aside, angle)).multiply(shift.makeTranslation(-spot.x, -spot.y, -spot.z)).multiply(row)
  }
  lay.met = whenPast(s / whole) // the share of the time at which this piece is laid
  lay.on = s > -1e-3 * whole && s < whole * 1.001
  return lay
}
