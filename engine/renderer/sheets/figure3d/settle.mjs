// settle.mjs — parts placed by where they sit on each other, and each part of an object checked as it is built. No
// WebGL here (it runs in node for the tests); build.mjs calls it before it makes anything.
//
// Placing (on / side / along): a part written { on: "fuselage", side: "right",
// along: 0.4 } is put touching that part's real surface, not its box: a ray comes in from outside along the side, onto
// the part as it is built (its own triangles), and the new part's face toward it meets the point it hits, sunk a hair
// so no seam of light shows (deeper where the surface curves away under the face). Its at is not used; mirror still
// makes the other side; turn turns it about the point where it touches. A thin detail (a window, a pane, a door, a
// panel, a decal) put on a side face is turned flush to it when it was written thin the wrong way (flushOn). Sides are in the object's own frame: front +x
// (the way the thing points), back -x, top +y, bottom -y, right +z, left -z (schema.mjs AXES: the same rule; +z is
// toward the viewer at yaw 0, so a thing pointing +x shows its right side). Over each side, along (0 to 1, default
// 0.5) and across (-1 to 1, default 0, the middle):
//   left, right:   along front (0) to back (1);                  across bottom (-1) to top (1)
//   front, back:   along from the end nearer the middle (0);     across bottom (-1) to top (1)
//   top, bottom:   along the longer way: front (0) to back (1) on a body long in x; root (0) to tip (1) on a wing
//                  long in z;                                     across the other way, +1 the right (+z) or front (+x)
// "From the end nearer the object's middle": a wing's root to its tip; across the middle (a body's width), its left
// end to its right, 0.5 its middle. A mirrored part at across -0.8 has its copy at +0.8 (wheels under a body).
//
// Checking (in build order: by beat, then as written), each part (each thing written straight in an object: a part, a
// group or a kit) against the parts built before it in the same object:
//   - not buried: mostly inside another part (MOSTLY of it) is pushed out to that part's surface, square to the skin
//     nearest its middle (along its side when it sits on a part; else the shortest way), when that way is short beside the part it is in (DEEP: a window sunk
//     in the skin). Entirely inside (ALL), or deep in it, is left alone and flagged hidden: insides are often meant (an
//     engine's stages in its casing), and moving them out would show them where they are not. Inside a part you can
//     see into (glass, water, a cut-away) is meant, and never moved.
//   - touching: a part with a gap to the part it sits on is moved in to touch it; one with no on is moved onto the
//     nearest part built before it (an on that names nothing in its object is logged and left where it was written), when the gap is small (REACH of the
//     part's middle size, or NEAR of the object, at most FAR of it): wider is taken as meant and only flagged apart.
//   - bigger: a part that would cover the main part it sits on (its two longest sides each BIGGER times that part's
//     longest; MAIN) is flagged, never changed.
//   - laid (glass only): a sheet of glass (a patch: a windshield) written through an opaque part, LAY_SHARE or more of
//     it inside, is laid on that part's skin inside its own outline: each point of the sheet
//     goes along the sheet's own facing to the skin and stands a hair off it, the thin wall outward. One way for the
//     whole sheet; when more than LAY_LOST of its points would travel more than LAY_REACH of the sheet's shorter side it
//     is an inside (a lens in a barrel), and when laying would turn more than LAY_LOST of it more than LAY_BEND degrees
//     from the way it was written the part under it is a corner, not a face (a lamp's lens over a wing's corner): both
//     are left exactly as written. What a sheet is made of is read as build.mjs reads it (its material, or a group's
//     above it, else its name and colour: kinds.mjs). What laying did is kept in the store (`lays`), so a rebuild of
//     the same figure casts no ray. Every sheet of a unit is laid, against the opaque parts built before it and
//     beside it in its own group, before the unit is checked.
// Nothing travelling (an orbit, an advance, a flow, a stream of air or water), nothing placed between two points or
// linked, a spread and the sky's dressing are checked; they still count as what others touch. Every move is written down ("moved X onto Y"),
// and every result is kept by part id for the scene report (index.mjs visibleState).
import { placementScale } from './assembly.mjs'
import { Box3, Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { materialKind } from './kinds.mjs'
import { shapeAxis } from './shapes.mjs'
import { patchSheet } from './shell.mjs'

const DEG = Math.PI / 180
const SIDES = Object.freeze({ front: [1, 0, 0], back: [-1, 0, 0], top: [0, 1, 0], bottom: [0, -1, 0], right: [0, 0, 1], left: [0, 0, -1] })
// The way along runs on each side, by the axis the side faces (0 x, 1 y, 2 z): front/back runs along z, from the root,
// across bottom to top; on the left and right, front to back (x), across bottom to top; on a top or bottom, the longer
// way (placeOn).
const RUNS = { 0: 2, 2: 0 }
const MOSTLY = 0.6 // share of a part inside another that is buried
const ALL = 0.98 // … entirely inside: flagged hidden, not moved
// A part whose two longest sides are each BIGGER times the part it sits on is flagged, when that part is one of the
// object's main parts (MAIN of its length): a wheel wider than the car. A rotor on its mast, an arm by a head, are not.
// Attachment geometry and rendered placement must use the same orientation-aware scale.
const scaleComponents = node => {
  const value = placementScale(node)
  return value === undefined ? [1, 1, 1] : Array.isArray(value) ? value : [value, value, value]
}
const BIGGER = 1.25
// A way out within about 15 degrees of an axis is taken along it.
const SQUARE = Math.cos(15 * Math.PI / 180)
const MAIN = 0.3
// A gap up to REACH of the part's middle size (its second-longest side), or NEAR of the object, and never more than
// FAR of the object, is closed; wider is meant (a second ship, the far sill of a car written before the floor between
// them, land across a channel, a bird over an island).
const REACH = 0.5
const NEAR = 0.03
const FAR = 0.04
// A buried part is pushed out only when the way out is short beside the part it is in (at most DEEP of that part's size
// that way): a window sunk in a skin. Deeper is an inside (an engine's stages in its casing), left and flagged.
const DEEP = 0.25
const TOUCH = 0.01 // a gap within this share of the object (or the part) is touching
const HAIR = 0.012 // how far a placed or moved part sinks in, as a share of its own depth there
const SEE_THROUGH = new Set(['glass', 'tinted-glass', 'water', 'atmosphere', 'clouds'])
const TRAVELS = new Set(['orbit', 'advance', 'flow', 'ride', 'track'])
const SKY = new Set(['cloud', 'puff'])
// Glass laid on the skin of what it is written through (layGlass).
const GLAZING = new Set(['glass', 'tinted-glass'])
// A window laid on a face lies flush on it (placeOnto flushOn; one set into an opening is left alone): a part whose
// kind (the last word of its name) is a window or a pane of glass, or made of glass; never a part that stands out on
// purpose (a solar panel, a fin). Thin: its thinnest side at most FLUSH_THIN of its middle one. A written turn whose
// thin way is within FLUSH_TILT (cosine, 60 degrees) of the surface's normal where it lands is kept.
const FLUSH_SIDES = new Set(['front', 'back', 'left', 'right', 'top'])
const WINDOW_KINDS = new Set(['window', 'windshield', 'windscreen', 'glass', 'glazing', 'pane', 'windowpane', 'porthole', 'skylight', 'sunroof', 'moonroof'])
const NOT_FLUSH = /\b(solar|wings?|fins?|blades?|spoilers?|sails?)\b/
/** Whether a part is a window by its kind (the last word of its name, one of several as one: "Side windows"). */
const windowKind = node => {
  const words = lower(node.name || node.id).split(/[^a-z]+/).filter(Boolean)
  const last = words[words.length - 1] || ''
  const one = /(ss|sh|ch|x)es$/.test(last) ? last.slice(0, -2) : last.length > 3 && last.endsWith('s') && !/(ss|us|is)$/.test(last) ? last.slice(0, -1) : last
  return WINDOW_KINDS.has(one) || WINDOW_KINDS.has(last)
}
const isWindow = node => !NOT_FLUSH.test(lower(node.name || node.id)) && (windowKind(node) || GLAZING.has(lower(node.material)))
// On a top, glass stands up on purpose (a windshield on a hood, a rear window on a body): only a roof window is laid flat.
const ROOF_WINDOW = /\b(roof|sky|skylights?|sunroofs?|moonroofs?|overhead|ceiling)\b/
// A window written with a plain `at` (no on) whose back is a hair off a body's skin is set on it: within SNAP of its middle side, the way it faces (its thin way) within SNAP_AIM.
const SNAP = 0.25
const SNAP_AIM = Math.cos(30 * Math.PI / 180)
const FLUSH_THIN = 0.3
const FLUSH_TILT = 0.5
const LAY_GRID = 13 // a laid sheet is this many points each way (a patch may have 48)
const LAY_SHARE = 0.25 // this share of a sheet's points inside one opaque part: it is set into that part
const LAY_REACH = 0.4 // the furthest a point goes, as a share of the sheet's shorter side; further is an inside, left
const LAY_LOST = 0.1 // this share of a sheet's points with no skin within reach: an inside, the sheet left as written
const LAY_BEND = 45 // degrees a laid point's facing may turn from the written one; more, over LAY_LOST of the sheet: a corner, left
const LAY_PROUD = 0.0012 // how far off the skin a laid sheet stands, as a share of the object
const LAY_WALL = 0.0015 // a laid sheet's wall, at most, as a share of the object
// A ray that runs along no edge of a box or a grid of facets, for inside tests (odd crossings = inside).
const SKEW = new Vector3(0.5363, 0.6248, 0.5675).normalize()
const GRID = 5 // a part's inside is sampled on a GRID³ lattice

const v3 = a => new Vector3(a[0], a[1], a[2])
const round = x => Math.round(x * 1e5) / 1e5
const AXES = Object.freeze({ x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) })
const turnOf = node => new Quaternion().setFromEuler(new Euler(...(node.turn || [0, 0, 0]).map(d => d * DEG), 'XYZ'))
const letterOf = v => ['x', 'y', 'z'].find(letter => Math.abs(v.dot(AXES[letter])) > 0.999) || null

// A shape's own axis, the one it is round about (or, for an extrusion, the way its depth runs), is the shape kernel's
// (shapes.mjs shapeAxis): y for a cylinder, cone, capsule, lathe, pipe or spring; z for a torus (its hole), a gear (its
// axle) and an extrusion (its depth); x for a loft. A part written with `axis` has it that way.
// The round parts that are set on a centre line (centreOnto).
const ROUND = new Set(['cylinder', 'cone', 'capsule', 'lathe', 'torus', 'pipe', 'gear', 'spring', 'weld', 'thread', 'bolt', 'nut'])

