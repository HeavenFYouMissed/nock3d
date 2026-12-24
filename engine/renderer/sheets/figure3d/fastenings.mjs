// fastenings.mjs — what holds things together, ready made: a weld bead, a screw thread, a bolt, a nut. Each is built
// round y in its own frame. A weld lies in x-z about its middle, or along the path as written. A thread is centred on
// its middle. A bolt stands with the underside of its head at the origin, its head up and its shank down; a nut has
// its seat at the origin and goes up: so either one's `at` is the place on the surface it is tightened against.
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three'
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

const TAU = Math.PI * 2
const CREASE = 34 * Math.PI / 180

function meshOf (points, corners) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(points), 3))
  geometry.setIndex(corners)
  return geometry
}
const withUV = geometry => { geometry.setAttribute('uv', new BufferAttribute(new Float32Array(geometry.attributes.position.count * 2), 2)); return geometry }

/**
 * A bead laid in overlapping crescents. With r: round a circle, raised `height` off the surface the ring sits on, `width`
 * from side to side, its underside sunk in. With path: a round bead along it, so it sits in any corner as it is.
 */
export function weldGeometry ({ r, path, closed, width, height, ripples }, seg) {
  const curve = path ? new CatmullRomCurve3(path.map(p => new Vector3(...p)), closed, 'centripetal') : null
  const ring = !path || closed
  const rows = ripples * seg.along
  const frames = curve?.computeFrenetFrames(rows, closed)
  const points = []
  const point = new Vector3()
  for (let i = 0; i < rows + (ring ? 0 : 1); i++) {
    const s = i / rows
    const turn = s * TAU
    const centre = curve?.getPointAt(Math.min(1, s))
    // The bead starts and stops in a rounded end.
    const run = ring ? 1 : Math.sqrt(Math.max(0.02, 1 - Math.max(0, 1 - Math.min(s, 1 - s) * ripples / 2) ** 2))
    for (let j = 0; j < seg.across; j++) {
      const a = j / seg.across * TAU
      const side = Math.cos(a)
      // Where in its crescent this point is: the middle of the bead runs ahead of its two sides.
      const lead = curve ? Math.max(0, Math.sin(a)) : 1 - side * side
      const phase = s * ripples - 0.75 * lead
      const swell = Math.abs(Math.sin(Math.PI * phase)) ** 0.6
      if (curve) {
        const out = width / 2 * run * (0.84 + 0.16 * swell)
        point.copy(centre).addScaledVector(frames.normals[i], Math.sin(a) * out).addScaledVector(frames.binormals[i], side * out)
      } else {
        const up = Math.sin(a)
        const out = r + (up > 0 ? height * up * (0.66 + 0.34 * swell) : height * 0.5 * up)
        point.set(Math.sin(turn) * out, side * width / 2 * (0.93 + 0.07 * swell), Math.cos(turn) * out)
      }
      points.push(point.x, point.y, point.z)
    }
  }
  const corners = []
  const count = points.length / 3
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg.across; j++) {
    const [a, b] = [i * seg.across + j, i * seg.across + (j + 1) % seg.across]
    const [c, d] = [(a + seg.across) % count, (b + seg.across) % count]
    corners.push(a, b, c, b, d, c)
  }
  if (!ring) for (let j = 1; j < seg.across - 1; j++) { corners.push(0, j + 1, j); const e = rows * seg.across; corners.push(e, e + j, e + j + 1) }
  const geometry = meshOf(points, outward(points, corners))
  geometry.computeVertexNormals()
  return withUV(geometry)
}

/** Faces turned so the solid is not inside out. */
function outward (points, corners) {
  let volume = 0
  const at = i => [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]]
  for (let t = 0; t < corners.length; t += 3) { const [a, b, c] = [at(corners[t]), at(corners[t + 1]), at(corners[t + 2])]; volume += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]) }
  if (volume < 0) for (let t = 0; t < corners.length; t += 3) [corners[t], corners[t + 1]] = [corners[t + 1], corners[t]]
  return corners
}

