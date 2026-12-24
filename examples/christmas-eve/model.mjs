// Something for the road. Hollis Bakery at closing time on Christmas Eve; three people, and they talk.
// Made as a plan for an AI film: who stands where, who looks at whom, when each line is said, what is in which hand. Faces
// have light on them. Cloth and mouths are left to the film tool (`nock3d film` writes the grey plan clip and the words).
//
// The door is at the back, right; the counter runs across; Mr Hollis behind it, the guests before it, the Man on the stool at its end.
// The camera stays on the left of the line between June and Mr Hollis, so she always looks right and he always left; only the last picture looks back from beyond the stool.
import { person } from '../../helpers/people.mjs'
import { ringBread } from '../christmas/bakery.mjs'
import { TOP, bell, box, brass, counter, cream, door, floor, lamp, shop, stool } from './shop.mjs'
import { HOLLIS, JUNE, MAN } from './cast.mjs'

const June = person({
  ...JUNE, at: [0.72, 0, -3], turn: -90,
  act: [
    { wait: 0.6 }, { open: 'Door', for: 1.7, shut: 4.4 }, { wait: 0.7 }, { walk: [0.85, 0, -1.5], for: 1.8 }, { walk: [-0.4, 0, -0.5], for: 1.8 }, { turn: -90, for: 0.5 },
    { look: 'Coins', for: 0.6 }, { look: 'Hollis', at: 7.9 }, { gesture: 'shake', at: 9.4, for: 1.1 }, { gesture: 'open', hand: 'left', for: 2 }, { look: 'Hollis' },
    { look: 'Parcel', at: 18.4 }, { look: 'Hollis', at: 24, for: 0.7 }, { mood: 'smile', for: 0.5 }, { walk: [0.76, 0, -2.24], at: 25.2, for: 2.8 }, { open: 'Door', at: 28, hand: 'left', for: 1.7, shut: 5 }, { wait: 0.8 }, { walk: [0.85, 0, -4.3], for: 2.2 }, { walk: [3.4, 0, -4.6], for: 2.6 }
  ]
})
const Hollis = person({
  ...HOLLIS, at: [-0.4, 0, 0.47], turn: 90,
  act: [
    { wipe: 'Counter top', stay: true, for: 1 }, { look: 'Cloth', for: 0.6 }, { look: 'June', at: 7.4 }, { release: true, at: 14.7, for: 1.1 }, { react: 'sigh', for: 1.6 },
    { look: 'Parcel', at: 18, for: 0.5 }, { touch: 'Parcel', hand: 'both', for: 1.6 }, { take: 'Parcel', for: 1.2 }, { give: 'June', hand: 'both', for: 2.4 },
    { look: 'June', for: 0.5 }, { mood: 'smile', for: 0.6 }, { wait: 1 }, { look: 'Door', for: 0.8 },
    { wait: 13.6 }, { turn: 0, at: 45.3, for: 1.1 }, { look: 'Stool', for: 0.5 }, { react: 'surprise', for: 1.2 }
  ]
})
const Man = person({
  ...MAN, at: [1.42, 0, 0], turn: 180, seated: 0.56,
  act: [
    { wait: 0.8 }, { take: 'Mug', for: 1.5 }, { look: 'June', at: 4 }, { look: 'Hollis', at: 12 }, { drink: 'Mug', at: 13, for: 3 }, { look: 'June', for: 0.6 }, { put: 'Counter top', for: 1.5 },
    { look: 'June', at: 18.6 }, { look: 'Door', at: 25.2, for: 0.7 }, { mood: 'smile', for: 0.9 }, { wait: 1.2 }, { take: 'Red hat', hand: 'left', at: 28, for: 0.9 }, { wear: 'Red hat', for: 1 },
    // Between the last two shots the clock jumps on: he has gone out of the picture.
    { stand: true, at: 32, for: 1.6 }, { walk: [1.38, 0, 1.1], for: 1.8 }, { walk: [2.2, 0, 2.5], for: 2 }
  ]
})

