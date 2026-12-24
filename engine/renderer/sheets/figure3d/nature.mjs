// nature.mjs — trees, bushes, grass and rock grown from a seed, for the kits of those names (nature-kits.mjs). Our own
// code; triangles and colours only, no picture files. Pure numbers: shapes.mjs makes them into buffers, and
// helpers/nature.mjs asks where on a pine something can hang.
//
// How a plant is made, in the order a painter would block it in:
//   1. the wood. A pine: one straight stem and rings of branches, long and hanging low down, short and reaching at the
//      top. A broadleaf: a few masses of leaves are placed first, and the wood grows out to them, every new limb from the
//      nearest wood there is (so it forks the way a tree does); each piece is as thick as what it carries asks for.
//   2. the masses. Needles stand on the twigs; leaves lie on the skin of each mass and leave holes to see through.
//   3. the values, in the colours of the corners: dark and cool inside and below, the plant's own colour half way, light
//      and warm on the outer tips and on top. So a crown has its big shapes in any light.
//   4. the way each leaf takes the light: not by its own tilt (that glitters) but by the mass it belongs to.
//
// `fine`: near (one tree looked at), mid (a wood), far (a tree across the valley). The same seed grows the same wood at
// each, with fewer and larger leaves.
//
// Read for this: "Creation and Rendering of Realistic Trees" (J. Weber, J. Penn, 1995: length by height, bent branches,
// fewer and larger leaves far off); "Modeling Trees with a Space Colonization Algorithm" (A. Runions and others, 2007: a
// crown first, wood that competes for it). No code of either.

import { PLANT_HEIGHT } from './nature-kits.mjs'

// ---- small arithmetic -----------------------------------------------------------------------------------------------
const TAU = Math.PI * 2
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const size = a => Math.hypot(a[0], a[1], a[2])
const unit = a => { const l = size(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v))
const mix = (a, b, t) => a + (b - a) * t
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const across = a => unit(cross(a, Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))

function dice (seed) {
  let a = (Math.round(seed) * 7919 + 13) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const lattice = (i, j, k, s) => {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(k, 0x9e3779b1) ^ Math.imul(s + 17, 0x3c6ef372)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967295
}
/** Smooth noise in space, 0 to 1. */
export function noise (x, y, z, seed = 0) {
  const i = Math.floor(x); const j = Math.floor(y); const k = Math.floor(z)
  const f = v => v * v * (3 - 2 * v)
  const u = f(x - i); const v = f(y - j); const w = f(z - k)
  const row = (b, c) => mix(lattice(i, j + b, k + c, seed), lattice(i + 1, j + b, k + c, seed), u)
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w)
}
const layers = (p, by, seed) => noise(p[0] * by, p[1] * by, p[2] * by, seed) * 0.55 + noise(p[0] * by * 2.1, p[1] * by * 2.1, p[2] * by * 2.1, seed + 3) * 0.3 + noise(p[0] * by * 4.3, p[1] * by * 4.3, p[2] * by * 4.3, seed + 7) * 0.15

// ---- colour ---------------------------------------------------------------------------------------------------------
const linear = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
const rgb = hex => [1, 3, 5].map(i => linear(parseInt(hex.slice(i, i + 2), 16) / 255))
/** A plant's colour as the painter's three: its shadow (cool), itself, its light (warm). value 0 to 1 → colour. */
function valuesOf (hex) {
  const own = rgb(hex)
  const dark = [own[0] * 0.2, own[1] * 0.27, own[2] * 0.34]
  const light = [own[0] * 1.95 + 0.035, own[1] * 1.5 + 0.02, own[2] * 1.15 + 0.004]
  return v => {
    const t = clamp(v)
    return t < 0.5 ? [0, 1, 2].map(i => mix(dark[i], own[i], t * 2)) : [0, 1, 2].map(i => mix(own[i], light[i], t * 2 - 1))
  }
}
/**
 * The painter's order for leaves and needles (steps.mjs): the crown at its darkest first, then lighter greens, each on fewer
 * of them than the one before. Every leaf is one touch of the brush: it takes a tone whole, and the chance already in `v`
 * is what scrubs the borders between them. (Half of the way only: a wood of posters is not what is wanted.)
 */
const TONES = [[0.16, 0.06], [0.34, 0.27], [0.5, 0.45], [0.66, 0.64], [1, 0.86]]
const stepped = v => mix(v, TONES.find(t => v <= t[0])?.[1] ?? 0.95, 0.7)
const SNOW = [0.8, 0.86, 0.95]

// ---- triangles ------------------------------------------------------------------------------------------------------
function sheet () {
  const places = []; const ways = []; const tints = []; const corners = []; const spots = []
  return {
    get count () { return places.length / 3 },
    /** A corner: where, which way it takes the light, its colour, and how open to the light it is (0 to 1). */
    put (p, n, c, open = 1) {
      places.push(p[0], p[1], p[2]); ways.push(n[0], n[1], n[2]); tints.push(c[0], c[1], c[2], 0.52 + 0.48 * clamp(open))
      return places.length / 3 - 1
    },
    face (a, b, c) { corners.push(a, b, c) },
    /** Where on the picture of a bough the last corner lies (for `card`, below). */
    spot (u, v) { spots.push(u, v) },
    /** A round stick through `points` ([{ p, r }]), `sides` round, coloured by paint(share along, angle, way). */
    stick (points, sides, paint, plates = 0) {
      let side = null
      const first = places.length / 3
      points.forEach(({ p, r }, k) => {
        const way = unit(sub(points[Math.min(points.length - 1, k + 1)].p, points[Math.max(0, k - 1)].p))
        side = side ? unit(add(side, way, -dot(side, way))) : across(way)
        const other = cross(way, side)
        for (let i = 0; i <= sides; i++) {
          const a = (i % sides) / sides * TAU
          const n = add([side[0] * Math.cos(a), side[1] * Math.cos(a), side[2] * Math.cos(a)], other, Math.sin(a))
          const wide = typeof r === 'function' ? r(a) : r
          this.put(add(p, n, wide), n, paint(k / (points.length - 1), a, n), smooth(plates * 0.35, plates, wide))
        }
      })
      for (let k = 0; k + 1 < points.length; k++) {
        for (let i = 0; i < sides; i++) {
          const a = first + k * (sides + 1) + i; const b = a + sides + 1
          corners.push(a, a + 1, b, a + 1, b + 1, b)
        }
      }
    },
    /** The numbers: { position, normal, figTint, index }. */
    get buffers () { return { position: new Float32Array(places), normal: new Float32Array(ways), figTint: new Float32Array(tints), ...(spots.length ? { uv: new Float32Array(spots) } : {}), index: places.length / 3 > 65535 ? new Uint32Array(corners) : new Uint16Array(corners) } }
  }
}

