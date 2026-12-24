// edit.mjs — follow-up edits to a figure that is already on a sheet. Pure.
//
// Every part and group carries a stable `id` (the agent may write one; otherwise it comes from the name, or "part-3"
// / "group-2", and then stays with the node through renames and edits). An edit names parts by id:
//   { op: 'add', part: { … a part or group … }, parent?: '<group id>', before?: '<id>' }
//   { op: 'remove', id }
//   { op: 'change', id, set: { size, radius, scale, material, color, label, move, at, turn, … } }   (null removes a field)
//   { op: 'cut', cut: { open, at, … } | null }                                                         (null closes it)
//   { op: 'board', board: { size, regions, … } | null }                  (a scene's board arrives now; null takes it away)
//   { op: 'view', yaw?, pitch?, zoom?, target? }      (the camera moves over a second; null puts a field back to its default)
//   { op: 'ripple', id, kind?, strength?, … }        (sets a ripple off again from that part, a pin, on this beat; with
//                                                       at: [x, z] and no id, a pin goes there first; ripple.mjs)
// applyEdits works on a copy and checks the whole result with parseFigure: a slip in one field is mended or that one part
// left out (the sentences come back as `mended`), and an edit that cannot be read at all changes nothing and comes back
// as one plain sentence. diffFigures says which ids were added, removed, changed or kept, for the animation.
import { runSteps } from './rebuild.mjs'
import { checkFigure, colorHex, FIGURE_COLORS, motionsOf, objectNode, parseFigure, resolveMaterial } from './schema.mjs'
import { PATTERN_NAMES, readPattern } from './pattern-kinds.mjs'
import { materialKind } from './kinds.mjs'
import { PRESETS } from './presets.mjs'
import { fromHeldEnd, motionKey, readSlide } from './assembly.mjs'
import { assemblySections } from './explode.mjs'

// A runaway guard, not a pacing rule: more changes than this at once are refused.
export const EDIT_LIMIT = 200
const FIELDS_NOT_SET = new Set(['id', 'group'])

/** What an agent can do to a figure after it is drawn, in plain words. */
export const EDIT_VOCABULARY = Object.freeze({
  ids: 'every part and group has an id (see the figure\'s visible state); edits name parts by id',
  add: '{ op: "add", part: { name, shape, … } or a group, parent?: group id, before?: id } — grows in where it belongs; part: { name, parts: [ … ], attach? } adds a whole new object to the scene',
  remove: '{ op: "remove", id } — the part (and everything in a group) shrinks away',
  place: 'stage+ {"place": {"id", "at": [x, y, z], "turn": [x, y, z], "seconds"}} puts a part or object somewhere else (in the space its own at is written in), gliding there over seconds (default 0.8, 0 at once, at most 6); it stays where it was put. Written as { op: "change", id, set: { at, turn }, glide: seconds }',
  change: '{ op: "change", id, set: { … fields … } } — e.g. set: { radius: 1.4 }, { material: "glass" }, { color: "red" }, { move: { type: "spin", axis: "y", speed: 0.5 } }, { move: null } to stop it; a group\'s around/repeat count adds or removes copies',
  cut: '{ op: "cut", cut: { open: "front" } } opens or moves the cut-away; cut: null closes it',
  explode: '{ op: "explode", amount: 0–1, id?: assembly group, axis?: "x", "y" or "z" } shows its components spaced along their common axis in assembly order, or together again at 0; their operating motion stays active',
  board: '{ op: "board", board: { size: [width, depth], regions: [ … ] } } brings the scene\'s board in now (the camera pulls back to show it; a hero shown alone first); board: null takes it away',
  ripple: '{ op: "ripple", id, kind, strength, speed, reach, count, delay } sets the ground rippling out from that part (a pin) now: kind "shock" (an explosion), "wave" (water) or "pulse" (pointing it out); { op: "ripple", at: [x, z], kind, name } puts a pin there first',
  view: '{ op: "view", yaw, pitch, zoom, target } moves the camera over about a second: yaw and pitch in degrees (yaw 180 shows the back; pitch -20 a little from below to 80 from above), zoom 1 the whole figure (2 twice as close), target a part\'s id (frame that part) or [x, y, z]; any of them, null for the default. A board arriving puts zoom and target back to the whole scene',
  rules: `up to ${EDIT_LIMIT} edits at once; they apply together or not at all, and a refusal says why in one sentence`
})

const clone = value => JSON.parse(JSON.stringify(value))
const slug = text => String(text).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)

function walkNodes (list, visit, parent = null) {
  for (let i = 0; i < list.length; i++) {
    const node = list[i]
    visit(node, parent, list, i)
    if (node.group) walkNodes(node.group, visit, node)
  }
}

