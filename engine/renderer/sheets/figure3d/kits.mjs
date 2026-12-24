// kits.mjs — small things a scene needs many of, as plain parts in the figure format. A scene says { kit: 'person',
// count: 30, area: [8, 3], move: … } and gets 30 of them, each kit part drawn once for all the copies (instanced), so
// a crowd costs a couple of draws per kit part. Pure data: the schema's normalize step turns a kit into an ordinary
// group (kitGroup below) every time a figure is read, so edits (change the count, the area), beats and the build all
// see plain parts.
//
// Every kit is built to one toy scale so kits read together on one board (a person is 1 tall, a landing boat 4.3
// long), faces +x (the way it travels) and stands on y = 0. A scene scales a kit with `scale`.
// `keep` is how far apart two copies' middles stay along x and z, so a crowd never stands inside itself (a cramped
// area is widened rather than packed; an area far too small shrinks the copies to fit it, kitShrink). Tiny parts
// draw only their edges and outline (wire: edges): a fine wireframe on a figure ten pixels tall is a haze.
//
// Parts with no colour take the kit's colour (or the colour the scene gives the kit); parts with one keep it.
// No mirror in kit data: a mirror flips the whole spread of copies, so each side is written out.
//
// The person is a little jointed figure with arms, hands and legs (characters.mjs), in a pose and holding things
// (`pose`, `hold` on the kit), that walks whenever it travels; boats bob and roll, turn the way they go and leave a
// wake; a sailing ship joins them; clouds are soft puffs in three kinds (cloud, storm, fog), drawn by effects.mjs. A
// kit whose parts depend on what is written gives `make(node)` (and `keepFor(node)`); `parts` is its plain default.

import { boatParts, personKeep, personParts, shipParts } from './characters.mjs'
import { NATURE_KITS } from './nature-kits.mjs'

