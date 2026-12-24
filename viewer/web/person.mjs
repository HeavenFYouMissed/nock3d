// How tall a person is in a model, and how far they have to go: from what the model says, from what stands in it, or
// from the room there is. All of it in the model's own units.
export const TALL = 1.75 // metres
const UNITS = {
  m: 1, metre: 1, metres: 1, meter: 1, meters: 1, cm: 0.01, centimetre: 0.01, centimetres: 0.01, centimeter: 0.01, centimeters: 0.01,
  mm: 0.001, millimetre: 0.001, millimetres: 0.001, millimeter: 0.001, millimeters: 0.001, km: 1000, ft: 0.3048, foot: 0.3048, feet: 0.3048,
  in: 0.0254, inch: 0.0254, inches: 0.0254
}
const PEOPLE = /\b(person|people|man|woman|child|villager|fisherman|fisher|sailor|pedestrian|passenger|figure of a)\b/i
const DOORS = /\bdoor\b/i
/** Things most people know the size of: the word, how long they are in metres, and whether that is their height. */
const KNOWN = [
  [/\b(house|cottage|shop|cabin|hut)$/i, 7, 'high'],
  [/\b(battle tank|tank destroyer|armou?red vehicle)$/i, 9.5],
  [/\b(locomotive|steam engine|railway carriage)$/i, 13],
  [/\b(lorry|truck|bus|coach)$/i, 9],
  [/\b(car|taxi|van|jeep)$/i, 4.5],
  [/\b(bicycle|bike|motorbike|motorcycle)$/i, 1.9],
  [/\b(rowing boat|dinghy)$/i, 4],
  [/\b(street lamp|lamp post|lamppost)$/i, 4.5, 'high'],
  [/\btree$/i, 7, 'high'],
  [/\bchair$/i, 0.95, 'high'],
  [/\bbench$/i, 1.6]
]
const middle = list => list.sort((a, b) => a - b)[Math.floor((list.length - 1) / 2)]

/** The widest way across most of the detail: a beam of light or a far moon does not count. */
export function widest ({ triangles, of }) {
  const some = Math.min(of.length, 20_000)
  if (!some) return 1
  return Math.max(...[0, 2].map(k => {
    const places = Float32Array.from({ length: some }, (_, n) => triangles[Math.floor(n * of.length / some) * 9 + k]).sort()
    return places[Math.floor((some - 1) * 0.98)] - places[Math.floor((some - 1) * 0.02)]
  })) || 1
}

/**
 * { triangles, of, names } as scene.triangles() gives them, `said` what the model says itself ({ person } or { unit }).
 * → { height, from: 'said' | 'unit' | 'person' | 'door' | 'thing' | 'room' }
 */
export function personHeight (found, said) {
  const room = widest(found)
  if (Number(said?.person) > 0) return { height: Number(said.person), from: 'said' }
  const unit = UNITS[String(said?.unit ?? '').toLowerCase()]
  // Built round somebody who stands there already (start.mjs): in metres unless it says or looks otherwise.
  if (said?.begun && (unit || (room > 0.05 && room < 80))) return { height: TALL / (unit || 1), from: 'unit' }
  // A watch written in millimetres is true to size too, but nobody of 1,750 fits in it: there they are made small.
  if (unit && TALL / unit < room / 2) return { height: TALL / unit, from: 'unit' }
  if (!unit) {
    const heights = (test, most) => boxes(found, test).filter(box => box.high > box.wide * 1.4).map(box => box.high).filter(h => h < room * most)
    const people = heights(PEOPLE, 0.5)
    if (people.length) return { height: middle(people), from: 'person' }
    const doors = heights(DOORS, 0.5)
    if (doors.length) return { height: middle(doors) * 0.85, from: 'door' }
    for (const [test, metres, way] of KNOWN) {
      const sizes = boxes(found, test).map(box => way ? box.high : Math.max(box.wide, box.high)).filter(size => size > 0)
      if (sizes.length) return { height: Math.min(middle(sizes) * TALL / metres, room / 3), from: 'thing' }
    }
  }
  return { height: room / 14, from: 'room' } // small enough to walk about in it, never down at the floor
}

/** The box of each thing whose name says what it is: { high, wide }. */
function boxes ({ triangles, of, names }, test) {
  const called = names.map(name => name.split(' / ').find(each => test.test(each)))
  const found = new Map()
  if (!called.some(Boolean)) return []
  for (let i = 0; i < of.length; i++) {
    const name = called[of[i]]
    if (!name) continue
    let box = found.get(name)
    if (!box) found.set(name, box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity])
    for (let k = 0; k < 9; k++) { const v = triangles[i * 9 + k], n = k % 3; if (v < box[n]) box[n] = v; if (v > box[n + 3]) box[n + 3] = v }
  }
  return [...found.values()].map(b => ({ high: b[4] - b[1], wide: Math.hypot(b[3] - b[0], b[5] - b[2]) }))
}

/**
 * Units a second at an easy walk: across what there is in about 7 seconds, and never slower than a brisk person.
 * `scale`: how much bigger or smaller than a person they have been made; a small one takes longer, not forever.
 */
export const walkingPace = ({ room, person, scale = 1 }) => Math.max(room / 7, person * 1.2) * Math.sqrt(scale)

/** Names of the parts that stream past (stones on a road under a moving thing): nobody trips over those. */
export function passing (model) {
  const names = new Set()
  const look = list => {
    for (const node of Array.isArray(list) ? list : []) {
      if (!node || typeof node !== 'object') continue
      if ([node.move].flat().some(move => move?.type === 'flow' && !move.closed) && node.name) names.add(node.name)
      look(node.group || node.parts)
    }
  }
  look(model?.parts); look(model?.objects)
  return names
}
