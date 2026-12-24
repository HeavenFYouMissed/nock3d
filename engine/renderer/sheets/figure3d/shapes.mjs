// shapes.mjs — the shape kernel: every shape a figure part can be, built as a three.js BufferGeometry, keyed so
// identical parts share one geometry. No WebGL here: it runs in node for the tests.
//
// THE CONTRACT WITH PLACEMENT (build.mjs, the assembly code). A shape is built in its own frame and nothing else.
//  - Origin: the middle of the shape (the middle of its height, of its box, of its ring). The shapes drawn through
//    points the model wrote keep those points where they are written: lathe (its profile), tube and arrow (their path),
//    extrude from an outline, blob from balls and sticks, patch (its rows). An extrude from svg is centred on its middle.
//  - Natural axis, the way its length runs: +y for cylinder, cone (point at +y), capsule, lathe, sphere (a half keeps its
//    top), pipe, spring and polyhedron; extrude and gear lie in x-y with their depth (a gear's axle) along z; a torus lies
//    in x-y with its hole along z; a loft runs along x (front at +x); box and wedge go by their size.
//  - `axis` (a signed axis letter or a nonzero direction vector) turns a shape's natural axis that way, here, before anything else sees it,
//    and is part of its key. With between or link the kernel ignores it: placement points the part.
//  - shapeAxis(node) is the axis a part is round about (or its depth runs along) in its own frame, axis included: what
//    spin, slide and the centre line use. A sphere, a box and the shapes drawn through points have none.
//    A scale on those stretches the shape about its own middle (build.mjs scaleCentre), so it stays where it was written.
//  - Placement is everything else: at, turn, scale, mirror (three reverses a mirrored batch's winding itself), repeat,
//    around, spread, between, link, parents.
//  - Every shape is a closed solid faced outward (the cut-away paints the inside, so an open end would show a false
//    face), with position, normal, uv and inkNormal. `shell` hollows any part, or gives a sheet its wall.
//  - Detail: segmentsFor(shape, params, f) scales every count with f (1 normal; 0.01 a crowd's piece), and no part may
//    pass PART_VERTICES.
import {
  Box3, BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, ConeGeometry, Curve,
  CylinderGeometry, DodecahedronGeometry, ExtrudeGeometry, IcosahedronGeometry, LatheGeometry, OctahedronGeometry, Path,
  Matrix4, Quaternion, Shape, ShapeUtils, SphereGeometry, TetrahedronGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3
} from 'three'
import { LoftGeometry } from 'three/addons/geometries/LoftGeometry.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { BLUEPRINT, buildEdges, placeKey } from './blueprint.mjs'
import { readMeshHead, unpackMesh } from './mesh-data.mjs'
import { plantBuffers, plantRadius } from './nature.mjs'
import { boltGeometry, nutGeometry, threadGeometry, weldGeometry } from './fastenings.mjs'
import { lumpyBody, meltedBody } from './soft.mjs'
import { patchSheet, shellOf, wallLimit } from './shell.mjs'
import { closes, CORNER, skinned, trimmed } from './skin.mjs'
import { loftPoint, monotoneCubic } from '../../../shared/sheets/loft-profile.mjs'
export { monotoneCubic } from '../../../shared/sheets/loft-profile.mjs'
import { pathBounds, svgOutlines } from './svg-outline.mjs'

const DEG = Math.PI / 180
const CREASE = 34 * DEG // corners sharper than this keep a hard edge
const round4 = n => Math.round(n * 1e4) / 1e4
const clampInt = (value, lowerBound, upperBound) => Math.max(lowerBound, Math.min(upperBound, Math.round(value)))
const clamp = (value, lowerBound, upperBound) => Math.max(lowerBound, Math.min(upperBound, value))
const fours = (value, lowerBound, upperBound) => clampInt(value / 4, lowerBound / 4, upperBound / 4) * 4
const v3 = ([x, y, z]) => new Vector3(x, y, z)

/** The most vertices one part may have (a runaway spring or blob must not stall the stage). */
export const PART_VERTICES = 100_000
/** A part past PART_VERTICES: build.mjs passes it on as the figure's TooDetailed, so the figure lowers its detail. */
export class PartTooDetailed extends Error {
  constructor (shape, vertices, most = PART_VERTICES) {
    super(`a ${shape} part is too detailed (${vertices} vertices; at most ${most})`)
    this.vertices = vertices
  }
}
/** The ways `axis` may point. */
export const AXIS_NAMES = Object.freeze(['x', 'y', 'z', '-x', '-y', '-z'])
const UNIT = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) }
const directionOf = name => { if (Array.isArray(name)) return new Vector3(...name).normalize(); const v = UNIT[name.replace('-', '')].clone(); return name.startsWith('-') ? v.negate() : v }
const letterOf = v => ['x', 'y', 'z'].find(letter => Math.abs(v.dot(UNIT[letter])) > 0.999) || null
/** The turn that takes a shape's natural axis to `axis`. */
export const axisTurn = (natural, axis) => new Quaternion().setFromUnitVectors(UNIT[natural], directionOf(axis))

// ---- the shapes -------------------------------------------------------------------------------------------------
// Each: natural (the axis `axis` turns, or none), own (the axis it is round about, for shapeAxis), params(node, length,
// stretched) → its sizes, radius(p) → a rough radius, segments(p, f), build(p, seg) → a geometry in its own frame,
// crease ('flat' draws every crease, 'round' only rims), sharp(p) → the sizes its lines are found on (no rounding),
// form(p, geometry) → the form lines a big curved part draws (blueprint.mjs buildEdges).

