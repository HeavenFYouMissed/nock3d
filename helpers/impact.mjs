// impact.mjs — a thing falls on a place at a moment: the ground breaks or caves in, pieces fly out, land and stay. And a
// thing that bursts apart. Metres and seconds; up is +y. Every piece's whole way is worked out here from its moment on, so
// it is the same at every run and may be shown at any second. No simulation: an arc, a few hops, rest.
//
// Read first: ejecta leave a crater at about 45 degrees, quickest near its middle and slowest at its rim
// (https://arxiv.org/pdf/1806.07665, https://arxiv.org/pdf/2308.01876).

const G = 9.81, DEG = 180 / Math.PI
const round = v => { const r = Math.round(v * 1e4) / 1e4; return r === 0 ? 0 : r }
const mix = (a, b, k) => a + (b - a) * k
/** An outline on the ground, [x, z], as an extrude laid flat (axis: 'y') wants it. */
const laid = outline => outline.map(([x, z]) => [x, -z]).reverse()
/** Numbers from 0 to 1, the same for the same seed. */
export function dice (seed = 1) {
  let s = Math.imul(seed + 11, 0x9e3779b1) >>> 0
  return (low = 0, high = 1) => { s = (s + 0x6d2b79f5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return low + (high - low) * (((x ^ (x >>> 14)) >>> 0) / 4294967296) }
}

/** A flat shape cut up as dry mud cracks: `points` [[x, y], …] each get the part of `outline` (no hollows in it) nearest to them. */
export function shatter (outline, points) {
  return points.map((p, n) => {
    let cell = outline
    for (const [m, q] of points.entries()) {
      if (m === n) continue
      const nx = q[0] - p[0], ny = q[1] - p[1], limit = (q[0] ** 2 + q[1] ** 2 - p[0] ** 2 - p[1] ** 2) / 2, next = []
      const off = c => c[0] * nx + c[1] * ny - limit
      cell.forEach((a, i) => {
        const b = cell[(i + 1) % cell.length], da = off(a), db = off(b)
        if (da <= 0) next.push(a)
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) next.push([mix(a[0], b[0], da / (da - db)), mix(a[1], b[1], da / (da - db))])
      })
      cell = next
      if (cell.length < 3) return null
    }
    let area = 0, x = 0, y = 0
    cell.forEach((a, i) => { const b = cell[(i + 1) % cell.length], c = a[0] * b[1] - b[0] * a[1]; area += c / 2; x += (a[0] + b[0]) * c / 6; y += (a[1] + b[1]) * c / 6 })
    if (Math.abs(area) < 1e-7) return null
    const at = [x / area, y / area]
    return { at, area: Math.abs(area), outline: cell.map(c => [round(c[0] - at[0]), round(c[1] - at[1])]) }
  }).filter(Boolean)
}

/**
 * The way of a thrown piece as a track: it leaves at `time` with `speed` [x, y, z], hops on the ground and comes to rest,
 * turned by `turn` degrees in all. `fall`: how far its middle lies above its resting height when it starts.
 */
export function thrown ({ time, speed, fall = 0, turn = [0, 0, 0], hidden = false, bounce = 0.3 }) {
  const rows = []
  let t = 0, [x, y, z] = [0, fall, 0], [vx, vy, vz] = speed
  for (let hop = 0; hop < 4; hop++) {
    const long = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * y))) / G, steps = Math.max(1, Math.ceil(long / 0.05))
    for (let k = hop ? 1 : 0; k <= steps; k++) { const s = long * k / steps; rows.push([t + s, x + vx * s, Math.max(0, y + vy * s - G * s * s / 2), z + vz * s]) }
    t += long; x += vx * long; z += vz * long; y = 0
    vy = Math.max(0, G * long - vy) * bounce
    vx *= 0.45; vz *= 0.45
    if (vy < 0.35) break
  }
  const slide = 0.18
  rows.push([t + slide, x + vx * slide / 2, 0, z + vz * slide / 2])
  // It turns with the ground it covers, so it is still when it stops.
  const far = [0]
  for (let i = 1; i < rows.length; i++) far.push(far[i - 1] + Math.hypot(...[1, 2, 3].map(a => rows[i][a] - rows[i - 1][a])))
  const keys = rows.filter((row, i) => !i || row[0] - rows[i - 1][0] > 1e-4).map(row => { const k = far[rows.indexOf(row)] / (far.at(-1) || 1); return { at: round(time + row[0]), by: [round(row[1]), round(row[2] - fall), round(row[3])], turn: turn.map(v => round(v * k)) } })
  if (hidden) { keys[0].scale = 0; keys[1].scale = 1 }
  return { type: 'track', keys }
}

