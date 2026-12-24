// Six seconds on a wet street in the evening. A rock falls into the left lane, the road breaks under it, and a silver
// sports car swerves round it with its tail out. Metres and seconds; the road runs along x, the car drives towards +x, its right is +z.
//
// One move, worked out once: drive() for the car, impact() for the rock. Three switches, set here or for one command:
//   CAR=coupe     the red coupe of the seventies, plain shapes from coupe.mjs, in place of the silver Solvane
//   LOOK=grey     the same street, move and cameras as plain grey blocks
//   CAMERAS=each  every camera for the whole six seconds, and a fixed one, to cut by yourself
//   CAMERAS=seat  the six seconds from the driver's seat (also: passenger, bonnet)
import { drive } from '../../helpers/drive.mjs'
import { impact, dice } from '../../helpers/impact.mjs'
import { car, CARS } from '../cars/cars.mjs'
import { coupe } from './coupe.mjs'

const env = globalThis.process?.env ?? {}
const COUPE = env.CAR === 'coupe', CALLED = COUPE ? 'the red coupe' : 'the silver car'
const GREY = env.LOOK === 'grey', EACH = env.CAMERAS === 'each', FROM = env.CAMERAS, SEATED = FROM === 'seat' || FROM === 'passenger'

const WET = { color: '#22252a', material: 'plaster', finish: 'wet' } // asphalt after an hour of rain
const LANE = 1.75 // the middle of a lane, from the centre line
const ROAD = 3.7 // to the curb
export const CONTACT = 1.5 // the second the rock touches: frame 36
export const ROCK = { x: 1, z: -LANE + 0.1, size: 1.45 }

// ---- the drive: down the left lane, on the brake, right round the rock with the tail out, straight again
const ease = k => { const u = Math.min(1, Math.max(0, k)); return u * u * u * (u * (6 * u - 15) + 10) }
const across = x => -LANE + (LANE + 1.85) * ease((x + 8.7) / 17) - 0.25 * ease((x - 7.4) / 13)
export const ride = drive({
  path: Array.from({ length: 85 }, (_, i) => [i - 44, across(i - 44)]),
  speed: [[0, 14], [1.62, 14], [2.25, 10], [3.8, 9.6], [5.1, 12.5], [6, 13]],
  slide: [[2.62, 0], [3.1, 9], [3.6, 23], [4.25, 4], [4.65, -5], [5.2, 0]],
  jolts: [[1.55, 0.12]], // the ground shakes
  vehicle: COUPE ? { roll: 9, dive: 4.2 } : CARS.solvane.vehicle, called: CALLED
})

/** Whether the car comes over a place on the road, with a hand's width to spare. */
const passes = (x, z) => Array.from({ length: 145 }, (_, k) => ride.at(k / 24)).some(({ x: cx, z: cz, heading }) => {
  const a = heading * Math.PI / 180, dx = x - cx, dz = z - cz
  return Math.abs(dx * Math.cos(a) + dz * Math.sin(a)) < 2.45 && Math.abs(dz * Math.cos(a) - dx * Math.sin(a)) < 1.05
})

// ---- the blow
const blow = impact({
  name: 'Impact', rock: 'Rock', where: 'the left lane ahead of the car', at: [ROCK.x, 0, ROCK.z], time: CONTACT, size: ROCK.size, force: 1, seed: 9, reach: 1.02, pieces: 15, gravel: 60, thick: 0.13, from: [2, 11, -2.4], fall: 1.45, flash: true,
  top: WET, fresh: '#4b4842', earth: '#37312a', color: '#454139', dust: '#77736c', haze: 0.3,
  clear: (x, z) => passes(x, z) || (z > -0.8 && z < 2.6) // no stone comes to rest where the car or the camera behind it goes
})

