// The letter: four shots in the harbour town, one clear thing to see in each.
//   1 The way in      from the sea past the lighthouse, over the boats, up over the roofs and down to the postman
//   2 He brings it    the postman comes along the lit quay towards us and glances at the baker he passes
//   3 He gets it      the fisherman takes the letter out of his hand
//   4 He looks up     he has read it; he lifts his face to the lighthouse, and smiles
import harbour, { lib } from '../harbour/model.mjs'
import { person } from '../../helpers/people.mjs'

const { P, r3, Y0, dusk } = lib, TALL = 0.34, STREET = Y0 + 0.002
const on = (r, th, y = STREET) => { const [x, z] = P(r, th); return [r3(x), y, r3(z)] }
/** `facing`: 0 looks out to sea, 90 to the right along the street. */
const some = (name, role, r, th, facing, more) => person({ name, role, person: TALL, tall: 1, at: on(r, th), turn: facing - 90 - th, tint: c => dusk(c, 0.7), hold: null, ...more })
/** So high over the quay, in shares of a person: 0.93 is their eyes. */
const high = share => r3(STREET + share * TALL)

/** The way in runs first; every time below is counted from where it stood without it. */
const IN = 2.4, after = t => r3(t + IN)
const LANE = 9.05, HERE = 16.2, HIM = 17.5 // the postman's lane between the lamps and the tables, where he stops, and where the fisherman stands
const Postman = some('Postman', 'postman', LANE, -0.6, 0, { seed: 6, act: [
  { take: 'Letter', at: after(0.2), for: 1.8 }, { manner: 'sure', much: 0.5 }, { turn: 0, for: 1 },
  { walk: on(LANE, 5), for: 3.6 }, { glance: 'Baker', after: 0.7, for: 1.7 }, { walk: on(LANE, 10.6), for: 3.4 }, { walk: on(LANE, HERE), for: 3.4 },
  { look: 'Fisherman', for: 0.6 }, { give: 'Fisherman', cue: 'gives', at: after(14.6), for: 3 }, { gesture: 'nod', at: after(18.2) }, { turn: 163, at: after(20.6), for: 1.4 }, { walk: on(LANE, 6), for: 8 }
] })
const Fisherman = some('Fisherman', 'fisherman', LANE, HIM, 0, { seed: 11, hair: { color: '#cfc6b8' }, colors: { top: '#d9a02c', hat: '#d9a02c', scarf: '#a8463a' }, scarf: true, act: [
  { look: on(6, HIM, 0.5), at: after(0.5) }, { turn: 163, at: after(12.6), for: 1.6 }, { look: 'Postman', for: 0.4 }, { look: 'Letter', at: after(18), for: 1 },
  { turn: 29, at: after(19.6), for: 2.2 }, { look: 'Letter', for: 0.8 }, { react: 'sigh', at: after(23.7), for: 1.4 }, { look: 'Lighthouse', cue: 'up', at: after(25.2), for: 1.2 }, { mood: 'smile', for: 1 }
] })
const Baker = some('Baker', 'baker', 9.37, 8.2, -40, { seed: 21, act: [{ look: 'Postman', at: after(5) }, { gesture: 'nod', at: after(7.6) }] })
const Crate = { name: 'Post crate', at: on(8.93, -0.6, Y0), turn: [0, 0.6, 0], group: [{ name: 'Crate box', shape: 'box', size: [0.14, 0.18, 0.1], at: [0, 0.09, 0], color: dusk('#a8733f'), material: 'wood' }] }
const Letter = { name: 'Letter', at: on(8.955, -0.6, Y0 + 0.1825), turn: [0, 0.6, 0], group: [{ name: 'Envelope', shape: 'box', size: [0.044, 0.005, 0.03], at: [0, 0, 0], color: '#f3ead6', material: 'matte', round: 0.001 }, { name: 'Seal', shape: 'box', size: [0.007, 0.0056, 0.007], at: [0, 0, 0], color: '#b8402f' }] }

