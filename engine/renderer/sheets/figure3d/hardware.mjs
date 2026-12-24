// hardware.mjs — an electronics bench for the centre stage: boards, a breadboard and
// the parts that plug into it, each drawn from plain parts the figure already knows. Our own code, shapes and values.
// Pure data and geometry: no three.js, no DOM. circuit.mjs places them by pin and expands them.
//
// The model names a part in one line ({ "part": "led", "name": "LED", "into": "e10", "color": "red" }) and the engine
// knows its real shape and pins. Units: 1 = 1 cm; the breadboard's pitch is the real 2.54 mm (P). Every board's pins
// carry their real names in their real order, from the published pinouts cited above each table; the physical spacing
// is the real 0.1 inch, and where a board's outline or a header's place on it is only near the real one, the comment
// says so. No logos, no makers' colours: generic boards.
//
// Each catalogue entry: { title, about, place, pins, aliases?, footprint?, electrical, build(ctx) }. `place`: 'holes'
// (its legs go into breadboard holes: `into`), 'bench' (it stands on the bench: boards, the breadboard, a servo, a
// motor, a battery; `at` moves it), 'port' (the USB cable: `into` a board) or 'wire' (a jumper: `from` a pin `to` a
// pin). build(ctx) returns the plain parts that draw it, every place already in the circuit's own frame.

import { BOARD_PINS } from './pins.mjs'

/** The breadboard's pitch: 0.1 inch, in cm. */
export const P = 0.254
const r3 = value => Math.round(value * 1e3) / 1e3 // a thousandth of a cm is plenty
const v3r = p => p.map(r3)
const DEG = 180 / Math.PI

// Colours of the bench (our own): pale plastic, dark holes, copper and tin.
export const BENCH = Object.freeze({
  plastic: '#e9e6df', hole: '#2a2c31', channel: '#cfcbc2', red: '#c0392b', blue: '#2d5a9b', pcbDark: '#23262c',
  pcbNavy: '#233158', pcbGreen: '#2f5a3a', tin: '#c9ced4', gold: '#d2a243', black: '#1d1e21', metal: '#b8bec6'
})

// ——— the breadboard ———————————————————————————————————————————————————————————————————————————————————————————
// A half-size board (400 ties): rows 1–30 along x; columns a–e on the near side (+z, toward the viewer) and f–j on the
// far side, a channel between e and f three pitches wide; two rails along each long edge, 25 holes each in five groups
// of five. Rows run along x so a part's legs along a row number go left to right. Every hole in a–e of one row is
// joined underneath, as is f–j; each rail is joined along its length.
export const BREADBOARD = Object.freeze({
  rows: 30,
  height: 0.85,
  length: 8.45,
  width: 5.5,
  columns: 'abcdefghij',
  // z of each column (cm), in pitches from the channel's middle
  columnZ: Object.freeze({ a: 5.5, b: 4.5, c: 3.5, d: 2.5, e: 1.5, f: -1.5, g: -2.5, h: -3.5, i: -4.5, j: -5.5 }),
  // the rails: name → z in pitches. Each side: + on the outer edge (red line), − inside it (blue line).
  rails: Object.freeze({ 'top+': -9, 'top-': -8, 'bottom-': 8, 'bottom+': 9 }),
  railHoles: 25
})
const BB = BREADBOARD

/** A hole's place on the breadboard's top, in its own frame: { x, z } (cm), for a column and row or a rail and index. */
export function holeLocal (hole) {
  if (hole.rail) {
    const k = hole.index - 1 // 0..24, five groups of five with a pitch's gap between groups
    return { x: (k + Math.floor(k / 5) - 14) * P, z: BB.rails[hole.rail] * P }
  }
  return { x: (hole.row - 15.5) * P, z: BB.columnZ[hole.column] * P }
}

/** The x of a rail hole nearest to `x` (local), as its index 1..25. */
export function railIndexNear (x) {
  let best = 1
  let far = Infinity
  for (let i = 1; i <= BB.railHoles; i++) { const d = Math.abs(holeLocal({ rail: 'top+', index: i }).x - x); if (d < far) { far = d; best = i } }
  return best
}

const HOLE = /^([a-j])\s*0*(\d{1,2})$/i
const RAIL = /^(top|bottom)\s*(\+|-|−|plus|minus)\s*(?::\s*(\d{1,2}))?$/i
const RAIL_FIRST = /^(\+|-|−)\s*(top|bottom)\s*(?::\s*(\d{1,2}))?$/i

/**
 * A hole as written ("e10", "E 10", "top+", "bottom-:12", "+top") → { column, row } | { rail, index? } | null. The
 * rails' index is optional: the engine picks the free hole nearest to what is wired there.
 */
export function readHole (text) {
  const value = String(text ?? '').trim()
  const cell = HOLE.exec(value)
  if (cell) {
    const row = Number(cell[2])
    return row >= 1 && row <= BB.rows ? { column: cell[1].toLowerCase(), row } : null
  }
  const rail = RAIL.exec(value) || (RAIL_FIRST.exec(value) && (m => [m[0], m[2], m[1], m[3]])(RAIL_FIRST.exec(value)))
  if (!rail) return null
  const sign = /^(\+|plus)$/i.test(rail[2]) ? '+' : '-'
  const index = rail[3] ? Number(rail[3]) : null
  if (index !== null && (index < 1 || index > BB.railHoles)) return null
  return { rail: `${rail[1].toLowerCase()}${sign}`, ...(index ? { index } : {}) }
}

/** A hole's name as the card and the report write it: "e10", "top+ 12". */
export const holeName = hole => hole.rail ? `${hole.rail}${hole.index ? ` ${hole.index}` : ''}` : `${hole.column}${hole.row}`
/** The strip a hole is joined to underneath: "r10a" (a–e of row 10), "r10f" (f–j), or the rail's own name. */
export const stripOf = hole => hole.rail ? hole.rail : `r${hole.row}${'abcde'.includes(hole.column) ? 'a' : 'f'}`

// ——— resistor colour bands (IEC 60062) —————————————————————————————————————————————————————————————————————————
/** The digits' colours, 0 to 9, then gold (×0.1) and silver (×0.01) as multipliers, as in IEC 60062. */
export const BAND_COLORS = Object.freeze(['#1d1e21', '#7a4e2c', '#c0392b', '#e07b24', '#e8c22a', '#3e8a3a', '#2d5a9b', '#7b4fa0', '#8b8f96', '#f2f0ea'])
export const BAND_NAMES = Object.freeze(['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'])
const GOLD_BAND = '#c9a23f'

/** A resistance as written (220, "220", "10k", "4.7k", "4k7", "1M", "220 ohm", "220Ω") → ohms, or null. */
export function readOhms (value) {
  if (Number.isFinite(value)) return value > 0 && value < 1e9 ? value : null
  const text = String(value ?? '').trim().toLowerCase().replace(/\s*(ohms?|Ω|ω)$/i, '').replace(/\s+/g, '')
  const split = /^(\d+)([rkm])(\d+)$/.exec(text) // 4k7 = 4.7k
  if (split) return readOhms(`${split[1]}.${split[3]}${split[2] === 'r' ? '' : split[2]}`)
  const m = /^(\d+(?:\.\d+)?)([km]?)$/.exec(text)
  if (!m) return null
  const ohms = Number(m[1]) * (m[2] === 'k' ? 1e3 : m[2] === 'm' ? 1e6 : 1)
  return ohms > 0 && ohms < 1e9 ? ohms : null
}