// Its shadow waits for it on the road, small and soft while the rock is high, as wide as the rock when it lands.
const shadow = [1.3, 1, 0.72].map((wide, n) => ({ name: `Rock shadow ${n + 1}`, at: [ROCK.x, 0.004 + n * 0.002, ROCK.z], move: { type: 'track', keys: [{ at: 0, scale: 0.25 }, { at: CONTACT - 0.75, scale: 0.45 }, { at: CONTACT - 0.05, scale: 1 }, { at: CONTACT, scale: 0 }] }, group: [{ name: `Dark ${n + 1}`, shape: 'cylinder', radius: ROCK.size * 0.62 * wide, height: 0.002, color: ['#15171b', '#0c0d10', '#050607'][n], material: 'matte' }] }))

const box = (name, size, at, color, more = {}) => ({ name, shape: 'box', size, at, color, material: 'matte', ...more })
const glow = color => ({ material: 'glow', color })
const roll = dice(4)

// ---- the street
const street = [
  { name: 'Road', group: blow.broken({ name: 'Asphalt', shape: 'box', size: [150, 1.2, ROAD * 2], at: [0, -0.6, 0], round: 0, ...WET }) },
  box('Centre line', [1.8, 0.006, 0.12], [-61.5, 0, 0], '#c9b26a', { round: 0, repeat: { count: 33, step: [3.9, 0, 0] } }),
  box('Edge line', [140, 0.006, 0.1], [0, 0, ROAD - 0.35], '#9d9f9c', { round: 0, mirror: 'z' }),
  box('Curb', [150, 0.34, 0.24], [0, -0.03, ROAD + 0.12], '#74757a', { round: 0.03, mirror: 'z' }),
  box('Pavement', [150, 0.3, 3.6], [0, -0.02, ROAD + 2.04], '#3a3c41', { round: 0, material: 'plaster', finish: 'wet', mirror: 'z' }),
  { name: 'Manhole', shape: 'cylinder', radius: 0.33, height: 0.01, at: [-13.5, 0, 1.5], color: '#33353a', material: 'metal' },
  box('Drains', [0.7, 0.012, 0.3], [-24, 0, ROAD - 0.17], '#101113', { repeat: { count: 5, step: [15, 0, 0] }, mirror: 'z' })
]
const lamp = (n, x, side) => ({ name: `Street lamp ${n}`, at: [x, 0.13, side * (ROAD + 0.55)], turn: [0, side > 0 ? 180 : 0, 0], group: [
  { name: `Post ${n}`, shape: 'cylinder', radiusBottom: 0.085, radiusTop: 0.05, height: 5.6, at: [0, 2.8, 0], color: '#23262b', material: 'metal' },
  { name: `Foot ${n}`, shape: 'cylinder', radius: 0.15, height: 0.5, at: [0, 0.25, 0], color: '#23262b', material: 'metal' },
  { name: `Arm ${n}`, shape: 'tube', path: [[0, 5.5, 0], [0, 5.85, 0.25], [0, 5.92, 0.5]], radius: 0.04, color: '#23262b', material: 'metal' },
  box(`Hood ${n}`, [0.56, 0.1, 1.5], [0, 5.98, 0.95], '#23262b', { round: 0.04 }),
  box(`Lamp ${n}`, [0.44, 0.26, 1.36], [0, 5.86, 0.95], undefined, { round: 0.06, ...glow('#ffc98a') })
] })
const lamps = [-40, -24, -8, 8, 24, 40].flatMap((x, n) => [lamp(2 * n + 1, x, -1), lamp(2 * n + 2, x + 8, 1)])

