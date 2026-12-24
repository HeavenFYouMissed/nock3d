// rooms.mjs — houses one can go into. A house drawn solid, for the look of its street, becomes a real one: walls with a
// thickness, its own doorways and windows open in them, floors, a stair, and furniture with room to move between it.
//
//   import { goInside } from 'nock3d/rooms'
//   goInside(house, { person: 0.34 })                                a house already drawn (any group), made hollow
//   goInside(house, { person: 0.34, rooms: ['shop', 'bedroom'] })    what each floor is, from the ground up
//
// The group comes back with everything outside where it was: roof, chimney, sashes, shutters, balcony. The house may be at any
// `at` and `turn`; inside its own group its walls run along x and z. Its body is its biggest box, or an extruded outline
// (a gable). The door is the part with "door" in its name; windows are the thin things on its walls that have holes, glow
// or are glass. Anything missed: `door: [x, z]`, `windows: [{ x, y, z, wide, tall }]` in the group's own space
// (`clear: true`: one big pane, no bars).
//
// `back: 0.3` makes the wall behind that much thicker (metres): for a house that stands into a slope or a terrace. The walk check
// names what sticks into the rooms.
//
// More: open ('near': it opens to whoever walks up and shuts behind them; or how far it stands open, degrees, 0 is shut; 100), walls and boards (colours inside), tint (a function on
// every colour in here), warm (how much lamplight is on them, 0 to 1), furnish: false, floors: [heights].
// Rooms: 'kitchen', 'living', 'bedroom', 'shop', 'tavern', 'workshop', 'store', 'empty', or your own [{ thing, at, turn }].
// Each thing is also a function on its own, FURNITURE.table(m, look) → parts on the floor at 0, 0, its front to +z.
import { PERSON, size } from './sizes.mjs'
import { rail, stairs } from './ways.mjs'

const r4 = v => Math.round(v * 1e4) / 1e4
const D = Math.PI / 180
const { min, max, abs } = Math
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('') }
const dark = (c, k) => mix(c, '#1a1512', k)

// ---- reading the house that is there --------------------------------------------------------------------------------------
/** Every piece of a group with its box in the group's space, copies of a row each on their own. Quarter turns only. */
function pieces (list, at = [0, 0, 0], turn = 0, path = []) {
  const out = []
  for (const node of list) {
    const [tx = 0, ty = 0, tz = 0] = node.turn || [], own = turn + ty, scale = Array.isArray(node.scale) ? node.scale : [node.scale ?? 1, node.scale ?? 1, node.scale ?? 1]
    const about = ([x, y, z], a) => { const c = Math.cos(a * D), s = Math.sin(a * D); return [x * c + z * s, y, z * c - x * s] }
    const count = node.repeat?.count || 1, step = node.repeat?.step || [0, 0, 0]
    for (let n = 0; n < count; n++) for (const flip of node.mirror ? [1, -1] : [1]) {
      const spot = (node.at || [0, 0, 0]).map((v, k) => v + step[k] * n); if (node.mirror) spot['xyz'.indexOf(node.mirror)] *= flip
      const place = about(spot, turn).map((v, k) => v + at[k]), trail = [...path, { node, n }]
      if (node.group) { out.push(...pieces(node.group, place, own, trail)); continue }
      let half = extent(node); if (!half) continue
      let low = half[0].map((v, k) => v * scale[k]), high = half[1].map((v, k) => v * scale[k])
      const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(k => about([k & 1 ? high[0] : low[0], k & 2 ? high[1] : low[1], k & 4 ? high[2] : low[2]], own))
      low = [0, 1, 2].map(k => place[k] + min(...corners.map(c => c[k]))); high = [0, 1, 2].map(k => place[k] + max(...corners.map(c => c[k])))
      out.push({ node, trail, low, high, turn: own, tilted: Boolean(tx || tz || own % 90), size: low.map((v, k) => high[k] - v), mid: low.map((v, k) => (v + high[k]) / 2) })
    }
  }
  return out
}
/** A shape's own box, for the shapes houses are made of. */
function extent (node) {
  const around = (x, y, z) => [[-x / 2, -y / 2, -z / 2], [x / 2, y / 2, z / 2]]
  if (node.shape === 'box') { const s = Array.isArray(node.size) ? node.size : [node.size, node.size, node.size]; return around(...s) }
  if (node.shape === 'extrude' && node.outline) { const xs = node.outline.map(p => p[0]), ys = node.outline.map(p => p[1]); return [[min(...xs), min(...ys), -node.depth / 2], [max(...xs), max(...ys), node.depth / 2]] }
  if (node.shape === 'cylinder') {
    const r = max(node.radius ?? 0, node.radiusTop ?? 0, node.radiusBottom ?? 0) * 2
    return node.axis === 'z' ? around(r, r, node.height) : node.axis === 'x' ? around(node.height, r, r) : around(r, node.height, r)
  }
  return null
}

// ---- the four walls --------------------------------------------------------------------------------------------------------
/** The side a thing hangs on: along it `u`, up `y`. Sides: 0 front +z, 1 right +x, 2 back -z, 3 left -x. */
const SIDES = [{ turn: 0, k: 0, out: 1 }, { turn: 90, k: 2, out: 1 }, { turn: 180, k: 0, out: -1 }, { turn: 270, k: 2, out: -1 }]
const over = (a, b, gap = 0) => a.u0 < b.u1 + gap && a.u1 > b.u0 - gap && a.y0 < b.y1 + gap && a.y1 > b.y0 - gap

/** A wall with openings: one sheet, each opening reaching the floor cut into its outline, the others holes in it. */
function wall (name, outline, thick, openings, look) {
  const floor = min(...outline.map(p => p[1])), doors = openings.filter(o => o.y0 <= floor + 1e-6).sort((a, b) => a.u0 - b.u0), holes = openings.filter(o => o.y0 > floor + 1e-6)
  // The outline starts at its low left corner and goes round by the low right one.
  const foot = [outline[0], ...doors.flatMap(o => [[o.u0, floor], [o.u0, o.y1], [o.u1, o.y1], [o.u1, floor]]), ...outline.slice(1)]
  return {
    name, shape: 'extrude', outline: foot.map(p => p.map(r4)),
    ...(holes.length ? { holes: holes.map(o => [[o.u0, o.y0], [o.u0, o.y1], [o.u1, o.y1], [o.u1, o.y0]].map(p => p.map(r4))) } : {}),
    depth: r4(thick), bevel: 0, material: 'matte', ...look
  }
}