/** A resistance as people say it: 220 Ω, 10 kΩ, 4.7 kΩ. */
export function ohmsText (ohms) {
  const nice = v => String(Math.round(v * 100) / 100)
  if (ohms >= 1e6) return `${nice(ohms / 1e6)} MΩ`
  if (ohms >= 1e3) return `${nice(ohms / 1e3)} kΩ`
  return `${nice(ohms)} Ω`
}

/** Four bands for a value, with 5 % tolerance (gold): two digits, the multiplier, the tolerance. → [{ color, name }]. */
export function bandsFor (ohms) {
  let exp = Math.floor(Math.log10(ohms)) - 1
  let digits = Math.round(ohms / 10 ** exp)
  if (digits >= 100) { digits = Math.round(digits / 10); exp += 1 }
  const d1 = Math.floor(digits / 10)
  const d2 = digits % 10
  const multiplier = exp >= 0 && exp <= 9 ? { color: BAND_COLORS[exp], name: BAND_NAMES[exp] } : exp === -1 ? { color: GOLD_BAND, name: 'gold' } : { color: '#c0c4ca', name: 'silver' }
  return [{ color: BAND_COLORS[d1], name: BAND_NAMES[d1] }, { color: BAND_COLORS[d2], name: BAND_NAMES[d2] }, multiplier, { color: GOLD_BAND, name: 'gold' }]
}

// ——— LEDs ————————————————————————————————————————————————————————————————————————————————————————————————————————
/**
 * A 5 mm LED's colours: its body tint, its light, and a forward voltage (V) for the current check: the typical figure
 * of a maker's 5 mm datasheets (Kingbright T-1 3/4 series: red 1.85–1.9 V, yellow 1.95 V, yellow-green
 * 2.0 V, blue and white 3.3 V; a true green is 3.2 V, but the lower figure is kept so the check errs toward more
 * current). The check only needs the rough size.
 */
export const LED_COLORS = Object.freeze({
  red: { body: '#b8322a', light: '#ff4a3a', vf: 1.9 },
  orange: { body: '#c9621f', light: '#ff8a2a', vf: 1.9 },
  yellow: { body: '#cfa21f', light: '#ffd23a', vf: 2.0 },
  green: { body: '#2f8a3a', light: '#4cff6a', vf: 2.0 },
  blue: { body: '#2a5ab8', light: '#4a8aff', vf: 3.3 },
  white: { body: '#dfe4ea', light: '#fffbe8', vf: 3.3 }
})
/** A 5 mm LED's current (mA): 20 is what its datasheet is measured at, 30 the most it takes (absolute maximum, DC). */
export const LED_MA = Object.freeze({ usual: 20, max: 30 })

/** The LED colour a written colour is (red unless it says another). */
export const ledColor = color => LED_COLORS[String(color ?? '').toLowerCase()] ? String(color).toLowerCase() : 'red'

// ——— wires ———————————————————————————————————————————————————————————————————————————————————————————————————————
export const WIRE_COLORS = Object.freeze({ red: '#c0392b', black: '#26282e', yellow: '#e0b42a', green: '#3e8a3a', blue: '#2d6ac0', orange: '#e07b24', white: '#eeeae2', purple: '#7b4fa0', brown: '#7a4e2c', grey: '#8b8f96', gray: '#8b8f96' })
/** A jumper's look: its insulation's radius, its plug housing (square side, height). */
export const JUMPER = Object.freeze({ radius: 0.075, plug: 0.22, plugHeight: 0.75, pin: 0.064 })

// ——— helpers that make plain parts ————————————————————————————————————————————————————————————————————————————————
/** Turns a point of a thing's own frame (x, y, z) by `yaw` degrees about y and moves it to `at` ([x, y, z]). */
export function framePoint ([x, y, z], { at = [0, 0, 0], yaw = 0 } = {}) {
  const a = yaw / DEG
  const c = Math.cos(a); const s = Math.sin(a)
  // three's rotation about y: x' = x cos + z sin, z' = -x sin + z cos
  return v3r([at[0] + x * c + z * s, at[1] + y, at[2] - x * s + z * c])
}

/**
 * A maker of plain parts for one thing: ids and names from its own, so every piece keeps its id from read to read
 * (and the scene report, an edit and the stage's diff see the same piece). `frame`: { at, yaw } of the thing.
 */
export function maker (id, name, frame = { at: [0, 0, 0], yaw: 0 }) {
  const out = []
  const used = new Map()
  const ids = new Set()
  const add = (role, fields) => {
    const n = (used.get(role) || 0) + 1
    used.set(role, n)
    const tail = n > 1 ? `${role} ${n}` : role
    // + and − are words in an id ("rail top+" and "rail top-" are two rails).
    const said = tail.replace(/\+/g, ' plus').replace(/[-−](?=\s|$)/g, ' minus')
    let pieceId = `${id}-${said.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`.slice(0, 48).replace(/-+$/, '')
    for (let k = 2; ids.has(pieceId); k++) pieceId = `${pieceId.slice(0, 44)}-${k}`
    ids.add(pieceId)
    const piece = { id: pieceId, name: `${name} ${tail}`.slice(0, 60), ...fields }
    out.push(piece)
    return piece
  }
  const at = local => framePoint(local, frame)
  const yawTurn = extra => {
    const yaw = r3((frame.yaw || 0) + (extra || 0))
    return Math.abs(yaw) > 1e-6 ? { turn: [0, yaw, 0] } : {}
  }
  return {
    parts: out,
    add,
    at,
    /** A box standing in the thing's frame: size [w, h, d] (x, y, z), its middle at a local point. */
    box: (role, size, local, fields = {}) => add(role, { shape: 'box', size: v3r(size), at: at(local), ...yawTurn(), ...fields }),
    /** An upright cylinder in the thing's frame. */
    cylinder: (role, radius, height, local, fields = {}) => add(role, { shape: 'cylinder', radius: r3(radius), height: r3(height), at: at(local), ...fields }),
    /** A rod (cylinder, capsule or box) between two local points: no turn to work out. */
    rod: (role, shape, radius, a, b, fields = {}) => add(role, { shape, radius: r3(radius), between: [at(a), at(b)], ...fields }),
    /** A bent wire through local points. */
    tube: (role, radius, points, fields = {}) => add(role, { shape: 'tube', radius: r3(radius), path: points.map(at), ...fields })
  }
}

// ——— the boards ——————————————————————————————————————————————————————————————————————————————————————————————————
// Each board: its outline (cm), where it stands on the bench beside the breadboard, its headers (each pin's name, in
// the order it sits, and where along the header), its logic level and the current one pin can give, from the vendors'
// own documents (their addresses are in pins.mjs). `roles` says what each pin is to the
// circuit check: gnd, power (with its volts), gpio, or other (EN, RESET, NC, …).
// Pin names come from pins.mjs (the tables, with their sources), so this file holds shapes only.

