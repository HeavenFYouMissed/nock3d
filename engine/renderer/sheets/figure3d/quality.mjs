// quality.mjs — how much is spent on a frame's light while things move. A still view is always finished in full
// (index.mjs `refine`), whatever the level. `auto` starts at the top and gives way when frames come too slowly: first
// the corner shading, parts seen in one another and how finely shadows are looked up, then how often a moving model's
// shadow is drawn again, then shadows altogether. A fine screen gives most of its extra pixels in the first two steps
// (`sharp`, see sharpness): where pictures come slowly most of the time goes there, and it shows least; so shadows
// seldom have to go. Plain arithmetic.
export const LEVELS = Object.freeze([
  { name: 'least', map: 1024, looks: [0, 0], every: 0, corners: false, near: 0, sharp: 0.5 }, // no cast shadows while it moves
  { name: 'low', map: 1024, looks: [5, 6], every: 4, corners: false, near: 0, sharp: 0.5 },
  { name: 'medium', map: 1024, looks: [7, 10], every: 2, corners: false, near: 0, sharp: 0.66 },
  { name: 'high', map: 2048, looks: [10, 18], every: 2, corners: true, near: 12, sharp: 1 }
])
export const QUALITIES = Object.freeze(['auto', ...LEVELS.map(level => level.name)])

/** Pixels drawn for each point of the page at a level: a share of what the screen has (`full`), never less than one. */
export const sharpness = (level, full) => Math.min(full, Math.max(1, full * level.sharp))

const SLOW = 1 / 21 // a frame longer than this, on average, is too slow
const QUICK = 1 / 45 // and this quick leaves room for more
const LOOK = 20 // frames looked at before a change
const PATIENCE = 8 // seconds of quick frames before trying a better level again; doubled each time it was too much

/** watch(seconds a frame took) → the level to draw with. `set(name)`: 'auto' or a level's name, held. */
export function createQuality (name = 'auto') {
  let at = LEVELS.length - 1
  let held = false
  let sum = 0; let count = 0; let quick = 0; let patience = PATIENCE; let tried = false
  const clear = () => { sum = count = 0 }
  function set (next) {
    if (!QUALITIES.includes(next)) throw new Error(`quality is one of: ${QUALITIES.join(', ')}`)
    held = next !== 'auto'
    at = held ? LEVELS.findIndex(level => level.name === next) : LEVELS.length - 1
    patience = PATIENCE; tried = false; quick = 0
    clear()
  }
  set(name)
  return {
    set,
    get level () { return LEVELS[at] },
    get name () { return held ? LEVELS[at].name : 'auto' },
    /** The frame before was not followed by this one (a rest, a rebuild): what was counted says nothing now. */
    pause: clear,
    watch (seconds) {
      if (held || !(seconds > 0)) return LEVELS[at]
      sum += Math.min(seconds, 0.5)
      if (++count < LOOK) return LEVELS[at]
      const mean = sum / count
      quick = mean < QUICK ? quick + sum : 0
      clear()
      if (mean > SLOW && at > 0) {
        at--
        if (tried) { patience *= 2; tried = false }
      } else if (quick > patience && at < LEVELS.length - 1) { at++; tried = true; quick = 0 }
      return LEVELS[at]
    }
  }
}
