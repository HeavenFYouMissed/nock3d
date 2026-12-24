// judge.mjs — is every place in a model that is meant to be walked to, walked to? Numbers in (the ground of ground.mjs),
// plain sentences out. How a person moves is world.mjs's business alone; this only decides where they are meant to go.
// Nobody jumps here: a place that takes a jump has no path to it.
//
// What is meant to be walked on ("ways") is told by names (street, stairs, bridge, pier …), by shape (a wide flat top; a
// rising row of treads), or by the model itself: export const walk = { ways: ['Goods ramp'], not: ['Boat deck'] }.
import { BODY, makeWalker } from '../../viewer/web/world.mjs'
import { CELL, flood, floors, makePlaces, returning } from './flood.mjs'

const words = list => new RegExp(`\\b(${list})\\b`, 'i')
const WAY = words('quay|quayside|street|road|lane|alley|path|pathway|footpath|pavement|sidewalk|walkway|walk|square|plaza|yard|courtyard|promenade|pier|jetty|mole|landing|platform|floor|terrace|bridge|footbridge|gangway|gangplank|ramp|stairs?|staircase|stairway|steps?|flight|corridor|hall|hallway|balcony|gallery|catwalk|boardwalk')
const LINK = words('bridge|footbridge|gangway|gangplank|ramp|stairs?|staircase|stairway|steps|flight|catwalk')
const STAIR = words('stairs?|staircase|stairway|steps|flight')
const NEVER = words('roofs?|walls?|parapets?|rails?|railings?|fences?|hedges?|tables?|benches|bench|chairs?|shelf|shelves|counter|cars?|trucks?|boats?|ships?|trawlers?|hull|sails?|awnings?|chimneys?|clouds?|moon|cliffs?|rocks?|stones|lamps?|posts?|trees?|barrels?|crates?|boxes|cargo|plinth|sea bed|crane')
const LEVEL = /\b(landing|platform|head|top)( \d+)?$/i // of a stair: flat, and no flight itself
const DOOR = /\b(door|doorway|entrance|gate|gateway)\b/i
const HIGH = 0.26 // of a person's height: a step higher than this wants a stair (a real one is 0.1)
/** Whether a name says a thing is not for walking: its last word counts, "Quay wall" and "Wall walk". */
const last = (test, name) => { const all = [...name.matchAll(new RegExp(test.source, 'gi'))]; return all.length ? all.at(-1).index : -1 }
const unwalked = name => last(NEVER, name) > last(WAY, name)
const counted = name => /^(item|part|piece|shape|group|object)?[\s_-]*\d+$/i.test(name)
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]]

export const say = v => String(Math.abs(v) < 0.095 ? Math.round(v * 1000) / 1000 : Math.round(v * 100) / 100)
const spot = p => `(${[p.x, p.y, p.z].map(say).join(', ')})`
const list = names => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