export const KITS = Object.freeze({
  person: {
    about: 'a little toy figure with arms, hands and legs (a soldier, a worker, a crowd); pose: stand | walk | run | carry | point | fall; hold: sword | shield | spear | ladder | flag | tool (or two, one per hand); walks by itself whenever it travels',
    color: '#6e793d',
    keep: personKeep(),
    walks: true, // the motion builder's march moves it (story.mjs)
    legs: true, // its walk owns the body's bob and sway (rig.mjs), not the march's
    parts: personParts(),
    make: node => personParts({ pose: node.pose, hold: node.hold }),
    keepFor: node => personKeep({ hold: node.hold })
  },
  boat: {
    about: 'a landing boat: a flat hull, a ramp at the bow, a small wheelhouse aft; it bobs on the water and leaves a wake when it moves',
    color: '#7d8791',
    keep: [4.7, 2.3],
    parts: boatParts()
  },
  ship: {
    about: 'a sailing ship: a wooden hull, two masts with square sails, a flag; it bobs and leaves a wake when it moves',
    color: '#a2312b',
    keep: [5.0, 2.2],
    parts: shipParts()
  },
  plane: {
    about: 'a propeller plane: fuselage, straight wings, a tail',
    color: '#8a9096',
    keep: [2.6, 3.6],
    parts: [
      { name: 'fuselage', shape: 'capsule', radius: 0.19, length: 2.1, turn: [0, 0, 90] },
      { name: 'wings', shape: 'box', size: [0.62, 0.06, 3.3], round: 0.03, at: [0.25, 0, 0] },
      { name: 'tailplane', shape: 'box', size: [0.38, 0.05, 1.2], round: 0.02, at: [-1.12, 0.04, 0] },
      { name: 'fin', shape: 'box', size: [0.42, 0.5, 0.05], round: 0.02, at: [-1.12, 0.27, 0] },
      { name: 'propeller', shape: 'box', size: [0.04, 0.85, 0.09], at: [1.3, 0, 0], color: '#3a3e46', move: { type: 'spin', axis: 'x', speed: 6 } }
    ]
  },
  tank: {
    about: 'a tank: a low hull on two tracks, a turret with a gun',
    color: '#5e6b3b',
    keep: [2.9, 1.8],
    parts: [
      { name: 'hull', shape: 'box', size: [2.0, 0.5, 1.2], round: 0.08, at: [0, 0.5, 0] },
      { name: 'left track', shape: 'box', size: [2.2, 0.42, 0.3], round: 0.14, at: [0, 0.21, -0.58], color: '#2c2d31' },
      { name: 'right track', shape: 'box', size: [2.2, 0.42, 0.3], round: 0.14, at: [0, 0.21, 0.58], color: '#2c2d31' },
      { name: 'turret', shape: 'cylinder', radius: 0.42, height: 0.34, round: 0.06, at: [-0.1, 0.92, 0] },
      { name: 'gun', shape: 'cylinder', radius: 0.05, between: [[0.25, 0.94, 0], [1.45, 0.98, 0]] }
    ]
  },
  house: {
    about: 'a house: walls, a pitched roof, a door',
    color: '#d9cfbd',
    keep: [2.6, 2.2],
    parts: [
      { name: 'walls', shape: 'box', size: [2.0, 1.3, 1.6], at: [0, 0.65, 0] },
      { name: 'roof', shape: 'extrude', outline: [[-1.12, 0], [1.12, 0], [0, 0.82]], depth: 1.72, bevel: 0, at: [0, 1.3, 0], color: '#8f4a34' },
      { name: 'door', shape: 'box', size: [0.05, 0.62, 0.334], at: [1.0, 0.31, 0], color: '#5a3b26' }
    ]
  },
  tree: {
    about: 'a toy tree 1.6 tall, for maps and boards: a trunk and a round crown (real ones: pine, broadleaf)',
    color: '#4b7834',
    keep: [0.8, 0.8],
    parts: [
      { name: 'trunk', shape: 'cylinder', radius: 0.09, height: 0.95, at: [0, 0.475, 0], color: '#6b4a2e' },
      { name: 'crown', shape: 'sphere', size: [0.62, 0.72, 0.62], at: [0, 1.25, 0] }
    ]
  },
  ...NATURE_KITS,
  cloud: {
    about: 'a soft white cloud that drifts (soft puffs, lit from above)',
    color: '#eef1f5',
    keep: [2.8, 1.8],
    parts: [{ name: 'cloud', effect: 'cloud', weather: 'fair' }]
  },
  storm: {
    about: 'a dark storm cloud, tall with a flat top, rain falling under it',
    color: '#6b7380',
    keep: [4.2, 2.8],
    parts: [{ name: 'cloud', effect: 'cloud', weather: 'storm' }]
  },
  fog: {
    about: 'a low bank of fog lying along the ground, drifting slowly',
    color: '#dfe5ea',
    keep: [5.0, 2.6],
    parts: [{ name: 'fog', effect: 'cloud', weather: 'fog' }]
  },
  puff: {
    about: 'a puff of smoke with a bright core (a blast or a fire seen from afar; smoke, nothing more)',
    color: '#8d9096',
    material: 'paper',
    keep: [1.0, 1.0],
    parts: [
      { name: 'smoke', shape: 'sphere', size: [0.75, 0.6, 0.7], at: [0, 0.55, 0], move: { type: 'pulse', amount: 0.12, period: 1.8 } },
      { name: 'smoke top', shape: 'sphere', size: [0.5, 0.45, 0.5], at: [0.12, 1.05, -0.05], move: { type: 'pulse', amount: 0.15, period: 2.2 } },
      { name: 'core', shape: 'sphere', radius: 0.22, at: [0, 0.3, 0], material: 'glow', color: '#ffb347', move: { type: 'pulse', amount: 0.25, period: 0.9, glow: true } }
    ]
  }
})

export const KIT_NAMES = Object.freeze(Object.keys(KITS))
export const FORMATIONS = Object.freeze(['grid', 'scatter', 'line', 'vee'])

/**
 * A kit as written ({ kit, name, count, area, formation, seed, … the usual part fields }) → a plain group whose parts
 * all share one spread of `count` copies. The kit fields stay on the group, so reading the figure again (after an
 * edit to the count, say) builds the group afresh. Part names take the kit's name in front, so they stay unique.
 */
