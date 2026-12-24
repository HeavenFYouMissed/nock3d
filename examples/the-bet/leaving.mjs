// One shot, two stories. Somebody gets up from the bench inside the bakery and goes; the wallet stays behind. The set, the
// light, the camera and the clock are the same in both; only what he does and what the baker makes of it differ:
//   forgot.mjs   he forgot it       left-it.mjs   he meant to leave it
import { person } from '../../helpers/people.mjs'
import { HOLLIS, MAN } from '../christmas-eve/cast.mjs'
import { TOP, bench, box, counter, cream, door, floor, lamp, shop, words as shared } from './set.mjs'

const BENCH = [1.12, 0, -2.0], SEAT = 0.5
// Light leather, so that it is read against the dark seat from across the shop.
const purse = { name: 'Wallet', at: [1.5, SEAT + 0.024, -1.9], turn: [0, 12, 0], group: [box('Leather', [0.19, 0.048, 0.13], [0, 0, 0], '#e0a869', { material: 'leather', round: 0.014 }), box('Strap', [0.026, 0.052, 0.133], [0.045, 0, 0], '#5b351f', { round: 0.006 })] }
const Hollis = then => person({ ...HOLLIS, at: [1.35, 0, 0.5], turn: 100, act: [{ wipe: 'Counter top', stay: true, for: 1 }, { look: 'Cloth', for: 0.5 }, { look: 'The Man', at: 2.4, for: 0.7 }, ...then] })
export const shots = [{ name: 'He goes', time: 0.4, seconds: 8.8, keys: [{ from: [0.05, 1.95, 1.9], look: [0.42, 0.98, -1.6], fov: 43 }, { at: 8.8, from: [0, 1.93, 1.78], look: [0.36, 1.0, -1.6], fov: 43 }] }]
export const words = shared('Night outside; warm lamps in the shop.', 'Hollis', 'The Man', 'Wallet', 'Bench')
export const walk = { person: 1.75, from: [0.9, 0, -1], look: [-0.7, 1.2, -2], sizes: false }
/** `act`: what the one who goes does. `then`: what the baker makes of it. */
export const leaving = (title, act, then = [], more = {}) => ({
  title, person: 1.75, light: 'night', view: { from: [0.05, 1.95, 1.9], target: [0.42, 0.98, -1.6], fov: 43 },
  parts: [shop, floor, counter, door, bench(BENCH, SEAT), purse, box('Step', [8, 0.1, 5], [-2.6, -0.055, -5.2], '#a9c0e8'), box('Cloth', [0.17, 0.006, 0.13], [1.42, TOP + 0.003, 0.13], '#dfe6e2'),
    { name: 'Mug', at: [-0.5, TOP + 0.05, 0.05], group: [{ name: 'Cup', shape: 'cylinder', radius: 0.04, height: 0.1, color: cream, material: 'ceramic' }] },
    lamp('Bench lamp', [1.0, 2.3, -1.25]), lamp('Door lamp', [-0.6, 2.36, -1.5]), lamp('Counter lamp', [0.3, 2.35, -0.5]), lamp('Till lamp', [1.7, 2.35, 0.2]),
    // A warm strip under the lip of the counter, on the guests' side: out of the picture, it fills what the lamps above leave dark.
    { name: 'Counter light', shape: 'box', size: [2.2, 0.03, 0.04], at: [0.2, TOP - 0.09, -0.2], color: '#ffcf98', material: 'glow', lamp: { beam: 130, aim: [0, 0.1, -1], reach: 2.4, bright: 0.07 } }, { name: 'Lamp outside', shape: 'sphere', radius: 0.14, at: [-0.5, 2.5, -4.6], color: '#ffd08c', material: 'glow' },
    Hollis(then), person({ ...MAN, at: [0.86, 0, -1.6], turn: -90, seated: SEAT, act, ...more })]
})
