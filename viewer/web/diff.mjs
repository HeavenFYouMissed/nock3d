// What changed between two saves of a model, as the engine's own edits (engine edit.mjs: add, change, remove), so only
// those parts are touched on screen.
//
//   const first = nameParts(model)                    a copy of the model with an id on every part and group
//   const { model, edits, whole } = changes(first, saved)
//                                                     the new save with the ids of the parts it kept, and the edits that
//                                                     lead there; whole: true when it must be drawn afresh instead
//
// A saved file rarely says which part is which. A part is taken to be the one it was when it is the same in every
// field; then by its id; then by its name; then, for what is left in the same group, by its kind and shape.
// Names that a script only counted up ("item 41") say nothing: a part put in before them renames them all.

const TOP = new Set(['parts', 'title', 'view', 'cut'])
const counted = name => typeof name === 'string' && /^\D*[\s_-]?\d+$/.test(name)
const slug = text => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)

/** A node's whole content as text, without its id and a counted name. Read once a node. */
function reader () {
  const read = new Map()
  const content = node => {
    if (read.has(node)) return read.get(node)
    const keys = Object.keys(node).filter(key => key !== 'id' && key !== 'group' && !(key === 'name' && counted(node.name))).sort()
    const text = JSON.stringify(keys.map(key => [key, node[key]])) + (Array.isArray(node.group) ? `{${node.group.map(content).join()}}` : '')
    read.set(node, text)
    return text
  }
  return content
}

function walk (list, visit) { for (const node of list || []) { visit(node); if (Array.isArray(node.group)) walk(node.group, visit) } }

function giver (taken) {
  return node => {
    if (node.id) return
    const base = slug(node.name) || (node.group ? 'group' : slug(node.shape || node.kit) || 'part')
    let id = base
    for (let n = 2; taken.has(id.toLowerCase()); n++) id = `${base}-${n}`
    taken.add(id.toLowerCase())
    node.id = id
  }
}

export function nameParts (model) {
  const copy = structuredClone(model)
  const taken = new Set()
  walk(copy.parts, node => { if (node.id) taken.add(String(node.id).toLowerCase()) })
  walk(copy.parts, giver(taken))
  return copy
}

const kind = node => node.group ? 'group' : `${node.kit || ''}/${node.shape || ''}`

/** Pairs the nodes of one group's old and new lists: Map(new → old). */
function pair (before, after, content) {
  const pairs = new Map()
  const left = new Set(before)
  const take = (key, only = () => true) => {
    const waiting = new Map()
    for (const node of left) { const k = only(node) ? key(node) : null; if (k) waiting.has(k) ? waiting.get(k).push(node) : waiting.set(k, [node]) }
    for (const node of after) {
      if (pairs.has(node) || !only(node)) continue
      const k = key(node)
      const old = k && waiting.get(k)?.shift()
      if (old) { pairs.set(node, old); left.delete(old) }
    }
  }
  const written = new Set(after.map(node => node.id).filter(Boolean)) // an id somebody wrote down belongs to that part alone
  const free = node => !node.id || !written.has(node.id)
  take(node => node.id && written.has(node.id) ? String(node.id) : null)
  take(node => content(node), free)
  take(node => node.name && !counted(node.name) ? `${node.name}|${kind(node)}` : null, free)
  // A counted name is a name after all ("Left driver 2") when the group still counts as far as it did.
  const series = list => { const sizes = new Map(); for (const node of list) if (counted(node.name)) { const row = node.name.replace(/\d+$/, ''); sizes.set(row, (sizes.get(row) || 0) + 1) } return sizes }
  const [was, is] = [series(before), series(after)]
  const steady = node => counted(node.name) && was.get(node.name.replace(/\d+$/, '')) === is.get(node.name.replace(/\d+$/, ''))
  take(node => `${node.name}|${kind(node)}`, node => free(node) && steady(node))
  // The rest by kind, in the order they stand, when most of what they say agrees.
  for (const node of after) {
    if (pairs.has(node) || !free(node) || (node.name && !counted(node.name))) continue
    for (const old of left) {
      if (!free(old) || kind(old) !== kind(node) || (old.name && !counted(old.name))) continue
      const keys = [...new Set([...Object.keys(old), ...Object.keys(node)])].filter(key => !['id', 'name', 'group'].includes(key))
      const agree = keys.filter(key => same(old[key], node[key])).length
      const inside = node.group ? node.group.filter(child => old.group.some(was => content(was) === content(child))).length / Math.max(node.group.length, old.group.length, 1) : 0
      if (keys.length && agree / keys.length >= 0.5 && (!node.group || inside >= 0.3)) { pairs.set(node, old); left.delete(old); break }
    }
  }
  return { pairs, gone: [...left] }
}