const said = (at, who, says, how, length) => ({ at, for: length, who, says, how })
export const shots = [
  { name: 'The bell', time: 0.5, seconds: 6, keys: [
    { from: [-2.62, 1.62, 2.4], look: [0.36, 1.02, -1.1], fov: 40 }, { at: 6, from: [-2.52, 1.56, 2.2], look: [0.36, 1.05, -1.0], fov: 34 }],
  words: { small: { June: 'pushes the door shut behind her with her back', Hollis: 'rubs the back of his neck with a floury wrist' }, acts: [{ at: 1.6, who: 'June', does: 'pushes the heavy door in with her shoulder; the brass bell rings and snow blows in round her' }] },
  lines: [said(3.2, 'Hollis', "We're closed, sweetheart.", 'kindly and tired, without looking up from the counter', 1.9)] },
  { name: 'Four coins', time: 6.5, seconds: 7.7, keys: [
    { from: [-0.98, 1.1, 0.5], look: [-0.39, 1.0, -0.5], fov: 40 }, { at: 7.7, from: [-0.92, 1.09, 0.38], look: [-0.39, 1.0, -0.5], fov: 38 }],
  words: { acts: [{ at: 0.4, who: 'June', does: 'turns a mitten over: four coins drop on the counter' }] },
  lines: [said(0.7, 'June', "It's not for me. It's for Santa. Everybody leaves him cookies. Nobody ever makes him dinner.", 'very serious, a small clear voice, a short breath after every sentence', 6.8)] },
  { name: 'The cup', time: 14.2, seconds: 4, keys: [
    { from: [-1.85, 1.42, -0.42], look: [0.05, 1.38, 0.38], fov: 34 }, { at: 4, from: [-1.72, 1.42, -0.38], look: [0.08, 1.38, 0.38], fov: 33 }],
  words: { camera: 'Mr Hollis is sharp; the Man behind him is a little out of focus.', acts: [{ at: 0.6, who: 'Hollis', does: 'stops wiping; his hand lies still on the cloth, then lifts' }] } },
  { name: 'On the house', time: 18.2, seconds: 7, keys: [
    { from: [-2.35, 1.28, 0.02], look: [-0.36, 1.1, -0.02], fov: 42 }, { at: 7, from: [-2.15, 1.27, 0.0], look: [-0.36, 1.1, -0.02], fov: 42 }],
  words: { acts: [{ at: 0.4, who: 'Hollis', does: 'folds the last of the brown paper round a warm loaf' }, { at: 6, who: 'Hollis', does: 'slides the four coins back to her' }] },
  lines: [said(3.9, 'Hollis', "Tell him it's on the house.", 'low, almost a secret, a smile in it', 2.8)] },
  { name: 'Rye', time: 25.2, seconds: 5.8, keys: [
    { from: [0.4, 1.34, -1.05], look: [1.44, 1.28, 0.02], fov: 36 }, { at: 5.8, from: [0.58, 1.34, -0.85], look: [1.44, 1.32, 0.02], fov: 35 }],
  words: { sound: 'The brass bell over the door rings once as she goes; then only his voice.', acts: [{ at: 1, who: 'The Man', does: 'smiles into his beard, his eyes wet' }] },
  lines: [said(1.5, 'The Man', 'Rye. She remembered.', 'to himself, deep and soft, a long pause after the first word', 2.4)] },
  { name: 'The stool', time: 45, seconds: 3.4, keys: [
    { from: [2.72, 1.36, 1.42], look: [1.08, 0.98, 0.2], fov: 43 }, { at: 3.4, from: [2.62, 1.32, 1.3], look: [1.05, 0.98, 0.18], fov: 42 }],
  words: { sound: 'Quiet; then, outside and far up, sleigh bells.', acts: [{ at: 1.2, who: 'Stool', does: 'is empty and still turning slowly' }] } }
]
export const words = {
  style: 'Photographic, an old Christmas story shot on film: quiet, warm, a little unreal.',
  light: 'Late on Christmas Eve. Outside it is blue night and snowing; inside, warm lamps over the counter and small coloured bulbs.',
  sound: 'The room only: a cloth on wood, the brass bell over the door, wind and snow outside. No music.',
  names: { Hollis: 'Mr Hollis', June: 'June', 'The Man': 'The Man', 'Counter top': 'the counter', Counter: 'the counter', Parcel: 'a loaf in brown paper', Coins: 'four coins', Bell: 'the brass bell', Stool: 'the round red stool', Cloth: 'a white cloth', 'Street lamp': 'a street lamp', 'Bread shelf': 'shelves of bread', 'Back shelf': 'shelves of bread',
    'Left lamp': 'hanging lamps', 'Counter lamp': 'hanging lamps', 'Right lamp': 'hanging lamps', 'Door lamp': 'hanging lamps', 'Till lamp': 'hanging lamps', 'Window across 0': 'lit windows across the street', 'Window across 1': 'lit windows across the street', 'Window across 2': 'lit windows across the street',
    ...Object.fromEntries(['Front wall left', 'Front wall under', 'Front wall over', 'Front wall middle', 'Front wall right', 'Front wall over door', 'Left wall', 'Right wall', 'Back wall', 'Right dado', 'Left dado', 'Ceiling', 'House across', 'Counter body'].map(name => [name, false])) }, keep: ['Coins', 'Parcel', 'Mug', 'Red hat', 'Stool', 'Bell']
}