const KINDS = {
  blade: {
    natural: 'z',
    params: node => ({ size: Array.isArray(node.size) ? node.size : [node.size, node.size, node.size] }),
    radius: p => Math.hypot(...p.size) / 2,
    segments: (p, f) => ({ curve: clampInt(16 * f, 4, 24) }),
    build (p, seg) {
      // Swept paddle: a narrow root, a broad curved middle and a rounded tip. Reuse the extrusion kernel.
      const profile = new Shape()
      profile.moveTo(-0.12, -0.5)
      profile.bezierCurveTo(-0.24, -0.15, -0.35, 0.24, 0.14, 0.5)
      profile.bezierCurveTo(0.35, 0.49, 0.46, 0.36, 0.3, 0.27)
      profile.bezierCurveTo(0.02, 0.06, 0.12, -0.24, 0.12, -0.5)
      profile.closePath()
      const mesh = new ExtrudeGeometry(profile, { depth: p.size[2], bevelEnabled: false, curveSegments: seg.curve })
      mesh.computeBoundingBox()
      const span = mesh.boundingBox.getSize(new Vector3())
      mesh.center().scale(p.size[0] / span.x, p.size[1] / span.y, 1)
      return mesh
    }
  },
  box: {
    params (node, length, stretched) {
      const s = Array.isArray(node.size) ? node.size : [node.size, node.size, node.size]
      const [w, h, d] = [s[0], stretched ? length : s[1], s[2]]
      const max = Math.min(w, h, d) / 2 - 1e-4
      const round = Math.max(0, Math.min(node.round ?? Math.min(w, h, d) * 0.07, max))
      return { w, h, d, round }
    },
    radius: p => Math.hypot(p.w, p.h, p.d) / 2,
    segments: (p, f) => ({ box: f > 0.7 ? 3 : f > 0.4 ? 2 : 1 }),
    build: (p, seg) => p.round > 1e-4 ? new RoundedBoxGeometry(p.w, p.h, p.d, seg.box, p.round) : new BoxGeometry(p.w, p.h, p.d),
    sharp: p => p.round > 0 ? { ...p, round: 0 } : p
  },
  wedge: {
    params (node) {
      const s = Array.isArray(node.size) ? node.size : [node.size, node.size, node.size]
      return { w: s[0], h: s[1], d: s[2] }
    },
    radius: p => Math.hypot(p.w, p.h, p.d) / 2,
    segments: () => ({}),
    build: p => wedgeGeometry(p.w, p.h, p.d)
  },
  cylinder: {
    natural: 'y',
    own: 'y',
    params (node, length, stretched) {
      const rt = node.radiusTop ?? node.radius ?? node.radiusBottom
      const rb = node.radiusBottom ?? node.radius ?? node.radiusTop
      const h = stretched ? length : node.height
      const edge = Math.min(Math.max(rt, rb), h / 2)
      // Rounded by default when both ends have a rim; a pointed end (a radius of 0) only when round is written.
      const wanted = rt > 0 && rb > 0 ? (node.round ?? edge * 0.12) : (node.round ?? 0)
      const round = Math.max(0, Math.min(wanted, roundLimit(rimOutline(rt, rb, h))))
      return { rt, rb, h, round, ...(node.arc < 360 ? { arc: node.arc } : {}) }
    },
    radius: p => Math.hypot(Math.max(p.rt, p.rb), p.h / 2),
    segments: (p, f) => ({ radial: fours(56 * f, 12, 96), edge: f > 0.6 ? 4 : 2 }),
    build (p, seg) {
      if (p.arc < 360) {
        const rim = rimOutline(p.rt, p.rb, p.h)
        return latheGeometry({ profile: filleted(rim.points, rim.corners, p.round, seg.edge), arc: p.arc }, seg)
      }
      if (p.round > 1e-4) {
        const { points, corners } = rimOutline(p.rt, p.rb, p.h)
        return new LatheGeometry(filleted(points, corners, p.round, seg.edge).map(([r, y]) => new Vector2(r, y)), seg.radial)
      }
      return new CylinderGeometry(p.rt, p.rb, p.h, seg.radial, 1)
    },
    crease: 'round',
    sharp: p => p.round > 0 ? { ...p, round: 0 } : p,
    form: () => ({ axis: 'y', quarters: true })
  },
  cone: {
    natural: 'y',
    own: 'y',
    params (node, length, stretched) {
      const p = { r: node.radius, h: stretched ? length : node.height }
      if (node.round > 0) p.round = Math.min(node.round, roundLimit(rimOutline(0, p.r, p.h)))
      return p
    },
    radius: p => Math.hypot(p.r, p.h / 2),
    segments: (p, f) => p.round > 0 ? { radial: fours(48 * f, 12, 96), edge: f > 0.6 ? 4 : 2 } : { radial: fours(48 * f, 12, 96) },
    build (p, seg) {
      if (p.round > 1e-4) {
        const { points, corners } = rimOutline(0, p.r, p.h)
        return new LatheGeometry(filleted(points, corners, p.round, seg.edge).map(([r, y]) => new Vector2(r, y)), seg.radial)
      }
      return new ConeGeometry(p.r, p.h, seg.radial, 1)
    },
    crease: 'round',
    sharp: p => p.round > 0 ? { ...p, round: 0 } : p,
    form: () => ({ axis: 'y', quarters: true })
  },
  sphere: {
    natural: 'y',
    params (node) {
      let p
      if (Array.isArray(node.size)) p = { rx: node.size[0] / 2, ry: node.size[1] / 2, rz: node.size[2] / 2 }
      else { const r = node.radius ?? node.size / 2; p = { rx: r, ry: r, rz: r } }
      if (node.half) p.half = true
      return p
    },
    radius: p => Math.max(p.rx, p.ry, p.rz),
    segments: (p, f) => ({ w: fours(48 * f, 12, 72), h: clampInt(16 * f, 4, 24) * 2 }),
    build: (p, seg) => p.half ? halfEllipsoid(p, seg) : ellipsoid(p, seg),
    form: () => ({ axis: 'y', quarters: true, rings: [0] })
  },
  torus: {
    natural: 'z',
    own: 'z',
    params: node => ({ R: node.radius, t: node.tube ?? node.radius * 0.25, arc: node.arc ?? 360 }),
    radius: p => p.R + p.t,
    segments: (p, f) => ({ radial: clampInt(20 * f, 6, 32), tubular: clampInt(64 * f * (p.arc / 360 + 0.25), 12, 128) }),
    build: torusGeometry
  },
  capsule: {
    natural: 'y',
    own: 'y',
    params: (node, length, stretched) => ({ r: node.radius, len: stretched ? Math.max(0, length) : (node.length ?? node.radius * 2) }),
    radius: p => p.r + p.len / 2,
    segments: (p, f) => ({ cap: clampInt(10 * f, 3, 16), radial: fours(40 * f, 8, 72) }),
    build: (p, seg) => new CapsuleGeometry(p.r, p.len, seg.cap, seg.radial, 1),
    form: p => ({ axis: 'y', quarters: true, rings: [-p.len / 2, p.len / 2] })
  },
  lathe: {
    natural: 'y',
    own: 'y',
    params: node => ({ profile: node.profile, smooth: Boolean(node.smooth), arc: node.arc ?? 360, ...(node.open ? { open: true } : {}) }),
    radius: p => Math.max(...p.profile.map(([r, y]) => Math.hypot(r, y))),
    segments: (p, f) => ({ radial: fours(64 * f, 12, 96), along: p.smooth ? clampInt(p.profile.length * 10 * f, 16, 200) : 0 }),
    build: latheGeometry,
    form: () => ({ axis: 'y', quarters: true })
  },
  tube: {
    params: node => ({ path: node.path, r: node.radius, closed: Boolean(node.closed) }),
    radius: p => Math.max(...p.path.map(q => Math.hypot(...q))) + p.r,
    segments: (p, f) => ({ tubular: clampInt(Math.max(p.path.length - 1, 1) * 16 * f, 8, 240), radial: clampInt(18 * f, 6, 28) }),
    build: (p, seg) => cappedTube(new CatmullRomCurve3(p.path.map(v3), p.closed, 'centripetal'), seg.tubular, p.r, seg.radial, p.closed)
  },
  extrude: {
    natural: 'z',
    own: 'z',
    params (node) {
      if (typeof node.svg === 'string') {
        const size = node.size > 0 ? node.size : 1
        const box = pathBounds(svgOutlines(node.svg, size, 4).flatMap(s => [s.outline]))
        const extent = box ? Math.min(box.maxX - box.minX, box.maxY - box.minY) : size
        return { svg: node.svg, size, depth: node.depth, bevel: extrudeBevel(node, extent) }
      }
      let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity
      for (const [x, y] of node.outline) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y) }
      const extent = Math.min(maxX - minX, maxY - minY)
      return { outline: node.outline, holes: node.holes || [], depth: node.depth, bevel: extrudeBevel(node, extent), smooth: Boolean(node.smooth) }
    },
    radius: p => p.svg ? Math.hypot(p.size / 2, p.size / 2, p.depth / 2) : Math.max(...p.outline.map(([x, y]) => Math.hypot(x, y, p.depth / 2))),
    segments: (p, f) => ({ curve: clampInt(12 * f, 3, 24), bevel: f > 0.6 ? 3 : 2, along: p.smooth && p.outline ? clampInt(p.outline.length * 8 * f, 12, 240) : 0 }),
    build: extrudeGeometry,
    sharp: p => p.bevel > 0 ? { ...p, bevel: 0 } : p
  },
  loft: {
    params (node) {
      // Plain tuples [x, width, height, y, round, taper], tail to nose, so the cache key never depends on key order.
      const sections = node.sections
        .map(s => [s.x, s.width, s.height, s.y ?? 0, s.round ?? 1, s.taper ?? 0])
        .sort((a, b) => a[0] - b[0])
      return { sections, smooth: Boolean(node.smooth) }
    },
    own: 'x',
    radius: p => Math.max(...p.sections.map(([x, w, h, y]) => Math.hypot(x, Math.abs(y) + h / 2, w / 2))),
    segments: (p, f) => ({
      around: clampInt(14 * f, 4, 24) * 4, // a multiple of four, so the top, bottom and both sides fall on a vertexPoint
      along: p.smooth ? clampInt((p.sections.length - 1) * 14 * f, 16, 180) : 0
    }),
    build: loftGeometry,
    crease: 'round',
    form: (p, geometry) => geometry.userData.form || null
  },

  // ---- shapes new in the kernel ----
  // A hollow cylinder: a pipe section, a sleeve, a bushing, a washer, a ring with a wall.
  pipe: {
    natural: 'y',
    own: 'y',
    params (node, length, stretched) {
      const r = node.radius
      const inner = clamp(node.innerRadius ?? r * 0.75, r * 0.02, r * 0.98)
      const h = stretched ? length : node.height
      const wall = r - inner
      const round = Math.max(0, Math.min(node.round ?? Math.min(wall, h / 2) * 0.12, Math.min(wall / 2, h / 2) * 0.95))
      return { r, inner, h, round }
    },
    radius: p => Math.hypot(p.r, p.h / 2),
    segments: (p, f) => ({ radial: fours(56 * f, 12, 96), edge: f > 0.6 ? 4 : 2 }),
    build (p, seg) {
      const ring = [[p.inner, -p.h / 2], [p.r, -p.h / 2], [p.r, p.h / 2], [p.inner, p.h / 2]]
      const points = p.round > 1e-4 ? filleted(ring, [0, 1, 2, 3], p.round, seg.edge, true) : ring
      return creased(new LatheGeometry([...points, points[0]].map(([r, y]) => new Vector2(r, y)), seg.radial))
    },
    crease: 'round',
    sharp: p => p.round > 0 ? { ...p, round: 0 } : p,
    form: () => ({ axis: 'y', quarters: true })
  },
  // A spur gear: teeth round its rim, an axle hole when holeRadius is written; it lies in x-y, its axle along z.
  gear: {
    natural: 'z',
    own: 'z',
    params (node) {
      const r = node.radius
      const teeth = clampInt(node.teeth ?? 20, 4, 200)
      const tooth = clamp(node.toothDepth ?? r * 0.12, r * 0.03, r * 0.4)
      const depth = node.depth ?? r * 0.25
      const hole = clamp(node.holeRadius ?? 0, 0, (r - tooth) * 0.85)
      const bevel = clamp(node.bevel ?? Math.min(depth * 0.1, tooth * 0.2), 0, Math.min(depth * 0.3, tooth * 0.3))
      return { r, teeth, tooth, depth, hole, bevel }
    },
    radius: p => Math.hypot(p.r, p.depth / 2),
    segments: (p, f) => ({ curve: 1, bevel: f > 0.6 ? 3 : 2, hole: fours(28 * f, 8, 48) }),
    build: (p, seg) => extrudeShapes([{ outline: gearOutline(p), holes: p.hole > 0 ? [circlePoints(p.hole, seg.hole)] : [] }], p.depth, p.bevel, seg),
    sharp: p => p.bevel > 0 ? { ...p, bevel: 0 } : p
  },
  // A coil spring: a wire wound round the y axis, `turns` times over its height.
  spring: {
    natural: 'y',
    own: 'y',
    params (node, length, stretched) {
      const r = node.radius
      const h = stretched ? length : node.height
      const turns = clamp(node.turns ?? 6, 0.25, 60)
      // The wire: thinner than the coil, and thin enough that one turn clears the next.
      const wire = Math.min(node.tube ?? r * 0.1, r * 0.45, Math.max(h / turns * 0.45, r * 0.02))
      return { r, h, turns, wire }
    },
    radius: p => Math.hypot(p.r + p.wire, p.h / 2),
    // At least eight steps a turn, however far away: fewer and the wire zig-zags and its frame flips.
    segments: (p, f) => ({ tubular: clampInt(p.turns * 30 * f, Math.max(16, Math.ceil(p.turns * 8)), 1800), radial: clampInt(12 * f, 10, 16) }),
    build: (p, seg) => cappedTube(new Helix(p.r, p.h, p.turns), seg.tubular, p.wire, seg.radial, false),
    crease: 'round'
  },
  // Ready made (fastenings.mjs): a rippled weld bead round a circle or along a path; a rod with a helical thread; a bolt,
  // hex head up, its nut and washers on it if asked; a nut.
  weld: {
    natural: 'y',
    own: 'y',
    params (node) {
      const { path, radius: r, closed = false } = node
      let length = path ? 0 : 2 * Math.PI * r
      if (path) for (let i = closed ? 0 : 1; i < path.length; i++) length += Math.hypot(...path[i].map((v, k) => v - path.at(i - 1)[k]))
      const width = node.width ?? (path ? length * 0.04 : r * 0.13)
      return { ...(path ? { path, closed } : { r }), width, height: node.height ?? width * 0.32, ripples: clampInt(node.ripples ?? length / (width * 0.42), 3, 600) }
    },
    radius: p => p.path ? Math.max(...p.path.map(q => Math.hypot(...q))) + p.width : p.r + p.height,
    segments: (p, f) => ({ along: f > 0.8 && p.ripples < 300 ? 5 : 4, across: f > 0.8 ? 12 : 8 }),
    build: weldGeometry,
    crease: 'round'
  },
  thread: {
    natural: 'y',
    own: 'y',
    params (node, length, stretched) {
      const h = stretched ? length : node.height
      return { r: node.radius, h, pitch: Math.max(h / 200, Math.min(node.pitch ?? node.radius * 0.3, node.radius)) }
    },
    radius: p => Math.hypot(p.r, p.h / 2),
    segments: (p, f) => ({ radial: fours(28 * f, 16, 32) }),
    build: (p, seg) => threadGeometry({ r: p.r, pitch: p.pitch, from: -p.h / 2, to: p.h / 2 }, seg),
    crease: 'round'
  },
  bolt: {
    natural: 'y',
    own: 'y',
    params (node) {
      const r = node.radius
      const pitch = node.pitch ?? r * 0.3
      const washer = node.washer ? r * 0.32 : 0
      const nut = node.nut ?? null
      const length = Math.max(node.length ?? (nut === null ? r * 6 : nut + washer + r * 1.68 + pitch * 3), r)
      return { r, length, flats: node.width ?? r * 3.2, head: node.height ?? r * 1.28, pitch: Math.max(length / 200, Math.min(pitch, r)), plain: Math.max(0, Math.min(length - r * 6, nut === null ? Infinity : nut - r)), nut, nutHeight: r * 1.68, washer }
    },
    radius: p => Math.hypot(p.flats * 0.62, p.length),
    segments: (p, f) => ({ radial: fours(28 * f, 20, 32) }),
    build: boltGeometry,
    crease: 'round'
  },
  nut: {
    natural: 'y',
    own: 'y',
    params: node => ({ r: node.radius, h: node.height ?? node.radius * 1.68, flats: node.width ?? node.radius * 3.2, washer: node.washer ? node.radius * 0.32 : 0 }),
    radius: p => Math.hypot(p.flats * 0.62, p.h),
    segments: (p, f) => ({ radial: fours(28 * f, 20, 32) }),
    build: nutGeometry,
    crease: 'round'
  },
  // An arrow along a smooth path: a round shaft ending in a cone at the last point (air through an engine, blood
  // through a heart, which way a wheel turns).
  arrow: {
    params (node) {
      const path = node.path
      let length = 0
      for (let i = 1; i < path.length; i++) length += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2])
      const r = node.radius ?? Math.max(1e-3, length * 0.015)
      return { path, r, head: node.headLength ?? r * 4.5, headR: Math.max(node.headRadius ?? r * 2.4, r * 1.1) }
    },
    radius: p => Math.max(...p.path.map(q => Math.hypot(...q))) + p.headR,
    segments: (p, f) => ({ tubular: clampInt(Math.max(p.path.length - 1, 1) * 16 * f, 8, 240), radial: clampInt(14 * f, 10, 24), head: fours(28 * f, 12, 40) }),
    build: arrowGeometry,
    crease: 'round'
  },
  // A faceted solid: 4 (a pyramid of triangles, on a face, a point up), 6 (a cube), 8 (a crystal, a point up and down),
  // 12 or 20 faces; radius reaches its corners.
  polyhedron: {
    natural: 'y',
    params: node => ({ r: node.radius, faces: [4, 6, 8, 12, 20].includes(node.faces) ? node.faces : 8 }),
    radius: p => p.r,
    segments: () => ({}),
    build: polyhedronGeometry
  },
  // A soft lump: balls and sticks melted into one body, or a lumpy ball (soft.mjs).
  blob: {
    params (node) {
      if ((node.balls?.length || 0) + (node.sticks?.length || 0) > 0) {
        const p = { balls: node.balls || [], sticks: node.sticks || [] }
        if (Number.isFinite(node.blend)) p.blend = node.blend
        return p
      }
      const size = Array.isArray(node.size) ? node.size.map(s => s / 2) : null
      const r = node.radius ?? (Number.isFinite(node.size) ? node.size / 2 : 0.5)
      const [rx, ry, rz] = size || [r, r, r]
      return { rx, ry, rz, lumps: clamp(node.lumps ?? 0.12, 0, 0.3), seed: node.seed ?? 1 }
    },
    radius (p) {
      if (!p.balls) return Math.max(p.rx, p.ry, p.rz) * (1 + p.lumps * 1.6)
      const ends = [...p.balls.map(([x, y, z, r]) => Math.hypot(x, y, z) + r), ...p.sticks.flatMap(([startX, startY, startZ, endX, endY, endZ, r1, r2 = r1]) => [Math.hypot(startX, startY, startZ) + r1, Math.hypot(endX, endY, endZ) + r2])]
      return Math.max(...ends) + (p.blend ?? 0) * 0.25
    },
    segments: (p, f) => p.balls ? { cells: clampInt(40 * f, 14, 56) } : { detail: clampInt(5 * f, 2, 6) },
    build (p, seg) {
      if (p.balls) return meltedBody(p, seg.cells) || new IcosahedronGeometry(0.5, 2)
      return lumpyBody(p, seg.detail)
    },
    crease: 'round'
  },
  // A curved sheet through rows of points (a sail, a wing skin, a membrane, a graph of z = f(x, y)), given a thin wall.
  patch: {
    params (node) {
      const rows = node.sheets ? node.sheets.flat() : node.rows
      const lowerBound = [Infinity, Infinity, Infinity]; const upperBound = [-Infinity, -Infinity, -Infinity]
      for (const row of rows) for (const q of row) for (let k = 0; 3 > k; k += 1) { lowerBound[k] = Math.min(lowerBound[k], q[k]); upperBound[k] = Math.max(upperBound[k], q[k]) }
      // A thin wall by default: a sixtieth of its longest side.
      const span = Math.max(upperBound[0] - lowerBound[0], upperBound[1] - lowerBound[1], upperBound[2] - lowerBound[2])
      const shell = node.shell ?? Math.max(1e-3, span / 60)
      // Several sheets sewn into one skin; closed all round it is a body and needs no wall.
      if (node.sheets) { const corner = node.corner ?? CORNER; return { sheets: node.sheets, corner, ...(node.fine > 0 && { fine: node.fine }), ...(node.trim && { trim: node.trim }), shell: node.shell === undefined && closes(node.sheets, corner) ? 0 : shell } }
      return { rows, smooth: node.smooth !== false, shell }
    },
    radius: p => Math.max(...(p.sheets?.flat() ?? p.rows).flatMap(row => row.map(q => Math.hypot(...q)))),
    segments (p, f) {
      if (p.sheets) return { fine: Number((2e-4 / Math.min(1.5, Math.max(0.05, f))).toPrecision(2)) }
      const across = Math.min(...p.rows.map(row => row.length)); const down = p.rows.length
      if (!p.smooth) return { across, down }
      return { across: clampInt(across * 4 * f, across, 96), down: clampInt(down * 4 * f, down, 96) }
    },
    build: (p, seg) => p.sheets ? asGeometry((p.trim ?? []).reduce(trimmed, skinned(p.sheets, { corner: p.corner, fine: seg.fine, least: p.fine }))) : patchSheet(p.rows, seg.across, seg.down),
    crease: 'round'
  },
  // Triangles made elsewhere, drawn as they are.
  mesh: {
    params: node => ({ data: node.data }),
    radius: p => { const { low, high } = readMeshHead(p.data); return Math.hypot(...low.map((v, k) => Math.max(Math.abs(v), Math.abs(high[k])))) },
    segments: () => ({}),
    build (p) {
      const { positions, normals, corners } = unpackMesh(p.data)
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new BufferAttribute(positions, 3))
      geometry.setAttribute('normal', new BufferAttribute(normals, 3))
      geometry.setIndex(new BufferAttribute(corners, 1))
      return geometry
    },
    crease: 'flat'
  },
  // A tree's wood or leaves, a rock, grown from a seed (nature.mjs). Open sheets, not a closed solid. At less detail the
  // next coarser one is grown. Its lines are found on coarser wood and rock; leaves have none.
  plant: {
    params: node => ({ ...node.plant }),
    radius: p => plantRadius(p),
    segments: (p, f) => ({ fine: f >= 0.8 || p.fine === 'far' ? p.fine : f >= 0.4 && p.fine === 'near' ? 'mid' : 'far' }),
    build: (p, seg) => {
      const made = plantBuffers({ ...p, fine: seg.fine }); const geometry = new BufferGeometry()
      for (const [name, wide] of [['position', 3], ['normal', 3], ['figTint', 4]]) geometry.setAttribute(name, new BufferAttribute(made[name], wide))
      return geometry.setIndex(new BufferAttribute(made.index, 1))
    },
    crease: 'flat',
    plain: true
  }
}