/** The same way through the points, bent and not broken: `n` pieces to each. */
function bent (points, n) {
  if (n < 2 || points.length < 3) return points
  const out = []
  for (let k = 0; k + 1 < points.length; k++) {
    const [a, b, c, d] = [Math.max(0, k - 1), k, k + 1, Math.min(points.length - 1, k + 2)].map(i => points[i])
    for (let s = 0; s < n; s++) {
      const t = s / n
      const p = [0, 1, 2].map(i => 0.5 * (2 * b.p[i] + (c.p[i] - a.p[i]) * t + (2 * a.p[i] - 5 * b.p[i] + 4 * c.p[i] - d.p[i]) * t * t + (3 * b.p[i] - a.p[i] - 3 * c.p[i] + d.p[i]) * t ** 3))
      out.push({ p, r: mix(b.r, c.r, t) })
    }
  }
  out.push(points.at(-1))
  return out
}

/** Bark's values: darker low down and underneath, lighter where the sky reaches it. */
const barkPaint = (hex, H) => {
  const at = valuesOf(hex)
  return (share, a, n, y = 1) => at(0.34 + 0.2 * n[1] + 0.12 * smooth(0, H * 0.3, y))
}

// ---- pictures of boughs ----------------------------------------------------------------------------------------------
// In a wood a bough is a few large faces with a picture of a bough on them (woods.mjs draws the pictures from the very
// needles and leaves below, at start-up). Four different ones to a sheet, two by two.
const cellAt = (cell, u, v) => [(cell % 2 + 0.01 + u * 0.98) / 2, ((cell >> 1) + 0.01 + v * 0.98) / 2]
const over = (a, b) => a.map((v, i) => Math.min(2.2, v / b[i]))

// ---- a pine ---------------------------------------------------------------------------------------------------------
const NEEDLES = { near: { every: 0.0019, wide: 0.13, long: 1.15, twigs: 1 }, mid: { every: 0.0088, wide: 0.27, long: 1.45, twigs: 0.8 }, far: { every: 0.036, wide: 0.6, long: 2.2, twigs: 0.45 } }

