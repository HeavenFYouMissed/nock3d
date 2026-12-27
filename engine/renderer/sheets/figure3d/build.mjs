// build.mjs — a checked figure spec → a three.js scene graph that can pose itself at any moment. No WebGL here (it
// runs in node for the tests); index.mjs draws it.
//
// Each written part becomes one geometry (shared by every part with the same shape and sizes) drawn as instanced
// meshes: one instance per copy (repeat × around × flow), one batch per side of a mirror (a mirrored batch carries
// the reflection in its own matrix, so three turns its winding). Beside each solid batch sits the ink hull batch
// (same instances) and, for hollow parts, a stencil batch. Groups are plain Object3Ds, one per copy.
//
// A copy's matrix, in its parent's space:  mirror × around × repeat × orbit(t) × place(at, turn, scale) × own
// motion(t) × grow(t). Placement comes from `between`, a `link` (two parts' current origins) or a flow's path.
//
// Objects (a scene of several things, schema.mjs): each top-level group marked `object` hangs from its own holder,
// whose matrix the layout sets (layout.mjs) after the rest pose is measured: free objects stand apart by their boxes,
// attached ones hang from what they touch (and go where it goes), travellers' paths and orbits are kept out of the
// solid ones. The layout is worked out here every build, never written into the spec, so an edit cannot pile it up.
//
// Blueprint lines (blueprint.mjs): beside each batch sit two line batches on the same instances, the edges in front
// of the solids and the dashed ones behind. A part's edges are found once per shape (kept with its geometry); a
// rounded box, cylinder or bevelled extrude is drawn by the edges of its sharp version, one crisp line per edge. Each
// copy's drawing-in progress rides in the line batches' instance colour. In blueprint (state.drawIn) parts appear at
// full size and draw themselves in; in colour they grow and settle.
import { bindCast } from './acting.mjs'
import { runSteps } from './rebuild.mjs'
import {
  Box3, BufferGeometry, CatmullRomCurve3, DynamicDrawUsage, Euler, Group, InstancedBufferAttribute, InstancedMesh, LineCurve3, Matrix4, Object3D, Plane, Points, Quaternion, Vector3, Vector4
} from 'three'
import { BLUEPRINT, makeLineMaterial } from './blueprint.mjs'
import { RANGE } from '../../../shared/sheets/line-pacer.mjs'
import { includeDepthSlices, includeGeometry, liesInside } from './framing-points.mjs'
import { approxRadius, buildGeometry, geometryKey, PartTooDetailed, roughBox, segmentsFor, shapeAxis, shapeEdges, shapeParams, sharpParams } from './shapes.mjs'
import { createSolids } from './solid-parts.mjs'
import { cuttingHere } from './cutting.mjs'
import { castsShadow, disposeMaterial, makeHoleStencil, makeInk, makeSurface } from './materials.mjs'
import { makePatternDepth, patternPaint, patternReach, wornBy, wornEdges } from './patterns.mjs'
import { PATTERNS, readPattern } from './pattern-kinds.mjs'
import { readSteps } from './steps.mjs'
import { realFinish } from './finishes.mjs'
import { layOut, seeksEdges } from './real-surface.mjs'
import { metresIn, paintSize } from './real-size.mjs'
import { PRESETS } from './presets.mjs'
import { addLiquidSurface } from './liquid-material.mjs'
import { liquidLevel } from '../../../shared/sheets/water-contract.mjs'
import { materialKind, enclosureFinish } from './kinds.mjs'
import { displaySupport } from '../../../shared/sheets/cut-support.mjs'
import { enclosedWorkingParts } from './cut-interiors.mjs'
import { findNode } from './edit.mjs'
import { layoutObjectsSteps } from './layout.mjs'
import { contactOf, facingOf, ownAxisOf, settlePartsSteps } from './settle.mjs'
import { circuitFlags } from './circuit.mjs' // the electronics bench's check
import { assemblyTrack, carryPace, easeInOut, easeOut, flowPhase, growScale, marchPose, motionLength, motionPose, paceStarts, planReplay, POP, popScale, rideFrames, uprightFrames, rideTable, shrinkScale, writtenStarts } from './motion.mjs'
import { inStory, marchTurn, onceLength, planPlay, ready, resolveStory } from './story.mjs'
import { spreadPoints, spreadRows } from './kits.mjs'
import { flickerAt, seedOf } from './flicker.mjs'
import { PARKED_LAYER } from './joined.mjs'
import { MOVING_LAYER, STILL_LAYER } from './movers.mjs'
import { GLASS_COVERAGE_LAYER, GLASS_CUT_COVERAGE_LAYER, SEAM_CUT_LAYER, SEAM_LAYER } from './seams.mjs'
import { PLATFORM_SHADOW_LAYER, ROOM_LAYER, SHADOW_LAYER } from './shadow.mjs'
import { colorHex, LIMITS, motionsOf, resolveMaterial } from './schema.mjs'
import { createGround } from './ground.mjs'
import { attachmentIndex, axisVector, plain, placementScale, singleTurn, deltaOf, floorLift, ownBesides, rideDepth, ridersOf, sideDelta, writtenOn } from './assembly.mjs'
import { drapeParts } from './marks.mjs'
import { laidTube, makeWordsMaterial, makeZoneMaterial, wordsRibbon, zoneSheet } from './mark-shapes.mjs'
import { resolveRipple } from './ripple.mjs'
import { floodGeometry, riverGeometry, sheetGeometry, terrainField, terrainGeometry, terrainPoints } from './terrain.mjs'
import { makeTerrainPointsMaterial } from './terrain-points.mjs'
// Kit figures that walk, boats that bob, effects: rig.mjs, travel.mjs, effects.mjs.
import { rigLives, rigMatrix } from './rig.mjs'
import { advanceTravel } from './travel.mjs'
import { createEffects, effectLives } from './effects.mjs'

/** A travelling thing is followed only when its way leaves the box of every thing at rest, grown by this share of its longest side. */
const AWAY = 0.25
/** How long a part takes to go from its size and place before an edit to those after it (s). */
const MORPH = 0.8
/** Kits that dress a scene rather than make its subject (clouds over a runway, puffs of air): framing keeps the subject. */
const SCENERY_KITS = new Set(['cloud', 'storm', 'fog', 'puff'])
/** Finishes read from a part's words that a pattern cannot lie on (materials.mjs makeSurface). */
const NO_PATTERN = new Set(['glass', 'tinted-glass', 'glow', 'water'])
/** A piece first posed later than this (s) after its start grows in from that frame instead of popping in part-grown. */
const REBASE_LATE = 0.05

const DEG = Math.PI / 180
/** Real materials that show which way a part was worked: along it, or round it on a lathe. */
const LONG_GRAIN = new Set(['metal', 'wood', 'cloth', 'leather', 'skin', 'slab', 'plaster', 'wet'])
const AXIS = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) }
const UP = new Vector3(0, 1, 0)
// The side a cut takes away. "near" is the side toward the viewer and "far" the one away. "front" is the viewer's front
// too (+z), not the way a part points (+x).
const OPEN = { near: [0, 0, 1], far: [0, 0, -1], front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0], top: [0, 1, 0], bottom: [0, -1, 0] }
const DETAIL = { low: 0.6, normal: 1, high: 1.35 }

/** Which local axis (0 x, 1 y, 2 z) a geometry is longest along: wood grain runs that way. Rods (no geometry yet) are y. */
function longestSide (geometry) {
  if (!geometry) return 1
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const size = geometry.boundingBox.getSize(new Vector3())
  return size.x >= size.y && size.x >= size.z ? 0 : (size.y >= size.z ? 1 : 2)
}

/**
 * How a metal part was worked (materials.mjs `brush`): turned on a lathe round `axis` when its rim is round all the way
 * about that axis, else drawn along its longest side.
 */
function workedAs (geometry, axis) {
  const known = geometry?.userData.worked
  if (known) return known
  let worked = { axis: longestSide(geometry), turned: false }
  const at = 'xyz'.indexOf(axis)
  if (!geometry) worked = { axis: 1, turned: true } // a rod
  else if (at >= 0) {
    const { array, count, itemSize } = geometry.attributes.position
    const rim = new Array(12).fill(0)
    for (let k = 0; k < count; k++) {
      const u = array[k * itemSize + (at + 1) % 3]; const v = array[k * itemSize + (at + 2) % 3]
      const sector = Math.min(11, Math.floor((Math.atan2(v, u) / Math.PI + 1) * 6))
      rim[sector] = Math.max(rim[sector], Math.hypot(u, v))
    }
    if (Math.min(...rim) > Math.max(...rim) * 0.97) worked = { axis: at, turned: true }
  }
  if (geometry) geometry.userData.worked = worked
  return worked
}

/**
 * A frame that passes by what hangs in it and has not moved. Placing a tree the usual way calls on every mesh in it, a few
 * times a picture; with thousands of still parts that costs more than drawing them. What is placed comes out the same.
 */
const passed = new Matrix4()
function placeBelow (force) {
  let moved = force || this.matrixWorldNeedsUpdate
  if (this.matrixAutoUpdate) { passed.copy(this.matrix); this.updateMatrix(); moved ||= !passed.equals(this.matrix); this.matrixWorldNeedsUpdate = false }
  if (moved) {
    if (this.matrixWorldAutoUpdate) { if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); else this.matrixWorld.copy(this.matrix) }
    this.matrixWorldNeedsUpdate = false
  }
  for (const child of this.children) if (moved || child.matrixAutoUpdate || child.matrixWorldNeedsUpdate || child.children.length) child.updateMatrixWorld(moved)
}
const passing = object => { object.updateMatrixWorld = placeBelow; return object }

/** Thrown when a figure needs more vertices than the cap at this detail; index.mjs lowers detail and tries again. */
export class TooDetailed extends Error {
  constructor (vertices) { super(`figure: too detailed (${vertices} vertices; at most ${LIMITS.vertices})`); this.vertices = vertices }
}

const v3 = a => new Vector3(a[0], a[1], a[2])
const scaleOf = s => s === undefined ? new Vector3(1, 1, 1) : (Array.isArray(s) ? v3(s) : new Vector3(s, s, s))
const turnOf = node => new Quaternion().setFromEuler(new Euler(...(node.turn || [0, 0, 0]).map(d => d * DEG), 'XYZ'))
const alignedWith = (v, letter) => Math.abs(v.dot(AXIS[letter])) > 0.999

/**
 * place(at, turn, scale) as a matrix. `centre`: where a part's geometry sits in its own frame when it stretches about
 * that point rather than about its origin (scaleCentre).
 */
function placeMatrix (node, out = new Matrix4(), centre = null) {
  const q = new Quaternion().setFromEuler(new Euler(...(node.turn || [0, 0, 0]).map(d => d * DEG), 'XYZ'))
  const at = node.at ? v3(node.at) : new Vector3()
  const size = scaleOf(placementScale(node))
  if (!centre) return out.compose(at, q, size)
  // T(at) R · T(c) S T(-c): the part is sized about its own middle and stays where it was written.
  out.compose(at, q, new Vector3(1, 1, 1))
  return out.multiply(new Matrix4().makeTranslation(centre.x, centre.y, centre.z)).multiply(new Matrix4().makeScale(size.x, size.y, size.z)).multiply(new Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z))
}

// Shapes drawn through points the model wrote (shapes.mjs: the contract with placement): their geometry is not centred
// on `at`, so a scale about the origin would carry them away from where they were written.
const WRITTEN_POINTS = new Set(['tube', 'arrow', 'blob', 'patch', 'extrude', 'mesh'])

/** Where a scaled part's own middle is, when it is to stretch about that and not about its origin; null otherwise. */
function scaleCentre (node, geometry) {
  if (!geometry || node.between || node.link || !WRITTEN_POINTS.has(node.shape)) return null
  if (node.shape === 'extrude' && typeof node.svg === 'string') return null // an svg is centred on its middle already
  if (node.scale === undefined || scaleOf(placementScale(node)).toArray().every(v => v === 1)) return null
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const centre = geometry.boundingBox.getCenter(new Vector3())
  return centre.lengthSq() < 1e-12 ? null : centre
}

/**
 * Where a ring of copies with no centre given turns. Round its parent's origin, as written (blades round a hub that is
 * the group's middle, cabins round a wheel's), unless the part is written on or beside another part's axis, within its
 * own reach of it, away from that origin (fan blades at an engine, in a group whose middle is the whole plane's): then
 * round that part's axis, or the ring would hang as a loop far off the thing it belongs in.
 * Only a part with an axis along the ring's counts (a cylinder laid that way, a ring of its own); the part it is written
 * on first (blades on a hub turn round the hub, not round a box beside it: a jet engine's pylon).
 */
function aroundCentre (node, siblings = []) {
  const around = node.around
  if (!around || around.center || !Array.isArray(node.at)) return around?.center
  const a = 'xyz'.indexOf(around.axis || 'y')
  const across = at => [0, 1, 2].filter(i => i !== a).map(i => Number(at?.[i]) || 0)
  const [u, v] = across(node.at)
  const far = Math.hypot(u, v)
  let reach = 0
  try { reach = approxRadius(node.shape, shapeParams(node)) * Math.max(...scaleOf(node.scale).toArray()) } catch {}
  // Its own axis along the ring's axis (as that part is turned).
  const alongRing = other => {
    const own = ownAxisOf(other)
    return Boolean(own) && alignedWith(AXIS[own].clone().applyQuaternion(turnOf(other)), around.axis || 'y')
  }
  const slug = name => String(name ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const on = node.on !== undefined ? siblings.find(other => other !== node && (slug(other.id) === slug(node.on) || slug(other.name) === slug(node.on))) : null
  if (on) {
    const centre = [0, 0, 0]
    centre[a] = Number(node.at[a]) || 0
    ;[0, 1, 2].filter(i => i !== a).forEach((i, k) => { centre[i] = across(on.at)[k] })
    return centre
  }
  if (far < 1e-6) return undefined
  let best = null
  for (const other of siblings) {
    if (other === node || other.around || !Array.isArray(other.at) || !alongRing(other)) continue
    const [p, q] = across(other.at)
    const d = Math.hypot(p - u, q - v)
    if (d < Math.max(reach, far * 0.05) && d < far * 0.5 && (!best || d < best.d)) best = { d, p, q }
  }
  if (!best) return undefined
  const centre = [0, 0, 0]
  centre[a] = Number(node.at[a]) || 0
  ;[0, 1, 2].filter(i => i !== a).forEach((i, k) => { centre[i] = k ? best.q : best.p })
  return centre
}

/** Where a part or group stands in its parent's space, its first copy (geometry: for one drawn through written points and scaled). */
function partMatrix (node, geometry = null) {
  return node.between ? spanMatrix(v3(node.between[0]), v3(node.between[1])) : placeMatrix(node, new Matrix4(), scaleCentre(node, geometry))
}

/** The copies a node's spread, repeat and around make, as matrices in the parent's space (mirror and flow excluded). */
function arrayMatrices (node, siblings = []) {
  let rows = []
  const count = node.repeat?.count || 1
  // A row along a side (repeat.to) was set copy by copy on the surface (settle.mjs): its offsets are in repeat.row.
  const offset = k => node.repeat?.row?.[k] ?? (node.repeat?.step ? node.repeat.step.map(s => s * k) : [0, 0, 0])
  // Rings set round a tapering body (settle.mjs) are each as wide as the body where they stand: repeat.widen.
  const widen = node.repeat?.widen
  const at = node.at || [0, 0, 0]
  const wider = k => {
    const by = widen?.by?.[k]
    if (!by || by === 1) return null
    const s = ['x', 'y', 'z'].map(letter => letter === widen.axis ? 1 : by)
    return new Matrix4().makeTranslation(...at).multiply(new Matrix4().makeScale(...s)).multiply(new Matrix4().makeTranslation(-at[0], -at[1], -at[2]))
  }
  for (let k = 0; k < count; k++) {
    const row = new Matrix4().makeTranslation(...offset(k))
    if (node.repeat?.turn) {
      const rotation = turnOf({ turn: node.repeat.turn.map((angle, component) => (node.turn?.[component] || 0) + angle * k) }).multiply(turnOf(node).invert())
      row.multiply(new Matrix4().makeTranslation(...at))
        .multiply(new Matrix4().makeRotationFromQuaternion(rotation))
        .multiply(new Matrix4().makeTranslation(...at.map(value => -value)))
    }
    const w = wider(k)
    rows.push(w ? row.multiply(w) : row)
  }
  if (node.spread) {
    // Each copy stands on its own spot of the area, turned a little for a scatter: spot × repeat × around × place.
    const shrink = node.spread.size ? new Matrix4().makeScale(node.spread.size, node.spread.size, node.spread.size) : null
    const spots = spreadPoints(node.spread).map(([x, y, z, yaw, own = 1]) => { const m = new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4().makeRotationY(yaw * DEG)); if (own !== 1) m.scale(new Vector3(own, own, own)); return shrink ? m.multiply(shrink) : m })
    rows = spots.flatMap(spot => rows.map(row => spot.clone().multiply(row)))
  }
  if (!node.around) return rows
  const { count: n, axis = 'y', arc = 360 } = node.around
  const center = aroundCentre(node, siblings) || [0, 0, 0]
  const step = Math.abs(arc) >= 360 ? arc / n : (n > 1 ? arc / (n - 1) : 0)
  const out = []
  for (let k = 0; k < n; k++) {
    const turn = new Matrix4().makeTranslation(...center)
      .multiply(new Matrix4().makeRotationAxis(AXIS[axis], step * k * DEG))
      .multiply(new Matrix4().makeTranslation(-center[0], -center[1], -center[2]))
    for (const row of rows) out.push(turn.clone().multiply(row))
  }
  return out
}

const mirrorMatrix = axis => new Matrix4().makeScale(axis === 'x' ? -1 : 1, axis === 'y' ? -1 : 1, axis === 'z' ? -1 : 1)

/**
 * What moves of its own accord with no `move` written (an effect, a boat's bob, a flag, a figure's fall) gets a 'live'
 * motion, so the motion clock runs for it, it starts on its beat, and a Play restarts it. motion.mjs draws nothing for it.
 */
const liveMotion = node => node.actor ? { type: 'live', period: 4 } : node.wind && node.shape === 'plant' ? { type: 'live', period: 7 } : node.liquid ? { type: 'live', period: Math.max(4, node.liquid.seconds || 0), liquid: node.liquid } : node.effect ? effectLives(node) : rigLives(node.rig) ? { type: 'live', period: 4 } : null
const withLive = (node, motions) => { const live = liveMotion(node); return live ? [...motions, live] : motions }

/** Matrix that puts a y-axis part from a to b (its middle at the midpoint, its length along the line). */
function spanMatrix (a, b, out = new Matrix4(), lengthScale = 1) {
  const dir = new Vector3().subVectors(b, a)
  const length = dir.length() || 1e-6
  const q = new Quaternion().setFromUnitVectors(UP, dir.divideScalar(length))
  return out.compose(new Vector3().addVectors(a, b).multiplyScalar(0.5), q, new Vector3(1, lengthScale, 1))
}

/**
 * How a turned node's spin, pivot and slide go, by the letter written; null when the node is not turned (then the
 * object's axes and its own agree): a motion's axis is the object's x, y or z, whatever turn the part has. A part with an axis of
 * its own (ownAxisOf) spins and slides along that axis when either letter names it: its own letter (a crankshaft turned
 * to lie along x, spun about "y"; a piston in a leaning bank sliding along "y") or the
 * object's letter it lies along (that part, "x"). Any other letter is the object's axis through the part's origin.
 * → { spin: { x|y|z: { axis } (in the part's own space) | { into, back } (the object's axis: back · turn · into) },
 *     slide: { x|y|z: Vector3 (in the part's own space, its scale undone) } }
 */
function motionAxes (node) {
  if (node.between || !node.turn || node.turn.every(d => Math.abs(d) < 1e-9)) return null
  const turn = turnOf(node)
  const own = ownAxisOf(node)
  const ownWay = own ? (node.axis ? axisVector(node.axis) : AXIS[own].clone()).applyQuaternion(turn) : null
  // The part's turn and scale (its place without the move): the object's axes are taken into its own space by it.
  const into = new Matrix4().compose(new Vector3(), turn, scaleOf(placementScale(node)))
  const back = into.clone().invert()
  const spin = {}
  const slide = {}
  for (const letter of ['x', 'y', 'z']) {
    const alongOwn = own && (letter === own || alignedWith(ownWay, letter))
    // The object's letter turns the way that axis points (a part lying back to front still spins as "x" says).
    const way = alongOwn ? AXIS[own].clone().multiplyScalar(letter !== own && ownWay.dot(AXIS[letter]) < 0 ? -1 : 1) : null
    spin[letter] = alongOwn ? { axis: way } : { into, back }
    slide[letter] = alongOwn ? way.clone().divide(scaleOf(placementScale(node))) : AXIS[letter].clone().applyMatrix4(back)
  }
  return { spin, slide }
}

/**
 * A glowing part whose light is not steady (flicker.mjs): its shape, shared, with a brightness and a warmth for each copy.
 * `now`: what each copy's lamp reads too (lamps.mjs).
 */
function flickering (shared, count, name) {
  const geometry = new BufferGeometry(), values = new InstancedBufferAttribute(new Float32Array(count * 2), 2)
  geometry.index = shared.index
  Object.assign(geometry.attributes, shared.attributes)
  geometry.setAttribute('figFlick', values.setUsage(DynamicDrawUsage))
  for (const group of shared.groups) geometry.addGroup(group.start, group.count, group.materialIndex)
  geometry.userData = shared.userData
  geometry.boundingBox = shared.boundingBox
  geometry.boundingSphere = shared.boundingSphere
  const seeds = Array.from({ length: count }, (_, k) => seedOf(`${name} ${k}`)), now = []
  const flicker = { geometry, now, at (kind, t) {
    seeds.forEach((seed, k) => { now[k] = flickerAt(t === null ? 0 : kind, seed, t); values.setXY(k, now[k].light, now[k].warm) })
    values.needsUpdate = true
  } }
  flicker.at(0, null)
  return flicker
}