/**
 * A rod with a real helical thread: a ridge that climbs one `pitch` a turn, as rows of points that climb with it, so its
 * crest is a clean line. From `from` up to `to`; both ends are tapered. `plain`: how much of the top has no thread.
 */
export function threadGeometry ({ r, pitch, from, to, plain = 0 }, seg) {
  const deep = pitch * 0.6
  const top = to - plain
  // One turn's outline: root, up the flank, crest, down the flank.
  const knots = [[0, 1], [0.12, 1], [0.44, 0], [0.62, 0]]
  const first = Math.floor(from / pitch) - 2
  const last = Math.ceil(top / pitch) + 1
  const points = []
  const rows = []
  for (let turn = first; turn <= last; turn++) for (const [share] of knots) rows.push((turn + share) * pitch)
  for (const row of rows) {
    for (let k = 0; k < seg.radial; k++) {
      const share = k / seg.radial
      const y = Math.max(from, Math.min(top, row + share * pitch))
      const place = (((y / pitch - share) % 1) + 1) % 1
      const cut = place < 0.12 ? 1 : place < 0.44 ? 1 - (place - 0.12) / 0.32 : place < 0.62 ? 0 : (place - 0.62) / 0.38
      const taper = Math.max(0, deep * 1.15 - (y - from))
      const fade = plain > 0 ? Math.min(1, (top - y) / pitch) : 1 // the thread runs out into the plain shank
      const upper = plain > 0 ? 0 : Math.max(0, deep * 1.15 - (top - y))
      const out = r - Math.max(deep * cut * fade, taper, upper)
      points.push(Math.sin(share * TAU) * out, y, Math.cos(share * TAU) * out)
    }
  }
  if (plain > 0) for (let k = 0; k < seg.radial; k++) points.push(Math.sin(k / seg.radial * TAU) * r, to, Math.cos(k / seg.radial * TAU) * r)
  const rings = points.length / 3 / seg.radial
  const corners = []
  // Once round, a row has climbed one pitch: its last point joins the row a turn further on.
  const at = (i, k) => k < seg.radial ? i * seg.radial + k : (i < rows.length ? Math.min(i + knots.length, rows.length - 1) : i) * seg.radial
  const same = (a, b) => Math.abs(points[a * 3] - points[b * 3]) + Math.abs(points[a * 3 + 1] - points[b * 3 + 1]) + Math.abs(points[a * 3 + 2] - points[b * 3 + 2]) < pitch * 1e-6
  for (let i = 0; i < rings - 1; i++) for (let k = 0; k < seg.radial; k++) {
    const [a, b, c, d] = [at(i, k), at(i, k + 1), at(i + 1, k), at(i + 1, k + 1)]
    // Where a thread runs into an end its points fall together: those slivers are left out.
    if (!same(a, b) && !same(a, c) && !same(b, c)) corners.push(a, b, c)
    if (!same(b, d) && !same(b, c) && !same(c, d)) corners.push(b, d, c)
  }
  const e = (rings - 1) * seg.radial
  for (let k = 1; k < seg.radial - 1; k++) corners.push(0, k + 1, k, e, e + k, e + k + 1)
  return creased(points, outward(points, corners))
}

const creased = (points, corners) => mergeVertices(withUV(toCreasedNormals(meshOf(points, corners).toNonIndexed(), CREASE)))