function pine ({ seed, fine, color, bark, snow, deep, fir = false, sheet: cell }) {
  const H = PLANT_HEIGHT.pine
  const roll = dice(seed); const each = dice(seed + 101) // the wood's own throws, and the needles'
  const wood = sheet(); const leaves = sheet(); const drifts = sheet(); const holds = []
  const card = fine === 'card'; const how = NEEDLES[card ? 'mid' : fine]
  const value = valuesOf(color); const barkAt = barkPaint(bark, H)
  const full = fir ? 1.24 + roll() * 0.16 : 0.88 + roll() * 0.3 // how wide this one is
  const bare = fir ? 0.05 + roll() * 0.02 : 0.13 + roll() * 0.1 // how much of the stem is bare
  const sway = [roll() * TAU, roll() * TAU, 0.012 + roll() * 0.016]
  const stemAt = t => [Math.sin(t * 3.1 + sway[0]) * sway[2] * H * t, t * H, Math.cos(t * 2.6 + sway[1]) * sway[2] * H * t]
  const stemWide = t => H * (0.0155 * (1 - t) ** 0.85 + 0.0012)
  const rings = fine === 'near' ? 22 : fine === 'mid' ? 11 : 5
  wood.stick(Array.from({ length: rings + 1 }, (_, k) => {
    const t = k === 0 ? 0 : ((k - 1) / (rings - 1)) ** 1.25
    const flare = 1 + 0.75 * Math.exp(-Math.max(0, t) * 42)
    const wide = stemWide(Math.max(0, t)) * flare
    return { p: k === 0 ? [0, deep ? -0.4 : -0.02, 0] : stemAt(t), r: a => wide * (1 + 0.13 * (flare - 1) * Math.cos(a * 5 + seed)) }
  }), fine === 'near' ? 14 : fine === 'mid' ? 7 : 4, (share, a, n) => barkAt(share, a, n, share * H), H * 0.008)

  /** Needles all round a twig from a to b. `out`: how far out in the crown it is (0 the stem, 1 the tip). */
  function needles (a, b, out, high, hue) {
    if (card) return
    const line = sub(b, a); const long = size(line); const way = unit(line)
    const s = across(way); const o = cross(way, s)
    const many = Math.max(1, Math.round(long / (H * how.every * (fir ? 1.25 : 1)) * (0.85 + each() * 0.3)))
    const stem = stemAt(high)
    for (let k = 0; k < many; k++) {
      const t = (k + each()) / many
      const p = add(a, line, t)
      const turn = k * 2.399963 + each() * 1.2
      const round = add([s[0] * Math.cos(turn), s[1] * Math.cos(turn), s[2] * Math.cos(turn)], o, Math.sin(turn))
      const d = unit(add(add(round, way, 0.75 + t * 0.55), [0, 1, 0], 0.18))
      const l = H * (fir ? 0.019 : 0.0165) * how.long * (0.75 + each() * 0.5) * (1 - 0.35 * t)
      const tip = add(p, d, l)
      const flat = unit(cross(d, [each() - 0.5, each() - 0.5, each() - 0.5]))
      const w = l * how.wide * 0.5
      const from = unit([p[0] - stem[0], 0, p[2] - stem[2]])
      const n = unit(add(add([from[0] * 0.75, 0.42 + high * 0.25, from[2] * 0.75], d, 0.5), [0, 1, 0], d[1] < 0 ? -0.45 : 0.1))
      const place = clamp(out * 0.75 + t * 0.25)
      const lit = 0.04 + 0.5 * place ** 1.4 + 0.2 * d[1] + 0.1 * high + 0.13 * (each() - 0.5) + hue
      const white = snow && d[1] > 0.2 && place > 0.4 && each() < 0.42
      const low = value(stepped(lit) - 0.16); const top = white ? SNOW : value(stepped(lit) + 0.1)
      const i = leaves.put(add(p, flat, w), n, white ? SNOW : low, place * 0.6)
      leaves.put(add(p, flat, -w), n, low, place * 0.6)
      leaves.put(tip, n, top, place)
      leaves.face(i, i + 1, i + 2)
    }
  }

  function branch (t, turn, long, dead) {
    const start = stemAt(t)
    const rise = mix(-0.3, 0.95, t ** 1.25) + (roll() - 0.5) * 0.24
    const steps = fine === 'near' ? 7 : fine === 'mid' ? 4 : 2
    const hang = 0.55 * (1 - t) + 0.1
    let p = start; let bend = turn
    const wide = Math.min(stemWide(t) * 0.55, H * 0.0011 + long * 0.0115)
    const points = [{ p, r: wide }]
    const curl = cell === undefined ? (roll() - 0.5) * 0.5 : 0
    for (let k = 1; k <= steps; k++) {
      const s = k / steps
      const up = rise - hang * Math.sin(Math.PI * Math.min(1, s * 0.95)) * 0.8 + (dead ? -0.1 : 0.5) * s * s * (1 - 0.4 * t)
      bend += curl / steps
      p = add(p, [Math.cos(bend) * Math.cos(up), Math.sin(up), Math.sin(bend) * Math.cos(up)], long / steps)
      points.push({ p, r: wide * (1 - s) ** 0.8 + H * 0.0004 })
    }
    if (fine !== 'far' && !card) wood.stick(points, fine === 'near' ? 5 : 3, (share, a, n) => barkAt(share, a, n, t * H).map(c => c * (0.55 + 0.3 * share)))
    if (dead) return
    holds.push({ points: points.map(q => q.p), t, turn, long, stem: start })
    if (snow && each() < 0.8) drift(points, long, t)
    const hue = (roll() - 0.5) * 0.14
    const at = s => { const f = Math.min(points.length - 1.0001, s * (points.length - 1)); const i = Math.floor(f); return add(points[i].p, sub(points[i + 1].p, points[i].p), f - i) }
    if (card) { // a roof of two slopes along the bough
      const which = Math.floor(each() * 4); const way = each() < 0.5 ? 1 : -1; const cuts = long > H * 0.08 ? 4 : 2; const wide = long * 0.52
      let last = null
      for (let k = 0; k <= cuts; k++) {
        const s = k / cuts; const p = at(s); const ahead = unit(sub(at(Math.min(1, s + 0.05)), at(Math.max(0, s - 0.05)))); const side = unit(cross(ahead, [0, 1, 0]))
        const row = [-1, 0, 1].map(i => {
          const q = add(add(k === cuts ? add(p, ahead, long * 0.08) : p, side, i * wide), [0, 1, 0], i ? -wide * 0.62 : H * 0.002)
          const from = unit([q[0] - start[0], 0, q[2] - start[2]])
          const n = unit(add(add([from[0] * 0.7, 0.5 + t * 0.25, from[2] * 0.7], side, i * 0.45), [0, 1, 0], i ? -0.12 : 0.12))
          const lit = value(0.45 + 0.12 * t + hue + (i ? -0.05 : 0.05))
          const out = leaves.put(q, n, over(lit, value(0.5)), 0.35 + 0.65 * s)
          leaves.spot(...cellAt(which, s, 0.5 + i * way * 0.5))
          return out
        })
        if (last) for (let i = 0; i < 2; i++) { leaves.face(last[i], last[i + 1], row[i]); leaves.face(last[i + 1], row[i + 1], row[i]) }
        last = row
      }
      return
    }
    const whole = Math.max(3, Math.round(long / (H * 0.0165) * (0.9 + roll() * 0.2)))
    const twigs = Math.max(2, Math.round(whole * how.twigs))
    const naked = 0.16 + 0.12 * (1 - t) // near the stem there is no light, and no needles
    for (let k = 0; k < twigs; k++) {
      const s = naked + (1 - naked) * (k + 0.3) / twigs
      const a = at(s); const ahead = unit(sub(at(Math.min(1, s + 0.08)), at(Math.max(0, s - 0.08))))
      const side = unit(cross(ahead, [0, 1, 0])); const left = k % 2 ? 1 : -1
      const l = long * 0.5 * (1 - s * 0.74) * smooth(naked - 0.12, naked + 0.25, s) * (0.65 + each() * 0.7) + H * 0.008
      const d = unit(add(add(ahead, side, left * (0.85 + each() * 0.35)), [0, 1, 0], -0.24 * (1 - t) + (each() - 0.5) * 0.3))
      const b = add(a, d, l)
      if (fine === 'near' && l > H * 0.02) wood.stick([{ p: a, r: H * 0.0008 }, { p: b, r: H * 0.0003 }], 3, () => value(0.1))
      needles(a, b, s, t, hue)
    }
    needles(at(naked + 0.1), at(1), 0.7, t, hue)
    needles(at(0.86), add(at(1), sub(at(1), at(0.9)), 0.35), 1, t, hue + 0.05)
  }

  /** Snow as it lies on a bough: a thick lumpy strip along the top of it, widest where the twigs carry it. */
  function drift (points, long, t) {
    const at = s => { const f = Math.min(points.length - 1.0001, s * (points.length - 1)); const i = Math.floor(f); return add(points[i].p, sub(points[i + 1].p, points[i].p), f - i) }
    const from = 0.24 + each() * 0.16; const to = 0.97; const steps = fine === 'near' ? 14 : fine === 'mid' ? 5 : 2; const round = fine === 'near' ? 10 : 5
    let last = null
    const salt = each() * 50
    for (let k = 0; k <= steps; k++) {
      const s = mix(from, to, k / steps); const p = at(s); const way = unit(sub(at(Math.min(1, s + 0.05)), at(Math.max(0, s - 0.05))))
      const side = unit(cross(way, [0, 1, 0])); const up = cross(side, way)
      const end = Math.sin(Math.PI * clamp(k / steps, 0.0, 1)) ** 0.5
      const lump = 1.5 * smooth(0.26, 0.72, noise(s * 8 + salt, t * 30, salt)) + 0.05
      const wide = (long * 0.17 * (1 - s * 0.6) + H * 0.004) * end * lump; const high = Math.min(wide * 0.62, H * 0.008) * (0.75 + 0.5 * noise(s * 14, salt, 3))
      const row = []
      for (let i = 0; i <= round; i++) {
        const a = Math.PI * (i / round) // the upper half round, and a flat foot in the needles
        const c = Math.cos(a) * (1 + 0.35 * (noise(s * 16 + salt, i * 0.9, 8) - 0.5)); const h = Math.sin(a)
        const q = add(add(add(p, side, c * wide), up, h * high + H * 0.0016), [0, 1, 0], -c * c * wide * 0.35)
        const n = unit(add(add([0, 0, 0], side, Math.cos(a) * 0.8), up, h + 0.25))
        const shade = 0.72 + 0.28 * h
        row.push(drifts.put(q, n, [SNOW[0] * shade * shade, SNOW[1] * shade ** 1.5, SNOW[2] * shade ** 0.8]))
      }
      if (last) for (let i = 0; i < round; i++) { drifts.face(last[i], row[i], last[i + 1]); drifts.face(last[i + 1], row[i], row[i + 1]) }
      last = row
    }
  }

  if (cell !== undefined) { // one bough lying flat, for its picture: along x, 1 long
    branch(0.4, 0, H * 0.19, false)
    return flat([leaves, ...(snow ? [drifts] : [])], stemAt(0.4), H * 0.19 * 1.08, 1.04 / 1.08)
  }

  let turn = roll() * TAU
  for (let t = bare; t < 0.975;) {
    const reach = H * 0.262 * full * ((1 - t) ** (fir ? 0.96 : 0.88)) * (0.62 + 0.38 * smooth(bare - 0.02, bare + 0.17, t)) + H * 0.012
    const many = 5 + Math.floor(roll() * 2.4)
    turn += 0.7 + roll() * 0.9
    for (let k = 0; k < many; k++) {
      if (roll() < 0.07) continue // one that came off
      const dead = t < bare + 0.07 && roll() < 0.6
      branch(clamp(t + (roll() - 0.5) * 0.012, 0, 0.99), turn + (k + (roll() - 0.5) * 0.45) / many * TAU, reach * (0.66 + roll() * 0.52) * (dead ? 0.42 : 1), dead)
    }
    // Between two rings: a couple of lesser ones.
    const gap = (0.04 * (1 - t) ** 0.7 + 0.012) * (fir ? 0.82 : 1)
    for (let k = 0; k < 2; k++) if (roll() < 0.75) branch(clamp(t + gap * 0.5, 0, 0.99), roll() * TAU, reach * (0.35 + roll() * 0.3), false)
    t += gap * (0.8 + roll() * 0.45)
  }
  needles(stemAt(0.955), add(stemAt(1), [0, 1, 0], H * 0.012), 1, 1, 0.05)
  return { wood, leaves, snow: drifts, holds, top: stemAt(1) }
}