function asGeometry ({ position, normal, uv, index }) {
  const geometry = new BufferGeometry()
  for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) geometry.setAttribute(name, new BufferAttribute(new Float32Array(list), size))
  geometry.setIndex(index)
  return geometry
}

const kindOf = shape => {
  const kind = KINDS[shape]
  if (!kind) throw new Error(`unknown shape ${shape}`)
  return kind
}

/**
 * The sizes a shape is built from, with defaults and `between` / link lengths applied. `length` (when given) is the
 * distance a stretched part spans; it replaces the shape's own length along its axis. `axis` and `shell` join the
 * sizes only when they change the shape, so a part written without them keys exactly as before.
 */
export function shapeParams (node, length) {
  const kind = kindOf(node.shape)
  const stretched = Number.isFinite(length)
  const p = kind.params(node, length, stretched)
  if (kind.natural && (AXIS_NAMES.includes(node.axis) || Array.isArray(node.axis)) && node.axis !== kind.natural && !stretched && !node.between && !node.link) p.axis = node.axis
  if (node.shell > 0 && p.shell === undefined) p.shell = node.shell
  return p
}

/** A rough radius of the shape (for detail and framing estimates before any geometry exists). */
export function approxRadius (shape, p) {
  const kind = KINDS[shape]
  return kind ? kind.radius(p) : 1
}