/** A broken stone for a falling thing, about `size` across: a lump with flats knocked off it. It lands on one, `low` under its middle. */
function stone (size, seed, color) {
  const roll = dice(seed + 70), r = size / 2, low = round(r * 0.8), slab = size * 2
  const flats = Array.from({ length: 11 }, (_, i) => { const up = i ? roll(-0.75, 1) : -1, a = i * 2.39996 + roll(-0.4, 0.4), out = Math.sqrt(1 - up * up), far = (i ? r * roll(0.7, 0.88) : low) + slab / 2
    // A box whose top faces the middle, its own y along the flat's way out.
    return { shape: 'box', round: 0, size: [slab, slab, slab], at: [out * Math.cos(a) * far, up * far, out * Math.sin(a) * far].map(round), turn: aim([out * Math.cos(a), up, out * Math.sin(a)]) } })
  return { low, parts: [{ name: 'Boulder', shape: 'blob', size: [r * 1.95, r * 1.8, r * 1.9].map(round), lumps: 0.1, seed, material: 'stone', finish: 'smooth', color, cut: flats }] }
}
/** The turn, x then z, that lays a thing's own y along a way. */
const aim = ([x, y, z]) => [round(Math.atan2(z, y) * DEG), 0, round(-Math.asin(x) * DEG)]

/**
 * at       [x, y, z] on the ground, where it lands
 * time     the second it touches: nothing moves there before
 * size     metres across the thing that falls
 * force    0.5 a stone off a lorry, 1 a boulder from a cliff, 2 and more out of the sky
 * seed     another number, another way to break
 * from     [x, y, z]: where it is `fall` seconds before it lands, seen from `at`
 * ground   'slabs' (road, ice, a floor: it breaks into plates that tip up) or 'soft' (a field, sand: a crater with a rim)
 * top      { color, material, finish }: the ground's own look, for the pieces' upper side; `fresh`: the colour of the break
 * thick    metres of the plates; `reach`: metres from the middle to the edge of the break; `pieces`: how many plates
 * gravel   how many loose stones fly; `clear(x, z)` → true where none may come to rest (a lane somebody drives in)
 * thing    { parts, low }: what falls in place of a stone (low: its lowest point under its middle), or null for none
 * rock     the name of what falls
 * called, where: how the thing and the place are spoken of in `events`, the blow in words, for a film's `words`
 * flash    true, or seconds; `dust`: its colour, or false; `haze`: how much of it, 0 to 1 (little on wet ground)
 * → { parts: put them in the model; broken(part): the ground they lie in (not turned), whole before and with its hole after;
 *     events; hole: the hole alone, for a `cut`;
 *     facts: { time, at, reach, deep, rim, pieces, farthest } }
 */
