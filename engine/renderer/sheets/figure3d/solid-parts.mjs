// solid-parts.mjs — the parts of a figure that are cut (solid.mjs does the cutting): which shapes, standing where.
//
//   weld     a group with join: true becomes one part, before anything is measured. Its pieces keep their colours.
//   through  a group with a cut hands it to every part it reaches, in that part's own space, so each part keeps its name, its
//            finish and its motion. Done before settle.mjs looks, on the figure as written: a cutter is never settled.
//   shapeOf  one cut part's shape. Its cutters stand in the part's own space, as a group's children do in the group's.
import { Color, Matrix4, Vector3 } from 'three'
import { approxRadius, shapeParams } from './shapes.mjs'
import { colorHex, resolveMaterial } from './schema.mjs'
import { PRESETS } from './presets.mjs'
import { carve, carved, shapeFrom } from './solid.mjs'

const WORDS = ['join', 'intersect', 'cut']
const span = node => node.between ? new Vector3(...node.between[0]).distanceTo(new Vector3(...node.between[1])) : undefined
const linear = hex => new Color(hex).toArray()
/** A colour written on a node (its color, or paint:<colour>), else what it was handed. */
const colourOf = (node, handed = null) => resolveMaterial(node.material)?.paint || colorHex(node.color) || handed
const nameOf = node => node.name || node.id || node.shape || 'group'
const label = node => String(node.id || node.name || '')

/**
 * `tools`: build.mjs's own placing (arrayMatrices, mirrorMatrix, partMatrix) and the shape kernel (buildShape, segmentsFor,
 * sharpParams). → { weld, through, shapeOf, keyOf, reports: Map id → report, problems() }.
 */
