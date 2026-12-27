// circuit.mjs — a circuit on the bench, placed by pin and checked like one. Pure: no three.js, no DOM.
//
// The model names parts (hardware.mjs) and says where each goes by pin, never by coordinates: an LED `into` "e10", a
// resistor `into` ["a11", "bottom-"], a wire `from` "ESP32:IO4" `to` "a10". This file
//   - places every part of one scene in one frame (1 = 1 cm): the breadboard in the middle, the board on its left, a
//     servo, a motor and a battery in their own spots, so a part never moves when another is added;
//   - routes each jumper as a soft arch from pin to pin, high enough to clear what stands between;
//   - joins pins, rows and wires into nets and checks the circuit the way a teacher would (an LED with no resistor,
//     5 V on a 3.3 V pin, power joined to ground, a motor on a GPIO pin, too much current), each finding a short
//     sentence on the part to blame, for the scene report, and never a silent change;
//   - works out the beat each output starts working (the LED lights, the motor turns, a reading shows) and the
//     current's way along the wires, and
//   - expands each part into plain parts (normalizeFigure calls expandHardware on every read, like a kit): a part comes
//     down into its holes on its beat, a wire's ends seat one after the other.
// Every generated id comes from the part's own id and role, and nothing depends on when the figure is read, so an
// edit re-pops only what it changed.
import * as z from 'zod'
import {
  BOARDS, BOARD_KINDS, BREADBOARD, HARDWARE_KINDS, JUMPER, LED_COLORS, LED_MA, P, PARTS, WIRE_COLORS,
  boardPins, buildBoard, buildBreadboard, framePoint, holeLocal, holeName, ledColor, maker, ohmsText, railIndexNear,
  readHole, readKind, readOhms, stripOf
} from './hardware.mjs'
import { BOARD_PINS } from './pins.mjs'

const r3 = value => Math.round(value * 1e3) / 1e3 // a thousandth of a cm is plenty
const v3r = p => p.map(r3)
const slug = text => String(text).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
const norm = text => String(text ?? '').trim().toLowerCase().replace(/[\s_]+/g, '')
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const words = (text, n = 160) => String(text).replace(/\s+/g, ' ').trim().slice(0, n)

/** The fields a part of the bench adds to a figure node (schema.mjs spreads them into nodeSchema). */
export const hardwareFields = {
  part: z.string().trim().min(1).max(40).optional(),
  into: z.union([z.string().trim().min(1).max(40), z.array(z.string().trim().min(1).max(40)).min(1).max(6)]).optional(),
  from: z.string().trim().min(1).max(60).optional(),
  to: z.string().trim().min(1).max(60).optional(),
  ohms: z.union([z.number().positive().max(1e9), z.string().trim().min(1).max(16)]).optional(),
  volts: z.number().min(0).max(24).optional(),
  reading: z.string().trim().min(1).max(24).optional(),
  bench: z.tuple([z.number().finite().min(-100).max(100), z.number().finite().min(-100).max(100)]).optional()
}

/** Whether a list (or a group in it) holds a part of the bench. */
export const hasHardware = list => Array.isArray(list) && list.some(node => (node.part !== undefined && node.shape === undefined) || (node.group && hasHardware(node.group)))
const isHardware = node => node && node.part !== undefined && node.shape === undefined

/** The words the model is taught (schema.mjs VOCABULARY.hardware). */
export const HARDWARE_VOCABULARY = Object.freeze({
  about: 'an electronics bench, placed by pin: { "part": "<kind>", "name", … }. 1 unit = 1 cm; the breadboard sits in the middle, the board on its left, a servo, a motor and a battery in their own spots. Never give a bench part at; say where it plugs in',
  kinds: Object.fromEntries([...BOARD_KINDS.map(kind => [kind, BOARDS[kind].about]), ['breadboard', 'a half breadboard: rows 1–30, columns a–e (near) and f–j (far) with a channel between; a–e of one row are joined, f–j too; rails top+ top- bottom- bottom+ run the length'], ...Object.entries(PARTS).map(([kind, part]) => [kind, part.about])]),
  into: 'a part with legs goes into breadboard holes: "e10" (its first leg there, the others in the next rows), or one hole per leg: ["a11", "bottom-"]. A rail without a number takes the nearest free hole. Each hole holds one leg',
  wire: '{ "part": "wire", "name", "from": "<pin>", "to": "<pin>", "color" }: a pin is a hole ("a10", "top+"), a board\'s pin by its printed name ("ESP32:IO4", "uno:13", "pi:GP17", "pico:GP15", "esp32:GND", "esp32:3V3"), or a part\'s leg ("LED:anode", "resistor:2", "servo:signal"; the wire goes into that leg\'s row). Red for power and black for ground by default',
  usb: '{ "part": "usb", "into": "<board>" }: the board\'s USB cable; the board runs once it is in, so bring it last, when everything is wired',
  check: 'the engine checks the circuit and names the part in the scene report: an LED with no resistor, an LED in backwards, both legs in one row, 5 V on a 3.3 V pin, power joined to ground, a motor or servo on a GPIO pin, more current than a pin or an LED takes. Fix it in the next line, or say why it is shown',
  works: 'when a loop is complete (and the board powered) the engine shows it working: the LED lights, a button is pressed when the board reads one, the motor turns, the servo swings, the buzzer sounds, a sensor shows its reading (reading: "23 °C"), and current runs along the wires as moving dots'
})

// ——— where things stand ——————————————————————————————————————————————————————————————————————————————————————————
// The breadboard in the middle; the board on its left, 1 cm from it (a second board further left); the bench parts in
// their spots on the right and behind, a second one of a kind beside the first.
function benchFrames (items) {
  const count = {}
  let left = -(BREADBOARD.length / 2 + 1.0)
  for (const item of items) {
    const n = (count[item.kind] = (count[item.kind] || 0) + 1) - 1
    let at
    if (item.kind === 'breadboard') at = [0, 0, n * (BREADBOARD.width + 4 * P + 1.5)]
    else if (BOARDS[item.kind]) {
      const w = BOARDS[item.kind].size[0]
      at = [left - w / 2, 0, 0]
      left -= w + 1.5
    } else if (PARTS[item.kind]?.place === 'bench') {
      const slot = PARTS[item.kind].bench.slot
      const step = item.kind === 'battery' ? [-(PARTS.battery.bench.size[0] + 1), 0, 0] : [PARTS[item.kind].bench.size[0] + 1, 0, 0]
      at = [slot[0] + step[0] * n, 0, slot[2] + step[2] * n]
    } else continue
    if (item.node.bench) at = [item.node.bench[0], 0, item.node.bench[1]]
    item.frame = { at: v3r(at), yaw: 0 }
  }
}

