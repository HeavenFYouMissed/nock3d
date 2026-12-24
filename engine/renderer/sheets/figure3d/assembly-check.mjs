// The same instances as the renderer without a WebGL context. The walk takes
// the seated geometry, while film clearance needs each copy's current pose.
import { Box3, Matrix4, Ray, Triangle, Vector3 } from 'three'
import { buildFigure } from './build.mjs'
import { gapBetween, trianglesOf } from './gap.mjs'
import { withIds } from './edit.mjs'
import { createLook } from './materials.mjs'
import { parseFigure } from './schema.mjs'

export function buildAssembly (model) {
  const parsed = parseFigure(model)
  if (!parsed.ok) throw new Error(parsed.error)
  const figure = buildFigure(withIds(parsed.figure), createLook())
  figure.schedule(1e6, 0)
  figure.update(1e5, 0)
  const pose = t => {
    figure.update(1e5, t)
    figure.root.updateMatrixWorld(true)
  }
  const items = [], shapes = new Map()
  let triangles = 0
  for (const leaf of figure.leaves) for (const { solid } of leaf.batches) {
    const g = solid.geometry, place = g.attributes.position.array, index = g.index?.array
    triangles += solid.count * (index?.length ?? place.length / 3) / 3
    if (!g.boundingBox) g.computeBoundingBox()
    shapes.set(g.id, { place, index })
    const names = [leaf.node.material || 'plain']
    for (let p = figure.byId.get(leaf.id); p; p = figure.byId.get(p.parentId)) names.push(p.name)
    items.push({ solid, shape: g.id, name: names.join(' / '), backdrop: leaf.eff.backdrop,
      world: solid.matrixWorld.elements, copies: solid.instanceMatrix.array })
  }

  // Reject distant copies by box, then use actual triangles so a hollow ring stays hollow.
  const bounds = new Box3(), matrix = new Matrix4(), tri = new Triangle()
  const eye = new Vector3(), near = new Vector3()
  const visible = mesh => !mesh || (mesh.visible && visible(mesh.parent))
  function closerThan (point, distance) {
    eye.fromArray(point)
    let closest
    for (const { solid, name } of items) {
      if (!visible(solid.parent)) continue
      const { boundingBox, attributes, index } = solid.geometry
      const p = attributes.position
      for (let i = 0; i < solid.count; i++) {
        solid.getMatrixAt(i, matrix)
        matrix.premultiply(solid.matrixWorld)
        if (bounds.copy(boundingBox).applyMatrix4(matrix).distanceToPoint(eye) >= distance) continue
        for (let j = 0; j < (index?.count ?? p.count); j += 3) {
          if (index) tri.setFromAttributeAndIndices(p, index.getX(j), index.getX(j + 1), index.getX(j + 2))
          else tri.setFromAttributeAndIndices(p, j, j + 1, j + 2)
          tri.a.applyMatrix4(matrix)
          tri.b.applyMatrix4(matrix)
          tri.c.applyMatrix4(matrix)
          const d = tri.closestPointToPoint(eye, near).distanceTo(eye)
          if (d < distance) { distance = d; closest = name }
        }
      }
    }
    return closest ? { distance, name: closest } : null
  }

  // What the camera's own point goes through between two moments, each part taken where it stood at the time: a thin
  // panel closing fast past the lens is never found by distance alone.
  const placeOf = ({ solid }) => {
    const out = new Float32Array(solid.count * 16)
    for (let i = 0; i < solid.count; i++) out.set(matrix.fromArray(solid.instanceMatrix.array, i * 16).premultiply(solid.matrixWorld).elements, i * 16)
    return out
  }
  const from = new Vector3(), to = new Vector3(), ray = new Ray(), hit = new Vector3()
  let last = null
  function crossed (point) {
    const now = { eye: [...point], places: items.map(item => visible(item.solid.parent) ? placeOf(item) : null) }
    const was = last
    last = now
    if (!was) return null
    for (const [n, { solid, name }] of items.entries()) {
      if (!was.places[n] || !now.places[n]) continue
      const { boundingBox, attributes, index } = solid.geometry, p = attributes.position
      for (let i = 0; i < solid.count; i++) {
        to.fromArray(now.eye).applyMatrix4(matrix.fromArray(now.places[n], i * 16).invert())
        from.fromArray(was.eye).applyMatrix4(matrix.fromArray(was.places[n], i * 16).invert())
        const far = from.distanceTo(to)
        if (!(far > 0) || !Number.isFinite(far)) continue
        if (boundingBox.distanceToPoint(from) > far) continue
        ray.set(from, to.sub(from).divideScalar(far))
        for (let j = 0; j < (index?.count ?? p.count); j += 3) {
          if (index) tri.setFromAttributeAndIndices(p, index.getX(j), index.getX(j + 1), index.getX(j + 2))
          else tri.setFromAttributeAndIndices(p, j, j + 1, j + 2)
          if (ray.intersectTriangle(tri.a, tri.b, tri.c, false, hit) && hit.distanceTo(from) <= far) return name
        }
      }
    }
    return null
  }
  const cut = () => { last = null }

  /** When a frame is in its place for good, what carries it counted in. */
  const above = object => { const out = []; for (let o = object; o; o = o.parent) { const f = byObject.get(o); if (f) out.push(f) } return out }
  const byObject = new Map(figure.frames.map(f => [f.object, f]))
  const stands = object => above(object).reduce((t, f) => f.assembly && f.node.assemble.reverse == null ? Math.max(t, f.assembly.end) : t, 0)

  /**
   * What is wrong with how it comes together, a sentence each. `until`: the moment it is to stand finished (a film's
   * end); without it, the last part's own.
   */
  function assemblyProblems (until = figure.frames.reduce((t, f) => Math.max(t, f.assembly?.end || 0), 0)) {
    const out = [], moving = figure.frames.filter(f => f.assembly), s = v => `${Number(v.toFixed(2))} s`
    const by = new Map()
    for (const f of moving) by.set(f.node, [...(by.get(f.node) || []), f])
    const called = node => `"${node.name || node.id}"`

    // The finished model is the model as written: every part exactly where it stands with nothing assembled at all.
    const places = () => figure.frames.map(f => visible(f.object) ? [...f.object.matrixWorld.elements] : null)
    const spread = figure.state.spread
    pose(until)
    const at = places()
    figure.state.spread = 0
    pose(until)
    const home = places(), seated = new Map(), box = new Box3()
    for (const { solid } of items) {
      for (let i = 0; i < solid.count; i++) {
        solid.getMatrixAt(i, matrix)
        box.copy(solid.geometry.boundingBox).applyMatrix4(matrix.premultiply(solid.matrixWorld))
        for (let o = solid.parent; o; o = o.parent) seated.set(o, (seated.get(o) || new Box3()).union(box))
      }
    }
    figure.state.spread = spread ?? null
    pose(until)
    for (const [node, frames] of by) {
      if (node.assemble.reverse != null) continue
      const late = frames.filter(f => { const n = figure.frames.indexOf(f); return !at[n] || at[n].some((v, k) => Math.abs(v - home[n][k]) > 1e-6) })
      if (!late.length) continue
      const end = Math.max(...late.map(f => stands(f.object)))
      out.push(end > until
        ? `${called(node)} is not in its place at the end (${s(until)}): it needs until ${s(end)}. Start it ${s(end - until)} sooner, or make the last shot longer`
        : `${called(node)} does not end in its place`)
    }

    // What it lands on is there first.
    // A carrier that runs out along a line is there as soon as its end has gone by.
    const readyAt = (object, mine) => {
      const f = byObject.get(object), whole = stands(object)
      return !f?.assembly?.passes || whole > f.assembly.end ? whole : Math.max(...past(f, mine))
    }
    /** When what runs out along a line goes by each corner of a box. */
    const past = (f, { min, max }) => {
      const back = matrix.fromArray(home[figure.frames.indexOf(f)]).multiply(f.place.clone().invert()).invert()
      return [0, 1, 2, 3, 4, 5, 6, 7].map(n => f.assembly.passes(eye.set(...['x', 'y', 'z'].map((k, i) => (n >> i & 1 ? max : min)[k])).applyMatrix4(back)))
    }
    const room = Math.max(1e-3, figure.radius * 0.002)
    for (const [node, frames] of by) {
      const { onto, reverse, way } = node.assemble
      if (!onto || reverse != null) continue
      const carriers = figure.frames.filter(f => f.node.name?.toLowerCase() === onto.toLowerCase()).map(f => ({ object: f.object }))
      if (!carriers.length) for (const leaf of figure.leaves) if (leaf.node.name?.toLowerCase() === onto.toLowerCase()) carriers.push({ object: leaf.batches[0]?.solid.parent })
      if (!carriers.length) { out.push(`${called(node)}, assemble.onto: no part is named "${onto}"`); continue }
      let worst = null, touches = 0
      for (const f of frames) {
        const mine = seated.get(f.object)
        if (!mine) continue
        const wide = box.copy(mine).expandByScalar(room).clone()
        const under = carriers.filter(({ object }) => seated.get(object)?.intersectsBox(wide))
        if (!under.length) continue
        touches++
        for (const { object } of under) {
          // What grows reaches one carrier after the other.
          const lands = Math.max(0, node.assemble.way === 'grow' ? Math.min(...past(f, seated.get(object))) : f.assembly.lands)
          const ready = readyAt(object, mine), wait = ready - lands
          if (wait > 0.02 && wait > (worst?.wait || 0)) worst = { wait, ready, lands }
        }
      }
      if (!touches) out.push(`${called(node)} touches nothing of "${onto}", which it is said to land on`)
      else if (worst) out.push(`${called(node)} ${{ hinge: 'hangs', grow: 'grows' }[way] || 'lands'} on "${onto}" at ${s(worst.lands)}, before that is there (${s(worst.ready)}): start it ${s(worst.wait)} later, or "${onto}" sooner`)
    }
    // A piece beyond the ends of the line it is rolled out along.
    for (const [node, frames] of by) if (node.assemble.way === 'unroll' && frames.some(f => !f.assembly.on)) out.push(`${called(node)}: some of its copies stand beyond the ends of its line; let the line run from the first to the last`)
    return out
  }

  /** The gap between two parts or groups, by name, as they stand now: below 0, how deep one is in the other. */
  function gap (a, b) {
    const [one, two] = [a, b].map(name => {
      const want = name.toLowerCase()
      const mine = items.filter(item => item.name.toLowerCase().split(' / ').slice(1).includes(want))
      if (!mine.length) throw new Error(`no part is named "${name}"`)
      return trianglesOf(mine.map(item => item.solid), matrix, visible)
    })
    return gapBetween(one, two)
  }
  return { figure, pose, shapes, items, triangles, closerThan, crossed, cut, assemblyProblems, gap }
}
