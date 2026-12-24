// terrain-kinds.mjs — the terrain's looks and the smoothing of a written route, for the schema and the marks (no
// three.js here, so the schema can read it). The land itself is terrain.mjs.
//
// Natural ground, a heat map, or a field of points.
export const TERRAIN_LOOKS = Object.freeze(['natural', 'heatmap', 'points', 'woodland'])

/** A route written as a few points → a smooth line through them (Catmull-Rom), points about `step` apart. */
export function smoothRoute (route, step) {
  const given = route.map(p => [p[0], p[1]])
  if (given.length < 2) return given
  const at = k => given[Math.min(given.length - 1, Math.max(0, k))]
  const line = given.slice(0, -1).flatMap((p1, k) => {
    const p0 = at(k - 1)
    const p2 = at(k + 1)
    const p3 = at(k + 2)
    const pieces = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step)
    const count = pieces < 2 ? 2 : pieces
    return Array.from({ length: count }, (_, i) => {
      const t = i / count
      // The Catmull-Rom blend of the four points round this stretch, for x then z.
      const blend = axis => 0.5 * ((2 * p1[axis]) + (p2[axis] - p0[axis]) * t + (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t * t + (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * t * t * t)
      return [blend(0), blend(1)]
    })
  })
  line.push(given[given.length - 1])
  return line
}
