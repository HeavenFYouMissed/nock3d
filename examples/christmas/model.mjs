// The Christmas village: a square in the snow at dusk, a tree, a bakery, a sleigh that sets off over the roofs.
//   nock3d view examples/christmas/model.mjs      nock3d walk …      nock3d film …
import { snowGround } from './ground.mjs'
import { PLACES, village } from './village.mjs'
import { BAKERY, bakery } from './bakery.mjs'
import { tree, HERO } from './tree.mjs'
import { sleighAt } from './way.mjs'
import { team } from './sleigh.mjs'
import { bakeryTruck } from './truck.mjs'
import { folk } from './folk.mjs'
import { surroundings } from './square.mjs'
import { cos, sin, D, simple } from './tools.mjs'

const TRUCK = { at: [9.9, 0, -3.2], turn: -140 }
const c = cos(TRUCK.turn * D), s = sin(TRUCK.turn * D), behind = t => [TRUCK.at[0] - c * t, TRUCK.at[2] + s * t]
const ground = snowGround({
  houses: [...PLACES.map(([, h]) => h), BAKERY],
  wheels: [{ points: [-2, 0, 1.5, 3].map(behind).concat([[14.5, -9.6 + 8.6], [15, 1.2]]).slice(0, 4), sides: [-0.75, 0.75], half: 0.09, deep: 0.06 }],
  walks: [{ points: [[-8.5, 16.5], [-5, 10.5], [-2.6, 6.2], [-0.9, 4.4]] }, { points: [[-8.1, 16.6], [-4.4, 10.3], [-1.8, 6.4], [0.1, 4.9]], child: true }, { points: [[-6, -11.4], [-7.2, -5.6]] }, { points: [[8.0, -8.0], [6.6, -6.9]] }, { points: [[1, -11.5], [4, -8.4], [6.1, -6.9]] }, { points: [[13.2, 5.5], [9, 3.2], [3.6, 3.9], [0.4, 4.8]] }, { points: [[-13.6, -2.4], [-9.4, -1.4], [-5.2, -1.9]] }, { points: [[-12.4, 9.2], [-8.4, 8.2]], child: true }, { points: [[2.8, 19.2], [1.6, 13], [0.6, 9.8]] }],
  bare: [[TRUCK.at[0], TRUCK.at[2], 2.6]]
})
const y = ground.height
const lift = v => [v[0], y(v[0], v[2]), v[2]]

// ---- the film: one clock runs through all of it ----------------------------------------------------------------------
const [bx, by, bz] = HERO.at, after = 17, eye = [-4.5, 0.62, 1.5]
const follow = [0, 0.6, 1.1, 1.6, 2.1, 2.6, 3.2, 4, 5, 6.2, 7.6].map((t, i) => { const p = sleighAt(after + t, i < 5 ? 2.6 : 1.2); return { at: t, from: [eye[0] - t * 0.03, eye[1] + t * 0.02, eye[2] + t * 0.05], look: [p[0], p[1] + 1.15, p[2]], fov: [50, 54, 58, 58, 56, 52, 46, 40, 34, 30, 28][i] } })
export const shots = [
  { name: 'The ball', seconds: 9, keys: [
    { at: 0, from: [bx + 0.1, by + 0.02, bz + 0.47], look: HERO.at, fov: 40 }, { at: 1.6, from: [bx + 0.11, by + 0.02, bz + 0.52], look: HERO.at, fov: 40 }, { at: 4.2, from: [1.3, 3.2, 4.8], look: [0.4, 2.3, 0.6], fov: 43 },
    { at: 6.8, from: [1.4, 5.0, 9.4], look: [0.4, 2.9, 0], fov: 46 }, { at: 9, from: [0.4, 3.6, 16.2], look: [2.1, 2.0, 0], fov: 50 }] },
  { name: 'The bakery', seconds: 5, keys: [
    { at: 0, from: [3.0, 1.55, -7.3], look: [7.0, 1.6, -10.4], fov: 44 }, { at: 2.4, from: [4.1, 1.6, -5.2], look: [8.2, 1.7, -9], fov: 47 }, { at: 5, from: [3.9, 1.75, -0.4], look: [9.3, 1.75, -4.6], fov: 50 }] },
  { name: 'The reins', seconds: 3, keys: [
    { at: 0, from: [2.5, 1.62, 10.35], look: [4.75, 1.62, 7.6], fov: 34 }, { at: 1.9, from: [2.45, 1.6, 10.3], look: [4.6, 1.6, 7.6], fov: 32 }, { at: 3, from: [2.3, 1.6, 10.6], look: [sleighAt(after)[0] - 0.6, 1.5, 7.6], fov: 36 }] },
  { name: 'Away', seconds: 8.4, keys: follow }
]
export const walk = { person: 1.75, from: [-1.5, 0, 12.5], look: [1, 2, 0] }
export default {
  title: 'Christmas village', person: 1.75, light: 'dusk', stage: false, wire: 'none', snow: { amount: 0.55, wind: [0.1, 0, 0.06] }, view: { yaw: -4, pitch: 9, from: [0.4, 3.6, 16.2], target: [2.1, 2.0, 0], fov: 50 },
  parts: [...ground.parts.map(part => ({ ...part, surrounds: true })), ...village(), bakery(), bakeryTruck({ at: lift(TRUCK.at), turn: TRUCK.turn }), ...simple([tree()], /^Balls 0|^Chrome ball$/), ...folk(y), ...team(), ...surroundings(y)]
}