export function judge (ground, { ways: stated = [], not = [], moving = [] } = {}) {
  const { world, names, height: h, wet, start } = ground
  const cell = h * CELL
  const trail = names.map(name => name.split(' / ').slice(1)) // without the finish it is drawn in
  const told = (part, wanted) => (trail[part] || []).some(name => wanted.some(each => each.toLowerCase() === name.toLowerCase()))
  /** What to call a part: its own name, or whose part it is. */
  const call = part => {
    const [own, ...above] = trail[part] || ['nothing']
    if (!counted(own)) return own
    const whose = above.find(name => !counted(name))
    return whose ? `part of ${whose}` : own
  }
  const passing = part => trail[part].some(name => moving.some(one => name === one || name.startsWith(`${one} `))) // on its way through, like a person out walking
  const whole = part => (trail[part] || []).find(name => !counted(name)) || trail[part]?.at(-1) || ''
  const problems = [], notes = []
  const seen = new Set()
  const tell = (into, kind, at, text, fix) => { const key = kind + text.replace(/[-\d.(), ]+/g, ' '); if (seen.has(key)) return; seen.add(key); into.push({ kind, at: { x: at.x, y: at.y, z: at.z }, text, fix }) }
  const walker = makeWalker(world, { height: h, wet })

  // ---- what is there to walk on -----------------------------------------------------------------------------------------
  const all = floors(ground)
  const byPart = new Map()
  for (const place of all.all) (byPart.get(place.part) || byPart.set(place.part, []).get(place.part)).push(place)
  const info = new Map() // part → { way, named, stairs }
  for (const [part, places] of byPart) {
    if (told(part, not)) { info.set(part, { way: false }); continue }
    const above = trail[part], own = above.find(name => !counted(name)) || ''
    const said = told(part, stated)
    const flat = places.filter(place => place.normalY > 0.96)
    // Its own places on every side: wide enough to be ground, not the top of a wall.
    const inner = flat.filter(place => SIDES.every(([i, k]) => all.at(place.i + i, place.k + k).some(other => other.part === part && Math.abs(other.y - place.y) < h * 0.05)))
    const open = inner.filter(place => place.open).length // under the sky: a hollow house has a floor too
    const never = unwalked(own)
    const stairs = !never && risesInSteps(places, h)
    const named = above.some(name => WAY.test(name)) && !unwalked(own)
    const way = said || (!never && (stairs || (named && inner.length >= 2) || open >= 24))
    info.set(part, { way: Boolean(way), named: Boolean(said || (named && way)), stairs })
  }
  // A bridge or a flight too small for that: its widest piece is what one walks on.
  const small = new Map()
  for (const part of byPart.keys()) { const name = trail[part].find(name => LINK.test(name)); if (name && info.get(part).stairs !== undefined && !unwalked(name) && !LEVEL.test(trail[part][0])) (small.get(name) || small.set(name, []).get(name)).push(part) }
  for (const [name, parts] of small) {
    if (!parts.some(part => info.get(part).way)) { const flat = part => byPart.get(part).filter(place => place.normalY > 0.9).length, widest = parts.reduce((a, b) => flat(b) > flat(a) ? b : a); if (flat(widest) >= 4) info.set(widest, { way: true, named: true, stairs: false }) }
    if (STAIR.test(name)) for (const part of parts) if (info.get(part).way) info.get(part).stairs = true
  }
  const fits = place => (place.fits ??= place.room > h * BODY.step && walker.clear(place.x, place.y, place.z))
  const isWay = part => info.get(part)?.way === true

  // ---- everywhere one gets to -------------------------------------------------------------------------------------------
  // On ways, and on small things a person steps on without noticing (a doorstep, a kerb). Not over roofs and rocks.
  const may = (place, from) => {
    if (!from || isWay(place.part)) { place.base = place.y; return true }
    if (place.normalY > 0.96 && Math.abs(place.y - from.base) < h * 0.3) { place.base = from.base; return true }
    return false
  }
  const reached = makePlaces(h)
  const onWays = start ? flood(ground, [start], { places: reached, region: 1, may }) : []
  const near = place => [[0, 0], ...SIDES].some(([i, k]) => reached.at(place.i + i, place.k + k).some(other => other.region === 1 && Math.abs(other.y - place.y) < h * 0.3))
  // The rest of the ways, in pieces that hang together.
  const others = makePlaces(h)
  const pieces = []
  for (const place of all.all) {
    if (!isWay(place.part) || !fits(place) || near(place) || others.find(place.x, place.y, place.z)) continue
    const places = flood(ground, [place], { places: others, region: pieces.length + 2, may })
    const apart = places.filter(place => !near(place)) // one may well get down from there to where people walk
    if (apart.length) pieces.push({ places: apart })
  }

  // ---- bridges and stairs: do both their ends arrive? -------------------------------------------------------------------
  const links = []
  const groups = new Map()
  for (const [part, { way, stairs }] of info) {
    if (!way) continue
    const name = trail[part].find(each => LINK.test(each))
    if ((!stairs && !name) || LEVEL.test(trail[part][0])) continue
    const key = name || `stairs ${part}`
    if (!groups.has(key)) groups.set(key, { name: name || null, stairs: false, places: [] })
    const group = groups.get(key)
    group.stairs ||= stairs || STAIR.test(name || '')
    group.places.push(...byPart.get(part))
  }
  // One for each piece that hangs together (a name may cover several), without its parapets.
  for (const group of groups.values()) for (const places of apart(group.places, 1, 0.5)) {
    if (places.length < 6) continue
    const shape = lie(places, group.stairs, h)
    if (shape.length < h * 0.8) continue
    links.push({ name: group.name, title: group.name || `The stairs at ${spot(shape.middle)}`, stairs: group.stairs, parts: new Set(places.map(place => place.part)), ...shape })
  }
  /** Where a part stands near a spot, at the height of a body, when it is a slim thing there (a lamp, a tree), or null. */
  function thing (part, at) {
    const box = [Infinity, -Infinity, Infinity, -Infinity], reach = h * 1.5
    let foot = Infinity, top = -Infinity
    world.near(at.x, at.y, at.z, reach, i => {
      if (world.parts[i] !== part) return
      const t = i * 9, ys = [world.tri[t + 1], world.tri[t + 4], world.tri[t + 7]]
      foot = Math.min(foot, ...ys); top = Math.max(top, ...ys)
      if (Math.max(...ys) < at.y + h * 0.3 || Math.min(...ys) > at.y + h) return
      for (let k = 0; k < 9; k += 3) { const x = world.tri[t + k], z = world.tri[t + k + 2]; box[0] = Math.min(box[0], x); box[1] = Math.max(box[1], x); box[2] = Math.min(box[2], z); box[3] = Math.max(box[3], z) }
    })
    const wide = Math.max(box[1] - box[0], box[3] - box[2])
    return wide >= 0 && wide < h * 1.6 ? { x: (box[0] + box[1]) / 2, y: at.y, z: (box[2] + box[3]) / 2, wide, foot, top } : null
  }
  /** Whether a part belongs to the same thing as a link: its rails and side walls. */
  const kin = (link, part) => { const own = trail[[...link.parts][0]]; const whole = own.length > 3 ? own[1] : own.at(-1); return own.length > 1 && trail[part].includes(whole) } // a stair in a house: the stair, not the house
  /** Whether a part is in the same room or house as a stair inside one: a room is no street, one steps round its furniture. */
  const indoors = (link, part) => { const own = trail[[...link.parts][0]]; return own.length > 3 && trail[part].at(-1) === own.at(-1) }
  const troubled = new Set() // links with a bad end
  for (const link of links) for (const end of link.ends) arrives(link, end)

  /** The floor at (x, z), looking down from `by` heights over y to as far under it. */
  function floorAt (x, z, y, by = 1.2) {
    let from = y + h * by
    for (let n = 0; n < 12; n++) {
      const hit = world.ray(x, from, z, 0, -1, 0, from - (y - h * by))
      if (!hit || wet(hit.part)) return null
      from -= hit.distance
      if (hit.normalY > BODY.slope) return { x, y: from, z, part: hit.part, normalY: hit.normalY }
      from -= h * 0.004
    }
    return null
  }
  /** The parts a body standing here would touch, the ground apart. */
  function touching (x, y, z, r = h * BODY.radius * 1.4) {
    const parts = new Set()
    for (const up of [0.55, 0.65, 0.75, 0.85, 0.95]) world.near(x, y + h * up, z, r, i => { world.closestOn(i, x, y + h * up, z); const [a, b, c] = world.closest; if (Math.hypot(a - x, b - y - h * up, c - z) < r) parts.add(world.parts[i]) })
    return parts
  }
  function arrives (link, end) {
    const [ux, uz] = end.out, vx = -uz, vz = ux
    const wide = Math.max(link.width / 2 - h * BODY.radius, 0)
    const count = Math.max(1, Math.min(15, Math.round(wide * 2 / (h * 0.12)) + 1))
    // Side by side across its width, a person walks out of it and on: which of them get through?
    let lanes = Array.from({ length: count }, (_, n) => {
      const s = count === 1 ? 0 : -wide + 2 * wide * n / (count - 1)
      const at = d => [end.x + ux * d * h + vx * s, end.z + uz * d * h + vz * s]
      const [ix, iz] = at(-0.45), inside = floorAt(ix, iz, end.y, 0.7)
      if (!inside || !walker.clear(inside.x, inside.y, inside.z)) return { s, ok: false, within: true, at: { x: ix, y: inside?.y ?? end.y, z: iz } }
      walker.place(inside.x, inside.y, inside.z)
      const [x, z] = at(0.4)
      for (let k = 0; k < 16; k++) { const far = Math.hypot(x - walker.x, z - walker.z); if (far < h * 0.03) break; const step = Math.min(1, h * 0.1 / far); walker.move((x - walker.x) * step, (z - walker.z) * step) }
      // A flight that turns on its own landing, no deeper than itself, soon meets the wall behind: a step onto it is through.
      const under = link.stairs && floorAt(walker.x, walker.z, walker.y, 0.3), turns = under && kin(link, under.part) && !link.parts.has(under.part) && Math.abs((walker.x - end.x) * vx + (walker.z - end.z) * vz - s) < h * 0.2
      return { s, ok: turns || Math.hypot(x - walker.x, z - walker.z) < h * 0.12, at: { x: walker.x, y: walker.y, z: walker.z }, to: { x, z } }
    })
    // Along its own rails there is no lane: its width is what is left between them.
    const beside = lane => { const { x, y, z } = lane.at, parts = [...touching(x, y, z)].filter(part => !link.parts.has(part)); return parts.length > 0 && parts.every(part => kin(link, part)) }
    if (count > 2) lanes = lanes.filter((lane, n) => lane.ok || (n > count * 0.3 && n < count * 0.7) || !beside(lane))
    end.lanes = lanes
    // Nothing stands in its mouth: what is slim enough to be put elsewhere is asked to be.
    // The mouth is the ground a person crosses there, on the way itself as much as before it.
    const mouth = { x: end.x + ux * h * 0.2, y: end.y, z: end.z + uz * h * 0.2 }, about = new Set()
    world.near(mouth.x, mouth.y + h * 0.65, mouth.z, link.width / 2 + h, i => about.add(world.parts[i]))
    for (const part of about) {
      if (link.parts.has(part) || kin(link, part) || isWay(part) || passing(part) || DOOR.test(call(part)) || /\b(sill|glass|pane)\b/i.test(trail[part][0])) continue
      const stands = thing(part, mouth)
      if (!stands || stands.wide > h * 0.9) continue
      const dx = stands.x - end.x, dz = stands.z - end.z, out = dx * ux + dz * uz, off = dx * vx + dz * vz
      if (out < -h * 0.8 || out > h * (indoors(link, part) ? 0.45 : 1.2) || Math.abs(off) > link.width / 2 || (indoors(link, part) && /\b(rail|post)s?\b/i.test(trail[part][0]) && Math.abs(off) > link.width * 0.15)) continue
      troubled.add(link)
      tell(problems, 'mouth', stands, `${call(part)}, at ${spot(stands)}, stands in the mouth of ${link.title}, ${end.name}, ${say(Math.abs(off))} from its middle`, 'move it beside the path')
    }
    const lost = lanes.filter(lane => !lane.ok)
    if (!lost.length) return
    const middle = lanes.reduce((a, b) => Math.abs(b.s) < Math.abs(a.s) ? b : a)
    const outside = [0.35, 0.5, 0.2].map(d => floorAt(end.x + ux * d * h, end.z + uz * d * h, end.y)).find(Boolean)
    const where = `${link.title}, ${end.name}`
    // What stands in the lanes that are lost.
    const blockers = new Map()
    for (const lane of lost) {
      const dx = lane.within ? 0 : lane.to.x - lane.at.x, dz = lane.within ? 0 : lane.to.z - lane.at.z, far = Math.hypot(dx, dz) || 1
      for (const part of touching(lane.at.x + dx / far * h * 0.08, lane.at.y, lane.at.z + dz / far * h * 0.08)) if (!link.parts.has(part)) { const name = kin(link, part) ? `${link.name ? link.title : 'the stairs'}'s own side` : call(part); blockers.set(name, (blockers.get(name) || 0) + 1) }
    }
    const whom = [...blockers].sort((a, b) => b[1] - a[1]).map(([name]) => name).slice(0, 3)
    const good = lanes.length - lost.length
    if (good < lanes.length * (link.stairs && trail[[...link.parts][0]].length > 3 ? 0.5 : 0.66) || !middle.ok) {
      troubled.add(link)
      const how = !good ? 'nobody gets through' : `only ${Math.round(good / lanes.length * 100)}% of its width is clear${middle.ok ? '' : ', and not the middle'}`
      // The ground is felt a stride apart, a tread is narrower: feel for the last one.
      const last = link.stairs && end.name === 'at the top' ? Math.max(end.y, ...[-0.08, -0.04, 0, 0.04, 0.08, 0.12].map(d => {
        const high = end.y + h * 0.45, hit = world.ray(end.x + ux * d * h, high, end.z + uz * d * h, 0, -1, 0, h * 0.45)
        return hit && link.parts.has(hit.part) ? high - hit.distance : end.y
      })) : end.y
      const dy = outside ? outside.y - last : 0
      if (outside && Math.abs(dy) > h * (link.stairs || whom.length ? 0.45 : HIGH)) tell(problems, 'step', end, `${where}, ends ${say(Math.abs(dy))} ${dy > 0 ? 'below' : 'above'} ${call(outside.part)} (a person steps up ${say(h * BODY.step)} at most)`, link.stairs ? `${dy > 0 ? 'raise' : 'lower'} its end by ${say(Math.abs(dy))}, or make the run ${Math.max(1, Math.round(Math.abs(dy) / (h * 0.25)))} step(s) longer` : 'bring the two to one height, or put stairs between them')
      else if (whom.length) tell(problems, 'blocked', middle.ok ? lost[0].at : middle.at, `${where}: ${how}; in the way: ${list(whom)}`, `move ${list(whom)} beside the path, or the end of ${link.title} clear of ${whom.length > 1 ? 'them' : 'it'}`)
      else if (!outside) tell(problems, 'gap', end, `${where}, ends in the air: there is nothing to step onto past ${spot(end)}`, 'carry it on to the next way, or bring that way up to it')
      else tell(problems, 'blocked', lost[0].at, `${where}: ${how}: the ground past it falls away`, `widen the ground there, or move the end of ${link.title}`)
    }
    if (outside && indoors(link, outside.part)) return
    // Is it in line with what it meets? The clear ground just past the end, across.
    const clear = s => { const x = end.x + ux * h * 0.6 + vx * s, z = end.z + uz * h * 0.6 + vz * s; const floor = floorAt(x, z, outside?.y ?? end.y, 0.4); return Boolean(floor && isWay(floor.part) && walker.clear(x, floor.y, z)) }
    const reach = link.width / 2 + h * 2.5, tick = h * 0.1, runs = []
    for (let s = -reach; s <= reach; s += tick) { if (!clear(s)) continue; if (runs.length && s - runs.at(-1)[1] < tick * 1.5) runs.at(-1)[1] = s; else runs.push([s, s]) }
    // A post in it does not shift a path: gaps narrower than that are closed.
    for (let n = runs.length - 1; n > 0; n--) if (runs[n][0] - runs[n - 1][1] < h * 0.75) { runs[n - 1][1] = runs[n][1]; runs.splice(n, 1) }
    const best = runs.map(([from, to]) => ({ from, to, shared: Math.min(to, wide) - Math.max(from, -wide) })).sort((a, b) => b.shared - a.shared)[0]
    if (best && wide > h * 0.1 && best.shared < wide * 2 * 0.75) {
      const off = best.from > -wide ? best.from + wide : best.to - wide
      troubled.add(link)
      tell(problems, 'line', end, `${where}, is not in line with the way it meets: they share ${say(Math.max(0, best.shared + 2 * h * BODY.radius))} of its ${say(link.width)}`, `move that end of ${link.title} by about ${say(Math.abs(off))}, to (${say(end.x + off * vx)}, ${say(end.z + off * vz)}), or bring the way to its middle`)
    }
  }

  // ---- ways nobody gets to ----------------------------------------------------------------------------------------------
  const elsewhere = [] // and what lies inside the hills and houses
  const walked = new Set(onWays.map(place => place.part))
  /** Whether a stair somebody sets foot on goes on in this piece, where nobody gets: it is cut off half way, in a house too. */
  const stair = part => trail[part].some(name => STAIR.test(name)) || info.get(part)?.stairs
  const cutOff = piece => piece.parts.some(part => stair(part) && [...walked].some(other => other === part || (stair(other) && kin({ parts: [part] }, other))))
  const sky = place => !world.ray(place.x, place.y + h * 0.5, place.z, 0, 1, 0)
  pieces.sort((a, b) => b.places.length - a.places.length)
  for (const piece of pieces) {
    const parts = new Map()
    for (const place of piece.places) if (isWay(place.part)) parts.set(place.part, (parts.get(place.part) || 0) + 1)
    piece.parts = [...parts].sort((a, b) => b[1] - a[1]).map(([part]) => part)
    const named = piece.parts.some(part => info.get(part).named)
    const over = links.some(link => piece.parts.some(part => link.parts.has(part)))
    const leads = links.filter(link => link.ends.some(end => piece.places.some(place => Math.hypot(place.x - end.x, place.z - end.z) < h * 2 && Math.abs(place.y - end.y) < h * 0.7)))
    if (!piece.parts.length || piece.places.length < (named || over ? 6 : 24)) continue
    const centre = centreOf(piece.places)
    const own = [...new Set(piece.parts.map(whole).filter(name => name && !counted(name)))]
    const by = around(centre).filter(name => !own.includes(name))
    piece.title = own.length ? list(own.slice(0, 3)) : `The ground${by.length ? ` by ${list(by)}` : ` ${call(piece.parts[0])}`}`
    if (!cutOff(piece) && (!(named || over || leads.length) || piece.places.filter(place => sky(place)).length < piece.places.length * 0.3)) { elsewhere.push({ title: piece.title, centre }); continue }
    piece.told = true
    const bad = [...new Set(leads.filter(link => troubled.has(link)).map(link => link.title))]
    const text = `${piece.title}, around ${spot(centre)}, cannot be reached${own.length && by.length ? ` (${list(by)} ${by.length > 1 ? 'stand' : 'stands'} there)` : ''}`
    const why = nearest(piece)
    if (bad.length) tell(problems, 'unreached', centre, `${text}: the way there is ${list(bad)}`, `put ${list(bad)} right first`)
    else tell(problems, 'unreached', why?.b || centre, `${text}${why ? `: ${why.text}` : ''}`, why?.fix || 'build stairs or a walkway to it, or name it in walk.not when nobody is meant to go there')
  }
  if (elsewhere.length) notes.push({ kind: 'elsewhere', at: elsewhere[0].centre, text: `${elsewhere.length} other flat place${elsewhere.length > 1 ? 's' : ''} no path leads to, the largest ${elsewhere.slice(0, 3).map(({ title, centre }) => `${title[0].toLowerCase()}${title.slice(1)} at ${spot(centre)}`).join('; ')}`, fix: 'nothing, if nobody is meant to go there' })
  function centreOf (places) {
    const m = places.reduce((a, p) => [a[0] + p.x, a[1] + p.y, a[2] + p.z], [0, 0, 0]).map(v => v / places.length)
    const off = p => Math.hypot(p.x - m[0], p.y - m[1], p.z - m[2])
    return places.reduce((a, b) => off(b) < off(a) ? b : a)
  }
  /** What stands about there, by name. */
  function around (centre) {
    const found = new Map()
    world.near(centre.x, centre.y + h * 0.6, centre.z, h * 4, i => {
      const part = world.parts[i], name = trail[part].at(-1)
      if (!name || counted(name) || isWay(part)) return
      const t = i * 9, d = Math.hypot(world.tri[t] - centre.x, world.tri[t + 1] - centre.y, world.tri[t + 2] - centre.z)
      if (d < (found.get(name) ?? Infinity)) found.set(name, d)
    })
    return [...found].sort((a, b) => a[1] - b[1]).slice(0, 2).map(([name]) => name)
  }
  /** Where the reached ground comes nearest to a piece, and what parts them. */
  function nearest (piece) {
    let best = null
    for (const b of piece.places) for (let i = -10; i <= 10; i++) for (let k = -10; k <= 10; k++) for (const a of reached.at(b.i + i, b.k + k)) {
      if (a.region !== 1) continue
      const far = Math.hypot(a.x - b.x, a.z - b.z), up = b.y - a.y, cost = far + Math.abs(up) * 1.2
      if (!best || cost < best.cost) best = { a, b, far, up, cost }
    }
    if (!best) return null
    const { a, b, far, up } = best
    const to = `${call(a.part)} at ${spot(a)}`
    if (up > h * BODY.step || up < -h * BODY.drop) return { ...best, text: `it is ${say(Math.abs(up))} ${up > 0 ? 'above' : 'below'} ${to} (a person steps up ${say(h * BODY.step)} and down ${say(h * BODY.drop)} at most)`, fix: `stairs or a ramp from ${call(a.part)}` }
    const parts = new Set(), steps = Math.max(2, Math.ceil(far / (h * 0.1)))
    let bare = 0
    for (let n = 0; n <= steps; n++) { const t = n / steps, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + up * t; for (const part of touching(x, y, z, h * BODY.radius)) parts.add(call(part)); if (!floorAt(x, z, y, 0.7)) bare++ }
    if (parts.size) return { ...best, text: `${list([...parts].slice(0, 3))} stand${parts.size > 1 ? '' : 's'} between it and ${to}`, fix: `leave an opening there ${say(h * 0.8)} wide or more` }
    if (bare) return { ...best, text: `there is a gap of about ${say(far * bare / (steps + 1))} between it and ${to}`, fix: 'close the gap: let the two meet' }
    return { ...best, text: `the way from ${to} is too narrow or too steep`, fix: `make it ${say(h * 0.8)} wide or more` }
  }

  // ---- down, and not up again -------------------------------------------------------------------------------------------
  const back = onWays.length ? returning(onWays, onWays[0]) : new Set()
  for (const stuck of apart(onWays.filter(place => !back.has(place)))) {
    if (stuck.length < 12) continue
    let door = null
    const inside = new Set(stuck)
    for (const place of onWays) if (back.has(place)) for (const next of place.to) if (inside.has(next) && !door) door = { from: place, to: next }
    if (!door || door.from.y - door.to.y < h * HIGH) continue
    const centre = door.to
    const title = stuck.map(place => whole(place.part)).find(name => name && !counted(name)) || call(stuck[0].part)
    tell(problems, 'trap', centre, `one gets down to ${title} at ${spot(centre)} from ${call(door.from.part)}, ${say(door.from.y - door.to.y)} higher, and not back up`, 'give it steps or a ramp, or a rail above so that nobody gets down')
  }
  // Two ways that meet at a high step: a grown person manages, a smaller one goes down and is stuck.
  const high = new Map()
  for (const place of onWays) for (const next of place.to) {
    const rise = Math.abs(place.y - next.y)
    if (rise < h * HIGH || !isWay(place.part) || !isWay(next.part) || info.get(place.part)?.stairs || info.get(next.part)?.stairs) continue
    const [low, top] = place.y < next.y ? [place, next] : [next, place]
    const key = `${whole(low.part)}|${whole(top.part)}`, one = high.get(key) || high.set(key, { count: 0, rise: 0, low, top }).get(key)
    one.count++
    if (rise > one.rise) Object.assign(one, { rise, low, top })
  }
  for (const { low, top, rise, count } of high.values()) {
    if (count < 4) continue
    tell(problems, 'high', low, `${call(low.part)} lies ${say(rise)} below ${call(top.part)} where they meet, at ${spot(low)}: a step of ${Math.round(rise / h * 100)}% of a person's height, with no stair. Somebody smaller gets down there and not back up`, 'put steps or a ramp there, or bring the two to one height')
  }

  // ---- doors ------------------------------------------------------------------------------------------------------------
  const doors = new Map()
  for (let i = 0; i < world.count; i++) {
    const own = trail[world.parts[i]].find(name => DOOR.test(name) && !/\b(frame|knob|handle|step|bell|mat)\b/i.test(name))
    if (!own) continue
    const box = doors.get(own) || doors.set(own, { low: [Infinity, Infinity, Infinity], high: [-Infinity, -Infinity, -Infinity] }).get(own)
    for (let n = 0; n < 9; n++) { const v = world.tri[i * 9 + n], k = n % 3; if (v < box.low[k]) box.low[k] = v; if (v > box.high[k]) box.high[k] = v }
  }
  let count = 0, open = 0
  for (const [name, { low, high }] of doors) {
    if (high[1] - low[1] > h * 4 || high[1] - low[1] < h * 0.5) continue
    count++
    const x = (low[0] + high[0]) / 2, z = (low[2] + high[2]) / 2, half = Math.max(high[0] - low[0], high[2] - low[2]) / 2
    const far = Math.ceil((half + h * 0.8) / cell), i = reached.index(x), k = reached.index(z)
    let there = false, off = null
    for (let di = -far; di <= far && !there; di++) for (let dk = -far; dk <= far && !there; dk++) for (const place of reached.at(i + di, k + dk)) {
      if (place.region !== 1 || Math.hypot(place.x - x, place.z - z) > half + h * 0.75) continue
      if (Math.abs(place.y - low[1]) < h * 0.45) there = true; else if (Math.abs(place.y - low[1]) < h * 1.5) off = place
    }
    if (there) { open++; continue }
    const at = { x, y: low[1], z }
    problems.push({ kind: 'door', at, text: `${name}, at ${spot(at)}, cannot be reached${off ? `: its sill is ${say(Math.abs(off.y - low[1]))} ${off.y > low[1] ? 'below' : 'above'} the ground in front` : ''}`, fix: 'bring a path to it, at the height of its sill' })
  }

  // ---- things standing in a way -----------------------------------------------------------------------------------------
  const things = new Map()
  for (const place of all.all) {
    if (!isWay(place.part) || place.room < h * BODY.step || fits(place) || !near(place)) continue
    for (const part of touching(place.x, place.y, place.z, h * BODY.radius)) if (!isWay(part)) (things.get(part) || things.set(part, []).get(part)).push(place)
  }
  // Room to pass without squeezing: a place with free ones on every side of it.
  const roomy = place => (place.roomy ??= fits(place) && SIDES.every(([i, k]) => all.at(place.i + i, place.k + k).some(other => Math.abs(other.y - place.y) < h * 0.4 && fits(other))))
  const broad = new Map() // a roomy place → the stretch of ground it belongs to
  apart(all.all.filter(place => isWay(place.part) && near(place) && roomy(place)), 1, 0.5).filter(stretch => stretch.length >= 60).forEach((stretch, n) => stretch.forEach(place => broad.set(place, n)))
  const tight = []
  for (const [part, places] of things) for (const bunch of apart(places)) {
    const stands = thing(part, bunch[0])
    if (!stands || passing(part)) continue // a wall or a house, not a thing on the way; or somebody walking by
    const [i0, i1, k0, k1] = [Math.min(...bunch.map(p => p.i)), Math.max(...bunch.map(p => p.i)), Math.min(...bunch.map(p => p.k)), Math.max(...bunch.map(p => p.k))]
    if (Math.max(i1 - i0, k1 - k0) * cell > h * 1.6) continue // a row of posts is a railing
    const c = { x: (i0 + i1) / 2 * cell, y: bunch[0].y, z: (k0 + k1) / 2 * cell }
    if (stands.wide < h * 0.6) through(part, stands)
    // Does it part the way in two? Where people walk without squeezing, both sides of it hang together some way round.
    const sides = new Map()
    for (let i = i0 - 3; i <= i1 + 3; i++) for (let k = k0 - 3; k <= k1 + 3; k++) for (const place of all.at(i, k)) if (Math.abs(place.y - c.y) < h * 0.6 && broad.has(place)) sides.set(broad.get(place), (sides.get(broad.get(place)) || 0) + 1)
    if (sides.size > 1) tight.push({ ...c, part, on: call(bunch[0].part) })
  }
  // Things that crowd one spot are one problem.
  while (tight.length) {
    const first = tight.shift(), names = new Set([call(first.part)])
    for (let n = tight.length - 1; n >= 0; n--) if (Math.hypot(tight[n].x - first.x, tight[n].z - first.z) < h * 1.6 && Math.abs(tight[n].y - first.y) < h) names.add(call(tight.splice(n, 1)[0].part))
    tell(problems, 'narrow', first, `${list([...names])}, at ${spot(first)}, stand${names.size > 1 ? '' : 's'} in ${first.on}: less than ${say(h * 0.8)} is left to pass`, `move ${names.size > 1 ? 'one of them' : 'it'} beside the way, or leave ${say(h * 0.8)} or more to pass`)
  }
  // And posts that rise out of something lying by the way: there is no ground left about their feet.
  for (const place of all.all) {
    if (isWay(place.part) || place.room < h * 0.5 || !SIDES.some(([i, k]) => [2, 4].some(n => reached.at(place.i + i * n, place.k + k * n).some(other => Math.abs(other.y - place.y) < h)))) continue
    for (const part of touching(place.x, place.y, place.z, h * CELL * 0.8)) { if (isWay(part) || part === place.part) continue; const stands = thing(part, place); if (stands && stands.wide < h * 0.6) through(part, stands) }
  }
  /** Of one thing, by their names: 'Fishwife head' and 'Fishwife body'. */
  function akin (a, b) { return trail[a].some(one => !counted(one) && trail[b].some(other => one.split(/[\s,]+/)[0] === other.split(/[\s,]+/)[0])) }
  /** Notes a post that goes through something else: its middle line lies inside another thing. */
  function through (part, stands) {
    const c = { ...stands, y: stands.foot }, x = c.x + h * 1e-4, z = c.z + h * 1.3e-4
    const met = new Map()
    let y = c.y + h * 0.1
    for (let n = 0; n < 30; n++) { const hit = world.ray(x, y, z, 0, 1, 0, c.top - y); if (!hit) break; met.set(hit.part, (met.get(hit.part) || 0) + 1); y += hit.distance + h * 1e-4 }
    for (const [other, times] of met) if (times % 2 && other !== part && !isWay(other) && !wet(other) && !akin(part, other)) tell(notes, 'through', { x, y: c.y, z }, `${call(part)}, at ${spot({ x, y: c.y, z })}, goes straight through ${call(other)}`, 'move one of the two')
  }

  // ---- worth a look, no fault -------------------------------------------------------------------------------------------
  const ledges = new Map()
  for (const place of onWays) {
    if (!isWay(place.part)) continue
    for (const [dx, dz] of SIDES) {
      const below = world.ray(place.x + dx * cell * 1.6, place.y + h * 0.5, place.z + dz * cell * 1.6, 0, -1, 0)
      const drop = below ? below.distance - h * 0.5 : Infinity
      if (drop < h * 1.2 || [0.2, 0.4, 0.75].some(up => world.ray(place.x, place.y + h * up, place.z, dx, 0, dz, cell * 2))) continue
      const key = whole(place.part), one = ledges.get(key) || ledges.set(key, { count: 0, drop: 0, place }).get(key)
      one.count++
      if (drop > one.drop && drop < Infinity) Object.assign(one, { drop, place })
    }
  }
  for (const { count, drop, place } of [...ledges.values()].sort((a, b) => b.count - a.count)) if (count * cell > h * 1.5) tell(notes, 'ledge', place, `${call(place.part)} has about ${say(count * cell)} of open edge, a drop of up to ${say(drop)} (deepest at ${spot(place)})`, 'a rail or a low wall, if people walk there')
  if (!start) problems.push({ kind: 'start', at: { x: 0, y: 0, z: 0 }, text: 'there is nowhere to stand', fix: 'say where: export const walk = { from: [x, y, z] }' })

  return {
    height: h, start, problems, notes, onWays, reached, floors: all, pieces, links, isWay,
    // Somewhere to walk: real ground under real names, not a watch's bridge.
    walkable: onWays.filter(place => info.get(place.part)?.named || info.get(place.part)?.stairs).length * CELL * CELL > 40,
    doors: { all: count, reached: open }, area: onWays.length * cell * cell
  }

  /** Places in bunches that touch: within `reach` cells, and `rise` heights up or down. */
  function apart (places, reach = 2, rise = 1.3) {
    const at = new Map()
    for (const place of places) { const key = `${place.i},${place.k}`; if (!at.has(key)) at.set(key, []); at.get(key).push(place) }
    const left = new Set(places), out = []
    for (const first of places) {
      if (!left.delete(first)) continue
      const bunch = [first]
      for (let n = 0; n < bunch.length; n++) for (let i = -reach; i <= reach; i++) for (let k = -reach; k <= reach; k++) for (const other of at.get(`${bunch[n].i + i},${bunch[n].k + k}`) || []) if (left.has(other) && Math.abs(other.y - bunch[n].y) < h * rise) { left.delete(other); bunch.push(other) }
      out.push(bunch)
    }
    return out
  }
}