/** A house one can go into, from one that is only drawn. */
export function goInside (house, {
  person = 1, rooms, open = 100, walls: plaster = '#e9dcc4', boards = '#9a7048', tint = c => c, warm = 0.3, furnish = true, floors: given,
  door: at, windows: more = [], glass = '#dfeaf2', back: thicker = 0, name = house?.name || 'House'
} = {}) {
  if (!Array.isArray(house?.group)) throw new Error('goInside: give it the house as a group: { name, at, turn, group: [ … ] }')
  const m = size(person), all = pieces(house.group), copy = structuredClone(house)
  // The body: the biggest solid.
  const bulk = piece => piece.size[0] * piece.size[1] * piece.size[2]
  const solid = all.filter(({ node, tilted }) => !tilted && (node.shape === 'box' || (node.shape === 'extrude' && !node.holes?.length)) && !/roof/i.test(node.name || ''))
  const upright = ({ node, low, size: s }) => node.shape === 'box' || node.outline.filter(p => abs(p[1] - min(...node.outline.map(q => q[1]))) < s[1] * 0.02).length === 2 && low[1] < min(...all.map(p => p.low[1])) + s[1] * 0.2
  const body = solid.filter(upright).sort((a, b) => bulk(b) - bulk(a))[0]
  if (!body || body.size[1] < m(2.2) || min(body.size[0], body.size[2]) < m(2.6)) {
    throw new Error(`goInside: no body big enough to go into was found in ${name}: a box or an extruded outline at least ${r4(m(2.6))} by ${r4(m(2.6))} and ${r4(m(2.2))} high (a person is ${person})`)
  }
  const [x0, y0, z0] = body.low, [x1, , z1] = body.high, middle = [(x0 + x1) / 2, (z0 + z1) / 2], half = [(x1 - x0) / 2, (z1 - z0) / 2]
  const paint = body.node.color || '#cfc4b4', lit = c => mix(tint(c), '#ffb45e', warm * 0.42), T = m(0.28), LINE = m(0.05), back_ = max(0, thicker) * person / PERSON
  // Its profile: a gable's points, seen from the end it was pushed out of.
  const gable = body.node.shape === 'extrude' ? body.node.outline.map(p => [...p]) : null, ends = gable ? (abs(body.turn % 180) < 1 ? [0, 2] : [1, 3]) : []
  if (gable) { const y = body.low[1] - min(...gable.map(p => p[1])), x = (min(...gable.map(p => p[0])) + max(...gable.map(p => p[0]))) / 2; gable.forEach(p => { p[1] += y; p[0] -= x }) }
  const wide = gable && max(...gable.map(p => p[0])), eaves = gable ? max(...gable.filter(p => abs(abs(p[0]) - wide) < 1e-3).map(p => p[1])) : body.high[1]
  /** How high the house is above a point across its gable. */
  const under = q => {
    if (!gable) return body.high[1]
    let best = eaves
    gable.forEach((a, i) => {
      const b = gable[(i + 1) % gable.length]
      if (abs(a[0] - b[0]) > 1e-6 && min(a[1], b[1]) >= eaves - 1e-6 &&
        q >= min(a[0], b[0]) - 1e-6 && q <= max(a[0], b[0]) + 1e-6) best = max(best, a[1] + (b[1] - a[1]) * (q - a[0]) / (b[0] - a[0]))
    })
    return best
  }

  // ---- what hangs on its walls: the door, the windows, everything thin
  const place = piece => { // → side and span, for a thing whose middle is at a wall
    const gaps = [abs(piece.mid[2] - z1), abs(piece.mid[0] - x1), abs(piece.mid[2] - z0), abs(piece.mid[0] - x0)], side = gaps.indexOf(min(...gaps)), { k } = SIDES[side]
    if (gaps[side] > m(0.35) || piece.size[k === 0 ? 2 : 0] > m(0.6)) return null
    const sign = side === 0 || side === 3 ? 1 : -1, mid = middle[k === 0 ? 0 : 1], u = [piece.low[k], piece.high[k]].map(v => (v - mid) * sign).sort((a, b) => a - b)
    return { side, u0: u[0], u1: u[1], y0: piece.low[1], y1: piece.high[1] }
  }
  const hung = all.filter(p => p !== body && !p.tilted).map(piece => ({ piece, span: place(piece) })).filter(({ span }) => span && span.y1 > y0 + m(0.05))
  const called = piece => piece.trail.map(({ node }) => node.name || '').join(' ')
  let front = hung.find(({ piece }) => /\bdoor\b/i.test(called(piece)) && !/frame|step|handle|bell/i.test(piece.node.name || '') && piece.size[1] > m(1.4))
  if (!front && at) front = { piece: null, span: place({ mid: [at[0], y0, at[1]], low: [at[0] - m(0.45), y0, at[1] - m(0.45)], high: [at[0] + m(0.45), y0 + m(2.05), at[1] + m(0.45)], size: [0, 0, 0] }) }
  if (!front?.span) throw new Error(`goInside: ${name} has no door: name its part "Door", or say where: door: [x, z] on one of its walls`)
  const way = { ...front.span }, floor = max(y0 + m(0.02), min(way.y0, y0 + m(0.6))); way.y0 = y0
  if (way.y1 - floor < m(1.9)) way.y1 = floor + m(2)
  const glassy = ({ node, size: s }) => (node.holes?.length || /glow|glass/.test(node.material || '')) && s[1] > m(0.3)
  const found = [...hung.filter(({ piece, span }) => glassy(piece) && span.u1 - span.u0 > m(0.25) && span.u1 - span.u0 < half[SIDES[span.side].k === 0 ? 0 : 1] * 1.96).map(({ piece, span }) => {
    const sash = Boolean(piece.node.holes?.length), edge = sash ? m(0.1) : 0
    return { ...span, sash, u0: span.u0 + edge, u1: span.u1 - edge, y0: span.y0 + edge, y1: span.y1 - edge }
  }), ...more.map(w => ({
    sash: false, clear: w.clear,
    ...place({ mid: [w.x, w.y, w.z], low: [w.x - w.wide / 2, w.y - w.tall / 2, w.z - w.wide / 2], high: [w.x + w.wide / 2, w.y + w.tall / 2, w.z + w.wide / 2], size: [0, 0, 0] })
  }))]
  // A pane behind a sash is the same window; the sash's opening counts.
  const windows = []
  for (const one of found.sort((a, b) => b.sash - a.sash || (b.u1 - b.u0) - (a.u1 - a.u0))) if (!(one.side === way.side && over(one, way)) && !windows.some(w => w.side === one.side && over(w, one))) {
    const across = half[SIDES[one.side].k === 0 ? 0 : 1] - T - m(0.08); one.u0 = max(one.u0, -across); one.u1 = min(one.u1, across); if (one.u1 - one.u0 > m(0.2)) windows.push(one)
  }

  // ---- what goes: the body itself, and whatever would stand in an opening
  const gone = new Set([body.node]), notch = new Map()
  const steps = [way, ...windows]
  for (const { piece, span } of hung) {
    const holes = Boolean(piece.node.holes?.length); if (holes) continue
    for (const one of steps) if (one.side === span.side && over(one, span, -m(0.03))) {
      const share = (min(one.u1, span.u1) - max(one.u0, span.u0)) * (min(one.y1, span.y1) - max(one.y0, span.y0)) / ((one.u1 - one.u0) * (one.y1 - one.y0))
      if (one === way && /step|sill/i.test(piece.node.name || '')) continue
      if (one === way && span.y1 < floor + m(0.1)) continue // the doorstep
      if (share > 0.35) { gone.add(piece.node); if (one === way && piece !== front.piece && span.u0 < way.u0 - 1e-6 && span.u1 > way.u1 + 1e-6) notch.set('frame', { span, color: piece.node.color }) }
    }
  }
  // Low things all across the plan (a plinth, a base): their outside stays, as four strips with the doorway open.
  const low = all.filter(p => !gone.has(p.node) && p !== body && p.node.shape === 'box' && p.size[0] > half[0] * 1.6 && p.size[2] > half[1] * 1.6 && p.mid[1] < y0 + m(1.6))
  low.forEach(p => gone.add(p.node))
  const kept = list => list.filter(node => !gone.has(node)).map(node => node.group ? { ...node, group: kept(node.group) } : node).filter(node => !node.group || node.group.length)
  copy.group = structuredClone(kept(house.group))

  // ---- walls: the outer face in the house's colour, a lining inside
  const frame = side => {
    const { turn, k } = SIDES[side], reachTo = half[k === 0 ? 1 : 0]
    return {
      turn: [0, turn, 0],
      out: d => { const a = turn * D; return [r4(middle[0] + Math.sin(a) * (reachTo - d)), 0, r4(middle[1] + Math.cos(a) * (reachTo - d))] },
      long: half[k === 0 ? 0 : 1]
    }
  }
  const openings = side => [way, ...windows].filter(o => o.side === side)
  const parts = []
  for (const side of [0, 1, 2, 3]) {
    const { turn, out, long } = frame(side), end = ends.includes(side), flip = 1
    const lift = inset => end || !gable ? eaves : under((half[ends[0] ? 1 : 0]) - inset) // under the slope, a little in from the wall, there is more room
    const shape = (inset, within = 0) => {
      const w = long - inset
      return end
        ? [[-w, y0], [w, y0], [w, under(w)], ...gable.filter(p => p[1] > eaves + 1e-6 && abs(p[0]) < w).map(p => [p[0] * flip, p[1]]).sort((a, b) => b[0] - a[0]), [-w, under(-w)]]
        : [[-w, y0], [w, y0], [w, lift(within)], [-w, lift(within)]]
    }
    const inner = LINE, cut = openings(side), deep = side === (way.side + 2) % 4 ? back_ : 0
    // Front and back run the whole length; the sides stand between them.
    const between = side % 2 ? T : 0
    parts.push({ ...wall(`${name} wall ${side + 1}`, shape(between), T - inner, cut, { color: paint, ...(body.node.pattern ? { pattern: body.node.pattern } : {}) }), at: out((T - inner) / 2), turn },
      { ...wall(`${name} lining ${side + 1}`, shape(T, T), inner + deep, cut, { color: lit(plaster) }), at: out(T - inner / 2 + deep / 2), turn })
  }
  // The room inside: smaller at the back by `back`, its own middle further to the front.
  const facing = [Math.sin(SIDES[way.side].turn * D), Math.cos(SIDES[way.side].turn * D)], core = middle.map((v, k) => v + Math.round(facing[k]) * back_ / 2), aside = ends[0] ? middle[1] - core[1] : core[0] - middle[0]
  const inside = { x: half[0] - T - abs(facing[0]) * back_ / 2, z: half[1] - T - abs(facing[1]) * back_ / 2 }
  const across = q => under(q + aside)
  const group = (label, list) => ({ name: `${name} ${label}`, at: [r4(core[0]), 0, r4(core[1])], group: list })
  for (const p of low) for (const side of [0, 1, 2, 3]) {
    const { turn, out, long } = frame(side), proud = p.size[side % 2 ? 0 : 2] / 2 - half[side % 2 ? 0 : 1], w = long + (side % 2 ? 0 : proud), top = p.high[1] - p.low[1]
    if (proud < 1e-4) continue
    // In pieces, left and right of the doorway.
    const gaps = openings(side).filter(o => o.y0 < p.high[1] - 1e-6 && o === way), edges = [-w, ...gaps.flatMap(o => [o.u0, o.u1]), w]
    for (let e = 0; e < edges.length; e += 2) if (edges[e + 1] - edges[e] > 1e-4) {
      const a = SIDES[side].turn * D, u = (edges[e] + edges[e + 1]) / 2, [x, , z] = out(-proud / 2 + m(0.01))
      parts.push({
        name: `${name} plinth ${side + 1}${e ? ' right' : ''}`, shape: 'box', size: [edges[e + 1] - edges[e], top, proud + m(0.02)].map(r4),
        at: [r4(x + Math.cos(a) * u), r4(p.low[1] + top / 2), r4(z - Math.sin(a) * u)], turn, color: p.node.color,
        material: p.node.material || 'matte', ...(p.node.pattern ? { pattern: p.node.pattern } : {})
      })
    }
  }

  // ---- the front door: its frame, and a leaf standing open
  const door = frame(way.side), about = (u, d, y = 0) => { const a = SIDES[way.side].turn * D, [x, , z] = door.out(d); return [r4(x + Math.cos(a) * u), r4(y), r4(z - Math.sin(a) * u)] }
  const trim = notch.get('frame')?.color || tint('#e8dfd0'), F = m(0.09), e = m(0.015), wideDoor = way.u1 - way.u0, leaf = front.piece?.node.color || tint('#5a7a80')
  parts.push({
    name: `${name} door frame`, shape: 'extrude',
    outline: [
      [way.u0 - F, y0], [way.u0 + e, y0], [way.u0 + e, way.y1 - e], [way.u1 - e, way.y1 - e], [way.u1 - e, y0], [way.u1 + F, y0],
      [way.u1 + F, way.y1 + F], [way.u0 - F, way.y1 + F]
    ].map(p => p.map(r4)),
    depth: r4(m(0.12)), bevel: 0, at: door.out(-m(0.02)), turn: door.turn, color: trim, material: 'matte'
  })
  const tall = way.y1 - floor - m(0.02), W = wideDoor - m(0.02), hinge = way.u0 + way.u1 > 0 ? 1 : -1 // it opens to the nearer wall
  const ajar = open === 'near' ? 0 : open
  if (open !== false) parts.push({ name: `${name} front door`, at: about(hinge > 0 ? way.u1 - m(0.01) : way.u0 + m(0.01), T * 0.75, floor + m(0.01)), turn: [0, r4(SIDES[way.side].turn + (hinge > 0 ? 180 - ajar : ajar)), 0], ...(open === 'near'
    ? { move: { type: 'pivot', axis: 'y', angle: hinge > 0 ? -100 : 100, near: r4(m(1.8)), period: 0.8 } }
    : {}), group: [
    { name: `${name} door leaf`, shape: 'box', size: [W, tall, m(0.05)].map(r4), at: [r4(W / 2), r4(tall / 2), 0], color: leaf, material: 'matte' },
    {
      name: `${name} door panels`, shape: 'box', size: [W * 0.62, tall * 0.34, m(0.065)].map(r4), at: [r4(W / 2), r4(tall * 0.27), 0],
      repeat: { count: 2, step: [0, r4(tall * 0.44), 0] }, color: mix(leaf, '#ffffff', 0.1), material: 'matte'
    },
    { name: `${name} door knobs`, shape: 'sphere', radius: r4(m(0.035)), at: [r4(W - m(0.09)), r4(m(1)), 0], repeat: { count: 2, step: [0, 0, r4(m(0.11))] }, color: '#c99a4a', material: 'metal' }
  ] })
  parts.at(-1).group && (parts.at(-1).group[2].at[2] = r4(-m(0.055)))

  parts.push({
    name: `${name} threshold`, shape: 'box', size: [wideDoor, max(m(0.03), floor - y0), T + m(0.1)].map(r4),
    at: about((way.u0 + way.u1) / 2, T / 2 - m(0.03), floor - max(m(0.03), floor - y0) / 2), turn: door.turn,
    color: lit(dark(boards, 0.25)), material: 'matte'
  })

  // ---- floors: under each row of windows, a real storey apart
  let levels = given && [...given]
  if (!levels) {
    levels = [floor]
    // Two storeys by default, the upper one open to the rafters: a third needs a second stair (floors: [ … ]).
    while (levels.length < 2) {
      const last = levels.at(-1), sills = windows.filter(w => w.y0 > last + m(2.4)).map(w => w.y0 - m(0.8)), next = min(max(sills.length ? min(...sills) : last + m(2.75), last + m(2.45)), last + m(3.6))
      if (next + m(2.1) > (gable ? under(0) - m(0.3) : eaves) || next + m(1.2) > eaves) break
      levels.push(next)
    }
  }
  const plan = [], well = [], WIDE = m(0.9)
  const cornerOf = i => { // the back corner away from the door, for the stair
    const a = SIDES[way.side].turn * D, [dx, dz] = [Math.sin(a), Math.cos(a)], [ux, uz] = [Math.cos(a), -Math.sin(a)], u = (way.u0 + way.u1) / 2 > 0 ? -1 : 1
    return { back: [-dx, -dz], side: [ux * u * (i % 2 ? -1 : 1), uz * u * (i % 2 ? -1 : 1)] }
  }
  const along = v => abs(v[0]) > 0.5 ? inside.x : inside.z
  levels.slice(1).forEach((to, i) => {
    const from = levels[i], rise = to - from, width = WIDE, unit = person / PERSON
    let count = Math.ceil(rise / unit / 0.2), one = rise / count, going = m(0.235)
    const first = Math.ceil(count / 2), run = first * going + width, room = along(cornerOf(i).back) * 2
    const { back, side } = cornerOf(i), B = along(back), C = along(side), pos = (b, c, y) => [r4(back[0] * b + side[0] * c), r4(y), r4(back[1] * b + side[1] * c)]
    // Up towards the back wall, round on a landing there, and back beside itself, out into the room above.
    const edge = B - run, near = C - width * 1.5 - m(0.02), wallside = C - width / 2 - m(0.005), turn = (side[0] * back[1] - side[1] * back[0]) > 0 ? 1 : -1
    if (run > room - m(0.7)) throw new Error(`goInside: no room for a stair in ${name}: it needs ${r4(run + m(0.7))} from front to back inside, there is ${r4(room)}`)
    // Over the first treads it opens earlier than the stair begins: room for a head.
    well.push({ i, b0: edge - m(0.4), b1: edge - m(0.02), c1: C - width - m(0.05), c0: C - width * 2 - m(0.03) })
    // It starts by the room and ends by the wall, so that both ends are open.
    plan.push(stairs({
      name: `${name} stair ${i + 1}`, person, width, from: pos(edge, near, from), to: pos(edge, wallside, to), rise: one * 1.001, going,
      turn: turn > 0 ? 'right' : 'left', against: true, rails: true, railColor: lit('#6d4a30'), color: lit('#a97f55'), material: 'wood'
    }))
  })
  // ---- windows: clear panes, a sill inside
  const inStair = ([x, , z]) => well.some(({ i, b0, c0 }) => {
    const { back, side } = cornerOf(i), p = [x - core[0], z - core[1]]
    return p[0] * back[0] + p[1] * back[1] > b0 - m(0.4) && p[0] * side[0] + p[1] * side[1] > c0 - m(0.4)
  })
  windows.forEach((w, i) => {
    const { turn, out } = frame(w.side)
    const a = SIDES[w.side].turn * D
    const spot = (u, d, y) => { const [x, , z] = out(d); return [r4(x + Math.cos(a) * u), r4(y), r4(z - Math.sin(a) * u)] }
    const u = (w.u0 + w.u1) / 2
    const y = (w.y0 + w.y1) / 2
    const wd = w.u1 - w.u0
    const ht = w.y1 - w.y0
    parts.push({ name: `${name} glass ${i + 1}`, shape: 'box', size: [wd, ht, m(0.012)].map(r4), at: spot(u, m(0.05), y), turn, color: glass, material: 'glass' },
      !inStair(spot(u, T, 0)) && { name: `${name} sill ${i + 1}`, shape: 'box', size: [wd + m(0.14), m(0.04), m(0.16)].map(r4), at: spot(u, T + m(0.02), w.y0 - m(0.02)), turn, color: lit('#efe7d8'), material: 'matte' })
    if (!w.sash && !w.clear) {
      parts.push({
        name: `${name} bars ${i + 1}`, shape: 'box', size: [m(0.035), ht, m(0.04)].map(r4),
        at: spot(w.u0 + wd / (Math.round(wd / m(0.7)) + 1), m(0.05), y), turn,
        repeat: { count: max(1, Math.round(wd / m(0.7))), step: [Math.cos(a), 0, -Math.sin(a)].map(v => r4(v * wd / (Math.round(wd / m(0.7)) + 1))) },
        color: trim, material: 'matte'
      })
    }
  })

  const slab = (label, y, hole, look, thick = m(0.18)) => {
    const X = inside.x + m(0.01), Z = inside.z + m(0.01), q = v => v.map(p => p.map(r4)), outline = [[-X, -Z], [X, -Z], [X, Z], [-X, Z]]
    let holes
    if (hole) {
      const { back, side } = cornerOf(hole.i), B = along(back), C = along(side), P = (b, c) => [back[0] * b + side[0] * c, back[1] * b + side[1] * c]
      holes = [[P(hole.b0, hole.c0), P(B - m(0.005), hole.c0), P(B - m(0.005), C - m(0.005)), P(hole.b1, C - m(0.005)), P(hole.b1, hole.c1), P(hole.b0, hole.c1)]]
    }
    return { name: label, shape: 'extrude', outline: q(outline), ...(holes ? { holes: holes.map(q) } : {}), depth: r4(thick), bevel: 0, turn: [90, 0, 0], at: [0, r4(y - thick / 2), 0], ...look }
  }
  const planks = { color: lit(boards), material: 'matte', pattern: { kind: 'stripes', color: dark(lit(boards), 0.1), axis: 'x', size: r4(m(0.3)) } }
  levels.forEach((y, i) => plan.push(slab(`${name} floor ${i + 1}`, y, i ? well[i - 1] : null, planks, i ? m(0.13) : max(m(0.05), y - y0 - m(0.01))),
    ...(i ? [slab(`${name} ceiling ${i}`, y - m(0.13), well[i - 1], { color: dark(lit(plaster), 0.3), material: 'glow' }, m(0.03))] : [])))
  const top = levels.at(-1)
  // Beams under each floor, and boards under the roof.
  levels.slice(1).forEach((y, i) => { const n = max(2, Math.round(inside.x * 2 / m(1.1))), { b0, c0 } = well[i], { back, side } = cornerOf(i)
    for (let k = 0; k < n; k++) { const x = -inside.x + (k + 0.5) * inside.x * 2 / n; let a = -inside.z, b = inside.z // stops at the stair's well
      const inWell = abs(back[1]) > 0.5 ? x * side[0] > c0 - m(0.1) : x * back[0] > b0 - m(0.1)
      if (inWell) { if (abs(back[1]) > 0.5) { if (back[1] < 0) a = -b0; else b = b0 } else if (side[1] < 0) a = -c0; else b = c0 }
      plan.push({ name: `${name} beam ${i + 1}.${k + 1}`, shape: 'box', size: [m(0.12), m(0.13), b - a].map(r4), at: [r4(x), r4(y - m(0.16) - m(0.06)), r4((a + b) / 2)], color: lit('#6d4a30'), material: 'matte' }) } })
  if (gable) {
    const w = inside[ends[0] ? 'z' : 'x']
    const ridge = gable.filter(p => p[1] > eaves + 1e-6 && abs(p[0] - aside) < w).map(p => [p[0] - aside, p[1]]).sort((a, b) => a[0] - b[0])
    const line = [[-w, across(-w)], ...ridge, [w, across(w)]]
    const t = m(0.05)
    const long = inside[ends[0] ? 'x' : 'z'] * 2
    const turned = ends[0] ? { turn: [0, 90, 0] } : {}
    plan.push({
      name: `${name} roof boards`, shape: 'extrude',
      outline: [...line.map(([x, y]) => [x, y - m(0.02)]), ...[...line].reverse().map(([x, y]) => [x, y - m(0.02) - t])].map(p => p.map(r4)),
      depth: r4(long), bevel: 0, ...turned, color: dark(lit('#c08a55'), 0.3), material: 'glow'
    })
    if (across(0) - top > m(2.9)) {
      const y = max(eaves - m(0.05), top + m(2.15))
      let span = w
      while (across(span) < y + m(0.1) && span > 0) span -= m(0.05)
      const n = 2
      plan.push({
        name: `${name} tie beams`, shape: 'box', size: [span * 2, m(0.13), m(0.12)].map(r4),
        ...(ends[0]
          ? { at: [r4(-long / 4), r4(y), 0], turn: [0, 90, 0], repeat: { count: n, step: [r4(long / 2), 0, 0] } }
          : { at: [0, r4(y), r4(-long / 4)], repeat: { count: n, step: [0, 0, r4(long / 2)] } }),
        color: lit('#6d4a30'), material: 'matte'
      })
    }
  } else plan.push(slab(`${name} ceiling`, body.high[1] - m(0.01), null, { color: dark(lit(plaster), 0.3), material: 'glow' }, m(0.08)))
  // A rail round each well.
  levels.slice(1).forEach((y, i) => { const { b0, b1, c0, c1 } = well[i], { back, side } = cornerOf(i), B = along(back), pos = (b, c) => [r4(back[0] * b + side[0] * c), r4(y), r4(back[1] * b + side[1] * c)]
    plan.push({
      name: `${name} landing rail ${i + 1}`,
      group: rail(
        `${name} landing ${i + 1}`,
        [pos(B - m(0.04), c0 - m(0.03)), pos(b0 - m(0.03), c0 - m(0.03)), pos(b0 - m(0.03), c1 + m(0.03)), pos(b1, c1 + m(0.03))],
        { person, color: lit('#6d4a30'), material: 'wood' }
      )
    })
  })

  // ---- furniture
  if (furnish !== false) {
    const wants = rooms || [/shop|awning|store/i.test(called(body)) || all.some(p => p.size[0] > m(3) && /glow/.test(p.node.material || '')) ? 'shop' : 'kitchen', ...levels.slice(1).map((_, i) => i ? 'store' : 'bedroom')]
    const a = SIDES[way.side].turn * D
    const rect = ({ back, side }, b0, b1, c0, c1) => {
      const xs = [back[0] * b0 + side[0] * c0, back[0] * b1 + side[0] * c1], zs = [back[1] * b0 + side[1] * c0, back[1] * b1 + side[1] * c1]
      return { x0: min(...xs), x1: max(...xs), z0: min(...zs), z1: max(...zs) }
    }
    levels.forEach((y, i) => {
      const want = wants[i] ?? 'empty'; if (want === 'empty') return
      const taken = [], ways = [], { back, side } = cornerOf(0), B = along(back), C = along(side), here = cornerOf(i), below = cornerOf(i - 1), w = WIDE, run = i ? well[i - 1] : well[i]
      if (well[i]) { taken.push(rect(here, well[i].b1, B, well[i].c0, C)); ways.push(rect(here, well[i].b1 - m(0.75), well[i].b1, C - w * 2, C - w)) }
      if (i) { taken.push(rect(below, run.b0 - m(0.06), B, run.c0 - m(0.06), C)); ways.push(rect(below, run.b0 - m(0.75), run.b1, C - w, C)) }
      if (!i) { const [cx, , cz] = about((way.u0 + way.u1) / 2, T + m(0.6)), r = max(wideDoor / 2, m(0.62)), c = [cx - core[0], cz - core[1]]; ways.push({ x0: c[0] - r, x1: c[0] + r, z0: c[1] - r, z1: c[1] + r })
        const lx = hinge * (wideDoor / 2 + m(0.04)), tip = about((way.u0 + way.u1) / 2 + lx, T + W * 0.6)
        taken.push({
          x0: tip[0] - core[0] - (abs(Math.cos(a)) > 0.5 ? m(0.12) : W * 0.55),
          x1: tip[0] - core[0] + (abs(Math.cos(a)) > 0.5 ? m(0.12) : W * 0.55),
          z0: tip[2] - core[1] - (abs(Math.cos(a)) > 0.5 ? W * 0.55 : m(0.12)),
          z1: tip[2] - core[1] + (abs(Math.cos(a)) > 0.5 ? W * 0.55 : m(0.12))
        })
      }
      const panes = windows.filter(o => o.y0 < y + m(2) && o.y1 > y).map(o => ({ ...o, low: o.y0 - y })), ceiling = (levels[i + 1] ?? (gable ? under(0) - m(0.3) : eaves)) - y
      const placed = arrange(want, {
        m, inside, taken, ways, panes, ceiling,
        head: (x, z) => (levels[i + 1] ? levels[i + 1] - m(0.3) : gable ? across(ends[0] ? -z : x) : eaves) - y, lit, tint,
        name: `${name} ${levels.length > 1 ? ['ground floor', 'upstairs', 'attic'][min(i, 2)] : 'room'}`
      })
      plan.push({ name: `${name} ${typeof want === 'string' ? want : 'room'} ${i + 1}`, at: [0, r4(y), 0], group: placed })
    })
  }
  copy.group.push(...parts.filter(Boolean), group('inside', plan))
  return copy
}