/** Laid out for its picture: x 0 to 1 along it, z -0.5 to 0.5 across, y towards the eye. */
function flat (sheets, foot, long, wide) {
  const all = sheets.map(one => one.buffers); const total = all.reduce((sum, b) => sum + b.position.length, 0) / 3
  const out = { position: new Float32Array(total * 3), normal: new Float32Array(total * 3), figTint: new Float32Array(total * 4), index: [] }
  let at = 0
  for (const b of all) {
    for (let i = 0; i < b.position.length; i += 3) {
      out.position[at * 3 + i] = (b.position[i] - foot[0]) / long
      out.position[at * 3 + i + 1] = (b.position[i + 1] - foot[1]) / long
      out.position[at * 3 + i + 2] = (b.position[i + 2] - foot[2]) / long / wide
    }
    out.normal.set(b.normal, at * 3); out.figTint.set(b.figTint, at * 4)
    for (const i of b.index) out.index.push(i + at)
    at += b.position.length / 3
  }
  out.index = new Uint32Array(out.index)
  return out
}

/** A leafy twig seen from above, for its picture. */
function leafySheet ({ seed, color, snow, sheet: cell }) {
  const each = dice(seed * 31 + cell * 7 + 3); const leaves = sheet(); const wood = sheet()
  const value = valuesOf(color); const brown = () => valuesOf('#5b4a3c')(0.35)
  const tips = []
  const twig = (a, turn, long, r, deep) => {
    const points = [{ p: a, r }]; let p = a; let way = turn
    for (let k = 0; k < 4; k++) {
      way += (each() - 0.5) * 0.5
      p = add(p, [Math.cos(way), (each() - 0.45) * 0.3, Math.sin(way)], long / 4)
      points.push({ p, r: r * (1 - k * 0.2) })
      tips.push({ p, way })
      if (deep && k < 3) twig(p, way + (k % 2 ? 1 : -1) * (0.7 + each() * 0.5), long * (0.62 - k * 0.1), r * 0.6, deep - 1)
    }
    wood.stick(points, 4, brown)
  }
  twig([0.02, 0, 0], 0, 0.78, 0.009, 2)
  const long = 0.108
  for (const { p, way } of tips) for (let k = 0; k < 3; k++) {
    const turn = way + (each() - 0.5) * 3.4; const l = long * (0.65 + each() * 0.6)
    const d = unit([Math.cos(turn), (each() - 0.4) * 0.5, Math.sin(turn)]); const face = unit([(each() - 0.5) * 0.9, 1, (each() - 0.5) * 0.9])
    const side = unit(cross(d, face)); const up = cross(side, d); const a = add(p, up, 0.02 + each() * 0.05)
    if (Math.abs(a[2] + d[2] * l) > 0.47 || a[0] + d[0] * l > 0.98 || a[0] + d[0] * l < 0.01) continue
    const white = snow && each() < 0.6; const lit = 0.2 + a[1] * 1.5 + each() * 0.42
    const c = white ? SNOW : value(lit); const c2 = white ? SNOW : value(lit + 0.1)
    // Six corners and a fold: a leaf and not a diamond.
    const ribs = [[0, 0], [0.22, 0.24], [0.52, 0.31], [0.8, 0.17], [1, 0]]
    const row = ribs.map(([t, w]) => [leaves.put(add(add(a, d, t * l), side, w * l), unit(add(up, side, -0.4)), c), leaves.put(add(add(a, d, t * l), up, -0.03 * l), up, c2), leaves.put(add(add(a, d, t * l), side, -w * l), unit(add(up, side, 0.4)), c2)])
    for (let i = 0; i + 1 < row.length; i++) for (let j = 0; j < 2; j++) { leaves.face(row[i][j], row[i][j + 1], row[i + 1][j]); leaves.face(row[i][j + 1], row[i + 1][j + 1], row[i + 1][j]) }
  }
  return flat([wood, leaves], [0, 0, 0], 1, 1)
}

// ---- a broadleaf, a bare tree, a bush -------------------------------------------------------------------------------
const LEAVES = { near: { many: 1, big: 1 }, mid: { many: 0.36, big: 1.62 }, far: { many: 0.075, big: 3.3 } }

/** Points spread evenly over a ball, moved about a little. */
const roundabout = (k, n, roll) => {
  const y = 1 - 2 * (k + 0.5) / n; const r = Math.sqrt(Math.max(0, 1 - y * y)); const a = k * 2.399963 + roll() * 0.7
  return unit([Math.cos(a) * r + (roll() - 0.5) * 0.35, y + (roll() - 0.5) * 0.3, Math.sin(a) * r + (roll() - 0.5) * 0.35])
}