/** Whether a part's floors rise as a stair does: flat treads, each a step above the last, all one way. */
export function risesInSteps (places, h) {
  const flat = places.filter(place => place.normalY > 0.995)
  if (flat.length < 6 || flat.length < places.length * 0.5) return false
  const levels = [] // four or more, or any boulder is a stair
  for (const y of flat.map(place => place.y).sort((a, b) => a - b)) if (!levels.length || y - levels.at(-1) > h * 0.04) levels.push(y)
  if (levels.length < 4) return false
  const rises = levels.slice(1).map((y, n) => y - levels[n])
  if (Math.max(...rises) > Math.min(h * 1.5, Math.min(...rises) * 2.5)) return false
  return lean(flat).fit > 0.85
}

/** The plane through places: which way it rises (a unit vector) and how well it fits (0 to 1). */
function lean (places) {
  const n = places.length, m = { x: 0, y: 0, z: 0 }
  for (const p of places) { m.x += p.x / n; m.y += p.y / n; m.z += p.z / n }
  let xx = 0, zz = 0, xz = 0, xy = 0, zy = 0, yy = 0
  for (const p of places) { const x = p.x - m.x, y = p.y - m.y, z = p.z - m.z; xx += x * x; zz += z * z; xz += x * z; xy += x * y; zy += z * y; yy += y * y }
  const det = xx * zz - xz * xz
  if (!(det > 1e-12) || !(yy > 1e-12)) return { way: [1, 0], fit: 0, middle: m }
  const a = (xy * zz - zy * xz) / det, b = (zy * xx - xy * xz) / det, slope = Math.hypot(a, b)
  return { way: slope > 1e-9 ? [a / slope, b / slope] : [1, 0], fit: (a * xy + b * zy) / yy, middle: m }
}