/** How each board is drawn and where its headers are, in its own frame (x across, z along, y up; table at y 0). */
export const BOARDS = Object.freeze({
  esp32: {
    title: 'ESP32 dev board',
    about: 'a 38-pin ESP32 development board (two rows of 19 pins, 1 inch apart; the module and its antenna at one end, USB at the other)',
    size: [2.8, 0.16, 5.5], pcb: BENCH.pcbDark, rest: 0.25, // the board rests on its header strips
    usb: { at: [0, 0.56, 2.78], toward: [0, 0, 1] }, light: [0.75, 1.75], // usb: the jack's face; light: the power LED (x, z)
    headers: [{ name: 'J2', x: -1.27, z0: -9 * P, dz: P, pin: 'stub' }, { name: 'J3', x: 1.27, z0: -9 * P, dz: P, pin: 'stub' }],
    build (m, look) {
      const top = look.rest + look.size[1]
      m.box('module', [1.8, 0.32, 1.8], [0, top + 0.16, -1.35], { color: 'silver', material: 'brushed-metal' })
      m.box('antenna', [1.8, 0.04, 0.62], [0, top + 0.02, -2.45], { color: '#2b2e35', material: 'matte' })
      m.box('usb jack', [0.78, 0.3, 0.55], [0, top + 0.15, 2.5], { color: 'silver', material: 'metal' })
      m.box('boot button', [0.42, 0.22, 0.32], [-0.75, top + 0.11, 2.2], { color: BENCH.black, material: 'plastic' })
      m.box('reset button', [0.42, 0.22, 0.32], [0.75, top + 0.11, 2.2], { color: BENCH.black, material: 'plastic' })
      m.box('regulator', [0.65, 0.16, 0.36], [0.2, top + 0.08, 1.2], { color: BENCH.black, material: 'plastic' })
    }
  },
  uno: {
    title: 'Uno-style board',
    about: 'an Uno-style 5 V board: female headers along both long edges (digital 0–13 on one, power and A0–A5 on the other), USB-B and a power jack at one end',
    size: [6.86, 0.16, 5.33], pcb: BENCH.pcbNavy, rest: 0.2,
    usb: { at: [-3.8, 0.91, -1.3], toward: [-1, 0, 0] }, light: [0.2, -1.7],
    // Header places from the board's lower-left corner in inches (the shield layout, near the real one): digital 0–7
    // and 8–13 along the far edge with the odd 0.16-inch gap between 7 and 8; power and A0–A5 along the near edge.
    headers: [
      { name: 'digital 0-7', inch: [[2.6, 2.0], [1.9, 2.0]], pin: 'socket' },
      { name: 'digital 8-13', inch: [[1.74, 2.0], [0.84, 2.0]], pin: 'socket' },
      { name: 'power', inch: [[1.2, 0.1], [1.9, 0.1]], pin: 'socket' },
      { name: 'analog', inch: [[2.1, 0.1], [2.6, 0.1]], pin: 'socket' }
    ],
    build (m, look) {
      const top = look.rest + look.size[1]
      m.box('usb jack', [1.6, 1.1, 1.2], [-3.0, top + 0.55, -1.3], { color: 'silver', material: 'metal' })
      m.box('power jack', [1.4, 1.1, 0.9], [-2.9, top + 0.55, 1.3], { color: BENCH.black, material: 'plastic' })
      m.box('chip', [3.55, 0.36, 0.75], [1.05, top + 0.18, 0.95], { color: BENCH.black, material: 'plastic' })
      m.box('reset button', [0.6, 0.3, 0.6], [-1.6, top + 0.15, -2.0], { color: '#c0392b', material: 'plastic' })
      m.box('crystal', [0.9, 0.35, 0.36], [-0.6, top + 0.18, 0.4], { color: 'silver', material: 'metal' })
    }
  },
  pi: {
    title: 'Pi-style single-board computer',
    about: 'a credit-card single-board computer with a 40-pin header (2 rows of 20) along one long edge; USB and network ports at one end',
    size: [8.5, 0.16, 5.6], pcb: BENCH.pcbGreen, rest: 0.3,
    usb: { at: [1.5, 0.62, -2.88], toward: [0, 0, -1] }, light: [3.75, 1.3], // USB-C power on the far edge
    // Pin 1 at the end away from the ports (here +x, the ports facing left, away from the breadboard); odd pins on
    // the inner row, even pins on the board's edge.
    headers: [{ name: 'GPIO', pairs: true, x0: 3.41, dx: -P, zOdd: 2.319, zEven: 2.573, pin: 'male' }],
    build (m, look) {
      const top = look.rest + look.size[1]
      m.box('processor', [1.5, 0.22, 1.5], [0.2, top + 0.11, 0], { color: 'silver', material: 'brushed-metal' })
      m.box('memory', [1.2, 0.14, 1.0], [1.9, top + 0.07, -0.3], { color: BENCH.black, material: 'plastic' })
      m.box('usb ports', [1.75, 1.55, 1.35], [-3.55, top + 0.78, 1.6], { color: 'silver', material: 'metal' })
      m.box('usb ports', [1.75, 1.55, 1.35], [-3.55, top + 0.78, -0.2], { color: 'silver', material: 'metal' })
      m.box('network jack', [2.1, 1.35, 1.6], [-3.4, top + 0.68, -1.95], { color: 'silver', material: 'metal' })
      m.box('power jack', [0.9, 0.32, 0.75], [1.5, top + 0.16, -2.5], { color: 'silver', material: 'metal' })
      m.box('video jack', [0.65, 0.3, 0.75], [-0.2, top + 0.15, -2.5], { color: 'silver', material: 'metal' })
      m.box('video jack', [0.65, 0.3, 0.75], [-1.5, top + 0.15, -2.5], { color: 'silver', material: 'metal' })
    }
  },
  pico: {
    title: 'Pico-style board',
    about: 'a small 40-pin microcontroller board (20 pins down each long side, 0.7 inch apart; micro-USB at one end)',
    size: [2.1, 0.1, 5.1], pcb: BENCH.pcbGreen, rest: 0.25,
    usb: { at: [0, 0.49, -2.58], toward: [0, 0, -1] }, light: [-0.55, -1.75],
    // Pins 1–20 down the left side from the USB end, 21–40 up the right side back to it.
    headers: [{ name: 'left', x: -0.889, z0: -9.5 * P, dz: P, pin: 'stub' }, { name: 'right', x: 0.889, z0: 9.5 * P, dz: -P, pin: 'stub' }],
    build (m, look) {
      const top = look.rest + look.size[1]
      m.box('chip', [0.7, 0.1, 0.7], [0, top + 0.05, 0.1], { color: BENCH.black, material: 'plastic' })
      m.box('flash', [0.5, 0.1, 0.4], [-0.3, top + 0.05, 1.2], { color: BENCH.black, material: 'plastic' })
      m.box('usb jack', [0.75, 0.28, 0.55], [0, top + 0.14, -2.3], { color: 'silver', material: 'metal' })
      m.box('boot button', [0.42, 0.25, 0.36], [0.35, top + 0.12, -1.2], { color: '#f2f0ea', material: 'plastic' })
    }
  }
})
export const BOARD_KINDS = Object.freeze(Object.keys(BOARDS))

/**
 * Every pin of a board in its own frame: [{ name, header, index, local: [x, y, z] (the top of the pin, where a jumper
 * seats), role, volts? }], in the order the board's pin table lists them.
 */
export function boardPins (kind) {
  const look = BOARDS[kind]
  const table = BOARD_PINS[kind]
  const top = look.rest + look.size[1]
  const out = []
  look.headers.forEach((header, h) => {
    const names = table.headers[h]
    const seat = header.pin === 'socket' ? top + 0.85 : header.pin === 'male' ? top + 0.85 : top + 0.15
    names.forEach((pin, k) => {
      let local
      if (header.pairs) {
        const column = Math.floor(k / 2)
        local = [header.x0 + header.dx * column, seat, k % 2 === 0 ? header.zOdd : header.zEven]
      } else if (header.inch) {
        const [[x0, y0], [x1, y1]] = header.inch
        const t = names.length > 1 ? k / (names.length - 1) : 0
        const ix = x0 + (x1 - x0) * t
        const iy = y0 + (y1 - y0) * t
        local = [ix * 2.54 - look.size[0] / 2, seat, -(iy * 2.54 - look.size[2] / 2)]
      } else local = [header.x, seat, header.z0 + header.dz * k]
      out.push({ ...pin, header: header.name, index: k + 1, local: v3r(local) })
    })
  })
  return out
}