/** Whether a group that `node` sits in already has exactly `motion` (its move or motion). */
function motionInGroup (figure, node, motion) {
  const same = motionKey(motion)
  let found = false
  const visit = (list, above) => {
    for (const item of list) {
      if (found) return
      if (item === node) { found = above.some(group => [group.move, group.motion].some(m => m !== undefined && motionKey(m) === same)); return }
      if (item.group) visit(item.group, [...above, item])
    }
  }
  visit(figure.parts, [])
  return found
}

/** Finishes a thing keeps when all of it is repainted: its tyres, its windows, its lamps, the water in it. */
const keepsItsLook = preset => ['rubber', 'new-rubber', 'water'].includes(preset) || Boolean(PRESETS[preset]?.glass || PRESETS[preset]?.glow || PRESETS[preset]?.surface || PRESETS[preset]?.atmosphere)
/** Stuff of its own kind: a wooden door, a tiled roof. A new look for the whole thing leaves it, unless all of it is that. */
const OTHER_STUFF = new Set(['wood', 'paper', 'ceramic', 'ground', 'crust', 'crumb'])
/** Metal by its material: a car's chrome stays chrome when the car turns red. A pattern does lie on it (a steel tank's camouflage). */
const metallic = preset => (PRESETS[preset]?.metalness || 0) > 0.5
const SKY = new Set(['cloud', 'storm', 'fog', 'puff'])

/**
 * What a new colour or pattern on the group `node` reaches: { pattern: { to, pieces, of }, color: { to, pieces, of } }.
 * `to`: the pieces it is written on, each { node, worn } (`worn`: the pattern it wears from a group now), or null when it
 * is written on the group. `pieces` of `of`: how many take it, of those that could (keepsItsLook: they could not).
 *  pattern  every one of them, whatever its colour, but for OTHER_STUFF.
 *  color    a builder either gives a thing one main colour, with pieces of another as its exceptions (a red house, its
 *           green door): the group passes the new one on and the exceptions stay. Or every piece has a colour of its
 *           own and the group none (most tanks and cars), where a colour on the group would reach nothing: then each
 *           piece gets it, but for OTHER_STUFF and metal.
 */
function piecesToPaint (figure, node) {
  let above = {}
  const passOn = (item, from) => ({
    color: item.color ?? from.color,
    material: item.material ?? from.material,
    pattern: item.pattern ?? (item.color === undefined && item.material === undefined ? from.pattern : undefined),
    name: item.name || from.name
  })
  const find = (list, from) => list.some(item => item === node ? ((above = from), true) : Boolean(item.group) && find(item.group, passOn(item, from)))
  find(figure.parts, {})
  const self = passOn(node, above)
  const main = resolveMaterial(self.material)?.preset
  const pieces = []
  let all = 0; let inherit = 0 // every piece, and those that take the group's own colour, tyres and windows too
  const visit = (list, from, inside) => {
    for (const item of list) {
      const now = passOn(item, from)
      const own = { color: item.color ?? inside.color, material: item.material ?? inside.material } // written inside the thing
      if (SKY.has(item.kit)) continue
      if (item.group) { visit(item.group, now, own); continue }
      if (item.board || item.liquid || item.zone || item.words || item.effect) continue
      const inherits = own.color === undefined && !resolveMaterial(now.material)?.paint
      all++; if (inherits) inherit++
      const named = { name: item.name, parentName: from.name }
      const finish = now.material == null ? materialKind({ color: now.color, ...named }) : resolveMaterial(now.material)?.preset
      // A window pane on a solid wall is dark paint (glass there would show the wall): still a window.
      if (keepsItsLook(finish) || PRESETS[materialKind(named)]?.glass) continue
      pieces.push({
        node: item,
        worn: item.pattern === undefined ? now.pattern : undefined,
        inherits,
        paint: Boolean(resolveMaterial(now.material)?.paint), // "paint:green" names a colour too, and it wins
        other: own.material !== undefined && finish !== main && OTHER_STUFF.has(finish),
        metal: own.material !== undefined && finish !== main && metallic(finish)
      })
    }
  }
  visit(node.group, self, {})
  const some = kept => { const rest = pieces.filter(piece => !kept(piece)); return rest.length ? rest : pieces }
  const pattern = some(piece => piece.other); const color = some(piece => piece.other || piece.metal)
  const passed = !pieces.length || (self.color !== undefined && pieces.some(piece => piece.inherits))
  return {
    pattern: { to: pattern, pieces: pattern.length, of: pieces.length },
    color: passed ? { to: null, pieces: inherit, of: all } : { to: color, pieces: color.length, of: pieces.length }
  }
}

/** Why `value` is no colour or pattern of ours, or null when it is one (or `key` is another field). */
function unknownLook (key, value) {
  if (key === 'color' && colorHex(value) === null) return `${JSON.stringify(value)} is not a colour; use a hex like "#a2312b" or one of: ${Object.keys(FIGURE_COLORS).join(', ')}`
  if (key === 'pattern' && readPattern(value, colorHex) === null) return `${JSON.stringify(value)} is not a pattern; use one of: ${PATTERN_NAMES.join(', ')} (or stripes:<colour>)`
  return null
}

