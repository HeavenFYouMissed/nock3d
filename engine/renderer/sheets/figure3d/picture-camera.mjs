// picture-camera.mjs — where a picture's camera stands so that what it shows fills the frame. Pure arithmetic on
// points (no WebGL), so a test can check it.
//
// The fit is exact for a perspective lens: seen along a direction, a point at (x, y, z) in the camera's own axes (x
// right, y up, z towards the camera) stays inside the frame when x + tRight·z ≤ cx + tRight·cz, and the same for the
// other three sides, for a camera at (cx, cy, cz). So the nearest camera follows from the most and the least of four
// sums over the points, whatever the margins on each side.

const DEG = Math.PI / 180

/** A margin as written (one share of the frame, or one a side) → { top, right, bottom, left }, each 0 to 0.45. */
export function readMargin (margin, fallback = 0.06) {
  const one = (value, other) => Number.isFinite(value) ? Math.min(0.45, Math.max(0, value)) : other
  if (margin && typeof margin === 'object') return Object.fromEntries(['top', 'right', 'bottom', 'left'].map(side => [side, one(margin[side], fallback)]))
  const all = one(margin, fallback)
  return { top: all, right: all, bottom: all, left: all }
}

/** The camera's axes for a view: right, up and back (from the thing towards the camera), unit vectors. */
export function viewAxes (yaw, pitch) {
  const a = yaw * DEG
  const p = Math.min(89.9, Math.max(-89.9, pitch)) * DEG
  return {
    right: [Math.cos(a), 0, -Math.sin(a)],
    up: [-Math.sin(a) * Math.sin(p), Math.cos(p), -Math.cos(a) * Math.sin(p)],
    back: [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)]
  }
}

const dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z

/** The sums the fit needs, for one frame, over points given one by one. `each(visit)` calls visit(x, y, z). */
function sums (each, axes, t) {
  const s = { right: -Infinity, left: Infinity, top: -Infinity, bottom: Infinity, near: -Infinity, far: Infinity }
  each((px, py, pz) => {
    const x = dot(axes.right, px, py, pz); const y = dot(axes.up, px, py, pz); const z = dot(axes.back, px, py, pz)
    s.right = Math.max(s.right, x + t.right * z); s.left = Math.min(s.left, x - t.left * z)
    s.top = Math.max(s.top, y + t.top * z); s.bottom = Math.min(s.bottom, y - t.bottom * z)
    s.near = Math.max(s.near, z); s.far = Math.min(s.far, z)
  })
  return s
}

/** How far each side of the frame reaches from its middle, as a slope, with the margins taken off. */
function slopes (fov, aspect, margin) {
  const v = Math.tan(fov * DEG / 2)
  const h = v * aspect
  const m = readMargin(margin)
  return { right: h * (1 - 2 * m.right), left: h * (1 - 2 * m.left), top: v * (1 - 2 * m.top), bottom: v * (1 - 2 * m.bottom) }
}

/**
 * The camera that holds every point inside the frame and its margins, as near as it can be. `each(visit)`: the points.
 * → { position, target, distance, yaw, pitch, fov } or null when there are none. `target` is on the line of sight, level
 * with the middle of the points' depth.
 */
export function fitPicture (each, { yaw = 0, pitch = 0, fov = 32, aspect = 4 / 3, margin = 0.06 } = {}) {
  const axes = viewAxes(yaw, pitch)
  const t = slopes(fov, aspect, margin)
  const s = sums(each, axes, t)
  if (!Number.isFinite(s.near)) return null
  const depth = Math.max(s.near - s.far, 1e-6)
  const cz = Math.max((s.right - s.left) / (t.left + t.right), (s.top - s.bottom) / (t.top + t.bottom), s.near + depth * 1e-3 + 1e-6)
  // The narrower way decides how near; along the other the picture is centred in the room that is left.
  const cx = ((s.right - t.right * cz) + (s.left + t.left * cz)) / 2
  const cy = ((s.top - t.top * cz) + (s.bottom + t.bottom * cz)) / 2
  const middle = (s.near + s.far) / 2
  const at = z => [0, 1, 2].map(i => axes.right[i] * cx + axes.up[i] * cy + axes.back[i] * z)
  return { position: at(cz), target: at(middle), distance: cz - middle, yaw, pitch, fov }
}

/**
 * The zoom at which a camera standing `distance` from `target` holds every point inside the frame and its margins: how
 * a close-up is taken from outside a crowded scene, with a longer lens. → the zoom (1: none)
 */
export function fitZoom (each, { target, distance, yaw = 0, pitch = 0, fov = 32, aspect = 4 / 3, margin = 0.06 }) {
  const axes = viewAxes(yaw, pitch)
  const t = slopes(fov, aspect, margin)
  let most = 0
  each((px, py, pz) => {
    const x = px - target[0]; const y = py - target[1]; const z = pz - target[2]
    const depth = Math.max(distance - dot(axes.back, x, y, z), 1e-6)
    const across = dot(axes.right, x, y, z) / depth
    const up = dot(axes.up, x, y, z) / depth
    most = Math.max(most, across / t.right, -across / t.left, up / t.top, -up / t.bottom)
  })
  return most > 0 ? 1 / most : 1
}