// ---- where the furniture goes ---------------------------------------------------------------------------------------------
/** What a room has, first things first: [thing, where]. `wall`: its back to one, `middle`: free in the room, `hang`, `flat`. */
export const ROOMS = {
  kitchen: [['stove', 'wall'], ['shelves', 'wall'], ['table', 'middle'], ['dresser', 'wall'], ['rug', 'flat'], ['light', 'hang'], ['barrel', 'wall'], ['picture', 'hung']],
  living: [['hearth', 'wall'], ['armchair', 'wall'], ['bookcase', 'wall'], ['table', 'middle'], ['rug', 'flat'], ['light', 'hang'], ['picture', 'hung']],
  bedroom: [['bed', 'wall'], ['wardrobe', 'wall'], ['desk', 'wall'], ['chest', 'wall'], ['rug', 'flat'], ['light', 'hang'], ['picture', 'hung']],
  shop: [['counter', 'middle'], ['shelves', 'wall'], ['shelves', 'wall'], ['barrel', 'wall'], ['crates', 'wall'], ['light', 'hang'], ['rug', 'flat']],
  tavern: [['counter', 'middle'], ['hearth', 'wall'], ['table', 'middle'], ['barrel', 'wall'], ['shelves', 'wall'], ['light', 'hang']],
  workshop: [['bench', 'wall'], ['shelves', 'wall'], ['crates', 'wall'], ['stove', 'wall'], ['barrel', 'wall'], ['light', 'hang']],
  store: [['crates', 'wall'], ['barrel', 'wall'], ['chest', 'wall'], ['shelves', 'wall'], ['light', 'hang']]
}
function arrange (want, { m, inside, taken, ways, panes, ceiling, head, lit, tint, name }) {
  const list = typeof want === 'string' ? ROOMS[want] : want; if (!list) throw new Error(`goInside: room "${want}" is not known; one of ${Object.keys(ROOMS).join(', ')}, empty, or a list [{ thing, at: [x, z], turn }]`)
  const parts = [], PASS = m(0.62), blocks = [...taken]
  const put = (thing, x, z, turn, y = 0, n = parts.length) => {
    const parts_ = FURNITURE[thing](m, lit, tint).flat(9).filter(Boolean)
    parts.push({
      name: `${name} ${thing} ${n + 1}`, at: [r4(x), r4(y), r4(z)], turn: [0, r4(turn), 0],
      group: parts_.map(p => ({ ...p, name: `${name} ${thing} ${n + 1} ${p.name}` }))
    })
  }
  const hit = (a, b, gap = 0) => a.x0 < b.x1 + gap && a.x1 > b.x0 - gap && a.z0 < b.z1 + gap && a.z1 > b.z0 - gap
  /** Whether one still gets from every way in to every other, and to the front of everything. */
  const cells = 0.09, walkable = (extra, fronts) => {
    const step = m(cells), nx = Math.floor(inside.x * 2 / step), nz = Math.floor(inside.z * 2 / step), r = PASS / 2, all = [...blocks, ...extra], free = new Uint8Array(nx * nz)
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const x = -inside.x + (i + 0.5) * step, z = -inside.z + (k + 0.5) * step
      free[i * nz + k] = x > -inside.x + r * 0.9 && x < inside.x - r * 0.9 && z > -inside.z + r * 0.9 && z < inside.z - r * 0.9 && !all.some(b => Math.hypot(max(b.x0 - x, 0, x - b.x1), max(b.z0 - z, 0, z - b.z1)) < r) ? 1 : 0 }
    const at = ([x, z]) => {
      let best = -1, far = m(0.55)
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) if (free[i * nz + k]) {
        const d = Math.hypot(-inside.x + (i + 0.5) * step - x, -inside.z + (k + 0.5) * step - z)
        if (d < far) { far = d; best = i * nz + k }
      }
      return best
    }
    const goals = [...ways.map(w => [(w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2]), ...fronts].map(at); if (goals.some(g => g < 0)) return false
    const seen = new Set([goals[0]]), queue = [goals[0]]
    while (queue.length) {
      const c = queue.pop(), i = Math.floor(c / nz), k = c % nz
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const p = i + a, q = k + b, n = p * nz + q
        if (p >= 0 && p < nx && q >= 0 && q < nz && free[n] && !seen.has(n)) { seen.add(n); queue.push(n) }
      }
    }
    return goals.every(g => seen.has(g))
  }
  const fronts = [], walls = [[0, -1, 0], [-1, 0, 90], [1, 0, 270], [0, 1, 180]] // a wall and the turn that puts a thing's back to it
  for (const entry of list) {
    if (!Array.isArray(entry)) {
      const { thing, at, turn = 0, y = 0 } = entry
      if (!FURNITURE[thing]) throw new Error(`goInside: thing "${thing}" is not known; one of ${Object.keys(FURNITURE).join(', ')}`)
      put(thing, at[0], at.at(-1), turn, y)
      continue
    }
    const [thing, where] = entry, [w, d, h] = SPACE[thing].map(v => m(v))
    if (where === 'hang') { // over the middle of what is open
      const spot = [
        [0, 0], ...[-1, 1].flatMap(a => [[a, 0], [0, a], [a, a], [a, -a]]).map(([a, b]) => [a * inside.x * 0.4, b * inside.z * 0.4])
      ].find(([x, z]) => !taken.some(t => hit({ x0: x, x1: x, z0: z, z1: z }, t, m(0.3))))
      if (spot) put(thing, ...spot, 0, min(ceiling, head(...spot), m(3)) - m(0.03))
      continue
    }
    let best = null
    const consider = (x, z, turn, score, hang = 0) => {
      const c = abs(Math.cos(turn * D)) > 0.5, a = (c ? w : d) / 2, b = (c ? d : w) / 2, box = { x0: x - a, x1: x + a, z0: z - b, z1: z + b }
      if (box.x0 < -inside.x - 1e-6 || box.x1 > inside.x + 1e-6 || box.z0 < -inside.z - 1e-6 || box.z1 > inside.z + 1e-6) return
      if (head(box.x0, box.z0) < h || head(box.x1, box.z1) < h) return
      if (best && score <= best.score) return
      if (where === 'flat') { if (taken.some(t => hit(box, t))) return } else if (where !== 'hung') {
        if ([...blocks, ...ways].some(t => hit(box, t))) return
        const f = [x + Math.sin(turn * D) * (d / 2 + PASS / 2), z + Math.cos(turn * D) * (d / 2 + PASS / 2)]; if (!walkable([box], [...fronts, f])) return
        best = { x, z, turn, score, box, f }; return
      }
      best = { x, z, turn, score, box, hang }
    }
    if (where === 'wall' || where === 'hung') for (const [nx, nz, turn] of walls) for (let s = 0; s <= 1.0001; s += 1 / 16) {
      const long = nx ? inside.z : inside.x, u = -long + w / 2 + (long * 2 - w) * s; if (long * 2 < w) continue
      const x = nx ? nx * (inside.x - d / 2) : u, z = nz ? nz * (inside.z - d / 2) : u, side = nz === -1 ? 2 : nx === -1 ? 3 : nx === 1 ? 1 : 0, sign = side === 0 || side === 3 ? 1 : -1
      const pane = panes.some(o => o.side === side && (nx ? z : x) * sign + w / 2 > o.u0 - m(0.05) && (nx ? z : x) * sign - w / 2 < o.u1 + m(0.05) && (where === 'hung' ? true : h > o.low))
      if (pane) continue
      if (where === 'hung') { if ([...parts].some(p => !/rug|light/.test(p.name) && Math.hypot(p.at[0] - x, p.at[2] - z) < m(0.9)) || taken.some(t => hit({ x0: x, x1: x, z0: z, z1: z }, t, m(0.2)))) continue }
      consider(x, z, turn, (s === 0 || s > 0.999 ? 0.6 : 0) + (thing === 'desk' && panes.some(o => o.side === side) ? 1 : 0) + (nz === -1 ? 0.15 : 0) + ((x * 7 + z * 13) % 1) * 0.1)
    } else for (const turn of [0, 90]) for (let i = -7; i <= 7; i++) for (let k = -7; k <= 7; k++) consider(
      i / 8 * inside.x, k / 8 * inside.z, turn,
      (where === 'flat' ? 2 : 1) - Math.hypot(i, k) * 0.05 - (where === 'flat' ? 0 : 0) + (turn ? 0 : 0.02)
    )
    if (!best) continue
    put(thing, best.x, best.z, best.turn, where === 'hung' ? m(1.55) : 0)
    if (best.f) { blocks.push(best.box); fronts.push(best.f) }
  }
  return parts
}

