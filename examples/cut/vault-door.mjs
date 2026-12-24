// A bank vault door standing open in its frame: the door is one solid, turned, drilled and machined.
const R = 2, THICK = 0.5, BOLTS = 12
const steel = { material: 'steel' }
const ring = (radius, count) => ({ at: [radius, 0, 0], around: { count, axis: 'z' } })

export default {
  title: 'Vault door',
  view: { yaw: 34, pitch: 12 },
  parts: [
    {
      name: 'Wall', shape: 'box', size: [6.4, 5.6, 0.7], round: 0.04, at: [0, 0, -0.75], color: '#7d858d', material: 'satin', inside: '#c08a3e',
      cut: [
        { name: 'Doorway', shape: 'cylinder', axis: 'z', radius: 1.72, height: 2 },
        { name: 'Step in the frame', shape: 'cylinder', axis: 'z', radius: 1.98, height: 0.36, at: [0, 0, 0.35] },
        { name: 'Wall bolt', shape: 'cylinder', axis: 'z', radius: 0.09, height: 0.3, ...ring(2.42, 20), at: [2.42, 0, 0.35] }
      ]
    },
    {
      name: 'Door', at: [-2.35, 0, 0.1], turn: [0, -112, 0],
      group: [{
        name: 'Hinged door', at: [2.35, 0, 0],
        group: [
          { name: 'Hinge arm', shape: 'box', size: [0.75, 0.34, 0.24], round: 0.04, at: [-2.1, 1.0, 0], mirror: 'y', material: 'steel', cut: [{ shape: 'cylinder', radius: 0.1, height: 1, at: [-0.25, 0, 0] }] },
          {
            name: 'Door plate', shape: 'cylinder', axis: 'z', radius: R, height: THICK, round: 0.05, ...steel, inside: '#b8863c',
            join: [
              { name: 'Plug', shape: 'cylinder', axis: 'z', radius: 1.66, height: 0.36, round: 0.03, at: [0, 0, -0.4] },
              { name: 'Boss', shape: 'cylinder', axis: 'z', radius: 0.6, height: 0.2, round: 0.04, at: [0, 0, 0.32] }
            ],
            cut: [
              { name: 'Ring groove', shape: 'pipe', axis: 'z', radius: 1.42, innerRadius: 1.3, height: 0.2, at: [0, 0, 0.25] },
              { name: 'Pocket', shape: 'extrude', depth: 0.3, bevel: 0, outline: [[0.76, -0.16], [1.18, -0.26], [1.18, 0.26], [0.76, 0.16]], at: [0, 0, 0.25], around: { count: 8, axis: 'z' } },
              { name: 'Rim hole', shape: 'cylinder', axis: 'z', radius: 0.07, height: 0.3, ...ring(1.7, 24), at: [1.7, 0, 0.25] },
              { name: 'Lock bore', shape: 'cylinder', axis: 'x', radius: 0.135, height: 0.7, ...ring(1.5, BOLTS), at: [1.5, 0, -0.4] },
              { name: 'Spindle bore', shape: 'cylinder', axis: 'z', radius: 0.13, height: 3 }
            ]
          },
          { name: 'Locking bolt', shape: 'cylinder', axis: 'x', radius: 0.12, height: 0.62, round: 0.03, material: 'metal', ...ring(1.55, BOLTS), at: [1.55, 0, -0.4] },
          {
            name: 'Wheel', at: [0, 0, 0.72], move: { type: 'spin', axis: 'z', speed: 0.15 },
            group: [
              { name: 'Wheel rim', shape: 'torus', axis: 'z', radius: 0.72, tube: 0.05, material: 'brass', color: 'brass' },
              { name: 'Spoke', shape: 'cylinder', axis: 'x', radius: 0.035, height: 0.72, material: 'brass', color: 'brass', at: [0.36, 0, 0], around: { count: 5, axis: 'z' } },
              { name: 'Hub', shape: 'cylinder', axis: 'z', radius: 0.16, height: 0.16, round: 0.03, material: 'brass', color: 'brass' },
              { name: 'Spindle', shape: 'cylinder', axis: 'z', radius: 0.12, height: 1.44, at: [0, 0, -0.58], material: 'metal' }
            ]
          }
        ]
      }]
    },
    { name: 'Hinge block', shape: 'box', size: [0.4, 0.2, 0.62], round: 0.03, at: [-2.35, 1.29, -0.12], repeat: { count: 2, step: [0, -0.58, 0] }, mirror: 'y', material: 'steel' },
    { name: 'Hinge pin', shape: 'cylinder', radius: 0.1, height: 0.8, at: [-2.35, 1.0, 0.1], mirror: 'y', round: 0.03, material: 'metal' }
  ]
}
