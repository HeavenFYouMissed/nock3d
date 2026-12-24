// finishes.mjs — real materials: what copper, brass, oak, brick or leather are made of, as data (no three.js, no DOM).
// real-surface.mjs draws them in the part's own shader; nothing here is a picture file.
//
//   material: 'copper'                          new copper
//   material: 'copper', wear: 0.6               handled and darkened, green in places
//   material: 'copper', finish: 'patina'        a green roof
//   material: 'paint:red', wear: 0.4            paint worn to the metal along its edges
//   material: 'wood', finish: 'polished'        the older names take the same two words; without them they look as they always did
//
// The metals' colours are measured reflectances (linear, straight on): physicallybased.info, public domain (CC0);
// copper and gold are the paler and redder values of the Standard Material's published table.
// Bronze is not in that table: ours, between its copper and its brass.

const metal = (light, more = {}) => ({ kind: 'metal', light, metalness: 1, envMapIntensity: 1.3, vary: 0.16, relief: 0.004, tarnish: [0.2, 0.17, 0.15], crust: null, ...more })
const VERDIGRIS = [0.17, 0.42, 0.34]
const RUST = [0.24, 0.085, 0.035]

/** Each: the shader's `kind`, a colour ('#…' or `light`: linear), and the numbers it is drawn with. */
export const REAL = Object.freeze({
  copper: metal([1, 0.6504, 0.5274], { roughness: 0.19, vary: 0.1, relief: 0.002, tarnish: [0.3, 0.13, 0.08], crust: VERDIGRIS }),
  brass: metal([0.910, 0.778, 0.423], { roughness: 0.19, vary: 0.1, relief: 0.002, tarnish: [0.33, 0.22, 0.08], crust: VERDIGRIS, late: 0.7 }),
  'real-bronze': metal([0.72, 0.5, 0.29], { roughness: 0.3, tarnish: [0.16, 0.095, 0.05], crust: VERDIGRIS, late: 0.6 }),
  gold: metal([1, 0.7099, 0.3148], { roughness: 0.17, tarnish: [0.62, 0.4, 0.13] }), // gold only dulls
  chrome: metal([0.654, 0.685, 0.701], { roughness: 0.035, vary: 0.05, relief: 0, tarnish: [0.4, 0.4, 0.4], envMapIntensity: 1.5, crust: RUST, late: 0.75 }),
  'real-steel': metal([0.669, 0.639, 0.598], { roughness: 0.27, tarnish: [0.27, 0.24, 0.21], crust: RUST, late: 0.5 }),
  // Machined and tumbled, as tubes and rims are sold; its other states by `finish` (polished, brushed, cast).
  aluminium: metal([0.916, 0.923, 0.924], { roughness: 0.25, vary: 0, relief: 0, tarnish: [0.42, 0.42, 0.42], gloss: true }),
  'cast-iron': metal([0.2, 0.195, 0.19], { roughness: 0.56, vary: 0.2, relief: 0.022, tarnish: [0.1, 0.085, 0.075], crust: RUST, late: 0.25, envMapIntensity: 1.6 }),
  painted: { kind: 'paint', color: '#a2312b', roughness: 0.37, metalness: 0, specularIntensity: 0.63, clearcoat: 0.42, clearcoatRoughness: 0.34, vary: 0.12, relief: 0.012, envMapIntensity: 1.15 },
  oak: { kind: 'wood', color: '#8f6a48', roughness: 0.56, metalness: 0, specularIntensity: 0.5, vary: 0.2, relief: 0.035 },
  brick: { kind: 'brick', color: '#96492f', second: '#a59d90', roughness: 0.88, metalness: 0, specularIntensity: 0.4, vary: 0.12, relief: 1, across: 0.225 },
  stone: { kind: 'stone', color: '#87817a', second: '#5d5850', roughness: 0.86, metalness: 0, specularIntensity: 0.45, vary: 0.14, relief: 1, across: 0.55 },
  'smooth-stone': { kind: 'slab', color: '#87817a', roughness: 0.8, metalness: 0, specularIntensity: 0.45, vary: 0.14, relief: 0.02 },
  tiles: { kind: 'tiles', color: '#a04e30', roughness: 0.72, metalness: 0, specularIntensity: 0.5, vary: 0.14, relief: 1, across: 0.22 },
  plaster: { kind: 'plaster', color: '#d3c8b4', roughness: 0.92, metalness: 0, specularIntensity: 0.3, vary: 0.08, relief: 0.011 },
  cloth: { kind: 'cloth', color: '#5f6f86', roughness: 0.95, metalness: 0, specularIntensity: 0.2, sheen: 0.7, sheenRoughness: 0.45, vary: 0.05, relief: 1, sheenOwn: true },
  leather: { kind: 'leather', color: '#6b3d22', roughness: 0.46, metalness: 0, specularIntensity: 0.55, vary: 0.2, relief: 0.009 },
  skin: { kind: 'skin', color: '#c39a80', roughness: 0.5, metalness: 0, specularIntensity: 0.42, vary: 0.12, relief: 0.002, sheen: 0.18, sheenRoughness: 0.5, sheenColor: '#b8685a' },
  'wet-ground': { kind: 'wet', color: '#6a5b49', roughness: 0.62, metalness: 0, specularIntensity: 0.9, vary: 0.2, relief: 0.05, envMapIntensity: 1.5 },
  // Clear enough to see into: hardly any body, the room's light in it, and its edge.
  'clear-glass': { color: '#e8f1f1', roughness: 0.015, metalness: 0, ior: 1.5, specularIntensity: 1, envMapIntensity: 1.9, body: 0.025, clear: 0.02, rim: 0.5, glass: true }
})