export function impact ({
  name = 'Impact', at = [0, 0, 0], time = 1, size = 1, force = 1, seed = 1, from = [0, 18, 0], fall = 0.9, ground = 'slabs',
  top = { color: '#3a3b3d' }, fresh = '#77736a', earth = '#4b4137', thick, reach, pieces, gravel, clear = () => false, thing,
  rock = `${name} rock`, called = 'a big rock', where = 'the ground', color = '#77716a', flash = false, dust = '#a39b8c', haze = 0.6
} = {}) {
  const roll = dice(seed), soft = ground === 'soft'
  const R = reach ?? size * (soft ? 1.15 + 0.55 * force : 0.75 + 0.3 * force)
  const H = thick ?? (soft ? R * 0.09 : Math.min(0.16, R * 0.14)), deep = soft ? R * 0.42 : H + size * 0.16 * force, rim = soft ? R * 0.16 : H * 0.8
  const many = pieces ?? (soft ? 40 : 17), loose = gravel ?? Math.round(18 + 22 * force)

  // The edge of the break, uneven; and the plates inside it, small under the blow and larger towards the edge.
  const edge = Array.from({ length: 15 }, (_, i) => { const a = i / 15 * 2 * Math.PI, r = R * roll(0.8, 1.04); return [r * Math.cos(a), r * Math.sin(a)] })
  const seeds = Array.from({ length: many }, (_, i) => { const a = i * 2.39996 + roll(-0.35, 0.35), r = R * 0.96 * ((i + 0.4) / many) ** 0.62; return [r * Math.cos(a), r * Math.sin(a)] })
  const parts = [], group = []
  let farthest = 0
  const bowl = d => -H - (deep - H) * Math.max(0, 1 - (d / R) ** 2)

  for (const [n, cell] of shatter(edge, seeds).entries()) {
    const [x, z] = cell.at, d = Math.hypot(x, z), out = [x / (d || 1), z / (d || 1)], wide = Math.sqrt(cell.area), u = d / R
    let move
    if (soft && u < 0.97) {
      const v = Math.sqrt(G * R * mix(2.6, 0.9, u) * (0.6 + 0.4 * force)) * roll(0.8, 1.15), up = roll(0.62, 0.8)
      move = thrown({ time, speed: [out[0] * v * Math.sqrt(1 - up * up), v * up, out[1] * v * Math.sqrt(1 - up * up)], turn: [360 * Math.round(roll(-1, 1)) + roll(-16, 16), roll(-120, 120), 360 * Math.round(roll(-1, 1)) + roll(-16, 16)] })
      farthest = Math.max(farthest, d + Math.hypot(...[0, 2].map(k => move.keys.at(-1).by[k])))
    } else {
      // Pressed down at the middle, thrown up at the rim: a plate tips about its inner side.
      const tip = mix(8, 34, Math.min(1, u * 1.15)) * roll(0.4, 1.4), lift = u > 0.45 ? Math.sin(tip / DEG) * wide * 0.46 + rim * 0.3 : bowl(d) + H
      const turn = [out[1] * -tip + roll(-4, 4), roll(-7, 7), out[0] * tip + roll(-4, 4)], away = R * 0.07 * u * roll(0.5, 1.4), jump = (u > 0.35 ? roll(0.12, 0.34) * force * size * 0.6 : 0)
      const key = (after, k, up = 0) => ({ at: round(time + after), by: [round(out[0] * away * k), round(lift * k + up), round(out[1] * away * k)], turn: turn.map(v => round(v * k)) })
      const late = 0.02 * u
      move = { type: 'track', keys: [{ at: round(time), by: [0, 0, 0], turn: [0, 0, 0] }, key(0.05 + late, 0.75, jump * 0.55), key(0.12 + late, 1.25, jump), key(0.21 + late, 1.2, jump * 0.7), key(0.31 + late, 0.94), key(0.37 + late, 1.04, jump * 0.08), key(0.46 + late, 1)] }
    }
    // Its upper side is the ground as it was; the break is another stuff.
    const flat = { shape: 'extrude', axis: 'y', bevel: 0, outline: laid(cell.outline) }
    group.push({ name: `Piece ${n + 1}`, at: [round(x), 0, round(z)], move, group: [
      { name: `Top ${n + 1}`, ...flat, depth: round(H * 0.16), at: [0, round(-H * 0.08), 0], ...top },
      { name: `Break ${n + 1}`, ...flat, depth: round(H * 0.84), at: [0, round(-H * 0.58), 0], color: soft ? earth : fresh, material: 'matte' }
    ] })
  }
  // What lies under them: a bowl, on soft ground with a rim that runs out in tongues.
  const wave = [3, 5, 8, 13].map(n => [n, roll(0, 6.28), roll(0.4, 1)]), rough = a => wave.reduce((sum, [n, p, k]) => sum + k * Math.sin(n * a + p), 0) / 2.8
  const round12 = soft ? 14 : 8, rows = Array.from({ length: round12 + 1 }, (_, i) => Array.from({ length: 41 }, (_, j) => {
    const a = (j % 40) / 40 * 2 * Math.PI, far = soft ? 1.55 + 0.3 * rough(a) : 1.02, u = i / round12 * far, k = Math.max(0, (u - 1) / (far - 1))
    const y = !soft ? bowl(u * R) - H * 0.02 : u <= 1 ? -deep * (1 - u * u) + rim * u ** 4 * (1 + 0.3 * rough(a + 2)) : rim * (1 + 0.3 * rough(a + 2)) * (1 - k) ** 2 - 0.02 * R * k
    return [round(u * R * Math.cos(a)), round(y + (i % 14 ? deep * (soft ? 0.025 : 0.05) * rough(a * 2 + i * 1.7) : 0)), round(u * R * Math.sin(a))]
  }))
  group.push({
    name: 'Pit', shape: 'patch', rows, smooth: true, shell: round(H * 0.3), color: earth, material: 'matte',
    ...(soft &&
      { move: {
        type: 'track',
        keys: [{ at: round(time), by: [0, round(-rim * 1.1), 0] }, { at: round(time + 0.09), by: [0, round(rim * 0.1), 0] }, { at: round(time + 0.24), by: [0, 0, 0] }]
      } })
  })
  if (!soft) {
    // Cracks run on into the ground that held.
    for (let i = 0; i < 8; i++) {
      const a = (i + roll(0.15, 0.85)) / 8 * 2 * Math.PI, long = R * roll(0.3, 0.75), w = R * roll(0.012, 0.024), bend = long * roll(-0.13, 0.13)
      group.push({ name: `Crack ${i + 1}`, at: [round(R * 0.95 * Math.cos(a)), 0.002, round(R * 0.95 * Math.sin(a))], turn: [0, round(-a * DEG), 0], move: { type: 'track', keys: [{ at: round(time), scale: 0 }, { at: round(time + 0.07), scale: 1 }] }, group: [
        { name: `Line ${i + 1}`, shape: 'extrude', axis: 'y', bevel: 0, depth: 0.004, outline: [[0, -w], [long * 0.45, bend - w * 0.6], [long, bend * 0.4], [long * 0.45, bend + w * 0.6], [0, w]].map(p => p.map(round)), color: '#0c0c0d', material: 'matte' }] })
    }
  }
  // Loose stones: the quickest from the middle, the slowest from the rim.
  for (let i = 0; i < loose; i++) {
    const big = size * mix(0.045, 0.19, roll() ** 2) * (soft ? 1.3 : 1), tall = round(big * roll(0.45, 0.8))
    let move, start, tries = 0, end
    do {
      const a = roll(0, 2 * Math.PI), u = roll(0.2, 1), v = Math.sqrt(G * R * mix(4.2, 1.1, u) * (0.5 + 0.5 * force)) * roll(0.75, 1.2), up = roll(0.55, 0.86)
      start = [R * u * 0.8 * Math.cos(a), R * u * 0.8 * Math.sin(a)]
      move = thrown({ time, hidden: true, fall: -tall / 2, speed: [v * Math.cos(a) * Math.sqrt(1 - up * up), v * up, v * Math.sin(a) * Math.sqrt(1 - up * up)], turn: [360 * Math.round(roll(-2, 2)), roll(-200, 200), 360 * Math.round(roll(-2, 2))] })
      end = [0, 2].map((k, n) => start[n] + move.keys.at(-1).by[k])
    } while (tries++ < 40 && (Math.hypot(...end) < R * 1.05 || clear(at[0] + end[0], at[2] + end[1])))
    if (tries > 40) continue
    farthest = Math.max(farthest, Math.hypot(...end))
    const corners = Array.from({ length: 6 }, (_, k) => { const a = (k + roll(-0.3, 0.3)) / 6 * 2 * Math.PI, r = big / 2 * roll(0.7, 1.1); return [round(r * Math.cos(a)), round(r * Math.sin(a))] })
    group.push({ name: `Stone ${i + 1}`, at: [round(start[0]), 0, round(start[1])], move, group: [{ name: `Bit ${i + 1}`, shape: 'extrude', axis: 'y', bevel: round(tall * 0.14), depth: tall, outline: corners, color: i % 3 ? (soft ? earth : fresh) : (top.color ?? '#3a3b3d'), material: 'matte' }] })
  }
  // Nothing of this is there before the blow: until then the whole ground is (`broken`).
  const shown = (off, on) => ({ type: 'track', keys: [{ at: round(time - 0.0004), scale: off }, { at: time, scale: on }] })
  parts.push({ name, at, move: shown(0, 1), group })

  if (thing !== null) {
    const it = thing ?? stone(size, seed, color), sink = soft ? deep + size * 0.12 : (deep - H) * 0.75, g = G
    // Thrown down so that it is at `from` when the fall begins and touches at its moment.
    const v = from[1] / fall - g * fall / 2, keys = [{ at: round(Math.max(0, time - fall - 0.02)), by: from.map(round), scale: 0 }]
    const spin = [roll(-150, 150), roll(-60, 60), roll(-150, 150)]
    for (let k = 0; k <= 16; k++) { const s = fall * k / 16, left = 1 - k / 16; keys.push({ at: round(time - fall + s), by: [round(from[0] * left), round(k === 16 ? 0 : from[1] - v * s - g * s * s / 2), round(from[2] * left)], turn: spin.map(a => round(a * left)), scale: 1 }) }
    const lean = [roll(-9, 9), roll(-6, 6), roll(-9, 9)], settle = (after, down, k) => ({ at: round(time + after), by: [0, round(-sink * down), 0], turn: lean.map(a => round(a * k)) })
    keys.push(settle(0.035, 1, 0.2), settle(0.1, 0.72, 1.3), settle(0.16, 0.66, 1.5), settle(0.25, 1, 0.7), settle(0.36, 0.95, 1.05), settle(0.46, 1, 1))
    parts.push({ name: rock, at: [at[0], round(at[1] + it.low), at[2]], move: { type: 'track', keys: keys.filter((key, i) => !i || key.at > keys[i - 1].at) }, group: it.parts })
  }
  if (dust) {
    parts.push({
      name: `${name} dust`, effect: 'dust', at: [at[0], at[1] + 0.05, at[2]], size: round(R * (soft ? 1.3 : 1.7)), amount: 0.7, color: dust,
      trail: [[time, 0, 0, 0, haze], [round(time + 0.1), 0, 0, 0, haze], [round(time + 0.5), 0, 0, 0, round(haze * 0.15)], [round(time + 0.51), 0, 0, 0, 0]]
    })
  }
  if (flash) {
    const off = round(time + (flash === true ? 0.08 : flash))
    // Spikes of light out of the foot of it, and a glow that lights the place.
    const spike = i => {
      const a = i * 2.39996, up = roll(0.12, 0.6), long = size * roll(0.5, 1.15), out = Math.sqrt(1 - up * up), way = [out * Math.cos(a), up, out * Math.sin(a)]
      return {
        name: `Ray ${i + 1}`, shape: 'cone', radius: round(size * 0.05), height: round(long),
        at: way.map(v => round(v * (size * 0.3 + long / 2))), turn: aim(way), material: 'glow', color: '#ffe2b0'
      }
    }
    parts.push({
      name: `${name} flash`, at: [at[0], round(at[1] + size * 0.08), at[2]],
      group: [{ name: 'Glare', shape: 'sphere', size: [size, size * 0.4, size].map(round), material: 'glow', color: '#ffdca6' }, ...Array.from({ length: 13 }, (_, i) => spike(i))],
      move: { type: 'track', keys: [{ at: round(time - 0.001), scale: 0 }, { at: time, scale: 1 }, { at: round(off - 0.001), scale: 0.8 }, { at: off, scale: 0 }] }
    })
  }
  // The hole in the ground, a hair wider than the plates; and the ground, whole until the moment and broken from it on.
  const hole = { shape: 'extrude', axis: 'y', bevel: 0, outline: laid(edge).map(p => p.map(v => round(v * 1.002))), depth: round(deep * 2.8), at }
  const broken = part => [
    { ...part, move: shown(1, 0) },
    { ...part, name: `${part.name} with the hole`, cut: [part.cut ?? []].flat().concat({ ...hole, at: at.map((v, i) => round(v - (part.at?.[i] ?? 0))) }), move: shown(0, 1) }
  ]
  const m = v => `${Number(v.toFixed(1))} m`, off = time + (flash === true ? 0.08 : flash || 0)
  const events = [
    ...(thing === null ? [] : [{ from: round(Math.max(0, time - fall)), to: time, say: `${called}, about ${m(size)} across, falls ${Math.hypot(from[0], from[2]) > from[1] * 0.5 ? 'at a slant' : 'steeply'} out of the sky, quicker and quicker` }]),
    {
      from: time, to: round(time + 0.5),
      say: `${thing === null ? 'a blow lands' : `${called} hits`} ${where}: at that very moment, not before, ${soft
        ? `the soil caves in to a crater ${m(R * 2)} wide with a raised rim`
        : `the ground breaks into slabs over ${m(R * 2)}, pressed in at the middle and tipped up round the edge`}${flash ? `, with one brief flash (${Math.round((off - time) * 24)} frames)` : ''}`,
      after: `${thing === null ? '' : `${called} lies still in `}${soft ? 'the crater with its raised rim' : 'the broken, tipped up slabs, dull where they broke'}`
    },
    { from: time, to: round(time + 1.3), say: `${soft ? 'clods' : 'loose stones'} and dust fly outward to all sides, the quickest from the middle, up to ${m(farthest)} away; they fall in arcs, hop once or twice and lie still`, after: `${soft ? 'clods' : 'loose stones'} lie scattered round it` }
  ]
  return { parts, hole, broken, events, facts: { time, at, reach: round(R), deep: round(deep), rim: round(rim), pieces: group.length, farthest: round(farthest) } }
}

