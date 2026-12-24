// An armoured car's hull: one lofted body with four wheel arches, a hatch, slits and vents cut out of it.
const arch = (x, name) => ({ name, shape: 'cylinder', axis: 'z', radius: 0.62, height: 0.7, at: [x, -0.45, 0.95], mirror: 'z' })
const wheel = (name, x) => ({ name, shape: 'pipe', axis: 'z', radius: 0.5, innerRadius: 0.24, height: 0.34, at: [x, -0.5, 0.92], mirror: 'z', material: 'rubber', move: { type: 'spin', axis: 'z', speed: -0.4 } })

export default {
  title: 'Armoured hull',
  view: { yaw: 32, pitch: 16 },
  parts: [
    {
      name: 'Hull', shape: 'extrude', depth: 2.2, bevel: 0.05, color: '#6b7752', material: 'satin', inside: '#2a2d26',
      outline: [[-2.6, -0.5], [-2.35, -0.72], [2.3, -0.72], [2.85, -0.15], [2.1, 0.22], [1.35, 0.82], [-1.9, 0.82], [-2.6, 0.4]],
      cut: [
        arch(-1.65, 'Rear arch'), arch(1.65, 'Front arch'),
        { name: 'Hatch', shape: 'cylinder', radius: 0.42, height: 0.8, at: [-0.5, 0.8, 0] },
        { name: 'Side slit', shape: 'box', size: [0.5, 0.12, 0.5], round: 0.04, at: [-0.9, 0.5, 1.1], repeat: { count: 3, step: [0.8, 0, 0] }, mirror: 'z' },
        { name: 'Windscreen', shape: 'box', size: [0.7, 0.24, 1.3], round: 0.05, at: [1.75, 0.53, 0], turn: [0, 0, -39] },
        { name: 'Engine vent', shape: 'box', size: [0.08, 0.3, 1.2], at: [-1.75, 0.8, 0], repeat: { count: 5, step: [0.14, 0, 0] } }
      ]
    },
    wheel('Rear wheels', -1.65), wheel('Front wheels', 1.65),
    { name: 'Hub', shape: 'cylinder', axis: 'z', radius: 0.25, height: 0.3, at: [-1.65, -0.5, 0.92], repeat: { count: 2, step: [3.3, 0, 0] }, mirror: 'z', material: 'steel', cut: [{ shape: 'cylinder', axis: 'z', radius: 0.035, height: 1, at: [0.15, 0, 0], around: { count: 5, axis: 'z' } }] }
  ]
}
