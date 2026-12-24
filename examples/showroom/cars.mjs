// The cars' corner of the showroom: the Solvane on a turntable, its doors, bonnet and engine lid opening to a press; the same
// car pulled apart; and the rally car. `kit`: the showroom's own box(), group(), words(), board() and field();
// `simple`: the Solvanes get a cabin of plain shapes.
import { car } from '../cars/cars.mjs'
import { solvane } from '../solvane/solvane.mjs'
import { joined } from '../solvane/skins.mjs'

export const TABLE = { x: 0, z: 4.2, radius: 2.75, high: 0.26 }
const FLOAT = 0.3 // it hangs over the table, on purpose
const FINE = 0.002 // metres: from a step away it looks like the finest, at a third of the weight
const OPEN = 'Open the Solvane'

/** Without the writing on the tyres: letters a centimetre high, 260 parts a car. */
const plain = list => list.filter(part => !(/^Rim tyre/.test(part.name) && (part.shape === 'extrude' || part.group?.[0].shape === 'extrude'))).map(part => ({ ...part, name: part.name.replace(/\bseat\b/i, 'bucket'), ...(part.group && { group: plain(part.group) }) })) // a racing seat is lower than a chair: no matter for the walk's check of sizes
const lighter = (list, name) => joined(plain(list), name)
const apart = list => list.map(part => ({ ...part, name: `Loose ${part.name}`, ...(part.group && { group: apart(part.group) }) })) // two cars of one kind: no name twice

/** The car's own parts, moved out along the way they come off; what belongs to a piece goes with it. The belts are rolled up in their reels, and the doors' rubber seals are off. */
function pulledApart (simple) {
  const whole = solvane({ name: 'Solvane in pieces', lamps: 'off', fine: FINE, plain: simple }), [body, ...wheels] = whole.group, list = body.group[0].group.filter(part => !/^(Roof belt|Door seal)/.test(part.name)), left = new Set(list)
  const take = (name, by, pattern) => { const own = list.filter(part => left.has(part) && pattern.test(part.name)); own.forEach(part => left.delete(part)); return { name, at: by, group: apart(lighter(own, name)) } }
  const LIFT = 0.16
  const pieces = [
    take('Pulled roof', [0, 0.72, 0], /^(Roof|Pillar trim|Windscreen|Rear window|Quarter)/), take('Pulled door right', [0, 0, 0.8], /^Door right$/), take('Pulled door left', [0, 0, -0.8], /^Door left$/),
    take('Pulled bonnet', [0.25, 0.62, 0], /^Bonnet$/), take('Pulled engine lid', [-0.42, 0.62, 0], /^Engine lid$/), take('Pulled engine', [-0.12, 0.34, 0], /^(Engine block|Air box|Cam cover|Runner|Coil|Oil cap|Alternator|Belt pulley)/),
    take('Pulled headlamps', [0.42, 0.12, 0], /^Headlamp/), take('Pulled tail lamps', [-0.42, 0, 0], /^Tail/)
  ]
  return [
    { name: 'Solvane in pieces', at: [0, LIFT, 0], group: [...pieces, { name: 'Loose body', group: apart(lighter([...left], 'body')) }] },
    ...wheels.map(({ at: [x, y, z], ...wheel }) => ({ ...wheel, group: apart(lighter(wheel.group, wheel.name)), name: `Loose ${wheel.name.toLowerCase()}`, at: [x, y, z + Math.sign(z) * 0.5] })),
    { name: 'Body stands', shape: 'cylinder', radius: 0.05, height: 0.34, at: [0.62, 0.17, 0.55], mirror: 'z', repeat: { count: 2, step: [-1.3, 0, 0] }, color: '#8b929a', material: 'steel' }
  ]
}

