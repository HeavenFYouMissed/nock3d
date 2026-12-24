// Through the showroom in one flight, without a cut: in under the gate, round the floating Solvane while it opens, along the
// materials, through the car in pieces, the three tanks and their times, the house, the machines, and all of it at the end.
//   nice node bin/nock3d.mjs film examples/showroom/fly.mjs --samples 48
import whole, { walk } from './model.mjs'

const wide = [[0, 0], [5, 0], [6.8, 1]] // [second, how far open]: nobody presses a door in a film
const opening = list => list.map(({ move, group, ...part }) => ({
  ...part, ...(group && { group: opening(group) }),
  ...(move && { move: move.press?.includes('Open the Solvane') ? { type: 'track', smooth: true, keys: wide.map(([at, open]) => ({ at, turn: ['x', 'y', 'z'].map(axis => axis === move.axis ? move.angle * open : 0) })) } : move })
}))
const SCREEN = [-14.5, 2.7, -11.5] // the middle of the picture on it; it faces +x
export { walk }
export default { ...whole, parts: opening(whole.parts) }

export const shots = [{
  name: 'Fly-through', seconds: 44, shutter: 0.4, keys: [
    { at: 0, from: [0.6, 1.75, 15], look: [0, 1.7, 4], fov: 58 },
    { at: 3, from: [2.8, 1.6, 9], look: [0, 1.05, 4.2], fov: 54 },
    { at: 5.6, from: [4.3, 1.5, 4.4], look: [0, 1, 4.2] },
    { at: 7.8, from: [2.9, 2.1, 0.9], look: [-0.4, 1, 3.8] },
    { at: 10, from: [-1, 3.2, 0.6], look: [-6.4, 1.6, 1.8] }, // over its tail, and the materials are there
    { at: 12.2, from: [-6.6, 2.2, 1.7], look: [-12.4, 1.8, 0.4] },
    { at: 14, from: [-9.2, 2.2, 1.5], look: [-11, 1.4, -3.6] }, // along the shelf, and round
    { at: 16.2, from: [-10.6, 2.4, -0.4], look: [-7, 1, -2.7] }, // beside the car in pieces, then above it
    { at: 18.4, from: [-10.4, 2.9, -3.8], look: [-6, 1.1, -5] },
    // Round to the screen behind the grey barrel, and slowly nearer: the car is being built on it.
    { at: 21.9, from: [-7, 2.9, -8.8], look: SCREEN },
    { at: 27, from: [-8.6, 2.75, -11.2], look: SCREEN },
    { at: 29.2, from: [-6.6, 3, -8.8], look: [-5.4, 4, -21] },
    { at: 31.4, from: [-2, 3, -7.6], look: [-0.8, 5.6, -24], fov: 62 }, // one slow pass by the tanks and their times
    { at: 33.8, from: [1.6, 3.1, -6.6], look: [3.6, 5, -22], fov: 62 },
    { at: 36.4, from: [4, 3.2, -1.2], look: [12, 2.8, -7], fov: 58 },
    { at: 38.6, from: [4.4, 2.6, 0.8], look: [9.6, 1.5, -1.6], fov: 53 },
    { at: 41, from: [2.6, 6.4, 4.4], look: [3.4, 0.9, -4.6], fov: 60 },
    { at: 44, from: [0.4, 13, 9.4], look: [0.9, 0, -3.4], fov: 63 }
  ]
}]
