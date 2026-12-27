// schema.mjs — what a 3D figure in a sheet may say, checked before anything is drawn. No page is needed,
// so an agent's figure can be checked with `parseFigure` and answered in plain words before anything is drawn, and
// its instructions can be generated from VOCABULARY (the shapes, motions, materials and colours this module really
// draws).
//
// A figure is declarative. The agent never sends code, only parts:
//   { name, shape, <the shape's sizes>, at, turn, scale, material, color, inside, label, appear, cut,
//     mirror, repeat, around, between, link, move, flat }
// and groups `{ name?, group: [ … ], … }` whose transform, appear, material, color, inside and cut pass to their
// children, and whose `move` moves everything inside together.
// A scene of several things is `objects: [{ name, parts: [ … ], at?, main?, attach? }, …]`: each object is laid out by
// its box so objects never sit inside one another unless one is attached to another (`attach: { to, at, contact }`,
// contact touches, sits-on or wraps), and things that travel are kept out of the solid ones. parseFigure turns every
// object into a top-level group marked `object` (so edits, beats and the build see one tree); the layout itself is
// worked out by the build and never written into the spec.
// A crowd is a kit (kits.mjs: person, boat, plane, tank, house, tree, cloud, puff): `{ kit: 'person', count: 30,
// area: [8, 3], formation, move }` becomes a group of plain parts spread over the area, each part drawn once for all
// its copies. A scene can stand on a board (`board: { size: [w, d], regions: [{ name, from, to, color }] }`): a flat
// slab with flat tiles of ground on it (sea, sand, grass), made into plain parts too. normalizeFigure does all three
// (objects, kits, board) every time a figure is read, so it is the one form every reader sees.
// Space (AXES, one rule for the schema, settle.mjs and the guide): front +x (the way a thing points; to the right in
// the opening view), up +y, a thing's right side +z (toward the viewer at yaw 0); back -x, down -y, left -z. Units are
// free (the camera frames the whole figure). `turn` is
// degrees about x, then y, then z. `appear` is the 0-based beat on which the part is built (the sheet's `beats[]`).
// Unknown keys are dropped (zod's default; words.mjs names them); a bad figure is refused with one plain sentence naming the field.
import { FLICKERS } from './flicker.mjs'
import { direct } from '../../../../helpers/acting.mjs'
import { meshProblem } from './mesh-data.mjs'
import { fillDefaults } from './defaults.mjs'
import { ASSEMBLY_WAYS, assemblyFault } from './assembly-ways.mjs'
import { SETTING_NAMES } from './settings.mjs'
import { checkProgram } from '../engine-next/contract.mjs'
import * as z from 'zod'
import { basinParameters, waterfallParameters, liquidParameters } from '../../../shared/sheets/water-contract.mjs'
import { waterAssembly } from './water-scenes.mjs'
import { wingDesignSchema } from '../../../shared/sheets/semantic-assembly.mjs'
import { COLORS } from '../../../shared/canvas/scene.mjs'
import { mendFigure, nodeNamedBy } from './mend.mjs'
import { readGroupSpins } from './motion-mend.mjs'
import { FORMATIONS, KIT_NAMES, KITS, kitGroup } from './kits.mjs'
import { STREAM_KINDS, STREAMS, streamGroup } from './streams.mjs'
import { HOLDS, holdProblem, POSES } from './characters.mjs'
import { ALL_EFFECTS, EFFECT_LIMIT, EFFECT_NAMES, EFFECTS } from './effect-kinds.mjs'
import { LINE_STYLES, MARK_KINDS, markGroup } from './marks.mjs'
import { RIPPLE_KINDS } from './ripple.mjs'
import { TERRAIN_LOOKS } from './terrain-kinds.mjs'
import { PATTERN_NAMES, readPattern } from './pattern-kinds.mjs'
import { readSteps } from './steps.mjs'
import { FINISHES, REAL_ALIASES, REAL_NAMES } from './finishes.mjs'
import { NATURE_FORMS, NATURE_TOPS, PLANT_FINE, PLANT_PARTS, PLANTS } from './nature-kits.mjs'
import { NATURE_NAMES } from './nature-surface.mjs'
// The shape kernel's svg reader (pure: no three.js), so an extrude's path data is checked here (shapes.mjs builds it).
import { pathLoops } from './svg-outline.mjs'
import { deriveEdge, EDGE_SIDES, nearestName, readLooseStrips } from './edge.mjs'
// The electronics bench: its fields, its expansion and its words (circuit.mjs).
import { expandHardware, HARDWARE_VOCABULARY, hardwareFields } from './circuit.mjs'

// The ground's ripple an explosion sets off (ripple.mjs): a blast a modest shock round it (as far as
// three times its size, when it gives one), a mushroom cloud a full one across the board.
const EFFECT_RIPPLES = Object.freeze({
  blast: node => ({ kind: 'shock', strength: 0.45, ...(node.size ? { reach: node.size * 3 } : {}) }),
  mushroom: () => ({ kind: 'shock', strength: 1 })
})

export const SHAPES = Object.freeze(['box', 'blade', 'cylinder', 'cone', 'sphere', 'torus', 'capsule', 'lathe', 'tube', 'extrude', 'wedge', 'loft',
  // The shape kernel's (shapes.mjs).
  'pipe', 'gear', 'spring', 'arrow', 'polyhedron', 'blob', 'patch', 'weld', 'thread', 'bolt', 'nut',
  // Ready-made triangles (mesh-data.mjs), from a program, never written by hand.
  'mesh',
  // A tree's wood or leaves, a rock (nature.mjs), from the kits of those names, never written by hand.
  'plant'])
/** Shapes that can be stretched between two points (`between`, `link`): their long axis runs from one to the other. */
export const BETWEEN_SHAPES = Object.freeze(['cylinder', 'cone', 'capsule', 'box', 'pipe', 'spring', 'thread'])
/** The most balls and sticks one blob melts together, and the most rows (and points a row) one patch has. */
const BLOB_PARTS = 48
const PATCH_SIDE = 48
const SKIN_POINTS = 6000
const POLYHEDRON_FACES = Object.freeze([4, 6, 8, 12, 20])
export const MOTIONS = Object.freeze(['spin', 'slide', 'swing', 'orbit', 'flow', 'ride', 'pulse', 'advance', 'pivot', 'track'])

/** Our material presets. `paint:<colour>` is a glossy lacquered finish in any colour. */
export const MATERIALS = Object.freeze([
  'matte', 'satin', 'metal', 'brushed-metal', 'steel', 'titanium', 'dark', 'bronze', 'hot', 'plastic', 'glossy-plastic', 'rubber', 'new-rubber', 'glass', 'tinted-glass',
  'water', 'ground', 'wood', 'paper', 'ceramic', 'glow', 'crust', 'crumb', 'planet', 'clouds', 'atmosphere', ...REAL_NAMES, ...NATURE_NAMES
])
const MATERIAL_ALIASES = Object.freeze({
  ...REAL_ALIASES,
  brushed: 'brushed-metal', 'brushed-steel': 'brushed-metal', gloss: 'glossy-plastic', 'gloss-plastic': 'glossy-plastic', 'shiny-plastic': 'glossy-plastic',
  'dark-metal': 'dark', gunmetal: 'dark', iron: 'metal', clay: 'matte', default: 'matte', porcelain: 'ceramic',
  emissive: 'glow', light: 'glow', bread: 'crumb', timber: 'wood', card: 'paper', cardboard: 'paper',
  earth: 'planet', world: 'planet', cloud: 'clouds', halo: 'atmosphere', air: 'atmosphere', tyre: 'new-rubber', tire: 'new-rubber'
})

/**
 * Colours for 3D parts. Every name of the 2D ink palette (COLORS, the Glass Canvas) is here too, but as the tone a
 * real thing of that colour has under studio light: the 2D inks are bright pigments, and a part painted in them
 * reads as a toy. A few names exist only here, for real materials.
 */
export const FIGURE_COLORS = Object.freeze({
  white: '#e6e2da', yellow: '#d6a62a', orange: '#c45e22', pink: '#c46a7c', blue: '#2d5a9b', green: '#3e7638',
  black: '#1d1e21', red: '#a2312b', purple: '#5d4a88', teal: '#2a787e', gray: '#898e95', mint: '#9ac6ae', sky: '#87acd4',
  grey: '#898e95', ink: '#26282e', brown: '#7a4e2c', tan: '#c19d76', cream: '#eee1c3', wheat: '#e0c288', crust: '#a85e27',
  brick: '#9a4934', foliage: '#4b7834', steel: '#a8aeb6', silver: '#ced2d7', gold: '#d2a243', brass: '#c6a04c',
  copper: '#bc7550', navy: '#233158', olive: '#6e793d', sand: '#d6c199', water: '#3a7da4', concrete: '#9b9892'
})

/** The pen's colours: the 2D ink palette itself, so the outline matches the strokes drawn beside the figure. */
export const INK_COLORS = COLORS

// Measured on a laptop with a 900-part scene (0.98M vertices): 2.5 s to build, 37 frames a second at 1400 x 900; twice
// that scene 4.2 s and 19, four times 7.7 s and 10 (tools/measure.mjs). So the caps let a scene four times that size
// through and stop a slip (a row of a million); what a computer can show smoothly is less.
/** The caps as shipped. LIMITS holds the ones in force; setLimits changes them (one set for the whole page or process). */
export const DEFAULT_LIMITS = Object.freeze({
  nodes: 4000, // parts and groups as written
  depth: 12, // groups inside groups
  arrayCount: 500, // one repeat or around
  flowCount: 100, // copies travelling in one flow
  instances: 50_000, // every part after repeat, around, mirror and flow
  points: 1000, // a lathe profile, a tube path, an extrude outline, a flow path
  holes: 64, // per extrude
  cutters: 2000, // shapes cut from, joined to or kept in common with one part, after repeat, around and mirror
  sections: 200, // per loft
  labels: 24, // names shown at once in a sheet's figure (the centre stage shows fewer); any number may be written
  beats: 200,
  motions: 8, // on one part
  coord: 10_000, // |x|, |y|, |z| and any size
  vertices: 8_000_000, // drawn vertices for the whole figure (the renderer lowers detail first, then refuses)
  objects: 200, // separate things in one scene (objects: [ … ]); a guard (layout.mjs stands any number apart)
  crowd: 1000, // copies of one kit or one spread
  regions: 48, // ground tiles on a board
  svg: 100_000 // characters of path data on one extrude
})
export const LIMITS = { ...DEFAULT_LIMITS }

/**
 * Changes the caps: { nodes: 5000, vertices: 20_000_000 }. What is not named stays; no argument puts every cap back.
 * An unknown name or a value that is no whole number above 0 throws, and changes nothing. → the caps now in force.
 */
export function setLimits (changes = DEFAULT_LIMITS) {
  const wanted = Object.entries(changes)
  for (const [name, value] of wanted) {
    if (!Object.hasOwn(DEFAULT_LIMITS, name)) throw new Error(`limits.${name}: is not a limit; use ${Object.keys(DEFAULT_LIMITS).join(', ')}`)
    if (!Number.isInteger(value) || value < 1) throw new Error(`limits.${name}: needs a whole number above 0`)
  }
  if (wanted.some(([name, value]) => LIMITS[name] !== value)) passed.clear()
  for (const [name, value] of wanted) LIMITS[name] = value
  return { ...LIMITS }
}

/** A copy of plain data, all the way down. */
export function plainCopy (data) {
  if (data === null || typeof data !== 'object') return data
  if (Array.isArray(data)) return data.map(plainCopy)
  const out = {}
  for (const key of Object.keys(data)) out[key] = plainCopy(data[key])
  return out
}

/**
 * What was checked before and passed, by the text of what was written: an edit changes one part of a thousand, and the
 * other 999 need no second look. Kept for two rounds of KEEP texts; a changed cap starts afresh.
 */
const KEEP = 40_000
const passed = {
  now: new Map(), before: new Map(),
  clear () { this.now.clear(); this.before.clear() },
  get (text) {
    const found = this.now.get(text) ?? this.before.get(text)
    if (found !== undefined) this.now.set(text, found)
    return found
  },
  set (text, value) {
    if (this.now.size >= KEEP) { this.before = this.now; this.now = new Map() }
    this.now.set(text, value)
  }
}

// Checks that read the cap each time they run, so a changed cap is the one that counts.
const atMost = (name, more = 0) => ({ value, issues }) => {
  const maximum = LIMITS[name] + more
  const origin = Array.isArray(value) ? 'array' : typeof value
  if ((origin === 'number' ? value : value.length) > maximum) issues.push({ code: 'too_big', origin, maximum, inclusive: true, input: value })
}
const atLeast = ({ value, issues }) => { if (value < -LIMITS.coord) issues.push({ code: 'too_small', origin: 'number', minimum: -LIMITS.coord, inclusive: true, input: value }) }

const num = z.number().finite()
/** The name of a file beside the model or in a folder below it: no address, no way up. */
const beside = (endings, what) => z.string().max(200).regex(new RegExp(`^(?!.*(?:^|/)\\.\\.?(?:/|$))[^/\\\\:?#%\\0][^\\\\:?#%\\0]*\\.(?:${endings})$`, 'i'), `is the name of a ${what} beside the model file or in a folder below it`)
const coord = num.check(atLeast).check(atMost('coord'))
const size = num.positive().check(atMost('coord'))
const vec3 = z.tuple([coord, coord, coord])
const size3 = z.tuple([size, size, size])
const point2 = z.tuple([coord, coord])
const axis = z.enum(['x', 'y', 'z'])
// Where a part sits on another (on / side / along, settle.mjs placeOn), in its object's own frame: front is +x (the way
// the thing points), back -x, top +y, bottom -y, right +z, left -z; inside and around: on the centre line of the part it
// is on (settle.mjs centreOnto), at along (0 the front end, 1 the back).
/** The one axis rule, word for word wherever the builder is told it. */
export const AXES = 'Axes: front +x (the way the thing points), up +y, its right side +z; back -x, down -y, left -z. A window, a pane or a door on the left or right side is thin along z, on the front or back thin along x, on the top thin along y.'
export const PART_SIDES = Object.freeze(['top', 'bottom', 'front', 'back', 'left', 'right', 'inside', 'around'])
const sideField = z.enum(PART_SIDES, { message: `is not a side; use one of: ${PART_SIDES.join(', ')} (front is the way the thing points, +x)` })
const partName = z.string().trim().min(1).max(60)