export function carCorner ({ box, group, words, board, field, AMBER, CREAM, PLATE, simple = false }) {
  const { x, z, radius, high } = TABLE
  const round = (r, n = 144) => Array.from({ length: n }, (_, i) => [r * Math.cos(i / n * 2 * Math.PI), r * Math.sin(i / n * 2 * Math.PI)]), disc = (name, r, tall, low, look, inner) => ({ name, shape: 'extrude', axis: 'y', outline: round(r), ...(inner && { holes: [round(inner).reverse()] }), depth: tall, bevel: 0, at: [0, low + tall / 2, 0], ...look })
  const TOP = '#565c64'
  const turntable = group('Turntable', [x, 0, z], [
    disc('Turntable foot', radius - 0.1, high - 0.06, 0, { color: '#22262c', material: 'satin' }),
    disc('Turntable light', radius - 0.045, 0.035, high - 0.1, { color: AMBER, material: 'glow', lamp: { bright: 0 } }, radius - 0.16),
    group('Turning Solvane', [0, high, 0], [
      disc('Turntable top', radius, 0.05, -0.05, { color: TOP, material: 'matte' }),
      disc('Ring of light', radius - 0.2, 0.004, 0, { color: AMBER, material: 'glow', lamp: { bright: 0 } }, radius - 0.235),
      group('Floating Solvane', [0, FLOAT, 0], lighter([solvane({ name: 'Solvane', fine: FINE, plain: simple, open: { doors: { press: OPEN }, bonnet: { press: OPEN }, lid: { press: OPEN } } })]))
    ], { turn: [0, -128, 0], move: { type: 'spin', axis: 'y', speed: 0.012, rests: 'Floating Solvane' } })
  ])
  // Four spots on the back of the gate, where nobody coming in looks into them.
  const lights = [-4.4, -1.6, 1.6, 4.4].map((side, n) => {
    const at = [side, 4.25, 8.1], way = [x - side * 0.8, 0.9, z].map((v, k) => v - at[k]), long = Math.hypot(...way)
    return group(`Car spot ${n + 1}`, at, [
      { name: `Car spot ${n + 1} case`, shape: 'cylinder', axis: 'z', radius: 0.09, height: 0.22, turn: [30, 0, 0], color: '#22262c', material: 'satin' },
      { name: `Car spot ${n + 1} bulb`, shape: 'sphere', radius: 0.06, at: [0, -0.06, -0.1], color: n % 3 ? '#fff4e4' : '#ffe0b0', material: 'glow', lamp: { beam: 52, aim: way.map(v => v / long), reach: 13, bright: 0.08 } }
    ])
  })
  const desk = board('Solvane board', { at: [x - 4.5, 0, z - 0.7], turn: 30, wide: 2.35, title: 'Solvane', high: 0.2, small: 0.1, foot: 0.5, rows: 4, lines: ['Written as code, part by part.', 'Press a door to open it.'],
    more: [group(OPEN, [0, 0.72, 0.05], [
      box('Open button', [2.05, 0.24, 0.06], [0, 0, 0], { round: 0.03, color: AMBER, material: 'satin' }), words('Open it all', { name: 'Open button words', high: 0.12, align: 'middle', at: [0, -0.055, 0.03], color: '#23272d' })
    ])] })
  const rally = [
    field('Rally car', 4.9, -3.6, 4.4, 4.6), group('Rally car', [4.9, 0.02, -3.6], [car('strale', { name: 'Strale', inside: true, hands: false })], { turn: [0, -62, 0] }),
    board('Rally car board', { at: [2.35, 0, -4.6], turn: -12, wide: 1.95, title: 'Strale 82', high: 0.16, small: 0.09, foot: 0.45, lines: ['The rally car. It has', 'springs, and it drives.'] })
  ]
  const pieces = [
    field('Pieces', -6.9, -2.5, 5.6, 5), group('Solvane, pulled apart', [-6.9, 0.02, -2.6], pulledApart(simple), { turn: [0, -52, 0] }),
    board('Pieces board', { at: [-3.7, 0, -3.6], turn: 20, wide: 1.95, title: 'In pieces', high: 0.16, small: 0.09, foot: 0.45, lines: ['The same car. Every part', 'is a part of its own.'] })
  ]
  return [turntable, lights, desk, rally, pieces]
}
