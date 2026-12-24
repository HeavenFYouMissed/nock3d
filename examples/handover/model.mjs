// The late train. The bench is behind both marks. The door opens onto
// Jon's straight walk, leaving an uninterrupted sight line along the table.
import { person } from '../../helpers/people.mjs'
import { FURNITURE } from '../../helpers/rooms.mjs'

const Mara = person({
  name: 'Mara', role: 'woman', person: 1.69, tall: 1, seed: 14,
  at: [-0.53, 0, 0], turn: -90, hair: { style: 'bun', color: '#542721' },
  colors: { top: '#a03930', scarf: '#f2b455', legs: '#3c3540' },
  act: [
    { look: 'Parcel' }, { take: 'Parcel', at: 1.3, for: 2.2 },
    { turn: 0, for: 1.6 }, { look: 'Jon' }, { wait: 0.75 },
    { look: 'Parcel', for: 0.8 }, { give: 'Jon', hand: 'both', for: 4.8 },
    { look: 'Jon' }, { wait: 1.42 }, { turn: -90, for: 1.65 },
    { sit: 'Bench', for: 2.4 }, { look: 'Jon' }, { mood: 'smile', when: 'Jon.laugh' }
  ]
})
const Jon = person({
  name: 'Jon', role: 'man', beard: 'short', top: 'jersey', person: 1.8, tall: 1, seed: 5,
  colors: { top: '#266064', legs: '#61483c' }, at: [2.65, 0, 0], turn: 180, mood: 'tired',
  act: [
    { walk: [0.53, 0, 0], at: 0.35, for: 5.1 }, { react: 'sigh', for: 1.8 },
    { look: 'Parcel', at: 7.6 }, { look: 'Mara', at: 8.8, for: 0.72 },
    { look: 'Parcel', at: 10.65 }, { turn: -90, when: 'Mara.give', for: 1.7 },
    { sit: 'Bench', for: 3 }, { look: 'Parcel' }, { wait: 0.62 },
    { react: 'laugh', for: 1.75 }, { mood: 'smile', for: 0.65 },
    { react: 'chest', hand: 'left', for: 2.1 }, { look: 'Mara' }
  ]
})

export const shots = [
  { name: 'The late train', seconds: 9.55, keys: [
    { from: [0.02, 1.47, 5.75], look: [0.57, 1.02, 0], fov: 29 },
    { at: 5.5, from: [-0.14, 1.37, 4.76], look: [0, 1.04, 0], fov: 28 },
    { at: 9.55, from: [-0.23, 1.31, 3.55], look: [0, 1.23, 0], fov: 26 }
  ] },
  { name: 'Brown paper', seconds: 2.75, handheld: true, keys: [
    { from: [0.23, 1.58, 1.23], look: [0, 1.14, 0], fov: 23 },
    { at: 1.6, from: [0.09, 1.55, 1.18] },
    { at: 2.75, from: [0.04, 1.47, 1.23], look: 'Jon.hand', fov: 26 }
  ] },
  { name: 'Home', seconds: 12.2, keys: [
    { from: [0.79, 1.58, 2.86], look: [0, 1.39, 0], fov: 25 },
    { at: 3.6, from: [0.5, 1.45, 2.78], look: [0, 1.18, -0.15], fov: 30 },
    { at: 6.9, from: [0.13, 1.24, 2.59], look: [0, 1.08, -0.24], fov: 26 },
    { at: 12.2, from: [-0.54, 1.25, 2.28], look: [0, 1.135, -0.23], fov: 23 }
  ] }
]

const oak = '#87462d', walnut = '#502922', brass = '#ca8850', cream = '#ffdc9f', jade = '#456661'
const box = (name, size, at, color = oak, extra = {}) => ({ name, shape: 'box', size, at, color, material: 'matte', ...extra })
const rod = (name, radius, a, b, color = brass) => ({ name, shape: 'cylinder', radius, between: [a, b], color, material: 'satin' })
const row = (count, step) => ({ repeat: { count, step } })
const furniture = (name, kind, at) => ({ name, at,
  group: FURNITURE[kind]().filter(p => p.material !== 'glow').map(p => ({ ...p, name: name + ' ' + p.name })) })

