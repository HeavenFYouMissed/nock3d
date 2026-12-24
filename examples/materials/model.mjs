// A shelf of samples: every real material by its name, new and worn, on balls, a pipe, a kettle, a gear and small walls.
const ball = (name, x, y, more) => ({ name, shape: 'sphere', radius: 0.42, at: [x, y + 0.42, 0], ...more })
const wall = (name, x, y, more) => ({ name, shape: 'box', size: [0.95, 0.9, 0.24], round: 0.01, at: [x, y + 0.45, 0], ...more })
const shelf = (name, y) => ({ name, shape: 'box', size: [9.4, 0.12, 1.5], round: 0.02, at: [0, y - 0.06, 0], material: 'wood', finish: 'satin', color: '#5a4535' })
const X = k => -4.05 + k * 1.0125

const metals = [
  ['Copper new', { material: 'copper' }], ['Copper worn', { material: 'copper', wear: 0.45 }], ['Copper green', { material: 'copper', finish: 'patina', wear: 0.5 }],
  ['Brass', { material: 'brass' }], ['Bronze', { material: 'bronze', wear: 0.35 }], ['Gold', { material: 'gold' }],
  ['Chrome', { material: 'chrome' }], ['Steel polished', { material: 'steel', finish: 'polished' }], ['Steel brushed', { material: 'steel', finish: 'brushed' }]
]
const kettle = {
  name: 'Kettle', at: [-3.3, 0, 0], group: [
    { name: 'Kettle body', shape: 'lathe', smooth: true, profile: [[0, 0], [0.4, 0], [0.5, 0.08], [0.52, 0.24], [0.42, 0.46], [0.24, 0.58], [0.2, 0.6]], material: 'copper', wear: 0.3 },
    { name: 'Kettle lid', shape: 'lathe', smooth: true, profile: [[0.21, 0.59], [0.18, 0.65], [0.06, 0.69], [0, 0.69]], material: 'copper', wear: 0.2 },
    { name: 'Kettle knob', shape: 'sphere', radius: 0.055, at: [0, 0.74, 0], material: 'brass' },
    { name: 'Kettle spout', shape: 'tube', path: [[0.42, 0.2, 0], [0.62, 0.32, 0], [0.7, 0.52, 0], [0.82, 0.58, 0]], radius: 0.05, material: 'copper', wear: 0.3 },
    { name: 'Kettle handle', shape: 'tube', path: [[-0.3, 0.52, 0], [-0.28, 0.86, 0], [0, 1.02, 0], [0.28, 0.86, 0], [0.3, 0.52, 0]], radius: 0.032, material: 'cast-iron' }
  ]
}
const pipe = {
  name: 'Pipework', at: [-1.2, 0.3, 0], group: [
    { name: 'Pipe', shape: 'tube', path: [[-0.75, 0, 0], [0.35, 0, 0], [0.6, 0.1, 0], [0.7, 0.35, 0], [0.7, 0.8, 0]], radius: 0.13, material: 'copper', wear: 0.55 },
    { name: 'Flange', shape: 'cylinder', axis: 'x', radius: 0.27, height: 0.09, round: 0.012, at: [-0.72, 0, 0], material: 'brass', wear: 0.35 },
    { name: 'Bolts', shape: 'cylinder', axis: 'x', radius: 0.03, height: 0.15, at: [-0.72, 0.2, 0], around: { count: 6, axis: 'x', center: [-0.72, 0, 0] }, material: 'steel', finish: 'brushed' },
    { name: 'Sleeve', shape: 'cylinder', axis: 'x', radius: 0.165, height: 0.16, round: 0.015, at: [-0.1, 0, 0], material: 'brass' }
  ]
}

export default {
  title: 'Materials',
  light: 'dark',
  view: { yaw: 0, pitch: 9, zoom: 1.4, turn: 'still' },
  parts: [
    shelf('Top shelf', 2.6), shelf('Middle shelf', 1.3), shelf('Low shelf', 0), shelf('Floor shelf', -1.3),
    ...metals.map(([name, look], k) => ball(name, X(k), 2.6, look)),
    ball('Cast iron', X(0), 1.3, { material: 'cast-iron' }), ball('Rusty iron', X(1), 1.3, { material: 'cast-iron', wear: 0.8 }),
    { name: 'Painted box', shape: 'box', size: [0.75, 0.75, 0.6], round: 0.03, at: [X(2), 1.3 + 0.375, 0], turn: [0, 28, 0], material: 'paint:red', wear: 0.55 },
    ball('Oak', X(3), 1.3, { material: 'wood', wear: 0 }), wall('Boards', X(4), 1.3, { material: 'wood', wear: 0.6 }),
    ball('Cloth', X(5), 1.3, { material: 'cloth' }), ball('Leather', X(6), 1.3, { material: 'leather', wear: 0.3 }), ball('Skin', X(7), 1.3, { material: 'skin' }),
    ball('Clear glass', X(8), 1.3, { material: 'clear-glass' }),
    kettle, pipe,
    { name: 'Gear', shape: 'gear', radius: 0.5, teeth: 18, depth: 0.2, holeRadius: 0.13, at: [0.75, 0.5, 0], turn: [0, -22, 0], material: 'steel', finish: 'brushed', wear: 0.3 },
    { name: 'Iron gear', shape: 'gear', radius: 0.42, teeth: 14, depth: 0.2, holeRadius: 0.1, at: [1.75, 0.42, 0], turn: [0, 20, 0], material: 'cast-iron', wear: 0.5 },
    { name: 'Gold cup', shape: 'lathe', smooth: true, profile: [[0, 0], [0.24, 0], [0.24, 0.04], [0.06, 0.12], [0.05, 0.3], [0.2, 0.42], [0.3, 0.62], [0.32, 0.86], [0.3, 0.86], [0.27, 0.62], [0, 0.44]], at: [2.7, 0, 0], material: 'gold', wear: 0.25 },
    { name: 'Green drum', shape: 'cylinder', radius: 0.4, height: 0.85, round: 0.02, at: [3.8, 0.425, 0], material: 'paint:green', wear: 0.5 },
    { name: 'Yard', group: [
      wall('Brick wall', -3.9, -1.3, { material: 'brick' }), wall('Stone wall', -2.7, -1.3, { material: 'stone', wear: 0.4 }),
      { name: 'Roof', shape: 'box', size: [1.05, 0.08, 1.1], at: [-1.45, -0.85, 0], turn: [48, 0, 0], material: 'tiles', wear: 0.3 },
      wall('Plaster', -0.2, -1.3, { material: 'plaster', wear: 0.5 }), ball('Smooth stone', 0.95, -1.3, { material: 'stone', finish: 'smooth' }),
      { name: 'Wet ground', shape: 'box', size: [2.2, 0.1, 1.3], at: [2.75, -1.25, 0], material: 'wet-ground' }
    ] }
  ]
}
