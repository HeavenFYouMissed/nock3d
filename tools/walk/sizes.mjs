// sizes.mjs — is everything as big as it should be beside a person? What the check knows by name (a door, a lamp, a
// railing …) and by shape (the steps of a flight, the width of a street) is measured in metres, a person being 1.75, and
// held against the one table of sizes (helpers/sizes.mjs).
//
// A stylised model says `export const walk = { proportions: 'toy' }`: then a person is no measure, and only what does not
// go with the other things in the same model is named. A machine, whose seats are bearings and whose barrels are of guns,
// says `sizes: false`: nothing in it is measured. The names are all this has to go by, so what it says is a guess.
import { PERSON, SIZES } from '../../helpers/sizes.mjs'
import { say } from './judge.mjs'

// What a thing is, by the last word of its name: a "Lamp shelf" is a shelf.
const KINDS = [
  ['great door', /\b(church|chapel|cathedral|castle|barn|garage|hangar|city|town|harbour)\b.*\bdoors?$|\b(gate|gates|portal)$/, /\b(gear|shift)\b/],
  ['door', /\b(door|doorway)s?$/, /\b(glove|cupboard|cabinet|oven)\b/], ['window', /\bwindows?$/],
  ['lamp', /\b(lamp|lamppost|lamp post|street ?light)s?$/, /\b(table|desk|wall|floor|bedside|ceiling|hanging|roof|head|tail|signal|oil)\b/],
  ['railing', /\b(rail|railing|handrail|guardrail|banister|balustrade|parapet)s?$/, /\b(railway|track|train|curtain|towel|crane)\b/],
  ['table', /\btables?$/, /\b(coffee|side|bedside|low)\b/], ['seat', /\b(seat|stool)s?$/, /\b(car|driver|bar)\b/], ['chair', /\bchairs?$/], ['bench', /\bbench(es)?$/],
  ['bollard', /\bbollards?$/], ['barrel', /\b(barrel|cask)s?$/, /\b(gun|cannon)\b/], ['crate', /\bcrates?$/], ['ladder', /\bladders?$/],
  ['car', /\b(car|taxi)s?$/, /\b(train|tram|railway|cable)\b/], ['rowboat', /\b(rowboat|rowing boat|dinghy)s?$/], ['boat', /\b(boat|trawler)s?$|^trawler\b/],
  ['tree', /\b(tree|oak|pine|fir|birch|palm)s?$/, /\b(left|right) palm$/], ['house', /\b(house|cottage)s?$/, /\b(green|dog|bird|boat|light|deck|wheel)\b/]
]
const PIECES = new Set(['barrel', 'crate']) // lie and stand in heaps: every piece for itself
const STREET = /\b(street|road|lane|alley)$/, PATH = /\b(path|footpath|pavement|sidewalk|promenade|boardwalk|walkway)$/
const plain = name => name.toLowerCase().replace(/[\s_-]*\d+$/, '').replace(/,.*$/, '').trim()
const kindOf = name => { const text = plain(name); return KINDS.find(([, yes, no]) => yes.test(text) && !no?.test(text))?.[0] }
const middle = values => { const sorted = [...values].sort((a, b) => a - b); return sorted[Math.floor(sorted.length / 2)] }
const meters = v => `${v < 1 ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10}`

/**
 * `ground` as ground.mjs reads it, `model` as written, `found` as the judge gives it.
 * → { list: [line], problems: [{ kind: 'size', at, text, fix }], spots: { door, stair, lamp } (where a ruler may stand) }
 */