const hexOf = text => {
  if (/^#[0-9a-f]{6}$/.test(text)) return text
  if (/^#[0-9a-f]{3}$/.test(text)) return '#' + [...text.slice(1)].map(c => c + c).join('')
  return null
}

/** A part's colour: '#rgb' / '#rrggbb' or a FIGURE_COLORS name (any case) → '#rrggbb', else null. */
export function colorHex (value) {
  if (typeof value !== 'string') return null
  const text = value.trim().toLowerCase()
  return FIGURE_COLORS[text] || hexOf(text)
}

/** The pen's colour: a hex or a 2D ink name (INK_COLORS) → '#rrggbb', else null. */
export function inkHex (value) {
  if (typeof value !== 'string') return null
  const text = value.trim().toLowerCase()
  const named = INK_COLORS[text]
  return named ? hexOf(named.slice(0, 7)) : hexOf(text)
}

/** A material name as written → { preset, paint? } (paint: '#rrggbb'), or null when it is not one of ours. */
export function resolveMaterial (value) {
  if (value == null) return { preset: 'matte' }
  if (typeof value !== 'string') return null
  const text = value.trim().toLowerCase().replace(/[\s_]+/g, '-')
  const paint = /^paint(?::|-)(.+)$/.exec(text)
  if (paint) { const hex = colorHex(paint[1]); return hex ? { preset: 'paint', paint: hex } : null }
  if (text === 'paint') return { preset: 'paint', paint: null }
  const state = /^(polished|brushed|cast)-(alumin(?:i)?um|alu)$/.exec(text) // "cast aluminium": a finish and a material
  if (state) return { preset: 'aluminium', finish: state[1] }
  const name = MATERIAL_ALIASES[text] || text
  return MATERIALS.includes(name) ? { preset: name } : null
}

const colorField = z.string().max(40).refine(v => colorHex(v) !== null, { message: `is not a colour; use a hex like "#a2312b" or one of: ${Object.keys(FIGURE_COLORS).join(', ')}` })
const materialField = z.string().max(40).refine(v => resolveMaterial(v) !== null, { message: `is not a material; use one of: ${MATERIALS.join(', ')}, or paint:<colour>` })

const label = z.union([
  z.string().trim().min(1).max(48),
  z.object({ text: z.string().trim().min(1).max(48), at: vec3.optional(), side: z.enum(['left', 'right']).optional() })
])

export const motionSchema = z.object({
  type: z.string(),
  axis: axis.optional(),
  speed: num.min(-30).max(30).optional(),
  distance: num.min(0).check(atMost('coord')).optional(),
  period: num.min(0.02).max(600).optional(),
  // A share of the cycle (0 to 1). Written as an angle, it is read as one: up to 2π as radians (a model writes 3.14159
  // for half a cycle), up to 360 as degrees.
  phase: z.preprocess(v => typeof v !== 'number' || Math.abs(v) <= 1 ? v : Math.abs(v) <= 2 * Math.PI + 0.01 ? v / (2 * Math.PI) : Math.abs(v) <= 360 ? v / 360 : v, num.min(-1).max(1)).optional(),
  rod: size.optional(),
  stride: size.optional(), // a swing or a spin that goes by the way covered: how far what carries it travels in one full round
  center: vec3.optional(),
  path: z.array(vec3).optional(),
  along: z.union([partName, z.tuple([partName, partName])]).optional(),
  gravity: z.boolean().optional(),
  ramp: num.min(0).max(60).optional(), // a ride: seconds it takes to get up to speed
  hold: num.min(0).max(120).optional(),
  from: partName.optional(),
  to: partName.optional(),
  count: z.number().int().min(1).check(atMost('flowCount')).optional(),
  amount: num.min(0).max(1).optional(),
  glow: z.boolean().optional(),
  loop: z.boolean().optional(),
  align: z.boolean().optional(), // a flow's copies turn along the path (a train of drops, packets), their long axis y on it
  closed: z.boolean().optional(), // a flow round a loop (a track, a chain): the path's end joins its start and nothing fades
  // A pivot's turn or a swing's reach each way (degrees), and how long any motion waits (s) after its part appears, or after it is given the motion.
  angle: num.min(-720).max(720).optional(),
  delay: num.min(0).max(60).optional(),
  // A track: where the part is, how it is turned and how big, at each key's second.
  keys: z.array(z.object({ at: num.min(0).max(600), by: vec3.optional(), turn: z.tuple([num, num, num]).optional(), scale: num.min(0).max(1000).optional() }).strict()).min(1).max(2000).optional(),
  smooth: z.boolean().optional(),
  arrives: z.literal(true).optional(), // on a group's track: its second 0 is when the group is first seen, all of it at once
  near: num.min(0.001).max(1e5).optional(), // a pivot that turns while a visitor is this near (a door), and back when they have gone
  press: z.union([z.string().trim().min(1).max(80), z.array(z.string().trim().min(1).max(80)).min(1).max(8)]).optional(), // … or when somebody presses one of these parts or groups, and back at the next press
  rests: z.union([z.string().trim().min(1).max(80), z.array(z.string().trim().min(1).max(80)).min(1).max(8)]).optional(), // a spin that eases to a stop while somebody points at one of these, or a door it carries is open
  // The story (scenes that play out). route: where an advance goes, by the names of parts (or [x, y, z]
  // places), worked out from where those parts really stand (story.mjs); stagger: seconds between the members of a crowd
  // or a row as they set off, front first; after: the part whose motion this one waits to end (delay then counts from there).
  route: z.array(z.union([partName, vec3])).min(1).max(12).optional(),
  stagger: num.min(0).max(5).optional(),
  after: partName.optional(),
  // A glide: an advance the engine writes itself for a `place` (a part put somewhere else): it ends at the part's own
  // place and is never cut short by what stands in the way. Not for a model file.
  glide: z.boolean().optional()
})

const area = z.tuple([size, size])
const formationField = z.enum(FORMATIONS, { message: `is not a formation; use one of: ${FORMATIONS.join(', ')}` })
const seedField = z.number().int().min(0).max(9999)
const everyField = num.min(0).max(4) // seconds between rows as a crowd streams in
/** Copies of a part spread over an area of the ground (what a kit's crowd is made of). */
const spreadSchema = z.object({
  count: z.number().int().min(1).check(atMost('crowd')),
  area: area.optional(),
  formation: formationField.optional(),
  seed: seedField.optional(),
  keep: z.union([num.min(0).check(atMost('coord')), z.tuple([num.min(0).check(atMost('coord')), num.min(0).check(atMost('coord'))])]).optional(),
  every: everyField.optional(),
  size: num.min(0.05).max(1).optional(), // each copy's size (a kit shrunk to fit its area, kits.mjs)
  vary: z.boolean().optional(), // each copy turned any way round and sized a little its own (trees, stones)
  share: z.tuple([z.number().int().min(0).max(99), z.number().int().min(1).max(100)]).optional() // [k, n]: only every n-th copy, from the k-th
})

const surfaceSchema = z.object({
  ocean: colorField.optional(),
  land: colorField.optional(),
  ice: z.number().min(0).max(1).optional(),
  water: z.number().min(0).max(1).optional(),
  cover: z.number().min(0).max(1).optional(),
  seed: z.number().int().min(0).max(9999).optional()
})

const wireField = z.enum(['edges', 'fine', 'none'])
// A second colour on one part, painted by its shader (pattern-kinds.mjs): a word, word:<colour>, or its few numbers.
const patternField = z.union([
  z.string().max(60),
  z.object({
    kind: z.string().max(40),
    color: colorField.optional(),
    size: size.optional(),
    amount: num.min(0).max(1).optional(),
    axis: axis.optional()
  })
]).refine(v => readPattern(v, colorHex) !== null, { message: `is not a pattern; use one of: ${PATTERN_NAMES.join(', ')} (or stripes:<colour>, or { kind, color, size, amount, axis })` })
// Colour laid on in steps from dark to light, each on less of the part (steps.mjs).
const stepsField = z.union([
  z.number(), z.array(z.string().max(40)).max(6),
  z.object({
    colors: z.array(colorField).max(6).optional(), count: z.number().int().optional(), share: z.array(num.min(0).max(1)).max(6).optional(),
    scrub: num.min(0).max(1).optional(), size: size.optional(), from: vec3.refine(v => Math.hypot(...v) > 1e-6).optional()
  })
]).superRefine((v, c) => { const read = readSteps(v, colorHex); if (typeof read === 'string') c.addIssue({ code: 'custom', message: read }) })
// A ripple across the ground from this part when it appears (ripple.mjs): a kind, or its few numbers. `beat` is stamped
// by edit.mjs when a ripple is set off again, so the same ripple on a later beat runs again.
const rippleField = z.union([
  z.enum(RIPPLE_KINDS, { message: `is not a ripple; use one of: ${RIPPLE_KINDS.join(', ')}` }),
  z.object({
    kind: z.enum(RIPPLE_KINDS, { message: `is not a ripple; use one of: ${RIPPLE_KINDS.join(', ')}` }).optional(),
    strength: z.number().finite().min(0).max(1).optional(),
    speed: z.number().finite().positive().check(atMost('coord')).optional(),
    reach: z.number().finite().positive().check(atMost('coord')).optional(),
    count: z.number().int().min(1).max(8).optional(),
    delay: z.number().finite().min(0).max(60).optional(),
    beat: z.number().int().min(0).check(atMost('beats')).optional()
  })
], { error: `is not a ripple; use one of: ${RIPPLE_KINDS.join(', ')}, or { kind, strength, speed, reach, count, delay }` })

const common = {
  actor: z.object({
    act: z.array(z.unknown()), mood: z.string().optional(), manner: z.union([z.string(), z.record(z.string(), num)]).optional(),
    age: z.string().optional(), build: num.optional(), seated: z.union([num, partName]).optional(), width: num, arm: num.optional(),
    drop: num, posture: num.optional(), eye: num, seed: num, leg: num, girth: z.array(z.array(num)),
    marks: z.record(z.string(), z.object({ at: z.array(num), n: z.array(num), way: z.array(num), on: num }))
  }).optional(),
  bone: z.string().optional(),
  assemble: z.strictObject({
    way: z.enum(Object.keys(ASSEMBLY_WAYS), { message: `is not a way to come together; use one of: ${Object.keys(ASSEMBLY_WAYS).join(', ')}` }).optional(),
    from: vec3.optional(), via: z.array(vec3).max(100).optional(), start: num.optional(),
    line: z.tuple([vec3, vec3]).optional(), angle: num.min(-360).max(360).optional(), gap: num.positive().optional(), turn: vec3.optional(),
    roll: num.positive().optional(), up: vec3.optional(), onto: partName.optional(),
    duration: num.positive().optional(), axis: axis.optional(), pace: num.optional(),
    order: num.optional(), reverse: num.optional(), over: num.nonnegative().optional(),
    ease: z.enum(['smooth', 'out']).optional()
  }).optional(),
  rim: num.min(0).check(atMost('coord')).optional(), // on a cutter: how far the edges it leaves are rounded
  // A frozen node (frozen.mjs): its placement is resolved already (at, turn, rows), so settle.mjs never moves it and
  // layout.mjs leaves its object where its at and scale say; grow is where it touched what it was placed on (the
  // contact settle.mjs found: the piece grows from there, a pivot hinges there). Internal: never in the agent's words.
  frozen: z.boolean().optional(),
  grow: z.object({ at: z.tuple([num, num, num]), out: z.tuple([num, num, num]) }).optional(),
  wingDesign: wingDesignSchema.optional(),
  surface: surfaceSchema.optional(),
  wire: wireField.optional(),
  reflects: z.boolean().optional(), // a polished part shows what stands round it (roomview.mjs)
  film: z.object({ file: beside('mp4|webm', 'film (.mp4 or .webm)'), poster: beside('jpe?g|png|webp', 'picture (.jpg, .png or .webp)').optional(), from: num.optional(), near: num.positive().optional() }).optional(), // on a box: its face to +z shows it (screens.mjs)
  surrounds: z.boolean().optional(), // on a part or a group: what lies round the model (hills, a wood), not what a view is made to hold
  flicker: z.union([z.enum(FLICKERS), num.min(0).max(1)]).optional(), // on what glows, or a group of it: flicker.mjs
  lamp: z.object({ beam: num.min(10).max(160).optional(), aim: vec3.optional(), reach: num.positive().optional(), bright: num.min(0).max(8).optional() }).optional(), // … and what light it gives: lamps.mjs
  backdrop: z.boolean().optional(), // on a part or a group: the room round the model (a wall, a window), not the model
  shadow: z.literal(false).optional(), // on a part or a group: it throws none (a gate overhead whose shadow would lie across the picture)
  id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/, 'an id is letters, digits, - and _ (at most 48)').optional(),
  name: partName.optional(),
  at: vec3.optional(),
  on: partName.optional(),
  side: sideField.optional(),
  along: z.number({ message: 'is a number from 0 to 1' }).finite().min(0, { message: 'is a number from 0 to 1 (0 at one end of the side, 1 at the other)' }).max(1, { message: 'is a number from 0 to 1 (0 at one end of the side, 1 at the other)' }).optional(),
  across: z.number({ message: 'is a number from -1 to 1' }).finite().min(-1, { message: 'is a number from -1 to 1 (0 the middle of the side)' }).max(1, { message: 'is a number from -1 to 1 (0 the middle of the side)' }).optional(),
  turn: vec3.optional(),
  scale: z.union([size, size3]).optional(),
  material: materialField.optional(),
  wear: z.number({ message: 'is a number from 0 (new) to 1 (worn out)' }).finite().min(0, { message: 'is a number from 0 (new) to 1 (worn out)' }).max(1, { message: 'is a number from 0 (new) to 1 (worn out)' }).optional(),
  finish: z.enum(FINISHES, { message: `is not a finish; use one of: ${FINISHES.join(', ')}` }).optional(),
  color: colorField.optional(),
  inside: colorField.optional(),
  pattern: patternField.optional(),
  steps: stepsField.optional(),
  label: label.optional(),
  appear: z.number().int().min(0).check(atMost('beats', -1)).optional(),
  cut: z.union([z.literal(true), z.literal(false), z.literal('hole'), z.object({ axis: z.union([z.enum(['x', 'y', 'z', '-x', '-y', '-z']), vec3.refine(values => Math.hypot(...values) > 1e-6)]), at: coord.optional() })]).optional(),
  mirror: axis.optional(),
  repeat: z.object({ count: z.number().int().min(1).check(atMost('arrayCount')), step: vec3.optional(), turn: vec3.optional(), to: z.number({ message: 'is a number from 0 to 1' }).finite().min(0, { message: 'is a number from 0 to 1 (where along the side the row ends)' }).max(1, { message: 'is a number from 0 to 1 (where along the side the row ends)' }).optional(),
    // Written by settle.mjs for a row along a side (the offsets of each copy) and rings round a tapering body (how much wider each is); a frozen spec keeps them.
    row: z.array(vec3).check(atMost('arrayCount')).optional(), widen: z.object({ axis: axis, by: z.array(num).check(atMost('arrayCount')) }).optional() }).optional(),
  around: z.object({
    count: z.number().int().min(1).check(atMost('arrayCount')),
    axis: axis.optional(),
    arc: num.min(-360).max(360).optional(),
    center: vec3.optional()
  }).optional(),
  move: z.union([motionSchema, z.array(motionSchema).min(1).check(atMost('motions'))]).optional(),
  motion: z.union([motionSchema, z.array(motionSchema).min(1).check(atMost('motions'))]).optional(), // read as move
  spread: spreadSchema.optional(),
  ripple: rippleField.optional(),
  liquid: liquidParameters.optional(),
  basin: basinParameters.optional(),
  waterfall: waterfallParameters.optional()
}

// A kit as written: { kit, count, area, formation, seed } beside the usual part fields (kits.mjs); a person kit also
// { pose, hold } (characters.mjs). A stream as written: { stream, path, count, period, radius } (streams.mjs), count
// being how many travel the path. An effect as written: { effect, on | at | between, size, amount, duration }
// (effect-kinds.mjs, drawn by effects.mjs).
const kitFields = {
  kit: z.string().refine(v => Boolean(KITS[v]), { message: `is not a kit; use one of: ${KIT_NAMES.join(', ')}` }).optional(),
  pose: z.enum(POSES, { message: `is not a pose; use one of: ${POSES.join(', ')}` }).optional(),
  hold: z.union([z.string(), z.array(z.string()).min(1).max(2)]).refine(v => holdProblem(v) === null, { message: `is not something a figure holds; use: ${HOLDS.join(', ')} (one per hand; a ladder takes both)` }).optional(),
  effect: z.enum(ALL_EFFECTS, { message: `is not an effect; use one of: ${EFFECT_NAMES.join(', ')}` }).optional(),
  amount: num.min(0).max(1).optional(),
  duration: num.min(0.2).max(600).optional(),
  form: z.enum(NATURE_FORMS, { message: `is not a form; use one of: ${NATURE_FORMS.join(', ')}` }).optional(), // which rock, or a dead tree (nature-kits.mjs)
  top: z.enum(NATURE_TOPS, { message: `is not something that lies on top; use one of: ${NATURE_TOPS.join(', ')}` }).optional(),
  fine: z.union([z.enum(PLANT_FINE), num.positive()], { error: `is one of: ${PLANT_FINE.join(', ')} (a tree, a rock), or on a patch a length` }).optional(), // how fine a tree or a rock is drawn (left out: by how many there are); a patch: no finer than this (shapes.mjs)
  wind: vec3.optional(), // the wind in a tree (nature-kits.mjs); an effect's own air, scene units a second (what a thing that is shown standing while the ground goes by leaves behind it)
  trail: z.array(z.union([z.tuple([num, num, num, num]), z.tuple([num, num, num, num, num.min(0).max(1)])])).min(2).max(2000).optional(), // where the source of an effect is, second by second: [s, x, y, z, how thick]
  mark: z.enum(MARK_KINDS, { message: `is not a mark; use one of: ${MARK_KINDS.join(', ')}` }).optional(),
  way: z.array(point2).min(2).max(24).optional(), // a route mark's way across the ground, [x, z] each (a motion's route is by names)
  style: z.enum(LINE_STYLES, { message: `is not a line's style; use one of: ${LINE_STYLES.join(', ')}` }).optional(), // a route mark's look on a map
  corners: z.array(point2).min(3).max(24).optional(), // a zone mark's outline, [x, z] each, in order round it
  flag: z.boolean().optional(), // a pin flies a flag
  text: z.string().trim().min(1).max(40).optional(), // words written on the ground along a route mark
  hover: num.min(0).check(atMost('coord')).optional(), // how high a unit mark hovers (from its at's y)
  arrow: z.boolean().optional(),
  stream: z.enum(STREAM_KINDS, { message: `is not a stream; use one of: ${STREAM_KINDS.join(', ')}` }).optional(),
  period: num.min(0.5).max(60).optional(),
  count: z.number().int().min(1).check(atMost('crowd')).optional(),
  area: area.optional(),
  formation: formationField.optional(),
  seed: seedField.optional(),
  every: everyField.optional()
}

// One cross-section of a loft: where it sits along x, its size, and how boxy or oval it is.
const loftSection = z.object({
  x: coord,
  width: num.min(0).check(atMost('coord')),
  height: num.min(0).check(atMost('coord')),
  y: coord.optional(),
  round: num.min(0).max(1).optional(),
  taper: num.min(0).max(0.9).optional()
})

const shapeFields = {
  shape: z.string().optional(),
  axis: z.union([z.enum(['x', 'y', 'z', '-x', '-y', '-z']), vec3.refine(values => Math.hypot(...values) > 1e-6, 'axis must have a direction')]).optional(),
  size: z.union([size, size3]).optional(),
  radius: size.optional(),
  radiusTop: num.min(0).check(atMost('coord')).optional(),
  radiusBottom: num.min(0).check(atMost('coord')).optional(),
  height: size.optional(),
  length: num.min(0).check(atMost('coord')).optional(),
  depth: size.optional(),
  tube: size.optional(),
  round: num.min(0).check(atMost('coord')).optional(),
  bevel: num.min(0).check(atMost('coord')).optional(),
  arc: num.min(1).max(360).optional(),
  closed: z.boolean().optional(),
  open: z.boolean().optional(),
  smooth: z.boolean().optional(),
  profile: z.array(point2).optional(),
  outline: z.array(point2).optional(),
  holes: z.array(z.array(point2)).optional(),
  path: z.array(vec3).optional(),
  sections: z.array(loftSection).optional(),
  between: z.tuple([vec3, vec3]).optional(),
  link: z.tuple([partName, partName]).optional(),
  flat: z.boolean().optional(),
  // The shape kernel's fields (shapes.mjs). A part's axis is its own; an object's axis (objectSchema) is
  // its centre line, kept apart on node.object by objectNode.
  innerRadius: size.optional(),
  teeth: z.number().int().min(4).max(200).optional(),
  toothDepth: size.optional(),
  holeRadius: num.min(0).check(atMost('coord')).optional(),
  turns: num.min(0.25).max(60).optional(),
  // Fastenings (fastenings.mjs).
  width: size.optional(),
  ripples: z.number().int().min(3).max(600).optional(),
  pitch: size.optional(),
  nut: size.optional(),
  washer: z.boolean().optional(),
  headLength: size.optional(),
  headRadius: size.optional(),
  faces: z.number().int().optional(),
  balls: z.array(z.tuple([coord, coord, coord, size])).optional(),
  sticks: z.array(z.union([z.tuple([coord, coord, coord, coord, coord, coord, size]), z.tuple([coord, coord, coord, coord, coord, coord, size, size])])).optional(),
  blend: num.min(0).check(atMost('coord')).optional(),
  lumps: num.min(0).max(0.3).optional(),
  rows: z.array(z.array(vec3)).optional(),
  sheets: z.array(z.array(z.array(vec3))).optional(), corner: z.number().min(1).max(180).optional(), fine: num.positive().optional(),
  trim: z.array(z.object({ axis, outline: z.array(z.tuple([coord, coord])).min(3).max(400), keep: z.enum(['inside', 'outside']).optional(), side: z.union([z.literal(1), z.literal(-1), z.tuple([coord, coord])]).optional() }).strict()).max(8).optional(), // a sheet cut along an outline (skin.mjs)
  data: z.string().max(16_000_000).optional(), // a mesh: its triangles, packed (mesh-data.mjs)
  plant: z.object({
    kind: z.enum(PLANTS), part: z.enum(PLANT_PARTS), seed: z.number().int().min(0).max(1e6), fine: z.enum(PLANT_FINE), color: z.string(),
    bark: z.string().optional(), bare: z.boolean().optional(), dead: z.boolean().optional(), snow: z.boolean().optional(),
    deep: z.boolean().optional(), fir: z.boolean().optional()
  }).optional(),
  half: z.boolean().optional(),
  shell: size.optional(),
  svg: z.string().check(atMost('svg')).optional(),
  // A strip along an edge of another part (edge.mjs): a flap, a slat, a rudder. Its outline, depth, at and turn are worked out from the part it names, every time the scene is checked.
  edge: z.object({
    of: partName,
    side: z.enum(EDGE_SIDES),
    from: num.min(0).max(1).optional(),
    to: num.min(0).max(1).optional(),
    width: size.optional(),
    raise: num.min(0).check(atMost('coord')).optional(),
    droop: num.min(-180).max(180).optional()
  }).optional()
}

export const primitiveSchema = z.object({ ...common, ...shapeFields })
const shapeArguments = {
  box: ['size', 'round'], blade: ['size'], cylinder: ['radius', 'height', 'radiusTop', 'radiusBottom', 'round', 'arc'],
  cone: ['radius', 'height', 'round'], sphere: ['radius', 'size', 'half'], torus: ['radius', 'tube', 'arc'],
  capsule: ['radius', 'length'], lathe: ['profile', 'smooth', 'arc', 'open'], tube: ['path', 'radius', 'closed'],
  extrude: ['outline', 'holes', 'depth', 'bevel', 'smooth', 'svg', 'size'], wedge: ['size'], loft: ['sections', 'smooth'],
  pipe: ['radius', 'innerRadius', 'height', 'round'], gear: ['radius', 'teeth', 'depth', 'holeRadius', 'toothDepth', 'bevel'],
  spring: ['radius', 'height', 'turns', 'tube'], arrow: ['path', 'radius', 'headLength', 'headRadius'],
  polyhedron: ['radius', 'faces', 'round'], blob: ['balls', 'sticks', 'radius', 'size', 'blend', 'lumps', 'seed'], patch: ['rows', 'sheets', 'corner', 'fine', 'trim', 'smooth', 'depth'],
  weld: ['radius', 'path', 'closed', 'width', 'height', 'ripples'], thread: ['radius', 'height', 'pitch'],
  bolt: ['radius', 'length', 'nut', 'washer', 'pitch', 'width', 'height'], nut: ['radius', 'height', 'width', 'washer'],
  mesh: ['data'], plant: ['plant']
}
/** These same parameter schemas validate shapes and supply their public reference cards. */
export const shapeParameterSchemas = Object.freeze(Object.fromEntries(SHAPES.map(shape => {
  const own = Object.fromEntries(shapeArguments[shape].map(key => [key, key === 'seed' ? seedField.optional() : primitiveSchema.shape[key]]))
  return [shape, z.object({ ...own, between: shapeFields.between, link: shapeFields.link, axis: shapeFields.axis }).superRefine((node, context) => {
    const problem = shapeRequirements({ ...node, shape })
    if (problem) context.addIssue({ code: 'custom', message: problem })
  })]
})))

export const CONTACTS = Object.freeze(['touches', 'sits-on', 'wraps'])
const attachSchema = z.object({
  to: partName,
  at: vec3.optional(),
  contact: z.enum(CONTACTS).optional()
})
// What makes a top-level group an object of the scene (set by parseFigure from objects: [ … ], kept in figure.spec).
const objectMark = z.object({ main: z.boolean().optional(), attach: attachSchema.optional(), axis: axis.optional() })

// `board: true` marks the parts the figure's board makes (normalizeFigure makes them afresh each time).
// `solid`: how the part is cut (solid.mjs), as readSolid gathers it from cut, join and intersect; weld: a group made one solid.
const solidSchema = z.lazy(() => z.object({ weld: z.boolean().optional(), join: z.array(nodeSchema).optional(), intersect: z.array(nodeSchema).optional(), cut: z.array(nodeSchema).optional() }))
export const nodeSchema = z.lazy(() => z.object({ ...primitiveSchema.shape, ...kitFields, ...hardwareFields, solid: solidSchema.optional(), group: z.array(nodeSchema).optional(), object: objectMark.optional(), board: z.boolean().optional() }))

/** One thing in a scene of several: its own parts, placed by its box (objects: [ … ] on the figure). */
export const objectSchema = z.object({
  ...common,
  name: partName,
  parts: z.array(nodeSchema).min(1).check(atMost('nodes')),
  main: z.boolean().optional(),
  attach: attachSchema.optional(),
  axis: axis.optional(),
  solid: solidSchema.optional()
})

export const cutSchema = z.object({
  of: z.union([partName, z.array(partName).min(1).max(6)]).optional(),
  open: z.union([z.enum(['near', 'far', 'front', 'back', 'left', 'right', 'top', 'bottom']), vec3]).optional(),
  at: coord.optional(),
  appear: z.number().int().min(0).check(atMost('beats', -1)).optional(),
  hatch: z.boolean().optional()
})

/** Every field by where it goes, for naming the ones nothing reads (words.mjs). */
export const FIELD_LISTS = Object.freeze({
  // from and to (a rod's two ends), join, intersect and motion are read before the check.
  node: [...new Set([...Object.keys(primitiveSchema.shape), ...Object.keys(kitFields), ...Object.keys(hardwareFields), 'group', 'object', 'board', 'solid', 'join', 'intersect', 'from', 'to', 'parts', 'main', 'attach'])],
  common: Object.keys(common).filter(key => !['frozen', 'grow', 'wingDesign', 'motion', 'solid', 'rim'].includes(key)).concat('group', 'join', 'intersect'),
  shape: Object.keys(shapeFields).filter(key => !['shape', 'edge', 'between', 'link', 'flat', 'shell'].includes(key)),
  shapes: Object.fromEntries(SHAPES.map(shape => [shape, [...shapeArguments[shape], 'axis', 'shell']])),
  section: Object.keys(loftSection.shape),
  inside: { repeat: Object.keys(common.repeat.unwrap().shape), around: Object.keys(common.around.unwrap().shape), spread: Object.keys(spreadSchema.shape), edge: Object.keys(shapeFields.edge.unwrap().shape) },
  materials: MATERIALS
})

/** A flat slab the whole scene stands on, with flat tiles of ground on it (sea, sand, grass). */
const regionSchema = z.object({
  id: common.id,
  name: partName,
  from: point2,
  to: point2,
  color: colorField.optional(),
  material: materialField.optional(),
  label: label.optional(),
  appear: common.appear
})
// The board's ground as land (terrain.mjs): hills, plateaus, cliffs, valleys, rivers that run downhill from their first
// point, lakes, a sea level, in one of three looks. Places are the scene's [x, z]; heights and sizes in scene units, each
// with a default from the board's size, so the model writes only what matters to the lesson.
const routeField = z.array(point2).min(2).max(24)
const spotField = z.object({ at: point2, height: size.optional(), size: size.optional() })
export const terrainSchema = z.object({
  look: z.enum(TERRAIN_LOOKS, { message: `is not a terrain look; use one of: ${TERRAIN_LOOKS.join(', ')}` }).optional(),
  seed: z.number().int().min(0).max(1e6).optional(),
  height: size.optional(),
  roughness: num.min(0).max(1).optional(),
  hills: z.array(spotField).max(12).optional(),
  plateaus: z.array(spotField).max(8).optional(),
  cliffs: z.array(z.object({ from: point2, to: point2, height: size.optional(), high: point2.optional() })).max(6).optional(),
  valleys: z.array(z.object({ route: routeField, width: size.optional(), depth: size.optional() })).max(6).optional(),
  rivers: z.array(z.object({ route: routeField, width: size.optional(), depth: size.optional() })).max(6).optional(),
  lakes: z.array(z.object({ at: point2, size: size.optional(), depth: size.optional() })).max(8).optional(),
  water: coord.optional(),
  contours: z.boolean().optional(),
  fill: z.boolean().optional(),
  picture: z.string().trim().min(1).max(60).optional(), // land from a picture by name: bright is high (terrain-picture.mjs)
  invert: z.boolean().optional() // dark is high instead
})

export const boardSchema = z.object({
  size: area,
  at: point2.optional(),
  thickness: size.optional(),
  color: colorField.optional(),
  material: materialField.optional(),
  regions: z.array(regionSchema).check(atMost('regions')).optional(),
  terrain: terrainSchema.optional(),
  appear: z.number().int().min(0).check(atMost('beats', -1)).optional() // the beat it arrives on (a late board: hero first)
}).refine(board => !(board.terrain && board.regions?.length), { message: 'a terrain board has no regions (its ground is the land); for areas on the land write a zone mark ({ mark: "zone", corners: [[x, z], …] }) instead', path: ['regions'] })

export const figureSchema = z.object({
  title: z.string().trim().max(80).optional(),
  // A frozen figure (frozen.mjs thawSpec): checked strictly, never mended; an unknown version is refused.
  frozen: z.object({ version: z.number().int().min(1) }).optional(),
  parts: z.array(nodeSchema).check(atMost('nodes')).optional(),
  objects: z.array(objectSchema).min(1).check(atMost('objects')).optional(),
  cut: cutSchema.optional(),
  view: z.object({
    yaw: num.min(-360).max(360).optional(),
    pitch: num.min(-30).max(80).optional(),
    turn: z.enum(['spin', 'sway', 'still']).optional(),
    zoom: num.min(0.25).max(4).optional(),
    target: z.union([vec3, partName]).optional(),
    from: vec3.optional(), // the eyes of somebody who stands there: the live viewer opens with it (with `target` a point)
    fov: num.min(10).max(100).optional()
  }).optional(),
  detail: z.enum(['low', 'normal', 'high']).optional(),
  mode: z.enum(['teach', 'showpiece']).optional(),
  outline: z.boolean().optional(),
  shadow: z.boolean().optional(),
  stage: z.boolean().optional(),
  person: size.optional(), // how tall a person is in this model (real-size.mjs)
  snow: z.union([z.boolean(), z.object({ amount: num.min(0).max(1).optional(), size: num.min(0.2).max(5).optional(), fall: num.min(0.02).max(5).optional(), wind: vec3.optional() })]).optional(), // falling snow (snowfall.mjs)
  light: z.enum(SETTING_NAMES, { message: `is not a light; use one of: ${SETTING_NAMES.join(', ')}` }).optional(),
  board: boardSchema.optional(),
  wire: wireField.optional()
})

/**
 * What a figure can say, in plain words, for its instructions (generated from this, so the
 * list the agent reads is the list this module draws). Sizes are in the figure's own units.
 */
export const VOCABULARY = Object.freeze({
  space: 'front +x (the way a thing points), up +y, its right side +z, back -x, left -z; units are free, the camera frames the whole figure',
  part: {
    id: 'optional stable id for later edits (letters, digits, -, _); given automatically from the name when left out',
    name: 'unique name; labels and the build order refer to it',
    at: '[x, y, z] position (in the group\'s space when inside a group)',
    on: 'the part (id or name) in the same object this one sits on: it is placed touching that part\'s surface and its at is not used',
    side: 'with on: "top", "bottom", "front", "back", "left" or "right" of that part, in its object\'s own frame (front is the way the thing points, +x; right is +z; top is +y); default "top". "inside" or "around": on the centre line of that part (a shaft inside a casing, a ring around it). A round part (cylinder, cone, capsule, lathe, torus) on a round part or a loft is set on that part\'s centre line and faces along it when it is on an end of the line (front or back of a body along x), inside or around; a ring whose hole runs along the line goes round the body, hugging its skin when its radius is near the body\'s',
    along: 'with on: 0 to 1 along that side, default 0.5: on left and right, front (0) to back (1); on front and back, root (0) to tip (1) for an off-centre host, otherwise left (0) to right (1); on top and bottom, the longer way: front (0) to back (1) on a body, root (0) to tip (1) on a wing; inside or around, along the centre line, front (0) to back (1)',
    across: 'with on: -1 to 1 the other way over that side, default 0 (its middle): on left, right, front and back, bottom (-1) to top (1); on top and bottom, left (-1) to right (1) on a body, the chord on a wing (leading edge +1). mirror makes the other side (across -0.8 copies to +0.8); turn turns the part about where it touches',
    turn: '[x, y, z] degrees, applied x then y then z',
    scale: 'a number or [x, y, z]',
    material: `one of ${MATERIALS.join(', ')}, or paint:<colour>`,
    wear: '0 (new) to 1 (worn out), passes to everything inside a group: metal tarnishes and rusts or turns green, paint chips to the metal along its edges, wood greys, plaster comes away, stone gathers moss',
    finish: `one of ${FINISHES.join(', ')}: polished, brushed, cast or satin metal, polished wood or stone, patina (green copper, rusty iron), smooth (stone in one piece, wood without boards), wet`,
    color: 'a colour name below or "#rrggbb"; sets the base colour of the material',
    inside: 'the colour of the cut face when the figure is cut open',
    label: 'a short name drawn beside the part with a leader line, or { text, at, side }',
    appear: 'the beat (0-based) on which the part is built, in time with the voice',
    cut: '[ shapes ]: cut out of this part for real, each written like a part (name optional) and placed from this part\'s own middle, with repeat, around and mirror; its color paints the cut face; on a group it goes through every part inside. Or true: the cut-away slices this part and shows a hatched face; "hole": a hollow inside another part (bubbles)',
    join: '[ shapes ]: melted into this part, before anything is cut; on a group, true: its parts become one solid',
    intersect: '[ shapes ]: only what lies inside them as well is kept',
    mirror: '"x", "y" or "z": add a mirrored copy on the other side',
    repeat: '{ count, step: [x, y, z] }: a row of copies; to: [x, y, z] instead of step ends the row at that point in the parent frame, starting at at; with on, numeric to ends a row along the host surface (from along to to)',
    around: '{ count, axis, arc (degrees, default 360), center }: copies in a circle',
    between: '[[x, y, z], [x, y, z]]: a rod, cone, capsule or box from one point to the other (no at/turn needed)',
    link: '["part A", "part B"]: a rod that stays between two moving parts (a connecting rod)',
    assemble: '{ way, start, duration, order, axis, pace, onto, reverse }: a group builds itself on the motion clock. way "seat" (from, via, gap, turn) comes in line, waits at a gap and closes softly; "hinge" (line, angle) turns shut on its joint; "grow" (line) stretches out of its first point; "unroll" (line, roll, up) lays a row of short copies off a roll; "slide" (from, via, over, ease) is the plain way',
    get move () { return `a motion (or a list of up to ${LIMITS.motions}) that starts on the part's beat` },
    flat: 'true: faceted shading',
    shell: 'a wall thickness: the part comes out hollow (seen when it is cut open), or a sheet gets its wall',
    group: '[ parts ]: an assembly; its at/turn/move/appear/material/color/cut pass to everything inside'
  },
  shapes: {
    // First clause: the sizes; then which way the shape lies; the rest in brackets or later clauses. A short prompt can
    // so be cut out of these by the ';' (none inside brackets).
    blade: 'size: [width, length, thickness]; swept curved fan paddle in x-y, root toward -y, depth along z; axis:y lays it in x-z',
    box: 'size: [width, height, depth]; round: corner radius (at most a third of the thinnest side keeps a thin plate\'s edge crisp: a fin, a door)',
    cylinder: 'radius (or radiusTop and radiusBottom), height; round: edge radius; axis along y ("axis":"x|z" turns it)',
    cone: 'radius, height; point up (+y, or the way "axis" points it: "-y", "x", "-x", "z", "-z"); round: rounds its base rim',
    sphere: 'radius or size: [x,y,z] (ellipsoid); half: true keeps its top half on a flat floor (a dome, with shell a bowl)',
    torus: 'radius (ring), tube (thickness), arc (degrees); lies in x-y, hole along z (with "axis":"y" it lies flat, its hole up)',
    capsule: 'radius, length (the straight middle); axis along y ("axis":"x|z" turns it)',
    lathe: 'profile: [[radius,y],…]; axis y (a bottle, a nose cone, a loaf, and with "axis":"x" or "z" it lies along that axis); smooth: true for curves',
    tube: 'path: [[x, y, z], …], radius; closed: true for a loop',
    extrude: 'outline: [[x,y],…], depth along z (drawn in x-y, "axis":"y" lays it flat); svg: "M…Z", size (SVG path fitted to its longer side); holes: [[[x, y], …]]; bevel; smooth: true for curves',
    wedge: 'size: [width, height, depth]; tall at -x, thin at +x',
    loft: 'sections: [{x,width,height,y,round,taper},…] along x (skinned into a car body, hull, fuselage or fish); width runs along z, height along y; y raises or lowers that section; round 1 is an oval, 0 nearly a box; taper (0 to 0.9) makes its top narrower than its bottom; width and height 0 close an end to a point; smooth: true for curves; front is at +x',
    gear: 'radius, teeth, depth, holeRadius (a spur gear: radius to its tooth tips, depth its thickness, toothDepth how deep its teeth are); axis z (lies in x-y)',
    spring: 'radius, height, turns, tube (a coil spring: tube is the wire\'s radius); axis along y',
    arrow: 'path: [[x, y, z], …], radius (a shaft ending in a cone at the last point: air, blood or current flowing, which way a thing turns); headLength, headRadius',
  },
  moreShapes: {
    weld: 'radius (a rippled bead round a joint, its axis along y) or path: [[x, y, z], …] (a bead along it, closed: true for a loop); width, height (how far it stands up), ripples: how many',
    thread: 'radius, height, pitch (a rod with a real screw thread, pitch: how far it climbs a turn); axis along y; between works',
    bolt: 'radius, length (a hex bolt: at is the place its head sits on, axis the way the head faces, y when left out); nut: the thickness it holds together puts a nut on it, washer: true puts washers under both; pitch, width (across the flats)',
    nut: 'radius (of the bolt it goes on), height, width (across the flats), washer; at is the place it sits on, axis the way it faces',
    pipe: 'radius, innerRadius, height (a hollow cylinder: a pipe, a sleeve, a bushing, a washer); axis along y; round: edge radius',
    polyhedron: 'radius, faces: 4|6|8|12|20 (a faceted solid: a pyramid, a die, a crystal, a gem, radius to its corners)',
    blob: 'balls: [[x, y, z, r], …] melted into one body, or radius and lumps (a heart, a kidney, a cell, or a rock, a cloud, a potato); sticks: [[startX, startY, startZ, endX, endY, endZ, radius], …] melt in too; blend: how wide they melt; seed: which lumpy ball',
    patch: 'rows: [[[x, y, z], …], …], a sheet through them (a sail, a membrane, a canopy, a graph of a surface); or sheets: [rows, rows, …], sewn into one smooth skin where they share points (a car body, a hull), a line that turns more than corner (50) degrees at a point keeps its edge; fine: drawn no finer than this (0.0003: a third of a millimetre in metres; many small patches on a big thing want it, or each is made as fine as if it filled the picture); trim: [{ axis, outline, keep: "inside" | "outside", side }] cuts the skin along an outline (a door out of a car\'s side); shell: its thickness',
    mesh: 'data: a model made elsewhere, packed by tools/glb-to-parts.mjs; never written by hand',
    plant: 'a tree\'s wood or leaves, a rock: what the kits pine, broadleaf, bare-tree, bush, grass and rock are made of; write the kit'
  },
  motions: {
    spin: '{ type: "spin", axis, speed }: turns about the object\'s x, y or z through its middle, whatever turn the part has (a fan turned to face front spins about "x"); a round part turns about its own axis when either letter names it; speed in turns per second (negative turns back); rests: "<part or group it carries>": it eases to a stop while a pointer is on that or a door it carries stands open, and turns on a little after (a turntable with a car to open)',
    slide: '{ type: "slide", axis, distance, period, phase, rod }: back and forth along the object\'s x, y or z (a round part: along its own axis when either letter names it); phase 0 to 1 shifts copies in time; rod: the connecting-rod length makes it move like a real piston',
    swing: '{ type: "swing", axis, angle, period, phase }: turns back and forth for good, angle degrees each way from how the part is written (a pendulum, a balance wheel, a rocker, a tail), as a sine: one full swing there and back every period seconds (default 2). Its axis goes as spin\'s does, so it is right inside a group turned any way. phase: a share of the period it is ahead (0.25: starts at the far end; 0.5: goes the other way first). stride: how far what carries a group travels in one swing there and back, in place of period: legs that go only while the animal does, and in step with the ground. Swings on one part add up',
    orbit: '{ type: "orbit", axis, center, speed }: travels round a point of its group',
    ride: '{ type: "ride", along: "rail" or ["left rail", "right rail"], period: 9, gravity: true, hold: 1.5, delay: 0 } follows one tube or the middle of two matching tubes; path: [[x, y, z], …] in place of along needs no tube (a sleigh, a bird); ramp: seconds it takes to get up to speed from rest; a closed path (closed: true) comes round again and waits hold seconds where it began. The origin rides the track facing +x. Period is travel time in seconds (or speed in laps per second), hold pauses at the highest point. A closed track repeats.',
    flow: '{ type: "flow", path or from/to, count, period, phase }: count copies travel the path (or from part A to part B) and loop, like bubbles rising or parcels on a belt; align: true turns each along its way, its own y pointing where it goes; phase: a share of the period it is ahead; closed: true joins the path\'s end to its start and the copies go round evenly for good, never fading (a track\'s links, a chain, a conveyor)',
    advance: '{ type: "advance", path or route, stagger, period, delay, after, loop }: the part or group (a whole crowd, a formation) travels once, over period seconds (default 6), and stays at the end; path: [[x, y, z], …] offsets from where it stands, in the scene\'s directions (boats run in to the beach); route: ["<part>", …] the places it goes, in order, by name: it crosses what it can stand on (a bridge, a road) and stops in front of what it cannot (a gate, a wall); stagger: seconds between a crowd\'s members, front first, each facing its way (people walk); delay: seconds it waits first; after: the part whose motion it waits to end; loop: true goes round again, fading out at the end and in at the start (aircraft flying over)',
    pivot: '{ type: "pivot", axis, angle, period, delay, after }: turns about the object\'s x, y or z through its middle (as spin does) by angle degrees and stays there (a drawbridge lifting, a lever thrown, a gate falling); once, over period seconds (default 2); near: instead of once, open while a person who walks in the model is within this distance and shut again behind them (a door: a group whose at is the hinge); press: the name of a part or group, or a list: it opens when somebody who walks there presses one of them, and shuts at the next press; delay: seconds it waits first; after: the part whose motion it waits to end',
    track: '{ type: "track", keys: [{ at: 0, by: [0, 5, 0] }, { at: 1.2, by: [0, 0, 0], turn: [0, 0, 90], scale: 1 }], smooth }: the part or group is led from key to key: at = the second, by = how far it is from where it stands (in its group\'s directions), turn = degrees about its own x, y and z (any number of turns), scale (0 hides it). A key keeps what it leaves out; straight between keys, or smooth: true for a bend; it holds before the first key and after the last. arrives: true on a group\'s track: second 0 is the moment the group is first seen, so a piece saved while somebody watches flies in. For a move that is worked out: a car, a rock, a piece that flies. helpers/drive.mjs and helpers/impact.mjs write them',
    pulse: '{ type: "pulse", amount, period, glow }: swells and settles; glow: true brightens it too'
  },
  materials: {
    copper: 'copper, bright when new; brass, gold and chrome likewise',
    brass: 'brass', gold: 'gold', chrome: 'chrome, a near mirror',
    aluminium: 'aluminium, bright and new: tubes, rims, arms (finish: "polished" a mirror, "brushed", "cast" an engine case)',
    'cast-iron': 'dark, rough cast iron (a stove, an anvil, a drain cover)',
    brick: 'laid bricks with joints set back, sized to the building',
    stone: 'laid stone blocks (finish: "smooth" for one piece of stone)',
    tiles: 'clay roof tiles in lapped rows down the slope',
    plaster: 'rough wall plaster',
    cloth: 'woven cloth (clothes, a sail, a curtain)',
    leather: 'grained leather', skin: 'a person\'s skin (any skin colour by color)',
    'wet-ground': 'earth or paving after rain, with puddles',
    'clear-glass': 'clear window glass one can see into (a shop, a lantern)',
    matte: 'soft matte finish (white, cream and unnamed parts)',
    satin: 'a satin coat (a coloured part with no material)',
    water: 'calm water with a glossy top (a sea, a river, a tank of water)',
    ground: 'sand, grass, soil, concrete: takes the light without a sheen (a board\'s ground tiles)',
    metal: 'polished metal (tint it with color: gold, copper, brass, steel)',
    'brushed-metal': 'brushed steel',
    steel: 'machined steel, a little satin',
    titanium: 'grey titanium',
    dark: 'dark metal (casings, engine parts)',
    bronze: 'bronze',
    hot: 'hot metal glowing orange from inside (a combustor, an exhaust, a forge)',
    plastic: 'moulded plastic with a dull shine',
    'glossy-plastic': 'new glossy moulded plastic or lacquer: mudguards, a tank, toys; color it',
    'new-rubber': 'a new black tyre; leave color off',
    rubber: 'dark soft rubber',
    glass: 'clear glass (tint it with color)',
    'tinted-glass': 'dark tinted glass (car windows, a canopy, visors)',
    wood: 'wood with grain',
    paper: 'matte paper or card',
    ceramic: 'glazed ceramic',
    glow: 'light-emitting (lamps, flames, sparks, signals)',
    crust: 'baked crust',
    crumb: 'soft bread crumb',
    'paint:<colour>': 'lacquered paint in that colour (car paint, toys, appliances)',
    planet: 'a world painted in code on a sphere: oceans, land, ice caps (set surface: { ocean, land, ice, water, seed })',
    clouds: 'a cloud layer for a slightly larger sphere round a planet (surface: { cover, seed }); spin it a little faster',
    atmosphere: 'a soft glow at the rim, for a sphere a little larger again round a planet (color sets the glow)'
  },
  surface: '{ ocean, land (colours), ice, water, cover (0 to 1), seed (a number; another seed, another world) } for planet and clouds',
  looks: 'a figure is drawn first as a blueprint: light lines on deep blue, hidden edges dashed, each part drawing itself in. "Render in colour" turns it into the full colour look (materials, light, shadow) and back; the sheet does that, the spec stays the same',
  film: '{ file, poster, from, near } on a box: its face to +z is a screen on which a film plays, silent and round and round, while somebody can see it. file: an .mp4 (H.264) or .webm beside the model file or in a folder below it, never an address; poster: a picture beside it (.jpg, .png, .webp), shown until the film runs and in a GLB; from: the second of the film that belongs to second 0 of the model (may be below 0); near: how close one must be before it is loaded. Pictures and films of the model show the very frame that belongs to their moment. lamp says what light falls from it',
  surrounds: 'true on a part or a group: what lies round the model (hills, a wood, the ground far out). Drawn, lit and walked on like the rest, but no view is made to hold it, and nobody zooms out past it',
  flicker: `"${FLICKERS.join('" | "')}" or 0 to 1, on a glow part or a group with lamps in it: the light is never quite steady, and what it lights goes with it (bulb: hardly seen, tube: a rare dip, 1: a bad wire); every lamp has its own`,
  lamp: '{ beam, aim, reach, bright } on a glow part or a group with lamps in it: beam the width of its cone in degrees (45: a clear pool on wall and floor; left out: a wide soft one), aim the way that cone points in the part\'s own space (left out: down; a headlight: [1, -0.05, 0]), reach how far it lights, bright times its ordinary light (0.5: a dim one beside the main one; 0: it looks lit and lights nothing)',
  shadow: 'false on a part or a group: it throws no shadow (a gate or a sign overhead that would darken what one has come to see)',
  backdrop: 'true on a part or a group: the place the model stands in (a wall, a window, a shelf), behind it in a film. It is not framed, throws no shadow and lights nothing, and is not drawn from its far side',
  wire: '"edges" (default: crisp edges and the outline, like an engineering drawing), "fine" (a curved part shows its whole wireframe grid, like a 3D viewport) or "none"; on a part, a group, or the whole figure',
  colors: Object.keys(FIGURE_COLORS),
  cut: '{ of?: part name or list of names, open: "near" | "far" | "left" | "right" | "top" | "bottom" | [x, y, z], at, appear, hatch }: opens through the named casing and slices every part marked cut: true and shows the inside; open names the side that is taken away ("near": the side toward the viewer)',
  view: '{ yaw, pitch, turn: "spin" | "sway" | "still", zoom, target, from, fov }: the first view and the idle motion. from [x, y, z] with target [x, y, z] (and fov): the live viewer opens as seen from there, for a place one stands in the middle of. zoom: 1 frames the whole figure, 2 is twice as close, 0.5 twice as far (0.25 to 4); target: a part\'s id or name (the camera frames that part) or [x, y, z] (the camera turns round that point)',
  mode: '"teach" (default: a scene of many parts, labels, built in time with the voice) or "showpiece" (one beautiful object for a website or a slide: no labels, no pen outline unless outline: true, studio light, a slow turn, a transparent background)',
  outline: 'true draws the pen outline on a showpiece too',
  snow: 'true, or { amount: 0 to 1, size: 1, fall: 0.55, wind: [x, 0, z] } (heights of a person a second): snow falls through the whole scene, lit by its lamps, dry under roofs',
  reflects: 'true on a polished part (chrome, a glass ball): it shows what really stands round it',
  light: '"dark" (default: lamps that ride with the viewer, over the page\'s dark backdrop), "studio" (a bright photo studio for pictures of a product: pale floor, soft shadows), "evening" (a low warm sun and haze, for the open air), "dusk" (the blue hour: snow, lit windows and lamps that glow) or "night" (moonlight; the model\'s own glow parts light what is near them)',
  stage: 'every figure stands on a stage that turns with it: a drafting turntable with tick marks in the blueprint, a soft studio floor with a contact shadow in colour. false: no stage (things in space; a figure with a planet in it has none unless it says stage: true)',
  objects: '[{ name, parts: [ … ], at, turn, scale, move, main, attach, axis }]: a scene of separate things (a submarine and a squid, a cat and a ball). Each object is placed by its box so it never sits inside another; without at, objects stand side by side. main: true marks the subject (the first object otherwise); the others are scaled to read beside it unless they give scale. A move on the object moves all of it, relative to the stage; a path or an orbit that would pass through another object is routed round it. Use objects for separate things; use parts and groups for the pieces of one thing',
  axis: '"x" | "y" | "z" on an object: its centre line, for round parts set on a part with no line of its own (a box); a round part or a loft already has one (a loft runs along x, a cylinder or cone along its height, a ring through its hole)',
  attach: '{ to: "<object or part name>", contact: "touches" | "sits-on" | "wraps", at: [x, y, z] }: this object touches another and goes where it goes. touches: its origin at "at" in the other\'s space (beside it on the right without at); sits-on: on top of it ("at" shifts it across the top); wraps: its origin at the other\'s centre ("at" shifts it), so write its arms or coils round that point (a squid on a hull, a snake round a branch)',
  kit: `{ kit: "${KIT_NAMES.join('" | "')}", name, count, area: [width, depth], formation, seed, every, at, turn, scale, color, appear, label, move }: many small things built from basic shapes, drawn cheaply (each piece once for all the copies). every: seconds between rows (0.5 to 2), so the crowd streams in row by row instead of all at once. Kits share one toy scale (a person is 1 tall), face +x and stand on y = 0. Copies never stand inside each other (a cramped area is widened; one far too small for them shrinks them to fit). Edit the kit (its count, area, colour, move), not its pieces`,
  kits: Object.fromEntries(KIT_NAMES.map(name => [name, KITS[name].about])),
  nature: `pine, broadleaf, bare-tree, bush, grass and rock also take seed (another seed, another tree), height (scene units), top: "moss" | "snow", color, wind: [x, y, z] (about 1: a breeze) and form (rock: boulder, slab, cliff, stones; bare-tree: dead; pine: fir, a full one with boughs to the ground, for Christmas). With count each copy is turned and sized its own way: { kit: "pine", count: 60, area: [40, 30], formation: "scatter", seed: 4 }`,
  figure: `a person kit also takes pose: "${POSES.join('" | "')}" and hold: "${HOLDS.join('" | "')}" (or two, one per hand: ["sword", "shield"]); it walks by itself whenever it travels (an advance or a flow on it), each copy out of step with the next; fall plays once on its beat`,
  effect: `{ name, effect: "${EFFECT_NAMES.join('" | "')}", on: "<part>" (it sits where it belongs on that part and takes its size from it) or at: [x, y, z] or between: [[x, y, z], [x, y, z]] (along a line), size (scene units), amount (0 to 1, how thick), duration (seconds), wind: [x, y, z] (how far the air carries it a second, in the scene\'s directions), trail: [[second, x, y, z, 0 to 1], …] (where its source is and how thick it comes: what is left behind stays where it was; 0 and the time outside it give nothing: dust from a sliding wheel, smoke behind a rocket), appear }: smoke, steam, fire, fog, rain, dust, sparks, spray and mist run on; splash, blast and mushroom play once on their beat`,
  effects: Object.fromEntries(EFFECT_NAMES.map(name => [name, EFFECTS[name].about])),
  waterAssemblies: ['basin', 'waterfall', 'fill'],
  stream: `{ name, stream: "${STREAM_KINDS.join('" | "')}", path: [[x, y, z], …], count, period, radius, color }: stuff moving along a way (water round a pipe, current in a wire, air through an engine, data along a cable, heat): drawn as the way itself, faint, and a steady train of count small things on it, turned along it; period: seconds for one lap`,
  streams: STREAM_KINDS,
  mark: `{ mark: "pin", name, at: [x, y, z], color, label, ripple, flag }: a pin standing on the ground (a thin stem, a glowing head or with flag: true a flag, a ring where it stands); with ripple it sets the ground rippling out from it when it appears. Also route, zone, target and unit (way, corners, …)`,
  way: `{ mark: "route", name, way: [[x, z], …], style, color, arrow, text, label }: a glowing line laid along the ground (over a terrain's hills and through its valleys). style: "route" (amber, an arrow at its end unless arrow: false), "road", "border" (dashed) or "river"; text: words written on the ground along it`,
  corners: `{ mark: "zone", name, corners: [[x, z], …] } or { mark: "zone", name, at, radius }: an area of the ground, its outline hovering just over it and a soft glow inside (a battlefield, a district, a flood zone)`,
  target: `{ mark: "target", name, at, radius, ripple }: rings flat on the ground round a dot (where something lands or strikes)`,
  unit: `{ mark: "unit", name, kit, at: [x, y, z] }: a kit drawn as a glowing see-through sketch hovering y over its place, a line down to a ring on the ground (a map's units: a plane, a tank, a boat)`,
  marks: MARK_KINDS,
  ripple: `"${RIPPLE_KINDS.join('" | "')}" or { kind, strength (0 to 1), speed, reach, count, delay }: on any part, group, kit or mark, a ripple runs out across the ground from it when it appears (shock: one sharp ring, an explosion; wave: a rolling train of crests, water; pulse: soft rings to point at it). What stands on the ground rises and falls as it passes`,
  ripples: RIPPLE_KINDS,
  formations: 'grid (rows, the default), scatter (rows loosened, each turned a little: a crowd), line (one row along the longer side of the area), vee (a leader in front at +x and two arms behind: aircraft)',
  spread: '{ count, area: [width, depth], formation, seed, every }: copies of one part spread over the ground round where it stands (trees in a wood, posts along a beach); every: seconds between rows as they arrive',
  board: '{ size: [width, depth], at: [x, z], thickness, color, regions: [{ name, from: [x, z], to: [x, z], color, label, appear }] }: a flat board the whole scene stands on, its top at y = 0 (stand things on y = 0); regions are flat tiles of ground on it (sea, sand, grass, a road). A scene on a board turns as a whole. appear: the beat the board arrives on; a grounded scene (vehicles, buildings, a battle) gets its board first, a floating or flying hero (a submarine, a plane) comes alone and large first, and its board later pulls the camera back to show the world',
  hardware: HARDWARE_VOCABULARY, // the electronics bench (circuit.mjs): its kinds, holes, pins, wires and checks
  get limits () { return { parts: LIMITS.nodes, copies: LIMITS.instances, beats: LIMITS.beats, objects: LIMITS.objects, crowd: LIMITS.crowd, puffs: EFFECT_LIMIT } }
})

const pathText = path => path.filter(key => key !== 'solid').reduce((text, key) => typeof key === 'number' ? `${text}[${key}]` : `${text}.${key}`, 'figure')

/**
 * A list over its cap inside a "one of" (one motion, or a bounded list). zod reports the list's own complaint until
 * 4.6.5; from 4.6.7 it reports a bare "Invalid input" and carries the list's complaint inside. The error here must not
 * depend on which: the list's complaint is read back out. Only this one case: exactly one branch that complains of
 * the list's length and nothing else, every other branch refusing the value's kind outright. Any other "one of"
 * complaint is left exactly as the library gives it.
 */
function listCapInside (issue) {
  if (issue?.code !== 'invalid_union' || !Array.isArray(issue.errors)) return issue
  const atRoot = inner => !(inner?.path || []).length
  const lengthOnly = branch => Array.isArray(branch) && branch.length > 0 && branch.every(inner => inner?.code === 'too_big' && inner.origin === 'array' && atRoot(inner))
  const wrongKind = branch => Array.isArray(branch) && branch.length > 0 && branch[0]?.code === 'invalid_type' && atRoot(branch[0])
  const caps = issue.errors.filter(lengthOnly)
  if (caps.length !== 1 || !issue.errors.every(branch => lengthOnly(branch) || wrongKind(branch))) return issue
  return { ...caps[0][0], path: issue.path || [] }
}

// ---- real cutting (solid.mjs) -----------------------------------------------------------------------------------
const SOLID_WORDS = Object.freeze(['join', 'intersect', 'cut'])
const SOLID_DEPTH = 4 // a cutter that is itself cut, and so on
const isShaped = value => isNode(value) && (value.shape !== undefined || Array.isArray(value.group))
/** A node's cut, join and intersect gathered in `solid` (a list, or one shape). cut: true, "hole" and { axis, at } stay the see-inside kind. */
function readSolid (node) {
  if (node.join === undefined && node.intersect === undefined && !Array.isArray(node.cut) && !isShaped(node.cut)) return node
  const { join, intersect, cut, solid: before, ...rest } = node
  const solid = { ...before }
  const list = value => Array.isArray(value) ? value : [value]
  if (join === true || join === false) solid.weld = join
  else if (join !== undefined) { solid.join = list(join); delete solid.weld }
  if (intersect !== undefined) solid.intersect = list(intersect)
  if (Array.isArray(cut) || isShaped(cut)) solid.cut = list(cut)
  else if (cut !== undefined) rest.cut = cut
  for (const word of SOLID_WORDS) if (Array.isArray(solid[word]) && !solid[word].length) delete solid[word]
  if (Object.values(solid).some(Boolean)) rest.solid = solid
  return rest
}

// What a cutter cannot say, and why.
const NOT_ON_CUTTERS = Object.freeze({
  move: 'a cutter does not move on its own; put move on the part it cuts', motion: 'a cutter does not move on its own; put move on the part it cuts', on: 'a cutter is placed with at, from the middle of the part it cuts', link: 'a cutter cannot follow other parts; use between',
  kit: 'a kit cannot cut', effect: 'an effect cannot cut', stream: 'a stream cannot cut', mark: 'a mark cannot cut', liquid: 'water cannot cut', cut: 'inside a cut, cut is a list of shapes'
})
/** What is wrong with a part's join, intersect and cut: a sentence starting with the field, or null. */
function solidProblem (node, depth = 1) {
  const { solid } = node
  if (solid.weld && !node.group) return '.join: true is for a group (its parts become one solid); on a part, list the shapes to join'
  if (solid.join && node.group) return '.join: on a group, write join: true and put every shape in the group'
  if (node.kit || node.effect || node.stream || node.mark || node.liquid) return ': only shapes and groups can be cut, joined or intersected'
  if (node.link) return ': a linked rod changes its length as it moves, so it cannot be cut'
  if (depth > SOLID_DEPTH) return `: cuts inside cuts go ${SOLID_DEPTH} deep at most`
  let shapes = 0
  const each = (tools, path, copies) => {
    for (const [i, tool] of tools.entries()) {
      const here = `${path}[${i}]`
      for (const [field, why] of Object.entries(NOT_ON_CUTTERS)) if (tool[field] !== undefined && tool[field] !== false) return `${here}.${field}: ${why}`
      if (tool.repeat && !tool.repeat.step && !tool.repeat.turn) return `${here}.repeat: needs step ([x, y, z] between copies)`
      const many = copies * copiesOf(tool)
      if (tool.group) {
        if (tool.shape !== undefined) return `${here}: a group has no shape (give the shape to a part inside it)`
        if (!tool.group.length) return `${here}.group: is empty`
        const problem = each(tool.group, `${here}.group`, many)
        if (problem) return problem
      } else {
        if (tool.shape === undefined) return `${here}: needs a shape (${SHAPES.join(', ')}) or a group`
        const problem = shapeProblem(tool)
        if (problem) return `${here}${problem}`
        shapes += many
        if (shapes > LIMITS.cutters) return `${here}: more than ${LIMITS.cutters} cutters on one part`
      }
      if (tool.solid) { const problem = solidProblem(tool, depth + 1); if (problem) return `${here}${problem}` }
    }
    return null
  }
  for (const word of SOLID_WORDS) if (solid[word]) { const problem = each(solid[word], `.${word}`, 1); if (problem) return problem }
  return null
}

/** The figure's first problem as one plain sentence ("figure.parts[2].size: …"). */
export function plainIssue (issue) {
  issue = listCapInside(issue)
  const where = pathText(issue.path || [])
  let message = String(issue.message || 'is not valid').replace(/^Invalid input: /, '')
  if (issue.code === 'too_big' && issue.origin === 'array') message = `has too many entries (at most ${issue.maximum})`
  if (issue.code === 'too_big' && issue.origin === 'number') message = `is too big (at most ${issue.maximum})`
  if (issue.code === 'too_big' && issue.origin === 'string') message = `is too long (at most ${issue.maximum} characters)`
  if (issue.code === 'too_small' && issue.origin === 'number') message = issue.inclusive === false ? `must be more than ${issue.minimum}` : `is too small (at least ${issue.minimum})`
  if (issue.code === 'too_small' && issue.origin === 'array') message = `needs at least ${issue.minimum} ${issue.minimum === 1 ? 'entry' : 'entries'}`
  return `${where}: ${message}`
}

const need = (node, fields) => fields.filter(field => node[field] === undefined)
const pointsProblem = (points, min, what) => {
  if (!Array.isArray(points)) return `needs ${what}`
  if (points.length < min) return `${what} needs at least ${min} points`
  if (points.length > LIMITS.points) return `${what} has more than ${LIMITS.points} points`
  return null
}
const distance3 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])

