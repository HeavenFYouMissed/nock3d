// The Bet, group C: at the counter, shots 7, 8 and 9. The Man sits at its end by the door, Mr Hollis stands behind it, June comes in between.
// Shot 8 is long: it is cut in three, each with one or two faces in it.
import { person } from '../../helpers/people.mjs'
import { HOLLIS, JUNE, MAN } from '../christmas-eve/cast.mjs'
import { TOP, bell, box, counter, cream, door, floor, lamp, shop, stool, wallet, words as shared } from './set.mjs'

const said = (at, length, who, says, how) => ({ at, for: length, who, says, how })
const June = person({ ...JUNE, at: [-0.72, 0, -3], turn: 90, act: [
  { take: 'Wallet', hand: 'right', for: 0.9 }, { turn: -90, for: 0.6 }, { open: 'Door', hand: 'left', at: 1.6, for: 1.7, shut: 4.4 }, { wait: 0.6 }, { walk: [-0.85, 0, -1.7], for: 1.5 }, { walk: [-0.68, 0, -0.78], for: 1.2 }, { turn: -90, for: 0.3 },
  { look: 'Hollis', for: 0.6 }, { look: 'The Man', at: 9 }, { walk: [-0.82, 0, -0.5], at: 11.2, for: 0.6 }, { turn: 215, for: 0.4 }, { give: 'The Man', at: 12.3, for: 2.4 }, { look: 'The Man', for: 0.6 }, { gesture: 'open', at: 20, for: 2 }, { look: 'Hollis', at: 26, for: 0.7 }, { mood: 'tired', at: 27, for: 0.8 }, { look: 'The Man', at: 33 }] })
const Man = person({ ...MAN, at: [-1.42, 0, 0], turn: 35, seated: 0.56, act: [
  { look: [0.4, 1, 0], for: 0.5 }, { look: 'Door', at: 3 }, { look: 'June', at: 5 }, { look: 'Wallet', at: 14.6, for: 0.6 }, { look: 'June', at: 17, for: 0.7 }, { mood: 'surprise', at: 25, for: 0.8 }, { look: 'Hollis', at: 32.6, for: 0.7 }, { mood: 'calm', for: 0.6 }] })
const Hollis = person({ ...HOLLIS, at: [0.1, 0, 0.47], turn: 100, act: [
  { wipe: 'Counter top', stay: true, for: 1 }, { look: 'Cloth', for: 0.5 }, { look: 'June', at: 4.4 }, { look: 'The Man', at: 15 }, { look: 'June', at: 19 }, { release: true, at: 24.6, for: 0.8 }, { look: 'The Man', at: 32.6, for: 0.7 }, { react: 'sigh', at: 33.4, for: 1.2 },
  { take: 'Paper bag', at: 36.6, for: 1.5 }, { put: 'Counter top', for: 1.4 }, { look: 'The Man', for: 0.5 }] })
export const shots = [
  { name: '7 Did somebody lose this', time: 2, seconds: 10, keys: [{ from: [-0.55, 1.6, 2.1], look: [-0.7, 1.15, -1.6], fov: 42 }, { at: 4.8, from: [-0.6, 1.5, 1.5], look: [-0.7, 1.08, -1.2], fov: 41 }, { at: 10, from: [-0.62, 1.32, 0.75], look: [-0.68, 1.02, -0.8], fov: 38 }],
    lines: [said(5.6, 4.2, 'June', 'Did somebody here lose this? I asked at every house.', 'out of breath, holding it up')] },
  { name: '8a More than I lost', time: 12, seconds: 7, keys: [{ from: [0.42, 1.36, -0.12], look: [-1.25, 1.14, -0.2], fov: 42 }, { at: 7, from: [0.25, 1.35, -0.12], look: [-1.3, 1.16, -0.16], fov: 39 }],
    lines: [said(3.6, 3, 'The Man', "There's more in here than I lost.", 'slowly, his thumb stopped on the notes')], words: { acts: [{ at: 1.9, who: 'The Man', does: 'opens it and counts with his thumb; then the thumb stops' }] } },
  { name: '8b Four dollars', time: 19, seconds: 6.4, keys: [{ from: [-1.62, 1.2, -0.62], look: [-0.62, 1.02, -0.58], fov: 40 }, { at: 6.4, from: [-1.52, 1.18, -0.62], look: [-0.62, 1.02, -0.58], fov: 38 }],
    lines: [said(0.9, 5.2, 'June', "Four dollars. That's mine. In case you were having a bad Christmas, too.", 'plain, helpful, as if it were the most ordinary thing')] },
  { name: '8c Too', time: 25.4, seconds: 5.6, keys: [{ from: [0.95, 1.34, -1.35], look: [-0.32, 1.2, -0.02], fov: 42 }, { at: 5.6, from: [0.82, 1.32, -1.25], look: [-0.36, 1.18, -0.05], fov: 40 }],
    lines: [said(0.9, 0.8, 'Hollis', 'Too?', 'very quiet; his cloth has stopped'), said(2.9, 2.2, 'June', "My mom's in the hospital.", 'looking down at the counter')] },
  { name: '9 Make it to go', time: 32, seconds: 8, keys: [{ from: [0.95, 1.5, -1.55], look: [-0.62, 1.36, 0.25], fov: 39 }, { at: 8, from: [0.82, 1.48, -1.4], look: [-0.62, 1.34, 0.25], fov: 38 }],
    lines: [said(1.8, 2.6, 'Hollis', 'Well. I owe somebody dinner.', 'clearing his throat first'), said(5.7, 1.8, 'The Man', 'Make it to go.', 'warm, not looking away from the girl')] }
]
export const words = shared('Night outside; warm lamps over the counter.', 'Hollis', 'The Man', 'June', 'Wallet')
export const walk = { person: 1.75, from: [0.9, 0, -1.7], look: [-0.7, 1.2, 0], sizes: false }
export default {
  title: 'The Bet: at the counter', person: 1.75, light: 'night', snow: { amount: 0.6, wind: [0.12, 0, 0.1] }, view: { from: [0.95, 1.5, -1.55], target: [-0.62, 1.3, 0.1], fov: 46 },
  parts: [shop, floor, counter, stool, door, bell(2.9), box('Box by the door', [0.3, 0.6, 0.3], [-0.72, 0.3, -3.42], '#4a4a55'), wallet([-0.72, 0.6175, -3.4]),
    box('Cloth', [0.17, 0.006, 0.13], [0.22, TOP + 0.003, 0.12], '#dfe6e2'), { name: 'Paper bag', at: [0.4, TOP + 0.16, 0.08], group: [box('Bag', [0.24, 0.32, 0.15], [0, 0, 0], '#b98f5c', { round: 0.01 })] },
    { name: 'Mug', at: [-0.98, TOP + 0.05, 0.12], group: [{ name: 'Cup', shape: 'cylinder', radius: 0.04, height: 0.1, color: cream, material: 'ceramic' }] },
    lamp('Left lamp', [-1.0, 2.15, 0.3]), lamp('Counter lamp', [-0.35, 2.1, -0.95]), lamp('Right lamp', [0.45, 2.15, 0.1]), lamp('Door lamp', [-0.35, 2.36, -1.85]), lamp('Guest lamp', [-1.45, 2.05, -0.8]), lamp('Middle lamp', [0.05, 2.1, -0.3]), lamp('Till lamp', [-0.1, 2.2, 0.95]), June, Hollis, Man]
}