/** Segment counts for a shape at detail factor `f` (1 = normal; smaller parts and lower detail get fewer). */
export function segmentsFor (shape, p, f) {
  const kind = KINDS[shape]
  return kind ? kind.segments(p, f) : {}
}

const canonical = value => Array.isArray(value) ? value.map(canonical) : (typeof value === 'number' ? round4(value) : value)
/** The cache key: the same shape, sizes (rounded to 4 places) and segments → the same geometry. */
export function geometryKey (shape, params, segments) {
  const sorted = Object.keys(params).sort().map(key => [key, canonical(params[key])])
  return `${shape}:${JSON.stringify(sorted)}:${JSON.stringify(segments)}`
}

/**
 * The axis a part is round about (or its depth runs along) in its own frame, its `axis` included: 'x', 'y', 'z' or
 * null. Takes a node ({ shape, axis }) or a shape's name.
 */
export function shapeAxis (node) {
  const shape = typeof node === 'string' ? node : node?.shape
  const kind = KINDS[shape]
  if (!kind?.own) return null
  const axis = typeof node === 'object' && !node.between && !node.link ? node.axis : null
  if (!kind.natural || !(AXIS_NAMES.includes(axis) || Array.isArray(axis)) || axis === kind.natural) return kind.own
  return letterOf(UNIT[kind.own].clone().applyQuaternion(axisTurn(kind.natural, axis)))
}