// ——— a rough box for each thing, for routing wires over them ——————————————————————————————————————————————————
const HEIGHTS = { led: 1.5, resistor: 0.55, button: 0.75, pot: 0.85, buzzer: 1.25, 'temperature-sensor': 2.45, 'distance-sensor': 2.5, 'motion-sensor': 2.3 }
const REACH = { led: [0.32, 0.32], resistor: [0.15, 0.15], button: [0.38, 0.38], pot: [0.5, 0.75], buzzer: [0.62, 0.62], 'temperature-sensor': [0.75, 0.35], 'distance-sensor': [2.3, 1.4], 'motion-sensor': [1.65, 1.25] }
const TALL = { esp32: 0.35, uno: 1.1, pi: 1.6, pico: 0.3 }
function boxOf (item) {
  if (BOARDS[item.kind]) {
    const look = BOARDS[item.kind]
    const [x, , z] = item.frame.at
    return { min: [x - look.size[0] / 2, 0, z - look.size[2] / 2], max: [x + look.size[0] / 2, look.rest + look.size[1] + TALL[item.kind], z + look.size[2] / 2] }
  }
  if (item.kind === 'breadboard') {
    const [x, , z] = item.frame.at
    return { min: [x - BREADBOARD.length / 2, 0, z - BREADBOARD.width / 2], max: [x + BREADBOARD.length / 2, BREADBOARD.height, z + BREADBOARD.width / 2] }
  }
  if (item.seats) {
    const xs = item.seats.map(s => s[0])
    const zs = item.seats.map(s => s[2])
    const [rx, rz] = REACH[item.kind] || [0.3, 0.3]
    const y = item.seats[0][1]
    return { min: [Math.min(...xs) - rx, y, Math.min(...zs) - rz], max: [Math.max(...xs) + rx, y + (HEIGHTS[item.kind] || 1), Math.max(...zs) + rz] }
  }
  if (item.frame && PARTS[item.kind]?.bench) {
    const [w, h, d] = PARTS[item.kind].bench.size
    const [x, , z] = item.frame.at
    return { min: [x - w / 2, 0, z - d / 2], max: [x + w / 2, h, z + d / 2] }
  }
  return null
}
const inBox = (p, box, pad = 0) => p[0] > box.min[0] - pad && p[0] < box.max[0] + pad && p[1] > box.min[1] - pad && p[1] < box.max[1] + pad && p[2] > box.min[2] - pad && p[2] < box.max[2] + pad
const overXZ = (p, box) => p[0] >= box.min[0] && p[0] <= box.max[0] && p[2] >= box.min[2] && p[2] <= box.max[2]

// ——— the circuit, resolved ———————————————————————————————————————————————————————————————————————————————————————
const TITLES = Object.fromEntries([...BOARD_KINDS.map(kind => [kind, BOARDS[kind].title]), ['breadboard', 'breadboard'], ...Object.entries(PARTS).map(([kind, part]) => [kind, part.title])])

/**
 * Places every bench part of one list (in written order, each with its id and name) and resolves every wire's two
 * ends. Returns { items, problem } (problem: one plain sentence, or null). An item: { node, kind, id, name, beat,
 * order, frame?, seats?, pins: Map(name → end), ends? (a wire's two), box? }. An end: { point (the top of the pin or
 * hole), sink (how far a plug goes down over it), key (its node in the net), label?, item, pin }.
 */
