// frozen.mjs — a figure frozen as it was built, so a saved object comes back exactly as it was. Pure; no WebGL (it
// runs in node), on build.mjs.
//
// A figure as written is declarative: a part says it sits `on` another part's `side`, and settle.mjs finds the place
// on that part's real surface every time the figure is built; layout.mjs sizes a scene's objects against each other and
// stands them apart. Built again on another build, with another detail or beside other objects, the same words could
// land a windshield or a rotor a hair elsewhere. Freezing writes what the build found into the figure itself:
//   - every part's place is its resolved at / turn (and a row's offsets, a ring's radius): on / side / along / across
//     are taken off (they live on in `source`, for editing and a later migration);
//   - where a placed part touched what it sat on is kept as `grow` (the piece grows from there; a pivot hinges there);
//   - each object carries its own at and scale (what layout.mjs gave its holder and its size), and its attachment to
//     another object is dropped: the object stands on its own;
//   - every node is marked frozen: settle.mjs never moves it, layout.mjs never sizes it or shifts it, and schema.mjs
//     reads it strictly (never mended: a slip is a refusal, not a guess).
// Then the frozen figure is built again and every part's rest matrix (copy 0, in its object's own frame, so moving,
// turning or scaling the whole instance changes nothing) is compared with the live build: a difference is a refusal,
// never a stored transform the loader would override. The matrices ride along in `rest`, so a loader can run the same
// check on another machine (compareRest) before it trusts the bytes.
//
// What a frozen figure keeps as instance work (never a fork): labels, appear, motions already written, colour and
// material, cut, ripple, view, the whole object's at / turn / scale. What forks it (forkOf): a change to any geometry or
// placement field of a frozen node, a frozen node removed, a part added inside a frozen group.
import { Matrix4, Quaternion, Vector3 } from 'three'
import { allMotions, buildFigure, createCaches, TooDetailed } from './build.mjs'
import { withIds } from './edit.mjs'
import { createLook } from './materials.mjs'
import { FROZEN_VERSION, parseFigure } from './schema.mjs'
import { contactOf, facingOf } from './settle.mjs'

export { FROZEN_VERSION }

/** A frozen (version 1) node stores at most this many motions. */
const FROZEN_V1_MOTIONS_PER_NODE = 3
const frozenMotionProblem = node => `Part "${node.id || node.name}" has ${(node.move ?? node.motion).length} movements that frozen v1 cannot store on one node (at most ${FROZEN_V1_MOTIONS_PER_NODE}), so keep the source or author a nested moving group.`

const PLACES = 1e6
const r6 = value => Math.round(value * PLACES) / PLACES + 0
const clone = value => JSON.parse(JSON.stringify(value))
const plain = message => { const error = new Error(message); error.code = 'FROZEN'; return error }

/** Fields a lesson may change on a frozen node without forking it (the rest are its geometry or its place). */
export const INSTANCE_FIELDS = new Set(['id', 'name', 'label', 'appear', 'move', 'motion', 'color', 'inside', 'material', 'wear', 'finish', 'pattern', 'steps', 'cut', 'ripple', 'frozen', 'grow', 'wire', 'flat', 'surface', 'object'])

/** Every number in `value` rounded to six places and every key in order (so the same figure always freezes to the same bytes). */
export function roundNumbers (value) {
  if (Array.isArray(value)) return value.map(roundNumbers)
  if (value && typeof value === 'object') { const out = {}; for (const key of Object.keys(value).sort()) out[key] = roundNumbers(value[key]); return out }
  if (typeof value === 'number') return r6(value)
  return value
}

function build (figure, look, caches) {
  try { return buildFigure(figure, look, { detail: 1, caches }) } catch (error) {
    if (error instanceof TooDetailed) throw plain('the figure is too detailed to freeze on this computer')
    throw error
  }
}

/**
 * Every part's and group's rest matrix (copy 0; a mirrored side under `<id>|m`), 16 numbers each, in its object's own
 * frame (loose parts in the figure's), as the figure stands at rest with everything drawn. The object's own frame is
 * left out: where the whole thing stands is the lesson's, not the asset's.
 */
