# Things that hit and break

Something falls to a place at a second. From that frame on, and not before, the ground gives way, pieces fly out, land and lie still. Each piece’s way is worked out from the numbers, so it is the same at every run and may be shown at any moment. Metres and seconds.

~~~js
import { impact } from 'nock3d/impact'

const blow = impact({
  name: 'Impact', rock: 'Rock', at: [1, 0, -1.7], time: 1, size: 1.4, force: 1, seed: 9,
  from: [2, 17, -5], fall: 0.9, ground: 'slabs', flash: true,
  top: { color: '#3a3b3d', material: 'matte' }, called: 'a big rock', where: 'the left lane'
})
export const words = { events: blow.events }
export const shots = [{ name: 'Blow', seconds: 4, shutter: 0.5, keys: [{ from: [7, 2.4, 6], look: [1, 0.5, -1.7], fov: 42 }] }]
export default { title: 'A rock on the road', person: 1.75, light: 'studio', parts: [
  { name: 'Road', group: blow.broken({ name: 'Asphalt', shape: 'box', size: [40, 1.2, 7.4], at: [0, -0.6, 0], round: 0, color: '#3a3b3d', material: 'matte' }) },
  ...blow.parts
] }
~~~

**The ground.** `blow.broken(part)` gives the ground twice: whole until the moment, with a hole after it. Make the ground a solid deeper than the hole and do not turn it. What lies on the road, a painted line, is not cut: end it before the break.

**Slabs or soil.** `ground: 'slabs'` is for a road, ice or a floor: plates pressed in at the middle and tipped up round the edge. `ground: 'soft'` is for a field, sand or snow: a bowl with a raised rim, clods thrown wide. `examples/crater` drops a rock three metres wide from the sky into a meadow.

**Size and force.** `size` is metres across what falls. `force` 0.5 is a stone off a lorry, 1 a boulder from a cliff, 2 and more something out of the sky. Both set the break’s reach, depth and how far pieces fly; `reach`, `thick`, `pieces` and `gravel` change one alone. `blow.facts` says what came of it. Another `seed` is another way to break: try five and take the best.

**The fall.** `from` is where it stands `fall` seconds before it lands, seen from `at`. Steep for a rock from a roof, `[-26, 30, -14]` for one that comes in at a slant. Keep the last quarter second in the picture: a blow nobody saw coming does not read.

**The flash and the dust.** `flash: true` lasts two frames, a number gives the seconds; it lights what is around it. `haze` is how much dust there is: 0.6 on a dry road, 0.2 to 0.3 on a wet one. If it hides the broken edge, take less. `fresh` is the colour inside the break: dull and paler than a wet road, darker than a dry one.

**What falls.** Without `thing` it is a faceted stone. `thing: { parts, low }` drops something of your own, `low` being its lowest point under its middle. `thing: null` is a blow with nothing in it, as of a fist or a mine.

**Keep a lane free.** `clear: (x, z) => z > 0` lets no loose stone come to rest where somebody will walk or drive.

**A thing that bursts.** `burst()` breaks an upright thing apart by itself.

~~~
import { burst } from 'nock3d/impact'
const wall = burst({ name: 'Wall', at: [0, 0, 0], size: [3, 2.4, 0.24], time: 1, hit: [0.3, 1.2], push: 1 })
const crate = burst({ name: 'Crate', at: [4, 0, 0], size: [1.4, 1.4, 1.4], time: 1, push: 0, called: 'the crate' })
// then ...wall.parts, ...crate.parts
~~~

`hit` is the place on the side facing +z, `push: 1` throws the pieces away from +z, -1 towards it, 0 to all sides. Only what is within `reach` of the blow breaks out; what hung above it falls, the rest of the wall stands.

**Tell the film tool.** `events` says the blow in words: what falls, when it touches, what breaks, which way it flies, what lies there after. `export const words = { events: [...blow.events, ...ride.events] }` puts them into each shot’s prompt by that shot’s own seconds.

**What it is not.** The pieces do not know of each other: a few may lie through one another. They land on level ground.

## Five repairs

1. **The break was there before.** The road was put in by itself too: only what `broken()` gives belongs in the model.
2. **The slabs stay hidden.** Come lower, let the light come from behind them, take less `haze`.
3. **It looks light as cork.** A shorter `fall`, a greater `size`, fewer and larger `pieces`.
4. **The car drives through the stones.** Use `clear`, then `nock3d gap model.mjs "Impact" "Car"`.
5. **The picture is one white frame.** Take `flash: 0.05` or step further back.