/** Shape rules zod's object shape cannot say: which sizes each shape needs. Returns a sentence or null. */
function shapeRequirements (node) {
  if (!SHAPES.includes(node.shape)) return `.shape: "${node.shape}" is not a shape; use one of: ${SHAPES.join(', ')}`
  if ((node.between || node.link) && !BETWEEN_SHAPES.includes(node.shape)) return `: between and link work on ${BETWEEN_SHAPES.join(', ')} only`
  if (node.axis && (node.between || node.link)) return ': axis cannot accompany between or link'
  if (node.between && node.link) return ': use between or link, not both'
  if (node.between && distance3(...node.between) < 1e-6) return '.between: needs two different points'
  const stretched = Boolean(node.between || node.link)
  switch (node.shape) {
    case 'box': case 'wedge': case 'blade': return node.size === undefined ? ': needs size: [width, height, depth]' : null
    case 'sphere': return node.radius === undefined && node.size === undefined ? ': needs radius (or size: [x, y, z])' : null
    case 'cylinder': {
      if (node.height === undefined && !stretched) return ': needs height (or between: [[x, y, z], [x, y, z]])'
      if (node.radius === undefined && node.radiusTop === undefined && node.radiusBottom === undefined) return ': needs radius (or radiusTop and radiusBottom)'
      return null
    }
    case 'cone': {
      const missing = need(node, stretched ? ['radius'] : ['radius', 'height'])
      return missing.length ? `: needs ${missing.join(' and ')}` : null
    }
    case 'torus': return node.radius === undefined ? ': needs radius (and tube, its thickness)' : null
    case 'capsule': return node.radius === undefined ? ': needs radius (and length, the straight middle)' : null
    case 'lathe': {
      const problem = pointsProblem(node.profile, 2, 'profile: [[radius, y], …]')
      if (problem) return `.profile: ${problem}`
      return node.profile.some(([r]) => r < 0) ? '.profile: radii must be 0 or more' : null
    }
    case 'tube': {
      const problem = pointsProblem(node.path, 2, 'path: [[x, y, z], …]')
      if (problem) return `.path: ${problem}`
      return node.radius === undefined ? ': needs radius' : null
    }
    case 'loft': {
      const sections = node.sections
      if (!Array.isArray(sections)) return ': needs sections: [{ x, width, height }, …]'
      if (sections.length < 2) return '.sections: needs at least 2 sections'
      if (sections.length > LIMITS.sections) return `.sections: more than ${LIMITS.sections} sections`
      const xs = sections.map(s => s.x).sort((a, b) => a - b)
      for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] < 1e-4) return `.sections: two sections share x ${xs[i]}; give each its own place along x`
      return sections.some(s => s.width > 0 && s.height > 0) ? null : '.sections: at least one section needs a width and a height'
    }
    case 'extrude': {
      if (typeof node.svg === 'string') {
        if (node.depth === undefined) return ': needs depth'
        return pathLoops(node.svg, 2).length ? null : '.svg: draws no closed shape; give SVG path data such as "M 0 0 L 100 0 L 50 80 Z"'
      }
      const problem = pointsProblem(node.outline, 3, 'outline: [[x, y], …]')
      if (problem) return `.outline: ${problem}`
      if (node.depth === undefined) return ': needs depth'
      if ((node.holes || []).length > LIMITS.holes) return `.holes: more than ${LIMITS.holes} holes`
      for (const hole of node.holes || []) { const bad = pointsProblem(hole, 3, 'each hole'); if (bad) return `.holes: ${bad}` }
      return null
    }
    case 'pipe': {
      if (node.radius === undefined) return ': needs radius (its outside) and innerRadius (its hole)'
      if (node.height === undefined && !stretched) return ': needs height (or between: [[x, y, z], [x, y, z]])'
      return node.innerRadius !== undefined && node.innerRadius >= node.radius ? '.innerRadius: must be less than radius (the hole is inside the pipe)' : null
    }
    case 'gear': return node.radius === undefined ? ': needs radius (to its tooth tips) and teeth' : null
    case 'spring': {
      if (node.radius === undefined) return ': needs radius (of the coil)'
      return node.height === undefined && !stretched ? ': needs height (or between or link)' : null
    }
    case 'weld': {
      if (node.radius !== undefined && node.path === undefined) return null
      const problem = pointsProblem(node.path, 2, 'radius (round a joint) or path: [[x, y, z], …]')
      return problem ? `.path: ${problem}` : null
    }
    case 'thread': return node.radius === undefined ? ': needs radius' : node.height === undefined && !stretched ? ': needs height (or between)' : null
    case 'bolt': case 'nut': return node.radius === undefined ? ': needs radius (of the bolt)' : null
    case 'arrow': {
      const problem = pointsProblem(node.path, 2, 'path: [[x, y, z], …]')
      return problem ? `.path: ${problem}` : null
    }
    case 'polyhedron': {
      if (node.radius === undefined) return ': needs radius (to its corners)'
      return node.faces !== undefined && !POLYHEDRON_FACES.includes(node.faces) ? `.faces: use ${POLYHEDRON_FACES.join(', ')}` : null
    }
    case 'blob': {
      const parts = (node.balls?.length || 0) + (node.sticks?.length || 0)
      if (parts > BLOB_PARTS) return `: at most ${BLOB_PARTS} balls and sticks`
      return parts === 0 && node.radius === undefined && node.size === undefined ? ': needs balls: [[x, y, z, radius], …] (and sticks) for a soft body, or radius (or size: [x, y, z]) for a lumpy ball' : null
    }
    case 'plant': return node.plant === undefined ? ': write a kit instead (pine, broadleaf, bare-tree, bush, grass, rock)' : null
    case 'mesh': { const bad = meshProblem(node.data); return bad ? `.data: ${bad}` : null }
    case 'patch': {
      const { rows, sheets } = node
      if (sheets) {
        if (rows) return ': rows (one sheet) or sheets (several), not both'
        if (!sheets.length || sheets.some(own => own.length < 2 || own.some(row => row.length < 2))) return '.sheets: [rows, rows, …], each at least 2 rows of at least 2 points'
        const count = sheets.reduce((sum, own) => sum + own.reduce((n, row) => n + row.length, 0), 0)
        return count > SKIN_POINTS ? `.sheets: ${count} points; at most ${SKIN_POINTS}` : null
      }
      if (!Array.isArray(rows) || rows.length < 2) return ': needs rows: [[[x, y, z], …], …], at least 2 rows of at least 2 points'
      if (rows.length > PATCH_SIDE || rows.some(row => row.length > PATCH_SIDE)) return `.rows: at most ${PATCH_SIDE} rows of ${PATCH_SIDE} points`
      return rows.some(row => row.length < 2) ? '.rows: each row needs at least 2 points' : null
    }
  }
  return null
}