/** The plain parts that draw a board at `frame` ({ at, yaw }). */
export function buildBoard (kind, m) {
  const look = BOARDS[kind]
  const [w, t, d] = look.size
  m.box('pcb', [w, t, d], [0, look.rest + t / 2, 0], { color: look.pcb, material: 'matte', round: 0.08 })
  const pins = boardPins(kind)
  const top = look.rest + t
  look.headers.forEach((header, h) => {
    const own = pins.filter(pin => pin.header === header.name)
    if (!own.length) return
    const first = own[0].local
    const last = own[own.length - 1].local
    const mid = [(first[0] + last[0]) / 2, 0, (first[2] + last[2]) / 2]
    const alongX = Math.abs(last[0] - first[0]) > Math.abs(last[2] - first[2])
    const span = (alongX ? Math.abs(last[0] - first[0]) : Math.abs(last[2] - first[2])) + P
    if (header.pin === 'socket') {
      // A female header: one black strip, a dark socket in it for each pin.
      m.box(`header ${h + 1}`, alongX ? [span, 0.85, P] : [P, 0.85, span], [mid[0], top + 0.425, mid[2]], { color: BENCH.black, material: 'plastic', round: 0.02 })
    } else if (header.pin === 'male' && header.pairs) {
      m.box(`header ${h + 1}`, [span, 0.25, 2 * P], [mid[0], top + 0.125, (header.zOdd + header.zEven) / 2], { color: BENCH.black, material: 'plastic', round: 0.02 })
    } else {
      // Pins soldered from below: the plastic strip under the board, the pins' ends showing on top.
      m.box(`strip ${h + 1}`, alongX ? [span, look.rest, P] : [P, look.rest, span], [mid[0], look.rest / 2, mid[2]], { color: BENCH.black, material: 'plastic', round: 0.02 })
    }
    // The pins (or sockets) as one row: a part repeated along the header, every 0.1 inch.
    const step = own.length > 1 ? [0, 1, 2].map(a => r3((last[a] - first[a]) / (own.length - 1))) : [0, 0, 0]
    const stepWorld = m.at(step).map((v, a) => r3(v - m.at([0, 0, 0])[a]))
    if (header.pairs) {
      const odd = own.filter((_, k) => k % 2 === 0)
      const even = own.filter((_, k) => k % 2 === 1)
      const pairStep = odd.length > 1 ? m.at([odd[1].local[0] - odd[0].local[0], 0, 0]).map((v, a) => r3(v - m.at([0, 0, 0])[a])) : [0, 0, 0]
      for (const [row, list] of [['odd pins', odd], ['even pins', even]]) {
        m.cylinder(row, 0.034, 0.6, [list[0].local[0], top + 0.25 + 0.3, list[0].local[2]], { color: BENCH.gold, material: 'metal', wire: 'none', repeat: { count: list.length, step: pairStep } })
      }
    } else if (header.pin === 'socket') {
      m.box(`sockets ${h + 1}`, [0.1, 0.02, 0.1], [first[0], top + 0.855, first[2]], { shape: 'wedge', color: '#0d0e10', material: 'matte', wire: 'none', repeat: { count: own.length, step: stepWorld } })
    } else {
      m.cylinder(`pins ${h + 1}`, 0.036, 0.17, [first[0], top + 0.075, first[2]], { color: BENCH.gold, material: 'metal', wire: 'none', repeat: { count: own.length, step: stepWorld } })
    }
  })
  look.build(m, look)
}

// ——— the breadboard's parts ————————————————————————————————————————————————————————————————————————————————————
export function buildBreadboard (m) {
  const h = BB.height
  m.box('body', [BB.length, h, BB.width], [0, h / 2, 0], { color: BENCH.plastic, material: 'matte', round: 0.06 })
  m.box('channel', [BB.length - 0.5, 0.012, 2 * P * 0.9], [0, h + 0.002, 0], { color: BENCH.channel, material: 'matte', wire: 'none' })
  // The holes of each half: one hole, five across (repeat) and thirty along (a line of copies a pitch apart). A hole is
  // a flat wedge (24 points; a box is hundreds, and there are four hundred holes).
  const line = { count: BB.rows, area: [r3((BB.rows - 1) * P), 0.1], formation: 'line', keep: [r3(P), r3(P)] }
  const step = m.at([0, 0, -P]).map((v, a) => r3(v - m.at([0, 0, 0])[a]))
  m.box('holes a-e', [0.1, 0.016, 0.1], [0, h + 0.004, BB.columnZ.a * P], { shape: 'wedge', color: BENCH.hole, material: 'matte', wire: 'none', repeat: { count: 5, step }, spread: line })
  m.box('holes f-j', [0.1, 0.016, 0.1], [0, h + 0.004, BB.columnZ.f * P], { shape: 'wedge', color: BENCH.hole, material: 'matte', wire: 'none', repeat: { count: 5, step }, spread: line })
  // Each rail: five holes a pitch apart (repeat), in five groups six pitches apart (a line of copies).
  const groups = { count: 5, area: [r3(24 * P), 0.1], formation: 'line', keep: [r3(6 * P), r3(6 * P)] }
  const along = m.at([P, 0, 0]).map((v, a) => r3(v - m.at([0, 0, 0])[a]))
  for (const [rail, z] of Object.entries(BB.rails)) {
    m.box(`rail ${rail}`, [0.1, 0.016, 0.1], [-2 * P, h + 0.004, z * P], { shape: 'wedge', color: BENCH.hole, material: 'matte', wire: 'none', repeat: { count: 5, step: along }, spread: groups })
  }
  // The rails' lines: red beside each + rail (outside it), blue beside each − rail (inside it).
  const lineLength = 25 * P + 4 * P + P
  m.box('red line top', [lineLength, 0.01, 0.04], [0, h + 0.002, (BB.rails['top+'] - 0.6) * P], { color: BENCH.red, material: 'matte', wire: 'none' })
  m.box('blue line top', [lineLength, 0.01, 0.04], [0, h + 0.002, (BB.rails['top-'] + 0.6) * P], { color: BENCH.blue, material: 'matte', wire: 'none' })
  m.box('blue line bottom', [lineLength, 0.01, 0.04], [0, h + 0.002, (BB.rails['bottom-'] - 0.6) * P], { color: BENCH.blue, material: 'matte', wire: 'none' })
  m.box('red line bottom', [lineLength, 0.01, 0.04], [0, h + 0.002, (BB.rails['bottom+'] + 0.6) * P], { color: BENCH.red, material: 'matte', wire: 'none' })
}

// ——— parts that go into holes ——————————————————————————————————————————————————————————————————————————————————
// Each has its pins in order (`into: "e10"` puts the first pin there and the others at `footprint`, in rows and columns
// from it; `into: ["e10", "e11"]` names each pin's hole), a few words for the model, and what it is to the circuit.
// `seats`: the holes' tops (circuit frame) in pin order; `s`: the breadboard's top (y).