/** One new colour or pattern on `pieces` of the thing `group` (piecesToPaint). `carry`: the same edit says nothing of the pattern. */
function paintPieces (group, pieces, key, value, { carry = true } = {}) {
  if (key === 'pattern') {
    delete group.pattern
    walkNodes(group.group, inner => { if (inner.group) delete inner.pattern })
    for (const { node } of pieces) node.pattern = clone(value)
    return
  }
  for (const piece of pieces) {
    // A piece with a colour of its own no longer wears its group's pattern: it takes the pattern along.
    if (carry && piece.worn !== undefined && piece.node.pattern === undefined) piece.node.pattern = clone(piece.worn)
    piece.node.color = value
    if (piece.paint) piece.node.material = 'paint'
  }
}

/** Gives every node without an id a stable one. Works on (and returns) a deep copy. */
export function withIds (figure) {
  const copy = clone(figure)
  const taken = new Set()
  walkNodes(copy.parts, node => { if (node.id) taken.add(node.id.toLowerCase()) })
  assignIds(copy.parts, taken)
  return copy
}

function assignIds (list, taken) {
  walkNodes(list, node => {
    if (node.id) return
    const base = slug(node.name || '') || (node.kit ? slug(node.kit) : node.group ? 'group' : 'part')
    let id = base
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
    taken.add(id)
    node.id = id
  })
}

/**
 * Finds a node by id: { node, parent (node or null), list, index } or null. The one lookup every reference to an existing
 * part goes through (a step's to, an edit's parent / id / of, a label's key, a motion's id, remove, ripple, view target).
 * Exact id first. Models often write the part's name ("Motherboard assembly") where its id ("motherboard-assembly")
 * belongs: with no exact id, the one node whose id, else whose name, is the same ignoring case, spaces, hyphens and
 * underscores is taken. Two or more of them is no answer (null), so a wrong guess is never made.
 */
export function findNode (figure, id) {
  const want = String(id || '').toLowerCase()
  const all = []
  walkNodes(figure.parts, (node, parent, list, index) => { all.push({ node, parent, list, index }) })
  const exact = all.find(entry => entry.node.id?.toLowerCase() === want)
  if (exact) return exact
  const key = slug(want)
  if (!key) return null
  for (const field of ['id', 'name']) {
    const same = all.filter(entry => entry.node[field] && slug(entry.node[field]) === key)
    if (same.length === 1) return same[0]
    if (same.length > 1) return null
  }
  // The same letters and digits with the breaks elsewhere: "pitchers-mound" for "Pitcher's mound" (pitcher-s-mound),
  // "main-rotor" for the handle mainRotor.
  const flat = squash(key)
  for (const field of ['id', 'name']) {
    const same = all.filter(entry => entry.node[field] && squash(entry.node[field]) === flat)
    if (same.length === 1) return same[0]
    if (same.length > 1) return null
  }
  return null
}

const squash = text => slug(text).replace(/-/g, '')

/**
 * What an added part replaces (applyEdits add): what its `replaces` names (an id or name, or a list; each must be there),
 * and with `edit.replace` the one part that was there before these edits (`before`: two of a name in one step stay two)
 * with its exact id, or its name (the same words, any case). Never the group it is added into, nor one holding it. → { olds: [{ node, list, index, same }] } or { error }.
 */
function redrawn (figure, edit, part, before) {
  const olds = []
  const into = edit.parent != null ? findNode(figure, edit.parent)?.node : null
  const holds = node => { let found = false; if (into) walkNodes([node], each => { if (each === into) found = true }); return found }
  const take = (found, same) => { if (found && !holds(found.node) && !olds.some(old => old.node === found.node)) olds.push({ ...found, same }) }
  const asked = part.replaces === undefined ? [] : Array.isArray(part.replaces) ? part.replaces : [part.replaces]
  for (const name of asked) {
    if (typeof name !== 'string' || !name.trim()) continue
    const found = findNode(figure, name.trim())
    if (!found) return { error: `replaces: ${missing(figure, name.trim())}` }
    take(found, false)
  }
  if (edit.replace === true) {
    const all = []
    walkNodes(figure.parts, (node, parent, list, index) => { if (before.has(node)) all.push({ node, list, index }) })
    const id = part.id ? String(part.id).toLowerCase() : null
    const words = part.name ? slug(part.name) : null
    const byId = id ? all.filter(entry => String(entry.node.id ?? '').toLowerCase() === id) : []
    const byName = !byId.length && words ? all.filter(entry => entry.node.name && slug(entry.node.name) === words) : []
    const same = byId.length === 1 ? byId[0] : byName.length === 1 ? byName[0] : null
    take(same, true)
  }
  return { olds }
}