/** The pose a node's own motions (spin, slide, pulse) add, as a matrix, plus its glow, orbit and advance. */
function ownMotion (motions, tau, out = new Matrix4(), calm = false, axes = null, contact = null, clock = tau) {
  out.identity()
  if (!motions.length) return { matrix: out, scale: 1, glow: 1, orbit: null, advance: null, march: null }
  const pose = motionPose(motions, tau, calm, clock)
  for (const s of pose.slide) out.multiply(new Matrix4().makeTranslation(...(axes?.slide[s.axis] || AXIS[s.axis]).clone().multiplyScalar(s.offset).toArray()))
  for (const s of pose.spin) {
    const hinge = contact && s.once ? contact : null
    if (hinge) out.multiply(new Matrix4().makeTranslation(...hinge))
    const way = axes?.spin[s.axis]
    const turn = new Matrix4().makeRotationAxis(way?.axis || AXIS[s.axis], s.angle)
    if (way?.into) out.multiply(way.back).multiply(turn).multiply(way.into)
    else out.multiply(turn)
    if (hinge) out.multiply(new Matrix4().makeTranslation(...hinge.map(value => -value)))
  }
  for (const { turn } of pose.track) if (turn.some(Boolean)) out.multiply(new Matrix4().makeRotationFromEuler(new Euler(...turn.map(v => v * DEG), 'XYZ')))
  let orbit = null
  for (const o of pose.orbit) {
    const m = new Matrix4().makeTranslation(...o.center).multiply(new Matrix4().makeRotationAxis(AXIS[o.axis], o.angle)).multiply(new Matrix4().makeTranslation(-o.center[0], -o.center[1], -o.center[2]))
    orbit = orbit ? orbit.multiply(m) : m
  }
  return { matrix: out, scale: pose.scale, glow: pose.glow, orbit, advance: pose.advance, march: pose.march }
}

/**
 * Caches one mounted figure keeps across its edits, so a new version of the figure reuses the geometry, materials and
 * cut plane of the last one (and costs nothing to swap in). Disposed by the mount, once, at the end.
 */
export function createCaches () {
  const cutPlane = new Plane(new Vector3(0, 1, 0), 1e6)
  const caches = {
    geometries: new Map(), materials: new Map(), inks: new Map(), lines: new Map(), cutSerial: 0, holeStencil: null, patternDepth: null, puffs: new Map(), cutPlane, planes: [cutPlane],
    settle: {}, // settle.mjs: placed shapes and each part's check, kept between builds
    /** Frees whatever none of `keep` (controllers still on screen) uses. */
    prune (keep) {
      const used = new Set()
      for (const controller of keep) {
        for (const leaf of controller.leaves) { used.add(leaf.geometry); used.add(leaf.material) }
        controller.root.traverse(node => {
          for (const material of [node.material].flat()) if (material) used.add(material)
        })
      }
      for (const [key, geometry] of caches.geometries) if (!used.has(geometry)) { geometry.userData.lines?.dispose(); geometry.userData.formLines?.dispose(); geometry.dispose(); caches.geometries.delete(key) }
      for (const [key, material] of caches.materials) if (!used.has(material) && !key.startsWith('joined:')) { // (those few come back after every change: joined.mjs)
        disposeMaterial(material); caches.materials.delete(key) }
      for (const cache of [caches.inks, caches.lines]) for (const [key, material] of cache) if (!used.has(material)) { material.dispose(); cache.delete(key) }
    },
    dispose () {
      for (const geometry of caches.geometries.values()) { geometry.userData.lines?.dispose(); geometry.userData.formLines?.dispose(); geometry.dispose() }
      for (const material of caches.materials.values()) disposeMaterial(material)
      for (const material of caches.inks.values()) material.dispose()
      for (const material of caches.lines.values()) material.dispose()
      caches.holeStencil?.dispose()
      caches.patternDepth?.dispose()
      for (const material of caches.puffs.values()) material.dispose()
      caches.geometries.clear(); caches.materials.clear(); caches.inks.clear(); caches.lines.clear(); caches.puffs.clear(); caches.holeStencil = null; caches.patternDepth = null
      caches.settle = {}
    }
  }
  return caches
}

const MESHES = ['solid', 'ink', 'under', 'stencil', 'lines', 'hidden', 'linesHalo', 'hiddenHalo', 'points']

/**
 * The room a figure takes, told before any of it is built for the screen: the corners [x, y, z] of every part's box, each
 * copy's, in the coarsest shapes and the starting pose. For a camera that has to stand right while a big model still comes
 * in. What is only known once it is built is left out (a part laid on another, a link, what moves away). `figure`:
 * parseFigure's. Its `radius` is what the parts will be drawn as fine by (roughRadiusOf), for the stages of a first drawing.
 */
export function roomCorners (figure) {
  const out = [], boxes = new Map(), at = new Vector3()
  const boxOf = node => {
    const params = shapeParams(node, node.between ? v3(node.between[0]).distanceTo(v3(node.between[1])) : undefined), key = geometryKey(node.shape, params, {})
    if (!boxes.has(key)) boxes.set(key, roughBox(node.shape, params))
    return boxes.get(key)
  }
  const gather = (list, from) => {
    for (const node of list) {
      if (node.on !== undefined || node.link || node.effect || SCENERY_KITS.has(node.kit)) continue
      let box = null
      if (!node.group) { try { box = boxOf(node) } catch { continue } }
      const place = partMatrix(node, box && { boundingBox: box }), copies = arrayMatrices(node, list)
      if (node.mirror) copies.push(...copies.map(copy => mirrorMatrix(node.mirror).multiply(copy)))
      for (const copy of copies) {
        const here = from.clone().multiply(copy).multiply(place)
        if (node.group) gather(node.group, here)
        else for (let k = 0; k < 8; k++) out.push(at.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).applyMatrix4(here).toArray())
        if (node.solid?.join) gather(node.solid.join, here)
      }
    }
  }
  gather(figure.parts || [], new Matrix4())
  return Object.assign(out, { radius: roughRadiusOf(figure.parts || []) })
}

/** How far a figure reaches from its middle, roughly, told from what is written: parts are drawn finer or coarser by their share of it. */
function roughRadiusOf (parts) {
  let radius = 1e-3
  const walk = (list, origin, scale) => {
    for (const node of list) {
      if (node.backdrop) continue
      const at = node.at ? v3(node.at).multiplyScalar(scale).add(origin) : origin.clone()
      const s = scale * Math.max(...scaleOf(node.scale).toArray())
      const area = node.spread ? spreadPoints(node.spread).reduce((far, [x, , z]) => Math.max(far, Math.hypot(x, z)), 0) * scale : 0
      const spread = (node.repeat?.step ? v3(node.repeat.step).length() * (node.repeat.count - 1) * scale : 0) + area
      if (node.group) { walk(node.group, at, s); continue }
      let r = 1
      try { r = approxRadius(node.shape, shapeParams(node, node.between ? v3(node.between[0]).distanceTo(v3(node.between[1])) : (node.link ? 1 : undefined))) } catch {}
      const centre = node.between ? v3(node.between[0]).add(v3(node.between[1])).multiplyScalar(0.5) : at
      radius = Math.max(radius, centre.length() + r * s + spread + (node.around ? at.length() : 0))
    }
  }
  walk(parts, new Vector3(), 1)
  return radius
}

/**
 * Builds the figure. `figure` is parseFigure's output; `look` the shared uniforms (materials.mjs createLook).
 * Returns the controller index.mjs drives: { root, schedule(beat, now), update(now, motionTime), … }.
 */
export function buildFigure (figure, look, options) {
  return runSteps(buildFigureSteps(figure, look, options))
}

