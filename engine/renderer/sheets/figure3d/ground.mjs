// ground.mjs — what stands on the ground goes with it: up onto a terrain's hills and down into its valleys, onto the
// water where there is water, and up and down as a ripple passes under it. No WebGL here (it runs in node for the
// tests); build.mjs poses the figure through it.
//
// The whole board can ripple, and things standing on it rise and fall as the wave passes under them; things also stand
// on a terrain board (its height read where they stand).
//
// What moves as one ("a unit"): each object of a scene; each copy of a loose thing at the top of the figure (a part, a
// group, a row of them); and each copy of a crowd (a kit's spread) wherever it is, so a wave runs through a crowd
// person by person. Parts inside an object never move apart.
//   - standing: written on the ground (its bottom at y = 0, within a hair): it stands on the ground under it, the highest
//     of five points under its footprint, or the water's top where that is higher; a ripple lifts it with the ground.
//   - in the air (its bottom above that): it keeps its height over the ground under where it was written (a plane at
//     y = 4 over a hill of 3 flies at 7), and a ripple passes under it.
//   - below (a submarine under the sea): left where it is.
// What is laid on the ground already (a route's line: `drape`, marks.mjs) is left as it lies.
// Only when the figure has a terrain or something that ripples; otherwise nothing here runs.
import { Box3, Matrix3, Matrix4, Vector3 } from 'three'
import { resolveRipple, rippleSum } from './ripple.mjs'

const FOOT = 0.35 // the footprint's four outer points, as a share of its half size

/**
 * `terrain`: null, or { heightAt(x, z), waterAt(x, z) (-Infinity where dry) } in the figure's space. `span`: the ground's smaller side;
 * `extent`: [x0, z0, x1, z1] of the ground (a ripple reaches its far corner unless it says how far).
 */