/**
 * For an edit that only names, colours or moves a part (never remove, place or add-to): no node answers to `id`
 * (findNode), because the builder made the planned part under other names. → { node, parent, list, index, whole } or null.
 *   - the one node whose name is the edit's own label text (`label`): whole;
 *   - the one node whose name has the same words in another order ("rotor-front-left" for "Front left rotor"): whole;
 *   - the nodes whose id or name starts with the wanted words ("fan" for "Fan hub" and "Fan blades"; the brief has a
 *     detail's name start with its planned part), a match inside another match left out: one of them is whole; several
 *     that are everything one group holds are that group, whole; otherwise the first written, not whole (a name may
 *     land on one piece of a split part; a motion or a colour on one piece of it would be wrong).
 */
export function findNear (figure, id, { label = null } = {}) {
  const key = slug(String(id || ''))
  if (!key) return null
  const all = []
  walkNodes(figure.parts, (node, parent, list, index) => { all.push({ node, parent, list, index }) })
  // The words the edit names the part with are most often the very name the builder gave it: "side-gun" to be named
  // "Side-mounted gun" is the group named Side-mounted gun; "filling-tank", "Liquid tank" (neither shares
  // its id's words in a way the rules below would take).
  const text = typeof label === 'string' ? label : typeof label?.text === 'string' ? label.text : ''
  if (squash(text)) {
    const named = all.filter(entry => entry.node.name && squash(entry.node.name) === squash(text))
    if (named.length === 1) return { ...named[0], whole: true }
  }
  const words = text => slug(text).split('-').sort().join('-')
  const sameWords = all.filter(entry => entry.node.name && words(entry.node.name) === words(key))
  if (sameWords.length === 1) return { ...sameWords[0], whole: true }
  if (sameWords.length > 1) return null
  const starts = entry => ['id', 'name'].some(field => entry.node[field] && slug(entry.node[field]).startsWith(`${key}-`))
  const hits = new Set(all.filter(starts).map(entry => entry.node))
  if (!hits.size) return null
  const above = new Map(all.map(entry => [entry.node, entry.parent]))
  const inside = node => { for (let up = above.get(node); up; up = above.get(up)) if (hits.has(up)) return true; return false }
  const tops = all.filter(entry => hits.has(entry.node) && !inside(entry.node))
  if (tops.length === 1) return { ...tops[0], whole: true }
  const group = tops[0].parent
  if (group && tops.every(entry => entry.parent === group) && tops.length === group.group.length) {
    const holder = all.find(entry => entry.node === group)
    if (holder) return { ...holder, whole: true }
  }
  return { ...tops[0], whole: false }
}

/** Says (in `notes`) that a reference was read as another part's id: "Motherboard assembly" as motherboard-assembly. */
function readAs (found, asked, notes) {
  if (found && found.node.id && String(asked).toLowerCase() !== String(found.node.id).toLowerCase()) notes.push(`read "${asked}" as the part ${found.node.id}`)
  return found
}

/** Where a part stands now, in the space its `at` is written in: its at (the origin for a loose part with no place of its own) plus where an advance it holds ended. null when that cannot be told. */
function standingAt (found) {
  const node = found.node
  const held = motionsOf(node).filter(m => m?.type === 'advance' && !m.loop)
  if (held.some(m => m.route || !Array.isArray(m.path) || !m.path.length)) return null
  let base = Array.isArray(node.at) && node.at.length === 3 ? node.at : null
  if (!base && found.parent && node.at === undefined && node.on === undefined && node.side === undefined && node.along === undefined && node.between === undefined && !node.attach && !node.spread) base = [0, 0, 0]
  if (!base) return null
  const end = held.length ? held[held.length - 1].path.at(-1) : [0, 0, 0]
  return base.map((v, k) => v + (end[k] ?? 0))
}

/**
 * A `place`: puts the part at set.at (and set.turn) for good. An advance it held (or was still on) ends here: it stands
 * exactly where it is put. When `seconds` is more than nothing and where it stood is known, it glides: an advance
 * from there to its place, flagged glide (the stage's own, never cut short, ends at the place). Anything else it moves
 * by (a spin) stays.
 */
function putThere (found, set, seconds, notes) {
  const node = found.node
  const from = Array.isArray(set.at) ? standingAt(found) : null
  const others = motionsOf(node).filter(m => m?.type !== 'advance')
  const dropped = motionsOf(node).filter(m => m?.type === 'advance' && m.loop)
  if (dropped.length) notes.push(`"${node.name || node.id}" stopped its looping advance: it stands where it was put`)
  const glide = []
  if (from && Array.isArray(set.at) && seconds > 0) {
    const delta = from.map((v, k) => Math.round((v - set.at[k]) * 1e4) / 1e4)
    if (Math.hypot(...delta) > 1e-3) glide.push({ type: 'advance', path: [delta, [0, 0, 0]], period: Math.min(6, Math.max(0.2, seconds)), glide: true })
  }
  const moves = [...others, ...glide]
  if (!moves.length) delete node.move
  else node.move = moves.length === 1 ? moves[0] : moves
}

