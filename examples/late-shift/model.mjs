// Late shift. A radio workshop, ten to eleven at night. Nora mends one more; Sam comes in from the rain to fetch her.
// Front is where the camera is (+z). She sits behind the bench with her face to it; the door is on the right, behind her.
// Every hand goes to a thing by its name. Move the thing, and the hand goes along.
import { person } from '../../helpers/people.mjs'

const teal = '#4d8a80', deep = '#4a827c', oak = '#cf9159', walnut = '#8d5a3c', brass = '#d29a4c', cream = '#f0dcb4', ember = '#f09a3e', rust = '#b9502f', night = '#1d3458'

const Nora = person({
  name: 'Nora', role: 'woman', person: 1.68, tall: 1, seed: 14, at: [-0.55, 0, -0.36], turn: -90, seated: 'Stool',
  hair: { style: 'bun', color: '#4a2219' }, top: 'jersey', scarf: false, layer: 'waistcoat', colors: { top: '#d8a23c', layer: '#6d3a2b', legs: '#39414f' },
  act: [
    { touch: 'Radio', hand: 'left', stay: true, for: 1 }, { look: 'Radio', for: 0.7 },
    { look: 'Door', at: 2.1 }, { look: 'Sam', at: 3.5, for: 0.8 }, { mood: 'smile', for: 0.7 },
    { look: 'Mug', at: 5.1, for: 0.6 }, { take: 'Mug', for: 1.8 }, { release: true, hand: 'left' },
    { look: 'Sam', at: 9.1, for: 1 }, { wait: 0.7 }, { drink: 'Mug', for: 3.4 }, { look: 'Sam', for: 0.8 }
  ]
})
const Sam = person({
  name: 'Sam', role: 'man', person: 1.8, tall: 1, seed: 5, beard: 'short', at: [1.4, 0, -3.1], turn: -90,
  hair: { style: 'short', color: '#5a3a26' }, scarf: true, top: 'coat', colors: { top: '#39597c', under: '#d9c7a4', scarf: '#d8a23c', legs: '#4b3d36' },
  act: [
    { walk: [1.4, 0, -2.3], for: 1.35 }, { open: 'Door', for: 1.7, shut: 4.4 }, { walk: [1.42, 0, -1.12], for: 1.5 },
    { walk: [0.08, 0, -0.98], for: 2.15 }, { turn: -140, for: 0.8 }, { look: 'Nora', for: 1.1 },
    { touch: 'Nora.shoulder', stay: true, for: 1.5 }, { mood: 'smile', for: 0.8 }, { look: 'Radio', at: 11.2 }, { wait: 0.7 }, { gesture: 'nod' }, { look: 'Nora' }
  ]
})

export const shots = [
  { name: 'The door', seconds: 7.2, keys: [
    { from: [0.66, 1.5, 3.75], look: [0.4, 1.16, -0.8], fov: 33 },
    { at: 7.2, from: [0.14, 1.46, 2.95], look: [-0.06, 1.2, -0.8], fov: 32 }
  ] },
  { name: 'A hand', seconds: 4, keys: [
    { from: [-1.3, 1.42, 1.72], look: [-0.22, 1.27, -0.72], fov: 31 },
    { at: 4, from: [-1.12, 1.42, 1.5], look: [-0.25, 1.29, -0.74], fov: 30 }
  ] },
  { name: 'Tea', seconds: 5, keys: [
    { from: [0.12, 1.36, 1.62], look: [-0.26, 1.27, -0.66], fov: 31 },
    { at: 5, from: [-0.06, 1.33, 1.28], look: [-0.28, 1.28, -0.68], fov: 31 }
  ] }
]
export const words = {
  light: 'Night outside, blue and wet. Inside, warm lamplight falls from the shade over the bench, and small amber dials glow on the shelf.',
  sound: 'Rain behind the glass, a radio playing very low, the door, a cup set to the lips.', names: { Glass: false, Alley: 'the wet alley', Bench: 'the workbench' }, keep: ['Mug', 'Radio', 'Bench lamp']
}

const box = (name, size, at, color, extra = {}) => ({ name, shape: 'box', size, at, color, material: 'matte', ...extra })
const rod = (name, radius, a, b, color = brass) => ({ name, shape: 'cylinder', radius, between: [a, b], color, material: 'satin' })
const row = (count, step) => ({ repeat: { count, step } })