export function kitGroup (node, name) {
  const kit = KITS[node.kit]
  const { kit: kind, name: _name, count = 1, area, formation, seed, every, color, wire, material, group: _old, ...rest } = node
  const parts = kit.make ? kit.make(node) : kit.parts
  const kitKeep = kit.keepFor ? kit.keepFor(node) : kit.keep
  // An area far too small for the copies at the toy scale means smaller things (four ships in a harbour 2.5 long):
  // they shrink to fit it. Worked out afresh on every read, from what is written, and never written back.
  const size = count > 1 && node.scale === undefined ? kitShrink({ count, area, formation, keep: kitKeep }) : 1
  const keep = size < 1 ? pairOf(kitKeep).map(k => Math.round(k * size * 1e4) / 1e4) : kitKeep
  const spread = count > 1 ? { count, keep, ...(area ? { area } : {}), ...(formation ? { formation } : {}), ...(seed !== undefined ? { seed } : {}), ...(every ? { every } : {}), ...(size < 1 ? { size } : {}), ...(kit.vary ? { vary: true } : {}) } : null
  // Keys in one order, so reading the figure again gives exactly the same figure.
  return {
    kit: kind,
    name,
    ...(node.count !== undefined ? { count } : {}),
    ...(area ? { area } : {}),
    ...(formation ? { formation } : {}),
    ...(seed !== undefined ? { seed } : {}),
    ...(every !== undefined ? { every } : {}),
    ...rest,
    color: color ?? kit.color,
    wire: wire ?? 'edges',
    ...(material || kit.material ? { material: material ?? kit.material } : {}),
    // Each piece's id follows from its name, so reading the figure again (after any edit) keeps the same ids and the
    // crowd stays put instead of growing in again.
    group: parts.map(part => {
      const piece = `${name} ${part.name}`
      const id = piece.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
      const { share, ...own } = JSON.parse(JSON.stringify(part)) // share: [which, of how many] — this piece is for some of the copies only
      return { ...(id ? { id } : {}), ...own, name: piece, ...(spread ? { spread: { ...spread, ...(share ? { share } : {}) } } : {}) }
    })
  }
}

const pairOf = keep => Array.isArray(keep) ? keep : [keep || 0, keep || 0]

/**
 * How much a kit's copies shrink to fit the area written for them (1: they fit, or nearly, and a cramped area is widened
 * instead). Below half the room they need, the area says the things are smaller than the toy scale: they shrink to fit,
 * no smaller than a tenth.
 */
export function kitShrink ({ count, area = null, formation = 'grid', keep = 0 }) {
  if (!area || count < 2) return 1
  const [kx, kz] = pairOf(keep)
  let fit
  if (formation === 'line') {
    const alongZ = area[1] > area[0]
    const [along, across] = alongZ ? [kz, kx] : [kx, kz]
    fit = Math.min(Math.max(area[0], area[1]) / (along * count), Math.min(area[0], area[1]) / across)
  } else if (formation === 'vee') {
    const arms = Math.max(1, Math.ceil((count - 1) / 2))
    fit = Math.min(area[1] / (2 * kz * arms), area[0] / (kx * arms))
  } else {
    const g = formation === 'scatter' ? Math.max(kx, kz) : null
    const cols = gridColumns({ count, area, formation, keep })
    const rows = Math.ceil(count / cols)
    fit = Math.min(area[0] / (cols * (g ?? kx)), area[1] / (rows * (g ?? kz)))
  }
  return fit >= 0.5 ? 1 : Math.max(0.1, Math.round(fit * 100) / 100)
}

/**
 * Which row each copy of a spread belongs to, in the order spreadPoints gives them: the grid's rows (grid, scatter),
 * the leader then each pair of a vee, and runs of six along a line. A crowd with `every` arrives one row at a time.
 */
export function spreadRows ({ share = null, ...spread }) {
  const all = rowsOf(spread)
  return share ? all.filter((_, i) => i % share[1] === share[0]) : all
}

function rowsOf ({ count, area = null, formation = 'grid', keep = 0 }) {
  if (formation === 'line') return Array.from({ length: count }, (_, i) => Math.floor(i / 6))
  if (formation === 'vee') return Array.from({ length: count }, (_, i) => Math.ceil(i / 2))
  const cols = gridColumns({ count, area, formation, keep })
  return Array.from({ length: count }, (_, i) => Math.floor(i / cols))
}