export function * buildFigureSteps (figure, look, { detail = 1, caches = null, settle = true, pop = false, compactYaw = null, engine = null, mark = null, prefix = null, before = null, whole = false, least = 0 } = {}) {
  let source = figure
  const factor = (DETAIL[figure.detail || 'normal'] || 1) * detail
  // A terrain board's land (terrain.mjs), made once; what rides on the ground (a route's line, marks.mjs) is laid on it.
  const terrainCells = Math.round(Math.min(160, Math.max(48, 128 * factor)))
  const landField = figure.board?.terrain ? terrainField(figure.board.terrain, figure.board.size, figure.board.at || [0, 0], terrainCells) : null
  const [landX, landZ] = figure.board?.at || [0, 0]
  const landAt = (x, z) => landField ? Math.max(landField.heightAt(x - landX, z - landZ), landField.waterAt(x - landX, z - landZ)) : 0
  {
    const laid = drapeParts(figure.parts, landAt)
    if (laid !== figure.parts) figure = { ...figure, parts: laid }
  }
  // What the marks' own shapes are laid on (mark-shapes.mjs), for their cache keys.
  const landKey = landField ? JSON.stringify([figure.board.terrain, figure.board.size, figure.board.at || null, landField.nx, landField.waiting, landField.pictureRevision]) : 'flat'
  // Groups written as one solid (join: true) become one part before anything measures them (solid-parts.mjs).
  const solids = createSolids({ arrayMatrices, mirrorMatrix, partMatrix, buildShape: (shape, params, segments) => buildGeometry(shape, params, segments), segmentsFor, sharpParams })
  {
    const welded = solids.weld(figure.parts)
    if (welded !== figure.parts) figure = { ...figure, parts: welded }
  }
  const root = passing(new Group())
  root.name = 'figure'
  const ownCaches = !caches
  caches ||= createCaches()
  const { geometries, materials, inks } = caches
  const cutPlane = new Plane(new Vector3(0, 1, 0), 1e6)
  const planes = [cutPlane]
  const leaves = [] // one per written part per group copy: { node, eff, batches, … }
  const frames = [] // one per group copy
  const effectEntries = [] // the effects written, each with its frames (createEffects below)
  const named = new Map() // lower-case name → entry (links and flows find parts by name)
  const byId = new Map() // id → { id, name, label, beat, kind, parentId, node, leaves: [], frames: [], shown: false }
  const cutSpec = figure.cut || null
  const namedCut = new Set()
  let hasHoles = false
  let order = prefix?.order ?? 0

  // How many trees and rocks there are: the more, the coarser each is kept (what is seen of them goes by how near they are,
  // woods.mjs).
  let plants = 0
  const countPlants = list => { for (const node of list || []) { if (node.group) countPlants(node.group); else if (node.shape === 'plant') plants += node.spread?.share ? Math.ceil(node.spread.count / node.spread.share[1]) : 1 } }
  countPlants(figure.parts)
  const plantFine = own => own === 'near' && plants > 8 || own === 'mid' && plants > 90 || factor < 0.8 ? (own === 'near' && plants <= 90 && factor >= 0.5 ? 'mid' : 'far') : own

  // Pass 0: a rough size of the figure, so small parts get fewer segments than big ones. (`least`: that of the whole, while
  // only some of it is given: what stands is then drawn once, as fine as it will be, and goes on into the next stage.)
  let roughRadius = Math.max(roughRadiusOf(figure.parts), least)
  // A larger scene can change old tessellation, form lines and hidden dashes.
  if (prefix && roughRadius > prefix.radius) return null
  if (prefix) roughRadius = prefix.radius

  // The ground can ripple (ripple.mjs: a pin, an explosion, anything that says ripple): a board's slab, tiles and water
  // are drawn as blocks cut into cells (terrain.mjs sheetGeometry) and their materials and lines ride the ripple.
  const rippling = hasRipple(figure.parts)
  // A board's materials and lines are the rippling kind whenever there is a board, ripple or not: a ripple coming later
  // then compiles nothing and holds nothing up. With no ripple running it changes nothing.
  const rippleReady = rippling || Boolean(figure.board)
  const holeTest = (() => { let found = false; const walk = list => { for (const n of list) { if (n.cut === 'hole') found = true; if (n.group) walk(n.group) } }; walk(figure.parts); return found })()
  hasHoles = holeTest

  // A terrain board's land and water (terrain.mjs), made from the one field the board's parts all carry.
  const fieldOf = node => terrainField(node.terrain, [node.size[0], node.size[2]], [node.at[0], node.at[2]], terrainCells)
  let terrain = null // the field, once the land is made (ground.mjs stands things on it)
  const terrainFor = node => {
    const field = fieldOf(node)
    terrain = field
    const key = `terrain:${JSON.stringify([node.terrain, node.size, node.at, field.nx, node.water || null, field.pictureRevision])}`
    let made = geometries.get(key)
    if (made) return made
    if (!node.water) made = terrainGeometry(field)
    else if (node.water.kind === 'sea') made = floodGeometry(field, field.sea)
    else if (node.water.kind === 'lake') {
      const lake = field.lakes[node.water.k]
      made = floodGeometry(field, lake.level, (x, z) => Math.hypot(x - lake.x, z - lake.z) < lake.size * 1.3)
    } else made = riverGeometry(field.rivers[node.water.k])
    geometries.set(key, made)
    return made
  }
  // A mark's shapes laid on the ground (marks.mjs, mark-shapes.mjs): a border's dashes, a zone's glow, a line's words.
  const marked = (key, make) => {
    let made = geometries.get(key)
    if (!made) { made = make(); geometries.set(key, made) }
    return made
  }
  const groundFor = node => {
    const [ox, oy, oz] = node.lay || [0, 0, 0]
    return (x, z) => landAt(x + ox, z + oz) - oy + (node.drape || 0)
  }
  const geometryFor = (node, length) => {
    if (node.terrain && node.board) return terrainFor(node)
    if (node.drape !== undefined && node.shape === 'tube' && node.path) return marked(`laid:${JSON.stringify([node.path, node.radius, node.dash || null, Boolean(node.closed)])}`, () => laidTube(node.path, node.radius, { dash: node.dash, closed: node.closed }))
    if (node.zone) {
      return marked(`zone:${JSON.stringify([node.zone, node.drape, node.lay || null, landKey])}`, () => {
        const xs = node.zone.corners.map(p => p[0]); const zs = node.zone.corners.map(p => p[1])
        const small = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs))
        return zoneSheet(node.zone.corners, groundFor(node), { cell: Math.max(0.06, small / 28), soft: Math.max(0.05, small * 0.22) })
      })
    }
    if (node.words) return marked(`words:${JSON.stringify([node.words, node.drape, node.lay || null, landKey])}`, () => wordsRibbon(node.words.text, node.words.line, groundFor(node), node.words))
    if (rippling && node.board && node.shape === 'box') {
      const [w, h, d] = node.size
      const cells = Math.round(Math.min(96, Math.max(16, 64 * factor)))
      const key = `sheet:${w}:${h}:${d}:${cells}`
      let sheet = geometries.get(key)
      if (!sheet) { sheet = sheetGeometry({ w, h, d, cells }); geometries.set(key, sheet) }
      return sheet
    }
    const params = shapeParams(node, length)
    const r = approxRadius(node.shape, params) * Math.max(...scaleOf(node.scale).toArray())
    if (node.solid) return solidFor(node, length)
    // A crowd's pieces (a kit of many: sixty toy soldiers of ten pieces each) take the fewest segments: each is a few
    // pixels across, and every vertex is drawn once per copy.
    const crowd = (node.spread?.count || 1) > 4
    const f = crowd ? 0.01 : factor * Math.min(1.2, Math.max(0.35, 0.4 + 0.8 * Math.sqrt(r / roughRadius)))
    const segments = node.shape === 'plant' ? { fine: plantFine(params.fine) } : segmentsFor(node.shape, params, f)
    const key = geometryKey(node.shape, params, segments)
    let geometry = geometries.get(key)
    if (!geometry) {
      // One part past the kernel's own limit makes the whole figure try again at a lower detail (index.mjs).
      try { geometry = buildGeometry(node.shape, params, segments) } catch (error) { throw error instanceof PartTooDetailed ? new TooDetailed(error.vertices) : error }
      geometries.set(key, geometry)
    }
    // Its lines, found once per shape (shapes.mjs shapeEdges: on its sharp version, rims only on round shapes, and the
    // form lines a curved body draws when it is one of the figure's big parts, attachBatches).
    if (!geometry.userData.lines) {
      Object.assign(geometry.userData, shapeEdges(node.shape, params, segments, geometry))
      geometry.userData.fillet = params.round || params.bevel || 0
    }
    return geometry
  }
  /** A part's shape once it is cut (solid-parts.mjs): kept by what it is made of, like any other. */
  function solidFor (node, length) {
    // Not finer or coarser by its share of the scene, as other parts are: moving one would cut every other one again.
    const f = Math.round(factor * 10) / 10 || 0.05
    const key = solids.keyOf(node, length, f)
    let geometry = geometries.get(key)
    if (geometry) return geometry
    try { geometry = solids.shapeOf(node, length, f, key, () => { const { solid, ...plain } = node; return geometryFor(solid.of ? { ...plain, solid: solid.of } : plain, length) }) } catch (error) { throw error instanceof PartTooDetailed ? new TooDetailed(error.vertices) : error }
    if (cuttingHere()) geometries.set(key, geometry) // else it is uncut for now (cutting.mjs)
    return geometry
  }
  /** Whether a part draws its form lines: a body that matters (not a crowd's piece, a traveller or a thin rod). */
  const wantsForm = (leaf, geometry) => {
    if (!geometry.userData.formLines || leaf.eff.wire !== undefined || leaf.flow || leaf.copies.length > 8 || leaf.node.board || leaf.eff.scenery) return false
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const size = geometry.boundingBox.getSize(new Vector3()).multiply(scaleOf(leaf.node.scale))
    const big = Math.max(size.x, size.y, size.z)
    const girth = [size.x, size.y, size.z].sort((a, b) => a - b)[1] // the middle size: a fuselage's width, a rod's thickness
    return big > roughRadius * 0.24 && girth > roughRadius * 0.08
  }

  const activeCuts = new Set()
  const partCuts = new Map()
  const cutScope = ++caches.cutSerial
  const sceneSection = { key: `scene:${cutScope}`, planes, look: { ...look, uCutPlane: { value: new Vector4(0, 1, 0, 1e6) }, uCutOn: { value: 0 } } }
  const sectionFor = cut => {
    if (cut === true && cutSpec) return sceneSection
    if (!cut || typeof cut !== 'object') return null
    const key = JSON.stringify(cut)
    if (!partCuts.has(key)) {
      const plane = new Plane()
      partCuts.set(key, { key: `${cutScope}:${key}`, spec: cut, planes: [plane], look: { ...look, uCutPlane: { value: new Vector4() }, uCutOn: { value: 1 } }, at: cut.at ?? 0 })
    }
    const section = partCuts.get(key)
    activeCuts.add(section)
    return section
  }
  const lineFor = (clipped, hidden, glow, fine, halo = false, faint = false, fade = false, ripple = false, section = null) => {
    const key = `${section?.key || ''}:${clipped ? 'clip' : 'whole'}:${hidden ? 'hidden' : 'seen'}:${glow ? 'glow' : 'plain'}:${fine ? 'fine' : 'edges'}${faint ? ':faint' : ''}${fade ? ':fade' : ''}${ripple ? ':ripple' : ''}:${halo ? 'halo' : 'line'}`
    if (!caches.lines.has(key)) caches.lines.set(key, makeLineMaterial(look, { planes: section?.planes || (clipped ? planes : null), hidden, glow, fine, halo, faint, fade, ripple }))
    return caches.lines.get(key)
  }

  // Only animated finishes need an independent material, including across
  // prepared versions and a departing scene which can still be drawing.
  const painted = new Set()
  if (engine) for (const op of figure.program || []) if (op.kind === 'act') {
    for (const t of op.tracks) if (t.keys && ['color', 'glow', 'opacity', 'roughness', 'metalness'].some(k => t.keys[k])) painted.add(t.who)
  }
  function paintKey (id) {
    if (painted.size) for (let e = byId.get(id); e; e = byId.get(e.parentId)) if (painted.has(e.id)) return '#act/' + root.id + '/' + id
    return ''
  }
  const materialFor = (eff, nodeKey, pulseGlow, geometry, node = {}, flush = false, enclosedWater = false) => {
    // A zone's glow and a line's words: shaders of their own, one per mark (each draws in on its own).
    if (node.zone || node.words) {
      const color = colorHex(eff.color) || '#7FE3FF'
      const key = `${node.zone ? 'zone' : 'words'}#${nodeKey}#${color}#${node.words?.text || ''}`
      let material = materials.get(key)
      if (!material) { material = node.zone ? makeZoneMaterial(look, color) : makeWordsMaterial(look, color, geometry); materials.set(key, material) }
      return { material, mode: 'solid', preset: 'glow' }
    }
    // A pattern (patterns.mjs) is paint on a solid finish: with no material written, a part that wears one takes the
    // pattern's finish, and a "window tower" is a building, not glass.
    const pattern = geometry && node.shape !== 'plant' && !node.board && !node.liquid && !eff.scenery ? readPattern(eff.pattern, colorHex) : null
    // No material written: the finish comes from the words the part already has (its colour and name, kinds.mjs).
    const resolved = node.film && node.shape === 'box' ? { preset: 'glow' } : eff.material == null
      ? { preset: materialKind({ color: eff.color, name: node.name, parentName: eff.hint, board: Boolean(node.board) }) }
      : resolveMaterial(eff.material) || { preset: 'matte' }
    if (pattern && eff.material == null) resolved.preset = PATTERNS[pattern.kind].finish || (NO_PATTERN.has(resolved.preset) ? 'satin' : resolved.preset)
    // paint:<colour> names its colour outright, so it wins over a colour set on the part or a group above it.
    const color = resolved.paint || colorHex(eff.color) || (node.film && node.shape === 'box' ? '#cfe0ff' : null)
    const section = sectionFor(eff.cut)
    const mode = eff.cut === 'hole' ? 'hole' : (section || (eff.cut === true && cutSpec) ? 'section' : 'solid')
    const spec = { preset: resolved.preset, color, inside: colorHex(eff.inside), mode, flat: Boolean(eff.flat), ...(node.board || eff.scenery ? { fade: true } : {}), ...(eff.scenery ? { scenery: true } : {}), ...(rippleReady && (node.board || node.drape !== undefined) ? { ripple: true } : {}), ...(node.terrain && !node.water && node.terrain.look !== 'points' ? { vertexColors: true } : {}), ...(node.liquid ? { liquid: node.liquid } : {}) }
    if (enclosedWater) spec.enclosedWater = true
    if (mode === 'solid' && !spec.fade && enclosureFinish(node.name, eff.hint, resolved.preset)) spec.enclosure = true
    if (node.reflects && mode === 'solid') spec.reflects = String(nodeKey)
    if (PRESETS[resolved.preset]?.grain) spec.grain = longestSide(geometry)
    if (PRESETS[resolved.preset]?.nature) {
      // The kits' own shapes are to one scale; another part's grain goes by its size (a metre or so of it, guessed).
      if (node.shape !== 'plant' && !node.board && geometry) spec.natureSize = Math.round(geometry.boundingSphere.radius * 10) / 10 || 0.1
      if (PRESETS[resolved.preset].nature === 'bark' && node.shape !== 'plant' && shapeAxis(node) !== 'y') spec.natureAlong = shapeAxis(node)
      if (node.wind && node.shape === 'plant') spec.wind = node.wind
    }
    if (PRESETS[resolved.preset]?.brush) spec.brush = workedAs(geometry, shapeAxis(node))
    if (PRESETS[resolved.preset]?.surface && eff.surface) spec.surface = eff.surface
    // A detail flush on its parent (a grille on a deck) shares its parent's face: with the same depth nudge the two
    // tie and the detail flickers. Its own material sits nearer than solids do (materials.mjs makeSurface `flush`).
    if (flush && mode === 'solid') spec.flush = true
    if (eff.flicker && mode === 'solid' && PRESETS[resolved.preset]?.glow) spec.flicker = true // flicker.mjs
    // Where a pattern lies on this part is part of the material, so equal parts still share one.
    if (geometry?.attributes.figTint) spec.tinted = true // faces with a colour of their own (a cut's)
    if (pattern) spec.pattern = patternPaint({ pattern, box: geometry.boundingBox, ...eff.lie, reach: reachOf(eff.lie.top, pattern.kind), shape: node.shape, axis: shapeAxis(node) })
    if (pattern?.kind === 'windows' || pattern?.kind === 'brick') {
      spec.pattern.seed = [...String(nodeKey)].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 251, 0)
    }
    const worn = spec.pattern?.kind === 'worn'
    if (eff.steps !== undefined && geometry && !pattern && !node.liquid && !eff.scenery) {
      const read = readSteps(eff.steps, colorHex, color || node.plant?.color)
      if (typeof read !== 'string') {
        if (!geometry.boundingBox) geometry.computeBoundingBox()
        const { min, max } = geometry.boundingBox; const long = [max.x - min.x, max.y - min.y, max.z - min.z]; const most = Math.max(...long)
        const along = [1, 0, 2].find(i => long[i] === most)
        spec.steps = { ...read, size: read.size || Math.round(most / 6 * 1e3) / 1e3 || 0.01, along, ...(geometry.attributes.figTint && node.shape === 'plant' ? { form: color || node.plant.color || '#8b857b' } : {}) }
        if (!color && !geometry.attributes.figTint) spec.color = read.colors[Math.floor((read.colors.length - 1) / 2)] // what a file that cannot hold them gets
      }
    }
    // A real material (finishes.mjs), asked for by its name or by a wear or a finish: it lies on the part at its real size.
    if (node.film && node.shape === 'box' && geometry && mode === 'solid') { // screens.mjs
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      const { min, max } = geometry.boundingBox
      spec.film = { ...node.film, box: [min.x, min.y, max.x, max.y, max.z - (max.z - min.z) * 0.02] }
    }
    const real = section || node.liquid || eff.scenery || spec.film ? null : realFinish(resolved.preset, resolved.finish ? { ...eff, finish: eff.finish ?? resolved.finish } : eff)
    if (real) {
      spec.real = { real }
      if (geometry && !real.glass && !real.bare) {
        if (!geometry.boundingBox) geometry.computeBoundingBox()
        const worked = LONG_GRAIN.has(real.kind) ? workedAs(geometry, shapeAxis(node)) : null
        const wornPaint = real.kind === 'paint' && real.wear > 0
        const paint = wornPaint || real.ferrous ? paintOf(eff.lie.top) : null
        const metre = wornPaint && paint ? paint.metre : metresOf(eff.lie.top)
        spec.real.lay = layOut({
          real, box: geometry.boundingBox, turn: eff.lie.turn, paint, metre,
          shape: node.shape, axis: shapeAxis(node), worked, fillet: geometry.userData.fillet
        })
        // Broad tears make a repeated seed conspicuous on adjacent panels.
        const seeds = wornPaint ? 251 : 7
        spec.real.seed = [...String(nodeKey)].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % seeds, 0)
      }
    }
    const cornered = Boolean(spec.real?.lay) && seeksEdges(real)
    const key = (section?.key || '') + JSON.stringify(spec) + (worn || cornered ? `#${geometry.uuid}` : '') + (pulseGlow || node.liquid ? `#${nodeKey}` : '') + paintKey(nodeKey)
    let material = materials.get(key)
    if (!material && worn) spec.patternEdges = wornEdges(geometry.userData.lines, spec.pattern.frame, shapeAxis(node))
    if (!material && cornered) spec.realEdges = wornEdges(geometry.userData.lines, spec.real.lay.frame, shapeAxis(node))
    if (!material) { material = makeSurface(spec, section?.look || look, section?.planes || planes); if (node.liquid) addLiquidSurface(material, node.liquid); materials.set(key, material) }
    return { material, mode, preset: resolved.preset, section }
  }

  // The longest side any part of one object wears a pattern on: its usual size goes by that, so a house's walls all
  // have the same bricks and its chimney does too.
  const reaches = new Map()
  const reachOf = (top, kind) => {
    if (!reaches.has(top)) reaches.set(top, new Map())
    const known = reaches.get(top)
    if (!known.has(kind)) {
      known.set(kind, patternReach([top], kind, node => {
        try { return geometryFor(node, node.between ? v3(node.between[0]).distanceTo(v3(node.between[1])) : undefined).boundingBox.getSize(new Vector3()) } catch { return null }
      }))
    }
    return known.get(kind)
  }

  // Real materials keep to real sizes (real-size.mjs): measured by a person in the scene, or guessed for each object.
  const metres = new Map()
  const measured = node => { try { return geometryFor(node, node.between ? v3(node.between[0]).distanceTo(v3(node.between[1])) : undefined).boundingBox } catch { return null } }
  const matrixOf = node => node.between ? spanMatrix(v3(node.between[0]), v3(node.between[1])) : placeMatrix(node)
  const metresOf = top => {
    if (!metres.has(top)) metres.set(top, metresIn(figure.parts || [], top, measured, matrixOf, figure.person))
    return metres.get(top)
  }

  // At material creation time the final framing bounds (including motion)
  // aren't known yet. Measure the settled model once, in its starting pose.
  const paintSizes = new Map()
  const paintOf = top => {
    const key = top.object ? top : looseParts
    if (!paintSizes.has(key)) {
      const bounds = new Box3()
      const fittings = []
      const gather = (list, parent) => {
        for (const node of list) {
          if (node.board || node.effect || SCENERY_KITS.has(node.kit)) continue
          const place = matrixOf(node)
          const copies = arrayMatrices(node, list)
          if (node.mirror) copies.push(...copies.map(copy => mirrorMatrix(node.mirror).multiply(copy)))
          for (const copy of copies) {
            const here = parent.clone().multiply(copy).multiply(place)
            if (node.group) gather(node.group, here)
            else {
              const box = measured(node)
              if (!box || box.isEmpty()) continue
              const world = box.clone().applyMatrix4(here)
              bounds.union(world)
              // Round fasteners and low covers touching a panel can shed rain onto it.
              if (node.shape === 'cylinder' || node.shape === 'box') {
                const [thin, mid, long] = box.getSize(new Vector3()).multiply(new Vector3().setFromMatrixScale(here)).toArray().sort((a, b) => a - b)
                if (thin < mid * 0.8 && mid > long * 0.25) fittings.push({ centre: world.getCenter(new Vector3()), long })
              }
            }
          }
        }
      }
      gather(top.object ? [top] : looseParts, new Matrix4())
      const size = paintSize(bounds, figure.parts, measured, matrixOf, figure.person)
      size.fittings = fittings.filter(f => f.long * size.metre < 14 * size.chip)
      paintSizes.set(key, bounds.isEmpty() ? null : size)
    }
    return paintSizes.get(key)
  }

  const inkFor = (clipped, section) => {
    const key = section?.key || (clipped ? 'clip' : 'whole')
    if (!inks.has(key)) inks.set(key, makeInk(look, section?.planes || (clipped ? planes : null)))
    return inks.get(key)
  }

  let unnamed = 0
  const nameEntry = (node, eff, parentId) => {
    const id = node.id || node.name?.toLowerCase() || `#${unnamed++}`
    if (!byId.has(id)) {
      const label = typeof node.label === 'string' ? { text: node.label } : (node.label || null)
      const entry = { id, name: node.name || null, label, beat: eff.appear, kind: node.group ? 'group' : node.effect ? 'effect' : node.shape, parentId, node, leaves: [], frames: [], shown: false }
      byId.set(id, entry)
      if (node.name) named.set(node.name.toLowerCase(), entry)
    }
    return byId.get(id)
  }

  const ridingParts = new Map()
  const riders = [] // { item (leaf or frame), on (the leaf or frame it rides), parentMirrored, depth }: assembly.mjs
  const homeOf = new Map() // a group's object → where it stands in the finished model
  function * walk (list, parent, inherited, insideCopies, parentId = null, owner = null, topId = null) {
    // Who rides whom among these (assembly.mjs): a part on another moves with it; an object's main body carries it all.
    const riding = ridersOf(list, { object: Boolean(owner && list === owner.node.group) })
    for (const [child, carrier] of riding.hangs) {
      const childId = String(child.id || child.name || '').toLowerCase()
      ridingParts.set(childId, carrier.id || carrier.name?.toLowerCase())
    }
    const made = new Map() // each node here → its leaf, or its frames (this copy of the list)
    for (const node of list) {
      yield
      const support = inherited.support || node.board || displaySupport(node.name) || displaySupport(node.id)
      const markedCut = namedCut.has(node) ? true : node.cut ?? inherited.cut
      const eff = {
        support,
        appear: node.appear ?? inherited.appear,
        material: node.material ?? inherited.material,
        wear: node.wear ?? inherited.wear,
        finish: node.finish ?? (node.material === undefined ? inherited.finish : undefined),
        color: node.color ?? inherited.color,
        inside: node.inside ?? inherited.inside,
        cut: support && markedCut === true ? false : markedCut,
        namedCut: namedCut.has(node) || inherited.namedCut,
        flat: node.flat ?? inherited.flat,
        surface: node.surface ?? inherited.surface,
        flicker: node.flicker ?? inherited.flicker,
        lamp: node.lamp ? { ...inherited.lamp, ...node.lamp } : inherited.lamp,
        pattern: wornBy(node, inherited.pattern),
        steps: node.steps ?? (node.color === undefined && node.material === undefined ? inherited.steps : undefined),
        wire: node.wire ?? inherited.wire,
        hint: inherited.hint, // the nearest group's name: a part called "pane" inside a "Window" is glass
        surrounds: node.surrounds ?? inherited.surrounds, // what lies round the model: in the picture, not what the camera keeps
        backdrop: node.backdrop ?? inherited.backdrop, // the room round the model: in no box, no shadow, no lamp
        shadow: node.shadow ?? inherited.shadow,
        scenery: inherited.scenery || SCENERY_KITS.has(node.kit) // sky dressing: not what the camera keeps large
      }
      if (node.group && node.name) eff.hint = node.name
      const motions = motionsOf(node)
      const flow = motions.find(m => m.type === 'flow' || m.type === 'ride') || null
      // engine-next treats an explicit second spin as local motion on the carrier.
      const own = withLive(node, ownBesides(motions.filter(m => m !== flow), engine ? null : riding.hangs.get(node)))
      const axes = own.length ? motionAxes(node) : null
      const arrays = arrayMatrices(node, list)
      const flowCount = flow?.type === 'flow' ? (flow.count ?? 6) : 1
      const sides = node.mirror ? [null, mirrorMatrix(node.mirror)] : [null]
      const entry = nameEntry(node, eff, parentId)
      // The top-level thing it belongs to (one object of a scene, or the board), for placing labels by object.
      const topKey = topId ?? (node.board ? 'board' : entry.id)
      entry.topId ??= topKey
      let place = node.between ? spanMatrix(v3(node.between[0]), v3(node.between[1])) : placeMatrix(node)
      // How it lies in its object (where the object itself stands left out, so moving it never shifts its pattern) and
      // in the scene, for the pattern on it or inside it.
      eff.lie = inherited.lie
        ? { top: inherited.lie.top, frame: inherited.lie.frame.clone().multiply(place), turn: inherited.lie.turn.clone().multiply(place) }
        : { top: node, frame: new Matrix4().scale(new Vector3().setFromMatrixScale(place)), turn: place }
      if (node.group || node.effect) {
        for (const mirror of sides) {
          for (const array of arrays) {
            for (let f = 0; f < flowCount; f++) {
              const object = passing(new Object3D())
              object.matrixAutoUpdate = false
              parent.add(object)
              const base = (mirror ? mirror.clone() : new Matrix4()).multiply(array)
              const frame = { id: entry.id, object, node, base, place, own, axes, flow, flowIndex: f, flowCount, beat: eff.appear, motionStart: null, start: null, path: null, owner, mirror }
              homeOf.set(object, (homeOf.get(parent)?.clone() || new Matrix4()).multiply(base).multiply(place))
              if (node.assemble) {
                // Where this copy stands in the finished model, what carries it counted in: a seat's back knows its row.
                const origin = new Vector3().setFromMatrixPosition(place).applyMatrix4(base).applyMatrix4(homeOf.get(parent) || new Matrix4())
                frame.assembly = assemblyTrack(node.assemble, origin[node.assemble.axis || 'x'], { row: array, place })
              }
              frames.push(frame)
              if (!made.has(node)) made.set(node, { frames: [] })
              made.get(node).frames.push(frame)
              entry.frames.push(frame)
              if (owner && node === owner.node) owner.top.push(frame)
              if (node.group) yield * walk(node.group, object, eff, insideCopies * arrays.length * sides.length * flowCount, entry.id, owner, topKey)
            }
          }
        }
        // An effect (effects.mjs) hangs from its frames: one per copy, each placed and moved like a group's.
        if (node.effect) effectEntries.push({ entry, node, eff })
        continue
      }
      const pulseGlow = own.some(m => m.type === 'pulse' && m.glow)
      const geometry = node.link ? null : geometryFor(node, node.between ? v3(node.between[0]).distanceTo(v3(node.between[1])) : undefined)
      const middle = scaleCentre(node, geometry)
      if (middle) place = placeMatrix(node, new Matrix4(), middle)
      const { material, mode, preset, section } = materialFor(eff, entry.id, pulseGlow, geometry, node)
      if (mode === 'hole') hasHoles = true
      const leaf = {
        id: entry.id, node, eff, mode, preset, section, own, axes, flow, flowCount, place, material, order: order++, rig: node.rig || null,
        beat: eff.appear, batches: [], copies: [], motionStart: null, link: node.link || null, linkRest: 1, parent,
        geometry: null, path: null, owner, topId: topKey
      }
      // A part placed on another grows from where it touches it (settle.mjs contactOf), not from its middle.
      const contact = contactOf(node)
      if (contact && !node.link && !flow) {
        leaf.contact = new Vector3(...contact)
        // A detail flush on its parent (a window, a panel: thin the way it faces) is set down where it touches and is
        // passed over by the pen on the far side; a part that stands out (a wing, a fin) is touched at its middle.
        const out = facingOf(node)
        if (out && geometry) {
          if (!geometry.boundingBox) geometry.computeBoundingBox()
          const size = geometry.boundingBox.getSize(new Vector3()).multiply(scaleOf(node.scale))
          const axis = out.findIndex(v => v !== 0)
          leaf.flush = size.getComponent(axis) < 0.5 * Math.max(...[0, 1, 2].filter(a => a !== axis).map(a => size.getComponent(a)))
          leaf.facing = new Vector3(...out)
          if (leaf.flush && mode === 'solid') leaf.material = materialFor(eff, entry.id, pulseGlow, geometry, node, true).material
        }
        leaf.pivot = new Matrix4().makeTranslation(...contact)
        leaf.pivotBack = new Matrix4().makeTranslation(...contact.map(v => -v))
      }
      // A spread with `every` streams in row by row: each copy waits for its row (spot × repeat × around order).
      const rowOf = node.spread?.every ? spreadRows(node.spread) : null
      const perSpot = node.repeat?.count || 1
      const spots = node.spread?.share ? arrays.length : node.spread?.count || 1
      arrays.forEach((array, a) => {
        const delay = rowOf ? rowOf[Math.floor((a % (rowOf.length * perSpot)) / perSpot)] * node.spread.every : null
        // spot: which copy of a crowd this is (its place in the spread), the same for every piece of one figure.
        const spot = Math.floor((a % (spots * perSpot)) / perSpot)
        // lag: how long a mirror's second side waits after the first (the centre stage); pop: this copy's pop (s).
        for (let f = 0; f < flowCount; f++) leaf.copies.push({ array, flowIndex: f, start: null, hideAt: null, delay, lag: 0, pop: null, spot })
      })
      leaf.sides = sides
      leaf.wire = PRESETS[preset]?.noLines ? 'none' : (eff.wire ?? PRESETS[preset]?.wire ?? 'edges')
      // Each copy's drawing-in progress (0..1) in the red channel, read by the line shader as its instance colour.
      leaf.draw = new InstancedBufferAttribute(new Float32Array(leaf.copies.length * 3), 3)
      leaf.draw.setUsage(DynamicDrawUsage)
      leaves.push(leaf)
      entry.leaves.push(leaf)
      made.set(node, { leaf })
      if (!leaf.link) attachBatches(leaf, geometry)
    }
    for (const [child, parentNode] of riding.hangs) {
      const on = made.get(parentNode)?.leaf || made.get(parentNode)?.frames?.[0]
      const mine = made.get(child)
      if (!on || !mine) continue
      for (const item of mine.leaf ? [mine.leaf] : mine.frames) riders.push({ item, on, parentMirrored: Boolean(parentNode.mirror), depth: rideDepth(child, riding.hangs) })
    }
  }

  /**
   * The part of the version before that this one looks exactly like, or null: its meshes go on into this version
   * (keepMeshes), so only a stand-in with its places is made here.
   */
  function twinOf (leaf) {
    const old = before?.roughRadius === roughRadius && !leaf.section && !leaf.link ? before.byId.get(leaf.id)?.leaves[byId.get(leaf.id).leaves.indexOf(leaf)] : null
    if (!old || old.geometry !== leaf.geometry || old.material !== leaf.material || old.section || old.link || old.wire !== leaf.wire || old.mode !== leaf.mode || old.preset !== leaf.preset) return null
    if (old.copies.length !== leaf.copies.length || old.batches.length !== leaf.sides.length || Boolean(old.eff.scenery) !== Boolean(leaf.eff.scenery) || Boolean(old.eff.backdrop) !== Boolean(leaf.eff.backdrop) || before.outline !== (figure.outline === true)) return null
    return JSON.stringify(old.node) === JSON.stringify(leaf.node) ? old : null
  }
  function attachBatches (leaf, geometry, whole = false) {
    leaf.geometry = geometry
    const count = leaf.copies.length
    leaf.stands = !whole && Boolean(twinOf(leaf))
    for (const mirror of leaf.sides) {
      // Each side its own drawing-in progress: a mirror's second side can come after the first.
      const draw = mirror ? new InstancedBufferAttribute(new Float32Array(count * 3), 3) : leaf.draw
      if (mirror) draw.setUsage(DynamicDrawUsage)
      const holder = passing(new Object3D())
      holder.matrixAutoUpdate = false
      holder.matrixWorldNeedsUpdate = true
      if (mirror) holder.matrix.copy(mirror)
      leaf.parent.add(holder)
      const flick = leaf.mode === 'solid' && leaf.eff.flicker && PRESETS[leaf.preset]?.glow ? flickering(geometry, count, `${leaf.id} ${leaf.order} ${leaf.batches.length}`) : null
      const solid = new InstancedMesh(flick?.geometry ?? geometry, leaf.material, count)
      if (flick) { solid.userData.flicker = flick; leaf.flickers = true }
      solid.frustumCulled = false
      solid.name = leaf.node.name
      solid.userData.id = leaf.id // the part it draws, for whoever is handed the mesh
      // A board's own slab and tiles take the shadow, they never cast it; nor does the sky's dressing (it fades out
      // round the subject, and a shadow left under a faded cloud reads as a smudge).
      if (leaf.mode !== 'hole' && !leaf.node.liquid && castsShadow(leaf.preset) && leaf.eff.shadow !== false && !leaf.eff.scenery && !leaf.eff.backdrop) { solid.layers.enable(leaf.node.board ? PLATFORM_SHADOW_LAYER : SHADOW_LAYER); solid.castShadow = true }
      if (leaf.eff.backdrop) { solid.userData.backdrop = true; if (leaf.mode !== 'hole' && !leaf.node.liquid && castsShadow(leaf.preset)) solid.layers.enable(ROOM_LAYER) }
      if (leaf.eff.lamp) solid.userData.lamp = leaf.eff.lamp
      solid.receiveShadow = true
      // The blueprint's seam lines where it runs into another part (seams.mjs): a part with lines of its own, whole or
      // cut; boards/scenery hide joins, while transparent covers contribute only outer coverage.
      if (leaf.mode !== 'hole' && leaf.node.liquid?.kind !== 'foam' && !PRESETS[leaf.preset]?.atmosphere && leaf.node.shape !== 'plant' && !leaf.node.zone && !leaf.node.words) {
        const glass = PRESETS[leaf.preset]?.glass
        solid.layers.enable(glass ? (leaf.mode === 'solid' ? GLASS_COVERAGE_LAYER : GLASS_CUT_COVERAGE_LAYER) : (leaf.mode === 'solid' ? SEAM_LAYER : SEAM_CUT_LAYER))
        const plain = leaf.node.board || leaf.eff.scenery || leaf.node.spread || leaf.flow || leaf.wire === 'none'
        solid.userData.seamId = plain || glass ? 0 : (leaf.order % 2000) + 1
        if (leaf.section) solid.userData.seamPlanes = leaf.section.planes
      }
      // The pen outline is asked for (outline: true); the design language's colour look has none. A hole has no
      // outline: its hull would show through the cut face around it.
      const inked = !leaf.stands && leaf.mode !== 'hole' && !leaf.node.liquid && !PRESETS[leaf.preset]?.noInk && figure.outline === true
      const ink = inked ? new InstancedMesh(geometry, inkFor(leaf.mode !== 'solid', leaf.section), count) : null
      if (ink) { ink.instanceMatrix = solid.instanceMatrix; ink.instanceColor = draw; ink.frustumCulled = false }
      holder.add(solid)
      if (ink) holder.add(ink)
      let under = null
      if (!leaf.stands && leaf.mode === 'solid' && leaf.material.userData.figure?.patterned) {
        caches.patternDepth ||= makePatternDepth(look.uReveal.value < 1)
        under = new InstancedMesh(geometry, caches.patternDepth, count)
        under.instanceMatrix = solid.instanceMatrix
        under.frustumCulled = false
        solid.renderOrder = 0.8
        holder.add(under)
      }
      let lines = null
      let hidden = null
      let linesHalo = null
      let hiddenHalo = null
      const edges = leaf.stands ? null : wantsForm(leaf, geometry) ? geometry.userData.formLines : geometry.userData.lines
      if (leaf.wire !== 'none' && edges && edges.userData.edges > 0) {
        const clipped = leaf.mode !== 'solid'
        const glow = Boolean(PRESETS[leaf.preset]?.glow)
        const fine = leaf.wire === 'fine'
        const fade = Boolean(leaf.node.board || leaf.eff.scenery) // a board's lines (and the sky's) melt away round the subject
        const ripple = rippleReady && Boolean(leaf.node.board || leaf.node.drape !== undefined) // … and ride a ripple with it (so does what lies on it)
        lines = new InstancedMesh(edges, lineFor(clipped, false, glow, fine, false, false, fade, ripple, leaf.section), count)
        lines.renderOrder = 2
        // Hidden dashes only on the big single parts (a housing, a hull, a shaft); on blades and small repeated
        // parts they turn the figure to noise.
        if (!geometry.boundingSphere) geometry.computeBoundingSphere()
        const share = geometry.boundingSphere.radius * Math.max(...scaleOf(leaf.node.scale).toArray()) / roughRadius
        if (count * leaf.sides.length <= 2 && share >= BLUEPRINT.hiddenShare) {
          // Only its rims and creases dashed behind it: its form lines would cross it twice more.
          hidden = new InstancedMesh(geometry.userData.lines, lineFor(clipped, true, glow, false, false, false, fade, ripple, leaf.section), count)
          hidden.renderOrder = 1
        }
        // Each line's dark halo: the same quads drawn first and wider (its material is hidden unless the halo is on).
        // Every halo draws before every line, so a halo never darkens another part's line where they cross.
        linesHalo = new InstancedMesh(edges, lineFor(clipped, false, glow, fine, true, false, fade, ripple, leaf.section), count)
        linesHalo.renderOrder = 1.5
        if (hidden) { hiddenHalo = new InstancedMesh(geometry.userData.lines, lineFor(clipped, true, glow, false, true, false, fade, ripple, leaf.section), count); hiddenHalo.renderOrder = 0.5 }
        for (const mesh of [hiddenHalo, linesHalo, lines, hidden]) if (mesh) { mesh.instanceMatrix = solid.instanceMatrix; mesh.instanceColor = draw; mesh.frustumCulled = false; holder.add(mesh) }
      }
      let stencil = null
      if (!leaf.stands && leaf.mode === 'hole') {
        caches.holeStencil ||= makeHoleStencil(planes)
        stencil = new InstancedMesh(geometry, caches.holeStencil, count)
        stencil.instanceMatrix = solid.instanceMatrix
        stencil.frustumCulled = false
        stencil.renderOrder = -10
        holder.add(stencil)
      }
      for (const mesh of [solid, ink, under, stencil, lines, hidden, linesHalo, hiddenHalo]) if (mesh) { mesh.matrixAutoUpdate = false; mesh.visible = false }
      // The points look (terrain-points.mjs): the land as a field of points over a dark block.
      let points = null
      if (!leaf.stands && geometry.userData.terrain?.t.look === 'points' && !leaf.node.water) {
        const field = geometry.userData.terrain
        geometry.userData.points ||= terrainPoints(field, Math.round(48000 * Math.min(1.2, Math.max(0.4, factor))))
        points = new Points(geometry.userData.points, makeTerrainPointsMaterial(look, { size: field.t.span * 0.0042 }))
        points.matrixAutoUpdate = false
        points.frustumCulled = false
        points.renderOrder = 2.5
        points.visible = false
        holder.add(points)
      }
      leaf.batches.push({ holder, solid, ink, under, stencil, lines, hidden, linesHalo, hiddenHalo, points, lineArgs: [leaf.mode !== 'solid', Boolean(PRESETS[leaf.preset]?.glow), leaf.wire === 'fine'], mirrored: Boolean(mirror), draw })
    }
  }

  mark?.('setup')
  // Parts written on others put on their surface, and each object's parts checked as they are built (settle.mjs): the
  // walk below builds the settled copy; the checks go out with the controller for the scene report.
  const orient = nodes => nodes.map(node => {
    const effective = singleTurn(node, ownAxisOf({ ...node, axis: undefined }))
    return effective.group ? { ...effective, group: orient(effective.group) } : effective
  })
  yield
  const settled = yield * settlePartsSteps(solids.through(orient(figure.parts), (node, length) => geometryFor(node, length)), {
    geometryOf: node => {
      if (node.link || node.group || node.shape === undefined) return null
      try { return geometryFor(node, node.between ? v3(node.between[0]).distanceTo(v3(node.between[1])) : undefined) } catch { return null }
    },
    localMatrix: (node, siblings) => {
      let shape = null
      if (!node.between && node.scale !== undefined && !node.group && !node.link) { try { shape = geometryFor(node) } catch {} }
      return arrayMatrices(node, siblings)[0].clone().multiply(partMatrix(node, shape))
    },
    supports: prefix?.supports,
    store: caches.settle ??= {},
    fix: settle // false: each part checked and the results kept, nothing moved (a figure as written, for comparing)
  })
  figure = { ...figure, parts: settled.parts }
  for (const name of [cutSpec?.of].flat()) {
    if (name) {
      const target = findNode(figure, name)
      if (target) namedCut.add(target.node)
    }
  }
  // The electronics bench's findings (circuit.mjs: an LED with no resistor, 5 V on a 3.3 V pin, …), one sentence on the
  // part to blame, go out with the settle checks as `flag`.
  for (const [id, flag] of circuitFlags(figure.parts)) settled.checks.set(id.toLowerCase(), { ...(settled.checks.get(id.toLowerCase()) || {}), flag })

  for (const line of solids.problems()) settled.log.push(line)
  mark?.('settle')
  yield
  const objects = [] // the scene's separate things: { id, name, node, holder, top (its frames), main, attach, … }
  const looseParts = figure.parts.filter(node => !node.object)
  const top = { appear: 0, material: undefined, color: undefined, inside: undefined, cut: undefined, flat: undefined, surface: undefined, wire: figure.wire }
  yield * walk(looseParts, root, top, 1)
  for (const node of figure.parts) {
    if (!node.object) continue
    const holder = passing(new Object3D())
    holder.matrixAutoUpdate = false
    holder.name = `object ${node.name}`
    root.add(holder)
    const object = { id: node.id || node.name.toLowerCase(), name: node.name, node, holder, top: [], main: Boolean(node.object.main), attach: node.object.attach || null, offset: new Vector3(), scale: 1 }
    objects.push(object)
    yield * walk([node], holder, top, 1, null, object)
  }
  mark?.('meshes')
  yield
  // Placement already resolves across nested lists. Carry those same attachments in world space,
  // converting back to the rider's containing frame so group transforms are not applied twice.
  const containing = item => item.batches ? item.parent : item.object.parent
  const itemsOf = node => [...leaves, ...frames].filter(item => item.node === node)
  const commonDepth = (a, b) => {
    const ancestors = new Set()
    for (let p = containing(a); p; p = p.parent) ancestors.add(p)
    for (let p = containing(b); p; p = p.parent) if (ancestors.has(p)) {
      let depth = 0
      for (let q = p; q; q = q.parent) depth++
      return depth
    }
    return 0
  }
  const scopes = [{ list: looseParts, parent: null }, ...objects.map(owner => ({ list: owner.node.group, parent: owner.node }))]
  for (const scope of scopes) {
    const nodes = []
    const parents = new Map()
    const collect = (list, parent) => { for (const node of list) { nodes.push(node); parents.set(node, parent); if (node.group) collect(node.group, node) } }
    collect(scope.list, scope.parent)
    if (!nodes.some(n => n.on != null)) continue
    const index = attachmentIndex(nodes)
    for (const node of nodes) {
      yield
      const target = writtenOn(node, nodes, index)
      if (!target || !plain(node) || !plain(target) || parents.get(node) === parents.get(target)) continue
      const dependsOn = (current, seen = new Set()) => {
        if (!current || seen.has(current)) return false
        if (current === node) return true
        seen.add(current)
        return dependsOn(parents.get(current), seen) || dependsOn(writtenOn(current, nodes, index), seen)
      }
      if (dependsOn(target)) continue
      const targets = itemsOf(target)
      for (const item of itemsOf(node)) {
        if (riders.some(ride => ride.item === item)) continue
        // Copies inside the same repeated group use that group's target instance.
        // Otherwise an explicit attachment refers to the first emitted instance.
        const on = targets.reduce((best, candidate) => !best || commonDepth(item, candidate) > commonDepth(item, best) ? candidate : best, null)
        if (!on) continue
        if (!engine) item.own = ownBesides(item.own, target)
        riders.push({ item, on, cross: true, parentMirrored: false, depth: 0 })
        ridingParts.set(item.id, on.id)
      }
    }
  }
  const orderedRiders = []
  const completed = new Set()
  const visiting = new Set()
  const byItem = new Map(riders.map(ride => [ride.item, ride]))
  const next = engine && figure.program?.length ? engine(figure.program, { root, byId, caches }) : null
  const acting = figure.parts.some(node => node.actor) ? bindCast(figure.parts, frames, leaves, geometries) : null
  const cast = acting?.cast
  const frameItems = new Map(frames.map(frame => [frame.object, frame]))
  const orderRide = ride => {
    if (!ride || completed.has(ride) || visiting.has(ride)) return
    visiting.add(ride)
    orderRide(byItem.get(ride.on))
    for (const item of [ride.item, ride.on]) {
      for (let parent = containing(item); parent; parent = parent.parent) orderRide(byItem.get(frameItems.get(parent)))
    }
    visiting.delete(ride)
    completed.add(ride)
    orderedRiders.push(ride)
  }
  riders.forEach(orderRide)
  riders.splice(0, riders.length, ...orderedRiders)

  // calm: reduced motion (no overshoot); drawIn: blueprint (lines draw in); pop: the centre stage, where each piece is
  // set down whole (popScale, from where it touches), authored parts in order and their generated copies together.
  const state = { calm: false, drawIn: false, pop }
  // ---- posing ---------------------------------------------------------------------------------------------------
  const tmp = new Matrix4()
  const tmp2 = new Matrix4()
  // Bind transforms are independent of pose order. A rail may be inside a later
  // group and its instances may still be growing when the rider first appears.
  function restWorlds () {
    const bindWorlds = new Map()
    const bindWorld = object => {
      if (!object) return new Matrix4()
      if (!bindWorlds.has(object)) {
        const frame = frameItems.get(object)
        const local = frame ? frame.base.clone().multiply(frame.place) : object.matrix
        bindWorlds.set(object, bindWorld(object.parent).clone().multiply(local))
      }
      return bindWorlds.get(object)
    }
    return bindWorld
  }

  const trackUp = new Vector3()
  const trackSide = new Vector3()
  // A flow copy's place on its path: where `place` puts it, moved to the point; with align (a stream's train), turned so
  // its own y runs along the path there.
  const UP = new Vector3(0, 1, 0)
  const tangent = new Vector3()
  const turnTo = new Quaternion()
  const turnM = new Matrix4()
  const flowPlace = (item, place, u, out) => {
    const curve = flowPath(item)
    if (item.flow.type === 'ride') {
      const normals = item.track.normals
      const step = u * (normals.length - 1)
      const i = Math.min(Math.floor(step), normals.length - 2)
      trackUp.lerpVectors(normals[i], normals[i + 1], step - i)
      curve.getTangentAt(u, tangent)
      trackSide.crossVectors(tangent, trackUp).normalize()
      if (!trackSide.lengthSq()) return out.copy(place).setPosition(curve.getPointAt(u))
      trackUp.crossVectors(trackSide, tangent)
      return out.makeBasis(tangent, trackUp, trackSide).multiply(turnM.copy(place).setPosition(0, 0, 0)).setPosition(curve.getPointAt(u))
    }
    if (!item.flow.align) return out.copy(place).setPosition(curve.getPointAt(u))
    curve.getTangentAt(u, tangent)
    if (tangent.lengthSq() < 1e-12) tangent.copy(UP)
    turnTo.setFromUnitVectors(UP, tangent.normalize())
    return out.makeRotationFromQuaternion(turnTo).multiply(turnM.copy(place).setPosition(0, 0, 0)).setPosition(curve.getPointAt(u))
  }
  const flowCurve = (points, closed = false) => {
    if (closed && points.length >= 3) {
      // Round a loop the copies stand shoulder to shoulder: measured finely enough that their spacing is even.
      if (points[0].distanceTo(points.at(-1)) < 1e-9) points = points.slice(0, -1)
      const curve = new CatmullRomCurve3(points, true, 'centripetal')
      curve.arcLengthDivisions = Math.max(200, points.length * 8)
      return curve
    }
    return points.length >= 3 ? new CatmullRomCurve3(points, false, 'centripetal') : new LineCurve3(points[0], points[1]) // straight: an even pace, exactly
  }

  /** A named part's origin in world space right now (its first copy). */
  const originOf = (name, out) => {
    const entry = named.get(name.toLowerCase())
    if (!entry) return out.set(0, 0, 0)
    const leaf = entry.leaves[0]
    if (leaf && leaf.batches.length) {
      const batch = leaf.batches[0]
      batch.solid.updateWorldMatrix(true, false)
      return out.set(0, 0, 0).applyMatrix4(leaf.copyMatrices?.[0] || tmp.identity()).applyMatrix4(batch.solid.matrixWorld)
    }
    const frame = entry.frames[0]
    if (frame) { frame.object.updateWorldMatrix(true, false); return out.setFromMatrixPosition(frame.object.matrixWorld) }
    return out.set(0, 0, 0)
  }

  function railPath (item) {
    const bindWorld = restWorlds()
    const inverse = bindWorld(containing(item)).clone().invert()
    const up = UP.clone().transformDirection(inverse)
    const track = curve => { item.track = rideTable(curve, { ...item.flow, up }); item.track.normals = item.flow.path ? uprightFrames(curve, up) : rideFrames(curve, curve.closed, up).normals; return curve }
    if (item.flow.path) { const curve = new CatmullRomCurve3(item.flow.path.map(v3), Boolean(item.flow.closed), 'centripetal'); curve.arcLengthDivisions = Math.max(200, item.flow.path.length * 8); return track(curve) }
    const rails = [item.flow.along].flat().map(name => {
      const key = name.toLowerCase()
      const entry = byId.get(name) || [...byId.values()].find(e => e.node.id?.toLowerCase() === key) || named.get(key)
      const rail = entry.leaves[0]
      const local = inverse.clone().multiply(bindWorld(rail.parent)).multiply(rail.copies[0].array).multiply(rail.place)
      return { closed: rail.node.closed, points: rail.node.path.map(p => v3(p).applyMatrix4(local)) }
    })
    const points = rails[0].points
    if (rails.length === 2) points.forEach((point, i) => point.lerp(rails[1].points[i], 0.5))
    const closed = rails.every(rail => rail.closed)
    return track(new CatmullRomCurve3(points, closed, 'centripetal'))
  }

  const flowPath = item => {
    if (item.path) return item.path
    if (item.flow.type === 'ride') return (item.path = railPath(item))
    const parent = item.parent || item.object.parent
    parent.updateWorldMatrix(true, false)
    const inverse = parent.matrixWorld.clone().invert()
    let points
    if (item.flow.path) points = item.flow.path.map(v3)
    else points = [originOf(item.flow.from, new Vector3()).applyMatrix4(inverse), originOf(item.flow.to, new Vector3()).applyMatrix4(inverse)]
    item.path = flowCurve(points, item.flow.closed)
    return item.path
  }

  function pathPhase (item, index, tau, rest = false) {
    const delay = rest ? 0 : item.flow.delay || 0
    if (item.flow.type !== 'ride') return flowPhase(index + (item.flow.phase || 0) * item.flowCount, item.flowCount, tau + (item.flow.shift || 0), item.flow.period || 4, delay, item.flow.closed)
    flowPath(item)
    return { u: item.track.uAt(tau - delay), fade: 1 }
  }

  /** A group that flies in when it is first seen (a track with `arrives`). */
  const arrives = item => item.own.some(motion => motion.type === 'track' && motion.arrives)
  const incoming = new Map(frames.filter(arrives).map(frame => [frame.object, { frame, leaves: [] }])) // a frame's object → it, and the leaves in it
  const comesWith = leaf => { for (let at = leaf.parent; at; at = at.parent) if (incoming.has(at)) return at; return null }
  if (incoming.size) for (const leaf of leaves) incoming.get(comesWith(leaf))?.leaves.push(leaf)
  const seenFrom = frame => { const of = incoming.get(frame.object); return of?.leaves.length ? Math.min(...of.leaves.flatMap(leaf => leaf.copies.map(copy => copy.start ?? Infinity))) : -Infinity }

  /** The motion time a part has been moving for (0 before it started, or while motion is held). */
  const tauOf = (item, motionTime) => item.motionStart === null ? 0 : Math.max(0, motionTime - item.motionStart)
  /**
   * The time a part's lasting motions read (spin, swing, slide, orbit, pulse, flow, ride): ONE clock for the figure, from
   * the moment it was mounted, so a rod stays with its crank though it appeared a second later. Only a motion that waits
   * for another to end (after) counts from its own start.
   */
  const clockOf = (item, motionTime) => item.motionStart === null ? 0 : item.waitFor || arrives(item) ? tauOf(item, motionTime) : Math.max(0, motionTime)

  // ---- travel: how far a thing has gone, for the walk, a wake and drifting smoke (travel.mjs) ---------------------
  const frameOfObject = new Map(frames.map(frame => [frame.object, frame])) // each group copy's object → its frame
  const travelA = new Vector3()
  const travelB = new Vector3()
  const worldScale = object => object.matrixWorld.getMaxScaleOnAxis()
  /**
   * How the frames `object` hangs from have travelled (each one's advance or flow), `back` seconds before
   * `motionTime`: { travels (any of them can), distance and speed (world units), heading (the way the innermost one
   * goes, a unit world vector, or null), shift (world: where it was then less where it is now) }. Pure in time: it reads
   * the motions, never what was drawn before. The motion builder's per-copy march is read from copy.travel instead.
   */
  // A marching member's way (story.mjs) is walked at the march's pace (marchPose), not an ordinary advance's ease.
  const wayOf = (m, tau) => {
    if (!m.march) return advanceTravel(m, tau, state.calm)
    const p = marchPose(m, tau, state.calm)
    return { offset: p.offset, distance: p.distance, speed: p.speed, direction: Number.isFinite(p.heading) ? [Math.cos(p.heading), 0, -Math.sin(p.heading)] : null }
  }
  function chainTravel (object, motionTime, back = 0) {
    const out = { travels: false, distance: 0, speed: 0, heading: null, shift: new Vector3() }
    for (let o = object; o && o !== root; o = o.parent) {
      const frame = frameOfObject.get(o)
      if (!frame || !o.parent) continue
      const parent = o.parent.matrixWorld
      const k = worldScale(o.parent)
      const t = frame.flow ? clockOf(frame, motionTime - back) : tauOf(frame, motionTime - back)
      const advance = frame.own.find(m => m.type === 'advance')
      let then = null
      let now = null
      let dir = null
      if (advance) {
        const a = wayOf(advance, t)
        out.distance += a.distance * k
        out.speed += a.speed * k
        dir = a.direction
        then = a.offset
        now = back ? wayOf(advance, tauOf(frame, motionTime)).offset : then
      } else if (frame.flow) {
        const curve = flowPath(frame)
        const u = pathPhase(frame, frame.flowIndex, t).u
        const length = curve.getLength()
        out.distance += u * length * k
        if (frame.flow.type === 'ride') {
          const du = pathPhase(frame, frame.flowIndex, t + 0.001).u - u
          out.speed += (du < 0 ? du + 1 : du) * 1000 * length * k
        } else out.speed += length / (frame.flow.period || 4) * k
        dir = curve.getTangentAt(u).toArray()
        then = curve.getPointAt(u).toArray()
        now = back ? curve.getPointAt(pathPhase(frame, frame.flowIndex, clockOf(frame, motionTime)).u).toArray() : then
      } else continue
      out.travels = true
      if (dir && !out.heading) {
        travelA.set(0, 0, 0).applyMatrix4(parent)
        out.heading = travelB.set(dir[0], dir[1], dir[2]).applyMatrix4(parent).sub(travelA).normalize().clone()
      }
      if (back) out.shift.add(travelA.set(...then).applyMatrix4(parent).sub(travelB.set(...now).applyMatrix4(parent)))
    }
    return out
  }

  // A kit copy's own movement (rig.mjs): one travel reading per figure (every piece of one copy shares it) each pose.
  const rigCache = new Map()
  let rigStamp = null
  const rigM = new Matrix4()
  const faceM = new Matrix4()
  const faceV = new Vector3()
  function rigOf (leaf, copy, tau, motionTime, rest) {
    const stamp = rest ? 'rest' : motionTime
    if (stamp !== rigStamp) { rigCache.clear(); rigStamp = stamp }
    const key = `${leaf.parent.id}:${copy.spot ?? 0}`
    let go = rigCache.get(key)
    if (!go) {
      go = { distance: 0, speed: 0, face: 0 }
      if (!rest) {
        const unit = Math.max(1e-6, (leaf.node.spread?.size || 1))
        // A marching copy (story.mjs) is already turned to its way by its march: its rig only walks (one owner of facing).
        const march = copy.march ? copy.travel : null
        if (march && Number.isFinite(march.distance)) {
          go.distance = march.distance / unit
          go.speed = (march.speed || 0) / unit
        } else {
          const travel = chainTravel(leaf.parent, motionTime)
          const kit = worldScale(leaf.parent) * unit
          go.distance = travel.distance / kit
          go.speed = travel.speed / kit
          // Turned to face the way it goes (a figure walking, a boat under way), from how its copy stands now.
          if (travel.travels && travel.heading && Math.hypot(travel.heading.x, travel.heading.z) > 1e-3) {
            faceV.set(1, 0, 0).transformDirection(faceM.multiplyMatrices(leaf.parent.matrixWorld, copy.array))
            const turn = Math.atan2(-travel.heading.z, travel.heading.x) - Math.atan2(-faceV.z, faceV.x)
            go.face = ((turn + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI
          }
        }
      }
      rigCache.set(key, go)
    }
    return rigMatrix(leaf.rig, { spot: copy.spot ?? 0, travel: go, face: go.face, tau, calm: state.calm, still: rest }, rigM)
  }

  // The effects (effects.mjs): drawn from their frames each pose, once the figure is built (not while it is measured).
  let live = false
  const effects = createEffects(effectEntries, { root, look, materials: caches.puffs, named, byId, measureId: (id, into) => measureId(id, into), chainTravel, tauOf, state })

  // Measuring the things at home (homeCore): every motion but an advance, which stays at the start of its way at full
  // size (a looping advance is faded out at the start of its loop): a plane on its runway, its propeller turning.
  let atHome = false
  let follow = null // the subject travelling on a board, kept at home (below)
  let ground = null // what stands on the ground goes with it (ground.mjs), once the rest pose is laid out
  const homeMotion = (own, motion) => {
    if (!atHome || !own.some(m => m.type === 'advance')) return motion
    const home = ownMotion(own, 0)
    return { ...motion, advance: home.advance, march: home.march, scale: 1 }
  }
  // A part given another size or place while it is on screen (takeOver) goes there from how it was, over MORPH seconds.
  const morphA = [new Vector3(), new Quaternion(), new Vector3()]
  const morphB = [new Vector3(), new Quaternion(), new Vector3()]
  const morphed = (item, now) => {
    if (!item.morph) return null
    const k = easeInOut((now - item.morph.start) / MORPH)
    if (k >= 1) { item.morph = null; return null }
    return k
  }
  const between = (from, to, k, out) => {
    from.decompose(...morphA)
    to.decompose(...morphB)
    return out.compose(morphA[0].lerp(morphB[0], k), morphA[1].slerp(morphB[1], k), morphA[2].lerp(morphB[2], k))
  }
  const morphPlace = new Matrix4()
  const morphBox = new Matrix4()
  const STILL = new Matrix4()
  const framePose = new Matrix4()
  const coming = new Matrix4()
  /** A group's motions with those that go by the way covered (`stride`) set to where that way has brought them. */
  function strideOf (frame, motionTime, rest) {
    if (!frame.own.some(m => m.stride)) return frame.own
    const { distance, speed } = rest ? { distance: 0, speed: 0 } : chainTravel(frame.object.parent, motionTime)
    return frame.own.map(m => m.stride && m.type === 'swing' ? { ...m, angle: m.angle * Math.min(1, speed / m.stride), period: 1e9, delay: 0, phase: (distance / m.stride + (m.phase || 0)) % 1 } : m)
  }

  function poseFrame (frame, now, motionTime, rest) {
    const tau = rest ? 0 : tauOf(frame, motionTime)
    const motion = homeMotion(frame.own, ownMotion(strideOf(frame, motionTime, rest), tau, undefined, !rest && state.calm, frame.axes, contactOf(frame.node), rest ? 0 : clockOf(frame, motionTime)))
    const m = framePose.copy(frame.base)
    if (frame.assembly) {
      frame.object.visible = rest || !live || frame.assembly.pose(motionTime, coming, state.spread)
      if (!rest && live && frame.object.visible) m.multiply(coming)
    }
    if (motion.orbit) m.multiply(motion.orbit)
    if (motion.advance) m.multiply(tmp2.makeTranslation(...motion.advance))
    // A marching member turns to face its way about its own place (story.mjs).
    if (motion.march && frame.marchPivot) m.multiply(marchTurn(tmp2, motion.march, frame.marchPivot, frame.marchRest))
    let fade = 1
    if (frame.acting) {
      m.multiply(frame.acting(rest ? 0 : motionTime))
    } else if (frame.flow) {
      const phase = pathPhase(frame, frame.flowIndex, rest ? 0 : clockOf(frame, motionTime), rest)
      fade = rest ? 1 : phase.fade
      m.multiply(flowPlace(frame, frame.place, phase.u, tmp2))
    } else {
      const k = rest ? null : morphed(frame, now)
      m.multiply(k === null ? frame.place : between(frame.morph.place, frame.place, k, morphPlace))
    }
    m.multiply(motion.matrix)
    const s = Math.max(1e-4, fade * motion.scale)
    if (s !== 1) m.scale(new Vector3(s, s, s))
    if (frame.object.matrix.equals(m)) return
    frame.object.matrix.copy(m)
    frame.object.matrixWorldNeedsUpdate = true
  }

  // ---- riding (assembly.mjs): each rider takes its parent's change from rest, the parents first --------------------
  // The solid, lines, halos and depth pass share this Float32 attribute.
  // Reposing a fixed part must not request another upload on every paint.
  function writeMatrix (solid, i, matrix) {
    const attribute = solid.instanceMatrix
    if (live) {
      let k = 0
      while (k < 16 && attribute.array[16 * i + k] === Math.fround(matrix.elements[k])) k++
      if (k === 16) return
    }
    solid.setMatrixAt(i, matrix)
    attribute.needsUpdate = true
  }

  const rideDelta = new Matrix4()
  const rideSide = new Matrix4()
  const rideTmp = new Matrix4()
  const posedOf = item => item.batches ? item.copyMatrices?.[0] : item.object.matrix
  function ride (rest, relations = riders) {
    const bindWorld = restWorlds()
    // update() has already refreshed the tree. Only a group rider changes a
    // containing frame. Instance matrices never affect another world matrix.
    let frameChanged = false
    for (const relation of relations) {
      const { item, on, parentMirrored, cross } = relation
      const posed = posedOf(on)
      if (!posed) continue
      // Bind to the authored pose before animation, including nonzero starting phases.
      if (rest) {
        (on.restPose ||= new Matrix4()).copy(on.batches ? on.copies[0].array : on.base).multiply(on.place)
        if (cross) {
          relation.targetRest = bindWorld(containing(on)).clone().multiply(on.restPose)
          relation.containerRest = bindWorld(containing(item)).clone()
        }
        continue
      }
      if (!on.restPose) continue
      if (cross && relation.targetRest) {
        if (frameChanged) { root.updateMatrixWorld(true); frameChanged = false }
        const targetWorld = containing(on).matrixWorld.clone().multiply(posed)
        deltaOf(targetWorld, relation.targetRest, rideDelta)
        rideDelta.premultiply(containing(item).matrixWorld.clone().invert()).multiply(relation.containerRest)
      } else deltaOf(posed, on.restPose, rideDelta)
      if (item.batches) {
        for (const batch of item.batches) {
          sideDelta(rideDelta, batch.mirrored ? batch.holder.matrix : null, parentMirrored, true, rideSide)
          for (let c = 0; c < item.copies.length; c++) {
            batch.solid.getMatrixAt(c, rideTmp)
            if (rideTmp.determinant() === 0) continue // not drawn yet
            writeMatrix(batch.solid, c, rideTmp.premultiply(rideSide))
          }
          if (batch.points) batch.points.matrix.premultiply(rideSide)
        }
        for (const m of item.copyMatrices || []) m.premultiply(rideDelta)
      } else {
        item.object.matrix.premultiply(sideDelta(rideDelta, item.mirror, parentMirrored, false, rideSide))
        item.object.matrixWorldNeedsUpdate = true
        frameChanged = true
      }
    }
  }

  // ---- the floor: on a plain board nothing that moves goes down through it ---------------------
  // Each object that moves and stands on or above the board at rest is kept on it: posed, measured, and lifted back up
  // as far as it went under (a tractor set down by a beam, an airliner rotating on its main gear). Set up after the
  // layout (floorSetup); the largest lift each made, by its id, is in floorLifts.
  const floored = []
  const floorLifts = new Map()
  const floorBox = new Box3()
  const floorShift = new Matrix4()
  let floorY = 0
  function keepOffFloor () {
    for (const f of floored) {
      const holder = f.object.holder
      holder.matrix.copy(f.base)
      holder.updateMatrixWorld(true)
      floorBox.makeEmpty()
      for (const leaf of f.leaves) measureLeaf(floorBox, leaf)
      if (floorBox.isEmpty()) continue
      const lift = floorLift(floorBox.min.y - root.position.y, floorY)
      if (!lift) continue
      holder.matrix.premultiply(floorShift.makeTranslation(0, lift, 0))
      holder.matrixWorldNeedsUpdate = true
      if (lift > (floorLifts.get(f.object.id) || 0) + 0.01) floorLifts.set(f.object.id, Math.round(lift * 100) / 100)
    }
  }

  const ZERO = new Matrix4().makeScale(0, 0, 0)
  const advanceMatrix = new Matrix4()
  const growBy = new Vector3()
  const waterScale = new Matrix4()
  const COME_IN = 3 // seconds: longer than any part takes to come in
  /** Whether a part has come in whole and has nothing that moves it in its holder: once posed, it stands there. */
  const standsStill = (leaf, now) => !(leaf.own.length || leaf.flow || leaf.rig || leaf.link || leaf.acting || leaf.deform || leaf.morph || leaf.flickers || leaf.marchBy || leaf.node.liquid || leaf.node.drape !== undefined || leaf.material.userData.figure?.uWind) &&
    leaf.copies.every(copy => !copy.march && copy.hideAt === null && copy.start !== null && now - copy.start - copy.lag > COME_IN)
  function poseLeaf (leaf, now, motionTime, rest) {
    if (!leaf.batches.length) return
    const alone = live && !rest && !next && !ground && !riders.length
    if (alone && leaf.asPosed && standsStill(leaf, now)) return
    leaf.asPosed = alone && standsStill(leaf, now)
    const tau = rest ? 0 : tauOf(leaf, motionTime)
    const liquid = leaf.node.liquid
    if (live && leaf.material.userData.figure?.uWind) leaf.material.userData.figure.uWind.value.w = state.calm ? 0 : tau
    if (live && liquid) leaf.material.userData.liquid.time.value = state.calm ? 0 : tau
    const level = liquid?.kind === 'pool' ? (state.calm ? liquid.level : liquidLevel(liquid, tau, leaf.liquidFrom)) : 1
    if (liquid) leaf.liquidVisible = level
    const motion = homeMotion(leaf.own, ownMotion(leaf.own, tau, undefined, !rest && state.calm, leaf.axes, contactOf(leaf.node), rest ? 0 : clockOf(leaf, motionTime)))
    if (live && leaf.material.userData.figure?.uGlow) leaf.material.userData.figure.uGlow.value = motion.glow
    if (live && leaf.flickers) for (const { solid } of leaf.batches) solid.userData.flicker?.at(leaf.eff.flicker, rest || state.calm ? null : Math.max(0, motionTime))
    const shown = next?.acts?.paint(leaf) ?? true
    const actingTime = rest ? 0 : motionTime
    leaf.deform?.(actingTime)
    let place = leaf.acting ? leaf.acting(actingTime) : leaf.place
    if (leaf.link) {
      const parentInverse = leaf.parent.matrixWorld.clone().invert()
      const a = originOf(leaf.link[0], new Vector3()).applyMatrix4(parentInverse)
      const b = originOf(leaf.link[1], new Vector3()).applyMatrix4(parentInverse)
      place = spanMatrix(a, b, tmp2, a.distanceTo(b) / leaf.linkRest)
    }
    const step = rest ? null : morphed(leaf, now)
    if (step !== null && !leaf.link) place = between(leaf.morph.place, leaf.place, step, morphPlace)
    leaf.copyMatrices ||= leaf.copies.map(() => new Matrix4())
    for (const batch of leaf.batches) { batch.shown = false; batch.drawn = false }
    // Members of a march keep their mover's clock (story.mjs); the rest of a moving group read its travel.
    const marchTau = leaf.marchBy ? (rest || atHome ? 0 : tauOf(leaf.marchBy, motionTime)) : 0
    for (let c = 0; c < leaf.copies.length; c++) {
      const copy = leaf.copies[c]
      // A piece first posed well after its start (the page was busy building when its moment passed: the builder's
      // arrivals, queued with pace.arrival) grows in from this frame instead of popping in part-grown or whole. A start already seen is left alone; a piece
      // on words, or one shown whole, is never moved.
      if (!rest && copy.rebase && copy.start !== null && copy.seenStart !== copy.start) {
        if (copy.hideAt === null && now > copy.start + copy.lag + REBASE_LATE) copy.start = now - copy.lag
        copy.seenStart = copy.start
      }
      const out = leaf.copyMatrices[c].copy(copy.array)
      const formation = next?.acts?.formation(leaf, copy, out)
      if (copy.march && !formation) {
        const step = marchPose(copy.march, marchTau, !rest && state.calm)
        copy.travel = step
        out.premultiply(marchTurn(tmp, step, copy.spot, copy.rest)).premultiply(tmp.makeTranslation(...step.offset))
      }
      if (motion.orbit) out.multiply(motion.orbit)
      if (motion.advance) out.multiply(advanceMatrix.makeTranslation(...motion.advance))
      let fade = 1
      if (leaf.flow) {
        const phase = pathPhase(leaf, copy.flowIndex, rest ? 0 : clockOf(leaf, motionTime), rest)
        fade = phase.fade
        out.multiply(flowPlace(leaf, place, phase.u, tmp))
      } else {
        if (leaf.rig && formation) {
          const unit = worldScale(leaf.parent) * (leaf.node.spread.size || 1)
          const travel = { distance: formation.distance / unit, speed: formation.speed / unit }
          out.multiply(rigMatrix(leaf.rig, { spot: copy.spot, travel, tau, calm: state.calm, still: rest }, rigM))
        } else if (leaf.rig) out.multiply(rigOf(leaf, copy, tau, motionTime, rest))
        out.multiply(place)
      }
      out.multiply(motion.matrix)
      next?.pose(leaf.id, out)
      if (liquid?.kind === 'pool') {
        // Scale around the cavity floor, never the volume's centre. The rim and outer glass stay fixed.
        waterScale.makeScale(1, Math.max(level, 1e-8), 1)
        waterScale.elements[13] = (level - 1) * liquid.height / 2
        out.multiply(waterScale)
      }
      for (const batch of leaf.batches) {
        const lag = batch.mirrored ? copy.lag : 0 // a mirror's second side, coming after the first
        const progress = batch.draw.array
        const d = rest ? 1 : drawProgress(copy, now, lag)
        if (progress[c * 3] !== d) { progress[c * 3] = d; batch.drawn = true }
        const grow = rest ? 1 : copyScale(copy, now, lag)
        // What lies on the ground (drape) is written where it lies: it comes whole, never grown from the scene's middle;
        // a zone's glow fades up and a line's words are written in as it would have grown.
        const laid = leaf.node.drape !== undefined
        const s = (!shown || level <= 0 ? 0 : 1) * (laid ? (grow > 1e-4 ? 1 : 0) : grow) * fade * motion.scale
        if (live && laid && c === 0 && leaf.material.uniforms?.uDraw) leaf.material.uniforms.uDraw.value = Math.min(1, grow)
        // How much of its size a copy has now (growing, or a flow copy fading): the pen outline narrows with it, so a
        // small thing shrinking away does not turn into a blot of ink.
        const size = Math.min(1, grow * fade)
        if (progress[c * 3 + 1] !== size) { progress[c * 3 + 1] = size; batch.drawn = true }
        if (s <= 1e-4) { writeMatrix(batch.solid, c, ZERO); continue }
        batch.shown = true
        tmp.copy(out)
        // Grown from where it touches what it sits on (the pivot), else from its middle.
        if (leaf.pivot && s !== 1) tmp.multiply(leaf.pivot).scale(growBy.setScalar(s)).multiply(leaf.pivotBack)
        else tmp.scale(growBy.setScalar(s))
        if (step !== null) tmp.multiply(between(leaf.morph.box, STILL, step, morphBox))
        ground?.liftCopy(leaf, batch, out, tmp)
        writeMatrix(batch.solid, c, tmp)
        if (batch.points && c === 0) { batch.points.matrix.copy(tmp); batch.points.material.uniforms.uDraw.value = d }
      }
    }
    for (const batch of leaf.batches) {
      if (batch.drawn) batch.draw.needsUpdate = true
      const visible = batch.shown
      batch.solid.visible = visible
      if (batch.ink) batch.ink.visible = visible
      if (batch.under) batch.under.visible = visible
      if (batch.stencil) batch.stencil.visible = visible
      if (batch.lines) batch.lines.visible = visible
      if (batch.hidden) batch.hidden.visible = visible
      if (batch.linesHalo) batch.linesHalo.visible = visible
      if (batch.hiddenHalo) batch.hiddenHalo.visible = visible
      if (batch.points) batch.points.visible = visible
    }
  }

  /**
   * How far a copy has drawn itself in (0..1): a sweep up the part (ease-out), then held; swept out when it goes. On the
   * centre stage a piece comes whole (its lines at once; it pops in). `lag`: its side's wait (a mirror's second side).
   */
  function drawProgress (copy, now, lag = 0) {
    if (copy.start === null || now < copy.start + lag) return 0
    if (state.pop && copy.hideAt === null) return 1
    const draw = state.calm || state.pop ? 1e-3 : BLUEPRINT.drawSeconds
    const done = easeOut(((copy.hideAt ?? now) - copy.start - lag) / draw)
    if (copy.hideAt === null) return done
    return Math.max(0, done * (1 - (now - copy.hideAt) / BLUEPRINT.undrawSeconds))
  }

  function copyScale (copy, now, lag = 0) {
    if (copy.start === null) return 0
    const start = copy.start + lag
    // The centre stage, in either look: set down whole, popping in from where it touches (POP).
    const grows = state.pop ? t => popScale(t, copy.pop ?? POP.seconds, state.calm) : t => growScale(t, state.calm)
    // Blueprint: full size from the start; the lines do the appearing (and the going).
    if (state.drawIn && !state.pop) return now < start ? 0 : (copy.hideAt !== null && drawProgress(copy, now) <= 0 ? 0 : 1)
    if (copy.hideAt !== null) return shrinkScale(now - copy.hideAt) * (now - start >= 0 ? grows(copy.hideAt - start) : 0)
    const grow = grows(now - start)
    // An edited part pops from part size (copy.from) rather than growing from nothing.
    return copy.from ? copy.from + (1 - copy.from) * grow : grow
  }

  /** Poses everything at `now` (seconds, the build clock) and `motionTime` (seconds, the motion clock). */
  let lastMotion = 0
  let placed = false
  function update (now, motionTime, rest = false) {
    runSteps(poseSteps(now, motionTime, rest))
  }
  function * poseSteps (now, motionTime, rest = false) {
    if (!rest) lastMotion = motionTime
    if (!rest) {
      // A part starts moving the moment it starts to appear (its beat), on the motion clock.
      // `hold`: a motion kept back a moment (the centre stage's finale waits for the names to fade).
      // `ready`: its Play cue has come, and what it waits for (after) has ended (story.mjs). storyAt: when it first moved.
      for (const leaf of leaves) if (leaf.motionStart === null && leaf.pendingStart != null && now >= leaf.pendingStart && !(now < leaf.hold) && ready(leaf, now, motionTime)) { leaf.motionStart = motionTime; leaf.cue = null; leaf.storyAt ??= motionTime }
      for (const frame of frames) if (frame.motionStart === null && frame.start != null && now >= frame.start && !(now < frame.hold) && !(incoming.size && now < seenFrom(frame)) && ready(frame, now, motionTime)) { frame.motionStart = motionTime; frame.cue = null; frame.storyAt ??= motionTime }
    }
    ground?.reset()
    for (const frame of frames) poseFrame(frame, now, motionTime, rest)
    next?.update(rest ? 0 : motionTime, frames, rest || !live)
    root.updateMatrixWorld(!placed || Boolean(next) || objects.length > 0) // the first time all, then what moved
    placed = true
    // What stands on the ground goes with it (ground.mjs: a terrain's height, a ripple passing under it).
    if (ground?.liftUnits(motionTime, rest)) root.updateMatrixWorld(true)
    for (const leaf of leaves) {
      if (!live && leaf.order % 32 === 0) yield
      if (!leaf.link) poseLeaf(leaf, now, motionTime, rest)
    }
    if (riders.length) ride(rest)
    if (floored.length && !rest) keepOffFloor()
    if (next || riders.length || floored.length) root.updateMatrixWorld(Boolean(next) || floored.length > 0) // (a ride marks the frames it moves; written over whole, thousands of still parts would be placed again each picture)
    for (const leaf of leaves) if (leaf.link) poseLeaf(leaf, now, motionTime, rest)
    if (follow) keepHome(rest)
    for (const section of activeCuts) {
      section.planes[0].set(axisVector(section.spec.axis).negate(), section.at).applyMatrix4(root.matrixWorld)
      const plane = section.planes[0]
      section.look.uCutPlane.value.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    }
    if (live) effects.update(now, motionTime, rest)
  }
  const followAt = new Vector3()
  /** The travelling subject back at its home place: the root (the whole world) shifted by how far it has gone. */
  function keepHome (rest) {
    const shift = followAt.setFromMatrixPosition(follow.frame.object.matrixWorld).sub(root.position).sub(follow.home)
    if (rest) shift.set(0, 0, 0)
    root.position.copy(shift).negate()
    root.updateMatrixWorld(true)
  }

  // ---- measuring ------------------------------------------------------------------------------------------------
  const corner = new Vector3()
  const flowing = new Set(frames.filter(f => f.flow).map(f => f.object))
  const travels = leaf => { if (leaf.flow) return true; for (let o = leaf.parent; o; o = o.parent) if (flowing.has(o)) return true; return false }
  // What travels a flow (a shoal, bubbles, parcels) draws a lighter line: it passes by, it is not the subject.
  for (const leaf of leaves) { leaf.passing = travels(leaf); if (leaf.passing) lighten(leaf) }
  function lighten (leaf) {
    for (const batch of leaf.batches) {
      const [clipped, glow, fine] = batch.lineArgs
      if (batch.lines) batch.lines.material = lineFor(clipped, false, glow, fine, false, true, false, false, leaf.section)
      if (batch.linesHalo) batch.linesHalo.material = lineFor(clipped, false, glow, fine, true, true, false, false, leaf.section)
    }
  }
  /** Grows `into` by every shown copy of one leaf, as posed now, in world space (world matrices already current). */
  // `known`: a box that needs no telling of what lies inside it already.
  const measureLeaf = (into, leaf, known = null) => {
    for (const batch of leaf.batches) {
      for (let c = 0; c < leaf.copies.length; c++) {
        batch.solid.getMatrixAt(c, tmp)
        if (tmp.determinant() === 0) continue
        tmp.premultiply(batch.solid.matrixWorld)
        if (known && liesInside(known, batch.solid.geometry, tmp)) continue
        includeGeometry(into, batch.solid.geometry, tmp)
      }
    }
    return into
  }
  /** Grows `into` by every shown copy of the leaves `only` accepts, as posed now, in world space. */
  const measure = (into, only = null) => {
    root.updateMatrixWorld(true)
    for (const leaf of leaves) if (!only || only(leaf)) measureLeaf(into, leaf)
    return into
  }
  // ---- what an edit left as it was ---------------------------------------------------------------------------------
  const same16 = (a, b) => a === b || (a && b && a.elements.every((v, n) => v === b.elements[n]))
  /** The parts of this figure that are, stand and move in every way as in `old`: Map leaf → its leaf there. */
  function sameWays (old) {
    const known = new Map()
    const rides = new Map(riders.map(ride => [ride.item, ride])), rodeBefore = new Map(old.relations.map(ride => [ride.item, ride]))
    const framesHere = new Map(frames.map(frame => [frame.object, frame])), framesThere = new Map(old.frames.map(frame => [frame.object, frame]))
    const itemOf = (figure, name) => { const entry = figure.named.get(String(name).toLowerCase()) || figure.byId.get(String(name).toLowerCase()); return entry && (entry.leaves[0] || entry.frames[0]) }
    const here = { named, byId }
    const both = (a, b) => a ? Boolean(b) && same(a, b) : !b
    const same = (a, b) => {
      if (known.has(a)) return known.get(a) === b
      known.set(a, null) // a ring of parts that hold each other: measured again
      if (a.acting || b.acting) return false // the set or a partner's timing can change a pose
      if (!same16(a.place, b.place) || !same16(a.base, b.base) || !same16(a.mirror, b.mirror) || a.written !== b.written) return false
      if (/"(after|route)":/.test(a.written)) return false // it waits for another, or goes by where others stand
      if (JSON.stringify(a.axes) !== JSON.stringify(b.axes) || JSON.stringify(contactOf(a.node)) !== JSON.stringify(contactOf(b.node))) return false
      if (a.batches) {
        if (a.geometry !== b.geometry || a.linkRest !== b.linkRest || ((a.rig || b.rig || a.node.liquid || b.node.liquid) && JSON.stringify([a.rig, a.node]) !== JSON.stringify([b.rig, b.node])) || a.copies.length !== b.copies.length || a.sides.length !== b.sides.length) return false
        if (!a.sides.every((side, n) => same16(side, b.sides[n])) || !a.copies.every((copy, n) => same16(copy.array, b.copies[n].array))) return false
      }
      const names = [...(a.link || []), ...(a.flow ? [a.flow.from, a.flow.to, a.flow.along].flat() : [])].filter(name => typeof name === 'string')
      if (!names.every(name => both(itemOf(here, name), itemOf(old, name)))) return false
      let p = containing(a), q = containing(b)
      while (p !== root && q !== old.root && !framesHere.has(p) && !framesThere.has(q)) { if (!same16(p.matrix, q.matrix)) return false; p = p.parent; q = q.parent }
      if (!both(framesHere.get(p), framesThere.get(q))) return false
      const ride = rides.get(a), rode = rodeBefore.get(b)
      if (Boolean(ride) !== Boolean(rode) || (ride && (ride.parentMirrored !== rode.parentMirrored || !same(ride.on, rode.on)))) return false
      known.set(a, b)
      return true
    }
    const out = new Map()
    for (const [id, entry] of byId) {
      const was = old.byId.get(id)
      if (was) entry.leaves.forEach((leaf, n) => { const twin = was.leaves[n]; if (twin?.reach && twin.rest && (twin.home || !advancing) && same(leaf, twin)) out.set(leaf, twin) })
    }
    return out
  }
  /** leaf → whether anything moves it: its own motion, what it is in, rides on or runs between. */
  function stirring () {
    const known = new Map()
    const rides = new Map(riders.map(ride => [ride.item, ride.on])), at = new Map(frames.map(frame => [frame.object, frame]))
    const stirs = item => {
      if (known.has(item)) return known.get(item)
      known.set(item, false)
      let moves = Boolean(item.own.length || item.flow || item.rig || item.node.liquid)
      for (let p = containing(item); p && !moves; p = p.parent) if (at.has(p)) { moves = stirs(at.get(p)); break }
      moves ||= Boolean(rides.has(item) && stirs(rides.get(item)))
      moves ||= Boolean(item.link?.some(name => { const end = named.get(String(name).toLowerCase()); return end && [...end.leaves, ...end.frames].some(stirs) }))
      known.set(item, moves)
      return moves
    }
    return stirs
  }
  /** From when on what puts itself together stands in its place (never: it goes away again). */
  const standsFrom = frame => frame.node.assemble.reverse == null ? frame.assembly.end + 0.01 : Infinity
  const landings = frames.filter(frame => frame.assembly).map(standsFrom)
  const inPlace = frame => state.spread == null && lastMotion >= standsFrom(frame)
  /**
   * leaf → what carries it, for the parts that stand still in what carries them (joined.mjs): the root, or the nearest
   * frame that moves. Left out: what moves by itself, is cut open, or is still on its way to a new place. null: not now.
   */
  function carriers () {
    if (next || cut || rippleReady && ground?.rippling?.(lastMotion)) return null
    const rides = new Set(riders.map(ride => ride.item))
    const carry = new Set([root, ...floored.map(each => each.object.holder), ...frames.filter(frame => frame.acting || (frame.assembly && !inPlace(frame)) || frame.own.length || frame.flow || frame.morph || frame.node.effect || rides.has(frame)).map(frame => frame.object)])
    const out = new Map()
    for (const leaf of leaves) {
      if (leaf.deform || leaf.acting || !leaf.batches.length || leaf.mode !== 'solid' || leaf.eff.backdrop || leaf.flickers || leaf.own.length || leaf.flow || leaf.rig || leaf.link || leaf.morph || leaf.section || leaf.node.liquid || leaf.node.board || leaf.node.drape !== undefined || rides.has(leaf) || leaf.copies.some(copy => copy.march || copy.start === null || copy.hideAt !== null)) continue
      let up = leaf.parent
      while (up && !carry.has(up)) up = up.parent
      if (up) out.set(leaf, up)
    }
    return out
  }
  /** These leaves and every one they need posed to stand where they should: { leaves, riders }, in the order posed. */
  function carriersOf (some) {
    const all = new Set()
    const rides = new Map(riders.map(ride => [ride.item, ride.on])), at = new Map(frames.map(frame => [frame.object, frame]))
    const need = item => {
      if (!item || all.has(item)) return
      all.add(item)
      need(rides.get(item))
      for (let p = containing(item); p; p = p.parent) if (at.has(p)) { need(at.get(p)); break }
      for (const name of item.link || []) { const end = named.get(String(name).toLowerCase()); need(end?.leaves[0]); need(end?.frames[0]) }
    }
    some.forEach(need)
    // Their objects and all those are in, the outermost first: the only places in the scene that have to be right.
    const chain = new Set()
    const line = object => { if (!object || chain.has(object)) return; line(object.parent); chain.add(object) }
    for (const item of all) { line(containing(item)); if (item.object) line(item.object); for (const { solid } of item.batches || []) line(solid) }
    return {
      leaves: leaves.filter(leaf => all.has(leaf)), frames: frames.filter(frame => all.has(frame)), riders: riders.filter(ride => all.has(ride.item)),
      place () { for (const object of chain) { object.updateWorldMatrix(false, false, true); object.matrixWorldNeedsUpdate = true } } // still owed to what else is in them
    }
  }
  /** Whether a leaf is the part `id` or inside the group `id`. */
  const within = (leaf, id) => { for (let e = byId.get(leaf.id); e; e = e.parentId ? byId.get(e.parentId) : null) if (e.id === id) return true; return false }
  /** One part's (or group's) box as posed now, every shown copy, in world space. */
  const measureId = (id, into) => {
    root.updateMatrixWorld(true)
    for (const leaf of leaves) if (within(leaf, id)) measureLeaf(into, leaf)
    return into
  }
  /**
   * Every part's and every group's box as posed now, in world space, in ONE pass: each leaf is measured once and its box
   * is added to its own entry and to every group above it. The same boxes measureId gives one id at a time (a box is the
   * least and the most of its points, so adding leaf boxes together loses nothing), without updating the whole tree and
   * scanning every leaf once for each id: a scene's report (index.mjs sceneState) asked that of every part, every 400 ms
   * while a model builds, so its cost grew with the square of the parts. → Map id → Box3, only ids with something shown.
   */
  const measureEvery = () => {
    root.updateMatrixWorld(true)
    const boxes = new Map()
    const own = new Box3()
    for (const leaf of leaves) {
      measureLeaf(own.makeEmpty(), leaf)
      if (own.isEmpty()) continue
      for (let e = byId.get(leaf.id); e; e = e.parentId ? byId.get(e.parentId) : null) {
        const box = boxes.get(e.id)
        if (box) box.union(own); else boxes.set(e.id, own.clone())
      }
    }
    return boxes
  }
  /** Each top-level thing's box as posed now, into `boxes` (top id → Box3, emptied first), in one pass. */
  const measureTops = boxes => {
    for (const box of boxes.values()) box.makeEmpty()
    root.updateMatrixWorld(true)
    for (const leaf of leaves) {
      if (!boxes.has(leaf.topId)) boxes.set(leaf.topId, new Box3())
      measureLeaf(boxes.get(leaf.topId), leaf)
    }
    return boxes
  }

  mark?.('bind')
  yield
  // ---- the rest pose: objects laid out, links get their geometry, the bounds are measured -----------------------
  yield * poseSteps(0, 0, true)
  // A world has a common physical scale. Presentation layout would resize
  // and separate walls from the coordinates used for collisions and routes.
  if (objects.length && !next?.fixedLayout) {
    yield * layoutObjectsSteps({ objects, leaves, frames, named, measure, travels, flowPath, update: () => update(0, 0, true), toyScale: Boolean(figure.board) })
    // Layout can move one object's rails relative to a rider in another object.
    if (objects.length > 1 || looseParts.length) {
      for (const item of [...frames, ...leaves]) if (item.flow?.type === 'ride') item.path = null
    }
  }
  // A fixed root with no paths or links already has its final rest pose.
  const dependent = next || leaves.some(l => l.link || l.flow || l.rig) || frames.some(f => f.flow)
  if (dependent || objects.length > 1 || (objects.length && looseParts.length)) yield * poseSteps(0, 0, true)
  // The story (story.mjs): routes from where the parts now stand, crowds marching member by member, waits (after).
  resolveStory({ leaves, frames, byId, named, measureId, update: () => update(0, 0, true) })
  for (const leaf of leaves) {
    if (!leaf.link) continue
    leaf.parent.updateWorldMatrix(true, false)
    const inverse = leaf.parent.matrixWorld.clone().invert()
    const a = originOf(leaf.link[0], new Vector3()).applyMatrix4(inverse)
    const b = originOf(leaf.link[1], new Vector3()).applyMatrix4(inverse)
    leaf.linkRest = Math.max(a.distanceTo(b), 1e-4)
    attachBatches(leaf, geometryFor(leaf.node, leaf.linkRest))
  }
  if (dependent || leaves.some(l => l.marchBy) || frames.some(f => f.marchBy)) yield * poseSteps(0, 0, true)
  // The ground: who stands on it, measured as laid out with nothing lifted; from here on every pose lifts them.
  {
    const board = figure.board
    const [bx, bz] = board?.at || [0, 0]
    const span = board ? Math.min(board.size[0], board.size[1]) : roughRadius * 2
    const extent = board ? [bx - board.size[0] / 2, bz - board.size[1] / 2, bx + board.size[0] / 2, bz + board.size[1] / 2] : [-roughRadius, -roughRadius, roughRadius, roughRadius]
    // On a terrain the ground is the land, in the figure's space (the field is the board's own, round its middle).
    const land = terrain && board ? { heightAt: (x, z) => terrain.heightAt(x - bx, z - bz), waterAt: (x, z) => terrain.waterAt(x - bx, z - bz) } : null
    const made = createGround({ root, leaves, frames, objects, terrain: land, span, extent })
    if (made.active) {
      made.prepare(measureLeaf)
      ground = made
      yield * poseSteps(0, 0, true)
    }
  }

  // The floor (keepOffFloor): a plain board's top, with no terrain, ground lifts or cut-away. What stands in water may
  // sink to its bottom, and what is below the board at rest was written so (a keel, a cellar): those are left alone.
  if (figure.board && !terrain && !ground && !figure.cut) {
    const WET = /water|sea|lake|river|pond|ocean|harbou?r|canal|moat/i
    const wet = (figure.board.regions || []).filter(r => Array.isArray(r.from) && Array.isArray(r.to) && (r.color === 'water' || r.material === 'water' || WET.test(r.name || '')))
    const [bx, bz] = figure.board.at || [0, 0]
    const overWater = (x, z) => wet.some(r => x >= Math.min(r.from[0], r.to[0]) + bx && x <= Math.max(r.from[0], r.to[0]) + bx && z >= Math.min(r.from[1], r.to[1]) + bz && z <= Math.max(r.from[1], r.to[1]) + bz)
    const ON_FLOOR = new Set(['advance', 'pivot', 'slide', 'swing', 'orbit']) // a track is led by hand: it goes where it says
    root.updateMatrixWorld(true)
    for (const object of objects) {
      const mine = leaves.filter(leaf => leaf.owner === object && !travels(leaf) && !leaf.node.board)
      const moving = [...mine, ...frames.filter(f => f.owner === object)].some(item => item.own.some(m => ON_FLOOR.has(m.type)))
      if (!mine.length || !moving) continue
      const box = new Box3()
      for (const leaf of mine) measureLeaf(box, leaf)
      if (box.isEmpty() || box.min.y - root.position.y < floorY - 0.05) continue
      const middle = box.getCenter(new Vector3())
      if (overWater(middle.x - root.position.x, middle.z - root.position.z) || mine.some(leaf => leaf.eff.material === 'water')) continue
      floored.push({ object, leaves: mine, base: object.holder.matrix.clone() })
    }
  }

  let vertices = 0
  for (const leaf of leaves) for (const batch of leaf.batches) vertices += batch.solid.geometry.attributes.position.count * batch.solid.count
  if (vertices > LIMITS.vertices) { disposeAll(); throw new TooDetailed(vertices) }

  const bounds = new Box3()
  const solidBounds = new Box3() // the parts that do not travel along a flow (their own motion swept): what the figure stands on
  const heroBounds = new Box3() // everything but the board: framed alone while a late board is still to come
  // The things themselves (their own motion swept): no board, nothing travelling a flow. What the camera keeps large (a
  // car on a factory floor, a submarine over the sea bed, a plane down its runway) and what casts the contact shadow
  // onto a board.
  const coreBounds = new Box3()
  const core = leaf => !leaf.eff.backdrop && !leaf.eff.surrounds && !travels(leaf) && !leaf.node.board && !leaf.eff.scenery
  if (cutSpec) {
    root.updateMatrixWorld(true)
    const enclosed = enclosedWorkingParts(leaves, sceneSection)
    for (const leaf of enclosed) {
      // Nothing has been drawn yet. Rebuild this leaf's batches together so solid, ink, seams, hatching and hidden
      // lines all agree, including when this build shares cached materials with an already-visible scene.
      leaf.eff = { ...leaf.eff, cut: false }
      const pulseGlow = leaf.own.some(m => m.type === 'pulse' && m.glow)
      Object.assign(leaf, materialFor(leaf.eff, leaf.id, pulseGlow, leaf.geometry, leaf.node, leaf.flush))
      for (const { holder } of leaf.batches) {
        holder.traverse(obj => { if (obj.isInstancedMesh) obj.dispose() })
        holder.removeFromParent()
      }
      leaf.batches = []
      attachBatches(leaf, leaf.geometry)
    }
    if (enclosed.length) update(0, 0, true)
  }
  // Each pose adds to all four. At rest alone is not enough: a looping advance is faded to nothing at the start of its
  // loop, so a plane taking off would measure as a point.
  // A globe's world-aligned box gains two empty corners when viewed on the diagonal. Fit the same sampled
  // geometry (and every sampled motion pose) in the opening camera's horizontal frame on a narrow touch stage.
  const compactBasis = !next && Number.isFinite(compactYaw) && !leaves.some(l => l.node.board || l.eff.scenery || travels(l))
    ? new Matrix4().makeRotationY(-compactYaw * DEG) : null
  const depthSlices = compactBasis ? Array.from({ length: 8 }, () => new Box3()) : []
  // Each part keeps its own reach, the box it stays in through all its motions, and the frames are put together from
  // those: the next version of the figure takes over the reach of every part that is and moves as it was (sameWay), so
  // a save measures only what it changed.
  const kindOf = leaf => leaf.eff.backdrop ? [] : travels(leaf)
    ? (leaf.node.board ? [bounds] : [bounds, heroBounds])
    : leaf.node.board ? [bounds, solidBounds] : leaf.eff.scenery || leaf.eff.surrounds ? [bounds, heroBounds, solidBounds] : [bounds, heroBounds, solidBounds, coreBounds]
  const gather = () => { for (const leaf of leaves) if (!leaf.reach.isEmpty()) for (const box of kindOf(leaf)) box.union(leaf.reach) }
  function * measureAll (parts = leaves) {
    if (parts === leaves) root.updateMatrixWorld(true)
    for (const [n, leaf] of parts.entries()) {
      if (n % 16 === 0) yield
      measureLeaf(leaf.reach, leaf, leaf.reach)
    }
    if (!compactBasis) return
    gather()
    if (bounds.isEmpty()) return
    const range = bounds.clone().applyMatrix4(compactBasis)
    const span = Math.max(range.max.z - range.min.z, 1e-6)
    for (const leaf of leaves) {
      for (const { solid } of leaf.batches) {
        for (let i = 0; i < leaf.copies.length; i++) {
          solid.getMatrixAt(i, tmp)
          if (tmp.determinant() === 0) continue
          tmp.premultiply(solid.matrixWorld).premultiply(compactBasis)
          includeDepthSlices(depthSlices, range.min.z, span, solid.geometry, tmp)
        }
      }
    }
  }
  // The things doing all they do but travel (homeCore): what the camera keeps first (index.mjs keptBox).
  const homeCore = new Box3()
  const advancing = [...leaves, ...frames].some(item => item.own.some(m => m.type === 'advance'))
  function * measureHome (now, motionTime, rest = false) {
    if (!advancing) return
    atHome = true
    yield * poseSteps(now, motionTime, rest)
    measure(homeCore, core)
    atHome = false
    yield * poseSteps(now, motionTime, rest)
  }
  for (const item of [...leaves, ...frames]) item.written = item.own.length || item.flow ? JSON.stringify([item.own, item.flow]) : '' // as built: an edit may change its pace later (takeOver)
  // What the last version measured, for a figure whose parts move by their own motions alone.
  const plainly = !whole && !next && !compactBasis && !ground && !floored.length && !leaves.some(l => l.marchBy) && !frames.some(f => f.marchBy)
  const waysBefore = plainly && before?.plainly ? sameWays(before) : null
  for (const leaf of leaves) leaf.reach = new Box3()
  root.updateMatrixWorld()
  for (const [n, leaf] of leaves.entries()) {
    if (n % 16 === 0) yield
    leaf.rest = waysBefore?.get(leaf)?.rest || measureLeaf(new Box3(), leaf)
    leaf.reach.copy(leaf.rest)
  }
  gather()
  if (compactBasis) yield * measureAll()
  // The top of a base the model brings with it (a plinth, a road, a quay): the highest of the wide, low things at its
  // foot, null when it stands on the floor itself. Its shadow falls there too (drop-shadow.mjs).
  let baseTop = null
  let waterBox = null // and the widest body of water it has
  for (const leaf of leaves) {
    if (leaf.eff.scenery || leaf.eff.backdrop || leaf.mode === 'hole' || solidBounds.isEmpty()) continue
    const leafBox = leaf.rest
    if (leaf.node.liquid?.kind === 'pool' && !leafBox.isEmpty() && !(waterBox && waterBox.getSize(growBy).length() > leafBox.getSize(growBy).length())) waterBox = leafBox.clone()
    if (leafBox.isEmpty() || leafBox.max.y - solidBounds.min.y > (solidBounds.max.y - solidBounds.min.y) * 0.25) continue
    const share = axis => (leafBox.max[axis] - leafBox.min[axis]) / Math.max(solidBounds.max[axis] - solidBounds.min[axis], 1e-9)
    if (share('x') * share('z') > 0.5) baseTop = Math.max(baseTop ?? -Infinity, leafBox.max.y)
  }
  if (!plainly) yield * measureHome(0, 0, true)
  // Each top-level thing's box at rest and at home, at full size (a looping advance is faded out at the start of its
  // loop): index.mjs frames the one the words are about on the centre stage.
  atHome = true
  if (advancing || next || ground) yield * poseSteps(0, 0, true)
  if (plainly && advancing) {
    root.updateMatrixWorld()
    for (const [n, leaf] of leaves.entries()) {
      if (n % 16 === 0) yield
      const old = waysBefore?.get(leaf)
      leaf.restHome = old?.restHome || measureLeaf(new Box3(), leaf)
      leaf.home = (old?.home || leaf.restHome).clone()
    }
  }
  const restTops = !plainly && (advancing || next || ground) ? measureTops(new Map()) : new Map()
  if (!restTops.size) for (const leaf of leaves) { if (!restTops.has(leaf.topId)) restTops.set(leaf.topId, new Box3()); restTops.get(leaf.topId).union(leaf.restHome || leaf.rest) }
  // A moving plate, stand or background can carry the centre of the whole scene beyond the casing's front face.
  const targetBounds = cutSpec && cutSpec.at === undefined
    ? measure(new Box3(), leaf => leaf.section === sceneSection && (!namedCut.size || leaf.eff.namedCut))
    : null
  /**
   * Which way the cut opens: as written, except along a long part that carries others. "The barrel, open to the right" would
   * take the front half of a rifle's barrel away and leave its sight and muzzle in the air. It opens on the side facing the
   * viewer then, so its inside shows over its whole length. A long thing that carries nothing on that half (a log, a cable)
   * is still cut across.
   */
  const openSide = () => {
    const open = Array.isArray(cutSpec.open) ? v3(cutSpec.open) : v3(OPEN[cutSpec.open || 'front'])
    if (open.lengthSq() < 1e-9) open.set(0, 0, 1)
    open.normalize()
    if (!targetBounds || targetBounds.isEmpty()) return open
    const size = targetBounds.getSize(new Vector3()).toArray()
    const long = size.indexOf(Math.max(...size))
    if (Math.abs(open.getComponent(long)) < 0.9 || size[long] < 3 * Math.max(...size.filter((_, i) => i !== long))) return open
    const touching = targetBounds.clone().expandByScalar(size[long] * 0.02)
    const middle = targetBounds.getCenter(new Vector3()).dot(open)
    const box = new Box3()
    const carries = leaves.some(leaf => {
      if (leaf.section === sceneSection || !core(leaf)) return false
      measureLeaf(box.makeEmpty(), leaf)
      return !box.isEmpty() && touching.intersectsBox(box) && !touching.containsBox(box) && box.getCenter(new Vector3()).dot(open) > middle
    })
    return carries ? v3(long === 2 ? OPEN.left : OPEN.near) : open
  }
  const cutOpens = cutSpec ? openSide() : null
  // Model ordinary water inside a glass vessel with a clear body. The mapped water finish on boards, seas and
  // open surfaces retains its existing shader. Test the as-built world bounds, including transformed groups.
  const fills = leaves.filter(l => l.mode === 'solid' && l.eff.material === 'water' && !l.node.liquid && !l.node.board && !l.eff.scenery)
  if (fills.length && leaves.some(l => PRESETS[l.preset]?.glass)) {
    const instances = leaf => leaf.batches.flatMap(({ solid }) => {
      if (!solid.geometry.boundingBox) solid.geometry.computeBoundingBox()
      return Array.from({ length: leaf.copies.length }, (_, i) => {
        const matrix = new Matrix4()
        solid.getMatrixAt(i, matrix)
        return { matrix: matrix.premultiply(solid.matrixWorld), geometry: solid.geometry }
      }).filter(instance => instance.matrix.determinant() !== 0)
    })
    const vessels = leaves.filter(l => PRESETS[l.preset]?.glass && l.mode !== 'hole').flatMap(leaf =>
      instances(leaf).map(({ matrix, geometry }) => ({ owner: leaf.owner, inverse: matrix.invert(), bounds: geometry.boundingBox })))
    for (const fill of fills) {
      // Each copy must fit one vessel in its own coordinates. Two separated flasks leave the space between them dry.
      const copies = instances(fill)
      const enclosed = copies.length && copies.every(({ matrix, geometry }) => vessels.some(vessel =>
        vessel.owner === fill.owner && vessel.bounds.containsBox(includeGeometry(new Box3(), geometry, tmp.multiplyMatrices(vessel.inverse, matrix)))))
      if (!enclosed) continue
      const pulseGlow = fill.own.some(m => m.type === 'pulse' && m.glow)
      fill.material = materialFor(fill.eff, fill.id, pulseGlow, fill.geometry, fill.node, fill.flush, true).material
      for (const batch of fill.batches) {
        batch.solid.material = fill.material
        batch.solid.layers.disable(SHADOW_LAYER)
        batch.solid.castShadow = false
        batch.solid.layers.disable(SEAM_LAYER)
        batch.solid.layers.enable(GLASS_COVERAGE_LAYER)
        batch.solid.userData.seamId = 0
      }
    }
  }
  atHome = false
  if (advancing || next || ground) yield * poseSteps(0, 0, true)
  // A named assembly written with no place of its own (its pieces carry the offsets): the middle of its pieces at rest,
  // in the assembly's own frame, so its name points at it and not at an origin that may sit in empty space or on the
  // ground (index.mjs anchorOf). One with a place, a motion or copies of its own keeps its origin (a hub, an axle).
  let everyBox = null // measured once for all of them (nothing is posed again inside this loop)
  for (const entry of byId.values()) {
    const node = entry.node
    if (!node.group || !entry.label || entry.label.at || entry.frames.length !== 1) continue
    const frame = entry.frames[0]
    if (node.at || node.on !== undefined || node.between || frame.own.length || frame.flow) continue
    const box = (everyBox ??= measureEvery()).get(entry.id)
    if (!box || box.isEmpty() || frame.object.matrixWorld.determinant() === 0) continue
    const middle = box.getCenter(new Vector3()).applyMatrix4(frame.object.matrixWorld.clone().invert())
    if (Number.isFinite(middle.x + middle.y + middle.z)) entry.middle = middle
  }
  next?.expand([bounds, heroBounds, solidBounds, coreBounds], measureId)
  const groundY = solidBounds.isEmpty() ? null : solidBounds.min.y
  mark?.('rest')
  // Moving parts: sample their motion over a few seconds so the frame holds them as they travel.
  const moving = leaves.some(l => l.own.length || l.flow) || frames.some(f => f.own.length || f.flow)
  if (moving) {
    for (const item of [...leaves, ...frames]) item.motionStart = 0
    for (const leaf of leaves) for (const copy of leaf.copies) { copy.start = -10; copy.seenStart = -10 } // shown whole: never re-based
    const all = [...leaves, ...frames].flatMap(item => [...item.own, ...(item.flow ? [item.flow] : [])])
    // Only what moves is measured, only what moved otherwise before than now, and only that is posed, with what it rides
    // on or runs between. A floor, a ground, a way of one's own or a march needs the whole figure posed.
    const stirs = stirring()
    const movers = plainly ? leaves.filter(leaf => stirs(leaf) && !waysBefore?.get(leaf)) : leaves
    if (waysBefore) for (const leaf of leaves) { const old = waysBefore.get(leaf); if (old) leaf.reach.copy(old.reach) }
    const posed = plainly ? carriersOf(movers) : null
    const steady = plainly && !frames.some(f => f.own.length || f.flow) && !riders.some(r => !r.item.batches)
    let started = false
    function * sample (time, home = false) {
      if (!movers.length) return
      yield
      if (!plainly) {
        yield * poseSteps(1e3, time)
        yield * measureAll()
        if (home) yield * measureHome(1e3, time)
        return
      }
      const pose = () => {
        if (!steady || !started) { for (const frame of started ? posed.frames : frames) poseFrame(frame, 1e3, time, false); if (started) posed.place(); else root.updateMatrixWorld() }
        started = true
        for (const leaf of posed.leaves) if (!leaf.link) poseLeaf(leaf, 1e3, time, false)
        if (posed.riders.length) { ride(false, posed.riders); if (!steady) posed.place() }
        for (const leaf of posed.leaves) if (leaf.link) poseLeaf(leaf, 1e3, time, false)
      }
      pose()
      yield * measureAll(movers)
      if (!home || !advancing) return
      atHome = true
      pose()
      for (const leaf of movers) measureLeaf(leaf.home, leaf, leaf.home)
      atHome = false
    }
    // A motion that waits (delay) is sampled from when it starts.
    const waits = Math.max(0, ...all.map(m => m.delay || 0))
    for (let k = 1; k <= 12; k++) yield * sample(k * 0.37, true)
    if (waits > 0) for (let k = 1; k <= 12; k++) yield * sample(waits + k * 0.37, true)
    // An advance or a pivot can take longer than that: hold the frame on its whole way too (an advance is a straight
    // run between points).
    const once = all.filter(m => m.type === 'pivot' || m.type === 'advance')
    const longest = Math.max(0, ...once.map(m => motionLength(m) ?? (m.delay || 0) + (m.period || (m.type === 'pivot' ? 2 : 6))))
    if (longest > 4.4) for (let k = 1; k <= 10; k++) yield * sample(longest * k / 10)
    // Sample each path corner at its distance-weighted time, and full cycles of slower periodic motions.
    const samples = new Set()
    if (cast) for (const actor of cast.values()) for (const beat of actor.beats) samples.add(beat.end)
    for (const motion of all) {
      const delay = motion.delay || 0
      const period = motion.period || 6
      if (motion.type === 'advance' && motion.path?.length > 1) {
        const lengths = motion.path.slice(1).map((point, index) => v3(point).distanceTo(v3(motion.path[index])))
        const total = lengths.reduce((sum, length) => sum + length, 0)
        let travelled = 0
        for (const length of [0, ...lengths]) {
          travelled += length
          const progress = total ? travelled / total : 0
          const time = motion.loop ? progress : progress < 0.5 ? Math.cbrt(progress / 4) : 1 - Math.cbrt((1 - progress) / 4)
          samples.add(delay + period * time)
        }
      } else if (motion.type === 'track') {
        const step = Math.max(1, Math.ceil(motion.keys.length / 24))
        motion.keys.forEach((key, k) => { if (k % step === 0 || k === motion.keys.length - 1) samples.add(delay + key.at) })
      } else if (motion.type === 'ride') {
        const lap = motionLength(motion) - delay
        for (let phase = 0; phase <= 24; phase++) samples.add(delay + lap * phase / 24)
      } else if (['orbit', 'slide', 'spin', 'swing'].includes(motion.type)) {
        for (let phase = 0; phase <= 16; phase++) samples.add(delay + period * phase / 16)
      }
    }
    for (const time of [...samples].slice(0, 512)) yield * sample(time)
    for (const item of [...leaves, ...frames]) item.motionStart = null
    for (const leaf of leaves) for (const copy of leaf.copies) copy.start = null
  }
  gather()
  if (plainly && advancing) for (const leaf of leaves) if (core(leaf) && !leaf.home.isEmpty()) homeCore.union(leaf.home)
  mark?.('motion')
  // The subject travelling on a board (follow): the one big thing there, when its own advance takes it along a way. It
  // stays where it stands at home and the world moves the other way beneath it (update: the root is shifted), so a plane
  // taking off stays large in the middle of the stage while its runway runs away and drops below. Its place at home
  // measures how far it has gone; the way starting again is a cut back, not a sweep.
  if (advancing && leaves.some(leaf => leaf.node.board)) {
    atHome = true
    yield * poseSteps(0, 0, true)
    const tops = [...measureTops(new Map())].filter(([id, box]) => id !== 'board' && !box.isEmpty())
    const span = box => box.getSize(new Vector3()).length()
    tops.sort((a, b) => span(b[1]) - span(a[1]))
    // The subject itself: the one thing there that travels (not a crowd or a kit's copies: a thing made once, one frame; a
    // row, a ring, a mirror or a kit of it makes several, or a spread over an area), and clearly the biggest of those that do
    // (half again the next). It need not be the biggest thing on the stage: a jet beside a runway longer than it is still the
    // one to follow. Several alike, or none: the camera holds the whole way.
    // Only a way that leaves the others is followed: one that carries it out of the box that holds every thing at rest
    // (grown by AWAY of its longest side). A way inside that box, a part put into its case, a car along a road that is
    // itself on the stage, plays in a frame that holds still and already holds the whole way; a glide to a new place
    // (edit.mjs place) is never followed (a board going into its case has to be seen arriving).
    const everything = new Box3()
    for (const [, box] of tops) everything.union(box)
    const grown = everything.clone().expandByScalar(Math.max(...everything.getSize(new Vector3()).toArray()) * AWAY)
    const leaves_ = ([id, box]) => {
      const made = frames.filter(f => f.id === id)
      if (made.length !== 1 || made[0].node.spread) return false
      const from = box.getCenter(new Vector3())
      return made[0].own.some(m => m.type === 'advance' && !m.glide && Array.isArray(m.path) && m.path.length > 1 &&
        m.path.some(p => !grown.containsPoint(new Vector3(from.x + p[0] - m.path[0][0], from.y + p[1] - m.path[0][1], from.z + p[2] - m.path[0][2]))))
    }
    const travellers = tops.filter(leaves_)
    const lead = travellers[0]
    const frame = lead && (travellers.length < 2 || span(lead[1]) >= span(travellers[1][1]) * 1.5) ? frames.find(f => f.id === lead[0]) : null
    if (frame) follow = { frame, home: new Vector3().setFromMatrixPosition(frame.object.matrixWorld) }
    atHome = false
    yield * poseSteps(0, 0, true)
  }
  // How far the effects reach (effects.mjs): a mushroom cloud stands far taller than the town under it.
  if (effectEntries.length) {
    yield * poseSteps(0, 0, true)
    for (const box of [bounds, heroBounds]) effects.reach(box, true)
    for (const box of [coreBounds, homeCore]) if (!box.isEmpty()) effects.reach(box)
  }
  // A figure with nothing in it yet (a scene's header, its objects still to come) is framed as a unit box.
  for (const box of [bounds, heroBounds]) if (box.isEmpty()) box.set(new Vector3(-0.5, 0, -0.5), new Vector3(0.5, 1, 0.5))
  const center = bounds.getCenter(new Vector3())
  for (const section of activeCuts) section.at = section.spec.at ?? center.dot(axisVector(section.spec.axis))
  const radius = Math.max(bounds.getSize(new Vector3()).length() / 2, 1e-3)
  // The board's beat (null: no board). Before it, the camera frames the rest alone and the stage waits.
  const boardLeaves = leaves.filter(leaf => leaf.node.board)
  const boardBeat = boardLeaves.length ? Math.min(...boardLeaves.map(leaf => leaf.beat)) : null

  // ---- the cut ------------------------------------------------------------------------------------------------
  let cut = null
  if (cutSpec) {
    const open = cutOpens
    let far = -Infinity
    for (let k = 0; k < 8; k++) far = Math.max(far, corner.set(k & 1 ? bounds.max.x : bounds.min.x, k & 2 ? bounds.max.y : bounds.min.y, k & 4 ? bounds.max.z : bounds.min.z).dot(open))
    const cutCenter = targetBounds && !targetBounds.isEmpty() ? targetBounds.getCenter(new Vector3()) : center
    const at = cutSpec.at ?? cutCenter.dot(open)
    cut = { open, at, from: far + radius * 0.05, beat: cutSpec.appear ?? 0, hatch: cutSpec.hatch !== false, start: null, plane: cutPlane, look: sceneSection.look }
    cutPlane.normal.copy(open).negate()
    cutPlane.constant = cut.from
  }

  // Back to nothing shown.
  yield * poseSteps(0, 0, false)
  yield
  live = true

  const asWritten = list => { const place = new Map(leaves.map((leaf, n) => [leaf, n])); return [...list].sort((a, b) => place.get(a) - place.get(b)) }
  /** What still waits to be drawn stands `within` seconds from now, in the same order (index.mjs apply { hurry }). */
  function hurry (now, within) {
    let last = now
    for (const leaf of leaves) for (const copy of leaf.copies) if (copy.start > last) last = copy.start
    if (last - now <= within) return
    const sooner = t => t > now ? now + (t - now) * within / (last - now) : t
    for (const leaf of leaves) {
      for (const copy of leaf.copies) if (copy.start !== null) copy.start = sooner(copy.start)
      if (leaf.pendingStart != null) leaf.pendingStart = sooner(leaf.pendingStart)
    }
    for (const piece of controller.pieces) piece.start = sooner(piece.start)
    if (controller.queued != null) controller.queued = Math.min(controller.queued, now + within)
  }
  /**
   * Starts `list` (parts to show) as a queue of pieces spread over the words that bring them (motion.mjs paceStarts):
   * object by object in the order they come, each object's body (its biggest parts) first and then its details as
   * written; generated copies share their source part's cadence. A crowd (a kit: all its pieces at once, its copies a quick ripple
   * or row by row with `every`) and a flow's travellers are one piece each. `pace`: { end, after } (see paceStarts).
   * On the centre stage (state.pop) mirrored sides arrive together with their source, each pop as long as the gap to
   * the next authored piece
   * (POP.seconds, down to POP.least), and a few pieces keep their natural pace in a long sentence. The pieces queued
   * are kept in `controller.pieces` (the stage pen visits them). Returns the last piece's start.
   * `pace.written`: one after another as the figure is written, big or small.
   */
  const sizeOf = leaf => {
    const geometry = leaf.geometry
    if (!geometry) return 0
    if (!geometry.boundingSphere) geometry.computeBoundingSphere()
    return geometry.boundingSphere.radius * Math.max(...scaleOf(leaf.node.scale).toArray())
  }
  function queue (list, now, pace = null) {
    if (!list.length) return null
    const byTop = new Map()
    for (const leaf of list) {
      const key = leaf.topId ?? leaf.id
      if (!byTop.has(key)) byTop.set(key, [])
      byTop.get(key).push(leaf)
    }
    const ordered = pace?.written ? asWritten(list) : [...byTop.values()].flatMap(group => {
      const big = Math.max(...group.map(sizeOf)) * 0.6
      return [...group.filter(leaf => sizeOf(leaf) >= big), ...group.filter(leaf => sizeOf(leaf) < big)]
    })
    // Across additions keep the sender's order, even for different parents or
    // a large part after a small one. Within each addition keep its usual order.
    if (pace?.arrivalOrder && !pace.written) ordered.sort((a, b) => (pace.arrivalOrder.get(a.id) ?? -1) - (pace.arrivalOrder.get(b.id) ?? -1))
    const pieces = []
    const ideas = new Map() // source part id → one cadence shared across all parent/copy expansions
    const crowds = new Map() // a kit's pieces (one group in the scene) → its one piece in the queue
    for (const leaf of ordered) {
      leaf.pendingStart = null
      for (const copy of leaf.copies) { copy.lag = 0; copy.pop = null }
      const crowd = leaf.node.spread || leaf.copies.some(copy => copy.delay != null), wave = incoming.size ? comesWith(leaf) : null
      if (wave && crowds.has(wave)) crowds.get(wave).leaves.push(leaf)
      else if (wave) { const piece = { leaves: [leaf], source: true, c: 0, side: 0 }; pieces.push(piece); crowds.set(wave, piece) }
      else if (crowd && crowds.has(leaf.parent)) crowds.get(leaf.parent).leaves.push(leaf)
      else if (crowd || leaf.flow) { const piece = { leaves: [leaf], copy: null, side: 0 }; pieces.push(piece); if (crowd) crowds.set(leaf.parent, piece) }
      else {
        // Expanded parent groups retain the authored child's id. They share one pen visit.
        if (ideas.has(leaf.id)) ideas.get(leaf.id).leaves.push(leaf)
        else {
          const piece = { leaves: [leaf], source: true, c: 0, side: 0 }
          pieces.push(piece)
          ideas.set(leaf.id, piece)
        }
      }
    }
    const starts = pace?.written ? writtenStarts(pieces.length, { now, end: pace.end, after: pace.after }) : paceStarts(pieces.length, { now, end: pace?.end ?? null, after: pace?.after ?? null, draw: state.pop ? POP.seconds : BLUEPRINT.drawSeconds, stretch: !state.pop, arrival: pace?.arrival === true })
    const gapAfter = k => (k + 1 < starts.length ? starts[k + 1] - starts[k] : k > 0 ? starts[k] - starts[k - 1] : POP.seconds)
    pieces.forEach(({ leaves: some, source }, k) => {
      const t = starts[k]
      for (const leaf of some) {
        const duration = Math.min(POP.seconds, Math.max(POP.least, gapAfter(k)))
        const room = Number.isFinite(pace?.end) ? Math.max(0, pace.end - RANGE.tail - (state.pop ? duration : BLUEPRINT.drawSeconds) - t) : Infinity
        leaf.copies.forEach((each, c) => {
          each.hideAt = null
          each.start = t + (source ? 0 : Math.min(room, each.delay ?? Math.min(c * 0.045, 1.2)))
          each.rebase = pace?.arrival === true // the builder's arrivals: a late first frame restarts the grow (poseLeaf)
          each.pop = duration
          each.lag = 0
        })
        if (leaf.pendingStart == null) leaf.pendingStart = t
      }
    })
    if (state.pop) {
      const piecesNow = pieces.map((piece, k) => ({ leaf: piece.leaves[0], c: piece.c ?? 0, side: piece.side, start: starts[k] }))
      controller.pieces = [...controller.pieces, ...piecesNow].sort((a, b) => a.start - b.start).slice(-400)
    }
    return starts[starts.length - 1]
  }

  // ---- beats ----------------------------------------------------------------------------------------------------
  const compactCorners = []
  if (compactBasis) {
    const world = compactBasis.clone().invert()
    for (const slice of depthSlices) {
      if (slice.isEmpty()) continue
      for (let k = 0; k < 8; k++) compactCorners.push(new Vector3(k & 1 ? slice.max.x : slice.min.x,
        k & 2 ? slice.max.y : slice.min.y, k & 4 ? slice.max.z : slice.min.z).applyMatrix4(world))
    }
  }
  // Top-level additions only. Their patterns and label centres are local
  // to each top. A sibling lookup, shared layout, cut, water enclosure, new detail
  // level or moving assembly can change existing parts and takes the full path.
  const stationary = node => node.id && !node.actor && !node.object && !node.board && !node.around &&
    !node.link && !node.move && !node.motion && !node.effect && !node.cut && !node.ripple && !node.liquid &&
    !node.kit && !node.rig && !node.part && !node.terrain && node.drape === undefined &&
    node.material !== 'water' && (!node.group || node.group.every(child => !child.on && stationary(child)))
  function * appendSteps (before, after) {
    if (before !== source || detail !== 1 || compactYaw != null || next || moving || !leaves.length ||
        before.cut || before.board || before.program?.length || !controller.coreBounds ||
        after.parts.length <= before.parts.length || !after.parts.every(stationary) ||
        leaves.some(l => l.copies.some(c => c.hideAt != null))) return false
    const count = before.parts.length
    if (JSON.stringify(before) !== JSON.stringify({ ...after, parts: after.parts.slice(0, count) })) return false
    // A loose leaf can sit on an earlier fixed leaf. Both placement (exact
    // id) and riding (first matching slug) must resolve to the same sibling.
    // No forward references: a later addition cannot change an old binding.
    const extra = after.parts.slice(count)
    let supports
    if (after.parts.some(n => n.on != null)) {
      const index = attachmentIndex(after.parts)
      const earlier = new Map()
      const suffix = attachmentIndex(extra)
      for (const node of after.parts) {
        if (node.group || !plain(node) || node.id !== node.id.toLowerCase() || earlier.has(node.id)) return false
        if (node.on != null) {
          const target = earlier.get(String(node.on).trim().toLowerCase())
          if (!target || writtenOn(node, after.parts, index) !== target) return false
          if (!byId.has(node.id) && byId.has(target.id) && writtenOn(node, extra, suffix)) return false
        }
        earlier.set(node.id, node)
      }
      supports = settled.parts
    }
    // Build off-screen. No live tree changes until the entire suffix fits.
    let tail
    try {
      tail = yield * buildFigureSteps({ ...after, parts: extra }, look,
        { caches, pop, settle, prefix: { radius: roughRadius, order: leaves.length, supports } })
    } catch { return false } // construct retries lower detail and handles errors
    if (!tail) return false
    if (!tail.coreBounds || controller.vertices + tail.vertices > LIMITS.vertices ||
        [...tail.byId.keys()].some(id => byId.has(id))) {
      tail.release()
      return false
    }
    for (const leaf of tail.leaves) if (leaf.parent === tail.root) leaf.parent = root
    for (const child of [...tail.root.children]) root.add(child)
    leaves.push(...tail.leaves)
    frames.push(...tail.frames)
    settled.parts.push(...tail.settledParts)
    for (const [id, entry] of tail.byId) byId.set(id, entry)
    for (const [name, entry] of tail.named) named.set(name, entry)
    for (const [name, report] of tail.cuts) solids.reports.set(name, report)
    if (supports) {
      const added = []
      for (const item of tail.leaves) {
        if (item.node.on == null) continue
        const on = byId.get(String(item.node.on).trim().toLowerCase()).leaves[0]
        added.push({ item, on, parentMirrored: Boolean(on.node.mirror) })
        ridingParts.set(item.id, on.id)
      }
      ride(true, added)
      riders.push(...added)
      controller.riders = riders.length
      settled.log.push(...tail.checkLog)
    }
    for (const [id, box] of tail.restTops) restTops.set(id, box)
    for (const key of ['bounds', 'heroBounds', 'solidBounds', 'coreBounds']) controller[key].union(tail[key])
    bounds.getCenter(center)
    controller.radius = Math.max(bounds.getSize(new Vector3()).length() / 2, 1e-3)
    controller.groundY = solidBounds.min.y
    controller.vertices += tail.vertices
    source = after
    return true
  }

  /**
   * The meshes of every part that looks as it did go on into this version, as they lie on the graphics card: only what
   * an edit changed is sent there. A batch goes over when each of its meshes has the same shape, finish and layers; a
   * stand-in (twinOf) needs no comparing but of what was not known when it was made.
   */
  function keepMeshes (previous) {
    // (The layers of a part drawn with others are put away while it is: joined.mjs.)
    const drawnOn = mesh => mesh.layers.mask === 1 << PARKED_LAYER ? null : mesh.layers.mask & ~(1 << STILL_LAYER | 1 << MOVING_LAYER)
    // So what its layers say of shadows is asked of the mesh itself.
    const alike = (a, b) => a === b || (a && b && a.geometry === b.geometry && a.material === b.material && a.count === b.count &&
      (drawnOn(a) === null || drawnOn(b) === null || drawnOn(a) === drawnOn(b)) && a.renderOrder === b.renderOrder &&
      a.castShadow === b.castShadow && !a.userData.backdrop === !b.userData.backdrop)
    for (const [id, entry] of byId) {
      const was = previous.byId.get(id)
      if (was) entry.leaves.forEach((leaf, n) => {
        const old = was.leaves[n]
        if (leaf.stands && (!old?.batches.length || old.passing !== leaf.passing || !leaf.batches.every((batch, side) => alike(batch.solid, old.batches[side].solid)))) return finish(leaf)
        if (!old || old.batches.length !== leaf.batches.length || old.copies.length !== leaf.copies.length) return
        if (!leaf.stands && !leaf.batches.every((batch, side) => MESHES.every(key => alike(batch[key], old.batches[side][key])))) return
        leaf.batches = leaf.batches.map((batch, side) => {
          const kept = old.batches[side]
          kept.solid.name = batch.solid.name
          kept.solid.userData = batch.solid.userData
          kept.holder.matrix.copy(batch.holder.matrix)
          kept.holder.visible = true
          kept.holder.matrixWorldNeedsUpdate = true
          batch.holder.removeFromParent()
          leaf.parent.add(kept.holder)
          return kept
        })
        leaf.draw = leaf.batches[0]?.draw ?? leaf.draw
        old.batches = []
      })
      else entry.leaves.forEach(leaf => { if (leaf.stands) finish(leaf) })
    }
  }
  /** A stand-in whose part is not there to take over after all: its own meshes. */
  function finish (leaf) {
    for (const { holder } of leaf.batches) holder.removeFromParent()
    leaf.batches = []
    attachBatches(leaf, leaf.geometry, true)
    if (leaf.passing) lighten(leaf)
  }

  const controller = {
    followActor: acting?.followActor, peopled: Boolean(cast), led: [...leaves, ...frames].some(item => item.own.some(m => m.type === 'track')),
    get motionTime () { return lastMotion },
    // For the export (motion-export.mjs): who rides what, whether the ground or the floor lifts things, one item posed alone.
    get relations () { return riders }, shifting: Boolean(ground) || floored.length > 0,
    poseItem (item, now, time) { if (item.batches) poseLeaf(item, now, time, false); else poseFrame(item, now, time, false) },
    append: (before, after) => runSteps(appendSteps(before, after)), appendSteps,
    next, plainly, roughRadius, outline: figure.outline === true,
    cuts: solids.reports, // what each cut part came to (solid.mjs): Map name → report
    checks: settled.checks, checkLog: settled.log, settledParts: settled.parts, // what was built (placed, moved)
    hurry, carriers, landed: () => state.spread == null ? landings.reduce((sum, from) => sum + (lastMotion >= from), 0) : 0, following: Boolean(follow), keepTravel: frames.some(frame => frame.node.spread && frame.own.some(motion => motion.type === 'advance')),
    floorLifts, ridingParts, riders: riders.length, // how far each thing that went under the board was lifted back (assembly.mjs)
    pieces: [], // the centre stage: the pieces queued, in order ({ leaf, c, side, start }), for the stage pen
    // The ground (ground.mjs): its height where things stand, and the ripples running (index.mjs puts them on the GPU).
    ground: ground || { active: false, groundAt: () => 0, ripples: () => [], rippling: () => false, longest: () => 0, sources: [] },
    terrain, // the land's field (terrain.mjs), or null: a terrain board takes no contact shadow (index.mjs)
    compactCorners,
    root, leaves, frames, named, byId, objects, cut, bounds, heroBounds, coreBounds: coreBounds.isEmpty() ? null : coreBounds, homeCore: advancing && !homeCore.isEmpty() ? homeCore : null, baseTop, waterBox, boardBeat, queued: null, measureTops, measureId, measureEvery, restTops, hasBoard: leaves.some(leaf => leaf.node.board), empty: leaves.length === 0, solidBounds: solidBounds.isEmpty() ? bounds : solidBounds, groundY, center, radius, geometries, materials, vertices, hasHoles, state,
    /**
     * Shows every part whose beat is <= `beat` (from `now`, a queue of pieces, `pace` as for `queue`), hides later
     * ones. Returns parts newly started; `queued` is the last piece's start.
     */
    schedule (beat, now, pace = null) {
      const starting = leaves.filter(l => l.beat <= beat && l.copies.some(c => c.start === null || c.hideAt !== null))
      const last = queue(starting, now, pace)
      if (last != null) controller.queued = last
      for (const leaf of leaves) {
        if (leaf.beat > beat) {
          for (const copy of leaf.copies) if (copy.start !== null && copy.hideAt === null) copy.hideAt = now
          leaf.pendingStart = null
          leaf.motionStart = null
        }
      }
      for (const frame of frames) {
        if (frame.beat <= beat) { if (frame.start === null) frame.start = now } else { frame.start = null; frame.motionStart = null }
      }
      if (cut) {
        if (cut.beat <= beat) { if (cut.start === null) cut.start = now } else cut.start = null
      }
      return starting
    },
    /**
     * Takes over the screen from `previous` (the figure before an edit; both share caches) at `now`, `beat` on screen.
     * `diff` (edit.mjs diffFigures): kept parts stay exactly as they are (same size, motion in phase), changed parts
     * pop from part size, added ones grow in, and the previous figure keeps only its removed parts, shrinking away.
     * Returns the time the previous figure can be dropped.
     */
    takeOver (previous, now, beat, diff, pace = null) {
      const added = []
      next?.inherit(previous.next)
      const carried = new Map() // a part shown before → the same part now (the pen's pieces still to come go with it)
      // A part keeps its motion clock only while its own motions are the same: one given a motion now (a closing beat's
      // advance on something long on the stage) starts it from the beginning, rather than already at its end. A new
      // name or colour is a change too, and keeps the clock.
      // A ripple given again (ripple.mjs; edit.mjs stamps its beat) runs again from now, like a new motion.
      const sameMoves = (a, b) => (!a.own.length && !b.own.length && !a.flow && !b.flow && !a.node?.ripple && !b.node?.ripple) ||
        JSON.stringify(a.own) === JSON.stringify(b.own) && JSON.stringify(a.flow) === JSON.stringify(b.flow) && JSON.stringify(a.node?.ripple ?? null) === JSON.stringify(b.node?.ripple ?? null)
      // Motions at another pace go on from where they are (motion.mjs carryPace).
      const carry = (a, b) => {
        if (previous === controller || sameMoves(a, b) || !a.flow !== !b.flow) return
        const own = carryPace(a.own, b.own, previous.motionTime)
        const flow = b.flow ? carryPace([a.flow], [b.flow], previous.motionTime) : []
        if (!own || !flow) return
        b.own = own
        if (b.flow) b.flow = flow[0]
        return true
      }
      // What was drawn before → how to draw it now so that it starts as it was: its old place, and its new box on the old one.
      const boxOf = leaf => { const { geometry } = leaf.batches[0]?.solid || {}; if (geometry && !geometry.boundingBox) geometry.computeBoundingBox(); return geometry?.boundingBox || null }
      const morphOf = (old, leaf) => {
        if (state.calm || state.drawIn || old.node.shape !== leaf.node.shape || leaf.flow || leaf.link || leaf.rig || leaf.node.liquid || leaf.node.drape !== undefined || old.copies.length !== leaf.copies.length) return null
        const a = boxOf(old), b = boxOf(leaf)
        if (!a || !b || a.isEmpty() || b.isEmpty()) return null
        const size = a.getSize(new Vector3())
        const next = b.getSize(new Vector3())
        const scale = new Vector3(...[0, 1, 2].map(i => next.getComponent(i) > 1e-9 && size.getComponent(i) > 1e-9 ? size.getComponent(i) / next.getComponent(i) : 1))
        const box = new Matrix4().makeTranslation(a.getCenter(new Vector3())).scale(scale).multiply(new Matrix4().makeTranslation(b.getCenter(new Vector3()).negate()))
        // One that rides another is carried there by it.
        return { place: riders.some(ride => ride.item === leaf) ? leaf.place : old.place, box }
      }
      for (const [id, entry] of byId) {
        const before = previous.byId.get(id)
        if (before) entry.shown = before.shown
        entry.leaves.forEach((leaf, i) => {
          if (leaf.beat > beat) return
          const old = before?.leaves[i]
          const wasShown = old && old.copies.some(c => c.start !== null && c.hideAt === null)
          if (!wasShown || diff.added.has(id)) {
            const source = !diff.added.has(id) && before?.leaves.find(candidate => candidate.copies.some(copy => copy.start !== null && copy.hideAt === null))
            if (source && !leaf.flow && !leaf.node.spread) {
              leaf.motionStart = sameMoves(source, leaf) ? source.motionStart : null
              leaf.pendingStart = now
              for (const copy of leaf.copies) { copy.hideAt = null; copy.start = now; copy.lag = 0; copy.pop = POP.seconds }
            } else added.push(leaf)
            return
          }
          // An append kept the original mesh. Like a fresh copy taking over its
          // clock, it no longer restarts a late reveal or grows from an edit.
          if (leaf === old) {
            for (const copy of leaf.copies) { copy.rebase = false; copy.from = 0 }
            carried.set(old, leaf)
            return
          }
          const keepsClock = carry(old, leaf) || sameMoves(old, leaf)
          const water = leaf.node.liquid, oldWater = old.node.liquid
          const sameCavity = water?.kind === 'pool' && oldWater?.kind === 'pool' && leaf.node.shape === old.node.shape && ['width', 'depth', 'height'].every(key => water[key] === oldWater[key])
          if (sameCavity) leaf.liquidFrom = keepsClock ? old.liquidFrom : old.liquidVisible ?? liquidLevel(oldWater, old.material.userData.liquid.time.value, old.liquidFrom)
          if (keepsClock) { leaf.motionStart = old.motionStart; leaf.pendingStart = old.pendingStart; leaf.storyAt = old.storyAt; leaf.cue = old.cue } else { leaf.motionStart = null; leaf.pendingStart = now }
          // A new fill target starts at the visible surface; it never shrinks the whole cavity as an edited solid does.
          // Only a part whose shape, size or place changed pops; one that was named, set moving or recoloured stays as
          // it stands (edit.mjs diffFigures `reshaped`; a diff without it falls back to `changed`).
          const same = (!(diff.reshaped ?? diff.changed).has(id) || sameCavity) && old.copies.length === leaf.copies.length
          const morph = same ? null : morphOf(old, leaf)
          if (morph) leaf.morph = { ...morph, start: now }
          leaf.copies.forEach((copy, c) => {
            copy.hideAt = null
            if (same) { copy.start = old.copies[c].start; copy.seenStart = old.copies[c].seenStart; copy.lag = old.copies[c].lag; copy.pop = old.copies[c].pop; carried.set(old, leaf) }
            else if (old.copies[c] && old.copies[c].start !== null) { copy.start = now; copy.from = morph ? 1 : 0.6 }
            else { copy.start = now; copy.lag = 0; copy.pop = POP.seconds } // a generated copy joins its source cadence
          })
        })
        entry.frames.forEach((frame, i) => {
          if (frame.beat > beat) return
          const old = before?.frames[i]
          frame.start = old?.start ?? now
          const keepsClock = old && (carry(old, frame) || sameMoves(old, frame))
          frame.motionStart = keepsClock ? old.motionStart ?? null : null
          if (!state.calm && !state.drawIn && old && old !== frame && old.start !== null && !frame.flow && !frame.node.effect && !riders.some(ride => ride.item === frame) && old.place.elements.some((v, n) => Math.abs(v - frame.place.elements[n]) > 1e-9)) frame.morph = { place: old.place, start: now }
          if (keepsClock) { frame.storyAt = old.storyAt; frame.cue = old.cue } // the story so far, and a Play under way
        })
      }
      controller.pieces = previous.pieces.filter(piece => piece.start >= now - 0.5 && carried.has(piece.leaf)).map(piece => ({ ...piece, leaf: carried.get(piece.leaf) }))
      const last = queue(added, now, pace)
      controller.queued = last ?? previous.queued ?? null
      if (cut && cut.beat <= beat) cut.start = !diff.cutChanged && previous.cut?.start != null ? previous.cut.start : now
      if (previous === controller) return now
      keepMeshes(previous)
      // The previous figure: removed parts shrink, the rest goes at once (this figure now draws them; its effects too).
      previous.effects?.stop()
      for (const leaf of previous.leaves) {
        const going = diff.removed.has(leaf.id) || (leaf.id && !byId.has(leaf.id))
        for (const copy of leaf.copies) {
          if (going && copy.start !== null && copy.hideAt === null) copy.hideAt = now
          else if (!going) copy.start = null
        }
      }
      return diff.removed.size ? now + 0.4 : now
    },
    effects,
    /** Frees this figure's own meshes (not the shared caches). */
    release () {
      next?.dispose()
      effects.dispose()
      root.traverse(object => { if (object.isInstancedMesh) object.dispose() })
      for (const leaf of leaves) for (const { lines, hidden, linesHalo, hiddenHalo } of leaf.batches) for (const mesh of [lines, hidden, linesHalo, hiddenHalo]) mesh?.dispose() // (out of the tree while a part is drawn with others: joined.mjs)
      root.removeFromParent()
      root.clear()
    },
    update,
    /**
     * The story so far (story.mjs): { steps, length } of what Play would play, or null when nothing once-only has moved.
     * play(now, extras): every part whose once-only motion has started goes back to the start of its way and plays it
     * again in the order it was told, from `now` (the build clock); extras: { at, length, play(seconds) } (a ripple, a
     * burst). cued(): a Play is still to start something.
     */
    story () {
      const items = [...leaves, ...frames].filter(item => item.storyAt != null && inStory(item))
      const events = items.map(item => ({ at: item.storyAt, length: onceLength(item) }))
      if (next?.acts) events.push(...next.acts.cues)
      if (!events.length) return null
      const { starts, length } = planReplay(events)
      return { steps: new Set(starts.map(s => Math.round(s * 100))).size, length }
    },
    play (now, extras = []) { return planPlay([...leaves, ...frames], now, [...extras, ...(next?.acts?.replay(lastMotion) || [])], planReplay) },
    cued () { return leaves.some(leaf => leaf.cue != null) || frames.some(frame => frame.cue != null) },
    /** Frees every geometry and material this figure made. */
    dispose: disposeAll
  }

  function disposeAll () {
    next?.dispose()
    effects.dispose()
    root.traverse(object => { if (object.isInstancedMesh) object.dispose() })
    root.clear()
    if (ownCaches) caches.dispose()
  }

  return controller
}

/** Every motion in a figure, for the reduced-motion "play once" length. */
export function allMotions (figure) {
  const out = []
  // A ripple runs on the motion clock too (ripple.mjs): it counts as a motion as long as it takes.
  const rippleMotion = node => { const r = resolveRipple(node.ripple); return { type: 'ripple', period: r.duration, delay: r.delay } }
  const walk = list => { for (const node of list) { out.push(...withLive(node, motionsOf(node))); if (node.ripple) out.push(rippleMotion(node)); if (node.assemble) out.push({ type: 'live', period: (node.assemble.start || 0) + (node.assemble.duration || 1) }); if (node.group) walk(node.group) } }
  walk(figure.parts)
  return out
}

/** Whether anything in the figure ripples the ground (a part or group that says ripple). */
export function hasRipple (list) {
  for (const node of list || []) { if (node.ripple || (node.group && hasRipple(node.group))) return true }
  return false
}
