// camera-limits.mjs — how near and how far the agent and the engine may put the camera. Pure arithmetic (no WebGL),
// so a test can check it.
//
// The model must never be cut off by the window. Whatever the figure asks
// for the view (zoom, a part to aim at, a view edit) and whatever the engine does by itself (the slow push in, a
// re-frame), the camera never comes closer than the distance at which the whole subject it holds fits in the window
// with a small margin (`closest`), and never goes farther than the subject at `farthestShare` of its fitted size.
// The person's own zoom and drag are not held by this.

/**
 * The nearest distance at which every corner is inside the frame, seen from each of `yaws` (degrees) at `pitchDeg`.
 * `corners`: points relative to what the camera looks at ({ x, y, z }); `tanH`, `tanV`: the tangent of the usable half
 * view across and up (the field of view, the aspect and the margin worked in); `least`: the answer is never below it.
 */
export function distanceToFit (corners, { yaws, pitchDeg, tanH, tanV, least = 0 }) {
  const p = pitchDeg * Math.PI / 180
  let need = least
  if (yaws === HAND_YAWS) {
    // Over a full turn a corner traces a horizontal circle. Maximise depth
    // plus each signed screen extent analytically, including between samples.
    const sin = Math.sin(p)
    const cos = Math.cos(p)
    for (const { x, y, z } of corners) {
      const r = Math.hypot(x, z)
      need = Math.max(need,
        y * sin + r * Math.hypot(cos, 1 / tanH),
        y * (sin + cos / tanV) + r * Math.abs(cos - sin / tanV),
        y * (sin - cos / tanV) + r * Math.abs(cos + sin / tanV))
    }
    return need
  }
  for (const yawDeg of yaws) {
    const a = yawDeg * Math.PI / 180
    // The camera's back, right and up axes for this turn and tilt.
    const back = [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)]
    const right = [Math.cos(a), 0, -Math.sin(a)]
    const up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]]
    for (const c of corners) {
      const depth = c.x * back[0] + c.y * back[1] + c.z * back[2]
      const across = Math.abs(c.x * right[0] + c.y * right[1] + c.z * right[2])
      const high = Math.abs(c.x * up[0] + c.y * up[1] + c.z * up[2])
      need = Math.max(need, depth + across / tanH, depth + high / tanV)
    }
  }
  return need
}

/**
 * A distance the agent or the engine asked for, kept between the nearest the whole subject fits (`closest`) and the
 * farthest it may be shown (`fitted / farthestShare`: not smaller than that share of its fitted size). Nearest wins if
 * the two ever cross. A limit that is not a positive number is not applied.
 */
export function clampAgentDistance (asked, { closest = 0, fitted = 0, farthestShare = 0 } = {}) {
  let out = asked
  if (fitted > 0 && farthestShare > 0) out = Math.min(out, fitted / farthestShare)
  if (closest > 0) out = Math.max(out, closest)
  return out
}

/**
 * Where the camera goes to sit `distance` from `target` on its own line of sight. The direction is read from where the
 * camera is BEFORE anything moves: read after the camera was put on its target it would be nothing, and the camera would
 * end up inside the model. A camera already on its target goes back out along `fallback` (a direction: the rest view's)
 * instead of staying there. `position`, `target`, `fallback`: { x, y, z }. Pure.
 */
export function alongSight (position, target, distance, fallback = { x: 0, y: 0, z: 1 }) {
  let dx = position.x - target.x
  let dy = position.y - target.y
  let dz = position.z - target.z
  let length = Math.hypot(dx, dy, dz)
  if (!(length > 1e-9)) {
    dx = fallback.x; dy = fallback.y; dz = fallback.z
    length = Math.hypot(dx, dy, dz)
    if (!(length > 1e-9)) { dx = 0; dy = 0; dz = 1; length = 1 }
  }
  return { x: target.x + dx / length * distance, y: target.y + dy / length * distance, z: target.z + dz / length * distance }
}

/**
 * Every side the person can turn the model to by hand, 22.5 degrees apart: once turned, the
 * centre stage frames the model for all of them at the tilt it is seen at, so a turn never crops it and the distance does
 * not change with the turn (index.mjs fitDistance, keepWhole).
 */
export const HAND_YAWS = Object.freeze(Array.from({ length: 16 }, (_, i) => i * 22.5))

/**
 * The camera's distance while the person turns the model: out to `need` (the whole model at this tilt) when the camera
 * is nearer than that, else where it is: never pulled in, so the frame does not breathe. Pure.
 */
export function keptWhole (distance, need) {
  return Number.isFinite(need) && Number.isFinite(distance) && need > distance ? need : distance
}