/**
 * A node's own axis in its own frame ('x' | 'y' | 'z'), or null: a round shape's (shapeAxis); a group's, the axis its
 * parts are set round (the first `around`), else the axis of its first round part, as that part is turned.
 */
export function ownAxisOf (node) {
  if (node.shape) return shapeAxis(node)
  if (!node.group) return null
  const ring = node.group.find(child => child.around)
  if (ring) return ring.around.axis || 'y'
  for (const child of node.group) {
    const own = child.shape && shapeAxis(child)
    if (own) return letterOf(AXES[own].clone().applyQuaternion(turnOf(child)))
  }
  return null
}
const lower = s => String(s ?? '').trim().toLowerCase()
const motionsOf = node => (Array.isArray(node.move) ? node.move : node.move ? [node.move] : [])

/** A short hash of a string (FNV-1a), for keys. */
function hash (text, seed = 2166136261) {
  let h = seed >>> 0
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 }
  return h.toString(36)
}

// ——— triangles ——————————————————————————————————————————————————————————————————————————————————————————————————————

/** A ray against one triangle (tris[i…i+8]): the distance along it, or -1. Möller–Trumbore, both faces. */
function rayTriangle (t, i, ox, oy, oz, dx, dy, dz) {
  const ax = t[i]; const ay = t[i + 1]; const az = t[i + 2]
  const e1x = t[i + 3] - ax; const e1y = t[i + 4] - ay; const e1z = t[i + 5] - az
  const e2x = t[i + 6] - ax; const e2y = t[i + 7] - ay; const e2z = t[i + 8] - az
  const px = dy * e2z - dz * e2y; const py = dz * e2x - dx * e2z; const pz = dx * e2y - dy * e2x
  const det = e1x * px + e1y * py + e1z * pz
  if (det > -1e-14 && det < 1e-14) return -1
  const inv = 1 / det
  const sx = ox - ax; const sy = oy - ay; const sz = oz - az
  const u = (sx * px + sy * py + sz * pz) * inv
  if (u < 0 || u > 1) return -1
  const qx = sy * e1z - sz * e1y; const qy = sz * e1x - sx * e1z; const qz = sx * e1y - sy * e1x
  const v = (dx * qx + dy * qy + dz * qz) * inv
  if (v < 0 || u + v > 1) return -1
  const d = (e2x * qx + e2y * qy + e2z * qz) * inv
  return d > 1e-9 ? d : -1
}

/** The point of triangle tris[i…i+8] nearest (px, py, pz), into out; returns the squared distance. */
function nearestOnTriangle (t, i, px, py, pz, out) {
  const ax = t[i]; const ay = t[i + 1]; const az = t[i + 2]
  const bx = t[i + 3]; const by = t[i + 4]; const bz = t[i + 5]
  const cx = t[i + 6]; const cy = t[i + 7]; const cz = t[i + 8]
  const abx = bx - ax; const aby = by - ay; const abz = bz - az
  const acx = cx - ax; const acy = cy - ay; const acz = cz - az
  const apx = px - ax; const apy = py - ay; const apz = pz - az
  const d1 = abx * apx + aby * apy + abz * apz
  const d2 = acx * apx + acy * apy + acz * apz
  let x, y, z
  if (d1 <= 0 && d2 <= 0) { x = ax; y = ay; z = az } else {
    const bpx = px - bx; const bpy = py - by; const bpz = pz - bz
    const d3 = abx * bpx + aby * bpy + abz * bpz
    const d4 = acx * bpx + acy * bpy + acz * bpz
    if (d3 >= 0 && d4 <= d3) { x = bx; y = by; z = bz } else {
      const vc = d1 * d4 - d3 * d2
      if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); x = ax + v * abx; y = ay + v * aby; z = az + v * abz } else {
        const cpx = px - cx; const cpy = py - cy; const cpz = pz - cz
        const d5 = abx * cpx + aby * cpy + abz * cpz
        const d6 = acx * cpx + acy * cpy + acz * cpz
        if (d6 >= 0 && d5 <= d6) { x = cx; y = cy; z = cz } else {
          const vb = d5 * d2 - d1 * d6
          if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); x = ax + w * acx; y = ay + w * acy; z = az + w * acz } else {
            const va = d3 * d6 - d5 * d4
            if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
              const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); x = bx + w * (cx - bx); y = by + w * (cy - by); z = bz + w * (cz - bz)
            } else {
              const denom = 1 / (va + vb + vc); const v = vb * denom; const w = vc * denom
              x = ax + abx * v + acx * w; y = ay + aby * v + acy * w; z = az + abz * v + acz * w
            }
          }
        }
      }
    }
  }
  out[0] = x; out[1] = y; out[2] = z
  return (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2
}

/** A geometry's triangles, its surface points and its inside points, in its own space (kept with the geometry). */
function shapeData (geometry) {
  if (geometry.userData.settle) return geometry.userData.settle
  const pos = geometry.attributes.position
  const index = geometry.index
  const count = index ? index.count : pos.count
  const tris = new Float32Array(count * 3)
  for (let k = 0; k < count; k++) { const v = index ? index.getX(k) : k; tris[k * 3] = pos.getX(v); tris[k * 3 + 1] = pos.getY(v); tris[k * 3 + 2] = pos.getZ(v) }
  const box = new Box3()
  for (let k = 0; k < tris.length; k += 3) box.expandByPoint(new Vector3(tris[k], tris[k + 1], tris[k + 2]))
  // The surface: its corners (each place once, at most 96) and the middles of its facets (at most 64).
  const seen = new Set()
  const corners = []
  for (let k = 0; k < tris.length; k += 3) {
    const key = `${round(tris[k])},${round(tris[k + 1])},${round(tris[k + 2])}`
    if (!seen.has(key)) { seen.add(key); corners.push(tris[k], tris[k + 1], tris[k + 2]) }
  }
  const surface = []
  const cornerCount = corners.length / 3
  const cornerStep = Math.max(1, Math.ceil(cornerCount / 96))
  for (let k = 0; k < cornerCount; k += cornerStep) surface.push(corners[k * 3], corners[k * 3 + 1], corners[k * 3 + 2])
  const triCount = tris.length / 9
  const triStep = Math.max(1, Math.ceil(triCount / 64))
  for (let k = 0; k < triCount; k += triStep) {
    const i = k * 9
    surface.push((tris[i] + tris[i + 3] + tris[i + 6]) / 3, (tris[i + 1] + tris[i + 4] + tris[i + 7]) / 3, (tris[i + 2] + tris[i + 5] + tris[i + 8]) / 3)
  }
  // The inside: a lattice over its box, the points inside it kept (a thin or hollow shape keeps few).
  const inside = []
  const size = box.getSize(new Vector3())
  for (let a = 0; a < GRID; a++) {
    for (let b = 0; b < GRID; b++) {
      for (let c = 0; c < GRID; c++) {
        const x = box.min.x + size.x * (a + 0.5) / GRID; const y = box.min.y + size.y * (b + 0.5) / GRID; const z = box.min.z + size.z * (c + 0.5) / GRID
        if (crossings(tris, x, y, z) % 2 === 1) inside.push(x, y, z)
      }
    }
  }
  // None (a thin ring, a hollow tube): its surface stands in, not its box's middle (a ring's hole, round a body, would
  // read as buried in it).
  if (!inside.length) inside.push(...surface)
  if (!inside.length) { const c = box.getCenter(new Vector3()); inside.push(c.x, c.y, c.z) }
  const data = { tris, box, surface: new Float32Array(surface), inside: new Float32Array(inside) }
  geometry.userData.settle = data
  return data
}

function crossings (tris, x, y, z) {
  let n = 0
  for (let i = 0; i < tris.length; i += 9) if (rayTriangle(tris, i, x, y, z, SKEW.x, SKEW.y, SKEW.z) > 0) n++
  return n
}

const transformed = (points, m) => {
  const out = new Float32Array(points.length)
  const p = new Vector3()
  for (let k = 0; k < points.length; k += 3) {
    p.set(points[k], points[k + 1], points[k + 2]).applyMatrix4(m)
    out[k] = p.x; out[k + 1] = p.y; out[k + 2] = p.z
  }
  return out
}

// ——— solids: a part (or a group's parts) as triangles in its object's space ————————————————————————————————————————

/** One shape placed: its triangles, box and sample points in the space of `matrix`. Kept in `store` by shape and place. */
function placedShape (geometry, matrix, store) {
  const key = `${geometry.uuid}|${Array.from(matrix.elements, round).join(',')}`
  let member = store?.get(key)
  if (member) return member
  const data = shapeData(geometry)
  const tris = transformed(data.tris, matrix)
  const box = new Box3()
  for (let k = 0; k < tris.length; k += 3) box.expandByPoint(new Vector3(tris[k], tris[k + 1], tris[k + 2]))
  member = { key, tris, box, surface: transformed(data.surface, matrix), inside: transformed(data.inside, matrix) }
  if (store) { if (store.size > 800) store.clear(); store.set(key, member) }
  return member
}

function solidOf (members) {
  const box = new Box3()
  for (const m of members) box.union(m.box)
  const size = box.isEmpty() ? new Vector3() : box.getSize(new Vector3())
  return { members, box, length: Math.max(size.x, size.y, size.z), volume: size.x * size.y * size.z }
}

function insideSolid (solid, x, y, z) {
  for (const m of solid.members) {
    const b = m.box
    if (x < b.min.x || x > b.max.x || y < b.min.y || y > b.max.y || z < b.min.z || z > b.max.z) continue
    if (crossings(m.tris, x, y, z) % 2 === 1) return true
  }
  return false
}

/** The nearest hit of a ray on a solid, or -1. `normal` (a Vector3), when given, takes the hit facet's normal, facing the ray. */
function firstHit (solid, o, d, normal = null) {
  let best = -1
  let tris = null
  let at = 0
  for (const m of solid.members) {
    const t = m.tris
    for (let i = 0; i < t.length; i += 9) {
      const hit = rayTriangle(t, i, o.x, o.y, o.z, d.x, d.y, d.z)
      if (hit > 0 && (best < 0 || hit < best)) { best = hit; tris = t; at = i }
    }
  }
  if (normal && tris) {
    const e1 = new Vector3(tris[at + 3] - tris[at], tris[at + 4] - tris[at + 1], tris[at + 5] - tris[at + 2])
    const e2 = new Vector3(tris[at + 6] - tris[at], tris[at + 7] - tris[at + 1], tris[at + 8] - tris[at + 2])
    normal.crossVectors(e1, e2).normalize()
    if (normal.dot(d) > 0) normal.negate()
  }
  return best
}