export function measure (ground, model, found, { proportions, sizes = true } = {}) {
  if (sizes === false) return { list: [], problems: [], spots: { door: [], stair: [], lamp: [] }, metre: ground.height / PERSON }
  const { world, names, height: h } = ground
  const toy = proportions === 'toy'
  const things = [...named(ground, found), ...flights(world, found, h), ...ways(found, names), ...drawn(model, h)]
  // In a toy the things measure each other: the metre is the one that most of them agree on.
  const off = things.flatMap(({ kind, size }) => Object.entries(size).filter(([key]) => key !== 'slope').map(([key, v]) => v / SIZES[kind][key][1]))
  const metre = toy && off.length > 2 ? middle(off) * 1 : h / PERSON
  const slack = toy ? 1.5 : 1.03
  const sorts = new Map() // things of one name, one kind and one size are one line
  for (const thing of things) {
    const real = Object.fromEntries(Object.entries(thing.size).map(([key, v]) => [key, key === 'slope' ? v : v / metre]))
    const wrong = Object.entries(real).filter(([key, v]) => { const [least, , most] = SIZES[thing.kind][key]; return key === 'slope' ? !toy && v > most * 1.03 : v < least / slack || v > most * slack })
    const key = [thing.kind, plain(thing.name), ...Object.values(real).map(v => Math.round(Math.log(v || 1) * 8)), wrong.map(([key]) => key)].join('|')
    if (!sorts.has(key)) sorts.set(key, { ...thing, real, wrong, count: 0 })
    sorts.get(key).count++
  }
  const all = [...sorts.values()]
  const word = { tall: 'high', high: 'high', rise: 'high', going: 'deep' }
  // One fault in many places is one problem: the names it has, then how to put it right.
  const faults = new Map()
  for (const thing of all.filter(({ wrong }) => wrong.length)) {
    const key = [thing.kind, ...thing.wrong.map(([key, v]) => `${key} ${key === 'slope' ? Math.round(v / 5) : Math.round(Math.log(v) * 5)}`)].join('|')
    if (!faults.has(key)) faults.set(key, { ...thing, names: [], total: 0 })
    const fault = faults.get(key); fault.names.push(thing.name); fault.total += thing.count
  }
  const problems = [...faults.values()].map(({ kind, wrong, size, at, names, total }) => {
    const shown = names.slice(0, 3), others = total - shown.length, who = others > 0 ? `${shown.join(', ')} and ${others} more` : shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown[0], many = total > 1
    const says = wrong.map(([key, v]) => key === 'slope' ? `climb${many ? '' : 's'} at ${Math.round(v)} degrees (${SIZES.stairs.slope[2]} at most)`
      : `${kind === 'step' ? `ha${many ? 've' : 's'} steps` : many ? 'are' : 'is'} ${meters(v)} m ${word[key] || key} (real: ${meters(SIZES[kind][key][0])} to ${meters(SIZES[kind][key][2])})`)
    const make = wrong.filter(([key]) => key !== 'slope').map(([key]) => `${say(SIZES[kind][key][1] * metre)} ${word[key] || key} instead of ${say(size[key])}`)
    return { kind: 'size', at, worst: Math.max(...wrong.map(([key, v]) => Math.abs(Math.log(v / SIZES[kind][key][1])))), text: `${who}${at ? `, at (${[at.x, at.y, at.z].map(say).join(', ')}),` : ''} ${says.join(' and ')}`,
      fix: kind === 'step' || kind === 'stairs' ? `stairs({ person: ${say(h)}, from, to, … }) of nock3d/ways makes real steps and says how much room they need${make.length ? `: ${make.join(', ')}` : ''}` : `make ${many ? 'them' : 'it'} ${make.join(' and ')}` }
  }).sort((a, b) => b.worst - a.worst)
  // Everything too big by the same share: it is the person who is wrong.
  const share = toy ? 1 : middle(off) / metre
  if (off.length > 5 && (share > 1.4 || share < 0.7) && off.filter(v => Math.abs(Math.log(v / metre / share)) < 0.25).length > off.length * 0.6) {
    problems.unshift({
      kind: 'size', at: null, text: `nearly everything is ${say(share)} times its real size beside a person ${say(h)} tall`,
      fix: `perhaps a person is ${say(h * share)} tall here: say so in walk.person, and leave the parts alone`
    })
  }
  const spots = {}
  for (const [key, kind] of [['door', 'door'], ['stair', 'step'], ['lamp', 'lamp']]) spots[key] = things.filter(thing => thing.kind === kind && thing.at)
  // What was measured, a line for each kind: how many, and from the smallest to the biggest.
  const list = [...new Set(all.map(({ kind }) => kind))].map(kind => {
    const some = all.filter(thing => thing.kind === kind), keys = [...new Set(some.flatMap(({ real }) => Object.keys(real)))]
    const told = keys.map(key => {
      const values = some.map(({ real }) => real[key]).filter(Number.isFinite)
      const [a, b] = [Math.min(...values), Math.max(...values)].map(v => key === 'slope' ? Math.round(v) : meters(v))
      return `${a === b ? a : `${a}-${b}`} ${{ slope: 'degrees', rise: 'high', going: 'deep', tall: 'high' }[key] || key}`
    })
    return `${kind} ${told.join(' x ')} (${some.reduce((sum, { count }) => sum + count, 0)})`
  })
  return { list, problems, spots, metre }
}