/** A leg from a point under a body down into a hole (a little way in), bent to reach it. */
function leg (m, role, from, hole, radius = 0.025, fields = {}) {
  const above = [hole[0], hole[1] + 0.12, hole[2]]
  const pts = Math.hypot(from[0] - hole[0], from[2] - hole[2]) < 0.02 ? [from, [hole[0], hole[1] - 0.1, hole[2]]] : [from, above, [hole[0], hole[1] - 0.1, hole[2]]]
  return m.add(role, { shape: 'tube', radius: r3(radius), path: pts.map(v3r), color: BENCH.tin, material: 'metal', ...fields })
}
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
const yawOf = (a, b) => Math.atan2(-(b[2] - a[2]), b[0] - a[0]) * DEG // the yaw that turns +x from a toward b

export const PARTS = Object.freeze({
  led: {
    title: 'LED',
    about: 'a 5 mm LED: anode (+, the long leg) and cathode (−, the short leg) in two holes next to each other; color red|yellow|green|blue|white|orange',
    place: 'holes', pins: ['anode', 'cathode'], footprint: [[0, 0], [1, 0]],
    aliases: { '+': 'anode', a: 'anode', long: 'anode', 'long leg': 'anode', '-': 'cathode', '−': 'cathode', k: 'cathode', short: 'cathode', 'short leg': 'cathode' },
    build (m, { seats, node }) {
      const look = LED_COLORS[ledColor(node.color)]
      const c = mid(seats[0], seats[1])
      const base = c[1] + 0.62
      // The body in one turn of a profile: the flange, the barrel, the dome.
      m.add('body', { shape: 'lathe', profile: [[0, 0], [0.29, 0], [0.29, 0.1], [0.25, 0.1], [0.25, 0.58], [0.23, 0.7], [0.18, 0.79], [0.1, 0.84], [0, 0.86]], smooth: true, at: v3r([c[0], base, c[2]]), color: look.body, material: 'plastic' })
      const half = 0.127
      const toward = seat => {
        const d = Math.hypot(seat[0] - c[0], seat[2] - c[2]) || 1
        const s = Math.min(half, d) / d
        return v3r([c[0] + (seat[0] - c[0]) * s, base, c[2] + (seat[2] - c[2]) * s])
      }
      // The anode is the long leg: it has a little kink above the board.
      const a = toward(seats[0])
      const kink = [a[0] + (seats[0][0] - a[0]) * 0.5 - 0.05, c[1] + 0.32, a[2] + (seats[0][2] - a[2]) * 0.5]
      m.add('anode leg', { shape: 'tube', radius: 0.025, path: [a, v3r([a[0], c[1] + 0.42, a[2]]), v3r(kink), v3r([seats[0][0], c[1] + 0.14, seats[0][2]]), v3r([seats[0][0], c[1] - 0.1, seats[0][2]])], color: BENCH.tin, material: 'metal' })
      leg(m, 'cathode leg', toward(seats[1]), seats[1])
    },
    // Lit: a glowing dome a little larger than the body.
    works (m, { seats, node }) {
      const look = LED_COLORS[ledColor(node.color)]
      const c = mid(seats[0], seats[1])
      return [m.add('light', { shape: 'sphere', size: [0.62, 0.95, 0.62], at: v3r([c[0], c[1] + 1.06, c[2]]), color: look.light, material: 'glow', move: { type: 'pulse', amount: 0.05, period: 1.6, glow: true } })]
    },
    electrical: { kind: 'led' }
  },
  resistor: {
    title: 'resistor',
    about: 'a resistor, ohms: 220 (its colour bands follow); legs four holes apart by default, or into: ["c11", "bottom-"] for each leg (across to a rail)',
    place: 'holes', pins: ['1', '2'], footprint: [[0, 0], [4, 0]],
    aliases: { a: '1', b: '2', left: '1', right: '2' },
    build (m, { seats, node }) {
      const ohms = readOhms(node.ohms) ?? 220
      const [s0, s1] = seats
      const flat = Math.hypot(s1[0] - s0[0], s1[2] - s0[2])
      const bands = bandsFor(ohms)
      const color = '#d8c39a'
      if (flat >= 0.75) {
        // Lying down between its holes, its legs bent down into them.
        const y = Math.max(s0[1], s1[1]) + 0.3
        const c = mid(s0, s1)
        const u = [(s1[0] - s0[0]) / flat, 0, (s1[2] - s0[2]) / flat]
        const along = t => v3r([c[0] + u[0] * t, y, c[2] + u[2] * t])
        m.add('body', { shape: 'capsule', radius: 0.09, between: [along(-0.2), along(0.2)], color, material: 'matte' })
        ;[-0.2, -0.1, 0.0, 0.18].forEach((t, k) => m.add(`band ${k + 1}`, { shape: 'cylinder', radius: 0.097, between: [along(t - 0.025), along(t + 0.025)], color: bands[k].color, material: 'matte', wire: 'none' }))
        for (const [k, seat] of [[0, s0], [1, s1]]) {
          const end = along(k ? 0.27 : -0.27)
          m.add(`leg ${k + 1}`, { shape: 'tube', radius: 0.022, path: [end, v3r([seat[0] - u[0] * (k ? -0.02 : 0.02), y, seat[2] - u[2] * (k ? -0.02 : 0.02)]), v3r([seat[0], seat[1] + 0.1, seat[2]]), v3r([seat[0], seat[1] - 0.1, seat[2]])], color: BENCH.tin, material: 'metal' })
        }
      } else {
        // Standing up over its first hole, the second leg bent over the top and down (holes close together).
        const y0 = s0[1] + 0.25
        m.add('body', { shape: 'capsule', radius: 0.09, between: [v3r([s0[0], y0 + 0.1, s0[2]]), v3r([s0[0], y0 + 0.5, s0[2]])], color, material: 'matte' })
        ;[0.5, 0.4, 0.3, 0.12].forEach((t, k) => m.add(`band ${k + 1}`, { shape: 'cylinder', radius: 0.097, between: [v3r([s0[0], y0 + t - 0.025 + 0.1, s0[2]]), v3r([s0[0], y0 + t + 0.025 + 0.1, s0[2]])], color: bands[k].color, material: 'matte', wire: 'none' }))
        m.add('leg 1', { shape: 'tube', radius: 0.022, path: [v3r([s0[0], y0, s0[2]]), v3r([s0[0], s0[1] - 0.1, s0[2]])], color: BENCH.tin, material: 'metal' })
        m.add('leg 2', { shape: 'tube', radius: 0.022, path: [v3r([s0[0], y0 + 0.69, s0[2]]), v3r([s0[0], y0 + 0.9, s0[2]]), v3r([(s0[0] + s1[0]) / 2, y0 + 0.9, (s0[2] + s1[2]) / 2]), v3r([s1[0], y0 + 0.75, s1[2]]), v3r([s1[0], s1[1] - 0.1, s1[2]])], color: BENCH.tin, material: 'metal' })
      }
    },
    electrical: { kind: 'resistor' }
  },
  button: {
    title: 'push button',
    about: 'a 6 mm push button across the middle channel: into: "e10" puts its legs in e10, f10 (joined) and e12, f12 (joined); pressing joins row 10 to row 12',
    place: 'holes', pins: ['1a', '1b', '2a', '2b'], straddle: true,
    aliases: { '1': '1a', '2': '2a', a: '1a', b: '2a', in: '1a', out: '2a' },
    build (m, { seats }) {
      const c = [(seats[0][0] + seats[2][0]) / 2, seats[0][1], (seats[0][2] + seats[1][2]) / 2]
      const yaw = yawOf(seats[0], seats[2])
      const body = m.add('body', { shape: 'box', size: [0.6, 0.34, 0.6], round: 0.03, at: v3r([c[0], c[1] + 0.12 + 0.17, c[2]]), ...(Math.abs(yaw) > 1e-6 ? { turn: [0, r3(yaw), 0] } : {}), color: BENCH.black, material: 'plastic' })
      m.add('plate', { shape: 'box', size: [0.62, 0.03, 0.62], round: 0.005, at: v3r([c[0], c[1] + 0.475, c[2]]), ...(body.turn ? { turn: body.turn } : {}), color: 'silver', material: 'metal' })
      m.add('cap', { shape: 'cylinder', radius: 0.17, height: 0.18, at: v3r([c[0], c[1] + 0.58, c[2]]), color: '#3a3e46', material: 'plastic' })
      seats.forEach((seat, k) => {
        const inner = [c[0] + (seat[0] - c[0]) * 0.75, c[1] + 0.14, c[2] + (seat[2] - c[2]) * 0.62]
        leg(m, `leg ${k + 1}`, v3r(inner), seat, 0.03)
      })
    },
    // Pressed on the closing beat: a fingertip comes down onto the cap and stays.
    works (m, { seats }) {
      const c = [(seats[0][0] + seats[2][0]) / 2, seats[0][1], (seats[0][2] + seats[1][2]) / 2]
      return [m.add('finger', { shape: 'capsule', radius: 0.3, length: 1.1, at: v3r([c[0], c[1] + 0.67 + 0.3 + 0.55, c[2]]), color: '#d9a98a', material: 'matte', move: { type: 'advance', path: [[0, 1.8, 0], [0, 0, 0]], period: 0.7 } })]
    },
    electrical: { kind: 'button' }
  },
  pot: {
    title: 'potentiometer',
    about: 'a knob (potentiometer): three legs in a row, an end, the wiper (middle) and the other end',
    place: 'holes', pins: ['1', 'wiper', '2'], footprint: [[0, 0], [1, 0], [2, 0]],
    aliases: { w: 'wiper', middle: 'wiper', out: 'wiper', signal: 'wiper', left: '1', right: '2', end1: '1', end2: '2' },
    build (m, { seats }) {
      const c = seats[1]
      m.add('body', { shape: 'box', size: [0.95, 0.42, 0.95], round: 0.05, at: v3r([c[0], c[1] + 0.25 + 0.21, c[2] - 0.2]), color: '#2d5a9b', material: 'plastic' })
      m.add('dial', { shape: 'cylinder', radius: 0.36, height: 0.14, at: v3r([c[0], c[1] + 0.74, c[2] - 0.2]), color: '#eeeae2', material: 'plastic' })
      m.add('slot', { shape: 'box', size: [0.5, 0.03, 0.08], at: v3r([c[0], c[1] + 0.82, c[2] - 0.2]), color: '#3a3e46', material: 'matte', wire: 'none' })
      seats.forEach((seat, k) => leg(m, `leg ${k + 1}`, v3r([seat[0], c[1] + 0.26, seat[2] - 0.05]), seat, 0.03))
    },
    electrical: { kind: 'pot' }
  },
  buzzer: {
    title: 'buzzer',
    about: 'an active buzzer: + (the long leg) and − three holes apart',
    place: 'holes', pins: ['+', '-'], footprint: [[0, 0], [3, 0]],
    aliases: { positive: '+', long: '+', negative: '-', '−': '-', short: '-', gnd: '-' },
    build (m, { seats }) {
      const c = mid(seats[0], seats[1])
      m.add('body', { shape: 'cylinder', radius: 0.6, height: 0.95, round: 0.05, at: v3r([c[0], c[1] + 0.2 + 0.475, c[2]]), color: BENCH.black, material: 'plastic' })
      m.add('sound hole', { shape: 'cylinder', radius: 0.1, height: 0.02, at: v3r([c[0], c[1] + 1.16, c[2]]), color: '#0d0e10', material: 'matte', wire: 'none' })
      seats.forEach((seat, k) => leg(m, `leg ${k + 1}`, v3r([c[0] + (seat[0] - c[0]) * 0.6, c[1] + 0.2, c[2] + (seat[2] - c[2]) * 0.6]), seat))
    },
    // Sounding: rings of sound swelling over it.
    works (m, { seats }) {
      const c = mid(seats[0], seats[1])
      return [0, 1].map(k => m.add(`sound ${k + 1}`, { shape: 'torus', radius: 0.45 + k * 0.3, tube: 0.03, turn: [90, 0, 0], at: v3r([c[0], c[1] + 1.4 + k * 0.25, c[2]]), color: '#ffd24a', material: 'glow', move: { type: 'pulse', amount: 0.3, period: 0.5, phase: k * 0.5, glow: true } }))
    },
    electrical: { kind: 'buzzer' }
  },
  'temperature-sensor': {
    title: 'temperature sensor',
    about: 'a temperature and humidity sensor, four legs in a row: VCC, DATA, NC (not used), GND',
    place: 'holes', pins: ['VCC', 'DATA', 'NC', 'GND'], footprint: [[0, 0], [1, 0], [2, 0], [3, 0]],
    aliases: { '+': 'VCC', vdd: 'VCC', power: 'VCC', out: 'DATA', signal: 'DATA', sda: 'DATA', '-': 'GND', '−': 'GND', ground: 'GND' },
    build (m, { seats }) {
      const c = mid(seats[0], seats[3])
      const yaw = yawOf(seats[0], seats[3])
      const turn = Math.abs(yaw) > 1e-6 ? { turn: [0, r3(yaw), 0] } : {}
      m.add('case', { shape: 'box', size: [1.5, 2.0, 0.55], round: 0.06, at: v3r([c[0], c[1] + 0.35 + 1.0, c[2]]), ...turn, color: '#eeeae2', material: 'plastic' })
      m.add('grille', { shape: 'box', size: [1.1, 1.3, 0.04], round: 0.02, at: v3r([c[0], c[1] + 0.35 + 1.15, c[2] + 0.28]), ...turn, color: '#c8c3ba', material: 'matte' })
      seats.forEach((seat, k) => leg(m, `leg ${k + 1}`, v3r([seat[0], c[1] + 0.36, seat[2]]), seat))
    },
    works (m, { seats, node }) {
      const c = mid(seats[0], seats[3])
      return [m.add('reading', { shape: 'sphere', radius: 0.12, at: v3r([c[0] + 0.55, c[1] + 2.15, c[2] + 0.3]), color: '#4cff6a', material: 'glow', label: String(node.reading || '22.5 °C').slice(0, 24), move: { type: 'pulse', amount: 0.2, period: 1.2, glow: true } })]
    },
    electrical: { kind: 'module', power: 'VCC', ground: 'GND', outputs: ['DATA'], volts: [3.3, 6] }
  },
  'distance-sensor': {
    title: 'ultrasonic distance sensor',
    about: 'an ultrasonic distance sensor standing up, four legs in a row: VCC, Trig, Echo, GND; it needs 5 V and its Echo gives 5 V back',
    place: 'holes', pins: ['VCC', 'Trig', 'Echo', 'GND'], footprint: [[0, 0], [1, 0], [2, 0], [3, 0]],
    aliases: { '+': 'VCC', '5v': 'VCC', trigger: 'Trig', '-': 'GND', '−': 'GND', ground: 'GND' },
    build (m, { seats }) {
      const c = mid(seats[0], seats[3])
      const yaw = yawOf(seats[0], seats[3])
      const turn = Math.abs(yaw) > 1e-6 ? { turn: [0, r3(yaw), 0] } : {}
      const f = (dx, dy, dz) => { const a = yaw / DEG; return v3r([c[0] + dx * Math.cos(a) + dz * Math.sin(a), c[1] + dy, c[2] - dx * Math.sin(a) + dz * Math.cos(a)]) }
      m.add('board', { shape: 'box', size: [4.5, 2.0, 0.16], round: 0.04, at: f(0, 0.45 + 1.0, -0.12), ...turn, color: '#2d5a9b', material: 'matte' })
      for (const side of [-1, 1]) {
        m.add(side < 0 ? 'left eye' : 'right eye', { shape: 'cylinder', radius: 0.8, between: [f(side * 1.3, 1.45, -0.04), f(side * 1.3, 1.45, 1.2)], color: 'silver', material: 'brushed-metal' })
        m.add(side < 0 ? 'left mesh' : 'right mesh', { shape: 'cylinder', radius: 0.62, between: [f(side * 1.3, 1.45, 1.2), f(side * 1.3, 1.45, 1.24)], color: '#3a3e46', material: 'matte' })
      }
      m.add('header', { shape: 'box', size: [4 * P, 0.25, P], at: f(0, 0.33, 0), ...turn, color: BENCH.black, material: 'plastic' })
      seats.forEach((seat, k) => leg(m, `leg ${k + 1}`, v3r([seat[0], c[1] + 0.22, seat[2]]), seat))
    },
    works (m, { seats, node }) {
      const c = mid(seats[0], seats[3])
      const yaw = yawOf(seats[0], seats[3]) / DEG
      const out = [-Math.sin(yaw) * 0 + Math.sin(yaw), 0, Math.cos(yaw)] // the way it looks: its own +z
      return [0, 1, 2].map(k => m.add(`ping ${k + 1}`, { shape: 'torus', radius: 0.5 + k * 0.35, tube: 0.03, at: v3r([c[0] + out[0] * (1.6 + k * 0.6), c[1] + 1.45, c[2] + out[2] * (1.6 + k * 0.6)]), color: '#5fd3ff', material: 'glow', move: { type: 'pulse', amount: 0.25, period: 0.9, phase: k / 3, glow: true } }))
        .concat([m.add('reading', { shape: 'sphere', radius: 0.12, at: v3r([c[0], c[1] + 2.7, c[2]]), color: '#4cff6a', material: 'glow', label: String(node.reading || '14 cm').slice(0, 24) })])
    },
    electrical: { kind: 'module', power: 'VCC', ground: 'GND', outputs: ['Echo'], inputs: ['Trig'], volts: [4.5, 5.5], outputVolts: 'supply' }
  },
  'motion-sensor': {
    title: 'motion sensor',
    about: 'a passive infrared motion sensor under a white dome, three legs in a row: VCC, OUT, GND; its OUT gives 3.3 V',
    place: 'holes', pins: ['VCC', 'OUT', 'GND'], footprint: [[0, 0], [1, 0], [2, 0]],
    aliases: { '+': 'VCC', '5v': 'VCC', signal: 'OUT', data: 'OUT', '-': 'GND', '−': 'GND', ground: 'GND' },
    build (m, { seats }) {
      const c = seats[1]
      const yaw = yawOf(seats[0], seats[2])
      const turn = Math.abs(yaw) > 1e-6 ? { turn: [0, r3(yaw), 0] } : {}
      m.add('board', { shape: 'box', size: [3.2, 0.16, 2.4], round: 0.05, at: v3r([c[0], c[1] + 1.1, c[2]]), ...turn, color: '#2b6a3a', material: 'matte' })
      m.add('dome', { shape: 'sphere', size: [2.3, 2.0, 2.3], at: v3r([c[0], c[1] + 1.18, c[2]]), color: '#f2f0ea', material: 'paper' })
      m.add('header', { shape: 'box', size: [3 * P, 0.25, P], at: v3r([c[0], c[1] + 0.9, c[2]]), ...turn, color: BENCH.black, material: 'plastic' })
      seats.forEach((seat, k) => leg(m, `leg ${k + 1}`, v3r([seat[0], c[1] + 0.85, seat[2]]), seat))
    },
    works (m, { seats, node }) {
      const c = seats[1]
      return [m.add('reading', { shape: 'sphere', radius: 0.14, at: v3r([c[0] + 1.3, c[1] + 1.3, c[2] + 0.9]), color: '#ff4a3a', material: 'glow', label: String(node.reading || 'motion!').slice(0, 24), move: { type: 'pulse', amount: 0.3, period: 0.8, glow: true } })]
    },
    electrical: { kind: 'module', power: 'VCC', ground: 'GND', outputs: ['OUT'], volts: [4.5, 20], outputVolts: 3.3 }
  },
  // ——— on the bench —————————————————————————————————————————————————————————————————————————————————————————————
  servo: {
    title: 'micro servo',
    about: 'a micro servo on the bench, its three-wire cable ending in a plug: GND (brown), V+ (red), signal (orange); it wants 4.8–6 V',
    place: 'bench', pins: ['GND', 'V+', 'signal'],
    aliases: { '-': 'GND', '−': 'GND', brown: 'GND', ground: 'GND', '+': 'V+', vcc: 'V+', '5v': 'V+', power: 'V+', red: 'V+', sig: 'signal', pwm: 'signal', orange: 'signal', s: 'signal' },
    bench: { slot: [6.2, 0, -1.2], size: [3.2, 2.9, 1.25] },
    // Its plug stands up on the bench (sockets upward) a little way in front of it, toward the breadboard.
    pinsLocal: [[-1.6 - P, 0.95, 1.9], [-1.6, 0.95, 1.9], [-1.6 + P, 0.95, 1.9]],
    build (m) {
      m.box('body', [2.3, 2.25, 1.22], [0, 1.125, 0], { color: '#2d5a9b', material: 'plastic', round: 0.05 })
      m.box('tabs', [3.2, 0.25, 1.22], [0, 1.6, 0], { color: '#2d5a9b', material: 'plastic', round: 0.03 })
      m.cylinder('turret', 0.6, 0.35, [-0.55, 2.42, 0], { color: '#2d5a9b', material: 'plastic' })
      m.cylinder('shaft', 0.24, 0.3, [-0.55, 2.74, 0], { color: '#eeeae2', material: 'plastic' })
      const colours = ['#7a4e2c', '#c0392b', '#e07b24']
      ;[-1, 0, 1].forEach((k, i) => m.tube(['brown wire', 'red wire', 'orange wire'][i], 0.05, [[1.15, 0.4, k * 0.1], [1.4, 0.15, k * 0.1 + 0.3], [0.2, 0.08, 1.2 + k * 0.05], [-1.6 + k * P, 0.08, 1.75], [-1.6 + k * P, 0.25, 1.9]], { color: colours[i], material: 'rubber' }))
      m.box('plug', [3 * P + 0.05, 0.7, 0.3], [-1.6, 0.6, 1.9], { color: BENCH.black, material: 'plastic', round: 0.02 })
    },
    // Turning: the horn (a double arm on the shaft) comes on and swings round a quarter turn.
    works (m) {
      return [m.box('horn', [2.4, 0.12, 0.36], [-0.55, 2.95, 0], { color: '#eeeae2', material: 'plastic', round: 0.1, move: { type: 'pivot', axis: 'y', angle: 90, period: 1.2, delay: 0.4 } })]
    },
    electrical: { kind: 'servo', power: 'V+', ground: 'GND', inputs: ['signal'], volts: [4.8, 6] }
  },
  motor: {
    title: 'DC motor',
    about: 'a small DC motor on the bench, two leads: + (red) and − (black); a GPIO pin cannot drive it, a transistor or a driver can',
    place: 'bench', pins: ['+', '-'],
    aliases: { red: '+', positive: '+', black: '-', '−': '-', negative: '-' },
    bench: { slot: [6.2, 0, 2.2], size: [3.4, 2.0, 2.0] },
    pinsLocal: [[-1.9, 0.45, -0.25], [-1.9, 0.45, 0.25]],
    build (m) {
      // Lying along x, its shaft out of the right end.
      m.rod('can', 'cylinder', 0.95, [-1.25, 0.95, 0], [1.25, 0.95, 0], { color: 'silver', material: 'brushed-metal', round: 0.08 })
      m.rod('end cap', 'cylinder', 0.75, [-1.45, 0.95, 0], [-1.25, 0.95, 0], { color: BENCH.black, material: 'plastic' })
      m.rod('shaft', 'cylinder', 0.08, [1.25, 0.95, 0], [1.95, 0.95, 0], { color: BENCH.tin, material: 'metal' })
      m.tube('red lead', 0.05, [[-1.45, 1.1, -0.25], [-1.75, 0.8, -0.25], [-1.9, 0.3, -0.25], [-1.9, 0.45, -0.25]], { color: '#c0392b', material: 'rubber' })
      m.tube('black lead', 0.05, [[-1.45, 1.1, 0.25], [-1.75, 0.8, 0.25], [-1.9, 0.3, 0.25], [-1.9, 0.45, 0.25]], { color: '#26282e', material: 'rubber' })
    },
    // Turning: a little two-bladed propeller on the shaft, spinning (about the shaft, x; no turn on the part).
    works (m) {
      return [m.box('propeller', [0.1, 2.6, 0.35], [2.0, 0.95, 0], { color: '#e07b24', material: 'plastic', round: 0.08, move: { type: 'spin', axis: 'x', speed: 3 } })]
    },
    electrical: { kind: 'motor' }
  },
  battery: {
    title: 'battery pack',
    about: 'a battery holder on the bench, volts 3 (2 AA), 4.5, 6 (4 AA) or 9; two leads: + (red) and − (black)',
    place: 'bench', pins: ['+', '-'],
    aliases: { red: '+', positive: '+', vcc: '+', black: '-', '−': '-', negative: '-', gnd: '-' },
    bench: { slot: [0, 0, -6.2], size: [5.8, 1.6, 3.2] },
    pinsLocal: [[3.3, 0.45, -0.5], [3.3, 0.45, 0.5]],
    build (m, { node }) {
      const volts = Number(node.volts) || 6
      const cells = volts >= 9 ? 0 : Math.max(2, Math.min(4, Math.round(volts / 1.5)))
      if (!cells) {
        m.box('cell', [4.6, 1.6, 2.6], [0, 0.8, 0], { color: BENCH.black, material: 'plastic', round: 0.12 })
        m.cylinder('snap', 0.4, 0.4, [2.0, 1.8, 0], { color: 'silver', material: 'metal' })
      } else {
        m.box('holder', [5.8, 0.9, 0.8 * cells + 0.3], [0, 0.45, 0], { color: BENCH.black, material: 'plastic', round: 0.08 })
        for (let k = 0; k < cells; k++) {
          const z = (k - (cells - 1) / 2) * 0.8
          m.rod(`cell ${k + 1}`, 'cylinder', 0.36, [-2.5, 1.0, z], [2.5, 1.0, z], { color: k % 2 ? '#2d5a9b' : '#c0392b', material: 'satin', round: 0.05 })
        }
      }
      m.tube('red lead', 0.05, [[2.6, 0.6, -0.3], [3.0, 0.3, -0.45], [3.3, 0.25, -0.5], [3.3, 0.45, -0.5]], { color: '#c0392b', material: 'rubber' })
      m.tube('black lead', 0.05, [[2.6, 0.6, 0.3], [3.0, 0.3, 0.45], [3.3, 0.25, 0.5], [3.3, 0.45, 0.5]], { color: '#26282e', material: 'rubber' })
    },
    electrical: { kind: 'battery' }
  },
  usb: {
    title: 'USB cable',
    about: 'a USB cable into a board\'s USB jack (into: "<board>"): it powers the board',
    place: 'port', pins: [],
    build (m, { port }) {
      const [x, y, z] = port.at
      const d = port.toward
      const out = k => v3r([x + d[0] * k, y, z + d[2] * k])
      m.add('plug', { shape: 'box', size: Math.abs(d[0]) > 0.5 ? [1.4, 0.45, 0.75] : [0.75, 0.45, 1.4], round: 0.08, at: out(0.8), color: '#2b2e35', material: 'plastic' })
      const side = [d[2], 0, -d[0]]
      const far = out(1.5)
      m.add('cable', { shape: 'tube', radius: 0.14, path: [far, out(2.6), v3r([x + d[0] * 3.6 + side[0] * 0.6, 0.2, z + d[2] * 3.6 + side[2] * 0.6]), v3r([x + d[0] * 4.2 + side[0] * 2.2, 0.14, z + d[2] * 4.2 + side[2] * 2.2])], color: '#2b2e35', material: 'rubber' })
    },
    electrical: { kind: 'usb' }
  },
  wire: {
    title: 'jumper wire',
    about: 'a jumper wire from a pin to a pin: from "esp32:IO4" to "a10"; color red|black|yellow|green|blue|orange|white|purple',
    place: 'wire', pins: ['from', 'to'],
    electrical: { kind: 'wire' }
  }
})