function broadleaf ({ kind, seed, fine, color, bark, snow, deep, bare = false, dead = false }) {
  const bush = kind === 'bush'
  const H = PLANT_HEIGHT[kind]
  const roll = dice(seed + 31); const each = dice(seed + 409)
  const wood = sheet(); const leaves = sheet()
  const value = valuesOf(color); const barkAt = barkPaint(bark, H)

  // The crown: masses of leaves of different sizes round a middle that is not quite over the stem.
  const lean = [(roll() - 0.5) * 0.09 * H, 0, (roll() - 0.5) * 0.09 * H]
  const middle = bush ? [0, H * 0.3, 0] : [lean[0], H * 0.6, lean[2]]
  const wide = bush ? [H * 0.5, H * 0.46, H * 0.46] : [H * (0.31 + roll() * 0.06), H * (0.25 + roll() * 0.03), H * (0.29 + roll() * 0.06)]
  const masses = []
  const count = bush ? 11 : 24 + Math.floor(roll() * 5)
  for (let k = 0; k < count; k++) {
    const d = roundabout(k, count, roll)
    if (d[1] < (bush ? -0.25 : -0.55)) continue
    const far = 0.74 + roll() * 0.32
    const r = H * (bush ? 0.17 + roll() * 0.09 : 0.075 + roll() ** 1.5 * 0.078) * (d[1] > 0.5 ? 1.12 : 1)
    masses.push({ at: [0, 1, 2].map(i => middle[i] + d[i] * wide[i] * far), r: [r * 1.18, r * 0.82, r * 1.12], seed: k })
  }
  if (!bush) for (let k = 0; k < 3; k++) { const a = roll() * TAU; masses.push({ at: [middle[0] + Math.cos(a) * wide[0] * 0.35, middle[1] + (roll() - 0.25) * wide[1] * 0.8, middle[2] + Math.sin(a) * wide[2] * 0.35], r: [H * 0.12, H * 0.09, H * 0.12], seed: 50 + k }) }

  // The wood: points, each on its parent. A new limb starts where the way to it is shortest, counted from there and, in
  // part, all the way from the ground: only the first gives a snake, only the second a broom.
  const nodes = []
  const node = (p, from) => { nodes.push({ p, from, way: from < 0 ? 0 : nodes[from].way + size(sub(p, nodes[from].p)), load: 0, next: -1, most: 0 }); return nodes.length - 1 }
  if (bush) for (let k = 0; k < 4; k++) { const a = k * 1.7 + roll(); node([Math.cos(a) * H * 0.05, deep ? -0.2 : -0.01, Math.sin(a) * H * 0.05], -1) } else {
    const top = 0.25 + roll() * 0.09; const steps = 6
    let on = node([0, deep ? -0.35 : -0.02, 0], -1)
    for (let k = 1; k <= steps; k++) { const t = k / steps; on = node([lean[0] * t * 0.35 + (Math.sin(t * 4 + seed) - Math.sin(seed)) * 0.007 * H, top * H * t, lean[2] * t * 0.35 + (Math.cos(t * 3.3 + seed) - Math.cos(seed)) * 0.007 * H], on) }
  }
  function reach (to, { home = 0.42, pace = 0.05, crook = 0.012, lift = bush ? 0.16 : 0.07 } = {}) {
    let best = -1; let least = Infinity
    nodes.forEach((q, k) => {
      const away = sub(to, q.p); const d = size(away)
      if (d < 1e-6) return
      const cost = d * (1 + (away[1] < 0 ? 0.7 : 0)) + q.way * home + (!bush && q.p[1] < 0.2 * H ? H : 0)
      if (cost < least) { least = cost; best = k }
    })
    const start = nodes[best].p; const line = sub(to, start); const long = size(line)
    const steps = Math.max(1, Math.round(long / (H * pace)))
    let on = best
    for (let k = 1; k <= steps; k++) {
      const t = k / steps; const free = Math.sin(Math.PI * t)
      const p = add(start, line, t)
      p[1] -= free * long * lift // a limb goes out first and then up
      if (k < steps) for (let i = 0; i < 3; i++) p[i] += (roll() - 0.5) * 2 * crook * H
      on = node(p, on)
    }
    return on
  }
  const ends = []
  const near = [...masses].sort((a, b) => size(sub(a.at, middle)) - size(sub(b.at, middle)))
  for (const mass of near) if (!(dead && roll() < 0.3)) reach(dead ? add(mass.at, sub(mass.at, middle), -roll() * 0.4) : mass.at)
  for (const mass of near) {
    const many = bare ? (dead ? 4 : 13) : fine === 'far' ? 0 : bush ? 3 : 5
    for (let k = 0; k < many; k++) {
      const d = roundabout(k, many, roll)
      if (d[1] < -0.55) d[1] *= -0.6
      const s = 0.72 + roll() * 0.3
      ends.push(reach([0, 1, 2].map(i => mass.at[i] + d[i] * mass.r[i] * s), { home: 0.2, pace: 0.035, crook: 0.006, lift: 0.08 }))
    }
  }
  if (bare && !dead && fine !== 'far') { // and the fine twigs against the sky
    const from = [...ends]
    for (const end of from) for (let k = 0; k < (fine === 'near' ? 4 : 2); k++) {
      const p = nodes[end].p; const way = unit(sub(p, nodes[nodes[end].from].p)); const out = unit(sub(p, middle))
      const d = unit(add(add(add(way, out, 0.5), [roll() - 0.5, roll() - 0.4, roll() - 0.5], 1.5), [0, 1, 0], 0.25))
      let back = end; for (let s = k * 2; s > 0 && nodes[back].from >= 0; s--) back = nodes[back].from
      const mid = node(add(add(nodes[back].p, d, H * (0.025 + roll() * 0.02)), [roll() - 0.5, roll() - 0.5, roll() - 0.5], H * 0.008), back)
      node(add(nodes[mid].p, unit(add(d, [0, 1, 0], 0.3)), H * (0.02 + roll() * 0.025)), mid)
    }
  }
  // How thick: what a fork carries on is what its branches add up to (as areas, nearly), from the tips down.
  for (let k = nodes.length - 1; k >= 0; k--) {
    const n = nodes[k]
    n.load = Math.max(n.load, 1)
    if (n.from >= 0) { const f = nodes[n.from]; f.load += n.load; if (n.load > f.most) { f.most = n.load; f.next = k } }
  }
  const heaviest = Math.max(...nodes.map(n => n.load))
  const stout = H * (bush ? 0.016 : 0.027)
  const thick = n => Math.max(H * (bare ? 0.0011 : 0.0016), stout * (n.load / heaviest) ** 0.46)
  const thin = fine === 'near' ? 0 : fine === 'mid' || fine === 'card' ? H * 0.0028 : H * 0.0075
  nodes.forEach((n, k) => {
    if (n.from >= 0 && nodes[n.from].next === k) return // carried on by the limb before it
    let line = n.from >= 0 ? [{ p: nodes[n.from].p, r: Math.min(thick(nodes[n.from]) * 0.8, thick(n) * 1.25) }] : []
    for (let at = k; at >= 0; at = nodes[at].next) line.push({ p: nodes[at].p, r: thick(nodes[at]) })
    if (line.length < 2 || line[1].r < thin) return
    if (line.length > 2) line.at(-1).r *= 0.4
    const r = n.from >= 0 ? line[1].r : stout
    line = bent(line, fine !== 'near' ? 1 : r > stout * 0.4 ? 4 : r > stout * 0.12 ? 2 : 1)
    if (n.from < 0 && !bush) { // the foot spreads into roots
      line.splice(1, Math.max(1, line.findIndex(q => q.p[1] > H * 0.06)) - 1)
      const up = line[1]; const base = line[0].p; const low = [base[0], 0, base[2]]; const wide = up.r
      const root = k => a => wide * (1 + k * (0.75 + 0.42 * Math.cos(a * 5 + seed) + 0.2 * Math.cos(a * 3 + 1)))
      line[0].r = root(1)
      line.splice(1, 0, ...[[0.02, 0.92], [0.13, 0.55], [0.3, 0.28], [0.58, 0.1]].map(([t, k]) => ({ p: add(low, sub(up.p, low), t), r: root(k) })))
    }
    const sides = Math.round(clamp(r / stout * 14, 3, fine === 'near' ? 14 : fine === 'mid' ? 7 : 4))
    const height = n.p[1]
    wood.stick(line, sides, (share, a, way) => barkAt(share, a, way, height + share * H * 0.2).map(c => bare ? c : c * mix(1, 0.62, smooth(H * 0.35, H * 0.6, height))), stout * 0.75)
  })
  if (bare) return { wood, leaves }

  // The leaves: on the skin of each mass, few underneath, none where another mass covers them.
  const card = fine === 'card'; const how = LEAVES[card ? 'mid' : fine]
  const long = H * (bush ? 0.05 : 0.0148) * how.big
  for (const mass of masses) {
    const own = (lattice(mass.seed, seed, 5, 1) - 0.5) * 0.12 // some masses are lighter
    const many = card ? Math.round((bush ? 11 : 24) * (0.5 + mass.r[0] / (H * (bush ? 0.24 : 0.14)))) : Math.round((bush ? 420 : 1900) * how.many * (mass.r[0] / (H * (bush ? 0.24 : 0.14))) ** 2)
    for (let k = 0; k < many; k++) {
      const y = 1 - 2 * each(); const a = each() * TAU; const s = Math.sqrt(1 - y * y)
      const d = [Math.cos(a) * s, y, Math.sin(a) * s]
      if (y < -0.25 && each() < 0.62) continue
      const lump = noise(d[0] * 2.3 + mass.seed * 9, d[1] * 2.3, d[2] * 2.3, seed)
      const deep = 0.66 + 0.5 * lump * (1 - each() ** 2 * 0.45)
      const p = [0, 1, 2].map(i => mass.at[i] + d[i] * mass.r[i] * deep)
      if (p[1] < (bush ? H * 0.03 : H * 0.3)) continue
      const inside = masses.some(m => m !== mass && ((p[0] - m.at[0]) / m.r[0]) ** 2 + ((p[1] - m.at[1]) / m.r[1]) ** 2 + ((p[2] - m.at[2]) / m.r[2]) ** 2 < 0.42)
      if (inside) continue
      if (noise(p[0] / H * 13, p[1] / H * 13, p[2] / H * 13, seed + 5) < 0.3) continue // the holes the sky shows through
      const out = unit([0, 1, 2].map(i => (p[i] - middle[i]) / wide[i]))
      const rim = clamp(size([0, 1, 2].map(i => (p[i] - middle[i]) / wide[i])) / 1.15)
      const n = unit(add(add(add([0, 0, 0], unit([0, 1, 2].map(i => d[i] / mass.r[i])), 0.62), out, 0.5), [each() - 0.5, each() - 0.5, each() - 0.5], 0.5))
      // A leaf hangs from its stalk: out and down, its face turned more or less to the sky.
      const face = unit(add(add(d, [0, 1, 0], 0.55), [each() - 0.5, each() - 0.5, each() - 0.5], 1.5))
      const way = unit(add(cross(face, [each() - 0.5, each() - 0.5, each() - 0.5]), [0, -1, 0], 0.25))
      if (card) { // a whole twig at once, bent a little over the mass
        const flatly = unit(add(add(d, [0, 1, 0], 0.35), [each() - 0.5, each() - 0.5, each() - 0.5], 1.1)); const along = unit(cross(flatly, [each() - 0.5, each() - 0.5, each() - 0.5])); const wideways = cross(along, flatly)
        const big = H * (bush ? 0.3 : 0.108) * (0.8 + each() * 0.45); const which = Math.floor(each() * 4)
        const lit = 0.06 + 0.28 * smooth(-0.7, 0.8, d[1]) + 0.18 * smooth(-0.6, 0.9, out[1]) + 0.18 * rim ** 2 + 0.17 * (deep - 0.8) + own + 0.12 * (each() - 0.5)
        const c = over(value(lit), value(0.52)); const open = rim * smooth(-0.8, 0.5, d[1]); const first = leaves.count
        for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) {
          const u = a / 2 - 0.5; const w = b - 0.5
          leaves.put(add(add(add(p, along, u * big), wideways, w * big), flatly, -Math.abs(u) * big * 0.3), unit(add(n, along, u * 0.5)), c, open); leaves.spot(...cellAt(which, a / 2, b))
        }
        for (let a = 0; a < 2; a++) { const i = first + a * 2; leaves.face(i, i + 1, i + 2); leaves.face(i + 1, i + 3, i + 2) }
        continue
      }
      const side = unit(cross(way, face)); const l = long * (0.7 + each() * 0.6)
      const lit = 0.0 + 0.3 * smooth(-0.7, 0.8, d[1]) + 0.2 * smooth(-0.6, 0.9, out[1]) + 0.18 * rim ** 2 + 0.17 * (deep - 0.8) + own + 0.17 * (each() - 0.5)
      const white = snow && d[1] > 0.35
      const c = white ? SNOW : value(stepped(lit)); const c2 = white ? SNOW : value(stepped(lit) + 0.09)
      const open = rim * smooth(-0.8, 0.5, d[1])
      const i = leaves.put(add(p, way, -l * 0.5), n, c, open)
      leaves.put(add(add(p, side, l * 0.31), face, l * 0.06), n, c2, open)
      leaves.put(add(p, way, l * 0.55), n, c2, open)
      leaves.put(add(add(p, side, -l * 0.31), face, l * 0.06), n, c, open)
      leaves.face(i, i + 1, i + 2); leaves.face(i, i + 2, i + 3)
    }
  }
  return { wood, leaves }
}