/** Things known by name, each copy for itself. */
function named ({ world, names, height: h }, { floors, isWay }) {
  const trails = names.map(name => name.split(' / '))
  const wanted = new Map() // name → { kind, parts }
  trails.forEach(([finish, ...trail], part) => {
    if (finish === 'atmosphere' || finish === 'glow' && trail.length < 2) return
    for (const name of new Set(trail)) { const kind = kindOf(name); if (kind) (wanted.get(name) || wanted.set(name, { kind, parts: new Set() }).get(name)).parts.add(part) }
  })
  const of = new Map() // part → the things it belongs to
  for (const thing of wanted.values()) { thing.pieces = new Map(); for (const part of thing.parts) (of.get(part) || of.set(part, []).get(part)).push(thing) }
  if (!of.size) return []
  // Triangles that share a corner are one piece.
  const parent = new Map()
  const root = key => { let k = key; while (parent.get(k) !== k) { parent.set(k, parent.get(parent.get(k))); k = parent.get(k) } return k }
  const grain = 1 / (h * 0.002)
  const corner = (t, part) => `${part}:${Math.round(world.tri[t] * grain)},${Math.round(world.tri[t + 1] * grain)},${Math.round(world.tri[t + 2] * grain)}`
  const used = []
  for (let i = 0; i < world.parts.length; i++) {
    const part = world.parts[i]
    if (!of.has(part)) continue
    const keys = [0, 3, 6].map(k => corner(i * 9 + k, part))
    for (const key of keys) if (!parent.has(key)) parent.set(key, key)
    const first = root(keys[0])
    for (const key of keys.slice(1)) parent.set(root(key), first)
    used.push([i, part, keys[0]])
  }
  for (const [i, part, key] of used) for (const thing of of.get(part)) {
    const id = root(key), piece = thing.pieces.get(id) || thing.pieces.set(id, { box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], points: [] }).get(id)
    for (let k = 0; k < 9; k += 3) { const p = [0, 1, 2].map(n => world.tri[i * 9 + k + n]); p.forEach((v, n) => { if (v < piece.box[n]) piece.box[n] = v; if (v > piece.box[n + 3]) piece.box[n + 3] = v }); piece.points.push(p) }
  }
  const out = []
  for (const [name, { kind, pieces }] of wanted) {
    let copies = [...pieces.values()]
    if (kind === 'railing') { const high = above(copies.flatMap(copy => copy.points), name, trails, floors, isWay, h); if (high) out.push({ kind, name, size: { high: high.high }, at: high.at }); continue }
    if (!PIECES.has(kind)) copies = joined(copies, h * (kind === 'window' ? 0.012 : 0.03)) // the shutters of two windows nearly meet
    for (const { box, points } of copies) {
      const tall = box[4] - box[1], [long, wide] = lying(points), at = { x: (box[0] + box[3]) / 2, y: box[1], z: (box[2] + box[5]) / 2 }
      if (kind === 'barrel' && Math.min(tall, wide) < h * 0.05) continue // a hoop or a lid
      const size = PIECES.has(kind) ? { [kind === 'crate' ? 'wide' : 'tall']: Math.max(tall, long) }
        : { door: { wide: long, tall }, 'great door': { wide: long, tall }, window: { wide: long, tall }, ladder: { wide: long }, bench: { tall, wide: long }, seat: { high: tall }, car: { long, tall }, rowboat: { long }, boat: { long } }[kind] || { tall }
      out.push({ kind, name, size, at, wide: long })
    }
  }
  return out
}