function shapeProblem (node) {
  const text = `shape ${JSON.stringify(node)}`
  if (passed.get(text)) return null
  const schema = Object.hasOwn(shapeParameterSchemas, node.shape) ? shapeParameterSchemas[node.shape] : null
  if (!schema) return `.shape: "${node.shape}" is not a shape; use one of: ${SHAPES.join(', ')}`
  const result = schema.safeParse(node)
  if (result.success) passed.set(text, true)
  return result.success ? null : result.error.issues[0].message
}

/** Has every part of a figure read (readNodes keeps it), a few at a time. */
export function * readAhead (figure) {
  const all = []
  const visit = list => { for (const node of list || []) { all.push(node.group ? { ...node, group: [] } : node); visit(node.group) } }
  visit(figure.parts)
  for (let n = 0; n < all.length; n += 8) { readNodes(all.slice(n, n + 8)); yield }
}
/** A list of parts as figureSchema would read it, each node by itself and only when it is new; null when one is wrong. */
function readNodes (list) {
  const out = []
  for (const node of list) {
    if (!isNode(node)) return null
    const inside = Array.isArray(node.group)
    const own = inside ? { ...node, group: [] } : node
    const text = `node ${JSON.stringify(own)}`
    let read = passed.get(text)
    if (read === undefined) {
      const result = nodeSchema.safeParse(own)
      if (!result.success) return null
      read = JSON.stringify(result.data)
      passed.set(text, read)
    }
    const data = JSON.parse(read)
    if (inside && !(data.group = readNodes(node.group))) return null
    out.push(data)
  }
  return out
}
/** figureSchema's reading of a figure. What is wrong with one is said by the whole check. */
function readWhole (figure) {
  if (Array.isArray(figure.parts) && figure.parts.length <= LIMITS.nodes) {
    const parts = readNodes(figure.parts)
    const rest = parts && figureSchema.safeParse({ ...figure, parts: [] })
    if (rest?.success) { rest.data.parts = parts; return rest }
  }
  return figureSchema.safeParse(figure)
}

