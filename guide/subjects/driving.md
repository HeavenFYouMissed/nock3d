# Driving that reads

Write the way and the speed; `drive()` works out the rest: heading, steering, wheel spin, lean, dive, tyre smoke. It serves any vehicle with one axle that does not steer. Metres, seconds, degrees; the front is +x, right is +z, the road lies at y = 0. The whole shot is `examples/swerve`.

~~~js
import { drive, tyre, CAR } from 'nock3d/drive'

const path = [[-30, -1.75], [-20, -1.75], [-10, -1.75], [-3, -0.6], [3, 1.4], [10, 1.75], [20, 1.75], [40, 1.75]]
const ride = drive({ path, seconds: 6,
  speed: [[0, 14], [1.1, 14], [1.8, 10], [3.3, 10], [6, 13]],
  slide: [[1.9, 0], [2.7, 18], [3.4, 3], [4, 0]] })
const wheel = name => ({ name: `Wheel ${name}`, at: ride.wheels[name].at, move: ride.wheels[name].steer, group: [
  tyre({ name: `Tyre ${name}` }),
  { name: `Rim ${name}`, move: ride.wheels[name].spin, group: [{ name: `Bar ${name}`, shape: 'box', size: [0.36, 0.06, 0.18], material: 'metal' }] }
] })
const van = { name: 'Van', move: ride.car, group: [
  { name: 'Van body', at: [0, 0.5, 0], move: ride.body, group: [{ name: 'Shell', shape: 'box', size: [4.2, 1.1, 1.5], at: [0, 0.4, 0], color: '#b5532d', material: 'paint' }] },
  ...Object.keys(CAR.wheels).map(wheel)
] }
export const shots = [{ name: 'Curb', seconds: 6, shutter: 0.5, keys: [{ from: [24, 1, -5], look: 'Van', fov: 34 }] }]
export const words = { events: ride.events }
export default { title: 'Round it', person: 1.75, parts: [
  { name: 'Road', shape: 'box', size: [120, 0.2, 7.4], at: [0, -0.1, 0], round: 0, color: '#3a3c40', material: 'matte' }, van,
  ...Object.entries(ride.smoke).map(([name, trail]) => ({ name: `Smoke ${name}`, effect: 'dust', size: 1.3, color: '#8d9196', trail }))
] }
~~~

**The way.** `path` is a smooth curve through points `[x, z]`: the way of the axle that does not steer, for a car the rear one. Put points close together where it bends. It must be longer than the distance driven at `speed`. A lane change at 10 m/s wants 15 m or more; a shorter one asks for more grip than a tyre has. `ride.facts.sideForce` says how much: up to 0.9 g on a dry road, 0.6 on a wet one.

**The speed.** Pairs of second and metres a second, straight between. Braking hard is a loss of 6 to 8 a second, pulling away a gain of 2 to 4. The nose dips and the tail sinks from that alone; never key them by hand.

**The slide.** `slide` turns the nose off the way: plus is to the right, so the tail goes left. 8 degrees is a twitch, 20 a drift, 40 a spin. Let it grow for half a second and fall quicker, then swing a few degrees past to the other side. The front wheels turn against it by themselves. `ride.smoke` has a trail for each wheel that drags sideways, and only for that time: the puffs stay where the tyre was.

**The body.** The lean, the dive and the squat are a mass on damped springs, pushed by the way’s own acceleration. `vehicle` changes what differs from `CAR`: `{ roll: 9, dive: 4.2 }` for a soft old car, `{ roll: 3 }` for a racing one, other `wheels` as `[ahead, to the right]` (a third number: its own radius), `steers`, `radius`. A lorry has more wheels. `jolts: [[1.05, 0.2]]` pushes the body up at a second.

**The three layers of a wheel.** The steering group stands at the hub (`at`, `steer`). In it lie two things side by side: the tyre, which does not turn round and keeps its flattened foot below, and the rim, which does (`spin`). The body is a second group beside the wheels, so it leans while they stay down.

**The stop lights.** `ride.brakes` is a `move` that shows a thing only while the speed falls: a brighter set of lamps just outside the first.

**A car from a file:** see `examples/cars`; calipers steer but do not turn.

**Aim by `at`.** `ride.at(2.5)` gives `x`, `z`, `heading`, `speed`, `slide`, and `from(ahead, up, side)`, a point carried along with the car. Take the camera’s keys from it, and ask it where nothing else may lie. A camera low behind hangs back 6 m; at the curb it stands still and pans with `look: 'Van'`.

**Measure it.** Do not judge a contact by eye:

~~~
nock3d gap model.mjs "Road" "Tyre front left" "Tyre rear left"
nock3d gap model.mjs "Rock" "Van" --from 2 --to 4
~~~

The first says the largest gap or overlap over all frames, the second how near the van comes and when. Move the way, or the rock, until it says 0.2 to 0.4.

**What it is for.** `drive()` shows a move on a flat, level road, with the grip you choose. Whether a real car could do it is yours to judge.

## Five repairs

1. **The car floats.** The hub is not at the height of `radius`, or the tyre has another one. Give both the same.
2. **The wheels lean with the body.** Put them beside the body’s group, not in it.
3. **It looks like a toy.** The speed is too low for the street, or it turns on the spot. Use real metres a second.
4. **The slide looks like a turn.** The way itself should bend less, the `slide` more.
5. **It stops before the shot ends.** Make `path` longer.