// The flat thing the baker wipes with lies under his hand; the four coins fall when the mitten is turned over.
const things = [
  box('Cloth', [0.17, 0.006, 0.13], [-0.52, TOP + 0.003, 0.12], '#dfe6e2', { turn: [0, 14, 0] }),
  { name: 'Coins', at: [-0.26, TOP + 0.004, -0.16], group: [[0, 0], [0.045, 0.02], [0.012, 0.05], [0.06, -0.03]].map(([x, z], i) => ({ name: `Coin ${i}`, at: [x, 0, z], assemble: { start: 7 + i * 0.09, from: [0.02, 0.13, -0.04], duration: 0.32 }, group: [{ name: `Coin face ${i}`, shape: 'cylinder', radius: 0.014, height: 0.004, material: 'gold' }] })) },
  { name: 'Mug', at: [1.02, TOP + 0.05, -0.13], group: [
    { name: 'Cup', shape: 'lathe', smooth: true, profile: [[0, -0.05], [0.036, -0.05], [0.041, 0.05], [0.036, 0.05], [0.033, -0.04], [0, -0.043]], color: cream, material: 'ceramic' },
    { name: 'Coffee', shape: 'cylinder', radius: 0.035, height: 0.002, at: [0, 0.032, 0], color: '#4a2413', material: 'satin' }] },
  { name: 'Red hat', at: [1.02, TOP + 0.085, 0.07], group: [
    { name: 'Hat crown', shape: 'lathe', smooth: true, profile: [[0.137, -0.085], [0.134, 0], [0.104, 0.055], [0.05, 0.1], [0, 0.112]], color: '#c2272d', material: 'matte' },
    { name: 'Hat brim', shape: 'torus', axis: 'y', radius: 0.134, tube: 0.026, at: [0, -0.062, 0], color: '#f4efe6', material: 'matte' }, { name: 'Hat ball', shape: 'sphere', radius: 0.032, at: [0, 0.122, 0], color: '#f4efe6', material: 'matte' }] },
  { name: 'Parcel', at: [0.02, TOP + 0.055, 0.1], group: [
    box('Paper', [0.3, 0.11, 0.17], [0, 0, 0], '#c49a62', { round: 0.03 }), box('String', [0.008, 0.113, 0.173], [0, 0, 0], '#b3262a'), box('String across', [0.303, 0.113, 0.008], [0, 0, 0], '#b3262a')] },
  ringBread('Counter ring', [0.52, TOP, 0.02], 1),
  { name: 'Candle', at: [-1.12, TOP, -0.1], group: [{ name: 'Candle dish', shape: 'cylinder', radius: 0.055, height: 0.012, at: [0, 0.006, 0], color: brass, material: 'brass' }, { name: 'Candle wax', shape: 'cylinder', radius: 0.022, height: 0.1, at: [0, 0.06, 0], color: '#f3ead2', material: 'matte' }, { name: 'Candle flame', shape: 'sphere', radius: 0.026, scale: [0.6, 1.3, 0.6], at: [0, 0.145, 0], color: '#ffc677', material: 'glow' }] }
]
export const walk = { person: 1.75, from: [-2, 0, 1.9], look: [0.3, 1.1, -0.8], sizes: false }

export default {
  title: 'Something for the road', person: 1.75, light: 'night', snow: { amount: 0.6, wind: [0.12, 0, 0.1] }, view: { yaw: -30, pitch: 10, turn: 'still' },
  parts: [shop(), floor, counter, ...things, stool, door, bell(1.9), lamp('Left lamp', [-0.78, 2.2, 0.22]), lamp('Counter lamp', [-0.2, 1.98, -0.3]), lamp('Right lamp', [1.12, 2.08, 0.16]), lamp('Door lamp', [0.4, 2.36, -1.75]), lamp('Till lamp', [0.35, 2.2, 0.62]), June, Hollis, Man]
}
