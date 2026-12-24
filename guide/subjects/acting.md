# Directing people

Put each actor directly in the model’s `parts`. The feet start at `at`. Walks end at a point of the scene, turns on a heading in degrees: 0 faces +x, 90 faces −z, −90 faces the camera at +z. Two walks in a row round the corner. How they walk, sit and hold themselves: `nock3d guide walking`.

This is the blocking of `examples/bedroom/model.mjs`.

~~~js
import { person } from 'nock3d/people'

const Anna = person({ name: 'Anna', role: 'woman', person: 1.7, tall: 1, at: [-3.22, 0, 1.44],
  act: [
    { walk: [-1.92, 0, 1.44], for: 2.5 }, { wait: 0.38 }, { look: 'Tom' },
    { wait: 0.54 }, { walk: [-0.09, 0, 0], for: 3.85 }, { turn: -90, for: 1.85 },
    { sit: 'Bed', for: 2.3 }, { look: 'Tom' },
    { gesture: 'nod', when: 'Tom.open', for: 1.35 },
    { wait: 0.83 }, { stand: true, for: 2.15 }, { turn: -148, for: 1.12 }, { look: [-3, 1.5, -0.1] }
  ] })
const Tom = person({ name: 'Tom', role: 'man', person: 1.79, tall: 1, at: [0.655, 0, 0], turn: -90, seated: 'Bed',
  act: [
    { look: [0.74, 0.74, 0.42] }, { look: 'Anna', when: 'Anna.sit' },
    { wait: 0.44 }, { gesture: 'open', for: 2.15 },
    { gesture: 'nod', when: 'Anna.nod', for: 1.06 }
  ] })
export default { title: 'The last light', person: 1.75, light: 'studio', parts: [
  { name: 'Floor', shape: 'box', size: [7, 0.1, 5], at: [0, -0.05, 0.4], material: 'wood' },
  { name: 'Bed', shape: 'box', size: [2, 0.48, 1.2], at: [0.25, 0.24, -0.77], round: 0.08, color: '#7d8fa6' },
  Anna, Tom
] }
~~~

**Place the seat first.** Face away from it, ankles a tenth of the person’s height in front of its edge; the hips land a fifth behind the ankles. A name picks the highest reachable box top there. For a curved seat give the height, `{ sit: 0.46 }`. `seated` opens already sitting. Stand up before walking.

**Leave time to respond.** Each act follows the last; `for` sets its seconds. Start at a film second with `at: 8`, or when another actor’s first such act ends with `when: 'Anna.sit'`. Name an act with `cue: 'return'`, then `when: 'Anna.return'`. The clock runs across shots. `act: []` breathes and blinks.

**Direct the eyes.** Look at a point, a named part’s origin or another actor’s eyes. It stays until they walk, turn or stand up. Turn first for one behind. Gestures: `nod`, `shake`, `open` for a spoken line, `point`. `hand: 'left'` changes hands.

**One small thing.** Without `act`: `glance: { at: 16.4, to: [-16, -17] }` turns the head there and back, `tug: 16.1` beside `hold: 'rod'` bends the rod, `chat: true` keeps a head moving. `spotOf(person, 'Name rod tip')` says where a piece stands.

**Pass a prop.** Put a named, upright box, cylinder or lathe directly in `parts`, or a group with that solid first. Face it within arm’s reach.

~~~
// Mara
act: [{ take: 'Mug' }, { turn: 0 }, { give: 'Jon', for: 3.6 }]
// Jon, facing her across about half a person's height
act: [{ turn: -90, when: 'Mara.give' }, { put: 'Table' }]
~~~

The receiver reaches alone. `hand: 'both'` gives a wide parcel. `put` needs a box top in reach.

**Touch, lean, drink.** `{ touch: 'chest' }` lays the hand there and takes it back: also `mouth`, `face`, `forehead`, `knee`, a named box or post, or `'Jon.shoulder'`. With `stay: true` it rests until `{ release: true }` and follows what it lies on. `{ lean: 'Table' }` puts both palms down, `{ drink: 'Mug' }` drinks from a held mug. `wipe` rubs round, `{ wear: 'Hat' }` puts a hat on. An empty hand takes `{ grip: 'fist' }`, `open`, `hold`, `point` or `rest`.

**Open a door.** A group directly in `parts`: `at` is its hinge, the leaf its first box, half its width to one side, with a part named handle near the far edge. `{ open: 'Door', shut: 4 }` pushes it away from the actor and lets it fall shut four seconds after the start. Stop half a metre before it, walk straight through, turn behind the sill. `examples/late-shift/model.mjs` has a door, a hand on a shoulder and a drink. Its lamps hang above and before the faces.

**React and follow.** `{ react: 'laugh' }`, `surprise`, `shrink`, `sigh`, `mouth` or `chest` settles back; a mood stays: `{ mood: 'smile', for: 0.8 }`, `calm`, `tired`, `stern` or `surprise`. A shot key can follow `look: 'Jon.hand'`, `'Jon.head'` or `'Jon'`. `handheld: true` lets the shot breathe.

**Check, then film.** `check` tells of a thing out of reach, a door that hits somebody and whoever looks into the lens (`lens: 'Mara'` in the shot allows it). `nock3d film model.mjs --plan` draws each shot from above. `act` needs trousers and a short hem, no preset `hold`. GLB supports a still with `motion: false`.

## Five repairs

1. **Somebody sits on air.** Move the ankles to a tenth of a height in front of the seat.
2. **A look comes too late.** Tie it to the other's act with `when`.
3. **The hand misses the thing.** Bring the feet closer, or turn first.
4. **Everybody moves at once.** Add a `wait`; one acts while the other listens.
5. **The walk goes through a chair.** Set a mark beside it and walk in two legs.
