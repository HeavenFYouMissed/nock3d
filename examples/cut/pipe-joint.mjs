// Two pipes joined by a pair of weld-neck flanges: eight threaded bolts, a gasket, and a weld round each neck.
const R = 0.45, T = 0.22, GAP = 0.07, BOLTS = 8
const steel = { material: 'steel', color: '#b9c0c7' }
const face = GAP / 2 + T // how far out a flange's back is
const neck = 0.55

const side = (word, turn) => ({
  name: `${word} side`, turn: [0, turn, 0], group: [
    {
      name: `${word} flange`, shape: 'cylinder', axis: 'x', radius: 1.1, height: T, round: 0.02, at: [GAP / 2 + T / 2, 0, 0], ...steel,
      join: [{ name: 'Neck', shape: 'lathe', axis: 'x', smooth: true, profile: [[0, 0], [0.68, 0], [0.62, 0.08], [0.53, 0.24], [R + 0.015, 0.42], [R, neck], [0, neck]], at: [T / 2 - 0.01, 0, 0] }],
      cut: [
        { name: 'Bore', shape: 'cylinder', axis: 'x', radius: R - 0.07, height: 4 },
        { name: 'Bolt hole', shape: 'cylinder', axis: 'x', radius: 0.085, height: 1, at: [0, 0.86, 0], around: { count: BOLTS, axis: 'x' } }
      ]
    },
    { name: `${word} weld`, shape: 'weld', axis: 'x', radius: R, width: 0.075, at: [face + neck, 0, 0], material: 'steel', color: '#b9aca0' },
    { name: `${word} pipe`, shape: 'pipe', axis: 'x', radius: R, innerRadius: R - 0.07, height: 1.5, at: [face + neck + 0.75, 0, 0], material: 'steel', color: '#7f92a6' }
  ]
})

export default {
  title: 'Pipe joint',
  view: { yaw: 35, pitch: 20 },
  parts: [
    side('Right', 0), side('Left', 180),
    { name: 'Gasket', shape: 'pipe', axis: 'x', radius: 1.04, innerRadius: R - 0.07, height: GAP, material: 'rubber', color: '#c8402f' },
    { name: 'Bolt', shape: 'bolt', axis: '-x', radius: 0.075, nut: 2 * face, washer: true, at: [-face, 0.86, 0], around: { count: BOLTS, axis: 'x' }, material: 'steel', color: '#c9b98f' }
  ]
}
