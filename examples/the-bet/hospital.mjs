// The Bet, group D: a small hospital room at night, shot 10; then, through its window, the street far below.
import { person } from '../../helpers/people.mjs'
import { JUNE, MAN } from '../christmas-eve/cast.mjs'
import { box, rod, wallet, words as shared } from './set.mjs'

const said = (at, length, who, says, how) => ({ at, for: length, who, says, how })
const DOWN = -7, SEAT = 0.41, B = -0.6 // the street below; the bed's top; its middle
const Mom = person({ name: 'Mom', role: 'woman', person: 1.66, tall: 1, seed: 12, sheet: 'mom.png', at: [-0.98, 0, B], turn: 0, seated: SEAT, hair: { style: 'plait', color: '#4a2e20' }, top: 'coat', colors: { top: '#8b8e94', under: '#bcd3e6', legs: '#bcd3e6' }, skin: '#e9c0a4', mood: 'tired', act: [
  { look: 'June', for: 0.6 }, { look: 'Wallet', at: 1.6, for: 0.6 }, { take: 'Wallet', at: 2.4, for: 1.5 }, { look: 'Wallet', for: 0.6 }, { look: 'June', at: 5.2, for: 0.7 }, { react: 'laugh', at: 11, for: 1.8 }, { mood: 'smile', for: 0.6 }] })
const June = person({ ...JUNE, hat: undefined, at: [-0.2, 0, -0.02], turn: -90, seated: SEAT, act: [
  { look: 'Pie', for: 0.6 }, { look: 'Mom', at: 4.6, for: 0.7 }, { mood: 'smile', at: 10, for: 0.7 }] })