// ---- grass ----------------------------------------------------------------------------------------------------------
function grass ({ seed, fine, color, snow }) {
  const H = PLANT_HEIGHT.grass
  const roll = dice(seed + 77); const leaves = sheet(); const value = valuesOf(color)
  const blades = { near: 70, mid: 26, far: 9 }[fine]; const steps = fine === 'near' ? 3 : 2
  for (let k = 0; k < blades; k++) {
    const a = k * 2.399963; const far = Math.sqrt((k + 0.5) / blades)
    const out = [Math.cos(a), 0, Math.sin(a)]
    const foot = [out[0] * far * H * 0.42 + (roll() - 0.5) * 0.04, -0.02, out[2] * far * H * 0.42 + (roll() - 0.5) * 0.04]
    const long = H * (1.15 - far * 0.45) * (0.65 + roll() * 0.5); const bend = 0.25 + far * 0.6 + roll() * 0.35
    const side = unit(cross(out, [roll() - 0.5, 1, roll() - 0.5])); const wide = H * 0.021 * (fine === 'near' ? 1 : fine === 'mid' ? 1.7 : 3)
    const n = unit([out[0] * 0.35, 1, out[2] * 0.35]); const own = (roll() - 0.5) * 0.2
    let last = null
    for (let s = 0; s <= steps; s++) {
      const t = s / steps; const lie = bend * t * t
      const p = add(add(foot, [0, 1, 0], long * t * Math.cos(lie * 0.8)), out, long * lie * 0.62)
      const c = snow && t > 0.6 ? SNOW : value(0.08 + 0.62 * t + own * t)
      if (s === steps) { leaves.face(last, last + 1, leaves.put(p, n, c, t)); break }
      const w = wide * (1 - t * 0.6)
      const i = leaves.put(add(p, side, w), n, c, t); leaves.put(add(p, side, -w), n, c, t)
      if (last !== null) { leaves.face(last, last + 1, i); leaves.face(last + 1, i + 1, i) }
      last = i
    }
  }
  return { wood: sheet(), leaves }
}

