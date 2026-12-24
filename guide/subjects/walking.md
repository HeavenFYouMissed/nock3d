# Walking, sitting, standing

People who `act` walk with the recorded steps of three real people. Give a place and a time. Start, turn and stop come by themselves, the same every time.

Leo gives up his seat for Ida.

~~~js
import { person } from 'nock3d/people'

const plank = (name, size, at, color = '#7c5638') => ({ name, shape: 'box', size, at, color, material: 'wood', round: 0.012 })
const Ida = person({ name: 'Ida', role: 'woman', age: 'old', person: 1.62, tall: 1, seed: 4, at: [-3.1, 0, 0.5],
  hair: { style: 'bun', color: '#d9d3c8' }, top: 'coat', colors: { top: '#8c4a52', legs: '#4c4a55' }, act: [
    { walk: [-0.95, 0, 0.42], for: 4.3 }, { look: 'Leo' }, { walk: [0.12, 0, -0.12], when: 'Leo.walk', for: 2.5 },
    { turn: -90, for: 1.3 }, { sit: 'Bench', for: 2.7 }, { look: 'Leo' }, { mood: 'smile' }] })
const Leo = person({ name: 'Leo', role: 'man', person: 1.8, tall: 1, seed: 9, at: [0.12, 0, -0.1], turn: -90, seated: 'Bench', mood: 'tired',
  top: 'coat', colors: { top: '#35566b', legs: '#5b5148' }, act: [
    { look: 'Ida', at: 1.9 }, { stand: true, at: 3.1, for: 2 }, { walk: [1.5, 0, 0.3], for: 2.1 }, { turn: 172, for: 1.3 },
    { gesture: 'open', for: 1.8 }, { mood: 'smile', when: 'Ida.sit' }, { gesture: 'nod' }] })

export const shots = [{ name: 'The seat', seconds: 15.5, keys: [
  { from: [-0.9, 1.5, 6.6], look: [-0.5, 0.95, 0], fov: 31 }, { at: 7, from: [0.1, 1.4, 5.9], look: [0.3, 0.95, 0] },
  { at: 15.5, from: [0.9, 1.3, 4.7], look: [0.62, 0.95, 0], fov: 29 }] }]
const post = (name, radius, height, at) => ({ name, shape: 'cylinder', radius, height, at, material: 'cast-iron' })
export default { title: 'The seat', person: 1.75, light: 'studio', parts: [
  { name: 'Ground', shape: 'box', size: [9, 0.1, 4.6], at: [0, -0.05, 0.6], color: '#cdbfa6', round: 0.02 },
  { name: 'Bench', at: [0.1, 0, -0.52], group: [plank('Seat', [1.5, 0.05, 0.44], [0, 0.425, 0]), plank('Back', [1.5, 0.2, 0.035], [0, 0.78, -0.24]),
    ...[-0.62, 0.62].flatMap((x, i) => [post('Leg ' + i, 0.025, 0.4, [x, 0.2, 0.15]), post('Upright ' + i, 0.025, 0.88, [x, 0.44, -0.2])])] },
  { name: 'Fence', group: [...Array.from({ length: 30 }, (_, i) => plank('Board ' + i, [0.2, 1.3 + 0.03 * (i % 2), 0.03], [-3.48 + i * 0.24, 0.72, -1.2], i % 4 ? '#7fa39a' : '#8cb0a5')),
    plank('Rail', [7.3, 0.07, 0.05], [0, 1.12, -1.24], '#5f8178'), ...[-3, -1, 1, 3].map((x, i) => plank('Fence post ' + i, [0.09, 1.5, 0.09], [x, 0.75, -1.28], '#5f8178'))] },
  { name: 'Lamp post', at: [-1.75, 0, -0.7], group: [post('Pole', 0.03, 2.3, [0, 1.15, 0]), { name: 'Globe', shape: 'sphere', radius: 0.15, at: [0, 2.42, 0], material: 'glow', color: '#ffe0b0', flicker: 'bulb' }] },
  Ida, Leo] }
~~~

**Give a walk room and time.** Without `for` it takes the time that body needs. If you set it, count about 0.9 metres a second for a grown person, 0.7 for an old one, 1.3 in a hurry. Leave half a metre before a wall, a door or another person.

**Turns.** Two walks in a row round the corner in stride, up to right about. The planted foot stays, the hips go over it, the other foot lands opened, the head goes first. Leave a metre before and after. A lone `turn` shifts the weight, then opens the near foot. End a walk with `turn` to face somebody.

**Say how, once.** `{ walk: [2, 0, 0], how: 'tired' }`: `happy`, `hurried`, `careful`, `carrying`, or two in a list. A child, an old body, a heavy one and somebody with a thing in the hands already walk their own way.

**Swagger.** The shoulder across from the foot ahead comes forward and down, the trunk gives at the waist, the arm follows late. Everybody has 0.3 of it. `swagger: 1` shows off, `swagger: 0` walks as recorded.

**Posture.** Nobody stands like a ruler. `posture` goes from 0, very upright, to 1, bowed. Left alone, a child gets 0.3, a grown person 0.5, an old one 0.62.

**Sitting is our own.** The recordings have no chair in them. After a study by Schenkman and others (1990): lean over the feet, lift off, straighten slowly. One hand reaches for the seat, one foot is drawn back. Allow 2 to 2.8 seconds down, about 2 up, more for the old.

**Mark the seat.** Walk to a point in front of it, turn until the back faces it, sit. The ankles stand a tenth of a height before the front edge.

**Let standing be.** An idle person shifts weight and looks about alone.

**Watch it from the side.** Film at chest height, square to the walk with the floor in the picture: `nock3d film model.mjs --shot "The seat"`. Look at the feet first.

## Five repairs

1. **They hurry like clockwork.** The time is too short for the way. Leave out `for`.
2. **They shuffle on the spot.** Two marks lie closer than half a metre. Make them one.
3. **They sit beside the bench.** Turn first.
4. **Two people move as one.** Tie the second to the first with `when` and add a `wait` of half a second.
5. **The walk looks stiff.** Try it without `how`.