export function createGround ({ root, leaves, frames, objects, terrain = null, span = 10, extent = null }) {
  const sources = [...frames, ...leaves].filter(item => item.node?.ripple).map(item => ({ item, origin: null, r: null, startedAt: null }))
  const active = Boolean(terrain) || sources.length > 0
  const units = []
  const byLeaf = new Map() // leaf → { unit (null: the leaf's copies are units of their own), spread }
  const tmpM = new Matrix4()
  const inv = new Matrix4()
  const lin = new Matrix3()
  const p = new Vector3()
  const d = new Vector3()
  const shift = new Matrix4()
  let lifts = false
  let list = []
  /** The ground's own height at (x, z), the figure's space: the land or the water on it, else 0 (a flat board). */
  const groundAt = (x, z) => terrain ? Math.max(terrain.heightAt(x, z), terrain.waterAt?.(x, z) ?? -Infinity) : 0
  /** Where something with this footprint stands: the highest of five points under it. */
  const footAt = (x, z, hx, hz) => {
    if (!terrain) return 0
    let top = groundAt(x, z)
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) top = Math.max(top, groundAt(x + sx * hx * FOOT, z + sz * hz * FOOT))
    return top
  }
  const rippleHere = (x, z) => list.length ? rippleSum(list, x, z)[0] : 0
  const inRoot = (object, out) => out.setFromMatrixPosition(object.matrixWorld).sub(root.position)

  /** Where a ripple source stands now (the figure's space). */
  function originOf (item) {
    if (item.object) return inRoot(item.object, p)
    const batch = item.batches?.[0]
    if (!batch) return p.set(0, 0, 0)
    tmpM.multiplyMatrices(batch.solid.matrixWorld, item.copyMatrices?.[0] || tmpM.identity())
    return p.setFromMatrixPosition(tmpM).sub(root.position)
  }

  /** The ripples running at `motionTime` (each from its source, on the source's own motion start), oldest first. */
  function running (motionTime) {
    const out = []
    for (const source of sources) {
      const { item } = source
      if (item.motionStart === null || item.motionStart === undefined) { source.startedAt = null; continue }
      if (source.startedAt !== item.motionStart) {
        source.startedAt = item.motionStart
        const o = originOf(item)
        source.origin = [o.x, o.z]
        let far = null
        if (extent) far = Math.max(...[[extent[0], extent[1]], [extent[2], extent[1]], [extent[0], extent[3]], [extent[2], extent[3]]].map(([x, z]) => Math.hypot(x - o.x, z - o.z)))
        source.r = resolveRipple(item.node.ripple, { span, far })
      }
      const t = motionTime - item.motionStart - source.r.delay
      if (t < 0 || t > source.r.duration) continue
      out.push({ x: source.origin[0], z: source.origin[1], t, r: source.r, start: item.motionStart + source.r.delay })
    }
    return out.sort((a, b) => a.start - b.start)
  }

  const under = (leaf, object) => { for (let o = leaf.parent; o; o = o.parent) if (o === object) return true; return false }
  const spreadIn = leaf => Boolean(leaf.node.spread)

  /**
   * After the rest pose (objects laid out, nothing lifted): which things are units, standing or in the air, and where
   * they stand. `measureLeaf(box, leaf)` grows a box by a leaf's shown copies as posed.
   */
  function prepare (measureLeaf) {
    if (!active) return
    root.updateMatrixWorld(true)
    const add = (unit, members) => {
      const box = new Box3()
      for (const leaf of members) measureLeaf(box, leaf)
      if (box.isEmpty()) return null
      const size = box.getSize(new Vector3())
      const tol = Math.min(Math.max(0.08 * size.y, span * 0.008), span * 0.04)
      const bottom = box.min.y - root.position.y
      unit.mode = Math.abs(bottom) <= tol ? 'standing' : bottom > tol ? 'air' : 'below'
      unit.anchor = [(box.min.x + box.max.x) / 2 - root.position.x, (box.min.z + box.max.z) / 2 - root.position.z]
      unit.half = [size.x / 2, size.z / 2]
      unit.origin = inRoot(unit.track, new Vector3())
      unit.air = unit.mode === 'air' ? Math.max(0, footAt(unit.anchor[0], unit.anchor[1], unit.half[0], unit.half[1])) : 0
      unit.lift = 0
      units.push(unit)
      for (const leaf of members) byLeaf.set(leaf, { unit, spread: spreadIn(leaf) })
      return unit
    }
    for (const object of objects) {
      const members = leaves.filter(leaf => leaf.owner === object && !leaf.node.board && !leaf.node.drape)
      add({ kind: 'holder', target: object.holder, rest: object.holder.matrix.clone(), track: object.top[0]?.object || object.holder }, members)
    }
    for (const frame of frames) {
      if (frame.owner || frame.object.parent !== root) continue
      const members = leaves.filter(leaf => !leaf.owner && !leaf.node.board && !leaf.node.drape && under(leaf, frame.object))
      add({ kind: 'frame', frame, track: frame.object }, members)
    }
    // Loose parts at the top: each copy stands on its own.
    for (const leaf of leaves) {
      if (leaf.owner || leaf.parent !== root || leaf.node.board || leaf.node.drape || leaf.flow || !leaf.batches.length) continue
      const box = measureLeaf(new Box3(), leaf)
      if (box.isEmpty()) continue
      const size = box.getSize(new Vector3())
      const tol = Math.min(Math.max(0.08 * size.y, span * 0.008), span * 0.04)
      const bottom = box.min.y - root.position.y
      const mode = Math.abs(bottom) <= tol ? 'standing' : bottom > tol ? 'air' : 'below'
      if (!leaf.geometry.boundingBox) leaf.geometry.computeBoundingBox()
      const g = leaf.geometry.boundingBox.getSize(new Vector3())
      byLeaf.set(leaf, { unit: null, mode, half: [g.x / 2, g.z / 2] })
    }
    lifts = true
  }

  /** Puts every object back where the layout set it, before the frames are posed (their lift is applied fresh). */
  function reset () {
    if (!lifts) return
    for (const unit of units) if (unit.kind === 'holder') { unit.target.matrix.copy(unit.rest); unit.target.matrixWorldNeedsUpdate = true }
  }

  /** Lifts each unit (world matrices current, nothing lifted yet). Returns whether anything moved. */
  function liftUnits (motionTime, rest) {
    if (!lifts) return false
    list = rest ? [] : running(motionTime)
    let moved = false
    for (const unit of units) {
      let lift = 0
      if (unit.mode === 'standing') {
        const o = inRoot(unit.track, p)
        const x = unit.anchor[0] + o.x - unit.origin.x
        const z = unit.anchor[1] + o.z - unit.origin.z
        lift = footAt(x, z, unit.half[0], unit.half[1]) + rippleHere(x, z)
      } else if (unit.mode === 'air') lift = unit.air
      unit.lift = lift
      if (Math.abs(lift) < 1e-7) continue
      moved = true
      shift.makeTranslation(0, lift, 0)
      if (unit.kind === 'holder') { unit.target.matrix.premultiply(shift); unit.target.matrixWorldNeedsUpdate = true } else { unit.frame.object.matrix.premultiply(shift); unit.frame.object.matrixWorldNeedsUpdate = true }
    }
    return moved
  }

  /**
   * One copy of a leaf, posed (`out`: its matrix in its parent's space before it grows; `matrix`: what is drawn, changed
   * in place): a loose part's copy stands on the ground under it; a crowd's copy inside a unit goes with the ground
   * under it rather than its unit's.
   */
  function liftCopy (leaf, batch, out, matrix) {
    if (!lifts) return
    const own = byLeaf.get(leaf)
    if (!own) return
    let dy = 0
    if (own.unit === null) {
      if (own.mode === 'below') return
      tmpM.multiplyMatrices(batch.holder.matrixWorld, out)
      p.setFromMatrixPosition(tmpM).sub(root.position)
      dy = own.mode === 'standing' ? footAt(p.x, p.z, own.half[0], own.half[1]) + rippleHere(p.x, p.z) : Math.max(0, groundAt(p.x, p.z))
    } else if (own.spread && own.unit.mode === 'standing') {
      tmpM.multiplyMatrices(batch.holder.matrixWorld, out)
      p.setFromMatrixPosition(tmpM).sub(root.position)
      dy = groundAt(p.x, p.z) + rippleHere(p.x, p.z) - own.unit.lift
    } else return
    if (Math.abs(dy) < 1e-7) return
    // The lift is straight up in the world; in the copy's own parent's space it may be turned or scaled.
    inv.copy(batch.holder.matrixWorld).invert()
    d.set(0, dy, 0).applyMatrix3(lin.setFromMatrix4(inv))
    matrix.premultiply(shift.makeTranslation(d.x, d.y, d.z))
  }

  return {
    active,
    prepare,
    reset,
    liftUnits,
    liftCopy,
    groundAt,
    /** The ripples running at `motionTime` ([{ x, z, t, r }], oldest first), for the shaders (ripple.mjs writeRipples). */
    ripples: motionTime => (sources.length ? running(motionTime) : []),
    /** Whether a ripple is running, or waiting on its delay, at `motionTime`. */
    rippling (motionTime) {
      return sources.some(source => {
        const start = source.item.motionStart
        if (start === null || start === undefined) return false
        const r = source.r || resolveRipple(source.item.node.ripple, { span })
        return motionTime - start <= r.delay + r.duration
      })
    },
    /** The longest a ripple here takes (s), with its delay, for playing the motions once. */
    longest: () => Math.max(0, ...sources.map(source => { const r = resolveRipple(source.item.node.ripple, { span }); return r.delay + r.duration })),
    sources
  }
}