/** The same sizes with no rounding (what a part's lines are found on), or the sizes themselves. */
export const sharpParams = (shape, p) => kindOf(shape).sharp?.(p) || p

/** Builds the geometry for a shape. Every result has position, normal, uv and inkNormal. */
export function buildGeometry (shape, p, seg) {
  const kind = kindOf(shape)
  let geometry = kind.build(p, seg)
  const form = geometry.userData.form
  if (p.shell > 0) {
    // A creased shape's corners are shared again first (the same place, normal and uv), so its wall is not six
    // points a triangle.
    const shared = geometry.index ? geometry : mergeVertices(geometry)
    const walled = shellOf(shared, Math.min(p.shell, wallLimit(shared)))
    if (shared !== geometry) shared.dispose()
    geometry.dispose()
    geometry = walled
  }
  if (p.axis) geometry.applyQuaternion(axisTurn(kind.natural, p.axis))
  if (form) geometry.userData.form = form
  if (!geometry.attributes.uv) geometry.setAttribute('uv', new BufferAttribute(new Float32Array(geometry.attributes.position.count * 2), 2))
  const count = geometry.attributes.position.count
  const most = kind.plain ? PART_VERTICES * 1.8 : PART_VERTICES // (a full fir is many needles, and one draw)
  if (count > most) { geometry.dispose(); throw new PartTooDetailed(shape, count, most) }
  if (kind.plain) geometry.setAttribute('inkNormal', geometry.attributes.normal.clone())
  else addInkNormals(geometry)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

/** The box a shape takes, without making it as it will be drawn: read off its outline or its points, else off its coarsest form. */
export function roughBox (shape, p) {
  const box = new Box3(), at = new Vector3()
  if (shape === 'mesh') { const { low, high } = readMeshHead(p.data); box.set(new Vector3(...low), new Vector3(...high)) } else if (shape === 'extrude' && !p.smooth) {
    const bounds = pathBounds(p.svg ? svgOutlines(p.svg, p.size, 4).map(s => s.outline) : [p.outline])
    if (!bounds) return box
    box.set(new Vector3(bounds.minX, bounds.minY, -p.depth / 2), new Vector3(bounds.maxX, bounds.maxY, p.depth / 2))
  } else if (p.sheets) { // through its points, near enough, and no wider than an outline it is cut to
    for (const row of p.sheets.flat()) for (const point of row) box.expandByPoint(at.fromArray(point))
    for (const { axis, outline, keep = 'inside', side = 0 } of p.trim ?? []) {
      if (keep !== 'inside' || side) continue
      ({ z: ['x', 'y'], y: ['x', 'z'], x: ['z', 'y'] })[axis].forEach((way, k) => { const own = outline.map(point => point[k]); box.min[way] = Math.max(box.min[way], Math.min(...own)); box.max[way] = Math.min(box.max[way], Math.max(...own)) })
    }
  } else {
    const plain = { ...sharpParams(shape, p), axis: undefined, shell: 0 }, geometry = kindOf(shape).build(plain, segmentsFor(shape, plain, 0.05))
    geometry.computeBoundingBox()
    box.copy(geometry.boundingBox)
    geometry.dispose()
  }
  return p.axis ? box.applyMatrix4(new Matrix4().makeRotationFromQuaternion(axisTurn(kindOf(shape).natural, p.axis))) : box
}

/**
 * A part's blueprint lines: { lines, formLines? }. They are found on the shape in its natural frame with its rounding
 * taken off (a rounded edge would draw as a bundle of lines), then turned with its `axis`, so a lying cylinder still
 * draws in from one end to the other and its form lines still run along it.
 */
export function shapeEdges (shape, p, seg, geometry) {
  const kind = kindOf(shape)
  if (kind.plain) {
    const crude = buildGeometry(shape, { ...p, part: p.part === 'leaves' || p.part === 'snow' ? 'wood' : p.part }, { fine: p.part === 'rock' ? 'far' : 'mid' })
    const lines = buildEdges(crude, { crease: BLUEPRINT.crease[kind.crease] })
    crude.dispose()
    return { lines }
  }
  const sharp = kind.sharp ? kind.sharp(p) : p
  const natural = { ...sharp }
  delete natural.axis
  const source = !p.axis && JSON.stringify(natural) === JSON.stringify(p) ? geometry : buildGeometry(shape, natural, seg)
  const crease = BLUEPRINT.crease[kind.crease || 'flat']
  const form = kind.form ? kind.form(p, source) : null
  const turn = p.axis ? axisTurn(kind.natural, p.axis) : null
  const finish = lines => turn ? turnLines(lines, turn) : lines
  const out = { lines: finish(buildEdges(source, { crease })) }
  if (form) out.formLines = finish(buildEdges(source, { crease, form }))
  if (source !== geometry) source.dispose()
  return out
}

/** A line geometry (blueprint.mjs buildEdges) turned by q: both ends of every edge and both faces' normals. */
function turnLines (lines, q) {
  const v = new Vector3()
  for (const name of ['position', 'figOther', 'figN1', 'figN2']) {
    const attribute = lines.attributes[name]
    for (let i = 0; attribute.count > i; i += 1) {
      v.fromBufferAttribute(attribute, i).applyQuaternion(q)
      attribute.setXYZ(i, v.x, v.y, v.z)
    }
  }
  lines.computeBoundingBox()
  lines.computeBoundingSphere()
  return lines
}

/** inkNormal: per position, the sum of every normal that meets there, so a hull pushed along it never tears. */
export function addInkNormals (geometry) {
  const position = geometry.attributes.position
  const normal = geometry.attributes.normal
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  const span = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z, 1e-6)
  const q = 2e4 / span
  const key = placeKey(box.min, q)
  const keys = new Array(position.count)
  const sums = new Map()
  for (let i = 0; position.count > i; i += 1) {
    const own = keys[i] = key(position.getX(i), position.getY(i), position.getZ(i))
    let sum = sums.get(own)
    if (!sum) sums.set(own, sum = [0, 0, 0])
    sum[0] += normal.getX(i); sum[1] += normal.getY(i); sum[2] += normal.getZ(i)
  }
  const out = new Float32Array(position.count * 3)
  for (let i = 0; position.count > i; i += 1) {
    const [x, y, z] = sums.get(keys[i])
    const length = Math.hypot(x, y, z) || 1
    out[i * 3] = x / length; out[i * 3 + 1] = y / length; out[i * 3 + 2] = z / length
  }
  geometry.setAttribute('inkNormal', new BufferAttribute(out, 3))
  return geometry
}

// ---- outlines turned round y --------------------------------------------------------------------------------------

/** A cylinder's (or cone's) outline in (radius, y), from the bottom's middle round to the top's, and its rim corners. */
function rimOutline (rt, rb, h) {
  const points = [[0, -h / 2]]
  const corners = []
  if (rb > 0) { corners.push(points.length); points.push([rb, -h / 2]) }
  if (rt > 0) { corners.push(points.length); points.push([rt, h / 2]) }
  points.push([0, h / 2])
  return { points, corners }
}