/** A node's motions as a list (`move` may be one motion or several). */
export const motionsOf = node => node.move ? (Array.isArray(node.move) ? node.move : [node.move]) : []
const flowCount = node => motionsOf(node).find(m => m.type === 'flow')?.count ?? (motionsOf(node).some(m => m.type === 'flow') ? 6 : 1)
const copiesOf = node => (node.repeat?.count || 1) * (node.around?.count || 1) * (node.mirror ? 2 : 1) * flowCount(node) * (node.spread?.count || 1)

/** A name as an id is made from it ("Main gate" → "main-gate"), so a route or an after finds a part either way. */
export const placeSlug = text => String(text).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
/** Whether `places` (names, ids and their slugs, lower case) has the part a route or an after names. */
const knows = (places, name) => places.has(String(name).toLowerCase()) || places.has(placeSlug(name))

/** The story's fields on one motion (route, stagger): a sentence (starting with the field) or null. `after` is afterProblem's. */
function storyProblem (motion, places) {
  if (motion.type !== 'advance') {
    if (motion.route) return '.route: goes with an advance (the way it goes, by the names of parts)'
    if (motion.stagger !== undefined) return '.stagger: goes with an advance (a crowd or a row setting off one after another)'
    return null
  }
  if (motion.route && motion.path) return ': an advance takes path or route, not both'
  if (motion.route && motion.loop) return '.route: a route is walked once; leave out loop'
  if (motion.stagger !== undefined && motion.loop) return '.stagger: goes with an advance walked once; leave out loop'
  for (const [i, stop] of (motion.route || []).entries()) {
    if (typeof stop === 'string' && !knows(places, stop)) return `.route[${i}]: no part is named "${stop}"; use a part's name or id, or [x, y, z]`
  }
  return null
}