/** Pieces that touch are one thing: a post, its foot and its light. Touching is felt along the way the biggest lies. */
function joined (pieces, gap) {
  const turn = lying(pieces.reduce((a, b) => b.points.length > a.points.length ? b : a).points)[2], c = Math.cos(turn), s = Math.sin(turn)
  for (const piece of pieces) {
    piece.along = [Infinity, piece.box[1], Infinity, -Infinity, piece.box[4], -Infinity]
    for (const [x, , z] of piece.points) [x * c + z * s, , z * c - x * s].forEach((v, k) => { piece.along[k] = Math.min(piece.along[k], v); piece.along[k + 3] = Math.max(piece.along[k + 3], v) })
  }
  const left = [...pieces], out = []
  while (left.length) {
    const one = left.pop()
    for (let n = left.length - 1; n >= 0; n--) if ([0, 1, 2].every(k => left[n].along[k] <= one.along[k + 3] + gap && left[n].along[k + 3] >= one.along[k] - gap)) {
      const [other] = left.splice(n, 1)
      for (const key of ['box', 'along']) one[key] = one[key].map((v, k) => k < 3 ? Math.min(v, other[key][k]) : Math.max(v, other[key][k]))
      for (const point of other.points) one.points.push(point)
      n = left.length
    }
    out.push(one)
  }
  return out
}

/** How long and how wide a thing is seen from above, and which way it is turned. */
function lying (points) {
  let best = [Infinity, 0, 0, 0]
  const some = points.length > 600 ? points.filter((_, n) => n % Math.ceil(points.length / 600) === 0) : points
  for (let n = 0; n < 45; n++) {
    const c = Math.cos(n * Math.PI / 90), s = Math.sin(n * Math.PI / 90)
    let [a, b, d, e] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const [x, , z] of some) { const u = x * c + z * s, v = z * c - x * s; if (u < a) a = u; if (u > b) b = u; if (v < d) d = v; if (v > e) e = v }
    if ((b - a) * (e - d) < best[0]) best = [(b - a) * (e - d), Math.max(b - a, e - d), Math.min(b - a, e - d), n * Math.PI / 90]
  }
  return best.slice(1)
}

/** How far a railing's top is above the floor beside it, in the middle of all the places along it. */
function above (points, name, trails, floors, isWay, h) {
  const tops = new Map()
  for (const p of points) { const key = `${Math.round(p[0] / h * 2)},${Math.round(p[2] / h * 2)}`; if (!(tops.get(key)?.[1] >= p[1])) tops.set(key, p) }
  const highs = []
  for (const [x, y, z] of tops.values()) {
    const beside = []
    for (let i = floors.index(x) - 2; i <= floors.index(x) + 2; i++) for (let k = floors.index(z) - 2; k <= floors.index(z) + 2; k++) for (const place of floors.at(i, k)) if (place.y < y - h * 0.1 && place.y > y - h * 3 && isWay(place.part) && !trails[place.part].includes(name)) beside.push({ y: place.y, far: Math.hypot(place.x - x, place.z - z) })
    if (!beside.length) continue
    const near = Math.min(...beside.map(p => p.far)), floor = Math.max(...beside.filter(p => p.far < near + floors.cell).map(p => p.y))
    if (/\bstairs?\b/i.test(name) && y - floor > h * 0.95) continue // round a landing too narrow to be felt: that is the floor below
    highs.push({ high: y - floor, at: { x, y, z } })
  }
  return highs.length ? highs.sort((a, b) => a.high - b.high)[highs.length >> 1] : null
}