const WALLS = ['#6e4a3c', '#7b7267', '#5c5f66', '#84604a', '#6d6a5a', '#564c52']
const house = (n, x, side, wide) => {
  const tall = roll(7.6, 11.5), wall = WALLS[n % WALLS.length], shop = ['#ffd9a0', '#ffe3bd', '#bfe0ff', '#ffc27a'][n % 4], floors = Math.floor((tall - 4) / 2.9)
  const bays = Math.max(2, Math.round(wide / 2.6)), pitch = wide / bays, open = n % 5 !== 3
  const windows = Array.from({ length: floors }, (_, f) => Array.from({ length: bays }, (_, b) => {
    const lit = roll() < 0.3, at = [(b + 0.5) * pitch - wide / 2, 5.1 + f * 2.9, 0]
    return [box(`Window ${n} ${f} ${b}`, [1.05, 1.6, 0.08], [at[0], at[1], 0.02], '#141a22', lit ? glow(b % 2 ? '#ffcf8f' : '#f3b877') : { material: 'paint:#141a22' }), box(`Sill ${n} ${f} ${b}`, [1.3, 0.1, 0.22], [at[0], at[1] - 0.86, 0.1], '#8d867b')]
  })).flat(2)
  return { name: `House ${n}`, at: [x, 0.13, side * (ROAD + 3.8)], turn: [0, side > 0 ? 180 : 0, 0], group: [
    box(`Walls ${n}`, [wide - 0.04, tall, 6], [0, tall / 2, -3], wall, { round: 0, material: n % 2 ? 'plaster' : 'brick' }),
    box(`Cornice ${n}`, [wide + 0.1, 0.3, 0.5], [0, tall - 0.2, 0.12], '#8a8378'),
    box(`Shop front ${n}`, [wide - 0.7, 3.1, 0.12], [0, 1.6, 0.05], '#22262b'),
    box(`Shop window ${n}`, [wide * 0.56, 2, 0.1], [-wide * 0.13, 1.6, 0.1], open ? undefined : '#10151b', open ? glow(shop) : { material: 'paint:#10151b' }),
    box(`Window bars ${n}`, [0.07, 2, 0.05], [-wide * 0.13 - wide * 0.187, 1.6, 0.17], '#22262b', { repeat: { count: 3, step: [wide * 0.187, 0, 0] } }),
    ...(open ? [0, 1, 2, 3].map(k => box(`Goods ${n} ${k}`, [roll(0.3, 0.7), roll(0.4, 1), 0.04], [-wide * 0.36 + k * wide * 0.15, 0.95, 0.17], '#2b221c')) : []),
    box(`Shop door ${n}`, [1, 2.3, 0.08], [wide * 0.31, 1.2, 0.12], '#1a1512', { round: 0.02 }),
    box(`Pane ${n}`, [0.7, 1.2, 0.05], [wide * 0.31, 1.6, 0.16], undefined, open ? glow('#e8b276') : { color: '#10151b' }),
    box(`Sign ${n}`, [wide - 0.9, 0.55, 0.14], [0, 3.35, 0.14], ['#7c2d24', '#23504a', '#2f3d63', '#8a6a2a'][n % 4], { round: 0.03 }),
    ...(n % 3 === 0 ? [{ name: `Awning ${n}`, shape: 'wedge', size: [1.1, 0.5, wide - 0.9], at: [0, 2.95, 0.7], turn: [0, -90, 0], color: '#6b2f2a', material: 'cloth' }] : []),
    ...windows
  ] }
}
const houses = [-1, 1].flatMap((side, s) => { let x = -58; return Array.from({ length: 14 }, (_, k) => { const wide = 7 + ((k * 3 + s * 2) % 5) * 0.55, at = x + wide / 2; x += wide; return house(s * 14 + k, at, side, wide) }) })
const things = [
  ...[-17, 13, 30].map((x, n) => ({ name: `Bin ${n + 1}`, at: [x, 0.13, -(ROAD + 1)], group: [{ name: `Drum ${n + 1}`, shape: 'cylinder', radius: 0.27, height: 0.85, at: [0, 0.43, 0], color: '#2e3a35', material: 'metal' }, { name: `Lid ${n + 1}`, shape: 'sphere', half: true, radius: 0.29, at: [0, 0.86, 0], color: '#3b4a44', material: 'metal' }] })),
  ...[-5, 18].map((x, n) => ({ name: `Hydrant ${n + 1}`, at: [x, 0.13, ROAD + 0.7], group: [{ name: `Barrel ${n + 1}`, shape: 'cylinder', radius: 0.12, height: 0.6, at: [0, 0.3, 0], color: '#8c2a20', material: 'satin' }, { name: `Cap ${n + 1}`, shape: 'sphere', radius: 0.14, at: [0, 0.62, 0], color: '#8c2a20', material: 'satin' }, { name: `Arms ${n + 1}`, shape: 'cylinder', axis: 'x', radius: 0.06, height: 0.4, at: [0, 0.42, 0], color: '#8c2a20', material: 'satin' }] }))
]
// Smoke is left where the tyre was; it comes only while the tyre goes sideways.
const smoke = Object.entries(ride.smoke).map(([wheel, trail]) => ({ name: `Smoke ${wheel}`, effect: 'dust', at: [0, 0, 0], size: 1.3, amount: 1, color: '#8d9196', trail: trail.map(([t, x, y, z, thick]) => [t, x, y, z, thick * 0.65]) }))
const rain = { name: 'Rain', effect: 'rain', at: [0, 0, 0], size: 70, amount: 1, wind: [-0.6, 0, 0.5], color: '#8c97a6' }

