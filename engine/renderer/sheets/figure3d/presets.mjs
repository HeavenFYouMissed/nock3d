// presets.mjs — material presets for 3D figures: data only. Each is a set of MeshPhysicalMaterial properties
// (metalness/roughness PBR with clearcoat, anisotropy and sheen) plus a few of ours: `grain` (wood drawn in
// the shader), `brush` (how strongly a metal shows the lines of the tool) and `studio` (values of its own) for every
// light but the dark look, `glow` (light-emitting, kept off the tone curve so its hue survives), `glass` (clear:
// `body` is how much of its colour it adds, `clear` how much it darkens what is behind it face on and `rim` how much
// more at its edges; kept out of the ground shadow). A part's `color` replaces the preset's colour; `paint:<colour>`
// uses the paint preset in that colour.
import { REAL, REAL_NAMES } from './finishes.mjs'
import { NATURE } from './nature-surface.mjs'

export const PRESETS = Object.freeze({
  ...Object.fromEntries(REAL_NAMES.map(name => [name, REAL[name]])), // finishes.mjs: real materials, drawn by real-surface.mjs
  ...NATURE, // nature-surface.mjs: bark, leaves, rock
  matte: { color: '#c8c3ba', roughness: 0.58, metalness: 0, specularIntensity: 0.5, sheen: 0.12, sheenRoughness: 0.7 },
  metal: { color: '#c6ccd4', roughness: 0.14, metalness: 1, envMapIntensity: 1.35, studio: { roughness: 0.24 }, brush: 0.15 },
  'brushed-metal': { color: '#b8bec6', roughness: 0.28, metalness: 1, anisotropy: 0.85, envMapIntensity: 1.1, studio: { roughness: 0.32, anisotropy: 0 }, brush: 1 },
  plastic: { color: '#cf4a3c', roughness: 0.3, metalness: 0, specularIntensity: 0.7, clearcoat: 0.32, clearcoatRoughness: 0.2 },
  rubber: { color: '#1d1f22', roughness: 0.86, metalness: 0, specularIntensity: 0.35, sheen: 0.3, sheenRoughness: 0.85, sheenColor: '#4a4c52' },
  // As new, from the mould: a colour under a clear skin that mirrors the lamps; and a tyre nobody has driven on.
  'glossy-plastic': { color: '#c2241c', roughness: 0.42, metalness: 0, specularIntensity: 0.25, clearcoat: 1, clearcoatRoughness: 0.03, gloss: true },
  'new-rubber': { color: '#1b1c1e', roughness: 0.66, metalness: 0, specularIntensity: 0.6, gloss: true },
  glass: { color: '#dfeaf2', roughness: 0.04, metalness: 0, ior: 1.5, specularIntensity: 1, envMapIntensity: 1.6, body: 0.1, clear: 0.06, rim: 0.62, glass: true },
  'tinted-glass': { color: '#24323e', roughness: 0.03, metalness: 0, ior: 1.5, specularIntensity: 1, envMapIntensity: 1.8, body: 0.55, clear: 0.6, rim: 0.3, glass: true },
  wood: { color: '#a46d3d', roughness: 0.52, metalness: 0, specularIntensity: 0.45, clearcoat: 0.18, clearcoatRoughness: 0.35, grain: true },
  paper: { color: '#f0ece3', roughness: 0.92, metalness: 0, specularIntensity: 0.3, sheen: 0.25, sheenRoughness: 0.9, sheenColor: '#ffffff' },
  ceramic: { color: '#eeebe5', roughness: 0.16, metalness: 0, specularIntensity: 0.8, clearcoat: 1, clearcoatRoughness: 0.06 },
  glow: { color: '#1a1a1a', roughness: 0.4, metalness: 0, emissive: '#ffb347', emissiveIntensity: 1.35, glow: true },
  crust: { color: '#a85e27', roughness: 0.64, metalness: 0, specularIntensity: 0.45, sheen: 0.55, sheenRoughness: 0.5, sheenColor: '#e6a866', clearcoat: 0.12, clearcoatRoughness: 0.5 },
  crumb: { color: '#ecdab2', roughness: 0.94, metalness: 0, specularIntensity: 0.3, sheen: 0.4, sheenRoughness: 0.8, sheenColor: '#fff4dc' },
  planet: { color: '#ffffff', roughness: 1, metalness: 0, specularIntensity: 0.7, surface: 'planet', wire: 'fine' },
  clouds: { color: '#ffffff', roughness: 0.95, metalness: 0, specularIntensity: 0.2, surface: 'clouds', clear: true, noInk: true, noShadow: true, noLines: true },
  atmosphere: { color: '#5b97e6', roughness: 1, metalness: 0, atmosphere: true, strength: 0.85, noInk: true, noShadow: true, noLines: true },
  // The design language's names, with its colours and its metalness/roughness.
  steel: { color: '#c9ced4', roughness: 0.3, metalness: 0.95, clearcoat: 0.2, clearcoatRoughness: 0.2, envMapIntensity: 1.25, brush: 0.55 },
  titanium: { color: '#8b9099', roughness: 0.42, metalness: 0.9, envMapIntensity: 1.2, brush: 0.45 },
  dark: { color: '#3a3e46', roughness: 0.5, metalness: 0.85, envMapIntensity: 1.15 },
  bronze: { color: '#7a6650', roughness: 0.35, metalness: 0.9, envMapIntensity: 1.25 },
  hot: { color: '#5a5f68', roughness: 0.45, metalness: 0.8, hot: '#ff9a3c', emissiveIntensity: 1.4 },
  paint: { color: '#e8eaee', roughness: 0.28, metalness: 0.04, specularIntensity: 0.75, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.2 },
  // Finishes picked by kind when a part names no material (kinds.mjs): a satin coat for a coloured part, water with a
  // calm glossy top, and ground (sand, grass, concrete) that takes light without a sheen.
  satin: { color: '#c8c3ba', roughness: 0.42, metalness: 0, specularIntensity: 0.6, clearcoat: 0.35, clearcoatRoughness: 0.32, envMapIntensity: 1.05 },
  water: { color: '#2f6f96', roughness: 0.16, metalness: 0, specularIntensity: 0.9, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.35 },
  ground: { color: '#9b9892', roughness: 0.93, metalness: 0, specularIntensity: 0.22, envMapIntensity: 0.85 },
  // Machinery with no material written (kinds.mjs): half metal, so it keeps some of its own colour in the dim studio
  // (a full metal there reflects the dark room and reads nearly black at most angles).
  alloy: { color: '#c3c8cf', roughness: 0.34, metalness: 0.55, specularIntensity: 0.8, clearcoat: 0.35, clearcoatRoughness: 0.22, envMapIntensity: 1.3, brush: 0.35 }
})