// ---- rock -----------------------------------------------------------------------------------------------------------
/**
 * A stone: a ball that planes were broken off, its edges worn round, lying in beds. `radius(d)` → how far out it is that
 * way and how near an edge that is. Any point of its skin comes from this, so every fineness is the same stone.
 */
function stoneForm (seed, { wide = [1, 1, 1], planes = 15, sharp = 26, beds = 0, level = 0 }) {
  const roll = dice(seed + 5)
  const cuts = Array.from({ length: planes }, (_, k) => {
    const d = roundabout(k, planes, roll)
    return { n: d, h: 0.74 + roll() * 0.3 }
  })
  if (level) { for (const cut of cuts) { cut.n = unit([cut.n[0], cut.n[1] * 0.22, cut.n[2]]); cut.h *= 1.04 } }
  if (level) cuts.push({ n: unit([(roll() - 0.5) * 0.14, 1, (roll() - 0.5) * 0.14]), h: 0.72 }, { n: [0, -1, 0], h: 0.7 })
  const bed = unit([(roll() - 0.5) * 0.5, 1, (roll() - 0.5) * 0.5])
  return d => {
    let sum = 0; let first = 0; let second = 0
    for (const { n, h } of cuts) {
      const v = Math.max(0, dot(d, n)) / h
      if (v > first) { second = first; first = v } else if (v > second) second = v
      sum += v ** sharp
    }
    let r = 1 / sum ** (1 / sharp)
    const p = [d[0] * r, d[1] * r, d[2] * r]
    r *= 1 + (layers(p, 2.1, seed) - 0.5) * 0.09 + (layers(p, 7, seed + 11) - 0.5) * 0.04
    let ledge = 0
    if (beds) { const at = dot(p, bed) * beds + noise(p[0] * 1.5, p[1] * 1.5, p[2] * 1.5, seed + 2) * 0.8; const f = at - Math.floor(at); ledge = smooth(0.0, 0.16, f) * (1 - smooth(0.84, 1, f)); r *= 1 - 0.055 * (1 - ledge) }
    return { p: [d[0] * r * wide[0], d[1] * r * wide[1], d[2] * r * wide[2]], edge: smooth(0.93, 0.995, second / (first || 1)), ledge: beds ? ledge : 1 }
  }
}

const GRID = { near: 38, mid: 15, far: 6 }
/** The skin of a stone, on the six sides of a box blown up to a ball, so its corners are spread evenly. */
function stone (out, seed, { fine, color, deep, at = [0, 0, 0], big = 1, turn = 0, grid, ...form }) {
  const n = Math.max(3, Math.round(grid ?? GRID[fine])); const of = stoneForm(seed, form); const value = valuesOf(color)
  const c = Math.cos(turn); const s = Math.sin(turn)
  const spin = p => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]
  const step = 0.7 / n
  for (let f = 0; f < 6; f++) {
    const axis = f >> 1; const sign = f & 1 ? -1 : 1; const first = out.count
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const u = Math.tan((i / n * 2 - 1) * Math.PI / 4); const v = Math.tan((j / n * 2 - 1) * Math.PI / 4)
      const q = [0, 0, 0]; q[axis] = sign; q[(axis + 1) % 3] = u * sign; q[(axis + 2) % 3] = v
      const d = unit(q); const a = across(d); const b = cross(d, a)
      const here = of(d)
      const way = unit(cross(sub(of(unit(add(d, a, step))).p, of(unit(add(d, a, -step))).p), sub(of(unit(add(d, b, step))).p, of(unit(add(d, b, -step))).p)))
      const y = here.p[1] / (form.wide?.[1] ?? 1)
      const lit = 0.36 + 0.24 * here.edge * (0.6 + 0.4 * way[1]) + 0.15 * way[1] - 0.3 * (1 - here.ledge) - 0.2 * smooth(-0.1, -0.55, y) + (layers(here.p, 1.3, seed + 21) - 0.5) * 0.3
      const p = spin(here.p)
      if (!deep) p[1] = Math.max(p[1], -at[1] / big) // it stands on its own flat foot; one of a crowd is sunk in the land
      out.put([p[0] * big + at[0], p[1] * big + at[1], p[2] * big + at[2]], spin(way), value(lit), 1)
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = first + j * (n + 1) + i; const b = a + n + 1; out.face(a, a + 1, b); out.face(a + 1, b + 1, b) }
  }
}