/** The corner at points[i] of an outline: the unit ways to its two neighbours and the angle it opens. */
function cornerAt (points, i, closed) {
  const n = points.length
  const p = points[i]
  const prev = points[closed ? (i - 1 + n) % n : i - 1]
  const next = points[closed ? (i + 1) % n : i + 1]
  const ux = prev[0] - p[0]; const uy = prev[1] - p[1]; const lu = Math.hypot(ux, uy) || 1
  const wx = next[0] - p[0]; const wy = next[1] - p[1]; const lw = Math.hypot(wx, wy) || 1
  const opening = Math.acos(clamp((ux * wx + uy * wy) / (lu * lw), -1, 1))
  return { p, u: [ux / lu, uy / lu], w: [wx / lw, wy / lw], lu, lw, opening }
}

/**
 * The largest radius the listed corners can be rounded by: each fillet stays on its own half of an edge it shares with
 * another rounded corner (all of an edge it has to itself), with a little to spare.
 */
function roundLimit ({ points, corners }, closed = false) {
  let limit = Infinity
  const n = points.length
  for (const i of corners) {
    const c = cornerAt(points, i, closed)
    const shared = k => corners.includes(closed ? (k + n) % n : k)
    const room = Math.min(c.lu * (shared(i - 1) ? 0.5 : 1), c.lw * (shared(i + 1) ? 0.5 : 1))
    limit = Math.min(limit, room * Math.tan(c.opening / 2) * 0.95)
  }
  return Number.isFinite(limit) ? limit : 0
}

/**
 * An outline with the listed corners rounded by circular fillets of `radius`, each tangent to both edges it joins,
 * `steps` segments a fillet. (A right-angled rim gives the quarter circle the old rounded cylinder had.)
 */
function filleted (points, corners, radius, steps, closed = false) {
  const out = []
  points.forEach((vertexPoint, i) => {
    if (!corners.includes(i) || radius <= 0) { out.push(vertexPoint); return }
    const { p, u, w, opening } = cornerAt(points, i, closed)
    const back = radius / Math.tan(opening / 2) // from the corner to where the fillet meets each edge
    const a = [p[0] + u[0] * back, p[1] + u[1] * back]
    const b = [p[0] + w[0] * back, p[1] + w[1] * back]
    const bx = u[0] + w[0]; const by = u[1] + w[1]; const bl = Math.hypot(bx, by) || 1
    const out1 = radius / Math.sin(opening / 2) // the fillet's centre, out along the corner's bisector
    const centre = [p[0] + bx / bl * out1, p[1] + by / bl * out1]
    const from = Math.atan2(a[1] - centre[1], a[0] - centre[0])
    let sweep = Math.atan2(b[1] - centre[1], b[0] - centre[0]) - from
    while (sweep > Math.PI) sweep -= 2 * Math.PI
    while (sweep < -Math.PI) sweep += 2 * Math.PI
    for (let k = 0; k <= steps; k++) {
      const t = from + sweep * (k / steps)
      out.push([centre[0] + Math.cos(t) * radius, centre[1] + Math.sin(t) * radius])
    }
  })
  return out
}

/** A closed lathe profile, outward facing: ordered so the face normals point out, ends closed onto the axis. */
export function closedProfile (points, { open = false } = {}) {
  let list = points.map(([r, y]) => [Math.max(0, r), y])
  // Signed area of the profile closed along the axis, in (r, y): positive when it runs bottom to top on the outside.
  let area = 0
  const ring = [...list, [0, list[list.length - 1][1]], [0, list[0][1]]]
  for (let i = 0; ring.length > i; i += 1) {
    const [startX, startY] = ring[i]
    const [endX, endY] = ring[(i + 1) % ring.length]
    area += startX * endY - endX * startY
  }
  if (area < 0) list = list.reverse()
  if (!open && list[0][0] > 1e-6) list.unshift([0, list[0][1]])
  if (!open && list[list.length - 1][0] > 1e-6) list.push([0, list[list.length - 1][1]])
  return list
}

function latheGeometry (p, seg) {
  let profile = closedProfile(p.profile, { open: p.open })
  if (p.smooth && seg.along) {
    // A centripetal Catmull-Rom through the points, ends kept on the axis.
    const curve = new CatmullRomCurve3(profile.map(([r, y]) => new Vector3(r, y, 0)), false, 'centripetal')
    profile = curve.getSpacedPoints(seg.along).map(v => [Math.max(0, v.x), v.y])
    if (!p.open) { profile[0][0] = 0; profile[profile.length - 1][0] = 0 }
  }
  let geometry = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), seg.radial, 0, p.arc * DEG)
  if (p.arc < 360 && !p.open) {
    // Part of a turn: both cut faces closed by the profile itself.
    const n = profile.length
    const face = first => Array.from({ length: n }, (_, j) => new Vector3().fromBufferAttribute(geometry.attributes.position, first + j))
    const way = phi => new Vector3(Math.cos(phi), 0, -Math.sin(phi)) // the way the turn runs at phi
    geometry = withCaps(geometry, [flatCap(face(0), way(0).negate()), flatCap(face(seg.radial * n), way(p.arc * DEG))])
  }
  return p.smooth ? geometry : creased(geometry)
}

/** A torus, or part of one: a ring cut short has both ends closed by flat discs. */
function torusGeometry (p, seg) {
  const torus = new TorusGeometry(p.R, p.t, seg.radial, seg.tubular, p.arc * DEG)
  if (p.arc >= 360) return torus
  const position = torus.attributes.position
  const end = i => Array.from({ length: seg.radial }, (_, j) => new Vector3().fromBufferAttribute(position, j * (seg.tubular + 1) + i))
  const arc = p.arc * DEG
  return withCaps(torus, [flatCap(end(0), new Vector3(0, -1, 0)), flatCap(end(seg.tubular), new Vector3(-Math.sin(arc), Math.cos(arc), 0))])
}

/**
 * A flat face across a closed loop of points lying in one plane (a lathe's profile, a ring's end), facing `facing`,
 * with position, normal and uv.
 */
function flatCap (loop, facing) {
  const points = loop.filter((vertexPoint, k) => k === 0 || vertexPoint.distanceToSquared(loop[k - 1]) > 1e-18)
  if (points.length > 2 && points[0].distanceToSquared(points[points.length - 1]) < 1e-18) points.pop()
  const u = new Vector3(); const v = new Vector3()
  u.copy(Math.abs(facing.y) < 0.9 ? UNIT.y : UNIT.x).cross(facing).normalize()
  v.copy(facing).cross(u)
  const flat = points.map(vertexPoint => new Vector2(vertexPoint.dot(u), vertexPoint.dot(v)))
  const triangles = ShapeUtils.triangulateShape(flat, [])
  const positions = []; const normals = []; const uvs = []
  const ab = new Vector3(); const ac = new Vector3()
  for (const tri of triangles) {
    const [a, b, c] = tri.map(k => points[k])
    const order = ab.subVectors(b, a).cross(ac.subVectors(c, a)).dot(facing) < 0 ? [tri[0], tri[2], tri[1]] : tri
    for (const k of order) {
      positions.push(points[k].x, points[k].y, points[k].z)
      normals.push(facing.x, facing.y, facing.z)
      uvs.push(flat[k].x, flat[k].y)
    }
  }
  const cap = new BufferGeometry()
  cap.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  cap.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  cap.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  return cap
}

/** A geometry with flat caps (flatCap's, not indexed) added: one geometry, indexed when it was. */
function withCaps (geometry, caps) {
  if (geometry.index) for (const cap of caps) cap.setIndex(Array.from({ length: cap.attributes.position.count }, (_, k) => k))
  const out = mergeGeometries([geometry, ...caps])
  for (const g of [geometry, ...caps]) g.dispose()
  return out
}

// ---- round solids -------------------------------------------------------------------------------------------------

function ellipsoid ({ rx, ry, rz }, seg, half = false) {
  const geometry = half ? new SphereGeometry(1, seg.w, seg.h / 2, 0, Math.PI * 2, 0, Math.PI / 2) : new SphereGeometry(1, seg.w, seg.h)
  const position = geometry.attributes.position
  const normal = geometry.attributes.normal
  for (let i = 0; position.count > i; i += 1) {
    position.setXYZ(i, position.getX(i) * rx, position.getY(i) * ry, position.getZ(i) * rz)
    const nx = normal.getX(i) / rx; const ny = normal.getY(i) / ry; const nz = normal.getZ(i) / rz
    const length = Math.hypot(nx, ny, nz) || 1
    normal.setXYZ(i, nx / length, ny / length, nz / length)
  }
  return geometry
}