/**
 * Every `after` in the scene (collected by the walk: { node, motion, where, above }): it names a part there, not its own,
 * that moves (itself, something in it, or a group it is in), and the waits never make a ring. A sentence or null.
 */
function afterProblem (figure, afters) {
  if (!afters.length) return null
  const find = name => {
    const want = String(name).toLowerCase()
    const slug = placeSlug(name)
    let hit = null
    const walk = (list, above) => {
      for (const node of list) {
        if (hit) return
        if (node.id?.toLowerCase() === want || node.name?.toLowerCase() === want || (node.name && placeSlug(node.name) === slug) || (node.id && node.id.toLowerCase() === slug)) { hit = { node, above }; return }
        if (node.group) walk(node.group, [...above, node])
      }
    }
    walk(figure.parts, [])
    return hit
  }
  // A ripple (a blast's shock) happens once too: it can be waited for.
  const moves = node => motionsOf(node).length > 0 || Boolean(node.ripple) || (node.group || []).some(moves)
  const waits = new Map() // node → the node it waits for
  for (const { node, motion, where, above } of afters) {
    const target = find(motion.after)
    if (!target) return `${where}.after: no part is named "${motion.after}"`
    if (target.node === node) return `${where}.after: a motion cannot wait for its own part`
    if (!moves(target.node) && !target.above.some(group => motionsOf(group).length) && !above.includes(target.node)) return `${where}.after: "${motion.after}" has no motion to wait for; give it its motion first (or in the same line)`
    waits.set(node, target.node)
  }
  for (const { node, where } of afters) {
    let at = node
    for (let steps = 0; steps <= afters.length; steps++) {
      at = waits.get(at)
      if (!at) break
      if (at === node) return `${where}.after: these motions wait for each other in a ring; one of them has to go first`
    }
  }
  return null
}

/** One motion's own rules. Returns a sentence (starting with the field) or null. */
function motionProblem (motion, names, places, byId) {
  if (!MOTIONS.includes(motion.type)) return `.type: "${motion.type}" is not a motion; use one of: ${MOTIONS.join(', ')}`
  const story = storyProblem(motion, places)
  if (story) return story
  switch (motion.type) {
    case 'slide': {
      if (!(motion.distance > 0)) return ': a slide needs distance (how far it travels, end to end)'
      if (motion.rod !== undefined && motion.rod <= motion.distance / 2) return '.rod: must be longer than half the distance'
      return null
    }
    case 'swing': return motion.angle ? null : ': a swing needs angle (degrees it turns each way from the middle)'
    case 'pivot':
      if ((motion.near !== undefined || motion.press !== undefined) && (motion.after || motion.delay)) return '.near: a pivot that waits for a visitor takes no delay or after'
      return motion.angle ? null : ': a pivot needs angle (degrees it turns, then stays)'
    case 'advance': {
      if (motion.route) return null
      if (!motion.path) return ': an advance needs path: [[x, y, z], …] (offsets from where it stands; [0, 0, 0] first to start there) or route: ["<part>", …] (the places it goes, by name)'
      if (motion.path.length < 2) return '.path: needs at least 2 points'
      return motion.path.length > LIMITS.points ? `.path: more than ${LIMITS.points} points` : null
    }
    case 'track': {
      if (!motion.keys) return ': a track needs keys: [{ at: 0, by: [x, y, z], turn: [x, y, z], scale }, …] (at: its second; by: how far from where the part stands)'
      const late = motion.keys.findIndex((key, k) => k && key.at <= motion.keys[k - 1].at)
      return late > 0 ? `.keys: key ${late + 1} (at ${motion.keys[late].at}) does not come after the one before it` : null
    }
    case 'ride': {
      if (motion.path) return motion.path.length < 2 ? '.path: needs at least 2 points' : (motion.path.length > LIMITS.points ? `.path: more than ${LIMITS.points} points` : null)
      if (!motion.along) return '.along: a ride needs the name or id of one tube or a pair of tubes (or path: [[x, y, z], …])'
      const rails = [motion.along].flat().map(name => byId.get(name.toLowerCase()) || names.get(name.toLowerCase()))
      if (rails.some(node => node?.shape !== 'tube' || !node.path)) return '.along: each rail must name an existing tube with a path'
      if (rails.length === 2 && rails[0].path.length !== rails[1].path.length) return '.along: both tubes need the same number of path points'
      if (motion.speed !== undefined && motion.speed <= 0) return '.speed: a ride needs a positive number of laps per second'
      return null
    }
    case 'flow': {
      if (motion.path) return motion.path.length < 2 ? '.path: needs at least 2 points' : (motion.path.length > LIMITS.points ? `.path: more than ${LIMITS.points} points` : null)
      if (!motion.from || !motion.to) return ': a flow needs path: [[x, y, z], …] or from and to (two part names)'
      for (const key of ['from', 'to']) if (!names.has(motion[key].toLowerCase())) return `.${key}: no part is named "${motion[key]}"`
      return motion.from.toLowerCase() === motion.to.toLowerCase() ? '.to: must name a different part' : null
    }
  }
  return null
}

/**
 * Walks the tree (objects already turned into groups): names, nesting, counts, motions, links, attachments. `origins`
 * gives each top-level node's path as written (figure.parts[i] or figure.objects[j]), so a sentence names the field
 * the agent wrote. Returns a plain sentence or null.
 */
function treeProblem (figure, origins = null) {
  const names = new Map()
  const byId = new Map()
  const places = new Set() // what a route or an after may name: names, ids, and the ids names make
  const collect = list => {
    for (const node of list) {
      if (node.name) { names.set(node.name.toLowerCase(), node); places.add(node.name.toLowerCase()); places.add(placeSlug(node.name)) }
      if (node.id) { byId.set(node.id.toLowerCase(), node); places.add(node.id.toLowerCase()) }
      if (node.group) collect(node.group)
    }
  }
  collect(figure.parts)
  const afters = [] // every motion that waits for another part's (afterProblem, once the tree is walked)
  const seen = new Set()
  const ids = new Set()
  let nodes = 0
  let instances = 0
  const walk = (list, pathFor, depth, multiplier, inKit = false, above = []) => {
    if (depth > LIMITS.depth) return `${pathText(pathFor(0).slice(0, -1))}: groups are nested more than ${LIMITS.depth} deep`
    for (let i = 0; i < list.length; i++) {
      const node = list[i]
      const path = pathFor(i)
      const here = pathText(path)
      if (node.actor && (depth || node.object)) return here + ': put acting people directly in parts so they share the set coordinates'
      if (node.actor && (node.move || node.repeat || node.mirror || node.around)) return here + ': an actor needs one mark and one act list'
      nodes++
      if (nodes > LIMITS.nodes) return `figure: more than ${LIMITS.nodes} parts and groups`
      if (node.id) {
        const key = node.id.toLowerCase()
        if (ids.has(key)) return `${here}.id: "${node.id}" is used twice; every part and group needs its own id`
        ids.add(key)
      }
      if (node.name) {
        const key = node.name.toLowerCase()
        if (seen.has(key)) return `${here}.name: "${node.name}" is used twice; every part, group and object in the scene needs its own name`
        seen.add(key)
      }
      const fault = node.assemble && assemblyFault(node)
      if (fault) return `${here}.assemble${fault}`
      if (node.basin || node.waterfall) {
        if (node.shape || node.kit || node.stream || node.effect || (node.basin && node.waterfall)) return `${here}: choose one water assembly, without shape, kit, stream or effect`
        if (node.axis || node.between || node.link) return `${here}: water assemblies use a local +Y vertical; place their group with at/turn`
      }
      if (node.liquid && (!node.shape || node.group)) return `${here}.liquid: belongs to a water surface shape`
      const motions = motionsOf(node)
      for (let m = 0; m < motions.length; m++) {
        const where = `${here}.move${Array.isArray(node.move) ? `[${m}]` : ''}`
        const problem = motionProblem(motions[m], names, places, byId)
        if (problem) return `${where}${problem}`
        if (motions[m].after !== undefined) afters.push({ node, motion: motions[m], where, above })
      }
      const rides = motions.filter(m => m.type === 'ride')
      if (rides.length > 1) return `${here}.move: one ride per part`
      if (rides.length && node.object) return `${here}.move: put a ride on a part or group inside the object`
      if (rides.length && motions.some(m => m.type === 'flow')) return `${here}.move: choose a ride or a flow for this part`
      if (motions.filter(m => m.type === 'flow').length > 1) return `${here}.move: one flow per part`
      if (motions.filter(m => m.type === 'advance').length > 1) return `${here}.move: one advance per part`
      if (node.kit && node.shape !== undefined) return `${here}.shape: a kit has no shape (it is made of its own parts); leave out shape or kit`
      if (node.mark && (node.shape !== undefined || (node.kit && node.mark !== 'unit'))) return `${here}.mark: a mark is its own part (a pin); leave out shape and kit`
      if (node.mark === 'unit' && !node.kit) return `${here}.kit: a unit mark needs kit: one of ${KIT_NAMES.join(', ')}`
      if (node.mark === 'zone' && !node.corners && !node.radius) return `${here}.corners: a zone mark needs corners: [[x, z], …] (three or more), or at and radius`
      if (node.mark === 'route' && !node.way) return `${here}.way: a route mark needs way: [[x, z], …] (two points or more)`
      if ((node.pose !== undefined || node.hold !== undefined) && !(node.kit && KITS[node.kit]?.walks)) return `${here}.${node.pose !== undefined ? 'pose' : 'hold'}: goes with a figure kit (kit: "person")`
      if (node.effect) {
        if (node.shape !== undefined || node.kit || node.stream || node.group) return `${here}.effect: an effect is its own part (put it on a part with on, at a point with at, or along a line with between); leave out shape, kit and group`
        if (Array.isArray(node.size)) return `${here}.size: an effect's size is one number (scene units: how wide the smoke, how big the blast, how tall the mushroom)`
        if (node.between && distance3(...node.between) < 1e-6) return `${here}.between: needs two different points`
        if (node.between && node.on !== undefined) return `${here}.between: on or between, not both`
        if (node.trail) {
          if (EFFECTS[node.effect].once || ['fog', 'rain'].includes(node.effect)) return `${here}.trail: goes with an effect that runs on from a point (smoke, steam, dust, sparks, fire, mist, spray)`
          if (node.trail.some((row, k) => k && row[0] <= node.trail[k - 1][0])) return `${here}.trail: each point comes at a later second than the one before it`
        }
        if (!node.name) return `${here}: needs a name`
        continue
      }
      if (node.trail) return `${here}.trail: goes with effect`
      if (node.amount !== undefined || node.duration !== undefined) return `${here}.${node.amount !== undefined ? 'amount' : 'duration'}: goes with effect`
      if (node.repeat) {
        // A frozen row (frozen.mjs) carries the offsets settle.mjs found (repeat.row) instead of step or to.
        if (node.repeat.step === undefined && node.repeat.to === undefined && !(node.frozen && node.repeat.row)) return `${here}.repeat: needs step ([x, y, z] between copies) or, on a part with on, to (where along its side the row ends)`
        if (node.repeat.step !== undefined && node.repeat.to !== undefined) return `${here}.repeat: step or to, not both`
        if (node.repeat.to !== undefined && node.on === undefined) return `${here}.repeat.to: goes with on (a row along the side of the part it sits on, from along to to); without on, use step`
      }
      if (node.on === undefined) {
        if (node.side !== undefined) return `${here}.side: goes with on (the part it sits on), e.g. "on": "fuselage", "side": "${node.side}"`
        if (node.along !== undefined) return `${here}.along: goes with on and side (where along the part it sits on)`
        if (node.across !== undefined) return `${here}.across: goes with on and side (where across the part it sits on)`
      } else {
        if (node.between || node.link) return `${here}.on: a part placed between two points (or linked) is not also placed on a part; use one`
        if (node.object) return `${here}.on: an object is not placed on a part; attach it instead`
        if (node.name && node.on.toLowerCase() === node.name.toLowerCase()) return `${here}.on: a part cannot sit on itself`
        if (node.id && node.on.toLowerCase() === node.id.toLowerCase()) return `${here}.on: a part cannot sit on itself`
      }
      if (node.spread && node.mirror) return `${here}.mirror: a mirror would flip the whole spread; write the two sides as two parts`
      if (node.stream) {
        if (node.kit || node.shape !== undefined) return `${here}.stream: a stream is its own part (a path and what travels it); leave out shape and kit`
        const problem = pointsProblem(node.path, 2, 'path: [[x, y, z], …]')
        if (problem) return `${here}.path: ${problem} (the way the stream runs)`
        if ((node.count ?? 0) > LIMITS.flowCount) return `${here}.count: at most ${LIMITS.flowCount} travel one stream`
      } else if (node.period !== undefined) return `${here}.period: goes with stream (or inside a move)`
      // (A blob's seed is its own: which lumpy ball it is.)
      if (!node.kit && !node.stream) for (const key of ['count', 'area', 'formation', 'seed', 'every']) if (node[key] !== undefined && !(key === 'seed' && node.shape === 'blob')) return `${here}.${key}: goes with kit (a crowd of a kit); for copies of a part use spread: { count, area }`
      if (node.solid) { const problem = solidProblem(node); if (problem) return `${here}${problem}` }
      const copies = multiplier * copiesOf(node)
      if (node.object) {
        if (depth > 0 || !node.group) return `${here}.object: only a top-level group is an object (write it in objects: [ … ])`
        if (!node.name) return `${here}: an object needs a name`
        const attach = node.object.attach
        if (attach) {
          const target = attach.to.toLowerCase()
          if (!names.has(target)) return `${here}.attach.to: nothing in the scene is named "${attach.to}"`
          const own = new Set()
          const mine = l => { for (const n of l) { if (n.name) own.add(n.name.toLowerCase()); if (n.group) mine(n.group) } }
          mine([node])
          if (own.has(target)) return `${here}.attach.to: an object cannot attach to itself or its own parts`
        }
      }
      if (node.group) {
        if (node.shape !== undefined) return `${here}: a group has no shape (give the shape to a part inside it)`
        if (node.axis !== undefined) return `${here}.axis: goes on a shape (it lays a cylinder, cone or gear along x, y or z); turn a group with turn`
        if (!node.group.length) return `${here}.group: is empty`
        const key = node.object && origins ? 'parts' : 'group'
        // A kit's copies count twice each, however many pieces make one (a toy soldier has ten
        // pieces, and sixty of them are still sixty small things; the vertex cap still guards the drawing).
        const kitCopies = node.kit && KITS[node.kit] ? copies * (node.count || 1) * 2 : null
        if (kitCopies !== null) { instances += kitCopies; if (instances > LIMITS.instances) return `figure: more than ${LIMITS.instances} parts after repeat, around, mirror and flow` }
        const problem = walk(node.group, k => [...path, key, k], depth + 1, copies, kitCopies !== null || inKit, [...above, node])
        if (problem) return problem
        continue
      }
      if (node.shape === undefined) return `${here}: needs a shape (${SHAPES.join(', ')}) or a group`
      if (!node.name) return `${here}: needs a name`
      const problem = shapeProblem(node)
      if (problem) return `${here}${problem}`
      if (node.link) {
        for (const target of node.link) {
          if (!names.has(target.toLowerCase())) return `${here}.link: no part is named "${target}"`
          if (target.toLowerCase() === node.name.toLowerCase()) return `${here}.link: a part cannot link to itself`
        }
        if (copies !== 1) return `${here}.link: a linked rod cannot be repeated, mirrored or inside a repeated group; write each rod out`
      }
      if (!inKit) instances += copies
      if (instances > LIMITS.instances) return `figure: more than ${LIMITS.instances} parts after repeat, around, mirror and flow`
    }
    return null
  }
  const problem = walk(figure.parts, i => origins?.[i] || ['parts', i], 0, 1)
  if (problem) return problem
  return afterProblem(figure, afters) || attachCycle(figure, origins)
}

