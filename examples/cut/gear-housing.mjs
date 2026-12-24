// A gearbox housing cast in one piece: hollow, bored for two shafts, with a bolted flange. Its two gears turn inside.
const bolt = (x, y) => ({ name: 'Bolt hole', shape: 'cylinder', axis: 'z', radius: 0.07, height: 3, at: [x, y, 0] })
const gear = (name, x, radius, teeth, speed, phase) => ({ name, shape: 'gear', axis: 'z', radius, teeth, depth: 0.4, holeRadius: 0.16, at: [x, 0, 0], turn: [0, 0, phase], material: 'brass', color: 'brass', move: { type: 'spin', axis: 'z', speed } })

export default {
  title: 'Gear housing',
  view: { yaw: 28, pitch: 22 },
  parts: [
    {
      name: 'Housing', join: true, color: '#8f9aa5', material: 'satin', inside: '#d8dce0',
      group: [
        { name: 'Large drum', shape: 'cylinder', axis: 'z', radius: 1.3, height: 1.1, round: 0.06, at: [-0.7, 0, 0] },
        { name: 'Small drum', shape: 'cylinder', axis: 'z', radius: 0.85, height: 1.1, round: 0.06, at: [1, 0, 0] },
        { name: 'Flange', shape: 'box', size: [4.4, 1.9, 0.18], round: 0.03, at: [-0.1, 0, 0.42] },
        { name: 'Foot', shape: 'box', size: [3.2, 0.3, 1.1], round: 0.04, at: [-0.2, -1.32, 0] },
        { name: 'Bearing boss', shape: 'cylinder', axis: 'z', radius: 0.42, height: 0.3, round: 0.03, at: [-0.7, 0, -0.65], repeat: { count: 2, step: [1.7, 0, 0] } }
      ],
      cut: [
        { name: 'Large chamber', shape: 'cylinder', axis: 'z', radius: 1.15, height: 1.2, at: [-0.7, 0, 0.2] },
        { name: 'Small chamber', shape: 'cylinder', axis: 'z', radius: 0.7, height: 1.2, at: [1, 0, 0.2] },
        { name: 'Shaft bore', shape: 'cylinder', axis: 'z', radius: 0.18, height: 4, at: [-0.7, 0, 0], repeat: { count: 2, step: [1.7, 0, 0] } },
        { ...bolt(-2.12, 0.78), mirror: 'y' }, { ...bolt(1.92, 0.78), mirror: 'y' },
        { name: 'Foot bolt', shape: 'cylinder', radius: 0.09, height: 1, at: [-1.5, -1.3, -0.3], repeat: { count: 2, step: [2.6, 0, 0] } }
      ]
    },
    gear('Large gear', -0.7, 1.05, 24, 0.1, 0), gear('Pinion', 1, 0.62, 14, -0.1714, 0),
    { name: 'Shaft', shape: 'cylinder', axis: 'z', radius: 0.16, height: 2.4, at: [-0.7, 0, -0.1], repeat: { count: 2, step: [1.7, 0, 0] }, material: 'steel', round: 0.02 }
  ]
}