export function resolveCircuit (nodes) {
  const items = []
  for (const [order, node] of nodes.entries()) {
    const kind = readKind(node.part)
    if (!kind) return { items, problem: `figure: "${node.name || node.part}": part "${node.part}" is not on the bench; use one of: ${HARDWARE_KINDS.join(', ')}` }
    items.push({ node, kind, id: node.id, name: node.name || TITLES[kind], beat: node.appear ?? 0, order, pins: new Map() })
  }
  const fail = text => ({ items, problem: `figure: ${words(text, 300)}` })
  benchFrames(items)
  const breadboards = items.filter(item => item.kind === 'breadboard')
  const byTime = list => [...list].sort((a, b) => a.beat - b.beat || a.order - b.order)

  // Boards and bench parts: their pins where they stand.
  for (const item of items) {
    if (BOARDS[item.kind]) {
      const look = BOARDS[item.kind]
      const sink = header => header.pin === 'male' ? 0.6 : header.pin === 'socket' ? 0 : 0.1
      item.boardPins = boardPins(item.kind).map((pin, index) => ({ ...pin, index, point: framePoint(pin.local, item.frame), key: `p:${item.id}:${index}`, sink: sink(look.headers.find(h => h.name === pin.header)) }))
    } else if (PARTS[item.kind]?.place === 'bench') {
      PARTS[item.kind].pins.forEach((pin, k) => item.pins.set(pin, { point: framePoint(PARTS[item.kind].pinsLocal[k], item.frame), sink: item.kind === 'servo' ? 0 : 0.25, key: `c:${item.id}:${pin}`, item, pin }))
    }
  }
  const findItem = text => {
    const t = norm(text)
    const s = slug(text)
    const named = items.find(it => norm(it.id) === t || norm(it.name) === t || slug(it.name) === s || it.id === s)
    if (named) return named
    const kind = readKind(text)
    return kind ? items.find(it => it.kind === kind) || null : null
  }
  const boardOf = text => {
    const board = text ? findItem(text) : items.find(it => BOARDS[it.kind])
    return board && BOARDS[board.kind] ? board : null
  }

  // Holes: who has each one. A part's legs keep theirs; a wire end goes to a free hole of the row it names.
  const taken = new Map() // `${bb.id}:${holeName}` → { item, pin }
  const holeKey = (bb, hole) => `${bb.id}:${holeName(hole)}`
  const holePoint = (bb, hole) => { const { x, z } = holeLocal(hole); return framePoint([x, BREADBOARD.height, z], bb.frame) }
  const railFill = (hole, nearX) => hole.rail && !hole.index ? { ...hole, index: railIndexNear(nearX) } : hole
  const readRef = text => {
    // "e10", "top+", "bottom-:12" on the only breadboard, or "<breadboard>:e10".
    const hole = readHole(text)
    if (hole) return breadboards.length ? { bb: breadboards[0], hole } : null
    const split = String(text).indexOf(':')
    if (split < 0) return null
    const owner = findItem(String(text).slice(0, split))
    const rest = String(text).slice(split + 1).trim()
    if (owner?.kind === 'breadboard') { const h = readHole(rest); return h ? { bb: owner, hole: h } : { problem: `"${rest}" is not a hole on ${owner.name}; holes are a1 to j30, or top+, top-, bottom+, bottom-` } }
    return owner ? { owner, pin: rest } : { problem: `nothing on the bench is called "${String(text).slice(0, split)}"` }
  }

  // Parts with legs, in the order they come.
  for (const item of byTime(items.filter(it => PARTS[it.kind]?.place === 'holes'))) {
    const spec = PARTS[item.kind]
    const into = item.node.into
    if (into === undefined) return fail(`the ${item.name} needs into: the hole for its first leg, e.g. "into": "e10"`)
    const firstRef = readRef(Array.isArray(into) ? into[0] : into)
    if (!firstRef || firstRef.problem || !firstRef.hole) return fail(`the ${item.name}'s into "${Array.isArray(into) ? into[0] : into}" is not a breadboard hole; holes are a1 to j30, or top+, top-, bottom+, bottom-${breadboards.length ? '' : ' (and there is no breadboard yet)'}`)
    const bb = firstRef.bb
    let holes
    if (spec.straddle) {
      const row = firstRef.hole.row
      if (!row) return fail(`the ${item.name} goes across the middle channel: into a row's e hole, e.g. "e10"`)
      if (row + 2 > BREADBOARD.rows) return fail(`the ${item.name} needs rows ${row} and ${row + 2}; the breadboard ends at row ${BREADBOARD.rows}`)
      holes = [{ column: 'e', row }, { column: 'f', row }, { column: 'e', row: row + 2 }, { column: 'f', row: row + 2 }]
    } else if (Array.isArray(into) && into.length > 1) {
      if (into.length !== spec.pins.length) return fail(`the ${item.name} has ${spec.pins.length} legs (${spec.pins.join(', ')}); into gives one hole for each`)
      holes = []
      for (const [k, text] of into.entries()) {
        const ref = readRef(text)
        if (!ref?.hole || ref.bb !== bb) return fail(`the ${item.name}'s into "${text}" is not a hole on the same breadboard`)
        holes.push(railFill(ref.hole, k ? holeLocal(holes[k - 1]).x : holeLocal(railFill(ref.hole, 0)).x))
      }
    } else {
      const first = railFill(firstRef.hole, 0)
      holes = []
      for (const [dr, dc] of spec.footprint) {
        if (first.rail) {
          const index = first.index + dr
          if (index > BREADBOARD.railHoles) return fail(`the ${item.name}'s legs run past the end of the ${first.rail} rail`)
          holes.push({ rail: first.rail, index })
        } else {
          const row = first.row + dr
          const column = BREADBOARD.columns[BREADBOARD.columns.indexOf(first.column) + dc]
          if (row > BREADBOARD.rows || !column) return fail(`the ${item.name}'s legs run past row ${BREADBOARD.rows}; start it nearer the middle`)
          holes.push({ column, row })
        }
      }
    }
    for (const [k, hole] of holes.entries()) {
      const owner = taken.get(holeKey(bb, hole))
      if (owner) return fail(`the ${item.name}'s ${spec.pins[k]} would go into ${holeName(hole)}, where the ${owner.item.name}'s ${owner.pin} already is; each hole holds one leg`)
    }
    if (new Set(holes.map(h => holeName(h))).size !== holes.length) return fail(`the ${item.name} has two legs in one hole`)
    item.bb = bb
    item.holes = holes
    item.seats = holes.map(hole => holePoint(bb, hole))
    holes.forEach((hole, k) => {
      taken.set(holeKey(bb, hole), { item, pin: spec.pins[k] })
      item.pins.set(spec.pins[k], { point: item.seats[k], sink: 0, key: `s:${bb.id}:${stripOf(hole)}`, hole, bb, item, pin: spec.pins[k] })
    })
  }

  // USB cables: into a board's jack.
  for (const item of items.filter(it => it.kind === 'usb')) {
    const board = boardOf(item.node.into)
    if (!board) return fail(item.node.into ? `the ${item.name} goes into a board; "${item.node.into}" is not one` : `the ${item.name} needs a board to go into`)
    const usb = BOARDS[board.kind].usb
    item.board = board
    item.port = { at: framePoint(usb.at, board.frame), toward: usb.toward }
  }

  // Wires, in the order they come: the fixed end first, then the free one near it.
  const usedPins = new Set()
  const wireIndex = new Map(items.filter(it => it.kind === 'wire').map((it, k) => [it, k]))
  for (const item of byTime(items.filter(it => it.kind === 'wire'))) {
    const { from, to } = item.node
    if (!from || !to) return fail(`the ${item.name} needs from and to: two pins, e.g. "from": "ESP32:IO4", "to": "a10"`)
    const refs = []
    for (const text of [from, to]) {
      const ref = readRef(text)
      if (!ref) return fail(`the ${item.name}'s ${text === from ? 'from' : 'to'} "${text}" is not a hole or a pin; write a hole ("a10", "top+") or "<part>:<pin>" ("ESP32:IO4", "LED:anode")`)
      if (ref.problem) return fail(`the ${item.name}: ${ref.problem}`)
      refs.push(ref)
    }
    const fixed = ref => ref.owner && (BOARDS[ref.owner.kind] || PARTS[ref.owner.kind]?.place === 'bench') ? 0 : ref.hole && (ref.hole.index || ref.hole.row) ? 1 : 2
    const order = fixed(refs[0]) <= fixed(refs[1]) ? [0, 1] : [1, 0]
    const ends = [null, null]
    for (const k of order) {
      const other = ends[1 - k]
      const end = endFor(item, refs[k], other?.point || null)
      if (end.problem) return fail(`the ${item.name}'s ${k ? 'to' : 'from'}: ${end.problem}`)
      ends[k] = end
    }
    item.ends = ends
    item.wireIndex = wireIndex.get(item)
  }
  return { items, problem: null }

  // One end of a wire: a board's pin, a bench part's pin, a hole, or a free hole in the row of a part's leg.
  function endFor (wire, ref, near) {
    if (ref.owner && BOARDS[ref.owner.kind]) {
      const board = ref.owner
      const pins = boardPinsNamed(board, ref.pin)
      if (!pins.length) return { problem: `the ${board.name} has no pin "${ref.pin}"; its pins: ${[...new Set(board.boardPins.map(p => p.name))].join(', ')}` }
      const free = pins.filter(p => !usedPins.has(p.key))
      const choice = (free.length ? free : pins).reduce((best, p) => !best || (near && dist2(p.point, near) < dist2(best.point, near)) ? p : best, null)
      usedPins.add(choice.key)
      return { point: choice.point, sink: choice.sink, key: choice.key, item: board, pin: choice.name, boardPin: choice, label: choice.name }
    }
    if (ref.owner && PARTS[ref.owner.kind]?.place === 'bench') {
      const pin = partPin(ref.owner, ref.pin)
      if (!pin) return { problem: `the ${ref.owner.name} has no pin "${ref.pin}"; its pins: ${PARTS[ref.owner.kind].pins.join(', ')}` }
      return { ...ref.owner.pins.get(pin) }
    }
    if (ref.owner) {
      const owner = ref.owner
      if (!PARTS[owner.kind] || PARTS[owner.kind].place !== 'holes') return { problem: `a wire cannot go to the ${owner.name} itself; name one of its pins` }
      const pin = partPin(owner, ref.pin)
      if (!pin || !owner.pins.get(pin)) return { problem: `the ${owner.name} has no leg "${ref.pin}"; its legs: ${PARTS[owner.kind].pins.join(', ')}` }
      const leg = owner.pins.get(pin)
      return holeEnd(leg.bb, leg.hole, near, true)
    }
    const bb = ref.bb
    if (!bb) return { problem: 'there is no breadboard on the bench yet' }
    return holeEnd(bb, ref.hole, near, false)
  }
  // A hole for a wire end: the one named if free, else the free hole of the same joined row (or rail) nearest it, away
  // from the legs already there.
  function holeEnd (bb, hole, near, anyInRow) {
    const strip = stripOf(hole)
    let candidates
    if (hole.rail) candidates = Array.from({ length: BREADBOARD.railHoles }, (_, i) => ({ rail: hole.rail, index: i + 1 }))
    else candidates = ('abcde'.includes(hole.column) ? 'abcde' : 'fghij').split('').map(column => ({ column, row: hole.row }))
    const named = !anyInRow && (hole.row || hole.index) ? hole : null
    if (named && !taken.has(holeKey(bb, named))) return seatWire(bb, named)
    const free = candidates.filter(h => !taken.has(holeKey(bb, h)))
    if (!free.length) return { problem: `every hole of ${hole.rail ? `the ${hole.rail} rail` : `row ${hole.row} (${strip.endsWith('a') ? 'a–e' : 'f–j'})`} is taken` }
    const legs = candidates.filter(h => taken.has(holeKey(bb, h))).map(h => holeLocal(h))
    const aim = named ? holePoint(bb, named) : near
    const score = h => {
      const at = holeLocal(h)
      const crowd = legs.length ? Math.min(...legs.map(l => Math.hypot(l.x - at.x, l.z - at.z))) : 9
      const point = holePoint(bb, h)
      return (crowd < 1.9 * P ? 100 : 0) - (hole.rail ? 0 : crowd * 0.1) + (aim ? Math.hypot(point[0] - aim[0], point[2] - aim[2]) : 0)
    }
    return seatWire(bb, free.reduce((best, h) => score(h) < score(best) ? h : best))
  }
  function seatWire (bb, hole) {
    taken.set(holeKey(bb, hole), { item: { name: 'wire' }, pin: 'end' })
    return { point: holePoint(bb, hole), sink: 0, key: `s:${bb.id}:${stripOf(hole)}`, hole, bb, pin: holeName(hole) }
  }
}
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2