/** The share of P's inside that is inside Q. */
function shareInside (P, Q) {
  let all = 0
  let within = 0
  for (const m of P.members) {
    const p = m.inside
    for (let k = 0; k < p.length; k += 3) { all++; if (insideSolid(Q, p[k], p[k + 1], p[k + 2])) within++ }
  }
  return all ? within / all : 0
}

const boxGap = (a, b) => Math.hypot(Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x), Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y), Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z))
const pointBoxGap = (b, x, y, z) => Math.hypot(Math.max(0, b.min.x - x, x - b.max.x), Math.max(0, b.min.y - y, y - b.max.y), Math.max(0, b.min.z - z, z - b.max.z))

/**
 * The gap between two solids: 0 when they overlap; otherwise the nearest pair of points (from on P, to on Q) by P's
 * surface points against Q's facets and the other way round. Beyond `cap` (by their boxes) only the boxes' gap.
 */
function gapBetween (P, Q, cap = Infinity) {
  const far = boxGap(P.box, Q.box)
  if (far > cap) return { distance: far, from: null, to: null }
  for (const m of P.members) for (let k = 0; k < m.inside.length; k += 3) if (insideSolid(Q, m.inside[k], m.inside[k + 1], m.inside[k + 2])) return { distance: 0, from: null, to: null }
  for (const m of Q.members) for (let k = 0; k < m.inside.length; k += 3) if (insideSolid(P, m.inside[k], m.inside[k + 1], m.inside[k + 2])) return { distance: 0, from: null, to: null }
  let best = Infinity
  let from = null
  let to = null
  const spot = [0, 0, 0]
  const sweep = (A, B, flip) => {
    for (const ma of A.members) {
      const p = ma.surface
      for (let k = 0; k < p.length; k += 3) {
        const x = p[k]; const y = p[k + 1]; const z = p[k + 2]
        if (pointBoxGap(B.box, x, y, z) >= best) continue
        for (const mb of B.members) {
          if (pointBoxGap(mb.box, x, y, z) >= best) continue
          const t = mb.tris
          for (let i = 0; i < t.length; i += 9) {
            const d = Math.sqrt(nearestOnTriangle(t, i, x, y, z, spot))
            if (d < best) {
              best = d
              const here = new Vector3(x, y, z); const there = new Vector3(spot[0], spot[1], spot[2])
              if (flip) { from = there; to = here } else { from = here; to = there }
            }
          }
        }
      }
    }
  }
  sweep(P, Q, false)
  sweep(Q, P, true)
  return { distance: best, from, to }
}

// ——— the walk ————————————————————————————————————————————————————————————————————————————————————————————————————————

// Where each part placed on another touches it: the middle of its face on the surface, in its own shape's space
// (before its scale and turn). The centre stage grows a piece from there (build.mjs) and the stage pen taps it there.
const contacts = new WeakMap()
/** A placed part's contact point [x, y, z] in its own shape's space, or null (not placed on a part). */
export const contactOf = node => contacts.get(node)?.at || (node?.frozen && node.grow?.at) || null
/** Which way, in its own shape's space, a placed part faces away from what it sits on ([x, y, z]), or null. */
export const facingOf = node => contacts.get(node)?.out || (node?.frozen && node.grow?.out) || null

/**
 * Places the parts written on others and checks each object's parts. `parts`: the figure's top-level list (objects
 * are groups marked `object`). `geometryOf(node)`: the geometry build.mjs makes for a part (null for a linked rod);
 * `localMatrix(node, siblings)`: its first copy's matrix in its parent's space. `store`: a Map kept between builds
 * (the caches): placed shapes and each part's check, so a step re-checks only what it brought.
 * → { parts (the list to build: what moved is a copy), checks: Map id → { moved?, pushed?, bigger?, hidden?, apart?,
 *     by? }, log: ["moved Tail fin onto Fuselage", …] }
 */