const idList = figure => { const ids = []; walkNodes(figure.parts, node => ids.push(node.id)); return ids }
const missing = (figure, id) => {
  const ids = idList(figure)
  return `no part has the id "${id}" (ids: ${ids.slice(0, 30).join(', ')}${ids.length > 30 ? ', …' : ''})`
}

/**
 * Applies `edits` to a copy of `figure` (which has ids). `beat`: the beat now on screen, so added parts appear at once
 * unless they say otherwise. Returns { ok: true, figure, mended } (mended: plain sentences, [] when nothing was mended;
 * painted: [{ id, field, pieces, of }] when a whole thing got a new colour or pattern: how many of its pieces took it) or { ok: false, error }.
 */
export function applyEdits (figure, edits, { beat = 0, engineNext = false, arrivalOrder = null } = {}) {
  const list = Array.isArray(edits) ? edits : [edits]
  if (!list.length) return { ok: false, error: 'edits: nothing to do' }
  if (list.length > EDIT_LIMIT) return { ok: false, error: `edits: at most ${EDIT_LIMIT} at once` }
  const next = withIds(figure)
  let explode = null
  const taken = new Set(idList(next).map(id => id.toLowerCase()))
  const objectsBefore = new Set(next.parts) // the objects there before these edits (a re-declared one replaces them)
  const nodesBefore = new Set() // every part there before these edits: only those are redrawn (redrawn)
  walkNodes(next.parts, node => nodesBefore.add(node))
  const painted = [] // { id, field: 'color' | 'pattern', pieces, of }: how many of a thing's pieces took a new look
  const notes = [] // what was read another way (a name as an id, a slide as places), said in plain words
  const slid = (node, move) => {
    const read = readSlide(move, node.at)
    if (read.read) notes.push(`read the path of "${node.name || node.id}" as places in the scene: it starts where the part stands`)
    return read.move
  }
  for (let i = 0; i < list.length; i++) {
    const edit = list[i]
    const where = `edit ${i + 1}${edit && typeof edit.op === 'string' ? ` (${edit.op})` : ''}`
    if (!edit || typeof edit !== 'object' || Array.isArray(edit)) return { ok: false, error: `${where}: must be an object with an op` }
    switch (edit.op) {
      case 'engine-next':
        if (!engineNext) return { ok: false, error: 'engine-next is off' }
        next.program = [...(next.program || []), edit.instruction]
        break
      case 'add': {
        if (!edit.part || typeof edit.part !== 'object' || Array.isArray(edit.part)) return { ok: false, error: `${where}: needs part: { name, shape, … } or a group` }
        // A whole new object ({ name, parts: [ … ], attach? }) joins the scene at the top level.
        let part = clone(edit.part)
        let replacedAt = null
        let replaced = null
        if (Array.isArray(part.parts) && !part.group) {
          if (edit.parent != null) return { ok: false, error: `${where}: an object (parts: [ … ]) joins the scene itself; leave out parent` }
          part = objectNode(part) // its kits are built when the whole figure is read, named across the scene
          // `replace`: an object that says the name or id of one already in the scene takes its place, the same id, the
          // old parts gone.
          if (edit.replace) {
            const old = findNode(next, edit.part.id || edit.part.name)
            if (old && !old.parent && old.node.group && objectsBefore.has(old.node)) {
              walkNodes([old.node], node => { if (node.id) taken.delete(String(node.id).toLowerCase()) })
              old.list.splice(old.index, 1)
              replacedAt = old.index
              part.id = old.node.id
              notes.push(`rebuilt "${old.node.name || old.node.id}" in place`)
            }
          }
          // Separate object declarations retain their identity; use parent/to to add parts to an existing object.
        }
        if (part.appear === undefined) part.appear = Math.max(0, beat)
        // A redraw takes the old one's place (never a second set stacked on the first): a part
        // that names what it replaces (`replaces`: an id or name, or a list), and in an addition (`replace`, set by the
        // host) a part written again with the same name or id as one already there.
        // The old one goes (all of it), the new one stands where it stood in that group and keeps its id.
        if (!(Array.isArray(edit.part.parts) && !edit.part.group)) {
          const swap = redrawn(next, edit, part, nodesBefore)
          delete part.replaces
          if (swap.error) return { ok: false, error: `${where}: ${swap.error}` }
          for (const old of swap.olds) {
            walkNodes([old.node], node => { if (node.id) taken.delete(String(node.id).toLowerCase()) })
            const at = old.list.indexOf(old.node)
            if (at >= 0) old.list.splice(at, 1)
            notes.push(`"${part.name || part.id || 'a part'}" took the place of "${old.node.name || old.node.id}"`)
          }
          const same = swap.olds.find(old => old.same)
          if (same && !part.id) part.id = same.node.id
          if (swap.olds.length) swap.place = swap.olds[0]
          if (swap.place) replaced = swap.place
        }
        if (part.id && taken.has(String(part.id).toLowerCase())) return { ok: false, error: `${where}: the id "${part.id}" is already used` }
        walkNodes([part], node => { if (node.id) taken.add(String(node.id).toLowerCase()) })
        walkNodes([part], node => { for (const field of ['move', 'motion']) if (node[field]) node[field] = slid(node, node[field]) })
        assignIds([part], taken)
        let target = next.parts
        if (edit.parent != null) {
          const parent = readAs(findNode(next, edit.parent), edit.parent, notes)
          if (!parent) return { ok: false, error: `${where}: parent: ${missing(next, edit.parent)}` }
          if (parent.node.group) target = parent.node.group
          else {
            // Named the part it hangs on, not its object ("to": "wing"): it goes beside that part, on it unless it says
            // where else.
            target = parent.list
            if (part.on === undefined && part.at === undefined && part.between === undefined) part.on = parent.node.id
          }
        }
        // A redrawn part stands where the old one stood when it goes in the same group.
        let at = replacedAt ?? (replaced && replaced.list === target ? Math.min(replaced.index, target.length) : target.length)
        if (edit.before != null) {
          const wanted = String(edit.before).toLowerCase()
          at = target.findIndex(node => node.id?.toLowerCase() === wanted)
          if (at < 0) { const same = target.map((node, k) => [node, k]).filter(([node]) => node.id && slug(node.id) === slug(wanted)); if (same.length === 1) at = same[0][1] }
          if (at < 0) return { ok: false, error: `${where}: before: "${edit.before}" is not in that group` }
        }
        if (arrivalOrder) walkNodes([part], node => arrivalOrder.set(node.id, i))
        target.splice(at, 0, part)
        break
      }
      case 'remove': {
        const found = readAs(findNode(next, edit.id), edit.id, notes)
        if (!found) return { ok: false, error: `${where}: ${missing(next, edit.id)}` }
        found.list.splice(found.index, 1)
        if (!next.parts.length) return { ok: false, error: `${where}: that would leave the figure empty` }
        break
      }
      case 'change': {
        let found = readAs(findNode(next, edit.id), edit.id, notes)
        if (!found && edit.set && typeof edit.set === 'object' && !Array.isArray(edit.set)) {
          // Only named, coloured or set moving, and the builder made this part under other names (findNear): a name
          // lands on the nearest thing made; a motion or a colour only when that is the whole of it.
          const keys = Object.keys(edit.set)
          const near = keys.length && keys.every(key => LOOK_FIELDS.includes(key)) ? findNear(next, edit.id, { label: edit.set.label }) : null
          if (near && (near.whole || keys.every(key => key === 'label'))) found = readAs(near, edit.id, notes)
        }
        if (!found) return { ok: false, error: `${where}: ${missing(next, edit.id)}` }
        if (!edit.set || typeof edit.set !== 'object' || Array.isArray(edit.set)) return { ok: false, error: `${where}: needs set: { field: value, … }` }
        if (edit.glide !== undefined && Array.isArray(edit.set.at)) putThere(found, edit.set, edit.glide, notes)
        // A part sitting on another (on) given a place of its own (at) stands there now: the place written last wins.
        if (edit.set.at != null && edit.set.on === undefined && found.node.on !== undefined) { delete found.node.on; delete found.node.side; delete found.node.along }
        // A place: the part stands where it is put, and glides there from where it stood.
        if (edit.read) for (const sentence of [].concat(edit.read)) if (typeof sentence === 'string' && sentence) notes.push(sentence)
        // A new colour or pattern on a whole thing reaches its pieces (piecesToPaint); how many is told (`painted`).
        // With `only`, and on a thing these same edits brought: the group's own field alone, its pieces keep theirs.
        const thing = edit.only !== true && nodesBefore.has(found.node) && found.node.group && (edit.set.pattern != null || edit.set.color != null) ? piecesToPaint(next, found.node) : null
        for (const [key, written] of Object.entries(edit.set)) {
          let value = written
          // A colour or pattern we do not have changes nothing: what the part wears now stays.
          const unknown = value == null ? null : unknownLook(key, value)
          if (unknown) { notes.push(`left the ${key} of "${found.node.name || found.node.id}" as it was: ${unknown}`); continue }
          if (key === 'pattern' && value === null && found.node.group && edit.only !== true) walkNodes(found.node.group, inner => { delete inner.pattern })
          if (thing && value !== null && (key === 'pattern' || key === 'color')) {
            const { to, pieces, of } = thing[key]
            painted.push({ id: found.node.id, field: key, pieces, of })
            if (to) { if (to.length) paintPieces(found.node, to, key, value, { carry: edit.set.pattern === undefined }); continue }
          }
          if ((key === 'move' || key === 'motion') && value) value = slid({ ...found.node, ...(Array.isArray(edit.set.at) ? { at: edit.set.at } : {}) }, value)
          if (FIELDS_NOT_SET.has(key)) return { ok: false, error: `${where}: ${key} cannot be changed (add or remove parts instead)` }
          // The very motion a group it sits in already has would run twice (engines flying ahead of their plane): the
          // part moves with its group already, so the copy is let go.
          if (!engineNext && (key === 'move' || key === 'motion') && value && motionInGroup(next, found.node, value)) continue
          // What the part was cut with is kept under solid (schema.mjs readSolid): the new words replace the old ones.
          if (['cut', 'join', 'intersect'].includes(key) && found.node.solid) {
            const { [key]: _, ...rest } = found.node.solid
            if (key === 'join') delete rest.weld
            if (Object.keys(rest).length) found.node.solid = rest; else delete found.node.solid
          }
          if (value === null) delete found.node[key]
          // A new trip for something that went somewhere and stayed starts where it stands (assembly.mjs).
          // A strip's edge changed by what it says (droop: 30): the rest of its edge stays; null takes a field off.
          else if (edit.only !== true && key === 'edge' && value && typeof value === 'object' && !Array.isArray(value) && found.node.edge && typeof found.node.edge === 'object') {
            const merged = { ...found.node.edge, ...clone(value) }
            for (const [field, kept] of Object.entries(merged)) if (kept === null) delete merged[field]
            found.node.edge = merged
          }
          else if (edit.only !== true && key === 'move' && found.node.move) found.node[key] = clone(fromHeldEnd(found.node.move, value, Array.isArray(edit.set.at) ? edit.set.at : found.node.at))
          else found.node[key] = clone(value)
          // And the other way round: parts inside that were given this motion first now move with the group.
          if (!engineNext && (key === 'move' || key === 'motion') && value && found.node.group) {
            const same = motionKey(value)
            walkNodes(found.node.group, inner => { for (const field of ['move', 'motion']) if (inner[field] !== undefined && motionKey(inner[field]) === same) delete inner[field] })
          }
        }
        break
      }
      case 'cut': {
        if (edit.cut === null || edit.cut === false) delete next.cut
        else if (edit.cut && typeof edit.cut === 'object') next.cut = { appear: Math.max(0, beat), ...clone(edit.cut) }
        else return { ok: false, error: `${where}: needs cut: { open: "front" } or cut: null` }
        break
      }
      case 'explode': {
        if (!Number.isFinite(edit.amount) || edit.amount < 0 || edit.amount > 1) return { ok: false, error: `${where}: amount must be from 0 to 1` }
        if (edit.axis !== undefined && !['x', 'y', 'z'].includes(edit.axis)) return { ok: false, error: `${where}: axis must be x, y or z` }
        const assembly = typeof edit.id === 'string' ? findNode(next, edit.id)?.node : null
        if (edit.id !== undefined && !assembly?.group) return { ok: false, error: `${where}: id must name an assembly group` }
        if (edit.amount && assemblySections(next.parts, assembly?.id).length < 2) return { ok: false, error: `${where}: an exploded view needs two assembly components` }
        explode = { amount: edit.amount, ...(assembly ? { id: assembly.id } : {}), ...(edit.axis ? { axis: edit.axis } : {}) }
        break
      }
      case 'board': {
        if (edit.board === null || edit.board === false) delete next.board
        else if (edit.board && typeof edit.board === 'object' && !Array.isArray(edit.board)) next.board = { appear: Math.max(0, beat), ...clone(edit.board) }
        else return { ok: false, error: `${where}: needs board: { size: [width, depth], … } or board: null` }
        // The ground arriving shows the whole scene: a zoom or a framed part from before goes back to the default.
        if (next.board && next.view && (next.view.zoom !== undefined || next.view.target !== undefined)) { const { zoom, target, ...rest } = next.view; next.view = rest }
        break
      }
      case 'view': {
        const fields = ['yaw', 'pitch', 'zoom', 'target', 'turn'].filter(key => edit[key] !== undefined)
        if (!fields.length) return { ok: false, error: `${where}: a view edit needs yaw, pitch, zoom or target` }
        const view = { ...(next.view || {}) }
        for (const key of fields) {
          if (edit[key] === null) delete view[key]
          else if (key === 'target' && typeof edit.target === 'string') {
            const found = readAs(findNode(next, edit.target), edit.target, notes)
            view.target = found ? found.node.id : edit.target
          } else view[key] = clone(edit[key])
        }
        next.view = view
        break
      }
      case 'ripple': {
        const params = {}
        for (const key of ['kind', 'strength', 'speed', 'reach', 'count', 'delay']) if (edit[key] !== undefined) params[key] = clone(edit[key])
        if (edit.id != null) {
          const found = readAs(findNode(next, edit.id), edit.id, notes)
          if (!found) return { ok: false, error: `${where}: ${missing(next, edit.id)}` }
          const before = typeof found.node.ripple === 'string' ? { kind: found.node.ripple } : (found.node.ripple || {})
          found.node.ripple = { ...before, ...params, beat: Math.max(0, beat) }
        } else if (Array.isArray(edit.at) && (edit.at.length === 2 || edit.at.length === 3)) {
          // A pin where the ripple starts, standing on the ground there.
          const at = edit.at.length === 2 ? [edit.at[0], 0, edit.at[1]] : clone(edit.at)
          let name = typeof edit.name === 'string' && edit.name.trim() ? edit.name.trim().slice(0, 60) : null
          for (let n = 1; !name || taken.has(slug(name)); n++) name = `Pin ${n}`
          const part = { mark: 'pin', name, at, appear: Math.max(0, beat), ripple: { kind: 'pulse', ...params } }
          assignIds([part], taken)
          next.parts.push(part)
        } else return { ok: false, error: `${where}: needs id (the pin or part it runs out from) or at: [x, z]` }
        break
      }
      default:
        return { ok: false, error: `${where}: op must be add, remove, change, cut, explode, board, view or ripple` }
    }
  }
  const parsed = parseFigure(next, { engineNext })
  if (!parsed.ok) return { ok: false, error: `edits refused, nothing changed: ${parsed.error}` }
  // A part that was already there is never the one left out: an edit that breaks it (a radius of -1) is refused whole,
  // as the strict check says; only parts this step brought are left out when they cannot be read.
  if (parsed.mended.length) {
    const had = new Set(idList(figure).map(id => id.toLowerCase()))
    const now = new Set(idList(parsed.figure).map(id => String(id).toLowerCase()))
    const lost = idList(next).filter(id => had.has(id.toLowerCase()) && !now.has(id.toLowerCase()))
    if (lost.length) return { ok: false, error: `edits refused, nothing changed: ${checkFigure(next).error}` }
  }
  return { ok: true, figure: parsed.figure, mended: [...notes, ...(parsed.mended || [])], ...(painted.length ? { painted } : {}), ...(explode ? { explode } : {}) }
}