/** A board's pins that a written name means: its printed name or an alias, a bare number as that GPIO, GND, 3V3, 5V. */
export function boardPinsNamed (board, text) {
  const t = norm(text)
  const pins = board.boardPins
  const match = want => pins.filter(p => norm(p.name) === want || (p.aliases || []).some(a => norm(a) === want))
  let found = match(t)
  if (!found.length && /^\d+$/.test(t)) for (const prefix of ['gpio', 'io', 'gp', 'd']) { found = match(prefix + t); if (found.length) break }
  if (!found.length && /^(gnd|ground|0v|-|−)$/.test(t)) found = pins.filter(p => p.role === 'gnd')
  if (!found.length && /^(3v3|3\.3v?|\+3v3|3v)$/.test(t)) found = pins.filter(p => p.role === 'power' && p.volts === 3.3)
  if (!found.length && /^(5v|5|\+5v|5v0|vcc)$/.test(t)) found = pins.filter(p => p.role === 'power' && p.volts === 5 && !p.in)
  if (!found.length && t === 'gnd2') found = pins.filter(p => p.role === 'gnd')
  return found
}
/** A part's pin as written (its name or an alias, any case) → its name, or null. */
function partPin (item, text) {
  const spec = PARTS[item.kind]
  const t = norm(text)
  const own = spec.pins.find(pin => norm(pin) === t)
  if (own) return own
  for (const [alias, pin] of Object.entries(spec.aliases || {})) if (norm(alias) === t) return pin
  return null
}

// ——— the jumper's arch —————————————————————————————————————————————————————————————————————————————————————————
/**
 * A wire's way from one end to the other: up out of the first plug, over, and down into the second, a cubic curve
 * raised until it clears every part's box between (`boxes`, those over either end left out). Returns its points at
 * even steps (n + 1 of them, the plugs' tops at each end).
 */