const Man = person({ ...MAN, at: [0.7, DOWN, -13], turn: -90, act: [{ take: 'Red hat', at: 13.6, for: 1 }, { wear: 'Red hat', for: 1.2 }, { turn: 60, for: 0.8 }, { walk: [3.2, DOWN, -17.5], for: 4.4 }] })
export const shots = [
  { name: '10 Somebody lost a bet', time: 0, seconds: 12.6, keys: [{ from: [0.95, 1.4, 2.1], look: [-0.62, 0.92, -0.6], fov: 40 }, { at: 12.6, from: [0.62, 1.28, 1.55], look: [-0.66, 0.92, -0.55], fov: 37 }],
    lines: [said(4.4, 3.6, 'Mom', 'June. Honey, where did all this come from?', 'soft, puzzled, the wallet in her hand'), said(8.9, 1.8, 'June', 'Somebody lost a bet.', 'mouth full')], words: { acts: [{ at: 0.3, who: 'June', does: 'chews on a piece of pie' }, { at: 11, who: 'Mom', does: 'laughs, for the first time in a while' }] } },
  { name: '10b The red hat', time: 14.4, seconds: 5.4, keys: [{ from: [0.86, 1.78, -1.72], look: [0.6, DOWN + 1.6, -13.4], fov: 27 }, { at: 5.4, from: [0.86, 1.78, -1.84], look: [1.1, DOWN + 1.6, -14], fov: 24 }], lines: [] }
]
export const words = shared('Night. One warm lamp by the bed; blue snow light in the window.', 'Mom', 'June', 'The Man', 'Wallet', 'Pie')
const wall = '#8fa5a3', snow = '#a9c0e8'
export const walk = { person: 1.75, from: [0.9, 0, 1.8], look: [-0.7, 0.9, -0.6], sizes: false }
export default {
  title: 'The Bet: the hospital room', person: 1.75, light: 'night', snow: { amount: 0.7, wind: [0.1, 0, 0.05] }, view: { from: [0.95, 1.4, 2.1], target: [-0.62, 0.92, -0.6], fov: 44 },
  parts: [
    { name: 'Room', backdrop: true, group: [
      box('Left wall', [0.1, 2.7, 4.6], [-2.15, 1.35, 0.3], wall), box('Right wall', [0.1, 2.7, 4.6], [2.15, 1.35, 0.3], wall), box('Near wall', [4.4, 2.7, 0.1], [0, 1.35, 2.65], wall), box('Ceiling', [4.4, 0.08, 4.7], [0, 2.74, 0.3], '#c8cfcb'),
      box('Window wall left', [1.95, 2.7, 0.1], [-1.225, 1.35, -2], wall), box('Window wall right', [0.95, 2.7, 0.1], [1.725, 1.35, -2], wall), box('Window wall under', [1.5, 0.85, 0.1], [0.5, 0.425, -2], wall), box('Window wall over', [1.5, 0.35, 0.1], [0.5, 2.525, -2], wall),
      box('Window sill', [1.6, 0.04, 0.24], [0.5, 0.86, -1.92], '#dfe4e0'), box('Window post', [0.05, 1.5, 0.06], [0.5, 1.6, -2.02], '#e3e7e3'), box('Snow on the sill', [1.45, 0.08, 0.14], [0.5, 0.92, -2.12], '#e9f0fb'),
      box('Street', [40, 0.2, 40], [0, DOWN - 0.1, -23], snow), ...[-7, 0.5, 8].flatMap((x, i) => [box(`House ${i}`, [6, 5 + i % 2, 4], [x, DOWN + 2.5 + (i % 2) / 2, -24], '#273656'), ...[-1.5, 1.5].map(k => box(`Lit window ${i} ${k}`, [0.8, 1, 0.1], [x + k, DOWN + 2, -21.95], '#ffb765', { material: 'glow' }))]),
      rod('Street lamp post', 0.06, [-0.7, DOWN, -13.6], [-0.7, DOWN + 3.2, -13.6], '#16233c'), { name: 'Street lamp', shape: 'sphere', radius: 0.24, at: [-0.7, DOWN + 3.4, -13.6], color: '#ffd08c', material: 'glow' }] },
    box('Floor', [4.2, 0.06, 4.55], [0, -0.031, 0.32], '#7b8a88'),
    { name: 'Bed', at: [-1.0, 0, B], group: [box('Mattress', [1.95, 0.2, 0.95], [0, SEAT - 0.1, 0], '#e8edf0', { round: 0.04 }), box('Bed frame', [2, 0.06, 0.98], [0, SEAT - 0.24, 0], '#9aa4a8'), box('Bed head', [0.06, 0.95, 0.98], [-1.0, 0.55, 0], '#c3a37a'), box('Raised back', [0.12, 0.72, 0.8], [-0.82, SEAT + 0.32, 0], '#f1f4f5', { turn: [0, 0, 18], round: 0.05 })] },
    box('Blanket', [1.28, 0.25, 0.62], [-0.48, SEAT + 0.115, B - 0.1], '#a9bccb', { round: 0.08 }),
    { name: 'Paper bag', at: [-0.66, SEAT + 0.35, B - 0.2], group: [box('Bag', [0.18, 0.22, 0.24], [0, 0, 0], '#b98f5c', { round: 0.01 })] }, wallet([-0.68, SEAT + 0.4775, B - 0.16]),
    { name: 'Pie', at: [-0.12, SEAT + 0.27, B - 0.16], group: [{ name: 'Crust', shape: 'cylinder', radius: 0.12, radiusTop: 0.14, height: 0.05, color: '#b9713a', material: 'crust' }] },
    { name: 'Night table', at: [-1.75, 0, 0.25], group: [box('Table top', [0.45, 0.6, 0.42], [0, 0.3, 0], '#c3a37a')] }, { name: 'Bed lamp', at: [-1.72, 0.62, 0.22], group: [{ name: 'Bed lamp foot', shape: 'cylinder', radius: 0.05, height: 0.2, at: [0, 0.1, 0], color: '#8a9498' }, { name: 'Bed lamp globe', shape: 'sphere', radius: 0.11, at: [0, 0.3, 0], color: '#ffd9a4', material: 'glow' }] },
    { name: 'Wall lamp', shape: 'sphere', radius: 0.1, at: [-0.75, 2.2, 0.35], color: '#ffe3bd', material: 'glow' }, { name: 'Wall lamp 2', shape: 'sphere', radius: 0.08, at: [-0.2, 2.2, 0.6], color: '#ffe3bd', material: 'glow' },
    { name: 'Chair', at: [1.25, 0, -0.9], group: [box('Chair seat', [0.46, 0.06, 0.46], [0, 0.44, 0], '#5f7f86'), box('Chair back', [0.06, 0.5, 0.46], [0.2, 0.7, 0], '#5f7f86'), box('Chair foot', [0.4, 0.4, 0.4], [0, 0.21, 0], '#4a5558')] },
    box('Low wall', [0.6, 0.95, 0.3], [0.7, DOWN + 0.475, -12.4], '#4a5570'), { name: 'Red hat', at: [0.7, DOWN + 1.035, -12.45], group: [{ name: 'Hat crown', shape: 'lathe', smooth: true, profile: [[0.137, -0.085], [0.134, 0], [0.104, 0.055], [0.05, 0.1], [0, 0.112]], color: '#c2272d' }, { name: 'Hat brim', shape: 'torus', axis: 'y', radius: 0.134, tube: 0.026, at: [0, -0.062, 0], color: '#f4efe6' }] },
    Mom, June, Man
  ]
}
