// A small lighthouse on its rock: the piece that stands in the room while somebody is shown how it works (viewer/first-look.mjs).
// Metres, y up; as big as a model one walks round: every group is drawn at 0.42 of its written size.
const STRIPES = '#b5332b'

export default {
  title: 'Lighthouse', view: { yaw: 24, pitch: 10 },
  parts: [
    { name: 'Sea', scale: 0.42, group: [
      { name: 'Water', shape: 'cylinder', radius: 5.2, height: 1.3, at: [0, -0.52, 0], round: 0.05, material: 'satin', color: '#1d5465' },
      { name: 'Sea bed', shape: 'cylinder', radius: 5.24, height: 0.34, at: [0, -1.32, 0], material: 'stone', finish: 'smooth', color: '#39464a' }
    ] },
    { name: 'Rock', scale: 0.42, group: [
      { name: 'Rock heart', shape: 'polyhedron', faces: 20, radius: 2.6, at: [0, -0.1, 0], turn: [12, 30, 5], scale: [1.05, 0.46, 0.98], material: 'stone', finish: 'smooth', color: '#77716a' },
      { name: 'Rock 1', shape: 'polyhedron', faces: 20, radius: 1.16, at: [2.823, 0.646, 0], turn: [0, 0, 0], material: 'stone', finish: 'smooth', color: '#6f6a64' },
      { name: 'Rock 2', shape: 'polyhedron', faces: 20, radius: 1.496, at: [2.241, 0.598, 1.777], turn: [37, 61, 23], material: 'stone', finish: 'smooth', color: '#807a71' },
      { name: 'Rock 3', shape: 'polyhedron', faces: 20, radius: 1.312, at: [1.356, 0.395, 2.026], turn: [74, 122, 46], material: 'stone', finish: 'smooth', color: '#5f5b58' },
      { name: 'Rock 4', shape: 'polyhedron', faces: 20, radius: 1.263, at: [0.177, 0.587, 2.798], turn: [21, 3, 9], material: 'stone', finish: 'smooth', color: '#8d867a' },
      { name: 'Rock 5', shape: 'polyhedron', faces: 20, radius: 1.474, at: [-1.481, 0.541, 2.501], turn: [58, 64, 32], material: 'stone', finish: 'smooth', color: '#6f6a64' },
      { name: 'Rock 6', shape: 'polyhedron', faces: 20, radius: 1.38, at: [-2.566, 0.698, 1.177], turn: [5, 125, 55], material: 'stone', finish: 'smooth', color: '#807a71' },
      { name: 'Rock 7', shape: 'polyhedron', faces: 20, radius: 0.816, at: [-2.586, 0.612, 0.067], turn: [42, 6, 18], material: 'stone', finish: 'smooth', color: '#5f5b58' },
      { name: 'Rock 8', shape: 'polyhedron', faces: 20, radius: 1.331, at: [-2.463, 0.59, -0.639], turn: [79, 67, 41], material: 'stone', finish: 'smooth', color: '#8d867a' },
      { name: 'Rock 9', shape: 'polyhedron', faces: 20, radius: 0.956, at: [-1.508, 0.688, -1.813], turn: [26, 128, 4], material: 'stone', finish: 'smooth', color: '#6f6a64' },
      { name: 'Rock 10', shape: 'polyhedron', faces: 20, radius: 1.499, at: [-0.506, 0.644, -2.265], turn: [63, 9, 27], material: 'stone', finish: 'smooth', color: '#807a71' },
      { name: 'Rock 11', shape: 'polyhedron', faces: 20, radius: 1.265, at: [1.104, 0.381, -2.231], turn: [10, 70, 50], material: 'stone', finish: 'smooth', color: '#5f5b58' },
      { name: 'Rock 12', shape: 'polyhedron', faces: 20, radius: 1.096, at: [1.867, 0.621, -1.54], turn: [47, 131, 13], material: 'stone', finish: 'smooth', color: '#8d867a' },
      { name: 'Rock 13', shape: 'polyhedron', faces: 20, radius: 1.271, at: [2.75, 0.446, -0.706], turn: [84, 12, 36], material: 'stone', finish: 'smooth', color: '#6f6a64' },
      { name: 'Grass', shape: 'sphere', size: [3.3, 1.4, 3], at: [0, 1.1, 0], material: 'matte', color: '#66794a' }
    ] },
    { name: 'Tower', scale: 0.42, group: [
      { name: 'Footing', shape: 'cylinder', radius: 1.22, radiusTop: 1.14, height: 0.42, at: [0, 1.95, 0], round: 0.03, material: 'stone', color: '#a59d90' },
      { name: 'Tower ring 1', shape: 'cylinder', radius: 1, radiusTop: 0.925, height: 1.02, at: [0, 2.67, 0], material: 'paint:#f0ece2', wear: 0.14 },
      { name: 'Tower ring 2', shape: 'cylinder', radius: 0.925, radiusTop: 0.85, height: 1.02, at: [0, 3.69, 0], material: `paint:${STRIPES}`, wear: 0.14 },
      { name: 'Tower ring 3', shape: 'cylinder', radius: 0.85, radiusTop: 0.775, height: 1.02, at: [0, 4.71, 0], material: 'paint:#f0ece2', wear: 0.14 },
      { name: 'Tower ring 4', shape: 'cylinder', radius: 0.775, radiusTop: 0.7, height: 1.02, at: [0, 5.73, 0], material: `paint:${STRIPES}`, wear: 0.14 },
      { name: 'Tower ring 5', shape: 'cylinder', radius: 0.7, radiusTop: 0.625, height: 1.02, at: [0, 6.75, 0], material: 'paint:#f0ece2', wear: 0.14 }
    ] },
    { name: 'Gallery', scale: 0.42, group: [
      { name: 'Gallery cove', shape: 'cylinder', radius: 0.63, radiusTop: 1, height: 0.26, at: [0, 7.37, 0], material: 'plaster', color: '#e6e1d5' },
      { name: 'Gallery floor', shape: 'cylinder', radius: 1.08, height: 0.1, at: [0, 7.54, 0], round: 0.02, material: 'cast-iron', color: '#33383e' },
      { name: 'Rail post', shape: 'cylinder', radius: 0.018, height: 0.5, at: [1.01, 7.83, 0], around: { count: 18 }, material: 'cast-iron', color: '#33383e' },
      { name: 'Rail 1', shape: 'torus', axis: 'y', radius: 1.01, tube: 0.02, at: [0, 7.85, 0], material: 'cast-iron', color: '#33383e' },
      { name: 'Rail 2', shape: 'torus', axis: 'y', radius: 1.01, tube: 0.02, at: [0, 8.08, 0], material: 'cast-iron', color: '#33383e' }
    ] },
    { name: 'Lantern', scale: 0.42, group: [
      { name: 'Lamp base', shape: 'cylinder', radius: 0.58, height: 0.26, at: [0, 7.7, 0], material: `paint:${STRIPES}`, wear: 0.1 },
      { name: 'Lamp', shape: 'cylinder', radius: 0.24, height: 0.55, at: [0, 8.14, 0], round: 0.08, material: 'glow', color: '#ffcf73' },
      { name: 'Lantern bar', shape: 'cylinder', radius: 0.022, height: 0.8, at: [0.53, 8.2, 0], around: { count: 8 }, material: 'cast-iron', color: '#33383e' },
      { name: 'Lantern glass', shape: 'pipe', radius: 0.5, innerRadius: 0.485, height: 0.76, at: [0, 8.2, 0], material: 'glass', color: '#dff0f5' }
    ] },
    { name: 'Roof and rod', scale: 0.42, group: [
      { name: 'Roof', shape: 'cone', radius: 0.74, height: 0.62, at: [0, 8.9, 0], material: `paint:${STRIPES}`, wear: 0.12 },
      { name: 'Roof edge', shape: 'torus', axis: 'y', radius: 0.7, tube: 0.035, at: [0, 8.61, 0], material: 'cast-iron', color: '#33383e' },
      { name: 'Roof ball', shape: 'sphere', radius: 0.09, at: [0, 9.24, 0], material: 'brass' },
      { name: 'Lightning rod', shape: 'cylinder', radius: 0.012, height: 0.5, at: [0, 9.5, 0], material: 'steel' }
    ] },
    { name: 'Door and windows', scale: 0.42, group: [
      { name: 'Door frame', shape: 'box', size: [0.74, 1.22, 0.2], at: [0, 2.76, 0.93], round: 0.03, material: 'stone', color: '#a59d90' },
      { name: 'Door', shape: 'box', size: [0.52, 1.04, 0.1], at: [0, 2.7, 1.02], round: 0.015, material: 'paint:#2f5d73', wear: 0.2 },
      { name: 'Door knob', shape: 'sphere', radius: 0.035, at: [0.19, 2.68, 1.09], material: 'brass' },
      { name: 'Window 1', at: [0, 4.35, 0], turn: [0, 0, 0], group: [{ name: 'Window 1 frame', shape: 'box', size: [0.34, 0.5, 0.12], at: [0, 0, 0.819], round: 0.02, material: 'stone', color: '#a59d90' }, { name: 'Window 1 light', shape: 'box', size: [0.22, 0.38, 0.04], at: [0, 0, 0.874], material: 'glow', color: '#ffc067' }] },
      { name: 'Window 2', at: [0, 6.1, 0], turn: [0, 0, 0], group: [{ name: 'Window 2 frame', shape: 'box', size: [0.34, 0.5, 0.12], at: [0, 0, 0.69], round: 0.02, material: 'stone', color: '#a59d90' }, { name: 'Window 2 light', shape: 'box', size: [0.22, 0.38, 0.04], at: [0, 0, 0.745], material: 'glow', color: '#ffc067' }] },
      { name: 'Window 3', at: [0, 5.2, 0], turn: [0, 70, 0], group: [{ name: 'Window 3 frame', shape: 'box', size: [0.34, 0.5, 0.12], at: [0, 0, 0.756], round: 0.02, material: 'stone', color: '#a59d90' }, { name: 'Window 3 light', shape: 'box', size: [0.22, 0.38, 0.04], at: [0, 0, 0.811], material: 'glow', color: '#ffc067' }] },
      { name: 'Window 4', at: [0, 3.9, 0], turn: [0, -75, 0], group: [{ name: 'Window 4 frame', shape: 'box', size: [0.34, 0.5, 0.12], at: [0, 0, 0.852], round: 0.02, material: 'stone', color: '#a59d90' }, { name: 'Window 4 light', shape: 'box', size: [0.22, 0.38, 0.04], at: [0, 0, 0.907], material: 'glow', color: '#ffc067' }] }
    ] },
    { name: 'Stairs and jetty', scale: 0.42, group: [
      { name: 'Step 1', shape: 'box', size: [0.95, 0.2, 0.42], at: [0, 2, 1.3], round: 0.02, material: 'stone', color: '#a29a8d' },
      { name: 'Step 2', shape: 'box', size: [1.01, 0.2, 0.42], at: [0, 1.8, 1.62], round: 0.02, material: 'stone', color: '#968e82' },
      { name: 'Step 3', shape: 'box', size: [1.07, 0.2, 0.42], at: [0, 1.6, 1.94], round: 0.02, material: 'stone', color: '#a29a8d' },
      { name: 'Step 4', shape: 'box', size: [1.13, 0.2, 0.42], at: [0, 1.4, 2.26], round: 0.02, material: 'stone', color: '#968e82' },
      { name: 'Step 5', shape: 'box', size: [1.19, 0.2, 0.42], at: [0, 1.2, 2.58], round: 0.02, material: 'stone', color: '#a29a8d' },
      { name: 'Step 6', shape: 'box', size: [1.25, 0.2, 0.42], at: [0, 1, 2.9], round: 0.02, material: 'stone', color: '#968e82' },
      { name: 'Jetty planks', shape: 'box', size: [1.05, 0.07, 0.24], at: [0, 0.5, 3.1], repeat: { count: 7, step: [0, 0, 0.28] }, material: 'wood', color: '#8a6a49' },
      { name: 'Jetty post', shape: 'cylinder', radius: 0.07, height: 1.2, at: [0.5, 0.3, 3.5], mirror: 'x', material: 'wood', color: '#5f4a36' },
      { name: 'Jetty end post', shape: 'cylinder', radius: 0.07, height: 1.4, at: [0.5, 0.4, 4.65], mirror: 'x', material: 'wood', color: '#5f4a36' }
    ] },
    { name: 'Boat', scale: 0.42, at: [0.65, 0.084, 1.722], turn: [0, 20, 0], move: { type: 'swing', axis: 'x', angle: 3, period: 4 }, group: [
      { name: 'Hull', shape: 'loft', sections: [{ x: -0.72, width: 0.4, height: 0.3, y: 0.06, round: 0.5 }, { x: -0.3, width: 0.62, height: 0.36, y: 0.02, round: 0.6 }, { x: 0.25, width: 0.56, height: 0.37, y: 0.04, round: 0.6 }, { x: 0.8, width: 0.08, height: 0.32, y: 0.12, round: 0.5 }], smooth: true, material: 'paint:#e8b23c', wear: 0.2 },
      { name: 'Boat inside', shape: 'box', size: [1.05, 0.03, 0.4], at: [-0.05, 0.215, 0], round: 0.012, material: 'wood', color: '#6f5237' },
      { name: 'Boat bench', shape: 'box', size: [0.16, 0.05, 0.52], at: [-0.15, 0.27, 0], material: 'wood', color: '#a07c55' }
    ] }
  ]
}
