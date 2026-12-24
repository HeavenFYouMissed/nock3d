// stages.mjs — the Solvane put together one save at a time, the way an agent builds it for somebody who watches: a stand,
// the frame, the wheels, the engine, the interior, the panels, the glass, the lamps, and at last
// everything that opens, open. Each thing comes in
// from the side it is mounted from: a move that begins when the part is first seen.
//   stage(n, { paint, lamps })   the parts of the first n steps: import { stage, STEPS } from 'nock3d/car' (nock3d guide cars)
import { solvane } from './solvane.mjs'
import { joined } from './skins.mjs'

export const STEPS = ['Stand', 'Frame', 'Wheels', 'Engine', 'Interior', 'Body', 'Glass', 'Lights', 'Open it all']
const HANGS = 0.32, OPEN = 'Doors, hood and engine lid', FINE = 0.002

// Two keys alone go at one speed and stop dead: nine of them start gently and settle.
const soft = (long, at) => Array.from({ length: 9 }, (_, n) => { const t = n / 8; return { at: t * long, ...at(t * t * (3 - 2 * t)) } })
/** Comes in from `by` over `long` seconds, and lies still from then on. */
const comes = (name, by, group, long = 1.5) => ({ name, move: { type: 'track', arrives: true, keys: soft(long, k => ({ by: by.map(v => v * (1 - k)) })), smooth: true }, group })

const round = r => Array.from({ length: 144 }, (_, i) => [r * Math.cos(i / 72 * Math.PI), r * Math.sin(i / 72 * Math.PI)])
const ring = (name, r, inner, tall, low, look) => ({ name, shape: 'extrude', axis: 'y', outline: round(r), ...(inner && { holes: [round(inner).reverse()] }), depth: tall, bevel: 0, at: [0, low + tall / 2, 0], ...look })
const stand = { name: 'Round stand', group: [
  ring('Stand foot', 2.68, 0, 0.09, 0, { color: '#0b0c0e', material: 'satin' }), ring('Stand top', 2.75, 0, 0.05, 0.09, { color: '#1a1d21', material: 'matte' }),
  ring('Ring of light', 2.6, 2.57, 0.004, 0.14, { color: '#ffb347', material: 'glow', lamp: { bright: 0 } })
] }

export function stage (steps, { paint = '#7b8188', lamps = 'beam' } = {}) {
  const [body, ...wheels] = solvane({ paint, lamps, fine: FINE, open: { doors: { press: OPEN }, bonnet: { press: OPEN }, lid: { press: OPEN } } }).group
  const list = body.group[0].group, left = new Set(list)
  const take = pattern => list.filter(part => left.has(part) && pattern.test(part.name) && left.delete(part))
  const set = (name, by, parts, long) => comes(name, by, joined(parts, `${name} parts`), long)
  // Glass that goes with a door is left out of it until its step.
  const called = (from, to, parts) => parts.map(part => ({ ...part, name: part.name.replace(from, to) }))
  const clear = parts => parts.map(part => part.group ? { ...part, group: clear(part.group.filter(one => steps >= 7 || !/window|glass/i.test(one.name))) } : part)

  const lights = [set('Headlamps', [0.9, 0.1, 0], take(/^(Headlamp|Front head lamp)/)), set('Tail lamps', [-0.9, 0.1, 0], take(/^(Tail |Rear head lamp)/))]
  const engine = [set('Engine unit', [0, 1.05, 0], take(/^(Engine block|Air box|Cam cover|Runner|Coil|Oil cap|Alternator|Belt pulley)/), 1.8)]
  const inside = [set('Dash', [0.4, 0.85, 0], take(/^Dashboard/)), set('Steering', [0, 1.1, 0], take(/^(Steering column|Column shroud)/), 1.9), set('Console', [0, 0.7, 0], take(/^Gear/)), set('Seat of the driver', [0, 0.9, -0.5], take(/^Driver seat/), 1.7), set('Seat beside', [0, 0.9, 0.5], take(/^Passenger seat/), 1.7)]
  const frame = [set('Floor', [0, 0.9, 0], called(/^Engine bay/, 'Rear bay', take(/^(Floor|Under|Cabin|Pedals|Tunnel(?! top)|Rear shelf|Engine bay)/))), set('Tub', [0.9, 0.4, 0], take(/^Luggage/)), set('Frames', [0, 0.9, 0], called(/^Engine lid/, 'Rear lid', take(/ frame( |$)/))), set('Side rails', [0, 0.6, 0], take(/^Side (grey|dark trim|tyre|rim)/))]
  // The room ticks a step off when a part of that very name is seen; ours end when all of it stands, so no part is called like its step.
  const [right, leftDoor, hood, lid] = ['Door right', 'Door left', 'Bonnet', 'Engine lid'].map(name => take(new RegExp(`^${name}$`)))
  const glass = [set('Windscreen', [0.5, 0.48, 0], take(/^Windscreen/)), set('Rear window', [-0.5, 0.48, 0], take(/^Rear window/)), set('Quarter windows', [0, 0.7, 0], take(/^Quarter/))]
  const skins = [
    set('Body panels', [0, 0.74, 0], take(/^(Body (skin|lining ahead)|Rear seal|Door seal|Pillar trim|Post foot|Shell|.* gap )/), 2), set('Roof', [0, 0.74, 0], take(/^Roof/), 2), set('Nose', [1.3, 0, 0], take(/^Front/), 1.8), set('Tail', [-1.3, 0, 0], take(/^Rear/), 1.8),
    set('Right door', [0, 0, 1.5], clear(right), 2.1), set('Left door', [0, 0, -1.5], clear(leftDoor), 2.1), set('Hood', [0.5, 0.62, 0], hood, 2.2), set('Lid', [-0.6, 0.62, 0], lid, 2.2), set('Sills', [0, -0.25, 0], [...left], 1.8)
  ]
  // What has a hinge swings wide in the last step.
  const wide = parts => parts.map(part => { const { move } = part; return { ...part, ...(move?.press && { move: { type: 'track', arrives: true, smooth: true, keys: soft(1.5, k => ({ turn: ['x', 'y', 'z'].map(axis => axis === move.axis ? move.angle * k : 0) })) } }), ...(part.group && { group: wide(part.group) }) } })
  const rolling = wheels.map(({ at: [x, y, z], name, group }) => ({ name: `${name} place`, at: [x, y, z], group: [comes(name, [0, 0, Math.sign(z) * 1.6], group.map(part => ({ ...part, group: joined(part.group, part.name) })), 1.6)] }))
  const car = [frame, rolling, engine, inside, skins, glass, lights].slice(0, Math.max(0, steps - 1)).flat()
  return [stand, ...(car.length ? [{ name: 'Solvane', at: [0, 0.14 + HANGS, 0], group: steps > STEPS.length - 1 ? wide(car) : car }] : [])]
}
