// The Bet: what its four sets share. The story is played in four files, each with a clock of its own, one for each light:
//   street.mjs   shots 1, 3, 4, 6      window.mjs   shots 2, 5      counter.mjs   shots 7, 8, 9      hospital.mjs   shot 10
// The bakery room is the one of christmas-eve, turned round (left for right) so that door and window sit as on its front.
import * as eve from '../christmas-eve/shop.mjs'

export const { box, rod, brass, cream, TOP, Z } = eve
/** The same thing left for right. */
export const mirrored = node => ({ ...node, ...(node.at && { at: [-node.at[0], node.at[1], node.at[2]] }), ...(node.between && { between: node.between.map(([x, y, z]) => [-x, y, z]) }),
  ...(node.turn && { turn: [node.turn[0], -node.turn[1], -node.turn[2]] }), ...(node.repeat?.step && { repeat: { ...node.repeat, step: [-node.repeat.step[0], node.repeat.step[1], node.repeat.step[2]] } }), ...(node.group && { group: node.group.map(mirrored) }) })
const room = eve.shop()
export const shop = mirrored({ ...room, group: room.group.filter(part => !/^(Sill |House across|Window across|Snowdrift)/.test(part.name)) })
export const floor = eve.floor, counter = mirrored(eve.counter), stool = mirrored({ ...eve.stool, group: eve.stool.group.map(({ move, ...part }) => part) }), door = mirrored(eve.door)
export const bell = (...starts) => mirrored(eve.bell(...starts)), lamp = eve.lamp

/** An old fat wallet, closed. */
export const wallet = (at, turn = 0, name = 'Wallet') => ({ name, at, turn: [0, turn, 0], group: [box('Leather', [0.13, 0.035, 0.1], [0, 0, 0], '#5b351f', { material: 'leather', round: 0.012 }), box('Strap', [0.02, 0.038, 0.103], [0.03, 0, 0], '#3d2212', { round: 0.006 })] })
/** A bench with its back to -z. */
export const bench = (at, high = 0.5) => ({ name: 'Bench', at, group: [
  box('Bench seat', [1.7, 0.05, 0.44], [0, high - 0.025, 0], '#6d4a30', { material: 'wood' }), box('Bench back', [1.7, 0.12, 0.04], [0, 0.72, -0.24], '#6d4a30', { material: 'wood', repeat: { count: 2, step: [0, 0.17, 0] } }),
  ...[-0.72, 0.72].flatMap(x => [box(`Bench leg ${x}`, [0.06, 0.45, 0.4], [x, 0.225, 0], '#23252b'), box(`Bench stay ${x}`, [0.05, 0.5, 0.05], [x, 0.7, -0.24], '#23252b')])] })
/** Lies there until `start`, then it is gone. */
export const gone = (node, start) => ({ ...node, move: { type: 'ride', path: [[0, 0, 0], [0, -4, 0]], period: 0.05, delay: start } })
const NAMES = { Hollis: 'Mr Hollis', 'The Man': 'the old man', June: 'June', Mom: 'Mom', Wallet: 'an old fat wallet', Bench: 'the bench', Pie: 'a cut pie' }
/** The words for a film tool. `who`: the people and things of this set that go by another name there. */
export const words = (light, ...who) => ({
  style: 'Photographic, a quiet old Christmas film.', sound: 'Only the place itself. No music.',
  light, names: Object.fromEntries(who.map(name => [name, NAMES[name]]))
})