/**
 * Fields that say how a part is named, moves or is coloured, never its shape, size or place. Naming a part, setting it
 * moving or recolouring it is not a rebuild of it (diffFigures `reshaped`).
 */
const LOOK_FIELDS = Object.freeze(['label', 'move', 'motion', 'color', 'material', 'wear', 'finish', 'pattern', 'steps'])

/** id → { mine: a node's own fields as text (no children, no id), fields, above: what it is in }, for every node. */
function * written (figure) {
  const out = new Map()
  function * visit (list, above) {
    for (const node of list) {
      if (out.size % 32 === 0) yield
      const { group, id, ...fields } = node
      const each = { mine: JSON.stringify(fields), fields, above }
      out.set(id, each)
      if (group) yield * visit(group, each)
    }
  }
  yield * visit(figure.parts, null)
  return out
}
/** A node's text without the LOOK_FIELDS. */
function shapeText (each) {
  if (each.shape === undefined) {
    const rest = { ...each.fields }
    for (const key of LOOK_FIELDS) delete rest[key]
    each.shape = JSON.stringify(rest)
  }
  return each.shape
}
/** Whether two nodes read the same, each in turn with what it is in: a change anywhere above is a change here too. */
function alike (a, b, text) {
  for (; a && b; a = a.above, b = b.above) if (text(a) !== text(b)) return false
  return !a && !b
}

