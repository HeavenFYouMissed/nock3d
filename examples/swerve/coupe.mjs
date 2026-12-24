// A two door coupe of the seventies, of no maker: long bonnet, fast back, wide hips. Metres; front +x, right +z, the road
// is y = 0 and the car's own middle is x = 0. `ride`: what drive() worked out; without it the car stands.
import { CAR, tyre } from '../../helpers/drive.mjs'

const box = (name, size, at, color, more = {}) => ({ name, shape: 'box', size, at, color, ...more })
const both = part => ({ ...part, mirror: 'z' })

export function coupe ({ name = 'Car', ride, paint = '#a8361a', wheels = CAR.wheels } = {}) {
  const coat = { color: paint, material: `paint:${paint}` }, chrome = { material: 'chrome' }, black = '#131416'
  const inner = x => ({ shape: 'cylinder', axis: 'z', radius: 0.37, height: 0.34, at: [x, CAR.radius + 0.012, 0.8], mirror: 'z' })
  const body = [
    { name: 'Shell', shape: 'loft', smooth: true, ...coat, sections: [
      { x: -2.2, width: 1.46, height: 0.34, y: 0.62, round: 0.3 }, { x: -2.06, width: 1.62, height: 0.5, y: 0.58, round: 0.34 }, { x: -1.7, width: 1.74, height: 0.62, y: 0.555, round: 0.36, taper: 0.08 },
      { x: -1.2, width: 1.79, height: 0.67, y: 0.545, round: 0.38, taper: 0.1 }, { x: -0.45, width: 1.7, height: 0.6, y: 0.505, round: 0.36, taper: 0.08 }, { x: 0.5, width: 1.69, height: 0.59, y: 0.5, round: 0.36, taper: 0.08 },
      { x: 1.25, width: 1.76, height: 0.6, y: 0.51, round: 0.38, taper: 0.1 }, { x: 1.85, width: 1.68, height: 0.48, y: 0.53, round: 0.36, taper: 0.08 }, { x: 2.16, width: 1.5, height: 0.3, y: 0.55, round: 0.3 }, { x: 2.24, width: 1.4, height: 0.2, y: 0.55, round: 0.3 }
    ], cut: [inner(1.28), inner(-1.28)] },
    // The glass house, and the roof and posts laid over it.
    { name: 'Glass', shape: 'loft', smooth: true, material: 'paint:#0b0f13', color: '#0b0f13', sections: [
      { x: -1.78, width: 1.16, height: 0.06, y: 0.83, round: 0.3 }, { x: -1.1, width: 1.3, height: 0.4, y: 0.94, round: 0.3, taper: 0.2 }, { x: -0.45, width: 1.36, height: 0.6, y: 0.985, round: 0.3, taper: 0.22 },
      { x: 0.02, width: 1.37, height: 0.6, y: 0.98, round: 0.3, taper: 0.22 }, { x: 0.45, width: 1.38, height: 0.34, y: 0.9, round: 0.3, taper: 0.14 }, { x: 0.86, width: 1.36, height: 0.05, y: 0.79, round: 0.3 }
    ] },
    { name: 'Roof', shape: 'loft', smooth: true, ...coat, sections: [
      { x: -1.98, width: 1.12, height: 0.05, y: 0.85, round: 0.4 }, { x: -1.4, width: 1.12, height: 0.06, y: 1.05, round: 0.4 }, { x: -0.8, width: 1.1, height: 0.07, y: 1.235, round: 0.4 }, { x: -0.4, width: 1.09, height: 0.07, y: 1.29, round: 0.4 },
      { x: 0.02, width: 1.09, height: 0.07, y: 1.285, round: 0.4 }, { x: 0.16, width: 1.07, height: 0.04, y: 1.25, round: 0.4 }
    ], cut: [{ shape: 'box', size: [0.62, 0.7, 0.86], at: [-1.32, 1.1, 0], round: 0.05, turn: [0, 0, 17] }] },
    { name: 'Rear glass', shape: 'box', size: [0.64, 0.02, 0.86], at: [-1.33, 1.065, 0], turn: [0, 0, 17.5], material: 'paint:#0b0f13', color: '#0b0f13' },
    both({ name: 'Front post', shape: 'tube', path: [[0.8, 0.79, 0.66], [0.45, 1.05, 0.6], [0.1, 1.25, 0.52]], radius: 0.028, ...coat }),
    both({ name: 'Rear post', shape: 'loft', smooth: true, ...coat, at: [0, 0, 0.6], sections: [{ x: -1.75, width: 0.1, height: 0.1, y: 0.86, round: 0.3 }, { x: -1.2, width: 0.1, height: 0.42, y: 0.95, round: 0.3 }, { x: -0.86, width: 0.1, height: 0.5, y: 0.98, round: 0.3 }, { x: -0.72, width: 0.08, height: 0.3, y: 0.98, round: 0.3 }] }),
    both({ name: 'Window trim', shape: 'tube', path: [[0.82, 0.815, 0.71], [0, 0.82, 0.725], [-0.8, 0.84, 0.735]], radius: 0.011, ...chrome }),
    // Front and tail.
    box('Grille', [0.06, 0.15, 0.86], [2.225, 0.555, 0], black, { round: 0.02, material: 'plastic' }),
    { ...box('Grille bar', [0.03, 0.012, 0.84], [2.262, 0.515, 0], undefined, chrome), repeat: { count: 3, step: [0, 0.04, 0] } },
    both(box('Nose panel', [0.06, 0.17, 0.27], [2.205, 0.56, 0.57], black, { round: 0.03, material: 'plastic' })),
    both({ name: 'Headlamp', shape: 'cylinder', axis: 'x', radius: 0.082, height: 0.05, at: [2.24, 0.56, 0.57], material: 'glow', color: '#ffe9bf' }),
    both({ name: 'Headlamp ring', shape: 'torus', axis: 'x', radius: 0.09, tube: 0.012, at: [2.26, 0.56, 0.57], ...chrome }),
    box('Front bumper', [0.1, 0.09, 1.52], [2.25, 0.41, 0], undefined, { round: 0.035, ...chrome }),
    box('Rear bumper', [0.1, 0.09, 1.54], [-2.25, 0.43, 0], undefined, { round: 0.035, ...chrome }),
    box('Tail panel', [0.05, 0.16, 1.32], [-2.21, 0.64, 0], black, { round: 0.02, material: 'plastic' }),
    both({ ...box('Tail lamp', [0.04, 0.09, 0.13], [-2.235, 0.64, 0.56], '#ff2a12', { round: 0.015, material: 'glow' }), repeat: { count: 3, step: [0, 0, -0.15] } }),
    box('Number plate', [0.015, 0.1, 0.32], [-2.31, 0.43, 0], '#d8d2c0', { material: 'matte' }),
    both({ name: 'Exhaust', shape: 'pipe', axis: 'x', radius: 0.03, innerRadius: 0.022, height: 0.2, at: [-2.2, 0.27, 0.45], ...chrome }),
    box('Tail lip', [0.2, 0.03, 1.36], [-2.13, 0.845, 0], undefined, { round: 0.012, turn: [0, 0, -8], ...coat }),
    // What draws the long side: a stripe, a rubbing strip, door gaps, handles, mirrors.
    both({ name: 'Sill', shape: 'box', size: [1.72, 0.07, 0.05], at: [0, 0.25, 0.79], color: black, material: 'plastic', round: 0.02 }),
    both({ name: 'Side strip', shape: 'tube', path: [[1.68, 0.56, 0.86], [1.25, 0.56, 0.886], [0.4, 0.55, 0.85], [-0.45, 0.55, 0.857], [-1.2, 0.58, 0.9], [-1.7, 0.6, 0.875], [-2.02, 0.61, 0.82]], radius: 0.012, ...chrome }),
    both(box('Door gap', [0.012, 0.42, 0.02], [0.52, 0.55, 0.83], black, { material: 'matte' })),
    both(box('Door gap rear', [0.012, 0.42, 0.02], [-0.6, 0.55, 0.84], black, { material: 'matte' })),
    both(box('Handle', [0.13, 0.025, 0.03], [-0.44, 0.69, 0.845], undefined, { round: 0.01, ...chrome })),
    both({ name: 'Mirror', shape: 'blob', size: [0.1, 0.09, 0.14], lumps: 0, at: [0.56, 0.87, 0.84], ...chrome }),
    ...[-0.3, 0.3].map((z, n) => box(`Bonnet stripe ${n + 1}`, [1.15, 0.012, 0.16], [1.42, 0.806, z], black, { turn: [0, 0, -4], material: 'satin', round: 0.004 })),
    box('Underside', [3.5, 0.16, 1.1], [0, 0.29, 0], '#0c0c0d', { material: 'matte' })
  ]
  const wheel = ([label, [x, z]]) => {
    const move = ride?.wheels[label], side = Math.sign(z)
    return { name: `Wheel ${label}`, at: [x, CAR.radius, z], ...(move?.steer && { move: move.steer }), group: [
      tyre({ name: `Tyre ${label}`, rim: 0.2 }),
      { name: `Rim ${label}`, ...(move && { move: move.spin }), group: [
        { name: `Barrel ${label}`, shape: 'pipe', axis: 'z', radius: 0.206, innerRadius: 0.182, height: 0.19, material: 'metal', color: '#9da1a6' },
        { name: `Spokes ${label}`, shape: 'box', size: [0.17, 0.055, 0.03], at: [0.108, 0, side * 0.055], around: { count: 5, axis: 'z' }, round: 0.012, material: 'metal', color: '#c3c6ca' },
        { name: `Hub ${label}`, shape: 'cylinder', axis: 'z', radius: 0.05, height: 0.1, at: [0, 0, side * 0.03], round: 0.015, ...chrome },
        { name: `Drum ${label}`, shape: 'cylinder', axis: 'z', radius: 0.15, height: 0.05, at: [0, 0, side * -0.03], color: '#26272a', material: 'matte' }
      ] }
    ] }
  }
  // The body hangs from a point a third of a metre up; it leans and dives about that.
  const hang = 0.34
  return { name, at: [0, 0, 0], ...(ride && { move: ride.car }), group: [
    { name: `${name} body`, at: [0, hang, 0], ...(ride && { move: ride.body }), group: [{ name: `${name} shell`, at: [0, -hang, 0], group: body }] },
    ...Object.entries(wheels).map(wheel)
  ] }
}