// Who stood here before, and what lay in the postman's way.
const GONE = ['Waiter', 'Quay idler', 'Crane foreman', 'Deckhand', 'Fish boxes', 'Crates', 'Postman out walking']
// Where the way in ends and the walk begins: one camera, so that the cut cannot be seen.
const MEET = { from: on(9.17, 5.4, high(0.9)), look: on(LANE, 0, high(0.8)), fov: 34 }
export const shots = [
  { // Low over the sea, up over the roofs with the whole town below, and down to the one man who sets out.
    name: 'The way in', seconds: 6, time: 0,
    keys: [
      { at: 0, from: [13, 3.6, 8.5], look: [5.2, 5, -1], fov: 46 }, { at: 1.7, from: [7.2, 2.4, 5.8], look: [1.5, 2.8, -1], fov: 46 }, { at: 3, from: [1.8, 4.1, 5.1], look: [-2.2, 1.4, -0.4], fov: 46 },
      { at: 4.3, from: [-0.7, 3.1, 2.9], look: [-2.6, 0.8, 0.8], fov: 42 }, { at: 5.3, from: on(8.66, 4.8, 1.24), look: on(LANE, -0.5, 0.85), fov: 38 }, { at: 6, ...MEET }
    ],
    words: { acts: [{ at: 0.3, who: 'Lighthouse', does: 'turns its light over the sea' }] }
  }, { // Backwards before him, his face in the picture all the way.
    name: 'He brings it', seconds: 7, time: after(3.6),
    keys: [{ at: 0, ...MEET }, { at: 7, from: on(9.17, 16.2, high(0.9)), look: on(LANE, 10.8, high(0.82)), fov: 34 }]
  }, { // From the water's side, both faces and the letter between them.
    name: 'He gets it', seconds: 6, time: after(14.2),
    keys: [{ at: 0, from: on(8.2, 16.5, high(0.9)), look: on(LANE, 16.85, high(0.76)), fov: 30 }, { at: 5.5, from: on(8.3, 17, high(0.9)), look: on(LANE, 16.9, high(0.78)), fov: 28 }, { at: 6 }]
  }, { // Close on him, and round behind his shoulder as he looks up, until the lighthouse stands over the roofs.
    name: 'He looks up', seconds: 8, time: after(23.4),
    keys: [{ at: 0, from: [0.87, 0.93, 1.55], look: [0.22, 0.9, 1.44], fov: 30 }, { at: 4.1, from: [0.82, 0.92, 1.53], look: [0.22, 0.9, 1.44], fov: 30 }, { at: 4.9, from: [0.56, 0.9, 1.72], look: [0.22, 0.92, 1.4], fov: 40 }, { at: 5.6, from: [0.3, 0.85, 2.15], look: [0.42, 1.08, 1.3], fov: 44 }, { at: 7, from: [-0.32, 0.72, 2.5], look: [0.9, 1.66, 1.2], fov: 54 }, { at: 8 }],
    words: { acts: [{ at: 4.6, who: 'Lighthouse', does: 'sweeps its beam across the sky' }] }
  }
]
export const words = {
  style: 'A real film of a small old harbour town in the evening, shot with one camera on location.', light: 'Blue dusk, the last orange low in the sky; warm street lamps and windows.', sound: 'Small waves, creaking ropes, a far gull, footsteps. No music.',
  names: { Postman: 'the postman', Fisherman: 'the old fisherman in the yellow coat', Baker: 'the baker', Letter: 'a cream letter with a red seal', Lighthouse: 'the red and white lighthouse' }, keep: ['Letter', 'Lighthouse', 'Coloured lights']
}
export default { ...harbour, title: 'The letter', person: TALL, parts: [...harbour.parts.filter(part => !GONE.includes(part.name)), Crate, Letter, Postman, Fisherman, Baker] }
