// mend.mjs — mends a scene that has one small slip in it, so one wrong field never costs the rest of the step. Pure.
// parseFigure (schema.mjs) checks a scene strictly; when that refuses, it calls this to mend what has an obvious
// meaning, and the sentences it returns say every mend in plain words.
//
//   - a name or id used twice: the later one gets a number ("Bridge" → "Bridge 2");
//   - a row with no part to sit on (repeat.to a number, no on): a packed row of the part along its middle size, or the
//     single part when it has no size to space by; a repeat with neither step nor to is dropped; with both, step wins;
//   - side / along / across on a part with no on: left out, the part stays at its at;
//   - a surface written as a word, not a table: left out (the world gets its usual look);
//   - a material word we do not know: a metal's colour word (gold, copper) becomes metal in that colour, another colour
//     word becomes paint in it, and a word that is no colour either is left out (the part gets the default).
//
// What cannot be mended is left to the caller (schema.mjs), which takes out only the one part the sentence names.

import { edgeSideWord, EDGE_SIDES } from './edge.mjs'

const isNode = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const AXES = ['x', 'y', 'z']
const CLEAR_WORDS = new Set(['clear', 'crystal', 'transparent', 'acrylic', 'perspex', 'plexiglass', 'plexiglas', 'lucite', 'lens', 'see-through', 'translucent'])
const METAL_COLOURS = new Set(['gold', 'copper', 'brass', 'bronze', 'silver', 'steel', 'chrome'])
const DEPTH = 64
const NAME_MAX = 60
const ID_MAX = 48

/**
 * A name over `max` characters, cut at the last comma or space before the limit; never empty. A name that is too long is
 * a slip of writing, not a reason to leave the part out.
 */
export function shortenName (name, max = NAME_MAX) {
  const text = String(name).trim()
  if (text.length <= max) return text
  const head = text.slice(0, max)
  const at = Math.max(head.lastIndexOf(', '), head.lastIndexOf(' '))
  const cut = (at >= Math.floor(max / 2) ? head.slice(0, at) : head).replace(/[\s,;:.-]+$/, '')
  return cut || head.trim()
}
const slugOf = text => String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'region'

/** Both child lists a node can hold: group for parts and groups, parts for an object written in objects: [ … ]. */
const childLists = node => [node.group, node.parts].filter(Array.isArray)

/** The next free "<base> <n>" (n from 2) that is not in `taken` (lower case); `join` is the text between. */
function numbered (base, taken, join, max) {
  for (let n = 2; ; n++) {
    const tail = `${join}${n}`
    const text = `${base.length + tail.length > max ? base.slice(0, max - tail.length) : base}${tail}`
    if (!taken.has(text.toLowerCase())) return text
  }
}

/** The names and ids a scene's board makes for itself (a part may not take them). */
function boardNames (board) {
  const names = new Set()
  const ids = new Set()
  if (!isNode(board)) return { names, ids }
  names.add('board')
  ids.add('board')
  for (const region of Array.isArray(board.regions) ? board.regions : []) {
    if (!isNode(region)) continue
    if (typeof region.name === 'string') names.add(region.name.trim().toLowerCase())
    ids.add(String(region.id || `board-${slugOf(region.name)}`).toLowerCase())
  }
  const terrain = board.terrain
  if (isNode(terrain)) {
    if (Number.isFinite(terrain.water)) { names.add('sea'); ids.add('board-sea') }
    for (const [key, kind] of [['lakes', 'lake'], ['rivers', 'river']]) {
      ;(Array.isArray(terrain[key]) ? terrain[key] : []).forEach((_, k) => { names.add(`${kind} ${k + 1}`); ids.add(`board-${kind}-${k + 1}`) })
    }
  }
  return { names, ids }
}

/**
 * A water tint written as a colour name ("blue") becomes its hex; one that is no colour is dropped (the water keeps its
 * usual tint). Works on `holder.tint` in place. → a plain sentence or null (nothing to mend).
 */
