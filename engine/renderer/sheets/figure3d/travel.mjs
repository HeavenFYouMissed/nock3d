// travel.mjs — how far a travelling thing has gone, how fast and which way, at any moment. Pure (no three.js)
// (soldiers that walk, boats that leave a wake).
//
// The walk (characters.mjs, rig.mjs) swings the legs by the distance travelled, so the feet never slide and the legs
// stop when an advance holds at its end; the figures turn to face the way they go. Wakes and drifting smoke
// (effects.mjs) ask where a thing was a moment ago. All of it is read from the motions already there (motion.mjs:
// advance, flow), at a time, with no state: a hidden sheet that comes back simply asks again.
import { advanceOffset } from './motion.mjs'

const segLength = ([ax, ay, az], [bx, by, bz]) => Math.hypot(bx - ax, by - ay, bz - az)

/**
 * Where a point that lies on a polyline is along it: { distance from the start, the segment it is on (index of its
 * first point) }. advanceOffset gives a point exactly on the path, so this finds its way back without re-deriving the
 * advance's easing (motion.mjs keeps that to itself).
 */
export function alongDistance (path, point) {
  if (path.length < 2) return { distance: 0, segment: 0 }
  let walked = 0
  let best = { gap: Infinity, distance: 0, segment: 0 }
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]
    const b = path[i]
    const l = segLength(a, b)
    if (l < 1e-9) continue
    // The nearest point of this segment to `point`, and how far that is.
    let k = ((point[0] - a[0]) * (b[0] - a[0]) + (point[1] - a[1]) * (b[1] - a[1]) + (point[2] - a[2]) * (b[2] - a[2])) / (l * l)
    k = k < 0 ? 0 : k > 1 ? 1 : k
    const gap = Math.hypot(a[0] + (b[0] - a[0]) * k - point[0], a[1] + (b[1] - a[1]) * k - point[1], a[2] + (b[2] - a[2]) * k - point[2])
    // The first segment it lies on (a path that crosses itself: the earlier pass), else the nearest.
    if (gap < best.gap - 1e-7) best = { gap, distance: walked + l * k, segment: i - 1 }
    if (gap < 1e-6) break
    walked += l
  }
  return { distance: best.distance, segment: best.segment }
}

/** The way a polyline runs on its segment `i` (unit [x, y, z]), skipping zero-length pieces. */
export function segmentDirection (path, i) {
  for (let j = Math.min(i, path.length - 2); j >= 0; j--) {
    const a = path[j]
    const b = path[j + 1]
    const l = segLength(a, b)
    if (l > 1e-9) return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]
  }
  return null
}

// A moment either side, for the speed (s). Small against any advance's period (at least 0.2 s).
const H = 1 / 30

/**
 * An advance's travel at `tau` (its own time, before its delay): { offset (as advanceOffset), distance along the path,
 * speed (path units a second), direction (unit, the way the path runs there), fade }. Before it starts and after it
 * ends the speed is 0 and the direction is the first or last stretch, so a figure waiting to go already faces its way.
 */
export function advanceTravel (m, tau, calm = false) {
  const path = m.path || [[0, 0, 0]]
  const at = advanceOffset(m, tau, calm)
  const here = alongDistance(path, at.offset)
  let speed = 0
  if (!calm) {
    const a = alongDistance(path, advanceOffset(m, tau - H).offset).distance
    const b = alongDistance(path, advanceOffset(m, tau + H).offset).distance
    // A looping advance jumps back to its start once a lap: that moment is not a speed.
    const d = b - a
    speed = Math.abs(d) < (m.loop ? 0.5 * totalLength(path) : Infinity) ? Math.abs(d) / (2 * H) : 0
  }
  return { offset: at.offset, distance: here.distance, speed, direction: segmentDirection(path, here.segment), fade: at.fade }
}

export function totalLength (path) {
  let total = 0
  for (let i = 1; i < path.length; i++) total += segLength(path[i - 1], path[i])
  return total
}

/** A whole-number hash of a few integers → 0..1, the same every time (a copy's own step, a puff's own drift). */
export function hash01 (...values) {
  let h = 0x9e3779b9
  for (const v of values) {
    h = Math.imul(h ^ (Math.floor(v) | 0), 0x85ebca6b)
    h ^= h >>> 13
    h = Math.imul(h, 0xc2b2ae35)
    h ^= h >>> 16
  }
  return (h >>> 0) / 4294967296
}