/** The names a part may write, beside the ones that were always there (schema.mjs MATERIALS). */
export const REAL_NAMES = Object.freeze(['copper', 'brass', 'gold', 'chrome', 'aluminium', 'cast-iron', 'brick', 'stone', 'tiles', 'plaster', 'cloth', 'leather', 'skin', 'wet-ground', 'clear-glass'])
export const REAL_ALIASES = Object.freeze({
  aluminum: 'aluminium', alu: 'aluminium',
  iron: 'metal', 'wrought-iron': 'cast-iron', 'roof-tiles': 'tiles', 'roof-tile': 'tiles', bricks: 'brick', stucco: 'plaster', fabric: 'cloth', canvas: 'cloth',
  verdigris: 'copper', 'wet-floor': 'wet-ground', 'window-glass': 'clear-glass'
})
export const FINISHES = Object.freeze(['polished', 'brushed', 'cast', 'satin', 'rough', 'patina', 'smooth', 'wet'])

// What the older names become once a part asks for wear or a finish.
const OLDER = Object.freeze({
  bronze: 'real-bronze', steel: 'real-steel', metal: 'real-steel', 'brushed-metal': 'real-steel', alloy: 'real-steel', titanium: 'real-steel', dark: 'cast-iron',
  paint: 'painted', satin: 'painted', matte: 'painted', plastic: 'painted', wood: 'oak', ground: 'wet-ground'
})
/** Older names whose own colour is the metal's, so it is kept when they turn real. */
const OWN_COLOUR = Object.freeze({ titanium: '#8b9099' })

/**
 * What a part is drawn with: `preset` (as resolved), its `wear` (0 to 1) and `finish` → a preset with `kind`, or null
 * when it keeps its old look (it asked for nothing new, or its stuff has no such surface).
 */
export function realFinish (preset, { wear, finish } = {}) {
  let name = preset
  if (!REAL[name]) {
    if (wear === undefined && finish === undefined) return null
    if (preset === 'ground' && finish !== 'wet') return null
    name = OLDER[preset]
    if (!name) return null
    if (preset === 'brushed-metal') finish ??= 'brushed'
  }
  if (name === 'stone' && (finish === 'smooth' || finish === 'polished')) name = 'smooth-stone'
  const out = { ...REAL[name], wear: Math.min(1, Math.max(0, wear ?? 0)), brush: 0, patina: 0 }
  if (OWN_COLOUR[preset]) { delete out.light; out.color = OWN_COLOUR[preset] }
  if (out.glass) return out
  const isMetal = out.kind === 'metal'
  if (out.crust === RUST && (out.wear > 0 || finish === 'patina')) {
    out.ferrous = true
    if (name === 'chrome') out.plated = true
  }
  // A working steel surface quickly acquires a dull oxide skin. On wire a
  // narrow reflection of a softbox otherwise covers most of its diameter.
  if (name === 'real-steel' && out.wear > 0 && finish !== 'polished') {
    const skin = 1 - Math.exp(-30 * out.wear)
    out.handled = skin
    if (out.light) out.light = out.light.map(v => v * (1 - 0.45 * skin))
    out.roughness += 0.28 * skin
    out.envMapIntensity -= 0.23 * skin
    out.tarnish = [0.20, 0.19, 0.18]
  }
  if (finish === 'polished') Object.assign(out, isMetal ? { roughness: name === 'cast-iron' ? 0.3 : 0.075, vary: 0.06, relief: 0.001 } : { roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.09, relief: out.relief * 0.3 })
  if (finish === 'brushed' && isMetal) Object.assign(out, { roughness: 0.33, vary: 0.07, relief: 0.0008, brush: 1 })
  // Out of the mould: a skin of fine grain that scatters light, a little darker for it.
  if (finish === 'cast') Object.assign(out, isMetal ? { roughness: Math.max(0.5, out.roughness), relief: 0.003, vary: 0.08, brush: 0, ...(out.light ? { light: out.light.map(v => v * 0.62) } : {}) } : {})
  if (finish === 'satin') out.roughness = Math.min(out.roughness + 0.12, isMetal ? 0.4 : 0.55)
  if (finish === 'rough') Object.assign(out, { roughness: Math.min(0.95, out.roughness + 0.22), relief: isMetal ? 0.03 : out.relief * 1.6, clearcoat: 0 })
  if (finish === 'patina' && out.crust) out.patina = 0.86
  if (finish === 'wet' && out.kind !== 'wet') Object.assign(out, { roughness: Math.min(out.roughness, 0.3), clearcoat: 1, clearcoatRoughness: 0.12, damp: 0.55 })
  // New and smooth: there is nothing on it to draw, only what it mirrors, so it needs none of real-surface.mjs.
  if (isMetal && out.gloss && !out.wear && !out.patina && !out.brush && [undefined, 'polished', 'satin', 'smooth'].includes(finish)) out.bare = true
  out.boards = finish !== 'smooth'
  return out
}