export function readRest (controller) {
  controller.update(0, 0, true)
  controller.root.updateMatrixWorld(true)
  const out = {}
  const tmp = new Matrix4()
  const rootInverse = controller.root.matrixWorld.clone().invert()
  const inverses = new Map()
  const inverseFor = owner => {
    if (!owner) return rootInverse
    if (!inverses.has(owner)) { const top = owner.top[0]?.object; inverses.set(owner, top ? top.matrixWorld.clone().invert() : rootInverse) }
    return inverses.get(owner)
  }
  for (const leaf of controller.leaves) {
    if (!leaf.copies.length) continue
    leaf.batches.forEach((batch, side) => {
      const key = side ? `${leaf.id}|m` : leaf.id
      if (key in out) return
      // The first copy that is on screen at rest: a flow's first copy waits unseen at the start of its path (scaled to
      // nothing), so a later one along the path stands for the part; a part with no copy showing is left out.
      for (let c = 0; c < leaf.copies.length; c++) {
        batch.solid.getMatrixAt(c, tmp)
        if (Math.abs(tmp.determinant()) < 1e-12) continue
        tmp.premultiply(batch.solid.matrixWorld).premultiply(inverseFor(leaf.owner))
        out[key] = Array.from(tmp.elements, r6)
        break
      }
    })
  }
  for (const frame of controller.frames) {
    if (frame.owner && frame.owner.top[0] === frame) continue
    const key = frame.mirror ? `${frame.id}|m` : frame.id
    if (key in out) continue
    tmp.copy(frame.object.matrixWorld).premultiply(inverseFor(frame.owner))
    out[key] = Array.from(tmp.elements, r6)
  }
  return out
}

/** The parts of a figure spec, in order: { id, name, kind, parent } (board parts left out). */
export function partsOf (spec) {
  const out = []
  const walk = (list, parent) => {
    for (const node of list || []) {
      if (node.board) continue
      out.push({ id: node.id, name: node.name || node.id, kind: node.object ? 'object' : node.group ? 'group' : 'part', parent })
      if (node.group) walk(node.group, node.id)
    }
  }
  walk(spec.parts, null)
  return out
}

/** What a frozen figure can do for a lesson, from its own words (motions it carries, mirrors, repeats, a cut, a board). */
export function capabilitiesOf (spec) {
  const motions = new Set()
  let mirrors = false
  let repeats = false
  let parts = 0
  let objects = 0
  let cutDefined = Boolean(spec.cut)
  const walk = list => {
    for (const node of list || []) {
      if (node.board) continue
      if (node.object) objects++
      if (node.mirror) mirrors = true
      if (node.repeat || node.around || node.spread) repeats = true
      if (node.cut) cutDefined = true
      if (node.group) walk(node.group); else parts++
    }
  }
  walk(spec.parts)
  for (const motion of allMotions(spec)) if (motion?.type && motion.type !== 'live') motions.add(motion.type)
  return { motions: [...motions].sort(), cut: true, cutDefined, blueprint: true, colour: true, labels: true, highlight: true, parts, objects, board: Boolean(spec.board), mirrors, repeats }
}

// A pair of adjacent pivots about the same hinge over the exact same interval is a single rotation by the sum.
// Other ordered turns keep their authored identity and timing. A v1 asset must also play on a three-entry reader.
function v1Moves (node) {
  const moves = node.move
  if (!Array.isArray(moves) || moves.length <= FROZEN_V1_MOTIONS_PER_NODE) return moves
  for (let i = 1; i < moves.length; i++) {
    const a = moves[i - 1], b = moves[i]
    if (a.type !== 'pivot' || b.type !== 'pivot' || (a.axis || 'y') !== (b.axis || 'y') ||
      (a.period || 2) !== (b.period || 2) || (a.delay || 0) !== (b.delay || 0) || a.after !== b.after) continue
    const angle = r6(r6(a.angle) + r6(b.angle))
    if (!angle || Math.abs(angle) > 720) continue
    return [...moves.slice(0, i - 1), { ...a, angle }, ...moves.slice(i + 1)]
  }
  const error = plain(frozenMotionProblem(node))
  error.code = 'FROZEN_V1_MOTIONS'
  throw error
}

