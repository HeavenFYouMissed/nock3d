// tuning.mjs — the stage's look numbers, live.
//
// The table (ids, ranges, defaults) is shared/sheets/stage-tuning.mjs. Here are the
// current values: `tuning.<id>` is read by the code that draws (index.mjs, motion.mjs, build.mjs, blueprint.mjs,
// studio.mjs, contact-lighting.mjs ...). One set for the page: there is one stage in a window. A change goes through
// `setTuning`, which checks it and tells every listener which ids moved, so a mounted figure can update at once.
import { changedFromDefaults, cleanTuning, defaults as tableDefaults } from '../../../shared/sheets/stage-tuning.mjs'
import { tell } from './tell.mjs'

/** The live values; every id is always a number. */
export const tuning = tableDefaults()

const listeners = new Set()

export const tuningDefaults = () => tableDefaults()
export const tuningValues = () => ({ ...tuning })

/**
 * Applies `input` (checked: unknown ids dropped, numbers kept in range). Returns the ids that changed. With
 * `{ quiet: true }` the listeners are not told (loading what was remembered before anything is on screen).
 */
export function setTuning (input, { quiet = false } = {}) {
  const clean = cleanTuning(input)
  const changed = []
  for (const [id, value] of Object.entries(clean)) {
    if (tuning[id] === value) continue
    tuning[id] = value
    changed.push(id)
  }
  if (changed.length && !quiet) for (const listener of [...listeners]) tell(listener, changed)
  return changed
}

/** Calls `listener(changedIds)` after each change; returns the way to stop. */
export function onTuning (listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Only the values that differ from the defaults. */
export const tuningChanges = () => changedFromDefaults(tuning)