export function createSolids ({ arrayMatrices, mirrorMatrix, partMatrix, buildShape, segmentsFor, sharpParams }) {
  const reports = new Map()
  const copiesOf = (node, siblings) => {
    const rows = arrayMatrices(node, siblings)
    return node.mirror ? [...rows, ...rows.map(row => mirrorMatrix(node.mirror).multiply(row))] : rows
  }

  /** One cutter's or piece's own shape. `sharp`: { differs }: with no rounding (told there was any); `cutter`: square unless it says round. */
  function toolShape (node, f, { sharp, cutter }, faults) {
    const written = cutter ? { ...node, round: node.round ?? 0, bevel: node.bevel ?? 0 } : node
    const params = shapeParams(written, span(node))
    const used = sharp ? sharpParams(node.shape, params) : params
    if (sharp && JSON.stringify(used) !== JSON.stringify(params)) sharp.differs = true
    const plain = buildShape(node.shape, used, segmentsFor(node.shape, params, f))
    if (!node.solid) return plain
    const { mesh, report } = carve(jobOf(node, span(node), f, sharp, plain))
    faults.push(...report.problems)
    return mesh ? shapeFrom({ mesh }) : plain
  }

  /** Every shape in a list of cutters or pieces, its copies each with a place and a colour. */
  function shapesIn (list, f, how, faults, from = new Matrix4(), colour = null, rounding = undefined) {
    return list.flatMap(node => {
      const own = colourOf(node, colour)
      const rim = node.rim ?? rounding
      if (rim !== 0 && how.cutter && how.sharp) how.sharp.differs = true
      if (node.group) return copiesOf(node, list).flatMap(copy => shapesIn(node.group, f, how, faults, from.clone().multiply(copy).multiply(partMatrix(node)), own, rim).map(s => ({ ...s, name: node.name || s.name })))
      const geometry = toolShape(node, f, how, faults)
      const place = partMatrix(node, geometry)
      return copiesOf(node, list).map(copy => ({ geometry, matrix: from.clone().multiply(copy).multiply(place), tint: own ? linear(own) : null, rim: how.sharp ? 0 : rim, name: nameOf(node), node }))
    })
  }

  /** The steps of one part's solid, as solid.mjs carve takes them. */
  function stepsOf (solid, f, sharp, faults, inside, from = new Matrix4()) {
    return WORDS.filter(op => solid[op]?.length).map(op => ({
      op,
      tools: solid[op].map((node, k) => ({ name: nameOf(node), path: `${op}[${k}]`, copies: shapesIn([node], f, { sharp, cutter: op !== 'join' }, faults, from, op === 'join' ? null : inside) }))
    }))
  }

  /** What solid.mjs carve is to do for one part. `plain`: its shape before any of it (made here when left out). */
  function jobOf (node, length, f, sharp, plain = null) {
    const { solid } = node
    const faults = []
    const inside = colorHex(node.inside)
    let body
    if (solid.pieces) {
      const base = colourOf(node)
      body = shapesIn(solid.pieces, f, { sharp, cutter: false }, faults).map(({ geometry, matrix, tint, name, node: piece }) => {
        const shade = tint || (piece.material && piece.material !== node.material ? linear(PRESETS[resolveMaterial(piece.material)?.preset]?.color || '#ffffff') : null)
        return { name, geometry, matrices: [matrix], tint: shade && !(base && linear(base).every((v, k) => Math.abs(v - shade[k]) < 1e-4)) ? shade : null }
      })
    } else {
      const { solid: _, ...bare } = node
      const own = solid.of ? { ...bare, solid: solid.of } : bare
      const geometry = plain && !sharp ? plain : (solid.of ? carvedShape(own, length, f, sharp) : bodyShape(bare, length, f, sharp))
      body = [{ geometry, matrices: solid.copies ? solid.copies.map(m => new Matrix4().fromArray(m)) : [new Matrix4()], tint: null }]
    }
    const steps = solid.through ? solid.through.flatMap(({ from, inside: colour, ...ops }) => stepsOf(ops, f, sharp, faults, colour, new Matrix4().fromArray(from))) : stepsOf(solid, f, sharp, faults, inside)
    return { name: nameOf(node), body, steps, at: node.between ? null : node.at, through: Boolean(solid.through), faults }
  }
  const bodyShape = (bare, length, f, sharp) => {
    const params = shapeParams(bare, length)
    const used = sharp ? sharpParams(bare.shape, params) : params
    if (sharp && JSON.stringify(used) !== JSON.stringify(params)) sharp.differs = true
    return buildShape(bare.shape, used, segmentsFor(bare.shape, params, f))
  }
  function carvedShape (node, length, f, sharp) {
    const { mesh } = carve(jobOf(node, length, f, sharp))
    if (mesh) return shapeFrom({ mesh })
    const { solid, ...bare } = node
    return solid.of ? carvedShape({ ...bare, solid: solid.of }, length, f, sharp) : bodyShape(bare, length, f, sharp)
  }

  // What a cut part is made of, and nothing of where it stands or how it looks: an unchanged cut is found again whatever else changed.
  const LOOKS = new Set(['name', 'at', 'turn', 'move', 'motion', 'material', 'color', 'label', 'appear', 'id', 'pattern', 'steps', 'mirror', 'repeat', 'around', 'spread', 'wire', 'cut', 'ripple', 'surface', 'flat', 'on', 'side', 'along', 'across', 'between'])
  function keyOf (node, length, f) {
    const made = Object.fromEntries(Object.entries(node).filter(([key]) => !LOOKS.has(key)))
    return `solid:${f}:${Number.isFinite(length) ? Math.round(length * 1e6) : ''}:${node.solid.pieces ? `${node.color}:${node.material}` : ''}:${JSON.stringify(made)}`
  }

  /** One cut part's shape; `plain()` gives it uncut. Its report goes in `reports`. */
  function shapeOf (node, length, f, key, plain) {
    let faults = []
    const { geometry, report } = carved(key, { name: nameOf(node), at: JSON.stringify(node.at ?? null) }, sharp => {
      const seen = sharp ? { differs: false } : null
      const job = jobOf(node, length, f, seen)
      if (!sharp) faults = job.faults
      return sharp && !seen.differs ? null : job // nothing rounded: the part's lines are found on the shape itself
    }, plain)
    if (faults.length) report.problems.push(...faults)
    if (!node.solid.through) reports.set(label(node), report)
    else throughReports.set(key, report)
    return geometry
  }
  const throughReports = new Map()

  // ---- a group as one solid ---------------------------------------------------------------------------------------
  function weld (list) {
    if (!list.some(node => node.group && (node.solid?.weld || weld(node.group) !== node.group))) return list
    return list.map(node => {
      if (!node.group) return node
      if (!node.solid?.weld) { const group = weld(node.group); return group === node.group ? node : { ...node, group } }
      const { group, solid: { weld: _, ...solid }, ...rest } = node
      const first = firstShape(group)
      const wide = 2 * reachOf(group)
      return {
        ...rest, name: rest.name || nameOf(node), shape: 'box', size: [wide, wide, wide],
        material: rest.material ?? first.material, color: rest.color ?? (rest.material ? undefined : first.color),
        solid: { ...solid, pieces: group }
      }
    })
  }
  const firstShape = list => { for (const node of list) { if (!node.group) return node; const found = firstShape(node.group); if (found) return { ...found, material: found.material ?? node.material, color: found.color ?? node.color } } return null }
  const reachOf = list => Math.max(1e-3, ...list.map(node => {
    const own = node.group ? reachOf(node.group) : approxRadius(node.shape, shapeParams(node, span(node)))
    const middle = node.between ? node.between[0].map((v, k) => (v + node.between[1][k]) / 2) : node.at || [0, 0, 0]
    const row = node.repeat?.step ? Math.hypot(...node.repeat.step) * (node.repeat.count - 1) : 0
    return Math.hypot(...middle) + own * (Array.isArray(node.scale) ? Math.max(...node.scale) : node.scale ?? 1) + row
  }))

  // ---- a group's cut, through everything in it ----------------------------------------------------------------------
  function through (list, geometryOf) {
    let changed = false
    const out = list.map(node => {
      if (!node.group) return node
      const inner = through(node.group, geometryOf)
      if (!node.solid) { if (inner === node.group) return node; changed = true; return { ...node, group: inner } }
      changed = true
      const { solid, ...rest } = node
      const said = { part: nameOf(node), done: false, closed: null, problems: [], notes: [], cutters: 0, copies: 0, pieces: null, holes: null, triangles: 0, ms: 0, kept: true, group: true }
      const problem = text => said.problems.push(`"${nameOf(node)}": ${text}`)
      const inside = colorHex(node.inside)
      const faults = []
      const tools = stepsOf(solid, 0.6, false, faults, inside).flatMap(({ op, tools }) => tools.map(tool => ({ ...tool, op, hit: new Set(), boxes: tool.copies.map(c => boxIn(c.geometry, c.matrix)) })))
      said.cutters = tools.length
      said.copies = tools.reduce((n, tool) => n + tool.copies.length, 0)
      const reach = (group, frame) => group.flatMap(child => {
        if (child.board || child.effect || child.link || child.liquid || child.stream) return [child]
        let shape = null
        if (!child.group) { try { shape = geometryOf(child, span(child)) } catch { return [child] } }
        const place = partMatrix(child, shape)
        const copies = copiesOf(child, group)
        const boxes = shape ? copies.map(copy => boxIn(shape, frame.clone().multiply(copy).multiply(place))) : null
        const reached = boxes ? tools.filter(tool => tool.op === 'intersect' || tool.boxes.some(a => boxes.some(b => a.intersectsBox(b)))) : tools
        if (!reached.length) return [child]
        const stuck = child.on !== undefined ? 'sits on another part (on), so its place is not known yet: write its at'
          : copies.length > 1 && (child.group || child.move || child.motion || child.spread) ? `is ${child.group ? 'a repeated group' : 'a row that moves'}: put the cut on ${child.group ? 'the parts in it' : 'the part itself'}` : null
        if (stuck) { problem(`the cut does not go through "${nameOf(child)}", which ${stuck}`); return [child] }
        const here = frame.clone().multiply(copies[0]).multiply(place)
        if (child.group) { const kids = reach(child.group, here); return kids.length ? [{ ...child, group: kids }] : [] }
        const { repeat, around, mirror, solid: of, ...alone } = child
        const undo = copies[0].clone().multiply(place).invert()
        const cut = {
          ...alone,
          solid: {
            ...(of ? { of } : {}),
            ...(copies.length > 1 ? { copies: copies.map(copy => rounded(undo.clone().multiply(copy).multiply(place))) } : {}),
            through: [{ from: rounded(here.clone().invert()), ...(inside ? { inside } : {}), ...(solid.intersect ? { intersect: solid.intersect } : {}), ...(solid.cut ? { cut: solid.cut } : {}) }]
          }
        }
        throughReports.clear()
        try { geometryOf(cut, span(cut)) } catch { return [child] }
        const report = [...throughReports.values()].pop()
        if (!report) return [child]
        said.ms += report.ms || 0
        if (!report.kept) said.kept = false
        said.problems.push(...report.problems.map(text => `"${nameOf(node)}": ${text}`))
        if (report.closed === false) return [child]
        const missed = new Map(report.missed.map(m => [m.path, new Set(m.copies)]))
        for (const tool of tools) if (tool.op === 'cut') tool.copies.forEach((_, k) => { if (!missed.get(tool.path)?.has(k)) tool.hit.add(k) })
        if (report.empty) return [] // the whole of it was in the way: a brick where the door goes
        if (!report.done) return [child]
        said.done = true
        said.triangles += report.triangles
        return [cut]
      })
      const kids = reach(inner, new Matrix4())
      said.problems.push(...faults.map(text => `"${nameOf(node)}": ${text}`))
      if (kids.length) for (const tool of tools) {
        if (tool.op !== 'cut' || tool.hit.size === tool.copies.length) continue
        problem(`cut "${tool.name}" misses every part in it${tool.hit.size ? ` with ${tool.copies.length - tool.hit.size} of its ${tool.copies.length} copies` : ''}. It is placed from the group's own middle`)
      }
      if (!kids.length) problem('its cuts take all of it away; shown uncut')
      said.closed = !said.problems.some(text => text.includes('not a closed solid'))
      said.ms = Math.round(said.ms * 10) / 10
      reports.set(label(node), said)
      return { ...rest, cutThrough: true, group: kids.length ? kids : inner }
    })
    return changed ? out : list
  }

  const boxIn = (geometry, matrix) => { if (!geometry.boundingBox) geometry.computeBoundingBox(); return geometry.boundingBox.clone().applyMatrix4(matrix) }
  const rounded = matrix => matrix.toArray().map(v => Math.round(v * 1e7) / 1e7 + 0)

  return { weld, through, shapeOf, keyOf, reports, problems: () => [...reports.values()].flatMap(report => report.problems) }
}