/** How a bridge or a flight lies: its middle, length and width in plan, and its two ends, each with the way out of it. */
function lie (places, stairs, h) {
  const { way, middle, fit } = lean(places)
  let along = way
  if (!stairs || fit < 0.5) { // the turn in which its box is smallest
    let best = Infinity
    for (let n = 0; n < 90; n++) {
      const a = n * Math.PI / 180, c = Math.cos(a), s = Math.sin(a)
      const u = places.map(p => p.x * c + p.z * s), v = places.map(p => p.z * c - p.x * s)
      const wide = Math.max(...u) - Math.min(...u), deep = Math.max(...v) - Math.min(...v)
      if (wide * deep < best) { best = wide * deep; along = wide >= deep ? [c, s] : [-s, c] }
    }
  }
  const [ax, az] = along
  const u = places.map(p => (p.x - middle.x) * ax + (p.z - middle.z) * az), v = places.map(p => (p.z - middle.z) * ax - (p.x - middle.x) * az)
  const cell = h * CELL, off = (Math.min(...v) + Math.max(...v)) / 2
  const ends = [[Math.min(...u), -1], [Math.max(...u), 1]].map(([d, sign]) => {
    const ys = places.filter((_, n) => Math.abs(u[n] - d) < cell * 1.1).map(p => p.y).sort((a, b) => a - b), reach = d + sign * cell * 0.5
    return { x: middle.x + ax * reach - az * off, z: middle.z + az * reach + ax * off, y: ys[ys.length >> 1], ys, out: [ax * sign, az * sign] }
  })
  const [low, top] = [...ends].sort((a, b) => a.y - b.y)
  if (top.y - low.y > h * 0.4) { low.name = 'at the bottom'; top.name = 'at the top'; if (stairs) { low.y = low.ys[0]; top.y = top.ys.at(-1) } } else for (const each of ends) each.name = `the end at (${say(each.x)}, ${say(each.z)})`
  return { middle, length: Math.max(...u) - Math.min(...u) + cell, width: Math.max(...v) - Math.min(...v) + cell, ends }
}