// ---- the furniture: wide, deep, high in metres, then its pieces -----------------------------------------------------------
/** The floor each takes up and how high it is. */
export const SPACE = {
  table: [1.9, 1.05, 0.95], chair: [0.45, 0.48, 0.9], bed: [1.05, 2.05, 1.05], stove: [0.75, 0.6, 1.0], hearth: [1.5, 0.55, 1.35],
  shelves: [1.1, 0.32, 1.9], bookcase: [0.95, 0.32, 1.9], dresser: [1.1, 0.48, 1.85], wardrobe: [1.0, 0.58, 1.95], chest: [0.95, 0.5, 0.55],
  desk: [1.0, 1.1, 0.95], armchair: [0.8, 0.85, 1.05], counter: [1.7, 0.6, 1.15], bench: [1.8, 0.7, 1.25], barrel: [0.6, 0.6, 0.9],
  crates: [0.95, 0.6, 1.0], rug: [1.7, 1.15, 0.02], light: [0.4, 0.4, 0.5], picture: [0.6, 0.04, 0.45]
}
const box = (name, [w, h, d], [x, y, z], color, o = {}) => ({ name, shape: 'box', size: [w, h, d], at: [x, y, z], color, material: 'matte', ...o })
const cyl = (name, radius, height, at, color, o = {}) => ({ name, shape: 'cylinder', radius, height, at, color, material: 'matte', ...o })
const lathe = (name, profile, at, color, o = {}) => ({ name, shape: 'lathe', profile, at, color, material: 'ceramic', ...o })
/** Written in metres, handed over in the model's units and its light. */
const made = draw => (m = v => v, lit = c => c, tint = c => c) => { const all = v => Array.isArray(v) ? v.map(all) : r4(m(v))
  return draw({ wood: '#9a6b41', dark: '#6d4a30', cloth: '#b9503f', linen: '#f0e8da', iron: '#454a55', brass: '#c99a4a' }).flat(9).filter(Boolean).map(part => {
    const p = { ...part, color: part.material === 'glow' ? part.color : lit(part.color) }
    for (const key of ['size', 'at', 'radius', 'radiusTop', 'radiusBottom', 'height', 'depth', 'profile', 'outline', 'path', 'tube', 'round', 'length', 'balls', 'sticks', 'blend']) if (p[key] !== undefined) p[key] = all(p[key])
    if (p.repeat?.step) p.repeat = { ...p.repeat, step: all(p.repeat.step) }
    if (p.pattern?.size) p.pattern = { ...p.pattern, size: r4(m(p.pattern.size)), color: lit(p.pattern.color) }
    return p
  }) }