/** Every kind a model may name, boards first. */
export const HARDWARE_KINDS = Object.freeze([...BOARD_KINDS, 'breadboard', ...Object.keys(PARTS)])
/** Kinds people say for them (a "dht22" is our temperature sensor, an "ultrasonic" the distance sensor). */
export const KIND_ALIASES = Object.freeze({
  'esp32-devkit': 'esp32', 'esp32-devkitc': 'esp32', devkit: 'esp32', esp: 'esp32', 'esp32 dev board': 'esp32',
  arduino: 'uno', 'arduino-uno': 'uno', 'uno-board': 'uno', raspberrypi: 'pi', 'raspberry-pi': 'pi', rpi: 'pi', sbc: 'pi',
  'pi-pico': 'pico', rp2040: 'pico',
  'half-breadboard': 'breadboard', protoboard: 'breadboard',
  'push-button': 'button', pushbutton: 'button', switch: 'button', 'tactile-switch': 'button',
  potentiometer: 'pot', knob: 'pot', trimmer: 'pot',
  temperature: 'temperature-sensor', 'temp-sensor': 'temperature-sensor', dht22: 'temperature-sensor', dht11: 'temperature-sensor', thermometer: 'temperature-sensor',
  distance: 'distance-sensor', ultrasonic: 'distance-sensor', 'hc-sr04': 'distance-sensor', sonar: 'distance-sensor',
  motion: 'motion-sensor', pir: 'motion-sensor', 'hc-sr501': 'motion-sensor',
  'micro-servo': 'servo', sg90: 'servo', 'dc-motor': 'motor', 'battery-pack': 'battery', batteries: 'battery',
  'usb-cable': 'usb', cable: 'usb', jumper: 'wire', 'jumper-wire': 'wire', lead: 'wire'
})

/** A kind as written → our kind, or null. */
export function readKind (value) {
  const text = String(value ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-')
  if (HARDWARE_KINDS.includes(text)) return text
  return KIND_ALIASES[text] || KIND_ALIASES[text.replace(/-/g, '')] || null
}