export function * settlePartsSteps (parts, { geometryOf, localMatrix, store = null, fix = true, supports = [] } = {}) {
  const shapes = store ? (store.shapes ??= new Map()) : null
  const memo = store ? (store.checks ??= new Map()) : null
  const places = store ? (store.places ??= new Map()) : null // where each placed part went, by it, its frame and its target
  const lays = store ? (store.lays ??= new Map()) : null // what laying did to each sheet of glass, by it, its frame and the parts round it
  const checks = new Map()
  const log = []
  const wants = list => list.some(node => node.on !== undefined || (node.group && wants(node.group)))
  const out = []
  for (const node of parts) {
    // Frozen objects were already placed and checked when saved.
    if (!node.board && node.object && node.group?.length && !node.frozen && !node.cutThrough) out.push(yield * settleSpace(clone(node), true))
    else out.push(node)
  }
  // Loose parts (a figure with no objects) are placed on each other too, but not checked: they are one thing.
  const loose = out.filter(node => !node.object && !node.board)
  if (loose.length && wants(loose)) {
    // Already placed, fixed supports participate in lookups only.
    const holder = { group: [...supports, ...loose.map(clone)] }
    yield * settleSpace(holder, false)
    let k = supports.length
    return { parts: out.map(node => (!node.object && !node.board ? holder.group[k++] : node)), checks, log }
  }
  return { parts: out, checks, log }

  function * settleSpace (top, checking) {
    const parentOf = new Map()
    const all = []
    const index = (list, parent) => { for (const node of list) { parentOf.set(node, parent); all.push(node); if (node.group) index(node.group, node) } }
    index(top.group, top)
    const idOf = node => lower(node.id || node.name)
    // What an `on` names (a follow-up's "on": "trailer-hitch-coupling" must find the part built as
    // "Trailer hitch coupling", never just the nearest part): its exact id, then its exact name, then the same words as
    // an id or name ("Trailer body" for "trailer-body"; the first, as before), then one clear alias: the only part whose
    // id or name ends in those words ("hitch-coupling" for "trailer-hitch-coupling") or reads the same with the breaks
    // elsewhere. Nothing else: an `on` that names none of them is logged and the part kept where the builder wrote it.
    const slugOf = text => lower(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    const ids = new Map()
    for (const node of all) {
      const id = lower(node.id)
      if (id && !ids.has(id)) ids.set(id, node)
    }
    const find = (name, self) => {
      const want = lower(name)
      if (!want) return null
      const exact = ids.get(want)
      if (exact && exact !== self) return exact
      const others = all.filter(node => node !== self)
      const first = test => others.find(test) || null
      const slug = slugOf(want)
      const hit = first(node => lower(node.id) === want) || first(node => lower(node.name) === want) ||
        (slug ? first(node => lower(node.id) === slug) || first(node => slugOf(node.name) === slug) : null)
      if (hit || !slug) return hit
      const only = test => { const found = others.filter(test); return found.length === 1 ? found[0] : null }
      const flat = slug.replace(/-/g, '')
      return only(node => [node.id, node.name].some(text => text != null && slugOf(text).replace(/-/g, '') === flat)) ||
        only(node => [node.id, node.name].some(text => text != null && slugOf(text).endsWith(`-${slug}`)))
    }
    const siblingsOf = node => (parentOf.get(node)?.group || [])
    const frameOf = node => {
      const parent = parentOf.get(node)
      if (!parent || parent === top) return new Matrix4()
      return frameOf(parent).multiply(localMatrix(parent, siblingsOf(parent)))
    }
    const worldOf = node => frameOf(node).multiply(localMatrix(node, siblingsOf(node)))
    const solid = node => {
      const members = []
      const add = (n, frame) => {
        if (n.link) return
        const m = frame.clone().multiply(localMatrix(n, siblingsOf(n)))
        if (n.group) { for (const child of n.group) add(child, m); return }
        const geometry = geometryOf(n)
        if (geometry) members.push(placedShape(geometry, m, shapes))
      }
      add(node, frameOf(node))
      return solidOf(members)
    }
    const within = (node, other) => { for (let n = other; n && n !== top; n = parentOf.get(n)) if (n === node) return true; return false }

    // Placing: each part written on another, the one it sits on first.
    // Same pre-order as the index, visiting just this unit or attachment target.
    function * placeTree (node) {
      yield * place(node)
      if (node.group) for (const child of node.group) yield * placeTree(child)
    }
    const placed = new Set(supports)
    const busy = new Set()
    function * place (node) {
      if (placed.has(node) || node.on === undefined) return
      if (busy.has(node)) return // sits on something that sits on it: left as written
      yield
      busy.add(node)
      const target = find(node.on, node)
      if (!target || within(node, target) || within(target, node)) {
        log.push(`${node.name || node.id}: on "${node.on}" is not a part of its object; placed as written`)
        if (checking) note(node, { unknown: true })
      } else {
        yield * placeTree(target)
        placeOn(node, target)
      }
      busy.delete(node)
      placed.add(node)
    }
    const onSurface = new WeakSet() // the parts placed on what they hang on, this build
    const placeOn = (node, target) => {
      const T = solid(target)
      if (!T.members.length) return
      const key = places && hash(`${JSON.stringify(node)}|${Array.from(frameOf(node).elements, round)}|${T.members.map(m => m.key).join(';')}`)
      const known = places?.get(key)
      if (known) {
        node.at = [...known.at]
        if (known.turn) node.turn = [...known.turn]
        if (known.scale) node.scale = [...known.scale]
        if (known.ring) { node.radius = known.ring.radius; node.tube = known.ring.tube }
        if (known.row) node.repeat = { ...node.repeat, row: known.row }
        if (known.widen) node.repeat = { ...node.repeat, widen: known.widen }
        if (known.contact) contacts.set(node, known.contact)
        if (known.said) said(node, known.said)
        onSurface.add(node)
        return
      }
      const written = JSON.stringify(node.turn || null)
      const writtenScale = JSON.stringify(node.scale ?? null)
      const centred = centreOnto(node, T, target)
      if (!centred) placeOnto(node, T, target)
      if (!node.at) return
      const row = centred ? centred.row : alongRow(node, T, target)
      if (row) node.repeat = { ...node.repeat, row }
      if (centred?.widen) node.repeat = { ...node.repeat, widen: centred.widen }
      onSurface.add(node)
      if (centred?.said) said(node, centred.said)
      if (places) {
        if (places.size > 2000) places.clear()
        places.set(key, {
          at: [...node.at], row, contact: contacts.get(node) || null,
          turn: JSON.stringify(node.turn || null) !== written ? [...node.turn] : null,
          scale: JSON.stringify(node.scale ?? null) !== writtenScale && Array.isArray(node.scale) ? [...node.scale] : null,
          ring: centred?.ring || null, widen: centred?.widen || null, said: centred?.said || null
        })
      }
    }
    // What centring did to a part, for the scene report (by its id) and the log.
    const said = (node, what) => {
      const name = node.name || node.id || 'a part'
      if (what.turned) { if (checking) note(node, { turned: what.target }); log.push(`${name}: turned to lie along the centre line of ${what.target}`) }
      if (what.ring) { if (checking) note(node, { centred: what.target }); log.push(`${name}: set round ${what.target} (radius ${what.ring})`) }
    }
    /**
     * The centre line a part is set on, so that the rings and shafts of a long object (a jet engine) stand in one
     * straight line: the axis of the part it is written on, when that part has one (a casing, a nozzle, a hub:
     * shapeAxis), else the object's own (`axis` on the object), through the middle of that part, in the object's frame.
     * → { dir, k, origin } or null.
     */
    const lineThrough = target => {
      const q = new Quaternion()
      worldOf(target).decompose(new Vector3(), q, new Vector3())
      const own = ownAxisOf(target)
      const letter = (own && letterOf(AXES[own].clone().applyQuaternion(q))) || top.object?.axis || null
      return letter ? { k: 'xyz'.indexOf(letter) } : null
    }
    /**
     * A round part (cylinder, cone, capsule, lathe, torus) on a part with a centre line: on that line and facing along
     * it, when it is written at an end of the line (side front or back of a line along x, top or bottom of one along y,
     * right or left along z), `inside` the part or `around` it, or it is a ring whose hole already runs along the line
     * (a seam written on the top of a casing). A part turned some other way is turned to lie along the line (noted by
     * its id); a cone set at an end that way points away from what it sits on. At an end it touches the skin where the
     * line comes out; inside or around, it stands at `along` (0 the line's front end, 1 its back end; default the
     * middle), `repeat: { count, to }` setting its copies along the line. A ring around a body is concentric with it:
     * one whose radius is within 15% of the body's there (or that cuts its skin) hugs the skin at each copy, one well
     * inside or outside keeps its own; a ring at an end that size is the rim's. → { turned, ring, row, said } or null
     * (left to placeOnto: not a round part, no line, or written off the line on purpose with across or along).
     */
    const centreOnto = (node, T, target) => {
      let mode = node.side === 'inside' || node.side === 'around' ? node.side : null
      // Any part can be set inside or around another (on its line, not turned); only a round one is found a line.
      if ((!ROUND.has(node.shape) && !mode) || node.link || node.between || T.box.isEmpty()) return null
      const size = T.box.getSize(new Vector3())
      // With no line of its own (a box), inside and around stand on the target's longest way through its middle.
      const line = lineThrough(target) || (mode ? { k: size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2 } : null)
      if (!line) return null
      const k = line.k
      const dir = AXES['xyz'[k]]
      const origin = T.box.getCenter(new Vector3())
      const frame = frameOf(node)
      const frameTurn = new Quaternion()
      frame.decompose(new Vector3(), frameTurn, new Vector3())
      const ownLetter = ROUND.has(node.shape) ? shapeAxis(node) : null
      const ownIndex = ownLetter ? 'xyz'.indexOf(ownLetter) : k
      const ownWay = ownLetter ? AXES[ownLetter].clone().applyQuaternion(turnOf(node)).applyQuaternion(frameTurn) : dir
      const parallel = Math.abs(ownWay.dot(dir)) > 0.999
      // Turned on purpose to lie square across the line (a wheel's axle across its leg, an axle across a strut): its turn
      // is kept and it is only centred on the line (the airliner's nose wheels).
      const across = Boolean(ownLetter) && (node.turn || []).some(angle => angle > 1e-6 || angle < -1e-6) && Math.abs(ownWay.dot(dir)) < 1e-3
      const n = mode ? null : v3(SIDES[node.side] || SIDES.top)
      if (!mode) {
        if (Math.abs(n.dot(dir)) > 0.999) {
          // Written off the line on purpose (across, or along on that face), or a row on an end: left to placeOnto.
          if ((node.across ?? 0) !== 0 || (node.along !== undefined && Math.abs(node.along - 0.5) > 1e-9) || node.repeat?.to !== undefined) return null
          mode = 'end'
        } else if (node.shape === 'torus' && parallel) mode = 'around'
        else return null
      }
      const lo = T.box.min.getComponent(k)
      const hi = T.box.max.getComponent(k)
      const end = mode === 'end' ? (n.getComponent(k) > 0 ? 0 : 1) : null
      const station = u => hi - u * (hi - lo) // 0 the line's + end (the front of a body along x), 1 its other end
      // How far the skin is from the line at a station: rays in from four sides (0 when they all miss).
      const skinAt = at => {
        const reach = T.length + 1
        let skin = 0
        for (const a of [0, 1, 2].filter(a => a !== k)) {
          for (const sign of [1, -1]) {
            const out = new Vector3().setComponent(a, sign)
            const hit = firstHit(T, origin.clone().setComponent(k, at).addScaledVector(out, reach), out.clone().negate())
            if (hit > 0) skin = Math.max(skin, reach - hit)
          }
        }
        return skin
      }
      // A ring at an end the size of the rim there goes round the rim (an intake lip), not flat on the end.
      const near = (radius, tube, skin) => skin > 0 && (Math.abs(radius - skin) <= 0.15 * skin || (radius - tube < skin && radius + tube > skin))
      if (mode === 'end' && node.shape === 'torus' && parallel) {
        const rim = station(end === 0 ? 0.01 : 0.99)
        if (near(node.radius, node.tube ?? node.radius * 0.25, skinAt(rim))) mode = 'rim'
      }
      // Its own axis along the line; one already along it keeps the way it points.
      let turned = false
      if (!parallel && !across) {
        const sign = mode === 'end' && node.shape === 'cone' ? Math.sign(n.dot(dir)) : 1
        const wanted = new Quaternion().setFromUnitVectors(AXES[ownLetter], dir.clone().multiplyScalar(sign))
        const e = new Euler().setFromQuaternion(frameTurn.clone().invert().multiply(wanted), 'XYZ')
        node.turn = [e.x, e.y, e.z].map(r => Math.round(r / DEG * 1000) / 1000 + 0)
        turned = true
      }
      const from = node.along ?? 0.5
      const stations = mode === 'rim' ? [station(end === 0 ? 0.01 : 0.99)]
        : mode !== 'end' && node.repeat?.to !== undefined && node.repeat.count > 1
          ? Array.from({ length: node.repeat.count }, (_, i) => station(from + (node.repeat.to - from) * i / (node.repeat.count - 1)))
          : [station(from)]
      // A ring round a body: concentric, hugging the skin at each copy when its radius is near the body's there.
      let ring = null
      let widen = null
      if (node.shape === 'torus' && (mode === 'around' || mode === 'rim')) {
        const tube = node.tube ?? node.radius * 0.25
        const skins = stations.map(skinAt)
        if (near(node.radius, tube, Math.max(...skins))) {
          const radii = skins.map(skin => skin > 0 ? skin + tube * 0.5 : node.radius)
          node.radius = round(radii[0])
          node.tube = round(tube)
          ring = { radius: node.radius, tube: node.tube }
          if (radii.some(r => Math.abs(r - radii[0]) > 1e-4)) widen = radii.map(r => round(r / radii[0]))
        }
      }
      const own = boxOf(node)
      if (!own) return null
      // Its own way that lies along the line now (its own axis, unless it was kept across).
      const placedTurn = turnOf(node).premultiply(frameTurn)
      const lineIndex = across ? [0, 1, 2].reduce((best, a) => Math.abs(AXES['xyz'[a]].clone().applyQuaternion(placedTurn).dot(dir)) > Math.abs(AXES['xyz'[best]].clone().applyQuaternion(placedTurn).dot(dir)) ? a : best, 0) : ownIndex
      const half = (own.max.getComponent(lineIndex) - own.min.getComponent(lineIndex)) / 2
      // Where its middle goes, in the object's frame.
      const middle = origin.clone().setComponent(k, stations[0])
      let contact = null
      if (mode === 'end') {
        const sideOut = n.getComponent(k)
        const reach = T.length + 1
        const outside = origin.clone().setComponent(k, (sideOut > 0 ? hi : lo) + sideOut * reach)
        const hit = firstHit(T, outside, n.clone().negate())
        const face = sideOut > 0 ? hi : lo
        // Where the line comes out of the skin; an open end (or a hit deep inside) is the end of its box.
        let skin = hit > 0 ? outside.getComponent(k) - sideOut * hit : face
        if (Math.abs(skin - face) > 0.1 * (hi - lo)) skin = face
        const sink = Math.min(2 * half * HAIR, T.length * 0.004)
        middle.setComponent(k, skin + sideOut * (half - sink))
        // The end of it that touches the skin, in its own shape's space: the piece grows from there.
        const inward = AXES['xyz'[lineIndex]].clone().applyQuaternion(placedTurn).dot(n) < 0
        const touch = own.getCenter(new Vector3())
        touch.setComponent(lineIndex, inward ? own.max.getComponent(lineIndex) : own.min.getComponent(lineIndex))
        const stretch = scaleComponents(node)
        const out = [0, 0, 0]
        out[lineIndex] = inward ? -1 : 1
        contact = { at: touch.toArray().map((value, axis) => round(value / (stretch[axis] || 1))), out }
      }
      const inverse = frame.clone().invert()
      const centreOwn = own.getCenter(new Vector3()).applyQuaternion(turnOf(node))
      const at = middle.clone().applyMatrix4(inverse).sub(centreOwn)
      node.at = [round(at.x), round(at.y), round(at.z)]
      if (contact) contacts.set(node, contact)
      else contacts.delete(node)
      // The copies along the line, as offsets in its parent's space from the first (and how much wider each ring is).
      const first = middle.clone().applyMatrix4(inverse)
      const row = stations.length > 1 ? stations.map(at => origin.clone().setComponent(k, at).applyMatrix4(inverse).sub(first).toArray().map(round)) : null
      const lineHere = letterOf(dir.clone().transformDirection(inverse))
      const said = turned || ring ? { turned, ring: ring?.radius ?? null, target: idOf(target) || target.name || 'the part it is on' } : null
      return { turned, ring, row, widen: widen && lineHere ? { axis: lineHere, by: widen } : null, said }
    }
    const alongRow = (node, T, target = null) => {
      const { count, to } = node.repeat || {}
      if (to === undefined || !(count > 1)) return null
      const from = node.along ?? 0.5
      const first = v3(node.at)
      return Array.from({ length: count }, (_, k) => {
        if (k === 0) return [0, 0, 0]
        const copy = { ...node, along: from + (to - from) * k / (count - 1) }
        parentOf.set(copy, parentOf.get(node))
        delete copy.at
        placeOnto(copy, T, target)
        return (copy.at ? v3(copy.at).sub(first) : new Vector3()).toArray().map(round)
      })
    }
    const eulerOf = q => { const e = new Euler().setFromQuaternion(q, 'XYZ'); return [e.x, e.y, e.z].map(r => round(r / DEG)) }
    const sizeOf = box => box.getSize(new Vector3()).toArray()
    /**
     * An unturned strip attached to the front/back edge of a horizontal plate follows that edge. Explicit rotations
     * belong to the author: a yaw must never become a hinge angle. The same default works for strips drawn along x
     * or z, including swept edges. A wall and an unattached part keep their authored orientation.
     * → its new turn (degrees, its parent's frame) or null.
     */
    const alongEdge = (node, T, n, own, frameTurn) => {
      if (node.turn !== undefined || node.axis !== undefined) return null
      const tSize = sizeOf(T.box)
      const order = [0, 1, 2].sort((a, b) => tSize[a] - tSize[b])
      const thin = order[0]
      const k = n.x ? 0 : n.y ? 1 : 2
      if (k !== 0 || thin !== 1 || tSize[thin] >= 0.2 * tSize[order[1]]) return null
      const mine = sizeOf(own)
      const by = [0, 1, 2].sort((a, b) => mine[b] - mine[a])
      const [iL, iM, iT] = by
      if (mine[iL] < 2.5 * mine[iM]) return null
      // The edge's way at that point: where it is met a little to either side.
      const u = node.along ?? 0.5
      const w = node.across ?? 0
      const a = touchAt(T, n, Math.max(0, u - 0.04), w).contact
      const b = touchAt(T, n, Math.min(1, u + 0.04), w).contact
      if (!a || !b || a.distanceTo(b) < 1e-6) return null
      const plate = new Vector3().setComponent(thin, 1)
      const edge = b.clone().sub(a)
      edge.addScaledVector(plate, -edge.dot(plate))
      if (edge.lengthSq() < 1e-10) return null
      edge.normalize()
      const written = turnOf(node).premultiply(frameTurn)
      const thinWay = new Vector3().setComponent(iT, 1).applyQuaternion(written)
      if (Math.abs(thinWay.dot(plate)) < 0.9) return null
      const outward = n.clone().addScaledVector(edge, -n.dot(edge)).addScaledVector(plate, -n.dot(plate))
      if (outward.lengthSq() < 1e-10) return null
      outward.normalize()
      const up = plate.clone().multiplyScalar(plate.y < 0 ? -1 : 1)
      const columns = []
      columns[iL] = edge.clone(); columns[iM] = outward; columns[iT] = up
      const basis = new Matrix4().makeBasis(columns[0], columns[1], columns[2])
      if (basis.determinant() < 0) { columns[iL].negate(); basis.makeBasis(columns[0], columns[1], columns[2]) }
      const laid = new Quaternion().setFromRotationMatrix(basis)
      return eulerOf(laid.premultiply(frameTurn.clone().invert()))
    }
    /**
     * A plate drawn from its root (an extruded outline wider at one end of the way it stands out: a wing, a fin, a tail
     * plane) turned so its narrow end would meet the surface: turned half round about the object's long way (x; y for a
     * part on the front or back), so the root meets it and fore and aft stay as written. → its new turn or null.
     */
    const rootOut = (node, n, own, frameTurn, normalHere) => {
      if (node.shape !== 'extrude') return null
      const geometry = geometryOf(node)
      const position = geometry?.attributes?.position
      if (!position) return null
      const turn = turnOf(node)
      const toward = normalHere.clone().negate()
      // The own way that, turned, runs out from the surface; not its thin way (a flush plate is left alone).
      let a = 0
      let best = -1
      for (const c of [0, 1, 2]) {
        const d = Math.abs(new Vector3().setComponent(c, 1).applyQuaternion(turn).dot(toward))
        if (d > best) { best = d; a = c }
      }
      const mine = sizeOf(own)
      if (best < 0.8 || mine[a] < 0.5 * Math.max(...mine.filter((_, c) => c !== a))) return null
      // Its width at each end of that way (the widest of the other two, thin way aside).
      const lo = own.min.getComponent(a); const hi = own.max.getComponent(a); const reach = (hi - lo) * 0.08
      const others = [0, 1, 2].filter(c => c !== a)
      const wide = others.reduce((x, y) => (mine[x] >= mine[y] ? x : y))
      const s = scaleComponents(node)
      const ends = { lo: [Infinity, -Infinity], hi: [Infinity, -Infinity] }
      const p = new Vector3()
      const stretch = v3(s)
      for (let vertex = position.count - 1; vertex >= 0; vertex--) {
        p.fromBufferAttribute(position, vertex).multiply(stretch)
        const at = p.getComponent(a)
        const end = at <= lo + reach ? ends.lo : at >= hi - reach ? ends.hi : null
        if (!end) continue
        end[0] = Math.min(end[0], p.getComponent(wide)); end[1] = Math.max(end[1], p.getComponent(wide))
      }
      const widthLo = ends.lo[1] - ends.lo[0]; const widthHi = ends.hi[1] - ends.hi[0]
      if (!(widthLo > 0) || !(widthHi > 0) || Math.max(widthLo, widthHi) < 1.5 * Math.min(widthLo, widthHi)) return null
      const rootSign = widthLo > widthHi ? -1 : 1
      const facesBody = new Vector3().setComponent(a, rootSign).applyQuaternion(turn).dot(toward) > 0
      if (facesBody) return null
      const k = n.x ? 0 : n.y ? 1 : 2
      const about = new Vector3().setComponent(k === 0 ? 1 : 0, 1).applyQuaternion(frameTurn.clone().invert())
      return eulerOf(new Quaternion().setFromAxisAngle(about, Math.PI).multiply(turn))
    }
    /**
     * A part's vector scale written again for a new turn so it keeps the same size along its own axes: a quarter turn
     * reads a vector scale in its parent's axes (assembly.mjs placementScale), any other turn in its own.
     */
    const scaleUnder = (node, turn) => {
      const own = scaleComponents(node)
      const next = { ...node, turn }
      if (placementScale(next) === next.scale) return own
      const q = turnOf(next)
      const out = [1, 1, 1]
      for (const k of [0, 1, 2]) {
        const way = new Vector3().setComponent(k, 1).applyQuaternion(q).toArray().map(Math.abs)
        out[way.indexOf(Math.max(...way))] = own[k]
      }
      return out
    }
    /**
     * A window laid on a face (isWindow) put on a side or the top with its thin way along the surface, so it would stand
     * out like a fin (easily written, when front +x and right +z are mixed up): turned the least way that lays its thin way along the normal of the surface where its ray hit (a
     * rounded RV or a fuselage: the skin there, not the side's straight axis; Blender's face snap and three's decals do
     * the same). `skin`: that normal in its parent's frame, or null when the ray at its very spot went through (an
     * opening: a window set into it is never turned). A turn that already has it flush, or tilted under FLUSH_TILT (a
     * raked windshield), is meant and kept; anything not thin, and anything not a window, is never touched.
     * → its new turn (degrees, its parent's frame) or null.
     */
    const flushOn = (node, own, skin) => {
      if (!skin || !FLUSH_SIDES.has(node.side) || node.axis !== undefined || node.link || node.between) return null
      if (!isWindow(node) || (node.side === 'top' && !ROOF_WINDOW.test(lower(node.name || node.id)))) return null
      const normalHere = skin
      const size = sizeOf(own)
      const by = [0, 1, 2].sort((a, b) => size[a] - size[b])
      if (!(size[by[0]] <= FLUSH_THIN * size[by[1]])) return null
      const turn = turnOf(node)
      const thinWay = new Vector3().setComponent(by[0], 1).applyQuaternion(turn)
      const dot = thinWay.dot(normalHere)
      if (Math.abs(dot) >= FLUSH_TILT) return null
      const to = normalHere.clone().multiplyScalar(dot < 0 ? -1 : 1)
      return eulerOf(new Quaternion().setFromUnitVectors(thinWay, to).multiply(turn))
    }
    /**
     * Where a ray in along side `n` meets the solid T at along `u`, across `w` (the table at the top of this file).
     * → { contact, k, outside, down }; contact is null when the ray misses everywhere near that point.
     */
    const touchAt = (T, n, u, w) => {
      const k = n.x ? 0 : n.y ? 1 : 2
      const size = T.box.getSize(new Vector3())
      // Which way along runs over the face (across runs the other): fixed for the sides (RUNS), the longer way on a top
      // or bottom (front to back on a body, root to tip on a wing; front to back when even).
      const runs = RUNS[k] ?? (size.x >= size.z ? 0 : 2)
      const other = [0, 1, 2].find(a => a !== k && a !== runs)
      const lo = T.box.min.getComponent(runs); const hi = T.box.max.getComponent(runs)
      let at
      if (runs === 0) at = hi - u * (hi - lo) // front (+x) to back
      else {
        // From the end nearer the object's middle (a wing's root; on a part across the middle, its lower end) to the other.
        const root = lo <= 0 && hi >= 0 ? lo : Math.abs(lo) <= Math.abs(hi) ? lo : hi
        const tip = root === lo ? hi : lo
        at = root + u * (tip - root)
      }
      // A hair inside the box's edges, so a ray at an end (along 0, across 1) lands on the face, not past its rim.
      const inside = (axis, value) => {
        const a = T.box.min.getComponent(axis); const b = T.box.max.getComponent(axis); const e = (b - a) * 0.002
        return Math.min(b - e, Math.max(a + e, value))
      }
      const point = new Vector3()
      point.setComponent(runs, inside(runs, at))
      const span = T.box.max.getComponent(other) - T.box.min.getComponent(other)
      point.setComponent(other, inside(other, (T.box.min.getComponent(other) + T.box.max.getComponent(other)) / 2 + w * span / 2))
      const pad = T.length + 1
      const outside = (n.getComponent(k) > 0 ? T.box.max.getComponent(k) : T.box.min.getComponent(k)) + n.getComponent(k) * pad
      const down = n.clone().negate()
      // Onto the surface at that point; if it misses (a ring's hole, a rounded corner), a little nearer the middle each time.
      const middle = T.box.getCenter(new Vector3())
      for (const share of [0, 0.02, 0.05, 0.1, 0.25, 0.5, 1]) {
        const p = point.clone().lerp(middle, share)
        p.setComponent(k, outside)
        const face = new Vector3()
        const hit = firstHit(T, p, down, face)
        // `normal`: the surface's own facing where it hit (out, toward the ray); `exact`: hit at the very spot asked.
        if (hit > 0) return { contact: p.addScaledVector(down, hit), k, outside, down, point, normal: face, exact: share === 0 }
      }
      return { contact: null, k, outside, down, point }
    }
    const placeOnto = (node, T, target = null) => {
      let n = v3(SIDES[node.side] || SIDES.top)
      // The end of a part that meets what that part hangs on is taken (a wing's root, in the body): a part written there
      // goes on the free end (a wingtip written on the wing's side toward the fuselage goes on its tip).
      const holder = target && target.on !== undefined ? find(target.on, target) : null
      if (holder) {
        const H = solid(holder)
        const k = n.x ? 0 : n.y ? 1 : 2
        const toward = H.box.isEmpty() ? 0 : (H.box.getCenter(new Vector3()).getComponent(k) - T.box.getCenter(new Vector3()).getComponent(k)) * n.getComponent(k)
        if (toward > 0.25 * T.box.getSize(new Vector3()).getComponent(k)) {
          n = n.negate()
          log.push(`${node.name || node.id}: the ${node.side} of ${target.name || target.id} meets ${holder.name || holder.id}; set on its free end`)
        }
      }
      let touch = touchAt(T, n, node.along ?? 0.5, node.across ?? 0)
      const { k, outside, down } = touch
      const skinHit = touch.exact && touch.normal?.lengthSq() > 0.5 ? touch.normal.clone() : null
      let contact = touch.contact
      if (!contact) { contact = touch.point.clone(); contact.setComponent(k, n.getComponent(k) > 0 ? T.box.max.getComponent(k) : T.box.min.getComponent(k)) }
      // The face of its own box that, once turned, looks most toward the part it sits on: that face's middle goes on the
      // surface, and the turn pivots about it (a cylinder laid along x hangs by its side; a swept wing by its root).
      const frame = frameOf(node)
      const inverse = frame.clone().invert()
      const contactHere = contact.clone().applyMatrix4(inverse)
      const normalHere = n.clone().transformDirection(inverse)
      const own = boxOf(node)
      if (!own) return
      const frameTurn = new Quaternion()
      frame.decompose(new Vector3(), frameTurn, new Vector3())
      // A strip on the edge of a thin part lies along that edge (a wing's flap); a plate drawn from its root (wider
      // there) meets the surface by its root, not its tip (a fin).
      const strip = alongEdge(node, T, n, own, frameTurn)
      if (strip) { node.turn = strip; touch = null; log.push(`${node.name || node.id}: laid along the ${node.side} edge of ${target?.name || target?.id || 'what it is on'}`) }
      const rooted = !strip && rootOut(node, n, own, frameTurn, normalHere)
      if (rooted) { node.turn = rooted; log.push(`${node.name || node.id}: turned round so its root meets ${target?.name || target?.id || 'what it is on'}`) }
      const flat = !strip && !rooted && flushOn(node, own, skinHit && skinHit.transformDirection(inverse))
      if (flat) { if (Array.isArray(node.scale)) node.scale = scaleUnder(node, flat); node.turn = flat; log.push(`${node.name || node.id}: turned to lie flush on the ${node.side} of ${target?.name || target?.id || 'what it is on'}`) }
      const turn = new Quaternion().setFromEuler(new Euler(...(node.turn || [0, 0, 0]).map(d => d * DEG), 'XYZ'))
      const toward = normalHere.clone().negate()
      let facing = null
      for (const a of [0, 1, 2]) {
        for (const s of [1, -1]) {
          const score = new Vector3().setComponent(a, s).applyQuaternion(turn).dot(toward)
          if (!facing || score > facing.score + 1e-9) facing = { a, s, score }
        }
      }
      const face = own.getCenter(new Vector3())
      face.setComponent(facing.a, facing.s > 0 ? own.max.getComponent(facing.a) : own.min.getComponent(facing.a))
      const scale = scaleComponents(node)
      const out = [0, 0, 0]
      out[facing.a] = -facing.s
      contacts.set(node, { at: face.toArray().map((value, axis) => round(value / (scale[axis] || 1))), out })
      const depth = own.max.getComponent(facing.a) - own.min.getComponent(facing.a)
      // Sunk a hair, and as far as the surface falls away under the corners of that face (a flat root on a round body),
      // at most a quarter of the part's depth. A face the turn tilts pivots on its middle: half in, half out.
      let sink = Math.min(depth * HAIR, T.length * 0.004)
      const half = own.getSize(new Vector3()).multiplyScalar(0.5)
      const across2 = [0, 1, 2].filter(a => a !== facing.a)
      let off = 0
      for (const [s, t] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const offset = new Vector3()
        offset.setComponent(across2[0], s * half.getComponent(across2[0]) * 0.98)
        offset.setComponent(across2[1], t * half.getComponent(across2[1]) * 0.98)
        offset.applyQuaternion(turn)
        const there = contactHere.clone().add(offset).applyMatrix4(frame)
        there.setComponent(k, outside)
        const hit = firstHit(T, there, down)
        if (hit < 0) continue // past the edge of the part: nothing under it
        const ground = outside - hit * n.getComponent(k)
        off = Math.max(off, (contact.getComponent(k) - ground) * n.getComponent(k))
      }
      sink += Math.min(Math.max(0, off), depth * 0.25)
      const spot = contactHere.addScaledVector(normalHere, -sink).sub(face.applyQuaternion(turn))
      node.at = [round(spot.x), round(spot.y), round(spot.z)]
    }
    // The box of a part's own shape, scaled (a group's: its parts' boxes in its space).
    const boxOf = node => {
      const box = new Box3()
      const add = (n, m) => {
        if (n.link) return
        if (n.group) { for (const child of n.group) add(child, m.clone().multiply(localMatrix(child, n.group))); return }
        const geometry = geometryOf(n)
        if (geometry) box.union(shapeData(geometry).box.clone().applyMatrix4(m))
      }
      const s = scaleComponents(node)
      add(node, new Matrix4().makeScale(...s))
      return box.isEmpty() ? null : box
    }
    const note = (node, fields) => {
      const id = idOf(node)
      if (!id) return
      checks.set(id, { ...(checks.get(id) || {}), ...fields })
    }

    const finish = () => {
      for (const node of all) {
        if (!node.around || node.around.center || !node.on) continue
        const target = find(node.on, node)
        if (!target || parentOf.get(target) === parentOf.get(node)) continue
        const centre = new Vector3().setFromMatrixPosition(worldOf(target)).applyMatrix4(frameOf(node).invert())
        const axis = 'xyz'.indexOf(node.around.axis || 'y')
        centre.setComponent(axis, node.at?.[axis] || 0)
        node.around = { ...node.around, center: centre.toArray() }
      }
      return top
    }
    if (!checking) {
      for (const node of all) yield * place(node)
      return finish()
    }
    // In build order: what a step brings comes after what was there.
    const units = top.group.map((node, order) => ({ node, order, beat: node.appear ?? top.appear ?? 0 })).sort((a, b) => a.beat - b.beat || a.order - b.order)
    const done = []
    // Each unit's check is remembered by what can touch it: itself (its label left out: words move nothing) and only
    // nearby earlier units where they ended up and later supports as written. A key
    // that chained every earlier unit would re-check every later one whenever an early group gained a part.
    const topKey = hash(`${top.name || top.id || ''}|${top.material || ''}|${top.cut || ''}`)
    const settled = [] // { key, box } per unit done, for the keys of the units after it
    const whole = new Box3()
    const sansLabel = (k, v) => (k === 'label' ? undefined : v)
    // Only structures with a known position can hold an earlier part. A unit
    // with an `on` anywhere in it has no final position until it is placed.
    const ahead = []
    for (const [i, { node }] of units.entries()) {
      yield
      ahead.push(i < 2 || wants([node]) || motionsOf(node).some(m => m.type === 'ride')
        ? null : { node, solid: solid(node), key: hash(JSON.stringify(node, sansLabel)) })
    }
    for (const [i, { node }] of units.entries()) {
      yield
      yield * placeTree(node)
      if (fix) layGlass(node, done)
      if (fix) snapWindows(node, done)
      const own = solid(node)
      let near = ''
      const later = []
      if (own.members.length && settled.length) {
        const objectLength = Math.max(...whole.getSize(new Vector3()).toArray())
        const tol = TOUCH * Math.max(objectLength, own.length)
        const reach = Math.max(tol, FAR * objectLength)
        near = settled.filter(e => boxGap(own.box, e.box) <= reach).map(e => e.key).join('|')
        // A gap closed onto an earlier part may be one a later part fills (a roller coaster's rails, written before the
        // posts that hold them up: they must not be dropped onto the platform, leaving the posts bare).
        if (node.on === undefined) {
          for (let j = i + 1; j < ahead.length; j++) {
            const e = ahead[j]
            if (e?.solid.members.length && boxGap(own.box, e.solid.box) <= reach) later.push(e)
          }
        }
      } else if (settled.length) near = settled.map(e => e.key).join('|')
      const ownKey = hash(JSON.stringify(node, sansLabel))
      const key = hash(`${topKey}|${ownKey}|${near}|${later.map(e => e.key).join('|')}`)
      let result = memo?.get(key)
      if (!result) {
        result = yield * checkUnit(node, done, later)
        if (memo) { if (memo.size > 2000) memo.clear(); memo.set(key, result) }
      }
      if (result.by && fix) { const at = node.at || [0, 0, 0]; node.at = at.map((v, a) => round(v + result.by[a])) }
      if (result.check) note(node, result.check)
      for (const line of result.log || []) log.push(line)
      const after = result.by ? solid(node) : own
      if (after.members.length) whole.union(after.box)
      settled.push({ key: hash(`${ownKey}|${JSON.stringify(node.at || null)}`), box: after.members.length ? after.box : new Box3(new Vector3(-1e9, -1e9, -1e9), new Vector3(1e9, 1e9, 1e9)) })
      done.push(node)
    }
    return finish()

    /**
     * A window written with a plain `at` (it, and every group it is in up to `unit`, with no `on`) whose back is a hair
     * off a body's skin is set on that skin (a face snap): the
     * nearest opaque part built before it or beside it in its unit, when the gap is more than nothing and at most SNAP of
     * the window's middle side, and runs along the window's thin way (within SNAP_AIM). A window touching or set into
     * something (a frame, an opening's edge: no gap, or a gap across its face) is left exactly as written; it is never
     * turned here. `before`: the units built before `unit`.
     */
    function snapWindows (unit, before) {
      const inUnit = n => n === unit || within(unit, n)
      const placedOn = n => { for (let m = n; m && m !== top; m = parentOf.get(m)) { if (m.on !== undefined) return true; if (m === unit) break } return false }
      const plain = n => !n.group && n.shape && !n.link && !n.between && !n.spread && !n.board && n.part === undefined && !motionsOf(n).some(m => TRAVELS.has(m?.type))
      const panes = all.filter(n => inUnit(n) && plain(n) && isWindow(n) && !placedOn(n))
      if (!panes.length) return
      const bodies = all.filter(n => plain(n) && !isWindow(n) && !SEE_THROUGH.has(lower(n.material)) && n.cut !== 'hole' && (inUnit(n) || before.some(b => b === n || within(b, n))))
      for (const pane of panes) {
        const P = solid(pane)
        if (!P.members.length) continue
        const size = P.box.getSize(new Vector3()).toArray()
        const by = [0, 1, 2].sort((a, b) => size[a] - size[b])
        if (!(size[by[0]] <= FLUSH_THIN * size[by[1]])) continue
        const reach = SNAP * size[by[1]]
        let best = null
        for (const body of bodies) {
          if (within(pane, body) || within(body, pane)) continue
          const B = solid(body)
          if (!B.members.length || boxGap(P.box, B.box) > reach) continue
          const gap = gapBetween(P, B, reach)
          if (!best || gap.distance < best.gap.distance) best = { body, gap }
        }
        if (!best || !(best.gap.distance > 1e-4) || best.gap.distance > reach || !best.gap.from) continue
        const way = best.gap.to.clone().sub(best.gap.from)
        if (Math.abs(way.clone().normalize().getComponent(by[0])) < SNAP_AIM) continue
        const back = frameOf(pane).invert()
        const delta = best.gap.to.clone().applyMatrix4(back).sub(best.gap.from.clone().applyMatrix4(back))
        pane.at = (pane.at || [0, 0, 0]).map((v, a) => round(v + delta.getComponent(a)))
        const name = pane.name || pane.id || 'a window'
        log.push(`${name}: set on the skin of ${best.body.name || best.body.id}`)
        if (checking) note(pane, { snapped: idOf(best.body) })
      }
    }

    /**
     * Glass laid on the skin of the opaque part it was written through (the header's "laid"). `unit` is the top-level
     * part being built, `before` the ones built before it. Each sheet's rows are rewritten in its own frame as
     * LAY_GRID rows of LAY_GRID points, and its wall made thin; a sheet that does not qualify is left exactly as written.
     */
    function layGlass (unit, before) {
      const stays = node => node.link || node.between || node.spread || node.board || node.stream || node.part !== undefined || SKY.has(node.kit) || motionsOf(node).some(m => TRAVELS.has(m?.type))
      if (stays(unit)) return
      // A part's finish as build.mjs gives it: the material written on it or on a group above it, else the kind its
      // name and colour say (kinds.mjs; a part with no name of its own takes the nearest named group's).
      const up = (node, key) => { for (let n = node; n; n = parentOf.get(n)) if (n[key] != null && n[key] !== '') return n[key]; return null }
      const hintOf = node => { for (let n = parentOf.get(node); n; n = parentOf.get(n)) if (n.group && n.name) return n.name; return '' }
      const finishOf = node => { const written = up(node, 'material'); return written != null ? lower(written) : materialKind({ color: up(node, 'color'), name: node.name, parentName: hintOf(node) }) }
      const leavesOf = (node, out = []) => { if (node.link) return out; if (node.group) { for (const child of node.group) leavesOf(child, out) } else out.push(node); return out }
      const sheets = leavesOf(unit).filter(n => n.shape === 'patch' && Array.isArray(n.rows) && n.rows.length > 1 && GLAZING.has(finishOf(n)) &&
        n.on === undefined && !n.cut && !n.repeat && !stays(n))
      if (!sheets.length) return
      const opaque = [...before, unit].flatMap(n => (stays(n) ? [] : leavesOf(n))).filter(n => n.shape !== undefined && !n.cut && !stays(n) && !SEE_THROUGH.has(finishOf(n)))
        .map(node => ({ node, solid: solid(node) })).filter(o => o.solid.members.length)
      if (!opaque.length) return
      const whole = new Box3(); for (const o of opaque) whole.union(o.solid.box)
      const objectLength = Math.max(...whole.getSize(new Vector3()).toArray())
      const N = LAY_GRID
      for (const sheet of sheets) {
        const M = worldOf(sheet)
        let grid
        try { grid = patchSheet(sheet.rows, N, N).attributes.position } catch { continue }
        const P = Array.from({ length: N * N }, (_, k) => new Vector3().fromBufferAttribute(grid, k).applyMatrix4(M))
        const box = new Box3().setFromPoints(P)
        const near = opaque.filter(o => o.node !== sheet && o.solid.box.intersectsBox(box))
        if (!near.length) continue
        const key = lays && hash(`${JSON.stringify(sheet)}|${Array.from(M.elements, round)}|${round(objectLength)}|${near.map(o => o.solid.members.map(m => m.key).join(',')).join(';')}`)
        let found = lays?.get(key)
        if (found === undefined) {
          found = layOnto(P, M, near, objectLength, sheet)
          if (lays) { if (lays.size > 500) lays.clear(); lays.set(key, found) }
        }
        if (!found) continue
        sheet.rows = found.rows.map(row => row.map(q => [...q]))
        sheet.shell = found.shell
        sheet.smooth = false // the rows are the skin itself, point by point: nothing to draw in between
        note(sheet, { laid: found.host })
        log.push(`laid ${sheet.name || sheet.id || 'a sheet of glass'} onto ${found.hostName}`)
      }

      /** One sheet's points P (the object's frame; M its own frame) laid on the parts near it → { rows, shell, host, hostName } or null (left as written). */
      function layOnto (P, M, near, objectLength, sheet) {
        const N = LAY_GRID
        const at = (i, j) => P[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))]
        // A sheet's facing at each of its points: along its rows crossed with down its columns (the way patchSheet faces it).
        const facingOf = Q => Q.map((_, k) => { const i = k % N; const j = (k - i) / N; const q = (a, b) => Q[Math.min(N - 1, Math.max(0, b)) * N + Math.min(N - 1, Math.max(0, a))]; return q(i + 1, j).clone().sub(q(i - 1, j)).cross(q(i, j + 1).clone().sub(q(i, j - 1))).normalize() })
        const facing = facingOf(P)
        if (facing.some(n => !(n.lengthSq() > 0.5))) return null // folded to a line: no facing
        const side = (a, b) => at(a[0], a[1]).distanceTo(at(b[0], b[1]))
        const span = Math.min((side([0, 0], [N - 1, 0]) + side([0, N - 1], [N - 1, N - 1])) / 2, (side([0, 0], [0, N - 1]) + side([N - 1, 0], [N - 1, N - 1])) / 2)
        if (!(span > 0)) return null
        const hosts = near.map(o => ({ ...o, share: P.filter(p => insideSolid(o.solid, p.x, p.y, p.z)).length / P.length }))
          .filter(o => o.share >= LAY_SHARE).sort((a, b) => b.share - a.share)
        if (!hosts.length) return null
        const step = 1e-4 * span
        const reach = LAY_REACH * span
        /** How far along `way` from p until it is outside every host (Infinity: no way out that way). */
        const leave = (p, way) => {
          const q = p.clone()
          let far = 0
          for (let pass = 0; pass < 8; pass++) {
            const host = hosts.find(h => insideSolid(h.solid, q.x, q.y, q.z))
            if (!host) return far
            const hit = firstHit(host.solid, q, way)
            if (!(hit > 0)) return Infinity
            far += hit + step
            q.addScaledVector(way, hit + step)
          }
          return Infinity
        }
        const inside = P.map(p => hosts.some(h => insideSolid(h.solid, p.x, p.y, p.z)))
        // One way out for the whole sheet: the side of it on which its sunk points reach the skin sooner.
        const middle = list => { const sorted = [...list].sort((a, b) => a - b); return sorted.length ? sorted[Math.floor(sorted.length / 2)] : Infinity }
        const ways = [1, -1].map(sign => middle(P.flatMap((p, k) => (inside[k] ? [leave(p, facing[k].clone().multiplyScalar(sign))] : []))))
        const sign = ways[0] <= ways[1] ? 1 : -1
        if (!(Math.min(ways[0], ways[1]) <= reach)) return null
        const proud = LAY_PROUD * objectLength
        // How far each point goes along the way out (back toward the host when it is negative), or null when a sunk
        // point finds no skin within reach.
        const travel = P.map((p, k) => {
          const out = facing[k].clone().multiplyScalar(sign)
          if (inside[k]) { const far = leave(p, out); return far <= reach ? far + proud : null }
          // Standing off the skin (the host curves away under it): brought back down to it, when it is near.
          const back = out.clone().negate()
          let hit = -1
          for (const h of hosts) { const t = firstHit(h.solid, p, back); if (t > 0 && (hit < 0 || t < hit)) hit = t }
          return hit > 0 && hit <= reach ? proud - hit : 0
        })
        // A few sunk points with no way out (a ray along a seam of the host's facets) take what their neighbours did;
        // more than a tenth of the sheet is an inside (a lens in a barrel), and the whole sheet is left as written.
        const lost = travel.filter(t => t === null).length
        if (lost > P.length * LAY_LOST) return null
        for (let pass = 0; pass < N && travel.includes(null); pass++) {
          const next = [...travel]
          for (let k = 0; k < travel.length; k++) {
            if (travel[k] !== null) continue
            const i = k % N; const j = (k - i) / N
            const round8 = []
            for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
              const a = i + di; const b = j + dj
              if (a >= 0 && a < N && b >= 0 && b < N && travel[b * N + a] !== null) round8.push(travel[b * N + a])
            }
            if (round8.length) next[k] = round8.reduce((sum, t) => sum + t, 0) / round8.length
          }
          for (let k = 0; k < travel.length; k++) travel[k] = next[k]
        }
        if (travel.includes(null)) return null
        const laid = P.map((p, k) => p.clone().addScaledVector(facing[k], sign * travel[k]))
        // Laid, the sheet keeps the way it faced: turned more than LAY_BEND over more than a tenth of it, what is under
        // it is a corner (a lamp's lens over a wing), and wrapping it there tears it. Left as written.
        const turned = facingOf(laid).filter((n, k) => Math.abs(n.dot(facing[k])) < Math.cos(LAY_BEND * DEG)).length
        if (turned > P.length * LAY_LOST) return null
        // Written back in the sheet's own frame. A sheet's wall grows against its facing (shell.mjs shellOf), so the
        // rows are written to face the host: the laid points are the inner face and the wall stands outward.
        const back = M.clone().invert()
        const rows = []
        for (let j = 0; j < N; j++) {
          const row = []
          for (let i = 0; i < N; i++) row.push(laid[j * N + (sign > 0 ? N - 1 - i : i)].clone().applyMatrix4(back).toArray().map(round))
          rows.push(row)
        }
        const scale = Math.cbrt(Math.abs(M.determinant())) || 1
        const size = new Box3().setFromPoints(rows.flat().map(v3)).getSize(new Vector3())
        const wall = sheet.shell ?? Math.max(1e-3, Math.max(size.x, size.y, size.z) / 60)
        const host = hosts[0].node
        return { rows, shell: round(Math.max(5e-4, Math.min(wall, LAY_WALL * objectLength / scale))), host: idOf(host), hostName: host.name || host.id }
      }
    }

    function * checkUnit (node, before, later = []) {
      const name = node.name || node.id || 'a part'
      // A part of the electronics bench (node.part, circuit.mjs) is placed by pin: never moved or pushed.
      const skip = node.link || node.between || node.spread || node.board || node.stream || node.part !== undefined || SKY.has(node.kit) || motionsOf(node).some(m => TRAVELS.has(m?.type))
      if (skip || !before.length) return {}
      let P = solid(node)
      if (!P.members.length) return {}
      const earlier = []
      for (const other of before) {
        yield
        const shape = solid(other)
        if (shape.members.length) earlier.push({ node: other, solid: shape })
      }
      if (!earlier.length) return {}
      const whole = new Box3(); for (const e of earlier) whole.union(e.solid.box)
      const objectLength = Math.max(...whole.getSize(new Vector3()).toArray())
      const tol = TOUCH * Math.max(objectLength, P.length)
      const check = {}
      const lines = []
      const by = new Vector3()
      // Moved while it is checked (so each check sees where the last left it), put back after: the walk applies `by`.
      const start = node.at
      const move = d => { by.add(d); node.at = (node.at || [0, 0, 0]).map((v, a) => v + d.getComponent(a)); P = solid(node) }
      const sitsOn = node.on !== undefined ? find(node.on, node) : null
      const onSolid = sitsOn ? solid(sitsOn) : null
      const target = onSolid?.members.length ? { node: sitsOn, solid: onSolid } : null
      const seeThrough = top.cut || SEE_THROUGH.has(lower(top.material))
      // Not buried: the part it is most inside of, unless that is meant (you can see into it, or it is a hole).
      let worst = null
      for (const e of earlier) {
        yield
        if (boxGap(P.box, e.solid.box) > 0) continue
        if (seeThrough || node.cut === 'hole' || e.node.cut || SEE_THROUGH.has(lower(e.node.material))) continue
        const share = shareInside(P, e.solid)
        if (share >= MOSTLY && (!worst || share > worst.share)) worst = { ...e, share }
      }
      // Written inside what it sits on: meant to be in there (flagged hidden only when it is all inside).
      const meant = worst && node.side === 'inside' && worst.node === sitsOn
      if (worst && worst.share >= ALL) check.hidden = idOf(worst.node)
      else if (worst && !meant) {
        const out = wayOut(P, worst.solid, sitsOn ? v3(SIDES[node.side] || SIDES.top) : null)
        const deep = out && out.length() > DEEP * extentAlong(worst.solid.box, out)
        if (!out || deep) check.hidden = idOf(worst.node)
        else {
          move(out)
          check.pushed = idOf(worst.node)
          lines.push(`pushed ${name} out of ${worst.node.name || worst.node.id}`)
        }
      }
      // Touching: the part it sits on, or the nearest built before it.
      let parent = null
      if (target) {
        parent = target
        // Placed on its surface and not pushed since: it touches by construction (the sampled gap can miss a broad
        // face under a thin part, and would pull it in).
        const gap = onSurface.has(node) && by.lengthSq() === 0 ? { distance: 0 } : gapBetween(P, target.solid)
        if (gap.distance > tol && gap.from) {
          move(closing(gap, P))
          check.moved = idOf(target.node)
          lines.push(`moved ${name} onto ${target.node.name || target.node.id}`)
        }
      } else if (node.on !== undefined) {
        // Written on a part this object does not have (logged as it was placed): kept where the builder wrote it, never
        // moved onto whatever is nearest.
      } else {
        const sides = P.box.getSize(new Vector3()).toArray().sort((a, b) => b - a)
        const reach = Math.min(Math.max(REACH * sides[1], NEAR * objectLength), FAR * objectLength)
        const near = earlier.map(e => ({ ...e, far: boxGap(P.box, e.solid.box) })).filter(e => e.far <= reach).sort((a, b) => a.far - b.far)
        let best = null
        for (const e of near) {
          yield
          if (best && e.far > best.gap.distance) break
          const gap = gapBetween(P, e.solid, best ? best.gap.distance : reach)
          if (!best || gap.distance < best.gap.distance) best = { ...e, gap }
          if (gap.distance === 0) break
        }
        // Held by a part written after it (its posts, its legs): where it was written is meant.
        const holder = (!best || best.gap.distance > tol) && later.find(e => gapBetween(P, e.solid, tol).distance <= tol)
        if (best && best.gap.distance <= tol) parent = best
        else if (holder) { parent = holder; check.held = idOf(holder.node) }
        else if (best && best.gap.from && best.gap.distance <= reach) {
          move(closing(best.gap, P))
          parent = best
          check.moved = idOf(best.node)
          lines.push(`moved ${name} onto ${best.node.name || best.node.id}`)
        } else check.apart = true
      }
      // Bigger than what it sits on: flagged only.
      // Main among what is there with this part (a cone written before the core it caps is no main part of the engine).
      const withMe = Math.max(...whole.clone().union(P.box).getSize(new Vector3()).toArray())
      if (parent && parent.solid.length >= MAIN * withMe) {
        const mine = P.box.getSize(new Vector3()).toArray().sort((a, b) => b - a)
        const theirs = parent.solid.box.getSize(new Vector3()).toArray().sort((a, b) => b - a)
        if (mine[1] > BIGGER * theirs[0]) check.bigger = idOf(parent.node)
      }
      if (by.lengthSq() > 0) check.by = by.toArray().map(round)
      if (start === undefined) delete node.at
      else node.at = start
      return { by: by.lengthSq() > 0 ? by.toArray() : null, check: Object.keys(check).length ? check : null, log: lines }
    }
  }
}

