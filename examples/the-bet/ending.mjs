// The Bet, the ending: June's four dollars come back (10c), and the old man under the lamp puts on his hat and goes (10d).
// The room and the street under it are the ones of hospital.mjs; only the three people play something else.
import { person } from '../../helpers/people.mjs'
import { JUNE, MAN } from '../christmas-eve/cast.mjs'
import hospital from './hospital.mjs'
import { box, wallet, words as shared } from './set.mjs'

const DOWN = -7, SEAT = 0.41, B = -0.6
const said = (at, length, who, says, how) => ({ at, for: length, who, says, how })
const Mom = person({ name: 'Mom', role: 'woman', person: 1.66, tall: 1, seed: 12, sheet: 'mom.png', at: [-0.94, 0, B], turn: 0, seated: SEAT, hair: { style: 'plait', color: '#4a2e20' }, top: 'coat', colors: { top: '#8b8e94', under: '#bcd3e6', legs: '#bcd3e6' }, skin: '#e9c0a4', mood: 'tired', act: [
  { look: 'Wallet', for: 0.4 }, { mood: 'surprise', at: 2, for: 0.6 }, { look: 'June', at: 5.4, for: 0.8 }, { mood: 'tired', at: 7, for: 0.6 }, { touch: 'June.shoulder', at: 10.4, stay: true, for: 1 }, { look: 'June', for: 0.6 }] })
const June = person({ ...JUNE, at: [-0.66, 0, -0.42], turn: 192, seated: SEAT, act: [
  { look: 'Wallet', for: 0.6 }, { look: 'Mom', at: 6.6, for: 0.6 }, { look: 'Mom', at: 11, for: 0.8 }] })
const Man = person({ ...MAN, at: [0.7, DOWN, -13], turn: -90, act: [
  { look: [0.5, 1.5, -2], for: 0.4 }, { take: 'Red hat', at: 16, for: 1 }, { wear: 'Red hat', for: 1 }, { look: [0.5, 1.5, -2], for: 0.4 }, { gesture: 'nod', for: 0.7 }, { turn: 60, for: 0.6 }, { walk: [3.2, DOWN, -18], for: 3.4 }] })

export const shots = [
  { name: '10c You were saving these', time: 0, seconds: 14, keys: [{ from: [-0.35, 1.3, 1.25], look: [-0.76, 0.9, -0.5], fov: 38 }, { at: 14, from: [-0.45, 1.2, 0.95], look: [-0.78, 0.95, -0.5], fov: 35 }],
    lines: [said(2.6, 5.6, 'Mom', 'June... these are yours. You were saving these.', 'barely a voice'), said(8.4, 1.4, 'June', 'He looked sad, too.', 'simply'), said(10.5, 2.8, 'Mom', 'Oh my God. Come here.', 'her voice breaks')],
    words: { acts: [{ at: 0.4, who: 'Mom', does: 'finds four crumpled dollar bills on top of the money in the wallet' }, { at: 10.6, who: 'Mom', does: 'pulls June in and holds her' }] } },
  { name: '10d The Santa hat', time: 14, seconds: 8, keys: [{ from: [0.62, 1.7, -1.62], look: [0.3, DOWN + 1.5, -13.2], fov: 30 }, { at: 8, from: [0.62, 1.7, -1.8], look: [0.9, DOWN + 1.5, -13.8], fov: 26 }], lines: [] }
]
export const words = shared('Night. One warm lamp by the bed; blue snow light in the window.', 'Mom', 'June', 'The Man', 'Wallet')
export const walk = { person: 1.75, from: [0.9, 0, 1.8], look: [-0.7, 0.9, -0.6], sizes: false }
const bills = { name: 'Four dollars', at: [-0.76, SEAT + 0.284, B + 0.13], group: [-18, 7, 26, -40].map((turn, i) => box(`Dollar ${i}`, [0.12, 0.006, 0.052], [0.008 * i - 0.01, 0.006 * i, 0.012 * (i % 2)], '#9fb58f', { turn: [5 * (i % 2), turn, 4] })) }
export default {
  ...hospital, title: 'The Bet: the ending', view: { from: [0.5, 1.22, 0.95], target: [-0.68, 0.92, -0.5], fov: 40 },
  parts: [...hospital.parts.filter(part => !['Mom', 'June', 'The Man', 'Wallet', 'Paper bag', 'Pie'].includes(part.name)), wallet([-0.76, SEAT + 0.262, B + 0.13]), bills, Mom, June, Man]
}