const legs = (x, z, h, t, color, y = 0) => [-1, 1].map(s => box(`legs ${s > 0 ? 'right' : 'left'}`, [t, h, t], [s * x, y + h / 2, -z], color, { repeat: { count: 2, step: [0, 0, z * 2] } }))
const chair = (x, z, turn, n, c) => ({ name: `chair ${n}`, turn, x, z, c })
const seatAt = ({ name, turn, x, z, c }) => { const q = Math.cos(turn * D), s = Math.sin(turn * D), at = (px, y, pz) => [x + px * q + pz * s, y, z + pz * q - px * s], t = { turn: [0, turn, 0] }
  return [
    box(`${name} board`, [0.42, 0.035, 0.42], at(0, 0.45, 0), c.wood, t),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b], i) => box(
      `${name} leg ${i + 1}`, [0.04, b < 0 ? 0.9 : 0.44, 0.04], at(a * 0.185, b < 0 ? 0.45 : 0.22, b * 0.185), c.dark, t
    )),
    ...[0.62, 0.76, 0.87].map((y, i) => box(`${name} back ${i + 1}`, [0.36, 0.055, 0.022], at(0, y, -0.185), c.wood, t))
  ]
}
const books = (y, x0, x1, z, n0) => {
  const out = [], cs = ['#8d3f36', '#35506b', '#5a6b3f', '#a97a3a', '#5d4a68', '#d9cbb0']
  let x = x0, i = n0
  while (x < x1 - 0.04) {
    const w = 0.03 + (i * 7 % 5) * 0.007, h = 0.2 + (i * 5 % 4) * 0.02
    out.push(box(`book ${n0}.${i}`, [w, h, 0.17], [x + w / 2, y + h / 2, z], cs[i % 6]))
    x += w + 0.003
    i++
  }
  return out
}
const case_ = (w, h, d, levels, c, back = true) => [
  [-1, 1].map(s => box(`side ${s > 0 ? 2 : 1}`, [0.035, h, d], [s * (w / 2 - 0.018), h / 2, 0], c.wood)),
  back && box('back', [w - 0.05, h - 0.04, 0.015], [0, h / 2, -d / 2 + 0.01], c.dark),
  levels.map((y, i) => box(`shelf ${i + 1}`, [w - 0.06, 0.03, d - 0.01], [0, y, 0], c.wood)),
  box('top', [w + 0.04, 0.035, d + 0.02], [0, h, 0], c.wood)
]
const jar = (n, x, y, z, color, r = 0.055, h = 0.16) => lathe(`jar ${n}`, [[0, 0], [r, 0], [r * 1.08, h * 0.55], [r * 0.7, h * 0.85], [r * 0.78, h], [0, h]], [x, y, z], color)
const loaf = (n, x, y, z) => ({ name: `loaf ${n}`, shape: 'blob', sticks: [[x - 0.07, y + 0.05, z, x + 0.07, y + 0.05, z, 0.055]], color: '#c98f4e', material: 'crust' })

