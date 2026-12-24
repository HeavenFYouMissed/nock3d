// A station wall of three plates, with twenty windows cut through everything in one line.
const window = { name: 'Window', shape: 'extrude', depth: 2, bevel: 0, outline: [[-0.42, -0.6], [0.24, -0.6], [0.42, -0.42], [0.42, 0.6], [-0.24, 0.6], [-0.42, 0.42]] }

export default {
  title: 'Station wall',
  view: { yaw: 24, pitch: 8 },
  parts: [
    {
      name: 'Hull wall', inside: '#ff8a2a',
      group: [
        { name: 'Wall plate', shape: 'box', size: [16, 6, 0.4], round: 0.03, color: '#4a525c', material: 'satin' },
        { name: 'Upper armour', shape: 'box', size: [15.6, 2.3, 0.22], round: 0.05, at: [0, 1.5, 0.3], color: '#aab2ba', material: 'satin' },
        { name: 'Lower armour', shape: 'box', size: [15.6, 2.3, 0.22], round: 0.05, at: [0, -1.5, 0.3], color: '#aab2ba', material: 'satin' }
      ],
      cut: [
        { name: 'Window rows', group: [{ ...window, at: [-6.75, 1.5, 0], repeat: { count: 10, step: [1.5, 0, 0] } }], repeat: { count: 2, step: [0, -3, 0] } },
        { name: 'Seam', shape: 'box', size: [0.05, 9, 0.2], at: [-6, 0, 0.42], repeat: { count: 9, step: [1.5, 0, 0] } },
        { name: 'Vent slot', shape: 'capsule', axis: 'x', radius: 0.07, length: 0.7, at: [-6.75, 0.13, 0.2], repeat: { count: 10, step: [1.5, 0, 0] } }
      ]
    },
    { name: 'Glass', shape: 'box', size: [15.4, 5.4, 0.05], at: [0, 0, -0.08], material: 'glow', color: '#1f7fd0' },
    { name: 'Rail', shape: 'cylinder', axis: 'x', radius: 0.07, height: 15.6, at: [0, -0.2, 0.36], color: '#ff8a2a', material: 'paint' },
    { name: 'Floor', shape: 'box', size: [16, 0.2, 3], at: [0, -3.1, 1.3], color: '#3a4049', material: 'satin' }
  ]
}