/** How much lighter than the part the cut face is, when the part names no `inside` colour (0 = same, 1 = white). */
export const INSIDE_LIFT = 0.22

/** The dark look's room (studio.mjs makeRoom): its tones (linear, before the softboxes) and the softbox panels, all ours. */
export const STUDIO = Object.freeze({
  floor: 0.03, // below the horizon
  wall: 0.14, // at the horizon
  ceiling: 0.36, // overhead (a darker room than it looks: contrast in it is what makes metal read)
  // Panels: where they sit (direction from the subject), their size (width, height) and brightness (linear).
  panels: [
    { at: [-0.55, 0.62, 0.56], size: [1.0, 0.72], power: 6.2, tint: '#fffbf6' }, // key: big, high, front left
    { at: [0.92, 0.18, 0.12], size: [0.22, 1.25], power: 3.0, tint: '#f2f6ff' }, // strip on the right
    { at: [-0.2, 0.3, -0.95], size: [1.25, 0.2], power: 4.6, tint: '#eef3ff' }, // rim strip behind
    { at: [0.42, -0.08, 0.9], size: [0.6, 0.3], power: 1.05, tint: '#fff1e2' } // low warm fill, front right
  ],
  intensity: 1.0 // scene.environmentIntensity
})

/** The two lights on top of the studio, placed relative to the camera (x right, y up, z towards the viewer). */
export const LIGHTS = Object.freeze({
  key: { from: [-0.55, 0.85, 0.65], intensity: 1.35, color: '#fff1dc' }, // warm, upper left front
  rim: { from: [0.7, 0.45, -0.85], intensity: 1.15, color: '#bfe4ff' } // cool, behind right
})

/** Tone and finish. */
export const FINISH = Object.freeze({
  inkWidth: 1.45, // the outline, in CSS pixels
  hatchSpacing: 0.026, // hatch lines on a cut face, as a share of the figure's size
  hatchStrength: 0.62
})