/**
 * Which ids were added, removed, changed (their own fields or an ancestor's) or kept, going from `before` to `after`;
 * `touched`: those changed in their own fields (an edit on that part itself, not only on something it sits in).
 * `reshaped`: those of `changed` whose shape, size or place changed (their own or an ancestor's); a part that was only
 * named, set moving or recoloured is changed but not reshaped, and stays as it stands on screen.
 */
export function diffFigures (before, after) {
  return runSteps(diffSteps(before, after))
}

export function * diffSteps (before, after) {
  const a = yield * written(before)
  const b = yield * written(after)
  const added = new Set()
  const removed = new Set()
  const changed = new Set()
  const kept = new Set()
  const touched = new Set()
  const reshaped = new Set()
  for (const [id, now] of b) {
    const was = a.get(id)
    if (!was) { added.add(id); continue }
    if (was.mine !== now.mine) touched.add(id)
    if (alike(was, now, each => each.mine)) { kept.add(id); continue }
    changed.add(id)
    if (!alike(was, now, shapeText)) reshaped.add(id)
  }
  for (const id of a.keys()) if (!b.has(id)) removed.add(id)
  const cutChanged = JSON.stringify(before.cut ?? null) !== JSON.stringify(after.cut ?? null)
  return { added, removed, changed, kept, touched, reshaped, cutChanged }
}