/** The steps of each flight, felt by a fine line of looks down its middle. */
function flights (world, { links }, h) {
  return links.filter(link => link.stairs).flatMap(link => {
    const low = link.ends.reduce((a, b) => b.y < a.y ? b : a), top = link.ends.find(end => end !== low), tick = h * 0.006
    const [ux, uz] = low.out.map(v => -v), treads = []
    let y = low.y
    for (let d = 0; d < link.length; d += tick) {
      const hit = world.ray(low.x + ux * d, y + h * 0.75, low.z + uz * d, 0, -1, 0, h * 1.6)
      if (!hit || hit.normalY < 0.99) continue
      y += h * 0.75 - hit.distance
      if (treads.length && Math.abs(treads.at(-1).y - y) < h * 0.004) treads.at(-1).long += tick; else treads.push({ y, long: tick })
    }
    const steps = treads.filter(tread => tread.long > h * 0.03)
    if (steps.length < 3) return []
    const rise = middle(steps.slice(1).map((tread, n) => Math.abs(tread.y - steps[n].y))), going = middle(steps.slice(steps.length > 3 ? 1 : 0, -1).map(tread => tread.long))
    const wide = lying([...link.parts].flatMap(part => corners(world, part)))[1]
    const at = { x: low.x, y: low.y, z: low.z, out: low.out }
    return [{ kind: 'step', name: link.title, size: { rise, going }, at }, { kind: 'stairs', name: link.title, size: { wide, slope: Math.atan2(top.y - low.y, link.length) > 0 ? Math.atan2(rise, going) * 180 / Math.PI : 0 }, at }]
  })
}
function corners (world, part) {
  const out = []
  for (let i = 0; i < world.parts.length; i++) if (world.parts[i] === part) for (let k = 0; k < 9; k += 3) out.push([0, 1, 2].map(n => world.tri[i * 9 + k + n]))
  return out
}

/** How wide the streets are: how often a layer can be peeled off all round before the middle goes. */
function ways ({ floors, isWay }, names) {
  const streets = new Map()
  for (const place of floors.all) {
    if (!isWay(place.part)) continue
    const name = names[place.part].split(' / ').slice(1).find(name => STREET.test(plain(name)) || PATH.test(plain(name)))
    if (name) (streets.get(name) || streets.set(name, []).get(name)).push(place)
  }
  return [...streets].flatMap(([name, places]) => {
    const left = new Map(places.map(place => [`${place.i},${place.k}`, place])), layers = []
    while (left.size) { const rim = [...left].filter(([, { i, k }]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !left.has(`${i + a},${k + b}`))); if (!rim.length) break; layers.push(rim.length); for (const [key] of rim) left.delete(key) }
    // The layer where half of the first is gone is the middle of the street, not of a square it opens on.
    const deep = layers.findIndex(count => count < layers[0] * 0.5), at = places[places.length >> 1]
    return places.length < 12 ? [] : [{ kind: STREET.test(plain(name)) ? 'street' : 'path', name, size: { wide: Math.max(1, (deep < 0 ? layers.length : deep) * 2) * floors.cell }, at: { x: at.x, y: at.y, z: at.z } }]
  })
}

/** What only the model itself says: the people in it, and how long the stones and tiles of its patterns are. */
function drawn (model, h) {
  const out = []
  const walk = (list, times, above) => {
    for (const node of list || []) {
      const scale = times * (typeof node.scale === 'number' ? node.scale : 1), name = node.name && !/^(item|part)?\s*\d+$/i.test(node.name) ? node.name : above
      if (node.kit === 'person') out.push({ kind: 'person', name: 'people', size: { tall: scale } })
      const { kind, size } = typeof node.pattern === 'object' && node.pattern || {}
      if (/^(brick|bricks|brickwork|masonry)$/.test(kind) && size > 0) {
        const text = `${name} ${node.shape}`.toLowerCase(), what = /street|road|lane|path|pav|yard|square|floor/.test(text) ? 'slab' : /roof|tile|slate/.test(text) ? 'tile' : 'stone'
        out.push({ kind: what, name: `${{ slab: 'paving', tile: 'roof tiles', stone: 'stones' }[what]} of ${name || 'the walls'}`, size: { long: size * scale } })
      }
      walk(node.group || node.parts, scale, name)
    }
  }
  walk(model.parts, 1, ''); walk(model.objects, 1, '')
  return out
}
