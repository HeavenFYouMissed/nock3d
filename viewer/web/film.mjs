// The build as a film. Out of the saves of a model it makes one model that holds every piece there ever was, and says
// when each came and went; the page then only shows and hides pieces, so any moment is there at once.
//
//   const film = makeFilm(saves)      the saves' models, oldest first (one is enough: then it is piece by piece)
//   film.model                        everything, an id on every part; film.same: just the last save, nothing ever left
//   film.steps                        [{ from, to }] seconds, one a save
//   film.pieces                       Map(id → { born, died, fresh }) seconds; fresh: a new piece, not a changed one
import { changes, nameParts } from './diff.mjs'

export const LENGTH = 20 // seconds, whatever the number of saves
const HOLD = 0.8 // the finished model stands at the end

const inside = node => node.group || node.parts
const own = node => { const { group, parts, ...rest } = node; return JSON.stringify(rest) }
const leaves = (node, visit) => { const list = inside(node); if (list) for (const child of list) leaves(child, visit); else visit(node) }

export function makeFilm (saves, { length = LENGTH, most = Infinity } = {}) {
  const pieces = new Map() // id in the film → { step, gone (step), fresh, place }
  const film = { ...nameParts(saves[0]), parts: [] }
  let before = null
  let serial = 0
  const known = new Set()
  const taken = new Set()

  /** A node as it goes into the film, with an id of its own when an older one of it is still there. */
  function enter (node, step, was) {
    let id = node.id
    while (taken.has(id)) id = `${node.id}~${++serial}`
    taken.add(id)
    const { group, parts, ...rest } = node
    const made = { ...rest, id }
    const entry = { made, as: node.id, own: own(node), alive: true, kids: null }
    const list = group || parts
    if (list) {
      entry.kids = list.map(child => enter(child, step, was))
      made[group ? 'group' : 'parts'] = entry.kids.map(kid => kid.made)
    } else pieces.set(id, { step, gone: null, fresh: !known.has(node.id), place: pieces.size })
    return entry
  }
  const leave = (entry, step) => { entry.alive = false; if (entry.kids) for (const kid of entry.kids) { if (kid.alive) leave(kid, step) } else pieces.get(entry.made.id).gone = step }
  /** One group's list, or the model's own, brought to the next save. */
  function level (entries, list, step, home) {
    const left = new Map(entries.filter(entry => entry.alive).map(entry => [entry.as, entry]))
    for (const node of list) {
      const entry = left.get(node.id)
      left.delete(node.id)
      if (entry && entry.own === own(node) && Boolean(entry.kids) === Boolean(inside(node))) {
        if (entry.kids) level(entry.kids, inside(node), step, inside(entry.made))
        continue
      }
      if (entry) leave(entry, step)
      const next = enter(node, step)
      entries.push(next); home.push(next.made)
    }
    for (const entry of left.values()) leave(entry, step)
  }

  const top = []
  for (const [step, save] of saves.entries()) {
    const now = before ? changes(before, save).model : nameParts(save)
    level(top, now.parts || [], step, film.parts)
    for (const node of now.parts || []) leaves(node, leaf => known.add(leaf.id))
    before = now
    if (pieces.size > most) return null
  }
  const same = ![...pieces.values()].some(piece => piece.gone !== null)
  const { parts, ...head } = before

  // Each save gets time by how much it brought, though never in full measure: forty small ones are not lost behind a big one.
  const brought = saves.map((_, step) => [...pieces.values()].filter(piece => piece.step === step).sort((a, b) => a.place - b.place))
  const weights = brought.map(list => 1 + Math.sqrt(list.length))
  const whole = weights.reduce((sum, weight) => sum + weight, 0)
  const steps = []
  let at = 0
  for (const [step, list] of brought.entries()) {
    const long = (length - HOLD) * weights[step] / whole
    steps.push({ from: at, to: at + long })
    // In the order they are written; what took the place of an older piece comes all at once, as the older goes.
    const fresh = list.filter(piece => piece.fresh)
    for (const piece of list) piece.born = piece.fresh ? at + long * 0.9 * fresh.indexOf(piece) / fresh.length : at
    at += long
  }
  for (const piece of pieces.values()) piece.died = piece.gone === null ? Infinity : steps[piece.gone].from
  return { model: same ? before : { ...head, parts: film.parts }, same, steps, pieces, length }
}

/**
 * How long a picture stands for, in seconds: as long as it took, also where all of them come slowly, so that what runs by
 * the clock is over when it should be. One alone that took long (the page lay hidden, something else held the computer up)
 * is not made up for. `late`: what the one before took; `most`: never more than this.
 */
export const steady = (passed, late, most) => Math.min(passed, Math.max(0.1, late), most)
/** The film's next moment, `dt` seconds on: slow pictures are fewer, not a longer film, but every save is seen in one. */
export function onward ({ steps, length }, time, dt) {
  const to = Math.min(length, time + dt), after = steps[steps.findLastIndex(({ from }) => time >= from - 1e-6) + 2]
  return after && to >= after.from ? after.from - 1e-3 : to
}

/** How far a piece has come at a moment, 0 to 1. */
export function grown (piece, time, pop = 0.35) {
  if (time < piece.born || time >= piece.died) return 0
  if (!piece.fresh || pop <= 0) return 1
  const k = Math.min(1, (time - piece.born) / pop)
  return 1 - (1 - k) ** 3
}