/** The top half of an ellipsoid, closed by a flat floor (a dome); with a shell it stays open, and the shell walls it. */
function halfEllipsoid (p, seg) {
  const dome = ellipsoid(p, seg, true)
  if (p.shell > 0) return dome
  // A disc facing down, on the dome's rim (its points fall on the rim's: both go round in seg.w, a multiple of four).
  const floor = new CircleGeometry(1, seg.w)
  floor.rotateX(Math.PI / 2)
  floor.scale(p.rx, 1, p.rz)
  const out = mergeGeometries([dome, floor])
  dome.dispose(); floor.dispose()
  return out
}

/** A wire along a curve, both ends closed by flat discs (a closed loop needs none). */
function cappedTube (curve, tubular, radius, radial, closed) {
  const tube = new TubeGeometry(curve, tubular, radius, radial, closed)
  if (closed) return tube
  const position = tube.attributes.position
  const ringSize = radial + 1
  const cap = (first, centre, facing) => {
    const positions = [centre.x, centre.y, centre.z]
    for (let j = 0; ringSize > j; j += 1) positions.push(position.getX(first + j), position.getY(first + j), position.getZ(first + j))
    const count = positions.length / 3
    const normals = []
    for (let i = 0; count > i; i += 1) normals.push(facing.x, facing.y, facing.z)
    const a = new Vector3(positions[3], positions[4], positions[5]).sub(centre)
    const b = new Vector3(positions[6], positions[7], positions[8]).sub(centre)
    const flip = a.cross(b).dot(facing) < 0
    const index = []
    for (let j = 1; j < ringSize; j++) index.push(...(flip ? [0, j + 1, j] : [0, j, j + 1]))
    const disc = new BufferGeometry()
    disc.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
    disc.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
    disc.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2))
    disc.setIndex(index.slice(0, (ringSize - 1) * 3))
    return disc
  }
  const start = cap(0, curve.getPointAt(0), curve.getTangentAt(0).negate())
  const end = cap(tubular * ringSize, curve.getPointAt(1), curve.getTangentAt(1))
  const merged = mergeGeometries([tube, start, end])
  tube.dispose(); start.dispose(); end.dispose()
  return merged
}

/** A helix round y: `turns` turns over `height`, centred on the origin, winding right-handed as it rises. */
class Helix extends Curve {
  constructor (radius, height, turns) {
    super()
    this.radius = radius; this.height = height; this.turns = turns
  }

  getPoint (t, out = new Vector3()) {
    const a = 2 * Math.PI * this.turns * t
    return out.set(this.radius * Math.sin(a), this.height * (t - 0.5), this.radius * Math.cos(a))
  }
}

/** Part of another curve, from its start to `share` of its length. */
class CurveStart extends Curve {
  constructor (curve, share) { super(); this.curve = curve; this.share = share }
  getPoint (t, out = new Vector3()) { return this.curve.getPointAt(Math.min(1, t * this.share), out) }
}

function arrowGeometry (p, seg) {
  const points = p.path.map(v3)
  const curve = points.length >= 3 ? new CatmullRomCurve3(points, false, 'centripetal') : new CatmullRomCurve3(points, false, 'catmullrom', 0)
  const length = curve.getLength() || 1e-6
  const head = Math.min(p.head, length * 0.5)
  const share = (length - head) / length
  const shaft = cappedTube(new CurveStart(curve, share), seg.tubular, p.r, seg.radial, false)
  const headBase = curve.getPointAt(share)
  const way = curve.getPointAt(1).sub(headBase)
  const reach = way.length()
  if (reach < 1e-9) way.copy(curve.getTangentAt(1)); else way.divideScalar(reach)
  // The head: a cone standing on the shaft's end, its point on the path's last point.
  const cone = new ConeGeometry(p.headR, Math.max(reach, 1e-4), seg.head, 1)
  cone.translate(0, Math.max(reach, 1e-4) / 2, 0)
  cone.applyQuaternion(new Quaternion().setFromUnitVectors(UNIT.y, way))
  cone.translate(headBase.x, headBase.y, headBase.z)
  const out = mergeGeometries([shaft, cone])
  shaft.dispose(); cone.dispose()
  return out
}

function polyhedronGeometry (p) {
  switch (p.faces) {
    case 4: {
      // Turned so it stands on a face with a point straight up.
      const g = new TetrahedronGeometry(p.r)
      return g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(1, 1, 1).normalize(), UNIT.y))
    }
    case 6: { const side = 2 * p.r / Math.sqrt(3); return new BoxGeometry(side, side, side) }
    case 12: return new DodecahedronGeometry(p.r)
    case 20: return new IcosahedronGeometry(p.r)
    default: return new OctahedronGeometry(p.r)
  }
}

// ---- flat outlines pushed into depth ------------------------------------------------------------------------------

/** An extrude's bevel: as written, else small for its depth and outline, never more than they can take. */
function extrudeBevel (node, extent) {
  return Math.max(0, Math.min(node.bevel ?? Math.min(node.depth * 0.16, extent * 0.05), node.depth * 0.45, extent * 0.2))
}

/**
 * Outlines ([{ outline: [[x, y], …], holes: [[[x, y], …]] }]) pushed into `total` depth along z, centred on z = 0. The
 * bevel is taken out of the outline and the depth, so the part is exactly the size written. `slits`: close them (filled).
 */
function extrudeShapes (loops, total, bevel, seg, slits = false) {
  const shapes = loops.map(({ outline, holes = [] }) => {
    const points = outline.map(([x, y]) => new Vector2(x, y))
    if (ShapeUtils.isClockWise(points)) points.reverse()
    const shape = new Shape(points)
    for (const hole of holes) {
      const ring = hole.map(([x, y]) => new Vector2(x, y))
      if (!ShapeUtils.isClockWise(ring)) ring.reverse()
      shape.holes.push(new Path(ring))
    }
    return shape
  })
  const depth = Math.max(total - 2 * bevel, total * 0.2)
  const geometry = new ExtrudeGeometry(shapes.length === 1 ? shapes[0] : shapes, {
    depth, steps: 1, curveSegments: seg.curve,
    bevelEnabled: bevel > 1e-5, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg.bevel
  })
  geometry.translate(0, 0, -depth / 2)
  return creased(slits && bevel > 1e-5 ? filled(geometry) : geometry)
}

/**
 * The faces are cut into triangles before the bevel moves their points, and three points on one line get none; moved, they
 * leave a slit (letters, whose points are many and near). Slits only: a thin plate whose bevel is wider than half of it has
 * other edges with one side, and filling those would cover what it leaves open.
 */