// ---- the cameras, all on the one clock
// Behind: it hangs back and looks past the car's right side at the rock ahead, then past its left side as the tail swings by.
const SIDE = [[0, 0.6], [2.4, 1.5], [2.85, 0.9], [3.3, 0.15], [3.65, 0.35], [4.1, 1.35], [4.7, 1.6], [6, 1.6]]
const chase = (from, to) => Array.from({ length: (to - from) * 4 + 1 }, (_, n) => {
  const t = from + n / 4, car = ride.at(t), k = Math.max(1, SIDE.findIndex(row => row[0] >= t)), [a, b] = [SIDE[k - 1], SIDE[k]], u = (t - a[0]) / (b[0] - a[0])
  return { at: n / 4, from: [car.x - 6.4, 0.85, a[1] + (b[1] - a[1]) * u * u * (3 - 2 * u)], look: [car.x + 1.5, 0.62, (car.z - ROCK.z) * 0.6 + ROCK.z + 0.2], fov: 48, ...((n === 0 || t === to) && { ease: 'go' }) }
})
const CAMERAS = {
  // Both are in the picture from the start: the car comes in on the left while the rock comes down on the right.
  above: [{ at: 0, from: [-15.4, 21, 7.5], look: [-15.4, 0, -0.9], fov: 55 }, { at: 1.4, from: [-8, 20, 7], look: [-8, 0, -0.9] }, { at: 2.4, from: [-2.6, 16, 5.4], look: [-2.6, 0, -0.9] }],
  curb: [{ at: 0, from: [30, 1.9, -4.3], look: 'Car body', fov: 25 }, { at: 0.9, from: [30, 1.9, -4.3], look: 'Car body', fov: 36 }, { at: 1.6, from: [30, 1.9, -4.3], look: 'Car body', fov: 46 }]
}
const lens = { shutter: 0.5 }
// In the car: mounted on it, in its own metres (ahead, up, to its right), so the car stands sharp and the street streaks by.
const aboard = (name, from, look, fov) => ({ name, seconds: 6, time: 0, ...lens, on: 'Car shell', keys: typeof look === 'function' ? Array.from({ length: 25 }, (_, n) => ({ at: n / 4, from, look: look(n / 4), fov })) : [{ from, look, fov }] })
/** The driver looks ahead, up at the rock while it falls, then a little into the way round it. */
const eyes = t => {
  const now = ride.at(t), a = -now.heading * Math.PI / 180, dx = ROCK.x - now.x, dz = ROCK.z - now.z, ahead = dx * Math.cos(a) - dz * Math.sin(a), side = dx * Math.sin(a) + dz * Math.cos(a), k = ahead > 3 ? Math.min(1, (ahead - 3) / 8) : 0
  return [10, 0.72 + 0.35 * k * Math.max(0, 1 - t / CONTACT), (k ? k * Math.max(-3, Math.min(3, 10 * side / ahead)) * 0.5 : 0) - 0.345]
}
const SEAT = aboard("Driver's seat", [-0.2, 1.1, -0.345], eyes, 56), PASSENGER = aboard('Passenger', [-0.1, 1.13, 0.5], [0.2, 0.87, -0.5], 72), BONNET = aboard('Through the windscreen', [1.85, 1.2, 0.05], [0, 0.93, -0.12], 40)
export const shots = { seat: [SEAT], passenger: [PASSENGER], bonnet: [BONNET] }[FROM] ?? (EACH
  ? [
      { name: 'Above', keys: [...CAMERAS.above, { at: 4, from: [4, 18, 6], look: [4, 0, -0.9] }, { at: 6, from: [22, 18, 6], look: [22, 0, -0.9] }] },
      { name: 'Behind', keys: chase(0, 6) },
      { name: 'Curb', keys: [{ ...CAMERAS.curb[0] }, ...CAMERAS.curb.map(key => ({ ...key, at: key.at + 4.4 }))] },
      SEAT, PASSENGER, BONNET,
      { name: 'Fixed', keys: [{ from: [13, 3.2, 6.9], look: [-3, 0.3, -1.2], fov: 52 }] }
    ].map(shot => ({ ...lens, ...shot, time: 0, seconds: 6 }))
  : [
      { name: 'Above', keys: CAMERAS.above, time: 0, seconds: 2.4 },
      { name: 'Behind', keys: chase(2.4, 4.4), time: 2.4, seconds: 2 },
      { name: 'Curb', keys: CAMERAS.curb, time: 4.4, seconds: 1.6 }
    ].map(shot => ({ ...shot, ...lens })))

