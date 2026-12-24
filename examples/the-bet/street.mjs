// The Bet, group A: the street before the bakery, shots 1, 3, 4 and 6. The bakery's front is at z 3 and looks at +z; its door is on the right.
import { person } from '../../helpers/people.mjs'
import { bakery } from '../christmas/bakery.mjs'
import { PLACES } from '../christmas/village.mjs'
import { house, lantern } from '../christmas/houses.mjs'
import { JUNE, MAN } from '../christmas-eve/cast.mjs'
import { bench, box, rod, wallet, words as shared } from './set.mjs'

const SEAT = 0.5, B = [-1.35, 0, 4.7] // the bench
// (Between the shots whoever is done walks out of the picture.)
// (The bench is too low for a grown figure's hands here: the wallet lies there from the start, the words say how it comes.)
const Man = person({ ...MAN, at: [-1.2, 0, 5.13], turn: 90, act: [
  { look: 'Bench', for: 0.5 }, { gesture: 'open', at: 2.6, for: 1.8 }, { look: 'Wallet', for: 0.6 }, { gesture: 'nod', at: 6.2, for: 0.8 },
  { walk: [0, 0, 5.4], at: 7.4, for: 1.2 }, { walk: [2.5, 0, 4.6], for: 2 }, { walk: [2.65, 0, 3.75], for: 0.8 }, { walk: [1, 0, 12], at: 11.5, for: 3 }, { walk: [1, 0, 30], for: 4 }, { walk: [7, 0, 30], for: 3 }] })
const June = person({ ...JUNE, at: [-7.5, 0, 5.5], turn: 0, act: [
  { wait: 0.5 }, { walk: [0.35, 0, 5.4], at: 20, for: 4.6 }, { wait: 0.4 }, { walk: [-1.15, 0, 5.07], for: 1.5 }, { turn: 90, for: 0.4 }, { take: 'Wallet', for: 1.2 }, { look: [6, 1.2, 6], for: 0.6 }, { look: [-8, 1.2, 6], for: 0.7 },
  { look: 'Shop window', at: 40.6, for: 0.6 }, { touch: 'chest', hand: 'both', at: 42.4, stay: true, for: 0.7 }, { mood: 'stern', for: 0.4 }, { release: true, at: 44, for: 0.4 }, { walk: [4.5, 0, 6.2], at: 44.4, for: 2.4 }, { walk: [12, 0, 7], for: 3 }, { walk: [26, 0, 22], for: 6 }] })