/** Objects attached in a ring (A to B, B to A) have nowhere to stand. Returns a sentence or null. */
function attachCycle (figure, origins) {
  const ownerOf = new Map() // any name inside an object → that object's name
  const objects = figure.parts.filter(node => node.object)
  for (const object of objects) {
    const walk = list => { for (const n of list) { if (n.name) ownerOf.set(n.name.toLowerCase(), object.name.toLowerCase()); if (n.group) walk(n.group) } }
    walk([object])
  }
  const next = new Map(objects.filter(o => o.object.attach).map(o => [o.name.toLowerCase(), ownerOf.get(o.object.attach.to.toLowerCase()) || null]))
  for (const start of next.keys()) {
    let at = start
    for (let steps = 0; steps <= objects.length; steps++) {
      at = next.get(at)
      if (!at) break
      if (at === start) {
        const index = figure.parts.findIndex(node => node.name?.toLowerCase() === start)
        return `${pathText(origins?.[index] || ['parts', index])}.attach: objects are attached to each other in a ring; one of them has to stand on its own`
      }
    }
  }
  return null
}

/**
 * The one form every reader sees, made from the figure as written. Pure, and the same however often it runs:
 *   - the board (board: { … }) becomes plain parts at the front, marked board: true: the slab, its top at y = 0
 *     (just under 0 when it has regions), and each region a flat tile with its top at y = 0;
 *   - each kit becomes a group of plain parts spread over its area (kits.mjs), named "<kit> <n>" when unnamed;
 *   - objects: [ … ] become top-level groups marked `object`, after the loose parts.
 * Returns { figure, origins }: origins gives each top-level node's path as written, so a sentence names the field.
 */
export function normalizeFigure (figure) {
  // `motion` is read as `move` (the agent may say either); the figure keeps `move`.
  if (mentionsMotion(figure.parts) || (figure.objects || []).some(o => o.motion !== undefined || mentionsMotion(o.parts))) {
    figure = { ...figure, parts: figure.parts && moveNotMotion(figure.parts), ...(figure.objects ? { objects: figure.objects.map(o => ({ ...moveNotMotion([o])[0], ...(o.parts ? { parts: moveNotMotion(o.parts) } : {}) })) } : {}) }
    if (!figure.parts) delete figure.parts
  }
  const written = (figure.parts || []).filter(node => !node.board)
  const origins = []
  const parts = []
  if (figure.board) {
    const made = boardParts(figure.board)
    made.forEach(({ node, origin }) => { parts.push(node); origins.push(origin) })
  }
  ;(figure.parts || []).forEach((node, i) => { if (!node.board) { parts.push(node); origins.push(['parts', i]) } })
  const out = { ...figure, parts }
  delete out.objects
  ;(figure.objects || []).forEach((object, j) => {
    out.parts.push(objectNode(object))
    origins.push(['objects', j])
  })
  const changed = figure.board || written.length !== (figure.parts || []).length || figure.objects || hasKit(parts)
  if (!changed) return { figure: figure.parts ? figure : out, origins }
  // The electronics bench: its parts placed by pin, wired and made into plain parts.
  const bench = expandHardware(out.parts, origins)
  out.parts = bench.parts
  if (bench.origins) origins.splice(0, origins.length, ...bench.origins)
  // Kits, named across the whole scene (names are unique ignoring case).
  const taken = new Set()
  const collect = list => { for (const node of list) { if (node.name) taken.add(node.name.toLowerCase()); if (node.group && !node.kit) collect(node.group) } }
  collect(out.parts)
  const counter = {}
  // A mark's size (a pin's height): 0.14 of the board's smaller side, else a little over the toy scale (a person is 1 tall).
  const markSize = figure.board ? Math.min(figure.board.size[0], figure.board.size[1]) * 0.14 : 1.2
  const expand = list => list.map(node => {
    if ((node.basin || node.waterfall) && !node.shape && !node.kit && !node.effect && !node.stream && !(node.basin && node.waterfall)) {
      const water = waterAssembly(node)
      return { ...water, group: expand(water.group) }
    }
    if (node.kit && KITS[node.kit] && node.shape === undefined && !node.mark) {
      let name = node.name
      if (!name) {
        do { counter[node.kit] = (counter[node.kit] || 0) + 1; name = `${node.kit} ${counter[node.kit]}` } while (taken.has(name.toLowerCase()))
        taken.add(name.toLowerCase())
      }
      return kitGroup(node, name)
    }
    // An effect with no name is named like a kit ("smoke 1"), so edits can reach it. A blast or a mushroom cloud sets
    // the ground rippling out from it (ripple.mjs 'shock': the ring along the ground is the board's, never drawn twice)
    // unless it writes its own.
    if (node.effect && EFFECTS[node.effect] && node.shape === undefined) {
      let out = node
      if (!node.name) {
        let name
        do { counter[node.effect] = (counter[node.effect] || 0) + 1; name = `${node.effect} ${counter[node.effect]}` } while (taken.has(name.toLowerCase()))
        taken.add(name.toLowerCase())
        out = { ...out, name }
      }
      if (out.ripple === undefined && EFFECT_RIPPLES[node.effect]) out = { ...out, ripple: EFFECT_RIPPLES[node.effect](node) }
      return out
    }
    if (node.mark && node.shape === undefined && (!node.kit || (node.mark === 'unit' && KITS[node.kit])) && markReady(node)) {
      let name = node.name
      if (!name) {
        do { counter[node.mark] = (counter[node.mark] || 0) + 1; name = `${node.mark} ${counter[node.mark]}` } while (taken.has(name.toLowerCase()))
        taken.add(name.toLowerCase())
      }
      return markGroup(node, name, markSize)
    }
    if (node.stream && STREAMS[node.stream] && node.shape === undefined) {
      let name = node.name
      if (!name) {
        do { counter[node.stream] = (counter[node.stream] || 0) + 1; name = `${node.stream} ${counter[node.stream]}` } while (taken.has(name.toLowerCase()))
        taken.add(name.toLowerCase())
      }
      return streamGroup(node, name)
    }
    return node.group ? { ...node, group: expand(node.group) } : node
  })
  out.parts = expand(out.parts)
  return { figure: out, origins, ...(bench.problem ? { problem: bench.problem } : {}) }
}
/** One object as written ({ name, parts, main?, attach?, … }) → its top-level group marked `object` (kits untouched). */
export function objectNode (object) {
  const { parts: inside, main, attach, axis, object: mark, ...rest } = object
  const node = { ...rest, group: inside || object.group || [], object: { ...(mark || {}) } }
  if (main !== undefined) node.object.main = main
  if (attach !== undefined) node.object.attach = attach
  if (axis !== undefined) node.object.axis = axis
  return node
}

/** How wide a board's rim is (the frame round its ground, where the blueprint's edge ticks are). */
export const boardRim = board => Math.min(board.size[0], board.size[1]) * 0.04

const isNode = node => node !== null && typeof node === 'object' && !Array.isArray(node)
const mentionsMotion = list => Array.isArray(list) && list.some(node => isNode(node) && (node.motion !== undefined || mentionsMotion(node.group)))
// `move` takes the place `motion` had among the keys, so reading the figure again gives exactly the same figure.
const moveNotMotion = list => list.map(node => {
  if (!isNode(node)) return node
  const out = {}
  for (const [key, value] of Object.entries(node)) {
    if (key === 'motion') { if (node.move === undefined) out.move = value }
    else out[key] = key === 'group' && Array.isArray(value) ? moveNotMotion(value) : value
  }
  return out
})

/** A mark has what it is drawn from (a route its way, a zone its corners or radius, a unit its kit). */
const markReady = node => (node.mark !== 'route' || Array.isArray(node.way)) && (node.mark !== 'zone' || Array.isArray(node.corners) || Number.isFinite(node.radius)) && (node.mark !== 'unit' || Boolean(node.kit))
const hasKit = list => list.some(node => node.basin || node.waterfall || node.kit || node.stream || node.mark || (node.effect && !node.name) || node.part !== undefined || (node.group && hasKit(node.group)))
const slugOf = text => String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'region'

/** A board's slab and ground tiles as plain parts (marked board: true), each with the path it was written at. */
function boardParts (board) {
  if (board.terrain) return terrainParts(board)
  const [w, d] = board.size
  const [cx, cz] = board.at || [0, 0]
  const thickness = board.thickness ?? Math.max(0.2, Math.min(w, d) * 0.03)
  const regions = board.regions || []
  const tile = regions.length ? Math.min(0.06, thickness * 0.3) : 0 // a tile's height; the slab sits under them
  const out = [{
    node: {
      id: 'board', name: 'Board', board: true, shape: 'box', size: [w, thickness, d], round: Math.min(thickness * 0.25, 0.08),
      at: [cx, -tile - thickness / 2, cz], color: board.color ?? '#3a3e46', material: board.material ?? 'matte', appear: board.appear ?? 0
    },
    origin: ['board']
  }]
  // A tile stays inside the slab's edge, so the board's rim shows round the ground like a frame. With no material
  // written, a tile is ground or water by its colour and name (kinds.mjs). Tiles overlap (a moat round an island on
  // land): no two tops share a plane, or they flicker as the scene turns. Each tile's top is a hair above the one written before it; the last is at y = 0.
  const rim = boardRim(board)
  const clampX = x => Math.min(cx + w / 2 - rim, Math.max(cx - w / 2 + rim, x))
  const clampZ = z => Math.min(cz + d / 2 - rim, Math.max(cz - d / 2 + rim, z))
  const hair = tile / (LIMITS.regions + 1)
  regions.forEach((region, k) => {
    const top = -(regions.length - 1 - k) * hair
    const x0 = clampX(Math.min(region.from[0], region.to[0]))
    const x1 = clampX(Math.max(region.from[0], region.to[0]))
    const z0 = clampZ(Math.min(region.from[1], region.to[1]))
    const z1 = clampZ(Math.max(region.from[1], region.to[1]))
    out.push({
      node: {
        id: region.id || `board-${slugOf(region.name)}`, name: region.name, board: true, shape: 'box',
        size: [Math.max(x1 - x0, 1e-3), tile + top, Math.max(z1 - z0, 1e-3)], at: [(x0 + x1) / 2, (top - tile) / 2, (z0 + z1) / 2],
        color: region.color ?? board.color ?? '#9b9892', ...(region.material ? { material: region.material } : {}), appear: Math.max(region.appear ?? 0, board.appear ?? 0),
        ...(region.label ? { label: region.label } : {})
      },
      origin: ['board', 'regions', k]
    })
  })
  return out
}

/**
 * A terrain board's parts: the land (one block, its top the heights) and its water (the sea, each lake, each river),
 * all standing at the board's middle; the build makes their shapes from the terrain they carry (terrain.mjs).
 */
function terrainParts (board) {
  const [w, d] = board.size
  const [cx, cz] = board.at || [0, 0]
  const terrain = board.terrain
  const appear = board.appear ?? 0
  const tall = terrain.height ?? Math.min(w, d) * 0.16
  const land = { id: 'board', name: 'Board', board: true, shape: 'box', size: [w, tall, d], at: [cx, 0, cz], color: terrain.look === 'points' ? '#0c1424' : '#ffffff', material: terrain.look === 'woodland' ? 'forest-floor' : 'ground', terrain, appear }
  const out = [{ node: land, origin: ['board'] }]
  const water = (id, name, kind, k = 0) => out.push({
    node: { id, name, board: true, shape: 'box', size: [w, 0.01, d], at: [cx, 0, cz], material: 'water', terrain, water: { kind, k }, appear },
    origin: ['board', 'terrain', kind === 'sea' ? 'water' : `${kind}s`, k]
  })
  if (Number.isFinite(terrain.water)) water('board-sea', 'Sea', 'sea')
  ;(terrain.lakes || []).forEach((lake, k) => water(`board-lake-${k + 1}`, `Lake ${k + 1}`, 'lake', k))
  ;(terrain.rivers || []).forEach((river, k) => water(`board-river-${k + 1}`, `River ${k + 1}`, 'river', k))
  return out
}

const MEND_ROUNDS = 30
// Fields that are not needed to build a shape: when one cannot be read, only it goes (the part is kept).
const OPTIONAL_FIELDS = new Set([
  'film', 'move', 'motion', 'tint', 'material', 'color', 'pattern', 'steps', 'label', 'repeat', 'around', 'mirror', 'bevel', 'round', 'cut',
  'join', 'intersect', 'ripple', 'flicker', 'lamp', 'appear', 'turn', 'scale', 'spread', 'opacity', 'glow', 'outline', 'smooth', 'flat',
  'pose', 'hold', 'half'
])
const FIELD_WORDS = Object.freeze({ move: 'motion', motion: 'motion' })
for (const field of ['wear', 'finish']) OPTIONAL_FIELDS.add(field) // finishes.mjs

/** The frozen form this module reads (frozen.mjs FROZEN_VERSION); an older or newer one is refused, never guessed at. */
export const FROZEN_VERSION = 1

// A timed list is one action sequence. Reject an oversized sequence before any optional-field or group-spin mend
// can drop its ending or redistribute it among children. The strict frozen reader enforces the same schema limit.
function motionListProblem (node, path = 'figure', depth = 0) {
  if (!isNode(node) || depth > LIMITS.depth + 2) return null
  const field = node.move === undefined ? 'motion' : 'move'
  const moves = node[field]
  if (depth > 0 && Array.isArray(moves) && moves.length > LIMITS.motions) {
    return `${path}.${field}: has ${moves.length} motion entries (at most ${LIMITS.motions})`
  }
  for (const key of ['parts', 'objects', 'group']) {
    if (!Array.isArray(node[key])) continue
    for (let i = 0; i < node[key].length; i++) {
      const problem = motionListProblem(node[key][i], `${path}.${key}[${i}]`, depth + 1)
      if (problem) return problem
    }
  }
  return null
}