/** How far a box reaches along a direction. */
function extentAlong (box, way) {
  const size = box.getSize(new Vector3())
  const d = way.clone().normalize()
  return Math.abs(d.x) * size.x + Math.abs(d.y) * size.y + Math.abs(d.z) * size.z
}

/** The move that closes a gap (from P's nearest point onto Q's), sinking a hair past it so the seam closes. */
function closing (gap, P) {
  const d = gap.to.clone().sub(gap.from)
  const length = d.length()
  if (length < 1e-9) return d
  return d.multiplyScalar((length + Math.min(P.length * HAIR, length * 0.5 + 1e-6)) / length)
}

/**
 * The shortest way out of Q for P, to rest on Q's surface: along `only` when given (the side it sits on), otherwise
 * the six ways of the axes and straight away from Q's middle. How far: the farthest of P's inside points still in Q.
 */
function wayOut (P, Q, only = null) {
  // Out through the skin nearest the part's middle, square to it (a window sunk in a nose comes up through the top of
  // the nose, not out of its tip); else the shortest way along an axis or away from the other's middle.
  if (!only) {
    const skin = skinWay(P, Q)
    const out = skin && wayOut(P, Q, skin)
    if (out) return out
  }
  const ways = only ? [only.clone().normalize()] : [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(v3)
  if (!only) {
    const away = P.box.getCenter(new Vector3()).sub(Q.box.getCenter(new Vector3()))
    if (away.lengthSq() > 1e-12) ways.push(away.normalize())
  }
  let best = null
  for (const way of ways) {
    let far = 0
    let stuck = false
    for (const m of P.members) {
      const p = m.inside
      for (let k = 0; k < p.length; k += 3) {
        if (!insideSolid(Q, p[k], p[k + 1], p[k + 2])) continue
        const hit = firstHit(Q, new Vector3(p[k], p[k + 1], p[k + 2]), way)
        if (hit < 0) { stuck = true; break }
        far = Math.max(far, hit)
      }
      if (stuck) break
    }
    if (!stuck && (!best || far < best.far)) best = { way, far }
  }
  return best && best.far > 0 ? best.way.clone().multiplyScalar(best.far) : null
}

/** From a part's middle to the nearest point of the other's skin, outward: the way square to that skin. */
function skinWay (P, Q) {
  const middle = P.box.getCenter(new Vector3())
  const spot = [0, 0, 0]
  let best = Infinity
  const near = new Vector3()
  for (const m of Q.members) {
    const t = m.tris
    for (let i = 0; i < t.length; i += 9) {
      const d = nearestOnTriangle(t, i, middle.x, middle.y, middle.z, spot)
      if (d < best) { best = d; near.set(spot[0], spot[1], spot[2]) }
    }
  }
  if (!Number.isFinite(best) || best < 1e-12) return null
  const way = near.sub(middle)
  if (!insideSolid(Q, middle.x, middle.y, middle.z)) way.negate()
  way.normalize()
  // Nearly along an axis (a facet of a round skin leans a little): along the axis.
  const axis = [Math.abs(way.x), Math.abs(way.y), Math.abs(way.z)]
  const k = axis.indexOf(Math.max(...axis))
  if (axis[k] >= SQUARE) way.set(k === 0 ? Math.sign(way.x) : 0, k === 1 ? Math.sign(way.y) : 0, k === 2 ? Math.sign(way.z) : 0)
  return way
}

const clone = node => JSON.parse(JSON.stringify(node))