function filled (geometry) {
  const at = geometry.attributes.position, uv = geometry.attributes.uv, key = i => `${at.getX(i)} ${at.getY(i)} ${at.getZ(i)}`
  const single = new Map() // 'from to' → the corners there, for as long as nothing goes back along it
  for (let i = 0; i < at.count; i += 3) {
    const keys = [key(i), key(i + 1), key(i + 2)]
    for (let k = 0; k < 3; k++) {
      const a = keys[k], b = keys[(k + 1) % 3]
      if (a !== b && !single.delete(`${b}|${a}`)) single.set(`${a}|${b}`, [a, b, i + k, i + (k + 1) % 3])
    }
  }
  if (!single.size) return geometry
  const next = new Map([...single.values()].map(([a, b, i, j]) => [b, { to: a, corner: j }])), add = []
  while (next.size) {
    const [first] = next.keys(), ring = []
    for (let here = first; next.has(here);) { const { to, corner } = next.get(here); next.delete(here); ring.push(corner); here = to }
    const points = ring.map(corner => new Vector3().fromBufferAttribute(at, corner)), round = points.reduce((sum, p, k) => sum + p.distanceTo(points[(k + 1) % points.length]), 0)
    const faces = points.slice(2).map((_, k) => [0, k + 1, k + 2])
    const area = faces.reduce((sum, [a, b, c]) => sum + points[b].clone().sub(points[a]).cross(points[c].clone().sub(points[a])).length() / 2, 0)
    if (area < 0.01 * round * round) add.push(...faces.flat().map(k => ring[k]))
  }
  if (!add.length) return geometry
  const count = at.count
  for (const [name, { array, itemSize }] of [['position', at], ['uv', uv]]) {
    const more = new Float32Array(array.length + add.length * itemSize)
    more.set(array)
    add.forEach((corner, n) => { for (let k = 0; k < itemSize; k++) more[(count + n) * itemSize + k] = array[corner * itemSize + k] })
    geometry.setAttribute(name, new BufferAttribute(more, itemSize))
  }
  geometry.deleteAttribute('normal')
  if (geometry.groups.length) geometry.groups.at(-1).count += add.length
  return geometry
}

function extrudeGeometry (p, seg) {
  if (p.svg) {
    const loops = svgOutlines(p.svg, p.size, seg.curve)
    return extrudeShapes(loops.length ? loops : [{ outline: [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, y]) => [x * p.size, y * p.size]) }], p.depth, p.bevel, seg, true)
  }
  let outline = p.outline
  if (p.smooth && seg.along) {
    const curve = new CatmullRomCurve3(outline.map(([x, y]) => new Vector3(x, y, 0)), true, 'centripetal')
    outline = curve.getSpacedPoints(seg.along).slice(0, -1).map(v => [v.x, v.y])
  }
  return extrudeShapes([{ outline, holes: p.holes }], p.depth, p.bevel, seg)
}

/** A spur gear's rim: each tooth a trapezoid (wide at its root, narrower at its tip), flat lands between. */
function gearOutline ({ r, teeth, tooth }) {
  const root = r - tooth
  const pitch = 2 * Math.PI / teeth
  const at = (radius, angle) => [radius * Math.cos(angle), radius * Math.sin(angle)]
  const out = []
  for (let toothIndex = 0; teeth > toothIndex; toothIndex += 1) {
    const middle = toothIndex * pitch
    out.push(at(root, middle - pitch * 0.27), at(r, middle - pitch * 0.14), at(r, middle + pitch * 0.14), at(root, middle + pitch * 0.27))
  }
  return out
}

const circlePoints = (radius, count) => Array.from({ length: count }, (_, k) => [radius * Math.cos(2 * Math.PI * k / count), radius * Math.sin(2 * Math.PI * k / count)])

// ---- lofts ------------------------------------------------------------------------------------------------------

/**
 * A loft: cross-sections along x, skinned by three's LoftGeometry. Each section is a rounded box-to-oval outline in the
 * y-z plane (a superellipse whose exponent is `round`), lifted by `y` and narrowed towards its top by `taper`. With
 * `smooth`, every size runs between the sections on a monotone cubic, so a curve never overshoots its sections (a
 * wheel arch never dips below the sill); without, straight runs join the sections and the joins keep a hard edge.
 * The ring starts at the underside, so the seam LoftGeometry leaves sits out of sight. A section with no width or no
 * height closes that end to a point or a knife edge; any other end gets a flat cap.
 */
function loftGeometry (p, seg) {
  const sections = p.sections
  const xs = sections.map(s => s[0])
  const rows = []
  if (p.smooth && seg.along && sections.length > 2) {
    const channels = Array.from({ length: 5 }, (_, offset) => monotoneCubic(xs, sections.map(s => s[offset + 1])))
    const span = xs[xs.length - 1] - xs[0]
    for (let i = 0; xs.length - 1 > i; i += 1) {
      const steps = Math.max(2, Math.round(seg.along * (xs[i + 1] - xs[i]) / span))
      for (let k = 0; steps > k; k += 1) {
        const x = xs[i] + (xs[i + 1] - xs[i]) * (k / steps)
        rows.push([x, ...channels.map(at => at(x))])
      }
    }
    rows.push(sections[sections.length - 1])
  } else {
    rows.push(...sections)
  }
  const ring = section => Array.from({ length: seg.around }, (_, j) =>
    new Vector3(...loftPoint(section, -Math.PI / 2 + (2 * Math.PI * j) / seg.around)))
  const open = ([, w, h]) => !(w > 1e-6 && h > 1e-6)
  const rings = rows.map(ring)
  const geometry = new LoftGeometry(rings, { closed: true, capStart: !open(rows[0]), capEnd: !open(rows[rows.length - 1]) })
  const out = p.smooth ? geometry : creased(geometry)
  // Its form lines (blueprint.mjs buildEdges): a ring at every section written between its ends, and four lines along
  // it (its top, bottom and both sides: `around` is a multiple of four, so they fall on points).
  const quarter = seg.around / 4
  out.userData.form = { axis: 'x', rings: xs.slice(1, -1), points: rings.flatMap(points => [0, 1, 2, 3].map(k => points[k * quarter]).filter(Boolean).map(v => [v.x, v.y, v.z])) }
  return out
}

// ---- flat-faced solids --------------------------------------------------------------------------------------------

/** A right-angle ramp: full height at -x, nothing at +x, depth along z. Flat faces, wound outward. */
function wedgeGeometry (w, h, d) {
  const x0 = -w / 2; const startX = w / 2; const y0 = -h / 2; const startY = h / 2; const z0 = -d / 2; const startZ = d / 2
  const v = (x, y, z) => new Vector3(x, y, z)
  const faces = [
    [v(x0, y0, startZ), v(startX, y0, startZ), v(x0, startY, startZ)], // front
    [v(x0, y0, z0), v(x0, startY, z0), v(startX, y0, z0)], // back
    [v(x0, y0, z0), v(startX, y0, z0), v(startX, y0, startZ), v(x0, y0, startZ)], // bottom
    [v(x0, y0, z0), v(x0, y0, startZ), v(x0, startY, startZ), v(x0, startY, z0)], // tall side
    [v(x0, startY, z0), v(x0, startY, startZ), v(startX, y0, startZ), v(startX, y0, z0)] // slope
  ]
  return convexSolid(faces)
}

/** Flat-shaded solid from convex polygons, every triangle turned to face away from the centre. */
export function convexSolid (faces) {
  const centre = new Vector3()
  let count = 0
  for (const face of faces) for (const vertexPoint of face) { centre.add(vertexPoint); count++ }
  centre.divideScalar(count)
  const positions = []
  const normals = []
  const uvs = []
  const ab = new Vector3(); const ac = new Vector3(); const n = new Vector3(); const mid = new Vector3()
  for (const face of faces) {
    for (let i = 1; i < face.length - 1; i++) {
      let [a, b, c] = [face[0], face[i], face[i + 1]]
      n.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a)).normalize()
      mid.copy(a).add(b).add(c).divideScalar(3).sub(centre)
      if (n.dot(mid) < 0) { [b, c] = [c, b]; n.negate() }
      for (const vertexPoint of [a, b, c]) {
        positions.push(vertexPoint.x, vertexPoint.y, vertexPoint.z)
        normals.push(n.x, n.y, n.z)
        // A planar projection on the face's two widest axes: enough for the shader's grain and anisotropy.
        const ax = Math.abs(n.x); const ay = Math.abs(n.y); const az = Math.abs(n.z)
        if (ax >= ay && ax >= az) uvs.push(vertexPoint.z, vertexPoint.y)
        else if (ay >= az) uvs.push(vertexPoint.x, vertexPoint.z)
        else uvs.push(vertexPoint.x, vertexPoint.y)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  return geometry
}

function creased (geometry) {
  const out = toCreasedNormals(geometry, CREASE)
  if (out !== geometry) geometry.dispose()
  return out
}