export const shots = [
  { name: '1 The bench', time: 2, seconds: 8, keys: [{ from: [-1.0, 2.0, 13.2], look: [0.1, 1.75, 3], fov: 42 }, { at: 8, from: [-0.8, 1.75, 11], look: [0.2, 1.5, 3], fov: 41 }], words: { acts: [{ at: 0.3, who: 'The Man', does: 'brushes the snow off the bench with his sleeve' }, { at: 3.2, who: 'The Man', does: 'takes an old fat wallet out of his coat, sets it down in the middle of the bench and pats it' }] } },
  { name: '3 She comes back', time: 20, seconds: 9.4, keys: [{ from: [2.6, 1.35, 7.6], look: [-2.2, 1.0, 4.9], fov: 40 }, { at: 4.6, from: [2.3, 1.25, 7.0], look: [-0.7, 0.95, 5], fov: 41 }, { at: 9.4, from: [1.2, 1.15, 6.0], look: [-1.15, 0.86, 4.9], fov: 36 }] },
  { name: '4 In the window light', time: 40, seconds: 6, keys: [{ from: [-1.85, 1.2, 4.12], look: [-1.15, 0.98, 5.1], fov: 47 }, { at: 4.4, from: [-1.8, 1.18, 4.18], look: [-1.15, 0.98, 5.1], fov: 45 }, { at: 6, from: [-1.8, 1.18, 4.18], look: [-0.5, 0.98, 5.1], fov: 45 }] },
  { name: '6 From door to door', time: 64, seconds: 5, keys: [{ from: [-8.5, 3.9, 9.6], look: [-1.2, 0.3, 4.6], fov: 46 }, { at: 5, from: [-8, 3.6, 9.2], look: [-0.8, 0.3, 4.6], fov: 46 }] }
]
const LATER = 60
const place = (n, at, turn, name) => house(name, { ...PLACES[n][1], at, turn, chimney: undefined, right: [], left: [] })
const shop = bakery(), glow = '#ffc98a'
const steps = [[-13.2, 3.7], [-12.4, 5.6], [-9.2, 5.8], [-8.0, 3.9], [-7.0, 5.8], [-3, 6.1], [1.6, 5.9], [2.65, 3.8], [4.2, 5.8], [9.2, 5.8], [10, 3.9], [11.4, 5.8], [16, 6]]
const prints = []
for (let i = 1, side = 1; i < steps.length; i++) { const [a, b] = [steps[i - 1], steps[i]], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d), n = Math.round(l / 0.42); for (let k = 0; k < n; k++, side = -side) prints.push(box(`Print ${prints.length}`, [0.3, 0.012, 0.14], [a[0] + d[0] * k / n - d[1] / l * 0.09 * side, 0.012, a[1] + d[1] * k / n + d[0] / l * 0.09 * side], '#2f3f66', { turn: [0, -Math.atan2(d[1], d[0]) * 180 / Math.PI, 0] })) }
export const words = shared('Christmas Eve, blue dusk, thick soft snow falling; the bakery window is warm gold.', 'The Man', 'June', 'Wallet', 'Bench')
export const walk = { person: 1.75, from: [1, 0, 10], look: [-0.8, 1.2, 4], sizes: false }
export default {
  title: 'The Bet: the street', person: 1.75, light: 'dusk', stage: false, snow: { amount: 0.7, wind: [0.12, 0, 0.04] }, view: { from: [-1, 2, 13.2], target: [0.1, 1.75, 3], fov: 42 },
  parts: [
    { ...box('Street', [60, 0.4, 40], [0, -0.2, 14], '#c9d6ee'), surrounds: true }, box('Kerb of snow', [36, 0.22, 0.7], [0, -0.062, 8.4], '#d6e0f4', { round: 0.1 }),
    { ...shop, at: [0, 0, 0], turn: [0, 0, 0], group: shop.group.filter(part => !/bench|basket|Baker( |$)/i.test(part.name || '')) },
    place(0, [-8.6, 0, 0], 0, 'Clockmaker'), place(4, [8.8, 0, 0.2], 0, 'Doctor'), place(1, [-14.6, 0, 0.8], 0, 'Cottage'), place(2, [16.4, 0, 0], 0, 'Inn'), place(7, [-4.6, 0, 19], 180, 'House across'), place(6, [6, 0, 19.4], 180, 'School'),
    bench(B, SEAT), wallet([-1.12, SEAT + 0.0175, 4.78]), { name: 'Shop window', shape: 'box', size: [0.02, 0.02, 0.02], at: [-1.35, 1.5, 2.6], color: '#806040' },
    ...[-3.6, 4.4].flatMap((x, i) => [rod(`Lamp post ${i}`, 0.05, [x, 0, 6.7], [x, 3, 6.7], '#1c232b'), lantern(`Street lamp ${i}`, [x, 3.25, 6.7], { high: 0.62, color: glow })]),
    { name: 'Blind lamp', shape: 'sphere', radius: 0.12, at: [-1.6, 2.75, 3.7], color: '#ffd9a4', material: 'glow' },
    { name: 'Later', assemble: { start: LATER, from: [0, 0.01, 0], duration: 0.1 }, group: [box('White cushion', [1.62, 0.17, 0.4], [B[0], SEAT + 0.085, B[2]], '#e9effb', { round: 0.07 }), ...prints] },
    June, Man
  ]
}