function freezeNode (node, object = null) {
  const out = { ...node }
  if (node.move) out.move = v1Moves(node)
  // What placed the part is resolved into its at and turn (settle.mjs wrote them); the words live on in the source.
  delete out.on; delete out.side; delete out.along; delete out.across
  // A row along a side (repeat.to) was set copy by copy by settle.mjs (repeat.row): the row carries it from here.
  if (out.repeat?.to !== undefined) {
    const { to, ...rest } = out.repeat
    if (!rest.row && rest.count > 1) throw plain(`"${node.name || node.id}": its row along a side was never placed, so it cannot be frozen`)
    out.repeat = rest
  }
  const contact = contactOf(node)
  if (contact) out.grow = { at: [...contact], out: [...(facingOf(node) || [0, 0, 0])] }
  if (object) {
    if (node.mirror || node.repeat || node.around || node.spread) throw plain(`"${node.name || node.id}": a mirrored or repeated object cannot be frozen yet`)
    // Where layout.mjs stood it (its holder) and the size it gave it, folded into the object's own at and scale.
    const position = new Vector3(); const turn = new Quaternion(); const size = new Vector3()
    object.holder.updateWorldMatrix(true, false)
    object.holder.matrixWorld.decompose(position, turn, size)
    if (Math.abs(turn.w) < 1 - 1e-9 || Math.abs(size.x - 1) > 1e-9 || Math.abs(size.y - 1) > 1e-9 || Math.abs(size.z - 1) > 1e-9) throw plain(`"${node.name || node.id}": an object hung from a turned or scaled object cannot be frozen yet`)
    const at = node.at || [0, 0, 0]
    out.at = [at[0] + position.x, at[1] + position.y, at[2] + position.z]
    const k = Number.isFinite(object.scale) ? object.scale : 1
    if (Array.isArray(node.scale)) out.scale = node.scale.map(s => s * k)
    else out.scale = (node.scale ?? 1) * k
    if (out.object?.attach) { out.object = { ...out.object }; delete out.object.attach }
  }
  out.frozen = true
  if (node.group) out.group = node.group.map(child => freezeNode(child))
  return out
}

/**
 * A figure spec (as written, or as it stands on a stage with its edits) → the frozen block of the asset contract:
 * { frozen: { version, spec, rest, camera, bounds }, source: { spec }, parts, capabilities }. At REST (t = 0): motions
 * stay in the spec as what the asset can do, never as a pose. Throws a plain Error (a terrain from a picture, an object
 * that cannot be folded, too much detail, or a rebuild whose rest matrices differ: assembly drift); the caller reports
 * it and never asks a model to draw the thing again.
 */
export function freezeSpec (spec, { look = null, caches = null } = {}) {
  const parsed = parseFigure(spec)
  if (!parsed.ok) throw plain(parsed.error)
  if (parsed.figure.board?.terrain?.picture) throw plain('a scene whose land is drawn from a picture cannot be frozen')
  const figure = withIds(parsed.figure)
  const ownCaches = !caches
  caches ||= createCaches()
  look ||= createLook()
  const built = build(figure, look, caches)
  let liveRest
  let frozenSpec
  try {
    liveRest = readRest(built)
    const byNode = new Map(built.objects.map(object => [object.node, object]))
    const parts = built.settledParts.filter(node => !node.board).map(node => freezeNode(node, byNode.get(node) || null))
    const bounds = { min: built.bounds.min.toArray().map(r6), max: built.bounds.max.toArray().map(r6) }
    const view = figure.view || {}
    const camera = { yaw: view.yaw ?? null, pitch: view.pitch ?? null, zoom: view.zoom ?? null, target: view.target ?? null }
    const next = { ...figure, parts, frozen: { version: FROZEN_VERSION } }
    delete next.objects
    frozenSpec = roundNumbers(next)
    const check = compareRest(frozenSpec, liveRest, { look, caches })
    if (!check.ok) throw plain(check.error ? `the frozen figure does not read back: ${check.error}` : `assembly drift after freezing: ${check.drift.slice(0, 4).map(d => `${d.id} (${d.missing ? 'missing' : d.extra ? 'extra' : d.max.toExponential(1)})`).join(', ')}`)
    const source = roundNumbers({ ...figure, parts: figure.parts.filter(node => !node.board) })
    delete source.objects
    delete source.frozen
    return {
      frozen: { version: FROZEN_VERSION, spec: frozenSpec, rest: check.rest, camera: roundNumbers(camera), bounds },
      source: { spec: source },
      parts: partsOf(frozenSpec),
      capabilities: capabilitiesOf(frozenSpec)
    }
  } finally {
    built.release()
    if (ownCaches) caches.dispose()
  }
}