const cord = '#93382a'
const parcel = { name: 'Parcel', at: [-0.64, 0.895, 0.482], turn: [0, -90, 0], group: [
  box('Kraft paper', [0.365, 0.11, 0.185], [0, 0, 0], '#bb713c', { round: 0.009 }),
  ...[-1, 1].flatMap((s, i) => [
    rod('Long string ' + i, 0.003, [-0.1825, s * 0.055, 0], [0.1825, s * 0.055, 0], cord),
    rod('Short string ' + i, 0.003, [0, s * 0.055, -0.093], [0, s * 0.055, 0.093], cord),
    rod('End tie ' + i, 0.003, [s * 0.1825, -0.055, 0], [s * 0.1825, 0.055, 0], cord),
    rod('Side tie ' + i, 0.003, [0, -0.055, s * 0.093], [0, 0.055, s * 0.093], cord),
    box('Fold ' + i, [0.002, 0.054, 0.17], [0.1825 * s, -0.021, 0], '#cb8147'),
    { name: 'Bow ' + i, shape: 'torus', axis: 'y', radius: 0.022, tube: 0.003, at: [0.027 * s, 0.065, 0], scale: [1.34, 1, 0.57], turn: [0, -19, 13 * s], material: 'matte', color: cord },
    rod('Loose end ' + i, 0.003, [0, 0.06, 0], [s * 0.05, 0.059, -s * 0.046], cord)
  ])
] }
const bench = { name: 'Bench', at: [0, 0, -0.41], group: [
  box('Bench seat', [1.83, 0.07, 0.47], [0, 0.425, 0], oak, { round: 0.018, material: 'wood' }),
  box('Bench rail', [1.75, 0.11, 0.055], [0, 0.88, -0.21], oak, { round: 0.01 }),
  box('Spindles', [0.04, 0.39, 0.03], [-0.7, 0.65, -0.21], walnut, row(11, [0.14, 0, 0])),
  ...[-1, 1].flatMap((s, i) => [
    box('Bench upright ' + i, [0.065, 0.98, 0.065], [s * 0.835, 0.49, -0.21], walnut),
    box('Bench foot ' + i, [0.065, 0.4, 0.065], [s * 0.835, 0.2, 0.18], walnut)
  ])
] }
const table = { name: 'Table', at: [-1.22, 0, 0.68], group: [
  box('Scrubbed wood', [1.72, 0.074, 0.78], [0, 0.803, 0], '#b66a42', { material: 'wood', round: 0.016 }),
  box('Apron', [1.56, 0.105, 0.64], [0, 0.72, 0], walnut),
  ...[-1, 1].map((s, i) => box('Trestle ' + i, [0.075, 0.74, 0.075], [s * 0.746, 0.37, -0.28], walnut, row(2, [0, 0, 0.56]))),
  box('Tea towel', [0.46, 0.009, 0.62], [-0.38, 0.844, 0.06], cream, { pattern: { kind: 'checker', size: 0.042, color: '#b65b41' } }),
  { name: 'Bread', shape: 'blob', sticks: [[-0.51, 0.91, 0.03, -0.29, 0.91, -0.02, 0.074]], color: '#be6a31', material: 'crust' }
] }
const kitchen = { name: 'Kitchen', backdrop: true, group: [

  box('Limewash', [7.7, 3.8, 0.1], [0, 1.88, -1.85], '#aa7052'),
  box('Panelling', [7.6, 0.88, 0.08], [0, 0.44, -1.76], jade),
  box('Beading', [0.022, 0.86, 0.024], [-3.5, 0.43, -1.72], '#284946', row(44, [0.166, 0, 0])),
  box('Dado', [7.5, 0.048, 0.13], [0, 0.89, -1.74], walnut),
  box('Left wall', [0.1, 3.8, 5.5], [-2.79, 1.88, 0.86], '#93513e'),
  box('Entry wall', [0.12, 3.8, 1.2], [2.35, 1.88, -1.2], '#9e633e'),
  box('Lintel', [0.16, 1.65, 1.26], [2.35, 2.99, 0], walnut),
  box('Passage', [1.53, 3.8, 0.12], [3.14, 1.88, -0.67], '#32405b'),
  box('Door trim', [0.22, 2.22, 0.085], [2.32, 1.11, -0.57], walnut),
  box('Open door', [1.02, 2.15, 0.077], [2.91, 1.075, -0.55], '#414358'),
  box('Door panels', [0.78, 0.82, 0.046], [2.91, 0.55, -0.5], '#323648', row(2, [0, 1.02, 0])),
  { name: 'Door knob', shape: 'sphere', radius: 0.039, at: [3.31, 1.02, -0.457], color: brass, material: 'metal' },
  box('Midnight', [1.18, 1.34, 0.04], [-0.19, 1.65, -1.78], '#203554'),
  box('Sash', [0.054, 1.4, 0.09], [-0.78, 1.67, -1.73], walnut, row(3, [0.59, 0, 0])),
  box('Rails', [1.23, 0.051, 0.09], [-0.19, 1, -1.72], walnut, row(3, [0, 0.66, 0])),
  box('Sill', [1.42, 0.06, 0.26], [-0.19, 0.965, -1.675], oak),
  ...[-1, 1].map((s, i) => ({ name: 'Linen ' + i, shape: 'cylinder', height: 1.45, radius: 0.049, at: [-0.19 + s * 0.52, 1.79, -1.61], color: '#e1aa76', material: 'matte', ...row(4, [s * 0.071, 0, 0]) })),
  furniture('Dresser', 'shelves', [1.54, 0, -1.56]), furniture('Range', 'stove', [-1.46, 0, -1.39]),
  furniture('Cupboard', 'wardrobe', [-2.35, 0, -1.45]),
  box('Shelf edge', [1.14, 0.029, 0.04], [1.54, 0.55, -1.392], oak, row(3, [0, 0.425, 0])),
  ...[0, 1, 2].flatMap(i => {
    const x = 1.23 + i * 0.31
    return [
      { name: 'Tea tin ' + i, shape: 'cylinder', radius: 0.094, height: 0.187, at: [x, 1.96, -1.53], material: 'satin', color: [jade, '#a8442e', jade][i] },
      { name: 'Tin lid ' + i, shape: 'cylinder', radius: 0.099, height: 0.024, at: [x, 2.052, -1.53], material: 'metal', color: brass },
      box('Label ' + i, [0.083, 0.059, 0.005], [x, 1.96, -1.436], cream)
    ]
  }),
  ...[-1, 1].map((s, i) => ({ name: 'Stoneware ' + i, shape: 'lathe', smooth: true,
    profile: [[0, 0], [0.061, 0], [0.079, 0.095], [0.036, 0.169], [0.036, 0.21], [0.029, 0.21], [0.028, 0.17]],
    at: [-0.19 + 0.31 * s, 0.995, -1.635], color: i ? '#bd6345' : '#799a88', material: 'ceramic' })),
  // The lamp over the table is steady and carries the room; this small one over the range is warm and never quite still.
  rod('Range lamp arm', 0.012, [-1.8, 2.36, -1.73], [-1.8, 2.36, -1.55], brass),
  { name: 'Range lamp shade', shape: 'lathe', at: [-1.8, 2.25, -1.55], profile: [[0.02, 0.12], [0.05, 0.11], [0.12, 0], [0.112, 0], [0.044, 0.1]], color: jade, material: 'satin' },
  { name: 'Range lamp bulb', shape: 'sphere', radius: 0.055, at: [-1.8, 2.25, -1.55], material: 'glow', flicker: 0.35, color: '#ffb974', lamp: { beam: 84, reach: 2.4, bright: 1 } },
  box('Copper rack', [0.8, 0.046, 0.12], [-1.49, 1.89, -1.72], walnut),
  ...[0, 1, 2].flatMap(i => {
    const x = -1.77 + i * 0.27
    return [rod('Handle ' + i, 0.014, [x, 1.89, -1.63], [x, 1.64, -1.63]),
      { name: 'Copper pan ' + i, shape: 'cylinder', axis: 'z', radius: 0.105 + i * 0.009, height: 0.064, at: [x, 1.55, -1.63], material: 'metal', color: '#bb5a32' }]
  })
] }
export default {
  title: 'The late train', person: 1.75, light: 'night', view: { yaw: 0, pitch: 7, turn: 'still' },
  parts: [kitchen,
    box('Pine boards', [10.65, 0.08, 0.213], [0, -0.043, -3.638], '#975733', { material: 'wood', ...row(35, [0, 0, 0.214]) }),
    bench, table, parcel, Mara, Jon,
    { name: 'Simmer', effect: 'steam', size: 0.072, amount: 0.08, at: [-1.6, 0.96, -1.36] },
    rod('Flex', 0.009, [0, 2.24, 0.44], [0, 3.55, 0.44], walnut),
    { name: 'Shade', shape: 'lathe', at: [0, 2.16, 0.44], profile: [[0.025, 0.205], [0.072, 0.2], [0.084, 0.12], [0.255, 0.018], [0.258, 0], [0.245, 0], [0.076, 0.11]], color: jade, material: 'satin' },
    { name: 'Opal glass', shape: 'sphere', radius: 0.155, at: [0, 2.124, 0.44], material: 'glow', color: '#fff0da', lamp: { bright: 1.3 } }
  ]
}