/** A piece of a cliff: beds of rock one on the other, each broken along its own upright joints and standing in or out. */
function cliff ({ seed, fine, color, deep }) {
  const H = PLANT_HEIGHT.cliff
  const roll = dice(seed + 61); const out = sheet(); const value = valuesOf(color)
  const round = { near: 150, mid: 64, far: 28 }[fine]; const inner = { near: 5, mid: 2, far: 1 }[fine]
  const wide = [H * 0.62, H * 0.42]
  const joints = Array.from({ length: 13 }, (_, k) => ({ a: (k + roll() * 0.7) / 13 * TAU, h: 0.74 + roll() * 0.3 }))
  const beds = []
  for (let y = deep ? -0.12 * H : -0.02; y < H;) {
    const tall = H * (0.035 + roll() ** 1.3 * 0.22)
    beds.push({
      low: y, high: Math.min(H, y + tall), out: (roll() - 0.5) * 0.035 - (y / H) * 0.13,
      joints: joints.map(j => ({ a: j.a + (roll() - 0.5) * 0.03, h: j.h * (1 + (roll() - 0.5) * 0.035) * (roll() < 0.3 ? 0.76 + roll() * 0.13 : 1) }))
    })
    y += tall
  }
  const rim = (bed, a, y) => {
    let sum = 0
    for (const j of bed.joints) sum += Math.max(0, Math.cos(a - j.a) / j.h) ** 70
    const p = [Math.cos(a), y / H * 1.6, Math.sin(a)]
    const r = (1 / sum ** (1 / 70)) * (1 + bed.out) * (1 + (layers(p, 3.2, seed) - 0.5) * 0.13 + (layers(p, 11, seed + 4) - 0.5) * 0.045)
    return [Math.cos(a) * r * wide[0], y, Math.sin(a) * r * wide[1]]
  }
  const rows = []
  beds.forEach((bed, b) => {
    const tall = bed.high - bed.low; const soft = Math.min(tall * 0.14, H * 0.008)
    const steps = [0, ...Array.from({ length: inner }, (_, k) => (k + 1) / (inner + 1)), 1]
    for (const s of steps) rows.push({ bed, b, y: bed.low + tall * s, pull: s === 0 || s === 1 ? soft : 0, shade: s === 0 ? -0.2 : s === 1 ? 0.12 : 0, tilt: Math.sin(b * 2.3) })
  })
  const slope = [(roll() - 0.5) * 0.12, (roll() - 0.5) * 0.12]
  const points = rows.map(row => Array.from({ length: round + 1 }, (_, i) => {
    const a = (i % round) / round * TAU
    const p = rim(row.bed, a, row.y); const k = 1 - row.pull / Math.hypot(p[0], p[2])
    p[0] *= k; p[2] *= k
    p[1] += (p[0] * slope[0] + p[2] * slope[1]) * smooth(0, H * 0.2, row.y) + (noise(p[0] * 0.9, row.b * 3, p[2] * 0.9, seed + 8) - 0.5) * H * 0.02
    return p
  }))
  for (const row of points) row[round] = row[0]
  const quads = []; const around = new Map() // the faces that meet at a corner
  const quad = (a, b, c, d, shade) => {
    const n = unit(cross(sub(c, a), sub(b, a)))
    for (const p of [a, b, c, d]) { if (!around.has(p)) around.set(p, []); around.get(p).push(n) }
    quads.push({ four: [a, b, c, d], n, shade })
  }
  for (let k = 0; k + 1 < rows.length; k++) for (let i = 0; i < round; i++) quad(points[k][i], points[k][i + 1], points[k + 1][i], points[k + 1][i + 1], (rows[k].shade + rows[k + 1].shade) / 2 + rows[k].tilt * 0.05)
  // The top: closed over its own rim, a little uneven.
  const last = points.at(-1); const ringsIn = fine === 'far' ? 2 : 6
  const inward = s => last.map((p, i) => { const q = [p[0] * (1 - s), p[1], p[2] * (1 - s)]; q[1] += (layers([q[0], 0, q[2]], 0.8, seed + 15) - 0.35) * H * 0.07 * smooth(0, 0.3, s); return i === round ? null : q })
  let before = last
  for (let k = 1; k <= ringsIn; k++) { const now = inward(k / ringsIn); now[round] = now[0]; for (let i = 0; i < round; i++) quad(before[i], before[i + 1], now[i], now[i + 1], 0.05); before = now }
  for (const { four, n, shade } of quads) {
    const i = out.count
    for (const p of four) { // soft along a face, hard over an edge
      const way = unit(around.get(p).filter(m => dot(m, n) > 0.8).reduce((sum, m) => add(sum, m), [0, 0, 0]))
      out.put(p, way, value(0.42 + shade + 0.18 * way[1] + (layers(p, 0.55, seed + 9) - 0.5) * 0.36))
    }
    out.face(i, i + 2, i + 1); out.face(i + 1, i + 2, i + 3)
  }
  return out
}

function rock (plan) {
  const { kind, seed, fine } = plan
  const out = sheet(); const roll = dice(seed + 3)
  if (kind === 'cliff') return cliff(plan)
  if (kind === 'slab') stone(out, seed, { ...plan, wide: [0.95, 0.34, 0.68], planes: 9, sharp: 34, beds: 2.6, level: 1, at: [0, 0.2, 0], turn: roll() * TAU })
  else if (kind === 'stones') {
    for (let k = 0; k < 9; k++) {
      const a = k * 2.399963 + roll(); const far = 0.12 + 0.62 * Math.sqrt(k / 9) + roll() * 0.12; const big = (k === 0 ? 0.24 : 0.07 + roll() ** 2 * 0.15)
      stone(out, seed * 17 + k, { ...plan, wide: [1.15, 0.72, 0.95], planes: 10, sharp: 26, big, at: [Math.cos(a) * far, big * 0.28, Math.sin(a) * far], turn: roll() * TAU, grid: { near: 14, mid: 6, far: 3 }[fine] * (0.6 + big * 2) })
    }
  } else stone(out, seed, { ...plan, wide: [0.86 + roll() * 0.12, 0.62 + roll() * 0.08, 0.72 + roll() * 0.12], planes: 13, sharp: 44, beds: roll() < 0.55 ? 2.2 : 0, at: [0, 0.4, 0], turn: roll() * TAU })
  return out
}

// ---- what the shape kernel asks for ---------------------------------------------------------------------------------
const grown = new Map() // the last few grown: a plant's wood and its leaves are two parts of one tree
/** The triangles of one part of a plant: { kind, part, seed, fine, color, bark, bare, dead, snow } → { position, normal, figTint, index }. */
export function plantBuffers (plan) {
  if (plan.part === 'rock') return rock(plan).buffers
  const { part, ...tree } = plan
  const key = JSON.stringify(tree)
  let made = grown.get(key)
  if (!made) {
    made = (tree.kind === 'pine' ? pine : tree.kind === 'grass' ? grass : broadleaf)(tree)
    grown.set(key, made)
    if (grown.size > 6) grown.delete(grown.keys().next().value)
  }
  return made[part].buffers
}

/**
 * The boughs of a pine, as it is grown (7 tall): { boughs: [{ points along it, t: how high up the stem, turn, long, stem }], top }.
 */
export function pineBoughs (seed, fir = false) {
  const { holds, top } = pine({ seed: seed * 10, fine: 'near', color: '#3f6242', bark: '#75604f', fir })
  return { boughs: holds, top }
}

/** One of the four boughs a wood's pictures are drawn from, laid flat: { position, normal, figTint, index }. */
export const plantSheet = ({ kind, color, bark, snow, fir }, cell) => kind === 'pine'
  ? pine({ seed: 900 + cell, fine: 'near', color, bark, snow, fir, sheet: cell })
  : leafySheet({ seed: 900, color, snow, sheet: cell })

/** A rough radius, before anything is grown. */
export const plantRadius = ({ kind }) => PLANT_HEIGHT[kind] * (kind === 'pine' || kind === 'broadleaf' ? 0.62 : 0.9)