export const FURNITURE = {
  table: made(c => [
    box('top', [1.2, 0.045, 0.75], [0, 0.735, 0], c.wood, { round: 0.012 }),
    legs(0.53, 0.3, 0.71, 0.065, c.dark),
    box('apron', [1.04, 0.09, 0.56], [0, 0.67, 0], c.dark),
    [chair(-0.62, 0, 90, 1, c), chair(0.62, 0, 270, 2, c)].map(seatAt),
    [[-0.3, 0.02], [0.32, -0.05]].map(([x, z], i) => lathe(`plate ${i + 1}`, [[0, 0], [0.07, 0], [0.115, 0.018], [0.11, 0.022], [0.06, 0.008], [0, 0.008]], [x, 0.758, z], c.linen)),
    jar(1, 0.02, 0.758, 0.1, '#6f93a6', 0.05, 0.2),
    loaf(1, 0, 0.757, -0.16)
  ]),
  chair: made(c => [chair(0, 0, 0, 1, c)].map(seatAt)),
  bed: made(c => [
    box('head', [1.0, 1.0, 0.05], [0, 0.5, -0.99], c.wood, { round: 0.015 }),
    box('foot', [1.0, 0.62, 0.05], [0, 0.31, 0.99], c.wood, { round: 0.015 }),
    [-1, 1].map(s => box(`bed side ${s > 0 ? 2 : 1}`, [0.04, 0.16, 1.94], [s * 0.47, 0.33, 0], c.dark)),
    box('mattress', [0.9, 0.2, 1.92], [0, 0.43, 0], c.linen, { round: 0.06 }),
    box('quilt', [0.98, 0.17, 1.36], [0, 0.475, 0.26], c.cloth, { round: 0.06, pattern: { kind: 'checker', color: '#e8dcc6', size: 0.17 } }),
    {
      name: 'pillow', shape: 'blob', sticks: [[-0.24, 0.58, -0.76, 0.24, 0.58, -0.76, 0.085]],
      balls: [[-0.1, 0.58, -0.72, 0.09], [0.1, 0.58, -0.72, 0.09]], blend: 0.05, scale: [1, 1, 1], color: '#ffffff', material: 'matte'
    }
  ]),
  stove: made(c => [
    box('body', [0.68, 0.62, 0.5], [0, 0.47, 0], c.iron, { round: 0.02, material: 'satin' }),
    legs(0.28, 0.18, 0.17, 0.05, c.iron),
    box('plate', [0.74, 0.04, 0.56], [0, 0.8, 0], '#5a606d', { material: 'satin' }),
    box('hatch', [0.36, 0.3, 0.02], [0, 0.46, 0.255], '#2f333c'),
    box('fire', [0.28, 0.2, 0.022], [0, 0.45, 0.258], '#ff8a34', { material: 'glow' }),
    box('bars', [0.02, 0.22, 0.03], [-0.09, 0.45, 0.262], '#2f333c', { repeat: { count: 3, step: [0.09, 0, 0] } }),
    cyl('pipe', 0.055, 1.45, [0, 1.52, -0.17], '#3a3f49', { material: 'satin' }),
    lathe('pot', [[0, 0], [0.13, 0], [0.14, 0.13], [0.125, 0.135], [0.12, 0.02], [0, 0.02]], [-0.14, 0.82, 0.03], c.brass, { material: 'metal' }),
    lathe('kettle', [[0, 0], [0.095, 0], [0.105, 0.07], [0.05, 0.14], [0.012, 0.16], [0, 0.17]], [0.17, 0.82, 0.04], '#4f6f78', { smooth: true }),
    { name: 'kettle handle', shape: 'torus', radius: 0.075, tube: 0.009, arc: 180, at: [0.17, 0.93, 0.04], color: c.dark, material: 'matte' }
  ]),
  hearth: made(c => [
    [-1, 1].map(s => box(`cheek ${s > 0 ? 2 : 1}`, [0.32, 1.2, 0.5], [s * 0.57, 0.6, 0], '#a59a90', { pattern: { kind: 'brick', color: '#7f766e', size: 0.24 } })),
    box('breast', [1.46, 0.36, 0.5], [0, 1.02, 0], '#a59a90', { pattern: { kind: 'brick', color: '#7f766e', size: 0.24 } }),
    box('back', [0.84, 0.86, 0.06], [0, 0.43, -0.22], '#4a4442'),
    box('stone', [1.5, 0.05, 0.55], [0, 0.025, 0], '#8c837b'),
    box('mantel', [1.5, 0.06, 0.55], [0, 1.23, 0], c.dark),
    cyl('logs', 0.05, 0.5, [0, 0.12, -0.06], '#5b3a26', { axis: 'x', repeat: { count: 3, step: [0.02, 0.045, 0.05] } }),
    {
      name: 'flames', shape: 'blob',
      sticks: [[0, 0.2, -0.02, 0.02, 0.48, -0.03, 0.09, 0.01], [-0.12, 0.2, -0.02, -0.13, 0.36, -0.02, 0.07, 0.01], [0.13, 0.2, -0.02, 0.12, 0.38, -0.02, 0.07, 0.01]],
      blend: 0.05, color: '#ff9a3c', material: 'glow', wire: 'none', move: { type: 'pulse', amount: 0.07, period: 0.9, glow: true }
    },
    jar(1, -0.5, 1.26, 0.02, '#6f93a6'),
    jar(2, 0.45, 1.26, 0.02, '#b9503f', 0.045, 0.2)
  ]),
  shelves: made(c => [
    case_(1.1, 1.85, 0.3, [0.12, 0.55, 0.98, 1.4], c),
    [0.135, 0.565, 0.995, 1.415].map((y, r) => r === 3
      ? [loaf(1, -0.3, y, 0), loaf(2, 0, y, 0.02), loaf(3, 0.3, y, 0)]
      : r === 0
        ? box('box', [0.42, 0.26, 0.22], [-0.2, y + 0.13, 0], '#a87c48')
        : [-0.4, -0.22, -0.03, 0.17, 0.37].map((x, i) => jar(
          `${r}.${i}`, x, y, 0, ['#d9cbb0', '#6f93a6', '#b9783f', '#7d9a6a', '#a8503c'][(i + r) % 5], 0.055 + (i + r) % 2 * 0.015,
          0.16 + (i * r) % 3 * 0.04
        )))
  ]),
  bookcase: made(c => [
    case_(0.95, 1.85, 0.3, [0.1, 0.45, 0.8, 1.15, 1.5], c),
    [0.115, 0.465, 0.815, 1.165].map((y, r) => books(y, -0.42, r % 2 ? 0.2 : 0.4, 0, r * 13 + 1)),
    jar(1, 0.1, 1.515, 0, '#6f93a6')
  ]),
  dresser: made(c => [
    box('cupboard', [1.1, 0.85, 0.46], [0, 0.425, 0], c.wood),
    box('worktop', [1.14, 0.04, 0.48], [0, 0.87, 0], c.dark),
    box('fronts', [0.48, 0.66, 0.02], [-0.26, 0.42, 0.235], '#b38458', { repeat: { count: 2, step: [0.52, 0, 0] } }),
    { name: 'knobs', shape: 'sphere', radius: 0.02, at: [-0.06, 0.5, 0.255], repeat: { count: 2, step: [0.12, 0, 0] }, color: c.brass, material: 'metal' },
    [-1, 1].map(s => box(`post ${s > 0 ? 2 : 1}`, [0.035, 0.95, 0.24], [s * 0.53, 1.36, -0.1], c.wood)),
    [1.22, 1.52].map((y, i) => box(`shelf ${i + 1}`, [1.04, 0.025, 0.22], [0, y, -0.1], c.wood)),
    box('crown', [1.14, 0.04, 0.27], [0, 1.83, -0.09], c.dark),
    [1.235, 1.535].map((y, r) => cyl(`plates ${r + 1}`, 0.1, 0.014, [-0.38, y + 0.1, -0.16], r ? '#6f93a6' : c.linen, { axis: 'z', material: 'ceramic', repeat: { count: 4, step: [0.25, 0, 0] } })),
    jar(1, -0.35, 0.89, 0, '#b9783f'),
    jar(2, 0.3, 0.89, 0.02, '#d9cbb0', 0.07, 0.22)
  ]),
  wardrobe: made(c => [
    box('body', [0.96, 1.82, 0.54], [0, 0.97, 0], c.wood),
    box('foot', [0.9, 0.08, 0.5], [0, 0.04, 0], c.dark),
    box('crown', [1.04, 0.07, 0.6], [0, 1.91, 0], c.dark),
    box('fronts', [0.44, 1.62, 0.02], [-0.23, 0.96, 0.275], '#b38458', { repeat: { count: 2, step: [0.46, 0, 0] } }),
    box('panels', [0.3, 0.66, 0.012], [-0.23, 0.56, 0.29], c.wood, { repeat: { count: 2, step: [0.46, 0, 0] } }),
    box('upper panels', [0.3, 0.66, 0.012], [-0.23, 1.36, 0.29], c.wood, { repeat: { count: 2, step: [0.46, 0, 0] } }),
    { name: 'knobs', shape: 'sphere', radius: 0.02, at: [-0.045, 1, 0.3], repeat: { count: 2, step: [0.09, 0, 0] }, color: c.brass, material: 'metal' }
  ]),
  chest: made(c => [
    box('body', [0.88, 0.32, 0.46], [0, 0.18, 0], c.wood),
    { name: 'lid', shape: 'cylinder', axis: 'x', radius: 0.23, height: 0.88, arc: 360, at: [0, 0.32, 0], scale: [1, 0.75, 1], color: c.wood, material: 'matte' },
    box('bands', [0.05, 0.34, 0.475], [-0.28, 0.18, 0], c.iron, { material: 'satin', repeat: { count: 2, step: [0.56, 0, 0] } }),
    box('lock', [0.09, 0.11, 0.02], [0, 0.3, 0.235], c.brass, { material: 'metal' })
  ]),
  desk: made(c => [
    box('top', [1.0, 0.04, 0.52], [0, 0.74, -0.27], c.wood),
    legs(0.45, 0.2, 0.72, 0.05, c.dark).map(p => ({ ...p, at: [p.at[0], p.at[1], p.at[2] - 0.27] })),
    box('drawer', [0.5, 0.1, 0.4], [0.1, 0.67, -0.25], c.dark),
    [chair(0, 0.26, 180, 1, c)].map(seatAt),
    books(0.76, -0.45, -0.2, -0.4, 3),
    cyl('candle', 0.016, 0.13, [0.36, 0.84, -0.36], c.linen),
    { name: 'candle flame', shape: 'sphere', size: [0.022, 0.05, 0.022], at: [0.36, 0.935, -0.36], color: '#ffc46a', material: 'glow' },
    cyl('candle dish', 0.05, 0.015, [0.36, 0.768, -0.36], c.brass, { material: 'metal' }),
    box('paper', [0.2, 0.004, 0.28], [0, 0.763, -0.22], '#f7f1e4', { turn: [0, 8, 0], material: 'paper' })
  ]),
  armchair: made(c => [
    box('cushion', [0.62, 0.2, 0.62], [0, 0.34, 0.05], c.cloth, { round: 0.06 }),
    box('back', [0.74, 0.8, 0.16], [0, 0.65, -0.31], c.cloth, { round: 0.06, turn: [-6, 0, 0] }),
    [-1, 1].map(s => box(`arm ${s > 0 ? 2 : 1}`, [0.13, 0.4, 0.66], [s * 0.335, 0.42, 0.04], c.cloth, { round: 0.055 })),
    legs(0.3, 0.27, 0.24, 0.05, c.dark)
  ]),
  counter: made(c => [
    box('body', [1.64, 0.9, 0.48], [0, 0.45, 0], c.wood),
    box('top', [1.72, 0.05, 0.6], [0, 0.925, 0], c.dark, { round: 0.012 }),
    box('panels', [0.44, 0.6, 0.02], [-0.53, 0.46, 0.245], '#b38458', { repeat: { count: 3, step: [0.53, 0, 0] } }),
    box('scale foot', [0.2, 0.05, 0.14], [0.5, 0.975, 0], c.iron),
    cyl('scale post', 0.014, 0.24, [0.5, 1.1, 0], c.brass, { material: 'metal' }),
    box('scale beam', [0.36, 0.014, 0.014], [0.5, 1.21, 0], c.brass, { material: 'metal' }),
    cyl('scale pans', 0.075, 0.012, [0.33, 1.09, 0], c.brass, { material: 'metal', repeat: { count: 2, step: [0.34, 0, 0] } }),
    loaf(1, -0.5, 0.95, 0.05),
    loaf(2, -0.27, 0.95, 0.02),
    jar(1, 0, 0.95, 0.03, '#b9503f', 0.06, 0.18)
  ]),
  bench: made(c => [
    box('top', [1.76, 0.08, 0.62], [0, 0.86, 0], c.wood),
    legs(0.78, 0.24, 0.82, 0.09, c.dark),
    box('shelf', [1.5, 0.03, 0.46], [0, 0.25, 0], c.wood),
    box('board', [1.6, 0.34, 0.025], [0, 1.08, -0.3], c.dark),
    box('plane', [0.24, 0.07, 0.07], [-0.3, 0.935, 0.08], '#b38458'),
    box('hammer', [0.3, 0.025, 0.025], [0.3, 0.913, 0.1], c.wood, { turn: [0, 25, 0] }),
    box('hammer head', [0.05, 0.045, 0.12], [0.43, 0.923, 0.04], c.iron, { turn: [0, 25, 0], material: 'satin' }),
    cyl('vice', 0.02, 0.3, [-0.74, 0.8, 0.33], c.iron, { axis: 'x', material: 'satin' })
  ]),
  barrel: made(c => [
    { name: 'staves', shape: 'lathe', smooth: true, profile: [[0, 0], [0.22, 0], [0.275, 0.24], [0.285, 0.43], [0.275, 0.62], [0.22, 0.86], [0, 0.86]], color: c.wood, material: 'wood' },
    [0.09, 0.3, 0.56, 0.77].map((y, i) => ({ name: `hoop ${i + 1}`, shape: 'torus', axis: 'y', radius: [0.246, 0.28, 0.28, 0.246][i], tube: 0.011, at: [0, y, 0], color: c.iron, material: 'satin' }))
  ]),
  crates: made(c => [
    [[-0.22, 0.2, 0, 0.42, 0], [0.24, 0.17, 0.02, 0.34, 8], [-0.16, 0.57, 0, 0.32, -10]].map(([x, y, z, s, t], i) => [
      box(`crate ${i + 1}`, [s, s * 0.92, s], [x, y, z], c.wood, { turn: [0, t, 0] }),
      box(`crate ${i + 1} slats`, [s + 0.015, s * 0.2, s + 0.015], [x, y - s * 0.28, z], c.dark, { turn: [0, t, 0], repeat: { count: 2, step: [0, s * 0.56, 0] } })
    ])
  ]),
  rug: made(c => [
    box('weave', [1.7, 0.012, 1.15], [0, 0.007, 0], '#8d3f36', {}),
    box('field', [1.48, 0.013, 0.93], [0, 0.0085, 0], '#d9c29a', { pattern: { kind: 'checker', color: '#35506b', size: 0.18 } })
  ]),
  light: made(c => [
    cyl('cord', 0.008, 0.34, [0, -0.15, 0], c.iron),
    { name: 'shade', shape: 'cone', radius: 0.19, height: 0.14, at: [0, -0.36, 0], color: '#4f6f78', material: 'satin' },
    { name: 'bulb', shape: 'sphere', radius: 0.065, at: [0, -0.45, 0], color: '#ffd58a', material: 'glow' }
  ]),
  picture: made(c => [
    box('frame', [0.56, 0.42, 0.03], [0, 0.2, 0], c.dark),
    box('sky', [0.47, 0.33, 0.034], [0, 0.2, 0], '#8fb3c4'),
    box('sea', [0.47, 0.13, 0.037], [0, 0.1, 0], '#35607a'),
    { name: 'sail', shape: 'extrude', outline: [[-0.05, 0], [0.06, 0], [0.01, 0.15]], depth: 0.005, at: [0.05, 0.15, 0.02], color: '#f0e8da', material: 'matte' }
  ])
}