function gridColumns ({ count, area = null, formation = 'grid', keep = 0 }) {
  const [kx, kz] = pairOf(keep)
  const scatter = formation === 'scatter'
  const [gx, gz] = scatter ? [Math.max(kx, kz), Math.max(kx, kz)] : [kx, kz]
  const [width, depth] = area || [Math.sqrt(count) * Math.max(gx, 1.2), Math.sqrt(count) * Math.max(gz, 1.2)]
  return Math.max(1, Math.min(count, Math.round(Math.sqrt(count * width / Math.max(depth, 1e-6)))))
}

/**
 * Where `count` copies stand, as [x, 0, z, yaw degrees], in an area [width, depth] (x, z) centred on 0, by formation:
 * grid (rows), scatter (rows with a seeded jitter and a little turn each), line (one row along the longer side), vee (a leader in
 * front at +x and two arms behind, like aircraft). `keep` [x, z]: middles stay at least this far apart; a cramped area
 * is widened. `vary`: each turned any way round and sized a little its own (a wood); `share` [k, n]: only every n-th of
 * them, from the k-th. Rows are then [x, 0, z, yaw, size]. Pure, so the same spread puts every part of a kit (body and head) on the same spot.
 */
export function spreadPoints ({ vary = false, share = null, ...spread }) {
  const all = standing(spread)
  if (vary) { const rand = mulberry((spread.seed ?? 1) * 104729 + 7); for (const spot of all) { spot[3] = rand() * 360; spot[4] = 0.74 + rand() * 0.5 } }
  return share ? all.filter((_, i) => i % share[1] === share[0]) : all
}

function standing ({ count, area = null, formation = 'grid', seed = 1, keep = 0 }) {
  const rand = mulberry(seed * 7919 + count)
  const [kx, kz] = pairOf(keep)
  const out = []
  if (formation === 'line') {
    // One row along the area's longer side (x unless the area is deeper than it is wide).
    const alongZ = Boolean(area && area[1] > area[0])
    const room = alongZ ? kz : kx
    const length = Math.max(area ? Math.max(area[0], area[1]) : count * Math.max(room, 1.2), room * (count - 1))
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? -length / 2 + length * i / (count - 1) : 0
      out.push(alongZ ? [0, 0, t, 0] : [t, 0, 0, 0])
    }
    return out
  }
  if (formation === 'vee') {
    const arms = Math.max(1, Math.ceil((count - 1) / 2))
    const width = Math.max(area?.[1] ?? count * 0.9, 2 * kz * arms)
    const depth = Math.max(area?.[0] ?? count * 0.9, kx * arms)
    out.push([depth / 2, 0, 0, 0])
    for (let i = 1; i < count; i++) {
      const k = Math.ceil(i / 2)
      const side = i % 2 ? 1 : -1
      out.push([depth / 2 - depth * k / arms, 0, side * width / 2 * k / arms, 0])
    }
    return out
  }
  const scatter = formation === 'scatter'
  // A turned copy needs room on every side: the larger keep both ways.
  const [gx, gz] = scatter ? [Math.max(kx, kz), Math.max(kx, kz)] : [kx, kz]
  let [width, depth] = area || [Math.sqrt(count) * Math.max(gx, 1.2), Math.sqrt(count) * Math.max(gz, 1.2)]
  const cols = gridColumns({ count, area, formation, keep })
  const rows = Math.ceil(count / cols)
  width = Math.max(width, cols * gx)
  depth = Math.max(depth, rows * gz)
  const cw = width / cols
  const cd = depth / rows
  // Each copy may wander from its cell's middle by at most half the room to spare, so neighbours stay `keep` apart.
  const jx = scatter ? Math.min(cw * 0.35, Math.max(0, (cw - gx) / 2)) : 0
  const jz = scatter ? Math.min(cd * 0.35, Math.max(0, (cd - gz) / 2)) : 0
  for (let i = 0; i < count; i++) {
    const c = i % cols
    const r = Math.floor(i / cols)
    let x = -width / 2 + cw * (c + 0.5)
    let z = -depth / 2 + cd * (r + 0.5)
    let yaw = 0
    if (scatter) {
      x += (rand() * 2 - 1) * jx
      z += (rand() * 2 - 1) * jz
      yaw = (rand() - 0.5) * 50
      // Stagger alternate rows by half a cell, so a crowd does not read as a parade.
      if (r % 2) x += Math.min(jx, cw * 0.25)
    }
    out.push([x, 0, z, yaw])
  }
  return out
}

function mulberry (seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