export function routeWire (a, b, boxes, index = 0) {
  const top = (end) => [end.point[0], end.point[1] - end.sink + JUMPER.plugHeight, end.point[2]]
  const A = top(a)
  const B = top(b)
  const span = Math.hypot(B[0] - A[0], B[2] - A[2])
  const between = boxes.filter(box => !overXZ(a.point, box) && !overXZ(b.point, box))
  let h = clamp(0.28 * span, 0.6, 4) + 0.18 * (index % 3)
  const at = (t, lift) => {
    const u = 1 - t
    const p1 = [A[0], A[1] + lift, A[2]]
    const p2 = [B[0], B[1] + lift, B[2]]
    return [0, 1, 2].map(k => u * u * u * A[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * B[k])
  }
  for (let tries = 0; tries < 10; tries++) {
    let clear = true
    for (let s = 1; s < 32 && clear; s++) { const p = at(s / 32, h); if (between.some(box => inBox(p, box, JUMPER.radius + 0.06))) clear = false }
    if (clear) break
    h *= 1.3
  }
  // Even steps along it.
  const dense = Array.from({ length: 65 }, (_, k) => at(k / 64, h))
  const lengths = [0]
  for (let k = 1; k < dense.length; k++) lengths.push(lengths[k - 1] + Math.sqrt(dist2(dense[k], dense[k - 1])))
  const total = lengths[lengths.length - 1]
  const n = clamp(Math.round(total / 1.1), 3, 6)
  const points = []
  for (let step = 0; step <= n; step++) {
    const want = total * step / n
    let j = 1
    while (j < lengths.length - 1 && lengths[j] < want) j++
    const f = (want - lengths[j - 1]) / ((lengths[j] - lengths[j - 1]) || 1)
    points.push(v3r([0, 1, 2].map(c => dense[j - 1][c] + (dense[j][c] - dense[j - 1][c]) * f)))
  }
  return { points, length: total, lift: r3(h) }
}

// ——— the circuit as nets: what it does and what is wrong ————————————————————————————————————————————————————
function unionFind () {
  const parent = new Map()
  const find = k => { if (!parent.has(k)) parent.set(k, k); let r = k; while (parent.get(r) !== r) r = parent.get(r); let c = k; while (parent.get(c) !== r) { const n = parent.get(c); parent.set(c, r); c = n } return r }
  const union = (a, b) => { const ra = find(a); const rb = find(b); if (ra !== rb) parent.set(ra, rb) }
  return { find, union }
}

/**
 * The circuit made of `items` (all, or those on the bench by a beat): nets and the elements between them. Returns
 * { net(key), info: Map(net → { sources, grounds, gpios, items }), elements, edges (the wires and joins inside nets),
 * powered(board) }.
 */
function circuitOf (items) {
  const { find, union } = unionFind()
  const edges = [] // { a, b, wire? } inside a net: wires, and joins inside a board or a button
  const join = (a, b, wire = null) => { union(a, b); edges.push({ a, b, wire }) }
  const elements = []
  const touch = new Map() // key → items with a pin or an end on it
  const mark = (key, item) => { if (!touch.has(key)) touch.set(key, new Set()); touch.get(key).add(item); find(key) }
  for (const item of items) {
    if (item.boardPins) {
      const firstOf = new Map()
      for (const pin of item.boardPins) {
        mark(pin.key, item)
        const group = pin.role === 'gnd' ? 'gnd' : pin.role === 'power' ? `power:${norm(pin.name)}` : null
        if (!group) continue
        if (firstOf.has(group)) join(firstOf.get(group), pin.key)
        else firstOf.set(group, pin.key)
      }
    }
    for (const end of item.pins.values()) mark(end.key, item)
    if (item.kind === 'button') { join(item.pins.get('1a').key, item.pins.get('1b').key); join(item.pins.get('2a').key, item.pins.get('2b').key) }
    if (item.ends) { for (const end of item.ends) mark(end.key, item); join(item.ends[0].key, item.ends[1].key, item) }
  }
  const pinKey = (item, pin) => item.pins.get(pin)?.key
  for (const item of items) {
    const k = pin => pinKey(item, pin)
    switch (item.kind) {
      case 'resistor': elements.push({ type: 'R', a: k('1'), b: k('2'), ohms: readOhms(item.node.ohms) ?? 220, item }); break
      case 'pot': { const total = readOhms(item.node.ohms) ?? 10000; elements.push({ type: 'R', a: k('1'), b: k('wiper'), ohms: total / 2, item }, { type: 'R', a: k('wiper'), b: k('2'), ohms: total / 2, item }); break }
      case 'button': elements.push({ type: 'S', a: k('1a'), b: k('2a'), item }); break
      case 'led': elements.push({ type: 'D', a: k('anode'), b: k('cathode'), vf: LED_COLORS[ledColor(item.node.color)].vf, item }); break
      case 'buzzer': elements.push({ type: 'L', a: k('+'), b: k('-'), item }); break
      case 'motor': elements.push({ type: 'L', a: k('+'), b: k('-'), item }); break
    }
  }
  const info = new Map()
  const of = net => { if (!info.has(net)) info.set(net, { sources: [], grounds: [], gpios: [], items: new Set(), keys: new Set() }); return info.get(net) }
  for (const [key, who] of touch) { const entry = of(find(key)); entry.keys.add(key); for (const item of who) entry.items.add(item) }
  for (const item of items) {
    for (const pin of item.boardPins || []) {
      const entry = of(find(pin.key))
      const limits = BOARD_PINS[item.kind]
      if (pin.role === 'gnd') entry.grounds.push({ item, pin: pin.name, key: pin.key })
      else if (pin.role === 'power' && pin.volts) entry.sources.push({ volts: pin.volts, item, pin: pin.name, key: pin.key, board: item })
      else if (['gpio', 'input', 'flash'].includes(pin.role)) entry.gpios.push({ item, pin: pin.name, key: pin.key, role: pin.role, logic: limits.logic, fiveVolt: limits.fiveVolt, limits: limits.limits })
    }
    if (item.kind === 'battery') {
      of(find(pinKey(item, '+'))).sources.push({ volts: Number(item.node.volts) || 6, item, pin: '+', key: pinKey(item, '+'), battery: true })
      of(find(pinKey(item, '-'))).grounds.push({ item, pin: '-', key: pinKey(item, '-') })
    }
  }
  // A board runs once its USB cable is in: the lesson's last step, so everything is wired before it runs (and a
  // battery-only loop, with no board, works as soon as it is closed).
  const cables = items.filter(item => item.kind === 'usb')
  const powered = board => cables.some(cable => cable.board === board)
  return { net: key => find(key), info, elements, edges, items, powered, of: net => info.get(net) || { sources: [], grounds: [], gpios: [], items: new Set(), keys: new Set() } }
}

/**
 * The way from a net to one that `goal` accepts, through resistors and (when `pressed`) buttons: { net, ohms, steps:
 * [{ element, from, to (keys) }], found } or null. Shortest first.
 */
function reach (c, startKey, goal, { pressed = false, skip = null } = {}) {
  const start = c.net(startKey)
  const seen = new Set([start])
  let frontier = [{ net: start, ohms: 0, steps: [], key: startKey }]
  for (let depth = 0; depth < 12 && frontier.length; depth++) {
    const next = []
    for (const at of frontier) {
      const found = goal(c.of(at.net), at.net)
      if (found) return { ...at, found }
      for (const el of c.elements) {
        if (el === skip || !(el.type === 'R' || (el.type === 'S' && pressed))) continue
        if (!el.a || !el.b) continue
        const na = c.net(el.a)
        const nb = c.net(el.b)
        const [from, to, toNet] = na === at.net ? [el.a, el.b, nb] : nb === at.net ? [el.b, el.a, na] : []
        if (!toNet || seen.has(toNet)) continue
        seen.add(toNet)
        next.push({ net: toNet, ohms: at.ohms + (el.ohms || 0), steps: [...at.steps, { element: el, from, to }], key: to })
      }
    }
    frontier = next
  }
  return null
}
const sourceIn = info => info.sources.find(s => !s.battery) || info.sources[0] || null
const driverIn = info => sourceIn(info) || info.gpios.find(g => g.role === 'gpio') || null
const groundIn = info => info.grounds[0] || null
const newest = set => [...set].filter(item => item).sort((a, b) => b.beat - a.beat || b.order - a.order)[0] || null
const newestNotBoard = set => newest(new Set([...set].filter(item => !BOARDS[item.kind]))) || newest(set)

/**
 * What the circuit does and what is wrong with it. Returns { flags: Map(id → sentence), outputs: [{ item, works,
 * pressed?: button, loops: [{ startKey, steps, endKey }] }], inputs: [{ button, board, pin }] }.
 */
export function judgeCircuit (items) {
  const c = circuitOf(items)
  const flags = new Map()
  const flag = (item, text) => { if (!item) return; const old = flags.get(item.id); if (!old?.includes(text)) flags.set(item.id, words(old ? `${old}; ${text}` : text, 240)) }

  // Joined where they must not be: power and ground, two supplies, a pin straight onto either.
  for (const [, info] of c.info) {
    const blame = newestNotBoard(info.items)
    const supply = [...new Map(info.sources.map(s => [`${s.volts}`, s])).values()]
    if (supply.length && info.grounds.length) flag(blame, `${supply[0].pin} is joined straight to ground: a short`)
    else if (supply.length > 1) flag(blame, `${supply.map(s => s.pin).join(' and ')} are joined: two supplies fight`)
    else {
      const pin = info.gpios.find(g => g.role === 'gpio')
      if (pin && info.grounds.length) flag(blame, `${pin.pin} is wired straight to ground: a short whenever it drives high`)
      else if (pin && supply.length) flag(blame, `${pin.pin} is wired straight to ${supply[0].pin}: a short whenever it drives low`)
    }
  }
  // 5 V on a 3.3 V board's pin (a supply, a 5 V board's pin, or a 5 V sensor's output).
  const fiveOn = new Map() // net → the 5 V thing there
  for (const [net, info] of c.info) {
    const five = info.sources.find(s => s.volts >= 4.5) || info.gpios.find(g => g.role === 'gpio' && g.logic >= 4.5 && info.gpios.some(o => !o.fiveVolt))
    if (five) fiveOn.set(net, { from: five.pin })
  }
  for (const item of items.filter(it => it.kind === 'distance-sensor')) {
    const vcc = c.of(c.net(item.pins.get('VCC').key))
    const supply = sourceIn(vcc)
    if (supply && supply.volts >= 4.5) fiveOn.set(c.net(item.pins.get('Echo').key), { from: `the ${item.name}'s Echo, which answers at its own 5 V` })
  }
  for (const [net, five] of fiveOn) {
    const info = c.of(net)
    const victim = info.gpios.find(g => !g.fiveVolt)
    if (!victim) continue
    flag(newestNotBoard(info.items), `5 V reaches ${victim.pin} from ${five.from}; it is a 3.3 V pin and 5 V damages it: use a level shifter or a divider`)
  }

  const outputs = []
  // Buttons the board reads: one side on a pin, the other on ground or a supply (directly or through a resistor).
  const inputs = []
  for (const el of c.elements.filter(e => e.type === 'S' && e.a && e.b)) {
    for (const [mine, other] of [[el.a, el.b], [el.b, el.a]]) {
      const pin = c.of(c.net(mine)).gpios.find(g => g.role === 'gpio' || g.role === 'input')
      if (!pin) continue
      const back = reach(c, other, info => groundIn(info) || sourceIn(info), { skip: el })
      if (back) { inputs.push({ button: el.item, board: pin.item, pin: pin.pin, element: el, from: mine, back }); break }
    }
  }
  const readsButton = board => inputs.find(input => input.board === board) || null

  // LEDs: the right way round, a resistor in the way, current within what the pin and the LED take.
  for (const el of c.elements.filter(e => e.type === 'D' && e.a && e.b)) {
    const led = el.item
    if (c.net(el.a) === c.net(el.b)) { flag(led, 'both legs are in one joined row, so no current goes through it'); outputs.push({ item: led, works: false }); continue }
    let up = reach(c, el.a, driverIn, { pressed: false })
    let down = reach(c, el.b, groundIn, { pressed: false })
    let pressed = null
    if (!up || !down) {
      const upP = reach(c, el.a, driverIn, { pressed: true })
      const downP = reach(c, el.b, groundIn, { pressed: true })
      if (upP && downP) { up = upP; down = downP; pressed = [...upP.steps, ...downP.steps].find(s => s.element.type === 'S')?.element.item || null }
    }
    if (!up || !down) {
      const backwards = reach(c, el.a, groundIn, { pressed: true }) && reach(c, el.b, driverIn, { pressed: true })
      if (backwards) flag(led, 'it is in backwards: the long leg (anode, +) goes toward the pin or supply, the short leg toward ground')
      outputs.push({ item: led, works: false })
      continue
    }
    const source = up.found
    const ohms = up.ohms + down.ohms
    const volts = source.volts ?? source.logic
    const board = source.board || (source.logic ? source.item : null)
    if (ohms === 0) flag(led, `no resistor in series: nothing limits the current from ${source.pin}, which can ruin the LED and the pin; put about 220 Ω in its loop`)
    else {
      const mA = Math.max(0, (volts - el.vf) / ohms * 1000)
      const limit = source.limits ? (source.limits.pin ?? source.limits.pinMax) : null
      if (limit && mA > limit) flag(led, `about ${Math.round(mA)} mA through ${ohmsText(ohms)} from ${source.pin}: more than one pin of the ${source.item.name} should give (${limit} mA); use a larger resistor`)
      else if (mA > LED_MA.max) flag(led, `about ${Math.round(mA)} mA through ${ohmsText(ohms)}: more than a 5 mm LED takes (${LED_MA.max} mA at most); use a larger resistor`)
      el.mA = mA
    }
    const fromPin = Boolean(source.logic)
    const reads = fromPin ? readsButton(source.item) : null
    const live = source.board ? c.powered(source.board) : fromPin ? c.powered(source.item) : true
    outputs.push({ item: led, works: live, pressed: pressed || reads?.button || null, input: reads, loops: [loopOf(up, el.a, down, el.b, source)], board, mA: el.mA ?? null, pin: fromPin ? source : null })
  }
  // Total current from a board's pins together (where its maker gives a total).
  for (const board of items.filter(it => BOARDS[it.kind])) {
    const total = BOARD_PINS[board.kind].limits.total
    if (!total) continue
    const lit = outputs.filter(o => o.pin && o.pin.item === board && o.mA)
    const sum = lit.reduce((s, o) => s + o.mA, 0)
    if (sum > total) flag(newest(new Set(lit.map(o => o.item))), `the ${board.name}'s pins together give about ${Math.round(sum)} mA, more than its ${total} mA in all`)
  }
  // Buzzers and motors: from a supply (or, for a buzzer, a pin) to ground.
  for (const el of c.elements.filter(e => e.type === 'L' && e.a && e.b)) {
    const item = el.item
    const onPin = [el.a, el.b].map(k => c.of(c.net(k)).gpios.find(g => g.role === 'gpio')).find(Boolean)
    if (item.kind === 'motor' && onPin) {
      const limit = onPin.limits.pinMax ?? onPin.limits.pin
      flag(item, `a motor straight on ${onPin.pin}: a pin gives at most ${limit} mA and a motor wants far more; drive it through a transistor or a motor driver`)
      outputs.push({ item, works: false })
      continue
    }
    let up = reach(c, el.a, item.kind === 'motor' ? info => sourceIn(info) : driverIn)
    let down = reach(c, el.b, groundIn)
    let pressed = null
    if (!up || !down) {
      const upP = reach(c, el.a, item.kind === 'motor' ? info => sourceIn(info) : driverIn, { pressed: true })
      const downP = reach(c, el.b, groundIn, { pressed: true })
      if (upP && downP) { up = upP; down = downP; pressed = [...upP.steps, ...downP.steps].find(s => s.element.type === 'S')?.element.item || null }
    }
    if (!up || !down) { outputs.push({ item, works: false }); continue }
    const source = up.found
    const fromPin = Boolean(source.logic)
    const reads = fromPin ? readsButton(source.item) : null
    const live = source.board ? c.powered(source.board) : fromPin ? c.powered(source.item) : true
    outputs.push({ item, works: live, pressed: pressed || reads?.button || null, input: reads, loops: [loopOf(up, el.a, down, el.b, source)] })
  }
  // Servos: power, ground and a signal pin.
  for (const item of items.filter(it => it.kind === 'servo')) {
    const at = pin => c.of(c.net(item.pins.get(pin).key))
    const power = at('V+')
    const onPin = power.gpios.find(g => g.role === 'gpio')
    if (onPin) { flag(item, `its V+ is on ${onPin.pin}: a pin cannot power a servo (it wants 4.8–6 V and far more current); use the 5 V pin or a battery`); outputs.push({ item, works: false }); continue }
    const supply = sourceIn(power)
    if (supply && supply.volts < 4.5) flag(item, `its V+ is on ${supply.pin} (${supply.volts} V); a micro servo wants 4.8–6 V`)
    const signal = at('signal').gpios.find(g => g.role === 'gpio')
    const ground = groundIn(at('GND'))
    const works = Boolean(supply && ground && signal && c.powered(signal.item))
    const reads = signal ? readsButton(signal.item) : null
    outputs.push({ item, works, input: reads, pressed: reads?.button || null, loops: works ? [{ keys: [[supply.key, item.pins.get('V+').key], [item.pins.get('GND').key, ground.key], [signal.key, item.pins.get('signal').key]] }] : [] })
  }
  // Sensors: power, ground, and their output on a pin of a powered board.
  for (const item of items.filter(it => PARTS[it.kind]?.electrical.kind === 'module')) {
    const spec = PARTS[item.kind].electrical
    const at = pin => c.of(c.net(item.pins.get(pin).key))
    const supply = sourceIn(at(spec.power))
    if (at(spec.power).gpios.some(g => g.role === 'gpio')) flag(item, `its ${spec.power} is on a GPIO pin; power it from a supply pin`)
    if (supply && spec.volts && supply.volts < spec.volts[0]) flag(item, `it needs ${spec.volts[0]}–${spec.volts[1]} V and its ${spec.power} has ${supply.volts} V, so it may not read`)
    const out = spec.outputs.map(pin => at(pin).gpios.find(g => g.role === 'gpio' || g.role === 'input')).find(Boolean)
    const ins = (spec.inputs || []).every(pin => at(pin).gpios.some(g => g.role === 'gpio'))
    const ground = groundIn(at(spec.ground))
    const works = Boolean(supply && ground && out && ins && c.powered(out.item))
    outputs.push({ item, works, loops: works ? [{ keys: [[supply.key, item.pins.get(spec.power).key], [item.pins.get(spec.ground).key, ground.key], ...spec.outputs.map(pin => [item.pins.get(pin).key, out.key])] }] : [] })
  }
  return { flags, outputs, inputs, circuit: c }
}

// The way current runs round one loop: from the source's pin to the output and on to ground, as the keys it passes in
// each net ([[enter, leave], …]), for the moving dots along the wires.
function loopOf (up, upKey, down, downKey, source) {
  const keys = []
  // Up: from the output back to the source, reversed into the current's direction.
  const upPairs = []
  let enter = upKey
  for (const step of up.steps) { upPairs.push([step.from, enter]); enter = step.to }
  upPairs.push([source.key, enter])
  keys.push(...upPairs.reverse())
  enter = downKey
  for (const step of down.steps) { keys.push([enter, step.from]); enter = step.to }
  keys.push([enter, down.found.key])
  return { keys }
}

// The wires a loop runs along, each with the way the current goes (true: from its first end to its second).
function wiresOnLoop (c, loop) {
  const out = new Map()
  const adjacency = new Map()
  for (const edge of c.edges) {
    for (const [x, y, forward] of [[edge.a, edge.b, true], [edge.b, edge.a, false]]) {
      if (!adjacency.has(x)) adjacency.set(x, [])
      adjacency.get(x).push({ to: y, wire: edge.wire, forward })
    }
  }
  for (const [from, to] of loop.keys) {
    if (!from || !to || from === to) continue
    const back = new Map([[from, null]])
    const queue = [from]
    while (queue.length && !back.has(to)) {
      const at = queue.shift()
      for (const next of adjacency.get(at) || []) if (!back.has(next.to)) { back.set(next.to, { at, ...next }); queue.push(next.to) }
    }
    if (!back.has(to)) continue
    for (let at = to; back.get(at); at = back.get(at).at) {
      const hop = back.get(at)
      if (hop.wire && !out.has(hop.wire)) out.set(hop.wire, hop.forward)
    }
  }
  return out
}

/**
 * The beat each output starts working, and what shows it: the circuit judged with what is on the bench at each beat
 * in turn. Returns [{ item, beat, pressed, wires: Map(wire → forward) }] for each output that works by the last beat,
 * and the beat each board is powered ({ board, beat }).
 */
export function worksOf (items) {
  const beats = [...new Set(items.map(item => item.beat))].sort((a, b) => a - b)
  const started = new Map()
  const boards = new Map()
  for (const beat of beats) {
    const now = items.filter(item => item.beat <= beat)
    const { outputs, circuit } = judgeCircuit(now)
    for (const board of now.filter(it => BOARDS[it.kind])) if (!boards.has(board) && circuit.powered(board)) boards.set(board, beat)
    for (const out of outputs) {
      if (!out.works || started.has(out.item)) continue
      const wires = new Map()
      for (const loop of out.loops || []) for (const [wire, forward] of wiresOnLoop(circuit, loop)) if (!wires.has(wire)) wires.set(wire, forward)
      if (out.input?.back) {
        const press = { keys: pressKeys(out.input) }
        for (const [wire, forward] of wiresOnLoop(circuit, press)) if (!wires.has(wire)) wires.set(wire, forward)
      }
      started.set(out.item, { item: out.item, beat, pressed: out.pressed || null, wires })
    }
  }
  return { outputs: [...started.values()], boards: [...boards].map(([board, beat]) => ({ board, beat })) }
}
// A pressed button's loop: from the pin it is read on, through it, to ground (or the supply).
function pressKeys (input) {
  const keys = []
  const el = input.element
  const pinKey = input.board.boardPins.find(p => p.name === input.pin)?.key
  const near = input.from
  keys.push([pinKey, near])
  let enter = el.a === near ? el.b : el.a
  for (const step of input.back.steps) { keys.push([enter, step.from]); enter = step.to }
  keys.push([enter, input.back.found.key])
  return keys
}

// ——— plain parts —————————————————————————————————————————————————————————————————————————————————————————————————
const DROP = { holes: [[0, 1.4, 0], [0, 0, 0]], bench: [[0, 2.2, 0], [0, 0, 0]] }
const seat = (item, pieces, path, period) => ({ id: `${item.id}-seat`, name: `${item.name} seat`.slice(0, 60), move: { type: 'advance', path, period }, group: pieces })
const WIRE_CYCLE = ['yellow', 'green', 'blue', 'orange', 'white', 'purple']
function wireColor (item) {
  const written = item.node.color
  if (written) return WIRE_COLORS[String(written).toLowerCase()] || written
  const role = end => end.boardPin?.role || (end.hole?.rail ? (end.hole.rail.endsWith('+') ? 'power' : 'gnd') : end.pin === '-' || end.pin === 'GND' ? 'gnd' : end.pin === '+' || end.pin === 'V+' || end.pin === 'VCC' ? 'power' : null)
  const roles = item.ends.map(role)
  if (roles.includes('gnd')) return WIRE_COLORS.black
  if (roles.includes('power')) return WIRE_COLORS.red
  return WIRE_COLORS[WIRE_CYCLE[item.wireIndex % WIRE_CYCLE.length]]
}

/** A wire's plain parts: the first plug seats, the wire runs over to the second, the second plug seats. */
function wireParts (item, route) {
  const m = maker(item.id, item.name)
  const color = wireColor(item)
  const plug = (role, end, label) => {
    const y = end.point[1] - end.sink + JUMPER.plugHeight / 2
    m.add(role, { shape: 'box', size: [JUMPER.plug, JUMPER.plugHeight, JUMPER.plug], round: 0.02, at: v3r([end.point[0], y, end.point[2]]), color: '#2b2e35', material: 'plastic', move: { type: 'advance', path: [[0, 0.8, 0], [0, 0, 0]], period: 0.35 }, ...(label ? { label } : {}) })
  }
  const boardEnd = item.ends.findIndex(end => end.boardPin)
  plug('plug 1', item.ends[0], boardEnd === 0 ? item.ends[0].label : null)
  for (let k = 1; k < route.points.length; k++) m.add(k > 1 ? `wire ${k}` : 'wire', { shape: 'capsule', radius: JUMPER.radius, between: [route.points[k - 1], route.points[k]], color, material: 'rubber' })
  plug('plug 2', item.ends[1], boardEnd === 1 ? item.ends[1].label : null)
  return m.parts
}

/** The plain parts of one placed thing (its seat group, which brings it down into place on its beat). */
function partsOf (item, routes) {
  if (BOARDS[item.kind]) { const m = maker(item.id, item.name, item.frame); buildBoard(item.kind, m); return [seat(item, m.parts, DROP.bench, 1.0)] }
  if (item.kind === 'breadboard') { const m = maker(item.id, item.name, item.frame); buildBreadboard(m); return [seat(item, m.parts, DROP.bench, 1.0)] }
  if (item.kind === 'wire') return wireParts(item, routes.get(item))
  const spec = PARTS[item.kind]
  if (spec.place === 'holes') { const m = maker(item.id, item.name); spec.build(m, { seats: item.seats, node: item.node }); return [seat(item, m.parts, DROP.holes, 0.9)] }
  if (spec.place === 'bench') { const m = maker(item.id, item.name, item.frame); spec.build(m, { node: item.node }); return [seat(item, m.parts, DROP.bench, 1.0)] }
  if (item.kind === 'usb') {
    const m = maker(item.id, item.name)
    spec.build(m, { port: item.port })
    const d = item.port.toward
    return [seat(item, m.parts, [[d[0] * 1.6, 0.4, d[2] * 1.6], [d[0] * 1.6, 0, d[2] * 1.6], [0, 0, 0]], 1.0)]
  }
  return []
}

/** The parts that show the circuit working, each on the beat it starts (worksOf), in one group after the bench. */
function worksParts (items, works, routes) {
  const out = []
  for (const { board, beat } of works.boards) {
    const look = BOARDS[board.kind]
    const m = maker(board.id, board.name, board.frame)
    m.box('power light', [0.16, 0.06, 0.1], [look.light[0], look.rest + look.size[1] + 0.03, look.light[1]], { color: '#ff4a3a', material: 'glow', wire: 'none', appear: beat })
    out.push(...m.parts)
  }
  const pressedDone = new Set()
  const dotted = new Set()
  for (const { item, beat, pressed, wires } of [...works.outputs].sort((a, b) => a.beat - b.beat || a.item.order - b.item.order)) {
    if (pressed && !pressedDone.has(pressed)) {
      pressedDone.add(pressed)
      const m = maker(pressed.id, pressed.name)
      out.push(...PARTS.button.works(m, { seats: pressed.seats }).map(part => ({ ...part, appear: beat })))
    }
    const spec = PARTS[item.kind]
    if (spec.works) {
      const m = maker(item.id, item.name, item.frame || { at: [0, 0, 0], yaw: 0 })
      out.push(...spec.works(m, { seats: item.seats, node: item.node }).map(part => ({ ...part, appear: beat })))
    }
    for (const [wire, forward] of wires) {
      if (dotted.has(wire)) continue
      dotted.add(wire)
      const route = routes.get(wire)
      const path = forward ? route.points : [...route.points].reverse()
      // The path is in the circuit's own frame, like a stream's (build.mjs flowPath).
      out.push({ id: `${wire.id}-current`.slice(0, 48), name: `${wire.name} current`.slice(0, 60), shape: 'sphere', radius: 0.09, at: path[0], color: '#ffd24a', material: 'glow', wire: 'none', appear: beat, move: { type: 'flow', path, count: 3, period: r3(clamp(route.length / 2.2, 1.2, 4)) } })
    }
  }
  return out
}

// ——— the hook normalizeFigure calls ————————————————————————————————————————————————————————————————————————————
const DROPPED = ['object', 'at', 'on', 'side', 'along', 'across', 'turn', 'scale', 'move', 'motion', 'repeat', 'around', 'mirror', 'spread', 'group', 'shape']
const BENCH_PLACED = new Set([...BOARD_KINDS, 'breadboard', 'servo', 'motor', 'battery'])

/**
 * Every list in `parts` that holds bench parts, expanded: the parts (hoisted out of another bench part's group, where
 * an edit may have put them) placed, wired, checked and turned into plain parts, and one group "circuit at work" after
 * them with what shows it working. Returns { parts, origins, problem }. Pure, and the same however often it runs.
 */
export function expandHardware (parts, origins = null) {
  if (!hasHardware(parts)) return { parts, origins, problem: null }
  const taken = new Set()
  const names = new Set()
  const collect = list => { for (const node of list) { if (node.id) taken.add(node.id.toLowerCase()); if (node.name) names.add(node.name.toLowerCase()); if (node.group) collect(node.group) } }
  collect(parts)
  let problem = null
  const doList = (list, frameId, listOrigins) => {
    if (!list.some(isHardware)) {
      return list.map(node => node.group && hasHardware(node.group) && !isHardware(node) ? { ...node, group: doList(node.group, node.id || slug(node.name || 'group')) } : node)
    }
    // Hoist bench parts (and stray parts) out of a bench part's group: it is made afresh.
    const flat = []
    const flatOrigins = []
    list.forEach((node, i) => {
      if (isHardware(node) && node.part === 'works') return // the old "circuit at work": made afresh below
      flat.push(node)
      flatOrigins.push(listOrigins?.[i] ?? null)
      if (isHardware(node) && node.group) {
        const keep = []
        const walk = group => { for (const child of group) { if (isHardware(child)) keep.push(child); else if (child.group) walk(child.group) } }
        walk(node.group)
        for (const child of keep) { flat.push(child); flatOrigins.push(listOrigins?.[i] ?? null) }
      }
    })
    const hardware = flat.filter(isHardware)
    // Ids and names, written into the node so they hold from read to read.
    const counter = {}
    const ready = hardware.map(node => {
      const kind = readKind(node.part)
      const out = {}
      for (const field of Object.keys(node)) if (!DROPPED.includes(field)) out[field] = node[field]
      if (Array.isArray(node.at) && BENCH_PLACED.has(kind) && !node.bench) out.bench = [r3(node.at[0]), r3(node.at[2] ?? node.at[1] ?? 0)]
      if (!out.name) {
        let name
        do { counter[kind || node.part] = (counter[kind || node.part] || 0) + 1; name = `${TITLES[kind] || node.part} ${counter[kind || node.part]}` } while (names.has(name.toLowerCase()))
        names.add(name.toLowerCase())
        out.name = name
      }
      if (!out.id) {
        const base = slug(out.name) || slug(kind || 'part') || 'part'
        let id = base
        for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
        taken.add(id)
        out.id = id
      }
      return out
    })
    const { items, problem: wrong } = resolveCircuit(ready)
    if (wrong) { problem ||= wrong; return flat }
    const boxes = items.map(item => boxOf(item)).filter(Boolean)
    const routes = new Map(items.filter(it => it.ends).map(it => [it, routeWire(it.ends[0], it.ends[1], boxes, it.wireIndex)]))
    const works = worksOf(items)
    const byNode = new Map(items.map(item => [item.node, item]))
    const result = []
    const resultOrigins = []
    let k = 0
    flat.forEach((node, i) => {
      if (!isHardware(node)) { result.push(node); resultOrigins.push(flatOrigins[i]); return }
      const item = byNode.get(ready[k++])
      result.push({ ...item.node, group: partsOf(item, routes) })
      resultOrigins.push(flatOrigins[i])
    })
    const shown = worksParts(items, works, routes)
    if (shown.length) {
      const id = frameId ? `${frameId}-works`.slice(0, 48) : 'circuit-works'
      result.push({ id, name: frameId ? `${frameId} at work`.slice(0, 60) : 'circuit at work', part: 'works', appear: Math.min(...shown.map(p => p.appear)), group: shown })
      resultOrigins.push(null)
    }
    if (listOrigins) listOrigins.splice(0, listOrigins.length, ...resultOrigins)
    return result
  }
  const outOrigins = origins ? [...origins] : null
  const out = doList(parts, null, outOrigins)
  return { parts: out, origins: outOrigins, problem }
}

/** The findings on a figure's bench (id → one sentence), for the scene report (build.mjs merges them as `flag`). */
export function circuitFlags (parts) {
  const flags = new Map()
  const visit = list => {
    const hardware = list.filter(node => isHardware(node) && node.part !== 'works')
    if (hardware.length) {
      const { items, problem } = resolveCircuit(hardware)
      if (!problem) for (const [id, text] of judgeCircuit(items).flags) flags.set(id, text)
    }
    for (const node of list) if (node.group && !isHardware(node)) visit(node.group)
  }
  if (Array.isArray(parts)) visit(parts)
  return flags
}