/** A frozen block → the figure spec the renderer mounts. Throws a plain Error on an unknown version or a corrupt block. */
export function thawSpec (frozen) {
  if (!frozen || typeof frozen !== 'object' || Array.isArray(frozen)) throw plain('the saved object is not readable')
  if (frozen.version !== FROZEN_VERSION) throw plain(`the saved object was frozen as version ${String(frozen.version).slice(0, 12)}; this build reads version ${FROZEN_VERSION}`)
  if (!frozen.spec || typeof frozen.spec !== 'object' || Array.isArray(frozen.spec) || !Array.isArray(frozen.spec.parts)) throw plain('the saved object has no parts')
  return { ...clone(frozen.spec), frozen: { version: FROZEN_VERSION } }
}

/**
 * Builds `spec` here and compares every rest matrix with `rest` (readRest): { ok, drift: [{ id, max, missing?, extra? }], rest }.
 * `strict` (default): parts the figure has beyond the asset's count as drift; false compares the asset's parts only.
 * `max` is the largest relative difference of an element. The loader runs this before it trusts a download.
 */
export function compareRest (spec, rest, { tolerance = 1e-6, look = null, caches = null, strict = true } = {}) {
  const parsed = parseFigure(spec)
  if (!parsed.ok) return { ok: false, error: parsed.error, drift: [], rest: {} }
  const ownCaches = !caches
  caches ||= createCaches()
  look ||= createLook()
  const built = build(withIds(parsed.figure), look, caches)
  let now
  try { now = readRest(built) } finally { built.release(); if (ownCaches) caches.dispose() }
  const drift = []
  for (const [id, want] of Object.entries(rest || {})) {
    const have = now[id]
    if (!have || !Array.isArray(want) || want.length !== 16) { drift.push({ id, max: Infinity, missing: true }); continue }
    let max = 0
    for (let i = 0; i < 16; i++) max = Math.max(max, Math.abs(have[i] - want[i]) / (1 + Math.abs(want[i])))
    if (max > tolerance) drift.push({ id, max })
  }
  // strict: a part the figure has that the asset never had is drift too (a loader's check); a lesson that added its own
  // arrows beside the object compares only the asset's parts (strict: false).
  if (strict) for (const id of Object.keys(now)) if (!(id in (rest || {}))) drift.push({ id, max: Infinity, extra: true })
  return { ok: !drift.length, drift, rest: now }
}

function nodeMap (figure) {
  const out = new Map()
  const walk = (list, parent) => { for (const node of list || []) { out.set(node.id, { node, parent }); if (node.group) walk(node.group, node.id) } }
  walk(figure.parts, null)
  return out
}

/** Where a whole object stands is the lesson's: its at, turn and scale never fork it (its parts' do). */
const OBJECT_INSTANCE_FIELDS = new Set(['at', 'turn', 'scale'])
const geometryOf = node => {
  const out = {}
  for (const key of Object.keys(node).sort()) {
    if (INSTANCE_FIELDS.has(key) || key === 'group' || (node.object && OBJECT_INSTANCE_FIELDS.has(key))) continue
    out[key] = node[key]
  }
  // Deep-sorted and rounded: a figure read again by the schema lists its keys in another order, which is no change.
  return JSON.stringify(roundNumbers(out))
}

/**
 * The ids of frozen nodes a change forks (edit.mjs applyEdits, before → after): a geometry or placement field changed,
 * a frozen node removed, or a part added inside a frozen group. Instance work (labels, motions, colour, a cut, the whole
 * object's place) never forks. Empty when nothing in the figure is frozen.
 */
export function forkOf (before, after) {
  const was = nodeMap(before)
  const now = nodeMap(after)
  const forked = new Set()
  for (const [id, { node }] of was) {
    if (!node.frozen) continue
    const next = now.get(id)
    if (!next) { forked.add(id); continue }
    if (geometryOf(next.node) !== geometryOf(node)) forked.add(id)
  }
  for (const [id, { parent }] of now) {
    if (was.has(id) || !parent) continue
    const above = now.get(parent)
    if (above?.node.frozen) forked.add(parent)
  }
  return [...forked].sort()
}
