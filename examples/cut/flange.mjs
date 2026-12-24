// A weld-neck pipe flange, drilled for eight bolts: one closed solid.
const PLATE = 0.24, NECK = 0.62, BOLTS = 8
const top = PLATE / 2

export default {
  title: 'Weld-neck flange',
  view: { yaw: 32, pitch: 34 },
  parts: [{
    name: 'Flange', shape: 'cylinder', radius: 1, height: PLATE, round: 0.02, at: [0, PLATE / 2, 0], material: 'steel', inside: '#c9a86a',
    join: [
      { name: 'Raised face', shape: 'cylinder', radius: 0.56, height: 0.06, round: 0, at: [0, -top - 0.01, 0] },
      { name: 'Neck', shape: 'lathe', profile: [[0, -0.02], [0.6, -0.02], [0.5, 0.06], [0.43, 0.2], [0.37, 0.42], [0.37, NECK - 0.03], [0.34, NECK], [0, NECK]], at: [0, top, 0] }
    ],
    cut: [
      { name: 'Bore', shape: 'cylinder', radius: 0.29, height: 3 },
      { name: 'Bolt hole', shape: 'cylinder', radius: 0.085, height: 1, at: [0.78, 0, 0], around: { count: BOLTS } }
    ]
  }]
}
