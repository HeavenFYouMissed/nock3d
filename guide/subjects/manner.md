# One scene, two stories: manner and glance

The same steps can say “I forgot it” or “I left it for you”. Keep the set, the camera, the light and the clock. Change only the lines in `act`: how they carry themselves, how fast they go, and where they look.

**He leaves as if he forgot his wallet:** an ordinary walk, no stop, no look back. The scene below plays the other one.

~~~js
import { person } from 'nock3d/people'

const box = (name, size, at, color, more = {}) => ({ name, shape: 'box', size, at, color, material: 'wood', ...more })
const Baker = person({ name: 'Baker', role: 'man', person: 1.76, tall: 1, seed: 21, at: [2.9, 0, 1.5], turn: 150, act: [{ look: 'Ned', at: 2.2 }] })
const goes = {
  forgot: [
    { manner: 'absent' }, { stand: true, at: 0.6, for: 1.9 }, { walk: [-0.6, 0, 0.55], for: 2.2 }, { walk: [-3.4, 0, 0.4], for: 3 }],
  left: [
    { stand: true, at: 0.6, for: 1.9 }, { manner: 'sure' }, { walk: [-0.6, 0, 0.55], for: 2.1 },
    { glance: 'Baker', after: 0.5, for: 2 }, { walk: [-1.7, 0, 0.45], for: 1.9 }, { mood: 'smile', for: 0.6 }, { walk: [-3.6, 0, 0.4], for: 1.9 }]
}
const Ned = person({ name: 'Ned', role: 'man', person: 1.8, tall: 1, seed: 8, at: [1.4, 0, 0.5], turn: -90, seated: 'Bench', act: goes.left })

export const shots = [{ name: 'He goes', seconds: 8.4, keys: [{ from: [0.5, 1.6, 6.2], look: [0.2, 0.95, 0.4], fov: 40 }, { at: 8.4, from: [-0.6, 1.55, 5.7], look: [-0.7, 0.95, 0.4] }] }]
export default { title: 'He goes', person: 1.75, light: 'studio', parts: [
  box('Floor', [9, 0.1, 5], [0, -0.05, 1], '#b98a5a'),
  { name: 'Bench', at: [1.5, 0, 0], group: [box('Seat', [1.6, 0.05, 0.44], [0, 0.445, 0], '#6d4a30'), box('Legs', [1.4, 0.42, 0.3], [0, 0.21, 0], '#3b2c22')] },
  box('Wallet', [0.13, 0.035, 0.1], [2, 0.4875, 0.05], '#8a3324'),
  Baker, Ned] }
~~~

Write `act: goes.forgot` and it is the other story.

## From a sentence to lines

| they say | you write |
|---|---|
| as if he forgot something | `{ manner: 'absent' }`, no stop, no look |
| sure of himself, a swagger | `{ manner: 'sure' }`, or `sure` with `swagger: 0.6` on the walk |
| glances back before he goes | `{ glance: 'Baker', after: 0.5 }` before a slower walk |
| she knows she did it | `{ manner: 'guilty' }`, then `{ glance: 'Tom', only: 'eyes' }` |
| worn out, but glad to see her | `{ manner: 'tired', much: 0.7 }`, then `{ mood: 'smile' }` |

**Both go on beside the next act.** `glance` and `manner` take no time of their own: they start together with the act written after them, `after` seconds later if you say so. The feet and the path stay as they are.

**A glance is not a turn.** The eyes go first, then the head, then the chest a little, and back the same way. Over which shoulder: the nearer one, or `over: 'left'`. `for` is the whole of it, 1.7 seconds if left out: under one second is furtive, over two is a message. `only: 'eyes'` hardly moves the head. Somebody straight behind: who stands opens a foot for it, if the glance has 1.3 seconds or more; who walks gets no farther than over the shoulder. `look` is for somebody who stands or sits and goes on looking; a glance also works in the middle of a walk.

**Manners.** `sure`, `proud`, `guilty`, `tired`, `shy`, `absent`, and `plain` to let go of it. `much` goes from 0 to 1. A new one comes over the old one in the time `for` gives it, a second if left out: `{ manner: 'plain', for: 2 }` is relief. Somebody can come with one: `person({ manner: 'shy' })`. It works on walks, seats and standing, and lies over age, build and `how`.

**Say it once, with one thing.** A manner for the whole shot and a single glance read better than four gestures. Time carries the rest: slower before the look, quicker after it.

## Five repairs

1. **Nobody sees the glance.** The camera has to stand near whoever is looked at, so that the face comes round to it.
2. **The two versions look alike.** Take the look, the stop and the smile out of the one who forgot.
3. **It looks acted.** Lower `much` to 0.5 and leave out gestures.
4. **The glance comes too late.** Raise the time of the walk it goes with, or lower `after`.
5. **He stops to look.** Put the glance before the `walk`, not after it.