/** A hexagon from y0 to y1, `flats` across, its corners turned off to a circle at the ends asked, with a bore or none. */
function hexGeometry ({ flats, y0, y1, bore = 0, lower = true, upper = true }) {
  const half = flats / 2
  const round = half * 0.95
  const steps = 5
  const slope = Math.tan(Math.PI / 6)
  const rings = [[], [], [], []]
  for (let side = 0; side < 6; side++) for (let k = 0; k < steps; k++) {
    // Evenly along the flat, so every corner has a point of its own.
    const along = (k / steps * 2 - 1) * half * slope
    const a = side * Math.PI / 3
    const [x, z] = [Math.cos(a) * half - Math.sin(a) * along, Math.sin(a) * half + Math.cos(a) * along]
    const out = Math.hypot(x, z)
    const drop = (out - round) * slope
    const inner = at => [x / out * at, z / out * at]
    const [cx, cz] = inner(round)
    rings[0].push([lower ? cx : x, y0, lower ? cz : z])
    rings[1].push([x, y0 + (lower ? drop : 0), z])
    rings[2].push([x, y1 - (upper ? drop : 0), z])
    rings[3].push([upper ? cx : x, y1, upper ? cz : z])
  }
  const n = 6 * steps
  if (!lower) rings.splice(0, 1)
  if (!upper) rings.pop()
  const points = rings.flat(2)
  const corners = []
  const strip = (one, two) => { for (let k = 0; k < n; k++) { const next = (k + 1) % n; corners.push(one + k, two + k, one + next, one + next, two + k, two + next) } }
  for (let i = 0; i < rings.length - 1; i++) strip(i * n, (i + 1) * n)
  const topRing = (rings.length - 1) * n
  if (bore > 0) {
    const holeAt = points.length / 3
    for (const y of [y0, y1]) for (let k = 0; k < n; k++) { const a = Math.atan2(rings[0][k][2], rings[0][k][0]); points.push(Math.cos(a) * bore, y, Math.sin(a) * bore) }
    strip(holeAt, 0); strip(holeAt + n, holeAt); strip(topRing, holeAt + n)
  } else for (let k = 1; k < n - 1; k++) corners.push(0, k, k + 1, topRing, topRing + k + 1, topRing + k)
  return creased(points, outward(points, corners))
}

/** A flat ring from y0 to y1. */
function washerGeometry (outer, bore, y0, y1, radial) {
  const points = []
  for (const [r, y] of [[bore, y0], [outer, y0], [outer, y1], [bore, y1]]) for (let k = 0; k < radial; k++) points.push(Math.sin(k / radial * TAU) * r, y, Math.cos(k / radial * TAU) * r)
  const corners = []
  for (let i = 0; i < 4; i++) for (let k = 0; k < radial; k++) { const [a, b, c, d] = [i * radial + k, i * radial + (k + 1) % radial, (i + 1) % 4 * radial + k, (i + 1) % 4 * radial + (k + 1) % radial]; corners.push(a, b, c, b, d, c) }
  return creased(points, outward(points, corners))
}

const join = list => { const merged = mergeGeometries(list); for (const one of list) one.dispose(); return merged }

export function nutGeometry ({ r, flats, h, washer }, seg) {
  const hex = hexGeometry({ flats, y0: washer, y1: washer + h, bore: r })
  return washer ? join([hex, washerGeometry(flats * 0.62, r, 0, washer, seg.radial)]) : hex
}

/** nut: how far under the head its seat is (the thickness it holds together); null: none. */
export function boltGeometry ({ r, length, flats, head, pitch, plain, nut, nutHeight, washer }, seg) {
  const list = [
    hexGeometry({ flats, y0: washer, y1: washer + head, lower: false }),
    threadGeometry({ r, pitch, from: -length, to: washer + head * 0.3, plain: plain + washer + head * 0.3 }, seg)
  ]
  if (washer) list.push(washerGeometry(flats * 0.62, r * 0.9, 0, washer, seg.radial))
  if (nut !== null) {
    list.push(hexGeometry({ flats, y0: -nut - washer - nutHeight, y1: -nut - washer, bore: r * 0.9 }))
    if (washer) list.push(washerGeometry(flats * 0.62, r * 0.9, -nut - washer, -nut, seg.radial))
  }
  return join(list)
}
