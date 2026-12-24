// The Bet, group B: inside the bakery, at its window, shots 2 and 5. Outside, between the two men, stands the bench.
import { person } from '../../helpers/people.mjs'
import { HOLLIS, MAN } from '../christmas-eve/cast.mjs'
import { bell, bench, box, counter, cream, door, floor, gone, lamp, shop, stool, wallet, words as shared } from './set.mjs'

const said = (at, length, who, says, how) => ({ at, for: length, who, says, how })
const Hollis = person({ ...HOLLIS, at: [-0.12, 0, -2.0], turn: 18, act: [
  { look: 'Wallet', for: 0.5 }, { look: 'The Man', at: 1.8 }, { look: 'Wallet', at: 5.6 }, { gesture: 'shake', at: 7.6, for: 1.1 }, { look: 'The Man', for: 0.6 }, { look: 'Bench', at: 19, for: 0.5 }, { react: 'sigh', at: 20.4, for: 1.6 }, { look: 'The Man', at: 25, for: 0.6 }] })
const Man = person({ ...MAN, at: [1.62, 0, -2.0], turn: 160, act: [
  { look: 'Wallet', for: 0.5 }, { look: 'Hollis', at: 3.4 }, { gesture: 'nod', at: 12.2, for: 0.8 }, { look: 'Wallet', for: 0.6 }, { take: 'Mug', at: 14.4, for: 1.4 }, { look: 'Bench', at: 19, for: 0.5 }, { look: 'Mug', at: 23, for: 0.6 }, { look: 'Hollis', at: 25.4, for: 0.6 }, { mood: 'smile', for: 0.6 }] })
export const shots = [
  { name: '2 The bet', time: 2, seconds: 11, keys: [{ from: [0.75, 1.86, 1.15], look: [0.75, 1.36, -2.66], fov: 36 }, { at: 11, from: [0.75, 1.84, 0.85], look: [0.75, 1.36, -2.66], fov: 35 }], lines: [
    said(0.8, 2.2, 'Hollis', 'How much is in that thing?', 'dry, looking out'), said(3.2, 2.2, 'The Man', 'Three hundred and twelve dollars.', 'as if it were nothing'), said(5.8, 2, 'Hollis', "You'll never see it again.", 'sure of it'), said(8.1, 2.2, 'The Man', 'Dinner says I do.', 'calm, a small smile')] },
  { name: '5 The empty bench', time: 20, seconds: 8, keys: [{ from: [0.75, 1.8, 0.35], look: [0.75, 1.36, -2.66], fov: 40 }, { at: 8, from: [0.75, 1.78, 0.1], look: [0.75, 1.36, -2.66], fov: 39 }], lines: [
    said(1.6, 3.1, 'Hollis', "I'd have liked to lose that one.", 'low, no joy in it'), said(5.8, 1.4, 'The Man', "It's early.", 'gently')], words: { acts: [{ at: 3.6, who: 'The Man', does: 'stirs his coffee' }] } }
]
export const words = shared('Blue dusk and snow outside the window; warm lamps inside.', 'Hollis', 'The Man', 'Wallet', 'Bench')
export const walk = { person: 1.75, from: [1.2, 0, 1.6], look: [0.7, 1.2, -2.6], sizes: false }
export default {
  title: 'The Bet: at the window', person: 1.75, light: 'night', snow: { amount: 0.6, wind: [0.12, 0, 0.1] }, view: { from: [0.75, 1.86, 1.15], target: [0.75, 1.36, -2.66], fov: 40 },
  parts: [shop, floor, counter, stool, door, bell(), bench([0.75, 0, -4.4]), gone(wallet([0.75, 0.52, -4.36]), 15), box('Bench snow', [3, 0.02, 1.4], [0.75, 0, -4.4], '#a9c0e8'),
    { name: 'Mug', at: [1.4, 0.835, -2.42], group: [{ name: 'Cup', shape: 'cylinder', radius: 0.04, height: 0.1, color: cream, material: 'ceramic' }] },
    { name: 'Street lamp by the bench', shape: 'sphere', radius: 0.16, at: [2.1, 2.7, -5.4], color: '#ffd08c', material: 'glow' }, { name: 'Lamp over the bench', shape: 'sphere', radius: 0.12, at: [0.2, 2.9, -4.6], color: '#ffd9a4', material: 'glow' },
    lamp('Window lamp', [0.35, 2.35, -1.2]), lamp('Window lamp 2', [1.2, 2.35, -1.2]), lamp('Counter lamp', [0.4, 2.2, 0.2]), Hollis, Man]
}