/**
 * Checks an agent's figure. `{ ok: true, figure, mended }` (unknown keys dropped; mended: plain sentences for what was
 * mended or left out, [] when nothing; `filled`: those of them that only tell a size chosen for one not written) or `{ ok: false, error }` with one plain sentence naming the field, e.g.
 * `figure.parts[1].shape: "pyramid" is not a shape; use one of: box, …`.
 * One wrong field never costs the rest: what has an obvious meaning is mended (mend.mjs: a name used twice, a row with
 * nothing to sit on, a side with no on, a material word that is a colour); if the strict check still refuses and its
 * sentence names a part, group or object, only that one is left out and the rest checked again (first only the optional
 * field it ends in, a motion or a tint, when it ends in one). A scene that is fine as
 * written goes straight through the strict check, untouched.
 */
export function parseFigure (input, { engineNext = false } = {}) {
  const parsed = readFigure(input, engineNext)
  if (!parsed.ok || !engineNext || input.program === undefined) return parsed
  const checked = checkProgram(parsed.figure, input.program)
  return checked.ok ? { ...parsed, figure: checked.figure } : checked
}

// A group that holds itself never ends: refused before anything walks it. Only far past LIMITS.depth; just past it is mended.
const endless = (list, depth = 0) => Array.isArray(list) && (depth > 100 || list.some(node => isNode(node) && (endless(node.group, depth + 1) || endless(node.parts, depth + 1))))
const endlessProblem = input => isNode(input) && (endless(input.parts) || endless(input.objects)) ? { ok: false, error: `figure: groups are nested more than ${LIMITS.depth} deep` } : null

function readFigure (input, engineNext) {
  const never = endlessProblem(input)
  if (never) return never
  const motionError = motionListProblem(input)
  if (motionError) return { ok: false, error: motionError }
  // A frozen figure (frozen.mjs): its placement is final, so nothing is read another way or mended; a slip is a refusal.
  if (input !== null && typeof input === 'object' && !Array.isArray(input) && input.frozen !== undefined) {
    if (!input.frozen || typeof input.frozen !== 'object' || input.frozen.version !== FROZEN_VERSION) return { ok: false, error: `figure.frozen.version: this build reads frozen version ${FROZEN_VERSION}` }
    const strict = checkFigure(input)
    return strict.ok ? { ...strict, mended: [] } : strict
  }
  // A loose strip over a plate's edge is read as a strip on that edge before anything is checked (edge.mjs).
  let read = { input, mended: [] }
  // Sizes left out, a cutter's own reach, colours for a figure with none (defaults.mjs).
  let filled = read
  try { filled = fillDefaults(input) } catch {}
  read = { input: filled.input, mended: [] }
  try { read = readLooseStrips(filled.input) } catch {}
  read = { input: read.input, mended: [...filled.mended, ...read.mended] }
  // A spin on a group of parts set out round its middle (legs, wheels) would carry them round like a turntable; a round
  // part spun about the wrong letter would wobble (motion-mend.mjs). Read before the check, as the strips are.
  if (!engineNext) try { const spun = readGroupSpins(read.input); read = { input: spun.input, mended: [...read.mended, ...spun.mended] } } catch {}
  const result = parseChecked(read.input, engineNext)
  return result.ok && read.mended.length ? { ...result, mended: [...read.mended, ...(result.mended || [])], ...(filled.mended.length ? { filled: filled.mended } : {}) } : result
}

/**
 * The field a sentence names, as it is written on the part. The check reads `motion` as `move` before it looks
 * (checkFigure), so its sentence says `move` for a part that wrote `motion`, and the other way round.
 */
function fieldWritten (holder, said) {
  const other = said === 'move' ? 'motion' : said === 'motion' ? 'move' : null
  return holder !== null && typeof holder === 'object' && !(said in holder) && other && other in holder ? other : said
}

function parseChecked (input, preserveMotion) {
  const first = checkFigure(input)
  if (first.ok || input === null || typeof input !== 'object' || Array.isArray(input)) return first.ok ? { ...first, mended: [] } : first
  let work
  let mended
  try { ({ input: work, mended } = mendFigure(input, { colorHex, resolveMaterial })) } catch { return first }
  let result = checkFigure(work)
  // Where each part stands in the file: the numbers in `work` change as parts are left out.
  const placed = new Map()
  const note = (list, path) => { if (Array.isArray(list)) list.forEach((node, i) => { if (isNode(node)) { placed.set(node, `${path}[${i}]`); for (const key of ['parts', 'group']) note(node[key], `${path}[${i}].${key}`) } }) }
  note(work.parts, 'figure.parts'); note(work.objects, 'figure.objects')
  const refused = () => { const hit = nodeNamedBy(work, result.error); return { ok: false, error: hit ? (placed.get(hit.node) ?? hit.path) + result.error.slice(hit.path.length) : result.error } }
  const tried = new Set() // fields already taken off a part
  for (let round = 0; !result.ok && round < MEND_ROUNDS; round++) {
    const hit = nodeNamedBy(work, result.error)
    if (!hit) break // no part to take out (the scene as a whole, the board, a count)
    const here = placed.get(hit.node) ?? hit.path
    const name = typeof hit.node.name === 'string' && hit.node.name.trim() ? hit.node.name.trim() : here
    // A number over its cap (a ring of 60 blades, a stream of 40 travellers) is drawn at the cap.
    const cap = /^is too big \(at most (\d+)\)$/.exec(hit.rest) || /^at most (\d+) travel one stream$/.exec(hit.rest)
    const capKey = `${here}|${hit.below.join('.')}|cap`
    if (cap && hit.below.length && !tried.has(capKey)) {
      tried.add(capKey)
      let holder = hit.node
      // Every step down, not only the last: a flow's count inside a motion written as `motion` is under `motion`.
      for (const token of hit.below.slice(0, -1)) holder = holder?.[fieldWritten(holder, token)]
      // The sentence says `move` for a list written as `motion` (and the other way round).
      const said = hit.below.at(-1)
      const field = fieldWritten(holder, said)
      const most = Number(cap[1])
      const written = holder !== null && typeof holder === 'object' ? holder[field] : undefined
      // Only copy counts can be drawn at their cap. Other fields keep their own validation.
      if (said === 'count' && typeof written === 'number' && written > most) {
        holder[field] = most
        const capped = checkFigure(work)
        // At its cap the figure may go over a total that names no part (a ring of 48 in a row of 20 is over the 800
        // parts a figure takes). Then the written value goes back and the field is taken off below, as it always was:
        // the figure still draws.
        if (capped.ok || nodeNamedBy(work, capped.error)) {
          mended.push(`drew "${name}" with ${field} ${most}, the most it takes (${written} written)`)
          result = capped
          continue
        }
        holder[field] = written
      }
    }
    // A shape that cuts, joins or intersects and cannot be read: the part keeps its other ones.
    if (SOLID_WORDS.includes(hit.below[0]) && typeof hit.below[1] === 'number') {
      const [word, k] = hit.below
      const lists = [hit.node, hit.node.solid].filter(isNode).filter(holder => holder[word] !== undefined)
      const holder = lists[0]
      const list = holder && [holder[word]].flat()
      if (list?.[k] !== undefined) {
        const [tool] = list.splice(k, 1)
        if (list.length) holder[word] = list; else delete holder[word]
        mended.push(`"${name}": left out its ${word} "${tool?.name || tool?.shape || k + 1}": ${hit.below.slice(2).filter(t => typeof t === 'string').map(t => `${t}: `).join('')}${hit.rest}`)
        result = checkFigure(work)
        continue
      }
    }
    // First the optional field the sentence ends in (a motion, a tint, a colour …): the part stays without it.
    const at = hit.below.findIndex(token => typeof token === 'string' && OPTIONAL_FIELDS.has(token))
    if (at >= 0) {
      let holder = hit.node
      for (const token of hit.below.slice(0, at)) holder = holder?.[fieldWritten(holder, token)]
      // A motion written as `motion` is taken off as `motion`: the sentence says `move`, which this part
      // does not have, and the whole part would go instead of its motion.
      const field = fieldWritten(holder, hit.below[at])
      if (preserveMotion && (field === 'move' || field === 'motion')) return refused()
      const key = `${here}|${hit.below.slice(0, at + 1).join('.')}`
      if (holder !== null && typeof holder === 'object' && field in holder && !tried.has(key)) {
        tried.add(key)
        delete holder[field]
        const reason = /^invalid input$/i.test(hit.rest) ? 'it could not be read' : hit.rest
        mended.push(`kept "${name}" without its ${FIELD_WORDS[field] || field}: ${reason}`)
        result = checkFigure(work)
        continue
      }
    }
    // Otherwise the part, group or object itself is left out.
    const refusal = refused()
    hit.list.splice(hit.index, 1)
    if (!work.parts?.length && !work.objects?.length && !work.board) return refusal // nothing would be left
    const reason = hit.field ? `${hit.field}: ${hit.rest}` : hit.rest
    mended.push(`left out "${name}": ${reason}`)
    result = checkFigure(work)
  }
  return result.ok ? { ...result, mended } : refused()
}

/** The strict check alone, with no mending (parseFigure's first and last step; the sentences it gives are the ones a part is left out for). */
export function checkFigure (input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'figure: must be an object with parts: [ … ] or objects: [ … ]' }
  const never = endlessProblem(input)
  if (never) return never
  // `motion` is read as `move` before the check, so the checked figure has its keys in their usual order.
  if (mentionsMotion(input.parts) || (Array.isArray(input.objects) && (mentionsMotion(input.objects) || input.objects.some(o => isNode(o) && mentionsMotion(o.parts))))) {
    input = { ...input }
    if (Array.isArray(input.parts)) input.parts = moveNotMotion(input.parts)
    if (Array.isArray(input.objects)) input.objects = moveNotMotion(input.objects).map(o => isNode(o) && Array.isArray(o.parts) ? { ...o, parts: moveNotMotion(o.parts) } : o)
  }
  let endpointError = null
  let edgeError = null
  const endpoints = (nodes, prefix) => nodes?.map((node, nodeIndex) => {
    if (!isNode(node)) return node
    const copy = readSolid({ ...node })
    const fault = text => { endpointError ??= `${prefix}[${nodeIndex}]${text}` }
    if (isNode(copy.solid)) {
      copy.solid = { ...copy.solid }
      for (const word of SOLID_WORDS) if (Array.isArray(copy.solid[word])) copy.solid[word] = endpoints(copy.solid[word], `${prefix}[${nodeIndex}].${word}`)
    }
    // A row may give its last centre instead of the spacing. Resolve it in the parent's coordinates before the
    // ordinary repeat check; the authored first centre, rotation and parent transform still apply exactly once.
    if (Array.isArray(copy.repeat?.to)) {
      const row = copy.repeat
      const start = copy.at ?? [0, 0, 0]
      if (row.step !== undefined) fault('.repeat: step or to, not both')
      else if (copy.on !== undefined) fault('.repeat.to: with on, use a number from 0 to 1; a point endpoint needs at')
      else if (!vec3.safeParse(row.to).success || !vec3.safeParse(start).success) fault('.repeat.to: endpoint and starting at must each be three finite coordinates within the scene limits')
      else if (!Number.isInteger(row.count) || row.count < 1 || row.count > LIMITS.arrayCount) fault(`.repeat.count: use a whole number from 1 to ${LIMITS.arrayCount}`)
      else {
        const { to, ...rest } = row
        copy.repeat = { ...rest, step: to.map((end, k) => row.count === 1 ? 0 : (end - start[k]) / (row.count - 1)) }
      }
    }
    if (copy.shape && (copy.from !== undefined || copy.to !== undefined)) {
      if (!copy.from || !copy.to || copy.between || copy.link) fault(': from/to needs both points and cannot accompany between or link')
      else copy.between = [copy.from, copy.to]
      delete copy.from
      delete copy.to
    }
    if (Array.isArray(copy.group)) copy.group = endpoints(copy.group, `${prefix}[${nodeIndex}].group`)
    if (Array.isArray(copy.parts)) copy.parts = endpoints(copy.parts, `${prefix}[${nodeIndex}].parts`)
    return copy
  }).map((copy, index, mapped) => (isNode(copy) && copy.edge !== undefined ? withEdge(copy, mapped, `${prefix}[${index}]`, message => { edgeError ??= message }) : copy))
  const canonical = { ...input, ...(Array.isArray(input.parts) ? { parts: endpoints(input.parts, 'figure.parts') } : {}), ...(Array.isArray(input.objects) ? { objects: endpoints(input.objects, 'figure.objects') } : {}) }
  if (endpointError) return { ok: false, error: endpointError }
  if (edgeError) return { ok: false, error: edgeError }
  const result = readWhole(canonical)
  if (!result.success) return { ok: false, error: plainIssue(result.error.issues[0]) }
  const { figure, origins, problem: benchProblem } = normalizeFigure(result.data)
  if (benchProblem) return { ok: false, error: benchProblem } // the electronics bench (circuit.mjs)
  // A scene's header alone ({ title, view }) is a stage with nothing on it yet: its objects and board come by edits.
  const header = input.parts === undefined && input.objects === undefined && input.board === undefined && (input.title !== undefined || input.view !== undefined)
  if (!figure.parts.length && !header) return { ok: false, error: 'figure: needs parts: [ … ] or objects: [ … ]' }
  if (figure.parts.length > LIMITS.nodes) return { ok: false, error: `figure: more than ${LIMITS.nodes} parts and groups` }
  if (figure.parts.filter(node => node.object).length > LIMITS.objects) return { ok: false, error: `figure: more than ${LIMITS.objects} objects` }
  const problem = treeProblem(figure, origins)
  if (problem) return { ok: false, error: problem }
  if (figure.parts.some(node => node.actor)) {
    try { direct(figure.parts) } catch (error) { return { ok: false, error: error.message } }
  }
  const aim = figure.view?.target
  if (typeof aim === 'string' && !namesPart(figure.parts, aim.toLowerCase())) return { ok: false, error: `figure.view.target: "${aim}" is not a part of this figure; use a part's id or name, or [x, y, z]` }
  return { ok: true, figure }
}

/**
 * A part with an `edge` (edge.mjs) gets its shape from the part it names beside it: its outline, depth, at, turn and
 * mirror are worked out here, every time. `report` takes a refusal sentence that starts with the strip's own path (so
 * parseFigure leaves out only the strip). → the part, with its fields.
 */
function withEdge (node, siblings, path, report) {
  const fail = text => { report(`${path}.edge.${text}`); return node }
  const edge = isNode(node.edge) ? node.edge : null
  if (!edge) return fail('of: write the strip as { "of": "<part>", "side": "back" }')
  if (typeof edge.of !== 'string' || !edge.of.trim()) return fail('of: name the part whose edge it follows (its id or name)')
  const want = edge.of.trim().toLowerCase()
  const key = placeSlug(want)
  const others = siblings.filter(other => other !== node && isNode(other))
  let parent = others.find(other => typeof other.id === 'string' && other.id.toLowerCase() === want)
  for (const field of ['id', 'name']) {
    if (parent) break
    const same = others.filter(other => typeof other[field] === 'string' && placeSlug(other[field]) === key)
    if (same.length === 1) parent = same[0]
    else if (same.length > 1) return fail(`of: more than one part beside it is called "${edge.of}"; use an id`)
  }
  if (!parent) {
    const names = others.map(other => other.name || other.id).filter(Boolean)
    const near = nearestName(edge.of, names)
    return fail(`of: no part beside it is called "${edge.of}"${near ? `; the nearest is "${near}"` : ''} (its parts: ${names.slice(0, 12).join(', ') || 'none'})`)
  }
  if (parent.edge !== undefined) return fail(`of: "${parent.name || parent.id}" is itself a strip; name the part it sits on`)
  if (edge.from !== undefined && edge.to !== undefined && Number.isFinite(edge.from) && Number.isFinite(edge.to) && edge.from > edge.to) return fail('from: larger than to; the strip runs from the root end, so from is the smaller')
  if (Number.isFinite(edge.from) && Number.isFinite(edge.to) && edge.from === edge.to) return fail('from: the same as to, so the strip would have no length')
  const made = deriveEdge(edge, parent)
  if (made.error) return fail(made.error)
  const { size: _size, axis: _axis, svg: _svg, holes: _holes, on: _on, side: _side, along: _along, across: _across, between: _between, link: _link, mirror: _mirror, scale: _scale, ...kept } = node
  return { ...kept, ...made.fields }
}

/** Whether a part or group in `list` has this id or name (lower case). */
function namesPart (list, want) {
  for (const node of list) {
    if (node.id?.toLowerCase() === want || node.name?.toLowerCase() === want) return true
    if (node.group && namesPart(node.group, want)) return true
  }
  return false
}
