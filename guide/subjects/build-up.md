# Build-up shots

A finished machine is easy to scroll past. One that is still coming together around you is not. `examples/airliner` does it three times: ribs turn shut overhead, a carpet rolls out ahead of the lens, two cowls close on an engine.

## Let the part choose its way

Put `assemble: { way, start, duration }` on its group.

- `seat` suits anything stiff and whole. It comes `from` an offset, is straight by the time it waits at its `gap`, and closes slowly. The wait is what the eye reads. `turn` tilts it on the way in and `via` bends its path.
- `hinge` suits doors, flaps, cowls and legs. Give the joint as a `line` of two points and the `angle` it stands open. It hangs open until its time, so hang it inside a group that seats first.
- `grow` suits beams, rails and pipes. The `line` goes from the joint to the far end.
- `unroll` suits floors, lining and cable. Give the group a `repeat` of short copies and a `line` from the first to the last. `roll` is how big the roll is, `up` the side it lies on.

Lines and offsets are written in the same coordinates as the group's own `at`.

## Send waves, one behind another

`pace` with an `axis` delays each copy by its station, in seconds a unit. Match it to the camera: a camera doing 3.5 metres a second wants a pace of 1 / 3.5. Then every kind of part keeps its own distance ahead of the lens. In the airliner ribs shut four metres ahead and splices at two and a half. The next wave starts while the last one is landing.

Say `onto: 'Ribs'` and `check` tells you when something lands before its support is there.

## One joint for the eye

Choose the joint of each shot and put it near the middle, close, closing as you arrive. The first flight has the crown of the ribs and ends on twelve petals that shut like an iris. Everything else moves smaller or slower. Show the inside early. The airliner's skin lands in the last shot.

## A small hull

~~~js
const hull = (r, a, b) => [-0.45, 0.45].map(x => Array.from({ length: 9 }, (_, i) => a + (b - a) * i / 8).map(t => [x, 1.2 + r * Math.sin(t), r * Math.cos(t)]))
const ahead = (units, duration) => ({ start: 5.5 - units / 2 - duration, duration, axis: 'x', pace: -0.5 })
const box = (size, at, color, more) => ({ shape: 'box', size, at, color, ...more })
export default { title: 'Small hull', view: { yaw: 60, pitch: 14 }, parts: [
  { name: 'Keel', ...box([9, 0.16, 0.2], [0, 0.12, 0], 'steel') },
  { name: 'Ribs', at: [4, 0, 0], repeat: { count: 9, step: [-1, 0, 0] }, mirror: 'z',
    assemble: { way: 'hinge', line: [[4, 0.2, 0], [5, 0.2, 0]], angle: 65, ...ahead(3, 1.5) },
    group: [{ name: 'Rib', shape: 'patch', rows: hull(1, -1.57, 1.57).map(row => row.map(([x, y, z]) => [x * 0.12, y, z])), shell: 0.06, color: 'green' }] },
  { name: 'Rails', mirror: 'z', assemble: { way: 'grow', line: [[4.5, 0, 0], [-4.5, 0, 0]], start: 2.4, duration: 5, onto: 'Ribs' },
    group: [box([9, 0.05, 0.06], [0, 1.2, 1.03], 'silver', { name: 'Rail' })] },
  { name: 'Mat', at: [4.3, 0.24, 0], repeat: { count: 44, step: [-0.2, 0, 0] },
    assemble: { way: 'unroll', line: [[4.4, 0.24, 0], [-4.4, 0.24, 0]], roll: 0.25, start: 2.6, duration: 5.4 },
    group: [box([0.2, 0.02, 0.6], [0, 0, 0], 'orange', { name: 'Slat' })] },
  { name: 'Skin', at: [4, 0, 0], repeat: { count: 9, step: [-1, 0, 0] }, mirror: 'z',
    assemble: { way: 'seat', from: [0, 0.2, 1.6], gap: 0.2, onto: 'Ribs', ...ahead(0, 1.4) },
    group: [{ name: 'Plate', shape: 'patch', rows: hull(1.08, -1.5, 1.57), shell: 0.03, color: 'cream' }] }
] }
export const shots = [{ name: 'Through', seconds: 10, rail: { ahead: 2, bank: 5 }, keys: [
  { at: 0, from: [7, 1.4, 0.8], look: [0, 1, 0], fov: 60 }, { at: 3, from: [2.5, 1.3, 0], look: [-2, 1.1, 0] },
  { at: 8, from: [-5.5, 1.3, 0], look: [-9.5, 1.2, 0] }, { at: 10, from: [-7, 1.3, 0], look: [-11, 1.2, 0] }] }]
~~~

## Finish calm

The last part closes before the camera rests. Then hold two seconds on the best three-quarter view: low, near the nose, the far wing running out of the frame. At the end every part stands exactly where the model says. `check` names any that is late.

Look at stills first: `--view "joint shot=1 time=2.4"`. One at the wait, one at contact, one after. Then film small and watch it move.

## Five repairs

1. **Parts just slide in.** Name the way: a door turns, a beam grows.
2. **Nothing seems to happen.** From behind, a row in flight looks like a row in place. Let it travel farther, fold it, or bring the wave closer.
3. **Rings float.** Their carrier comes later than they do. Use `onto` and read `check`.
4. **A panel wipes the picture.** It passes the lens. Bring it from the outside, or shut it before you get there.
5. **The end feels rushed.** Move the last starts earlier. Leave the hold alone.