/**
 * A wall, a crate, a pane that bursts apart at `time`: it stands as one until then.
 * at       the middle of its foot; size: [width, height, depth], the wide side facing +z
 * hit      [x, y] on that side, from the middle of its foot; push: 1 away from +z, -1 towards it, 0 all ways (a crate)
 * reach    metres round the blow that break out; what lies above the gap falls, the rest stays
 */
export function burst ({ name = 'Wall', at = [0, 0, 0], size = [3, 2.4, 0.24], time = 1, force = 1, seed = 1, hit, push = 1, reach, pieces = 34, look = { color: '#9a5b43', material: 'matte' }, fresh = '#b98d76', dust = '#b9ab98', called = 'the wall' } = {}) {
  const roll = dice(seed), [w, h, d] = size, blow = hit ?? [0, h * 0.45], R = reach ?? (push ? Math.min(w, h) * 0.42 : Infinity)
  const outline = [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]]
  // What is thick breaks in its depth too: layers, each with cracks of its own.
  const layers = Math.max(1, Math.min(4, Math.round(d / Math.min(w, h) * 4))), t = d / layers
  const points = () => Array.from({ length: Math.ceil(pieces / layers) }, (_, i) => i % 3 ? [blow[0] + (R < 9e9 ? R : w) * roll(-0.8, 0.8), blow[1] + (R < 9e9 ? R : h) * roll(-0.8, 0.8)] : [roll(-w / 2, w / 2), roll(0, h)]).filter(([x, y]) => Math.abs(x) < w / 2 && y > 0 && y < h)
  const cells = Array.from({ length: layers }, (_, k) => shatter(outline, points()).map(cell => ({ ...cell, z: round((k + 0.5) * t - d / 2) }))).flat()
  const group = cells.map((cell, n) => {
    const [x, y] = cell.at, { z } = cell, off = [x - blow[0], y - blow[1]], away = Math.hypot(...off), out = away < R, above = !out && y > blow[1] && Math.abs(off[0]) < R * 0.8
    let move
    if (out || above) {
      const v = out ? force * mix(7, 2.2, Math.min(1, away / Math.min(R, Math.max(w, h)))) * roll(0.8, 1.2) : 0, lift = roll(0.1, 0.5)
      const speed = out ? [off[0] / (away || 1) * v * (push ? 0.45 : 0.9) + roll(-0.4, 0.4), v * lift, push ? -push * v * 0.85 : (z / d * 1.6 + roll(-0.3, 0.3)) * v] : [roll(-0.2, 0.2), 0, -push * roll(0.1, 0.5)]
      // It ends flat on its broad side.
      move = thrown({ time: above ? round(time + 0.08) : time, speed, fall: y - t / 2, turn: [(speed[2] < 0 ? -1 : 1) * (90 + 180 * Math.round(roll(0, 1.4))), 0, roll(-70, 70)] })
    }
    return {
      name: `${name} piece ${n + 1}`, at: [round(x), round(y), z], ...(move && { move }),
      group: [
        { name: `${name} face ${n + 1}`, shape: 'extrude', bevel: 0, depth: round(t), outline: cell.outline, ...look },
        {
          name: `${name} core ${n + 1}`, shape: 'extrude', bevel: 0, depth: round(t * 0.7),
          outline: cell.outline.map(p => p.map(v => round(v * 1.0005))), color: fresh, material: 'matte'
        }
      ]
    }
  })
  const parts = [{ name, at, group }]
  if (dust) parts.push({ name: `${name} dust`, effect: 'dust', at: [at[0] + blow[0], at[1] + 0.1, at[2]], size: round(Math.min(R, w) * 1.8), amount: 0.8, color: dust, trail: [[time, 0, blow[1] * 0.6, 0, 1], [round(time + 0.35), 0, 0.1, 0, 0.7], [round(time + 0.36), 0, 0, 0, 0]] })
  const flies = push ? ' to the side away from the blow' : ' to all sides'
  const events = [{ from: time, to: round(time + 1.2), say: `${called} bursts at that very moment: its pieces fly out${flies}, fall in arcs and lie still, dust rolls off`, after: `the pieces of ${called} lie on the ground` }]
  return { parts, events, facts: { time, at, moving: group.filter(each => each.move).length, pieces: group.length } }
}