const MUCH = 100 // pieces
export function changes (before, saved) {
  const model = structuredClone(saved)
  const plain = Array.isArray(before.parts) && Array.isArray(model.parts) && !before.objects && !model.objects
  const others = [...new Set([...Object.keys(before), ...Object.keys(model)])].filter(key => !TOP.has(key))
  if (!plain || others.some(key => !same(before[key], model[key]))) return { model: nameParts(model), edits: [], whole: true }

  const content = reader()
  const adds = []
  const sets = []
  const removes = []
  const taken = new Set()
  for (const each of [before, model]) walk(each.parts, node => { if (node.id) taken.add(String(node.id).toLowerCase()) })
  const giveId = giver(taken)

  const level = (old, now, parent) => {
    const { pairs, gone } = pair(old, now, content)
    for (const node of gone) removes.push({ op: 'remove', id: node.id })
    for (const node of now) {
      const was = pairs.get(node)
      if (!was) { adds.push({ parent, node }); continue }
      if (content(was) === content(node)) { keepIds(was, node); continue }
      node.id = was.id
      if (node.group && was.group.length + node.group.length > MUCH && !pair(was.group, node.group, content).pairs.size) { // nothing in it stayed: the group for the group, in one edit that holds or does not
        adds.push({ parent, node, replaces: was.id })
        continue
      }
      const set = {}
      for (const key of new Set([...Object.keys(was), ...Object.keys(node)])) {
        if (key === 'id' || key === 'group' || same(was[key], node[key])) continue
        if (key === 'name' && counted(was.name) && counted(node.name)) continue
        set[key] = node[key] ?? null
      }
      if (set.at && node.on !== undefined) set.on = node.on // the engine takes a new place alone as leaving what it sat on
      if (Object.keys(set).length) sets.push({ op: 'change', id: node.id, set, only: true })
      if (node.group) level(was.group, node.group, node.id)
    }
  }
  const keepIds = (was, node) => { node.id = was.id; node.group?.forEach((child, n) => keepIds(was.group[n], child)) }
  level(before.parts, model.parts, null)
  walk(model.parts, giveId)
  const added = adds.map(({ parent, node, replaces }) => ({ op: 'add', part: { ...structuredClone(node), ...(replaces ? { replaces } : {}) }, ...(parent ? { parent } : {}) }))
  // Gone first, so their ids and room are free, unless that would leave nothing standing in between.
  const empties = removes.filter(edit => before.parts.some(node => node.id === edit.id)).length === before.parts.length
  const edits = empties ? [...added, ...removes, ...sets] : [...removes, ...added, ...sets]
  if (!same(before.cut, model.cut)) edits.push({ op: 'cut', cut: model.cut ?? null })
  return { model, edits, whole: false }
}

const FLIES = 6 // pieces' time: a group that flies in all at once
/** How many pieces an edit list brings (each shape, not its groups). */
export function broughtPieces (edits) {
  let count = 0
  for (const edit of edits) if (edit.op === 'add') (function each (node) { if (node.move?.arrives) count += FLIES; else if (node.group || node.parts) (node.group || node.parts).forEach(each); else count++ })(edit.part)
  return count
}

const MANY = 400 // pieces that take seconds to make
const AT_ONCE = 120
/**
 * A model of many pieces as a few growing ones, in the order its parts are written, the last the whole: the first is on
 * the screen soon, and the rest joins it a stage at a time, each as big as all before it (every stage goes over the whole
 * figure once more: many small ones took a village five times as long). A small one is given back as it is.
 */
export function portions (model) {
  const count = part => broughtPieces([{ op: 'add', part }]), parts = model.parts || []
  if (model.objects || model.cut || parts.reduce((sum, part) => sum + count(part), 0) < MANY) return [model]
  const out = []
  let pieces = 0, before = 0
  parts.forEach((part, n) => {
    const own = count(part)
    // The ground and what stands about first, if the thing after it is a big one: somewhere to be while that is made.
    if (!out.length && pieces && own >= AT_ONCE) { before = pieces; pieces = 0; out.push({ ...model, parts: parts.slice(0, n) }) }
    pieces += own
    if (pieces < Math.max(AT_ONCE, before) && n < parts.length - 1) return
    before += pieces; pieces = 0
    out.push(n === parts.length - 1 ? model : { ...model, parts: parts.slice(0, n + 1) })
  })
  return out
}