export const walk = { person: 1.75 }
export const words = {
  style: 'Photographic, as shot on location with a film camera, half a frame of blur on what moves, headlamps and tail lamps on.', light: 'A rainy evening, dark sky; street lamps and lit shop windows stand mirrored in the wet road.',
  sound: 'rain on the road, the engine, one deep blow, stones pattering, tyres sliding, the engine again; no music.',
  names: { Car: COUPE ? 'a red two door coupe of the seventies, no badge' : 'a silver grey two door sports car, low and wide, round headlamps, one red lamp right across the tail, a small wing', Impact: 'broken slabs of asphalt', Road: 'the wet road' }, keep: ['Car', 'Rock', 'Impact'],
  events: [...blow.events, ...ride.events, { from: 3.55, to: 3.95, say: `the back left corner of ${CALLED} swings past the rock, a foot away; they do not touch` }]
}

const parts = [...street, ...lamps, ...houses, ...things, COUPE ? coupe({ ride }) : car('solvane', { name: 'Car', ride, inside: !GREY, driver: FROM !== 'seat', beam: !GREY, rear: !SEATED, smoked: !SEATED }), ...shadow, ...blow.parts, ...smoke, rain]

// ---- the grey version: the same parts, one dull stuff, a tone for each thing that matters
const TONE = { Car: '#c9cbce', Impact: '#8d8f92', Rock: '#4b4d50', Road: '#6f7276' }
const grey = (node, tone) => {
  const own = TONE[node.name] ?? tone, inside = node.group && node.group.map(each => grey(each, own))
  if (node.effect) return { ...node, color: '#a9b0ba' }
  const { material, finish, wear, pattern, ...rest } = node
  if (material === 'glow' && node.move) return node // the flash stays
  if (/stop lights/.test(node.name)) return { ...node, group: [] }
  return inside ? { ...rest, group: inside } : { ...rest, material: 'matte', color: /tyre|grey trim|lamp|window|glass|pane|break/i.test(node.name) ? '#55585c' : own }
}
export default {
  title: 'Swerve', person: 1.75, light: GREY ? 'studio' : 'night', view: { yaw: 82, pitch: 16, target: 'Car' },
  parts: GREY ? parts.filter(each => each !== rain).map(each => grey(each, '#9a9da1')) : parts
}