/** An old wireless: a case with round shoulders, a cloth front, a lit dial, two knobs. Its box comes first: hands find that. */
const wireless = (name, at, turn, [w, h, d], color, cloth = '#c9a56c') => ({ name, at, turn: [0, turn, 0], group: [
  box(name + ' case', [w, h, d], [0, h / 2, 0], color, { round: 0.022, material: 'wood' }),
  box(name + ' cloth', [w * 0.52, h * 0.66, 0.008], [-w * 0.18, h * 0.52, d / 2], cloth, { round: 0.003, pattern: { kind: 'checker', size: 0.008, color: '#a8834f' } }),
  box(name + ' dial', [w * 0.27, h * 0.15, 0.01], [w * 0.29, h * 0.7, d / 2], ember, { material: 'glow' }),
  box(name + ' needle', [0.003, h * 0.13, 0.004], [w * 0.25, h * 0.7, d / 2 + 0.006], rust),
  { name: name + ' knobs', shape: 'cylinder', axis: 'z', radius: h * 0.075, height: 0.02, at: [w * 0.22, h * 0.28, d / 2 + 0.008], color: cream, material: 'satin', ...row(2, [w * 0.15, 0, 0]) }
] })

const bench = { name: 'Bench', at: [-0.45, 0, 0.12], group: [
  box('Bench top', [1.86, 0.055, 0.72], [0, 0.7325, 0], oak, { material: 'wood', round: 0.012 }),
  box('Bench apron', [1.7, 0.1, 0.6], [0, 0.655, 0.02], walnut),
  box('Drawers', [0.42, 0.42, 0.56], [0.62, 0.4, 0.02], walnut, { round: 0.01 }),
  box('Drawer fronts', [0.37, 0.115, 0.02], [0.62, 0.27, 0.3], oak, { round: 0.008, ...row(3, [0, 0.13, 0]) }),
  { name: 'Drawer pulls', shape: 'sphere', radius: 0.014, at: [0.62, 0.27, 0.318], color: brass, material: 'metal', ...row(3, [0, 0.13, 0]) },
  ...[-0.82, 0.82].flatMap((x, i) => [box('Bench legs ' + i, [0.07, 0.705, 0.07], [x, 0.3525, -0.28], walnut, row(2, [0, 0, 0.56]))]),
  box('Bench rail', [1.6, 0.05, 0.04], [0, 0.17, 0.28], walnut)
] }
const mug = { name: 'Mug', at: [-0.74, 0.812, -0.1], group: [
  { name: 'Cup', shape: 'lathe', smooth: true, profile: [[0, -0.052], [0.034, -0.052], [0.038, -0.046], [0.04, 0.052], [0.036, 0.052], [0.034, -0.04], [0, -0.044]], color: rust, material: 'ceramic' },
  { name: 'Tea', shape: 'cylinder', radius: 0.0352, height: 0.002, at: [0, 0.03, 0], color: '#6d3517', material: 'satin' },
  { name: 'Cup ear', shape: 'torus', radius: 0.023, tube: 0.0055, at: [0.052, 0, 0.01], turn: [0, -10, 0], scale: [0.85, 1.15, 1], color: rust, material: 'ceramic' }
] }
// What is on the bench: small, warm, and kept to its ends, so that the hands have the middle.
const tools = [
  box('Drawing', [0.34, 0.003, 0.25], [-0.42, 0.7625, 0.27], cream, { turn: [0, 8, 0], pattern: { kind: 'checker', size: 0.02, color: '#dcc79d' } }),
  rod('Screwdriver', 0.005, [-0.52, 0.772, 0.27], [-0.36, 0.772, 0.33], '#b9bdc0'),
  { name: 'Screwdriver grip', shape: 'capsule', radius: 0.012, between: [[-0.6, 0.775, 0.24], [-0.52, 0.773, 0.27]], color: rust, material: 'satin' },
  ...[0, 1, 2].flatMap(i => { const x = -1.2 + i * 0.075, z = 0.2 + (i % 2) * 0.07
    return [{ name: 'Valve ' + i, shape: 'capsule', radius: 0.02, length: 0.045, at: [x, 0.82, z], color: '#f1cf9b', material: 'glass' }, { name: 'Valve wire ' + i, shape: 'cylinder', radius: 0.006, height: 0.03, at: [x, 0.815, z], color: '#ffab52', material: 'glow' }, { name: 'Valve foot ' + i, shape: 'cylinder', radius: 0.018, height: 0.026, at: [x, 0.773, z], color: '#3c2a24', material: 'satin' }] }),
  { name: 'Solder', shape: 'torus', axis: 'y', radius: 0.036, tube: 0.013, at: [-0.98, 0.773, 0.33], color: '#b9bdc0', material: 'metal' },
  { name: 'Jar', shape: 'cylinder', radius: 0.04, height: 0.1, at: [0.34, 0.81, 0.24], color: '#5f8f88', material: 'ceramic' },
  ...[0, 1, 2, 3].map(i => rod('Brush ' + i, 0.005, [0.34 + (i % 2) * 0.012, 0.79, 0.24], [0.31 + i * 0.024, 0.98 - (i % 3) * 0.02, 0.21 + (i % 2) * 0.05], [oak, rust, brass, cream][i]))
]
const stool = { name: 'Stool', at: [-0.55, 0, -0.72], group: [
  box('Stool seat', [0.4, 0.05, 0.36], [0, 0.445, 0], rust, { round: 0.02 }),
  ...[-1, 1].map((s, i) => box('Stool legs ' + i, [0.035, 0.42, 0.035], [s * 0.15, 0.21, -0.13], walnut, row(2, [0, 0, 0.26])))
] }
// The door stands on its hinge, the leaf its first box. It swings away from whoever opens it.
const door = { name: 'Door', at: [1.92, 0, -1.7], group: [
  box('Leaf', [0.94, 2.06, 0.045], [-0.47, 1.035, 0], '#b4603c', { round: 0.006 }),
  box('Glass', [0.62, 0.8, 0.05], [-0.47, 1.5, 0], '#4c7596', { material: 'satin' }),
  box('Glazing bar', [0.03, 0.8, 0.062], [-0.47, 1.5, 0], '#b4603c'), box('Glazing rail', [0.62, 0.03, 0.062], [-0.47, 1.5, 0], '#b4603c'),
  box('Lower panel', [0.6, 0.5, 0.058], [-0.47, 0.5, 0], '#c87349', { round: 0.01 }),
  { name: 'Door handle', shape: 'cylinder', radius: 0.011, between: [[-0.89, 1.03, 0.068], [-0.77, 1.03, 0.068]], mirror: 'z', color: brass, material: 'metal' },
  { name: 'Handle stem', shape: 'cylinder', axis: 'z', radius: 0.009, height: 0.13, at: [-0.88, 1.03, 0], color: brass, material: 'metal' }
] }
// A lamp throws its light down in a wide cone. To light a face, hang it in front of the face and above, not over the hair;
// two side by side leave no hard shadow under the brow.
const lamp = (name, at) => ({ name, at, group: [
  { name: name + ' shade', shape: 'lathe', smooth: true, profile: [[0.03, 0.2], [0.05, 0.195], [0.09, 0.13], [0.255, 0.05], [0.258, 0.038], [0.246, 0.044], [0.08, 0.12]], color: '#3f7f78', material: 'satin' },
  { name: name + ' bulb', shape: 'sphere', radius: 0.12, color: '#ffd09a', material: 'glow', lamp: { bright: 1.2 } },
  rod(name + ' cord', 0.007, [0, 0.19, 0], [0, 1.2, 0], '#2b211d')
] })
const globe = (name, at, flicker) => ({ name, at, group: [
  { name: name + ' globe', shape: 'sphere', radius: 0.115, at: [0, 0, 0], color: flicker ? '#ffbd70' : '#ffd59a', material: 'glow', flicker },
  { name: name + ' cap', shape: 'cylinder', radius: 0.05, radiusTop: 0.02, height: 0.05, at: [0, 0.125, 0], color: brass, material: 'metal' }, rod(name + ' stem', 0.008, [0, 0.14, 0], [0, 0.9, 0])
] })
const shelfY = [1.42, 1.86]
const shop = { name: 'Workshop', backdrop: true, group: [
  box('Floorboards', [6.2, 0.08, 0.2], [0, -0.041, -1.58], '#b5774a', { material: 'wood', ...row(32, [0, 0, 0.204]) }),
  box('Back wall', [3.62, 3.3, 0.12], [-0.85, 1.6, -1.76], teal), box('Corner wall', [0.64, 3.3, 0.12], [2.3, 1.6, -1.76], teal), box('Over the door', [1.1, 1.15, 0.12], [1.47, 2.68, -1.76], teal),
  box('Left wall', [0.12, 3.3, 5], [-2.65, 1.6, 0.7], deep), box('Right wall', [0.12, 3.3, 3], [2.62, 1.6, -0.3], deep),
  box('Wainscot', [3.58, 0.9, 0.05], [-0.83, 0.45, -1.68], '#b0694a'), box('Wainscot 2', [0.6, 0.9, 0.05], [2.31, 0.45, -1.68], '#b0694a'),
  box('Beads', [0.016, 0.86, 0.02], [-2.5, 0.45, -1.65], walnut, row(25, [0.14, 0, 0])),
  box('Dado', [3.58, 0.045, 0.09], [-0.83, 0.92, -1.67], oak), box('Dado 2', [0.6, 0.045, 0.09], [2.31, 0.92, -1.67], oak),
  ...[0.935, 1.967].map((x, i) => box('Door post ' + i, [0.09, 2.18, 0.17], [x, 1.09, -1.75], walnut)), box('Door head', [1.15, 0.1, 0.18], [1.46, 2.118, -1.75], walnut),
  // Outside: a wet alley, one lamp far off, a lit window.
  box('Alley', [6, 4.4, 0.1], [1.4, 1.6, -6.2], night), box('Alley wall', [0.1, 4, 4], [0.1, 1.6, -4], '#26406a'), box('Alley ground', [4, 0.06, 4.4], [1.6, -0.05, -4], '#2b4a75', { material: 'satin' }),
  { name: 'Street lamp', shape: 'sphere', radius: 0.13, at: [1.12, 2.35, -5.4], color: '#ffcf8a', material: 'glow', flicker: 'tube' }, rod('Lamp post', 0.03, [1.12, 0, -5.4], [1.12, 2.25, -5.4], '#16233c'),
  box('Far window', [0.42, 0.6, 0.05], [2.1, 1.9, -6.1], '#ffb765', { material: 'glow' }),
  // The window and the shelf behind her: what glows there is small.
  box('Rainy night', [0.94, 1.14, 0.03], [-1.83, 1.62, -1.69], '#31588a'), box('Window sash', [0.05, 1.24, 0.08], [-2.3, 1.62, -1.66], walnut, row(3, [0.47, 0, 0])), box('Window rails', [1, 0.05, 0.08], [-1.83, 1.02, -1.66], walnut, row(3, [0, 0.6, 0])), box('Window sill', [1.1, 0.05, 0.2], [-1.83, 0.98, -1.6], oak),
  ...shelfY.flatMap((y, i) => [box('Shelf ' + i, [1.72, 0.035, 0.28], [-0.13, y, -1.56], oak, { material: 'wood' }), ...[-0.85, 0.6].map((x, k) => box(`Bracket ${i}${k}`, [0.03, 0.13, 0.2], [x, y - 0.08, -1.6], walnut))]),
  wireless('Old set', [-0.72, shelfY[0] + 0.018, -1.55], 4, [0.38, 0.25, 0.17], '#7b3f25'), wireless('Green set', [-0.2, shelfY[0] + 0.018, -1.55], -5, [0.33, 0.21, 0.16], '#46705c', '#dcc08a'), wireless('Red set', [0.36, shelfY[0] + 0.018, -1.55], 3, [0.4, 0.27, 0.17], '#a2432b'),
  wireless('Small set', [0.45, shelfY[1] + 0.018, -1.55], -6, [0.26, 0.19, 0.15], '#c4873f', '#e6cf9f'),
  ...[0, 1, 2, 3, 4].map(i => ({ name: 'Tin ' + i, shape: 'cylinder', radius: 0.05, height: [0.13, 0.17, 0.11, 0.15, 0.13][i], at: [-0.82 + i * 0.135, shelfY[1] + 0.018 + [0.065, 0.085, 0.055, 0.075, 0.065][i], -1.55], color: [rust, cream, '#5f8f88', brass, '#b4603c'][i], material: 'satin' })),
  { name: 'Wall clock', at: [0.74, 2.42, -1.67], group: [{ name: 'Clock rim', shape: 'cylinder', axis: 'z', radius: 0.17, height: 0.05, color: walnut, material: 'satin' }, { name: 'Clock face', shape: 'cylinder', axis: 'z', radius: 0.147, height: 0.056, color: cream, material: 'matte' }, box('Hour hand', [0.014, 0.085, 0.006], [-0.02, 0.036, 0.032], '#2b211d', { turn: [0, 0, 26] }), box('Minute hand', [0.01, 0.12, 0.006], [-0.052, 0.03, 0.034], '#2b211d', { turn: [0, 0, 60] })] },
  box('Coat rail', [0.42, 0.05, 0.03], [2.3, 1.72, -1.67], oak), { name: 'Coat', shape: 'lathe', smooth: true, profile: [[0, 0.02], [0.13, 0], [0.12, 0.4], [0.13, 0.62], [0.05, 0.74], [0, 0.75]], scale: [1, 1, 0.55], at: [2.3, 0.97, -1.58], color: '#8d4a34', material: 'matte' },
  box('Rug', [2.5, 0.012, 1.7], [0.1, 0.004, 0.5], '#7c3226', { round: 0.004 }), box('Rug field', [2.3, 0.013, 1.5], [0.1, 0.0055, 0.5], '#a8553a')
] }

export default {
  title: 'Late shift', person: 1.75, light: 'night', view: { yaw: 6, pitch: 8, turn: 'still' },
  parts: [shop, bench, stool, wireless('Radio', [-0.2, 0.76, -0.05], 8, [0.36, 0.23, 0.17], '#8d4c2a'), mug, ...tools, door, lamp('Bench lamp', [-0.92, 1.97, -0.26]), lamp('Middle lamp', [-0.34, 1.97, -0.26]), lamp('Right lamp', [0.24, 2.1, -0.48]), globe('Door lamp', [1.2, 2.3, -0.5], 0.3), globe('Front lamp', [0.2, 2.45, 1.5]), Nora, Sam]
}
