// pattern-kinds.mjs — a second colour on one part: the patterns a part may wear and how a
// written one is read. Pure (no three.js, no DOM), so a figure can be checked with it anywhere; patterns.mjs draws
// them. A pattern is paint, never geometry: it adds no part, no vertex and no file.
//
//   pattern: 'camo'                      the pattern with its own second colour and a size that suits the part
//   pattern: 'stripes:white'             … with the second colour named (as paint:<colour> names a material's)
//   pattern: { kind, color, size, amount, axis }
//     color   the second colour: the other stripe, the mortar, the veins, the lit windows, what shows through the wear
//     size    one repeat in the figure's units: a stripe and its gap, one check, one brick's length, one window's bay
//     amount  0 to 1, how much of the second colour there is (0.5 as usual): thicker stripes, more lit windows, more wear
//     axis    stripes only: the way they follow one another, in the part's own frame (its longest side when left out)

/**
 * Every pattern: its second colour when none is written, how many repeats its object's longest side carries, and the
 * finish of a part that wears it and names no material (none: the part's usual one, kinds.mjs).
 */
export const PATTERNS = Object.freeze({
  stripes: { color: '#e6e2da', across: 7 },
  checker: { color: '#1d1e21', across: 8 },
  camo: { color: '#3f4a2a', across: 4.5, finish: 'matte' },
  brick: { color: '#b9b2a6', across: 9, finish: 'ground' },
  marble: { color: '#4a4d55', across: 2, finish: 'ceramic' },
  windows: { color: '#ffcf87', across: 8, finish: 'satin' },
  worn: { color: '#b4b9c0', across: 45 }
})
export const PATTERN_NAMES = Object.freeze(Object.keys(PATTERNS))

const ALIASES = Object.freeze({
  stripe: 'stripes', striped: 'stripes', bands: 'stripes', banded: 'stripes', zebra: 'stripes',
  check: 'checker', checks: 'checker', checkered: 'checker', chequered: 'checker', checkerboard: 'checker', chessboard: 'checker',
  camouflage: 'camo', bricks: 'brick', brickwork: 'brick', masonry: 'brick', marbled: 'marble', veins: 'marble',
  'lit-windows': 'windows', window: 'windows', 'worn-edges': 'worn', wear: 'worn', weathered: 'worn', scratched: 'worn', chipped: 'worn'
})

/** A pattern's word as written (any case, spaces or dashes) → one of PATTERN_NAMES, or null. */
export function patternKind (word) {
  if (typeof word !== 'string') return null
  const text = word.trim().toLowerCase().replace(/[\s_]+/g, '-')
  const name = ALIASES[text] || text
  return Object.hasOwn(PATTERNS, name) ? name : null
}

/**
 * A pattern as written → { kind, color?, size?, amount?, axis? } with the colour as '#rrggbb', or null when it is not
 * one of ours. `colorHex` is schema.mjs's reader of a colour word.
 */
export function readPattern (value, colorHex) {
  if (typeof value === 'string') {
    const cut = value.indexOf(':')
    const kind = patternKind(cut < 0 ? value : value.slice(0, cut))
    if (!kind) return null
    if (cut < 0) return { kind }
    const color = colorHex(value.slice(cut + 1))
    return color ? { kind, color } : null
  }
  if (!value || typeof value !== 'object') return null
  const kind = patternKind(value.kind)
  if (!kind) return null
  const color = value.color === undefined ? undefined : colorHex(value.color)
  if (color === null) return null
  return {
    kind,
    ...(color ? { color } : {}),
    ...(value.size > 0 ? { size: value.size } : {}),
    ...(Number.isFinite(value.amount) ? { amount: Math.min(1, Math.max(0, value.amount)) } : {}),
    ...(['x', 'y', 'z'].includes(value.axis) ? { axis: value.axis } : {})
  }
}