export function mendTint (holder, label, colorHex) {
  if (!isNode(holder) || holder.tint === undefined || (typeof holder.tint === 'string' && /^#[\da-f]{6}$/i.test(holder.tint))) return null
  const hex = typeof holder.tint === 'string' ? colorHex(holder.tint) : null
  const written = typeof holder.tint === 'string' ? `"${holder.tint}"` : 'that'
  if (hex) { holder.tint = hex; return `${label}: the tint ${written} is a colour name; used its hex ${hex}` }
  delete holder.tint
  return `${label}: ${written} is not a colour for the tint; left it out, so the water has its usual tint`
}

/**
 * Mends a copy of `input` (a scene as written: parts and groups under parts / group, objects under objects[].parts).
 * `colorHex` and `resolveMaterial` are schema.mjs's own readers of a colour and a material word.
 * → { input: the mended copy, mended: [plain sentences] }
 */
export function mendFigure (input, { colorHex, resolveMaterial }) {
  const work = structuredClone(input)
  const mended = []
  const reserved = boardNames(work.board)
  const names = new Set(reserved.names) // every name in the scene, lower case (so a number never lands on another)
  const ids = new Set(reserved.ids)
  const each = (list, visit, depth = 0) => {
    if (!Array.isArray(list) || depth > DEPTH) return
    for (const node of list) {
      if (!isNode(node)) continue
      visit(node)
      for (const children of childLists(node)) each(children, visit, depth + 1)
    }
  }
  const scenes = [work.parts, work.objects]
  for (const list of scenes) each(list, node => {
    if (node.board === true) return // made afresh from the board each time
    if (typeof node.name === 'string') names.add(node.name.trim().toLowerCase())
    if (typeof node.id === 'string') ids.add(node.id.toLowerCase())
  })

  const seenNames = new Set(reserved.names)
  const seenIds = new Set(reserved.ids)
  const who = node => `"${typeof node.name === 'string' && node.name.trim() ? node.name.trim() : typeof node.id === 'string' && node.id ? node.id : 'a part'}"`

  // A strip along an edge (edge.mjs): `on` for `of`, a side as a word (trailing, leading, rear, aft …), a side written alone, from > to.
  const mendEdge = node => {
    if (node.edge === undefined) return
    if (typeof node.edge === 'string') {
      const side = edgeSideWord(node.edge)
      if (!side) return
      node.edge = { side }
      mended.push(`${who(node)}: read edge "${side}" as the side of the part it sits on`)
    }
    const edge = node.edge
    if (!isNode(edge)) return
    if (edge.of === undefined && edge.on !== undefined) { edge.of = edge.on; delete edge.on; mended.push(`${who(node)}: read "on" in its edge as "of" (the part whose edge it follows)`) }
    if (edge.of === undefined && typeof node.on === 'string' && node.on.trim()) { edge.of = node.on; delete node.on; mended.push(`${who(node)}: read its "on" as the part whose edge it follows (edge.of)`) }
    else if (edge.of !== undefined && node.on !== undefined && node.on === edge.of) delete node.on
    if (edge.side === undefined && edge.edge !== undefined) { edge.side = edge.edge; delete edge.edge }
    if (typeof edge.side === 'string' && !EDGE_SIDES.includes(edge.side)) {
      const side = edgeSideWord(edge.side)
      if (side) { mended.push(`${who(node)}: read edge side "${edge.side}" as "${side}"`); edge.side = side }
    }
    if (typeof edge.from === 'number' && typeof edge.to === 'number' && edge.from > edge.to) {
      [edge.from, edge.to] = [edge.to, edge.from]
      mended.push(`${who(node)}: its edge had from larger than to; swapped them`)
    }
  }

  const mendMaterial = (holder, label) => {
    if (holder.material === undefined) return
    if (typeof holder.material === 'string' && resolveMaterial(holder.material) !== null) return
    const word = typeof holder.material === 'string' ? holder.material.trim().toLowerCase() : ''
    if (word && colorHex(word) !== null) {
      if (METAL_COLOURS.has(word)) {
        holder.material = 'metal'
        const colourToo = holder.color === undefined
        if (colourToo) holder.color = word
        mended.push(`${label}: "${word}" is a colour, not a material; made it metal${colourToo ? ` in ${word}` : ''}`)
      } else {
        holder.material = `paint:${word}`
        mended.push(`${label}: "${word}" is a colour, not a material; made it paint:${word}`)
      }
    } else {
      // A material written as a phrase ("clear
      // glass", "frosted glass", "brushed steel") takes the material one of its words names; clear things with no
      // material word ("crystal", "acrylic", "transparent") are glass. Only then is it left out.
      const words = word.split(/[^a-z]+/).filter(Boolean)
      // A clear word wins over the thing it is made of ("clear plastic" is a see-through dome, not a white one).
      const clear = words.some(w => CLEAR_WORDS.has(w)) && resolveMaterial('glass') !== null ? 'glass' : null
      const named = clear ? null : [...words].reverse().find(w => resolveMaterial(w) !== null)
      if (named || clear) {
        holder.material = named || clear
        mended.push(`${label}: "${word}" read as ${holder.material}`)
        return
      }
      const written = typeof holder.material === 'string' ? `"${holder.material.trim()}" ` : ''
      delete holder.material
      mended.push(`${label}: ${written}is not a material we know; left it out, so the part has the usual one`)
    }
  }

  if (isNode(work.board)) {
    mendMaterial(work.board, '"Board"')
    for (const region of Array.isArray(work.board.regions) ? work.board.regions : []) if (isNode(region)) mendMaterial(region, who(region))
  }

  for (const list of scenes) each(list, node => {
    if (node.board === true) return
    // No name: a shape or an object is given one from what it is and a number free in the scene. (A group, a kit, a
    // mark, a stream or an effect is named by its own rules, and is left alone.)
    const unnamed = typeof node.name !== 'string' || !node.name.trim()
    const isObject = Array.isArray(work.objects) && work.objects.includes(node)
    const plain = node.shape !== undefined && !node.kit && !node.mark && !node.stream && !node.effect && !node.basin && !node.waterfall && node.part === undefined
    if (unnamed && (isObject || plain)) {
      const word = isObject ? 'Object' : typeof node.shape === 'string' && /^[a-z]+$/i.test(node.shape) ? node.shape[0].toUpperCase() + node.shape.slice(1).toLowerCase() : 'Part'
      let n = 1
      while (names.has(`${word} ${n}`.toLowerCase())) n++
      node.name = `${word} ${n}`
      names.add(node.name.toLowerCase())
      mended.push(`gave an unnamed ${isObject ? 'object' : word === 'Part' ? 'part' : word.toLowerCase()} the name "${node.name}"`)
    }
    // A name over the limit is cut, not the part left out; an id too long is cut the same way (and kept to its letters).
    if (typeof node.name === 'string' && node.name.trim().length > NAME_MAX) {
      const was = node.name.trim().length
      node.name = shortenName(node.name)
      mended.push(`${node.name}: its name ran to ${was} characters; cut to the first ${node.name.length}`)
    }
    if (typeof node.id === 'string' && node.id.length > ID_MAX) {
      const was = node.id.length
      node.id = shortenName(node.id.replace(/[^A-Za-z0-9_-]+/g, '-'), ID_MAX).replace(/^[^A-Za-z0-9]+/, '') || node.id.slice(0, ID_MAX)
      mended.push(`${who(node)}: its id ran to ${was} characters; cut to the first ${node.id.length}`)
    }
    // A name or id used twice: the later one is numbered.
    if (typeof node.id === 'string' && node.id) {
      const key = node.id.toLowerCase()
      if (seenIds.has(key)) {
        const next = numbered(node.id, ids, '-', NAME_MAX)
        mended.push(`${who(node)}: the id "${node.id}" was used twice; named the second "${next}"`)
        node.id = next
        ids.add(next.toLowerCase())
      }
      seenIds.add(node.id.toLowerCase())
    }
    if (typeof node.name === 'string' && node.name.trim()) {
      const key = node.name.trim().toLowerCase()
      if (seenNames.has(key)) {
        const next = numbered(node.name.trim(), names, ' ', NAME_MAX)
        mended.push(`named the second "${node.name.trim()}" "${next}"`)
        node.name = next
        names.add(next.toLowerCase())
      }
      seenNames.add(node.name.trim().toLowerCase())
    }
    mendMaterial(node, who(node))
    // A planet's or a cloud layer's `surface` is a table ({ ocean, land, ice, water, cover, seed }). Written as a word
    // ("earth", "continents"), it is left out so the world gets its usual look instead
    // of the whole sphere being dropped for it.
    if (node.surface !== undefined && !isNode(node.surface)) {
      const written = typeof node.surface === 'string' ? `"${node.surface.trim()}" ` : ''
      delete node.surface
      mended.push(`${who(node)}: surface ${written}is not a { ocean, land, … } table; left it out, so the world has its usual look`)
    }
    for (const key of ['basin', 'waterfall']) { const said = mendTint(node[key], who(node), colorHex); if (said) mended.push(said) }
    mendEdge(node)
    if (node.effect) return // an effect is checked by its own rules
    // Rows.
    const row = node.repeat
    if (isNode(row)) {
      if (row.step !== undefined && row.to !== undefined) {
        delete row.to
        mended.push(`${who(node)}: its row gave both step and to; kept step`)
      } else if (row.step === undefined && row.to === undefined) {
        delete node.repeat
        mended.push(`${who(node)}: its row gave neither step nor to, so only one is drawn`)
      } else if (typeof row.to === 'number' && node.on === undefined) {
        const size = Array.isArray(node.size) && node.size.length === 3 && node.size.every(n => typeof n === 'number' && Number.isFinite(n) && n > 0) ? node.size : null
        if (!size) {
          delete node.repeat
          mended.push(`${who(node)}: its row had no part to sit on (on) and no three-number size to space it by, so only one is drawn`)
        } else {
          const middle = [...size].sort((a, b) => a - b)[1]
          const axis = size.indexOf(middle) // the middle-sized dimension (a tie takes the earlier axis)
          const at = Array.isArray(node.at) && typeof node.at[axis] === 'number' ? node.at[axis] : 0
          const step = [0, 0, 0]
          step[axis] = (at > 0 ? -1 : 1) * size[axis]
          delete row.to
          row.step = step
          mended.push(`${who(node)}: its row had no part to sit on (on); laid it as a packed row along ${AXES[axis]}, one part's width apart, towards the middle`)
        }
      }
    }
    // Where on a part, with no part to sit on.
    if (node.on === undefined) {
      const gone = ['side', 'along', 'across'].filter(key => node[key] !== undefined)
      for (const key of gone) delete node[key]
      if (gone.length) mended.push(`${who(node)}: ${gone.join(', ')} go with on (the part it sits on), which it has not; left ${gone.length > 1 ? 'them' : 'it'} out and kept the part at its at`)
    }
  })
  return { input: work, mended }
}

/**
 * Where a refusal sentence's path points: the deepest part, group or object it names, found in `input` (the scene as
 * written). → { list, index, node, path, below (the field tokens under it), field, rest } (field: the field path below the node, rest: what the sentence says of it) or null.
 */
export function nodeNamedBy (input, sentence) {
  const head = /^figure((?:\.[A-Za-z_]\w*|\[\d+\])*)(?::|$)/.exec(String(sentence))
  if (!head) return null
  const tokens = [...head[1].matchAll(/\.([A-Za-z_]\w*)|\[(\d+)\]/g)].map(m => m[2] !== undefined ? Number(m[2]) : m[1])
  let at = input
  let found = null
  let used = 0
  for (let i = 0; i + 1 < tokens.length; i += 2) {
    const key = tokens[i]
    const index = tokens[i + 1]
    // An object already made into a group (the stage's edits do it) keeps its children under group, though a sentence
    // names them as the object's parts.
    const holds = isNode(at) && ['parts', 'group', 'objects'].includes(key) ? (Array.isArray(at[key]) ? at[key] : key === 'parts' && at.object && Array.isArray(at.group) ? at.group : null) : null
    if (typeof index !== 'number' || !holds || !isNode(holds[index])) break
    found = { list: holds, index, node: holds[index] }
    at = holds[index]
    used = i + 2
  }
  if (!found) return null
  const after = tokens.slice(used).map(token => typeof token === 'number' ? `[${token}]` : `.${token}`).join('')
  const rest = String(sentence).slice(String(sentence).indexOf(':') + 1).trim()
  const path = tokens.slice(0, used).reduce((text, token) => typeof token === 'number' ? `${text}[${token}]` : `${text}.${token}`, 'figure')
  return { ...found, path, below: tokens.slice(used), field: after.replace(/^\./, ''), rest }
}
