// effect-kinds.mjs — the effects a figure can name, in plain words, and how each is placed and sized. Pure data (no
// three.js), so the schema can read it; effects.mjs draws them.
//
// An effect is one part: { name, effect, on: "<part>", size, amount, duration, appear } or with `at` instead of `on`,
// or `between: [[x, y, z], [x, y, z]]` for a line (spray along a waterfall's lip). `on` puts it where it belongs on
// that part (smoke at a chimney's top, fog round a hill's foot, a blast in a tank's middle) and sizes it from the
// part; `size` (scene units) says outright. `amount` (0 to 1) is how thick it is, `duration` (seconds) how long it
// runs (a burst plays once on its beat in its own time; the others run on until the scene ends unless given one).

/** anchor: where on the part it sits (top, base or centre of its box); fit: its size from the part's box. */
export const EFFECTS = Object.freeze({
  smoke: { about: 'a column of smoke rising and drifting (a chimney, a burning thing, a funnel)', anchor: 'top', fit: 'narrow' },
  steam: { about: 'white puffs of steam that rise and vanish (a kettle, an engine, a vent)', anchor: 'top', fit: 'narrow' },
  fog: { about: 'low fog lying round it and drifting (a hill, a harbour, a valley)', anchor: 'base', fit: 'wide' },
  fire: { about: 'flames licking up with sparks and a little smoke', anchor: 'top', fit: 'wide' },
  sparks: { about: 'bright sparks thrown out and falling (welding, a grinder, a fuse)', anchor: 'top', fit: 'narrow' },
  dust: { about: 'dust kicked up and drifting low (feet, wheels, a landslide)', anchor: 'base', fit: 'wide' },
  rain: { about: 'rain falling on a round piece of ground, size across (30 m of it holds a street scene), with the small rings where drops land; amount how hard', anchor: 'base', fit: 'wide' },
  splash: { about: 'a splash, once: drops thrown up and a ring on the water (something falling in)', anchor: 'base', fit: 'wide', once: 3 },
  spray: { about: 'white spray where falling water lands, with mist rising (a waterfall\'s pool, waves on rocks); with between: a fine spray along that line (a waterfall\'s lip)', anchor: 'base', fit: 'wide' },
  mist: { about: 'soft mist rising and drifting (over a waterfall\'s pool, a lake)', anchor: 'base', fit: 'wide' },
  blast: { about: 'an explosion, once: a flash, a fireball cooling from white to orange to smoke, debris, dust, smoke drifting off (a cannon shot, a shell, a grenade)', anchor: 'centre', fit: 'whole', once: 6 },
  mushroom: { about: 'a huge explosion, once: a flash, a fireball rising on a stem into a mushroom cap that rolls outwards, a shock ring and dust racing along the ground, then drifting smoke (a bomb, a volcano)', anchor: 'base', fit: 'tall', once: 16 },
  // Made by kits, never written: a boat's wake, a cloud of the sky kits.
  wake: { about: 'a boat\'s wake', internal: true },
  cloud: { about: 'a cloud of the sky kits', internal: true }
})

/** The effects a model may write. */
export const EFFECT_NAMES = Object.freeze(Object.keys(EFFECTS).filter(name => !EFFECTS[name].internal))
/** Every effect a figure may hold once read (kits put the others there). */
export const ALL_EFFECTS = Object.freeze(Object.keys(EFFECTS))

/** The puffs, sparks and drops one figure may hold at once (every effect together). */
export const EFFECT_LIMIT = 6000

/** How long an effect runs before it is done (s), or null for one that runs on. */
export function effectLength (node) {
  const kind = EFFECTS[node.effect]
  if (!kind) return null
  if (node.duration !== undefined) return node.duration
  return kind.once ?? null
}

/** An effect's size from the box of what it is on ([w, h, d], scene units), when it does not give its own. */
export function sizeFromBox (effect, [w, h, d]) {
  const fit = EFFECTS[effect]?.fit
  const across = Math.max(w, d)
  if (fit === 'narrow') return Math.max(0.05, Math.min(w, d) * 0.8)
  if (fit === 'wide') return Math.max(0.1, across * 1.1)
  if (fit === 'tall') return Math.max(0.5, Math.max(across, h) * 2.5)
  return Math.max(0.1, Math.max(across, h) * 0.9) // whole: a blast as big as what it hits
}
