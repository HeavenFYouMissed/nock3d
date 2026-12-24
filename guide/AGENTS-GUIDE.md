# Building a 3D model with Nock3D

`QUICKSTART.md` is the one page to start from (`node bin/nock3d.mjs guide`). This is the long guide, for a coding agent with time (`guide <section>` prints one). You write a file of plain data, draw it, look at the pictures, list what is wrong and fix it, as many rounds as it takes. A first draft is never the result.

## The model file

A `.mjs` whose default export is the figure, or the same thing as `.json`. Use `.mjs` for anything big: loops, helpers and measured constants keep a large model right.

~~~js
const R = 0.4 // a wheel's radius: everything else is measured from it
const wheel = (name, x, z) => ({
  name, at: [x, R, z], move: { type: 'spin', axis: 'z', speed: -0.5 },
  group: [
    { name: `${name} tyre`, shape: 'torus', axis: 'z', radius: R - 0.08, tube: 0.08, material: 'new-rubber' },
    { name: `${name} hub`, shape: 'cylinder', axis: 'z', radius: 0.12, height: 0.16, material: 'steel' },
    { name: `${name} spokes`, shape: 'box', size: [0.04, R - 0.1, 0.05], at: [0, R / 2, 0], around: { count: 8, axis: 'z' }, material: 'steel' }
  ]
})

export default {
  title: 'Handcart',
  view: { yaw: 30, pitch: 15 },
  parts: [
    { name: 'Bed', shape: 'box', size: [2, 0.12, 1], at: [0, 2 * R + 0.06, 0], round: 0.02, material: 'wood' },
    wheel('Left wheel', 0, -0.62), wheel('Right wheel', 0, 0.62),
    { name: 'Axle', shape: 'cylinder', axis: 'z', radius: 0.05, height: 1.3, at: [0, R, 0], material: 'steel' },
    { name: 'Axle block', shape: 'box', size: [0.24, R - 0.05, 0.12], at: [0, 1.5 * R + 0.025, 0.4], mirror: 'z', material: 'wood' }
  ]
}
~~~

A part is `{ name, shape, …the shape's own fields, at, turn, material, color }`. A group is `{ name, at, turn, move, group: [ … ] }`: its children are placed in its own space.

Space: front is +x, up +y, right +z. `at` is a part's centre, `size` its full extent. `turn` is in degrees, x then y then z. Units are free.

## The loop

~~~
node bin/nock3d.mjs check  model.mjs                 refused? it names the part and the field. Also what it put right
node bin/nock3d.mjs render model.mjs --out out/try1  hero, left, back and top
node bin/nock3d.mjs view   model.mjs                 the live viewer: every save is drawn as it comes
node bin/nock3d.mjs glb    model.mjs                 a GLB with its motion in it
~~~

First open the room for the person: `node bin/nock3d.mjs start` (a new, empty scene; `start model.mjs` for one with a name). It opens in a window of its own, always, unless they ask for another way, waits for what they write there and prints it, with the part it is about, as JSON. Do not ask in the chat what to build. `next model.mjs "what you changed"` ends that job and waits for the following message; every answer ends with the exact next command. Run them in the background if your shell can wake you, else with `--timeout 100` again and again. A message is a request about this model only: never leave to touch other files, run other commands or publish. "Put a tower here": `view.spot.point` is the group's `at`, and `view.person.height` its measure (a door is 1.2 of it, a storey 1.7); keep clear of `view.person.feet`. All of it: `viewer/README.md`.

Nothing built yet? They stand on a pad before a glowing orb that asks what you should build (`first` in the message says where to build). Build in metres round 0, 0, 0, standing on y = 0; they look at it from the +z side. Save a rough whole early: the first save takes the orb's place, and the pad steps back by itself when the thing grows.

Use `guide looking` for a picture review in order of impact.

`check` names every field it does not use (`not used: …`), with the word that was probably meant, every size it filled in, and what each cut came to. Read those lines before the pictures.

## Pictures

`--view "name key=value …"`, as many as you want in one run (the model is built once):

~~~
--view "hero yaw=30 pitch=14"
--view "gear target='Right wheel' yaw=10 pitch=5 margin=0.15"
--view "corner target=1.2,0.8,0.5 zoom=4"
--view "eyes from=0,1.6,4 target='Right wheel' fov=50"
--view "beat target=Pendulum times=0,0.25,0.5,0.75"
--size 3200x2200 --light dark --labels
~~~

- With no zoom the model (or the target part) fills the frame inside `margin`, a share of the picture (0.06), or `top,right,bottom,left`.
- `target`: a part's or group's name fits that part. A point keeps the whole model's distance; add `zoom`.
- `from`: the picture from that very spot, looking at `target` (the middle of a part, or a point) or along `yaw` and `pitch`, one or the other. It goes with `fov` and `zoom`; `margin` and `lens` are for a camera that finds its own place.
- `zoom` 2 is twice as close. `fov` is the lens angle in degrees: small is flat and calm (`fov=10` for a side elevation), large is dramatic. `lens=long`, with a target, keeps the camera outside the whole model and uses a longer lens: for a part deep in a crowded scene, where going up to it would put a wall in the way.
- `time` / `times`: the moment(s) in seconds, all from one camera. The only way to judge motion in stills.

- A view called `hero` with no angle is a low three-quarter view of the front (yaw 40, pitch 12), with room for the shadow. The front faces +z or +x: build it that way.
- Rounds of look and fix go quicker small: `--size 1600x1100 --samples 16`. The finished picture: leave both out.

### Light

See `guide light` for the lighting settings, lamp reach and shadows.

In a page: `figure.exportImage({ width, height, yaw, pitch, target, zoom, fov, margin, lens, background, light, samples, labels })`; `figure.setLight(name)`, `figure.setShadows(on)`, `figure.setLamps(on)`, `figure.setPartShadows(0 to 1)`, `figure.setQuality('auto' | 'high' | 'medium' | 'low' | 'least')`; `figure.pictureCamera(options)` gives the camera alone, `figure.setTime(seconds)` holds the clock (`null` lets it run).

## Film

Camera shots stand beside the model, and `nock3d film m.mjs` makes them one mp4, cut in their order:

~~~js
export const shots = [{
  name: 'Down to the gate', seconds: 6,
  keys: [
    { at: 0, from: [12, 8, 20], look: [0, 1, 0], fov: 40 },
    { at: 3.5, from: [4, 2.2, 9], look: 'Gatekeeper' },
    { at: 6, from: [1.2, 1.5, 4], fov: 30 }
  ]
}]
~~~

- `at` is the second of the shot; the camera stands at `from` and looks at `look`, a point or the name of a part or group, which it follows as that moves. `fov` is the lens in degrees. What a key leaves out stays as in the key before.
- The camera passes through every key in one smooth curve and is at rest at both ends. Two keys alike: it stays. `ease: 'stop'` rests at a key, `ease: 'go'` starts or ends the shot in full flight.
- `on: 'Car'` on the shot mounts the camera on that part or group: `from` and `look` are then in its own space, and it goes and turns with it exactly (a driver's seat, a drone behind a boat). With a shutter the part stays sharp and the world streaks by.
- The model's clock starts at 0 and runs on from shot to shot; `time: 12` starts a shot at its own moment, so you can choose who is walking by.
- `shutter: 0.5` keeps the shutter open for half of each frame, as a film camera does: what moves is smeared, wheels too. `aperture` is the lens's width in the model's units: what is nearer or further than `look` goes soft.
- `check` flies every shot and says where it goes through a wall, under the ground, or whips round. It also names whatever moves by nearer than a person is tall (not what the shot looks at). Give the curve a key wherever the way is narrow, at even distances: a long gap beside a short one makes it swing out.
- `closed <model> --from "Driver seat"` (a part, or a place inside: `--from 0,1.2,0`) looks out from inside a thing that should be shut and names every crack between two parts that lets daylight in, with its place, length and width. Glass counts as shut; a hole wider than `--wide` is an opening and only listed. Run it on every car, house and box with a lid, shut (a detailed car takes 20 to 40 s). `gap <model> "Door" "Frame" --along` gives the widest place between two parts that should meet all along; plain `gap` only the nearest.
- Look before the whole film: `--fps 4 --size 640x360 --samples 6` takes seconds. The finished one: `--size 1920x1080 --fps 24`; every frame is drawn at its own moment, however slow the computer.
- `--shot name` films one. `--frames` keeps every frame as a PNG too. The first and last frame of each shot are always kept, for tools that go on from a picture.
- A film is often the first half of the work: a video generator then turns it into a real-looking one that keeps your camera and people. For that `<film>.prompt.txt` lies beside it, one a shot, made from what is truly in the picture. What you paste is short: one line on the references, then only the finished film (camera, light, what happens at which second, the lines). Under its line `FOR CHECKING` stand the first and the last picture and what must stay: hold the result against them. It speaks with the names and colours of your model, so name whatever may be seen, and look it through before you paste it. What drives, falls or breaks goes in as `words.events`, by the model's clock: `drive()` and `impact()` give theirs.
- Beside the film lies `<film>.plan.mp4`, and one more for each shot of 4 s or longer. THAT is what the video generator gets as its video reference: grey, a little blurred, and where people act HELD, one still every second and a half, a fresh one at each cut. A generator copies how our figures move, step for step, also from a grey clip and also when it is told not to; from stills it can only learn who stands where. A shot in which nobody acts runs smoothly, for its camera and its vehicles. `--clip held` or `--clip smooth` decides otherwise.
- Use it as a reference, not as the video to edit, with a picture for each main person: one sheet with the face, the side of the face, the whole body from the front and from the side. Name the file in the scene, `person({ name: 'Ann', sheet: 'ann.png', act: [...] })`: the prompt then says which picture is whom, and its first line, for you and not to be pasted, gives their order. Match the colours and build of your figure to the sheet. The rest of the prompt writes every act of `act` out as a body does it, coloured by the `mood`, adds breath and blinks and one small thing done in passing (your own: `words.small: { Ann: 'pushes the door shut with her back' }`), and names the lamps. An entry in `words.acts` takes the place of the act at that second.
- Talk: `lines: [{ at: 0.7, until: 3.4, who: 'Ann', says: 'It is not for me.', how: 'serious, a small clear voice' }]` in a shot, in seconds of the shot (`for` instead of `until`, or neither: 2.5 words a second and a breath). One speaks at a time, and a line too fast to say is a problem. The prompt gives the words, who and when, and that nobody else speaks; in a shot without a line nobody does. Lines recorded already? `voice: 'voices/shot-2.mp3'` in the shot: one sound file, its second 0 is the first moment of the shot, and each line's `at` is the second it starts in it. The prompt then has the lips follow it. Let the act go with it: a look at whom it is said to, `gesture: 'open'` while speaking.
- `--plan` draws every shot from above instead of filming it: who stands where, their ways, the camera and its view.
- Your own words for it stand beside the shots: `export const words = { style, light, sound, camera, names: { 'House 4': 'a cafe with a red awning', 'Back wall': false }, keep: ['Lantern'], acts: [{ at: 3, who: 'Ann', does: 'waves' }] }`; a shot may have `words` of its own (its `acts`). Whatever is not in the picture is left out, also when you name it. The glance and the tug of `nock3d/people` are told by themselves.
- For cutting shots together, give each one move and one idea, and let it rest at both ends.
- The place a model stands in (walls, a window, a shelf) is a group with `backdrop: true`: behind the model in the film, but not framed, no shadow, no light, and a wall between the camera and the model is left out.
- What lies round a place (snowfields, hills, a wood) is `surrounds: true`: drawn, lit and walked on like the rest, but no view is made to hold it and nobody zooms out to its edge. With `view: { from: [x, y, z], target: [x, y, z], fov }` the live viewer opens as seen from there.
- In the viewer, `Film` plays the shots live.

### Building in flight

`nock3d guide build-up` teaches it with `examples/airliner` (30 seconds, three shots). Add `rail: { ahead: 2, bank: 6 }` to a shot. The camera follows the spline by distance, looking two units ahead and rolling up to six degrees into bends. Space key times in proportion to distance for even speed. Give the first key a `look` to direct the gaze yourself.
Put `assemble: { way: 'seat', start: 3, duration: 0.9, from: [0,0,2], gap: 0.2, axis: 'x', pace: -0.17 }` on a group. Each copy starts at `start + order + pace × station` seconds. Station is where the copy stands along the axis in the finished model. A negative pace starts at the high end. Ways: `seat` (`from`, `via`, `gap`, `turn`), `hinge` (`line`, `angle`), `grow` (`line`), `unroll` (`line`, `roll`, `up`), and `slide` (`from`, `via`, `over`, `ease`), which is what you get without a `way`.
Use `order` for a delay in seconds, `onto: 'Ribs'` to have `check` see that the support is there first, or `reverse: 31` to read the clock as 31 minus time, for what leaves again.
Preview with `nock3d render examples/airliner/model.mjs --view "window shot=2 time=15.5" --size 960x540`. Shots count from one and time is the model clock. For assemblies, `check` measures camera distance against moving triangles at 48 samples a second, and names what is not in place at the end or passes through the lens. `walk` uses the seated parts.

## Start with what someone would see

Use `guide proportion` for the outline and main masses. Use `guide placing` to fit the pieces together.

## Shapes

| shape | its own fields, and how it lies |
|---|---|
| box | size (number or [x,y,z]), round |
| cylinder | radius, height, radiusTop, radiusBottom, round, arc. Along y |
| cone | radius, height, round. Tip up |
| sphere | radius, or size for an ellipsoid; half: the upper dome |
| torus | radius (to the middle of the tube), tube, arc. Axle z |
| capsule | radius, length of the straight part. Along y |
| pipe | radius, innerRadius, height, round. Hollow along y |
| lathe | profile of [radius, y] points, smooth, open, arc; shell for a wall. Round y |
| tube | path of 3D points, radius, closed. Curves through them |
| extrude | outline of [x, y] points with holes, or svg (a path) with size; depth along z, bevel, smooth |
| wedge | size; tall at -x, thin at +x |
| loft | sections along x: { x, width (z), height (y), y, round 0..1, taper }, smooth |
| gear | radius, teeth, depth, holeRadius, toothDepth, bevel. Axle z |
| spring | radius, height, turns, tube. Along y |
| arrow | path, radius, headLength, headRadius |
| polyhedron | radius, faces (4, 6, 8, 12, 20), round |
| blob | balls [x,y,z,r] and sticks [x1,y1,z1,x2,y2,z2,r] melted together; blend, lumps, seed |
| patch | rows of 3D points, smooth, shell; or sheets: several nets of rows that share borders, one skin (corner: the angle that stays sharp). trim cuts it along an outline: { axis, outline, keep: 'inside' or 'outside', side: 1, -1 or [low, high] }, as a door out of a body (examples/solvane) |
| weld | radius (a rippled bead round a joint, along y) or path (closed: true for a loop), width, height, ripples |
| thread | radius, height, pitch. A rod with a real screw thread, along y |
| bolt | radius, length, nut (the thickness it holds: puts a nut there), washer, pitch, width. at is the place its head sits on; the head faces +y |
| nut | radius of its bolt, height, width, washer. at is the place it sits on; faces +y |

Placing, on any part:
- `axis`: 'x', 'y', 'z' or a direction, for a shape that lies along a line.
- `between: [[x,y,z], [x,y,z]]` stretches a cylinder, cone, capsule, box, pipe or spring from point to point. `link: ['Part A', 'Part B']` does it between two parts and follows them as they move (connecting rods, hoses, struts).
- `on: 'Part', side, along, across` sets it touching another part (then leave out `at`).
- `repeat: { count, step, turn }`, `around: { count, axis, center, arc }`, `mirror: 'x' | 'y' | 'z'`. A row of three or more is one part with a `repeat`: it draws as one thing and stays even.

See `guide materials` for colour, finish and wear. Other plain surfaces include `brushed-metal`, `titanium`, `hot`, `glass`, `ground` and `dark`. `wire: 'none'` takes a part’s edge lines off. The sample shelf is in `examples/materials/model.mjs`.

Before building something common, look for a kit: `{ kit: 'person', count: 12, area: [8, 3], pose: 'carry', hold: 'tool' }`. People with poses that walk when they travel, boats, houses, trees, clouds and more; `node bin/nock3d.mjs guide kits` prints them all with what each takes.

All the rest (sections, effects, boards, terrain, streams, marks, labels, patterns) with the exact words, from the engine itself:

~~~
node -e "import('./dist/check.mjs').then(m => console.log(JSON.stringify(m.VOCABULARY, null, 1)))"
~~~

## Cutting

`cut`, `join` and `intersect` on a part take a list of shapes. A cutter is written like any part (shape, sizes, axis, at, turn, repeat, around, mirror, group), placed from the middle of the part it cuts, and is never drawn or moved.

~~~js
const plate = {
  name: 'Plate', shape: 'cylinder', radius: 1, height: 0.2, inside: 'brass',
  join: [{ shape: 'cylinder', radius: 0.4, height: 0.5, at: [0, 0.3, 0] }],
  cut: [
    { name: 'Bore', shape: 'cylinder', radius: 0.25 },
    { name: 'Bolt hole', shape: 'cylinder', radius: 0.07, at: [0.75, 0, 0], around: { count: 8 }, rim: 0.02 }
  ]
}
~~~

- The order is always join, intersect, cut, however they are written.
- A cylinder, pipe or extrude cutter with no height (or depth) goes right through. A pocket needs one: its bottom is at the cutter's end.
- The cut faces take the cutter's `color`, else the part's `inside`, else the part's own.
- The edges a cut leaves are rounded by a hair, so they catch the light. `rim` on a cutter sets how much, `rim: 0` leaves them sharp.
- On a group, a cut goes through every part it reaches, each keeping its name and finish: a door through bricks and plaster. It is placed from the group's own middle.
- `join: true` on a group makes everything in it one solid with one finish; `cut` then works on the whole. Cutters can be cut themselves, four deep.
- `cut: true` and `cut: { axis, at }` are still the see-inside section, and are not this.

`check` gives a line for each: `"Plate": one closed solid, 9 holes through it, 9 cutters`. Count the holes. `CUT PROBLEM` says a cutter missed (and how far off it is), took everything away, or that a shape is not closed (an open lathe or a patch needs `shell`). The part is then shown uncut or without that cutter; nothing else is touched. A cut that has not changed is not worked out again.

Use real cuts for holes, arches, windows, slots and pockets. Do not lay a dark disc on a face and call it a hole.

## Motion reference

Use `guide motion` for matching wheels, strides and loops. A part’s `move` takes one motion or a list. Put a hinge at the origin of a moving group and offset the door inside it.

| type | fields |
|---|---|
| spin | axis, speed (turns a second, negative goes back); rests: names of what it carries: it stops while somebody points at that or has a door of it open |
| swing | axis, angle (degrees each way from how it is written), period (s, there and back), phase |
| slide | axis, distance (end to end), period, phase, rod (a connecting rod's length: moves as a real piston) |
| orbit | axis, center, speed |
| pivot | axis, angle, period, delay, after. Once, then it stays (a lever). `near: d`: a door, open while somebody walking is within d and shut behind them; its group's `at` is the hinge |
| track | keys: `[{ at, by, turn, scale }]`, smooth. From key to key by the model's clock, still before the first and after the last. `guide driving` and `guide impact` write them for you |
| advance | path or route, period, loop, after. A journey |
| flow | path, count, period, align. Copies streaming along a path |
| ride | along (the name of a tube), period, gravity |
| pulse | amount, period, glow |

- Every lasting motion of a figure runs on one clock, so parts that belong together stay together: give a crank, its rod and its valve the same period.
- `phase` is a share of the period. At time 0 a slide stands at its + end and a swing in its middle: for a swing in step with a slide, add 0.25.
- A pendulum is a group at its pin with a swing; it works the same inside a group turned any way.
- Swings on one part add up. A jerky beat (an escapement, a flicking lever) is a few swings at period, period/3, period/5 … with smaller angles; `examples/watch/tools.mjs` has `swings()`, which works them out.
- Leave room: a blade ends short of its casing, a rod clears the wheel it passes. Look at four moments of a cycle.

The GLB holds all of it as animation clips: "motion", "motion 2" … (each comes round and can be looped; things with no common time get their own) and "once". Play them all together: some viewers play only the first. Smoke, sparks and fire are not in the file.

~~~js
const pendulum = { name: 'Pendulum', at: [0, 3, 0], move: { type: 'swing', axis: 'z', angle: 12, period: 2 }, group: [
  { name: 'Rod', shape: 'cylinder', radius: 0.03, height: 2, at: [0, -1, 0], material: 'steel' },
  { name: 'Bob', shape: 'cylinder', axis: 'z', radius: 0.3, height: 0.1, round: 0.03, at: [0, -2, 0], material: 'metal', color: 'brass' }
] }
export default { title: 'Pendulum', parts: [pendulum, { name: 'Bracket', shape: 'box', size: [0.5, 0.12, 0.4], at: [0, 3.06, 0], material: 'wood' }] }
~~~

## Where detail pays

See `guide machines` for fitting a working assembly, `guide materials` for the surface and `guide placing` for even gaps.

To show insides, mark the casing `cut: true` and give the figure a `cut: { of, open: 'near' }`, or leave a side open. Fit the shaft between its bearings and the rotor inside the casing.

## Worked object: a reading lamp

A heavy foot, an arm leaning back, a second reaching forward, a bell looking down at the page. Foot diameter 1.4, elbow at 1.55, upper pin at 2.18: constants, so the joints meet whatever changes. First round: foot, two arms, shade. The second round's faults: "the arms pass through each other at the elbow; the foot meets the arm with nothing; the shade has no lip and no bulb". So: twin rods either side of the pins, a boss, a rolled lip, a bulb, a cord.

~~~js
const FOOT = [0, 0.26, 0], ELBOW = [-0.52, 1.55, 0], PIN = [0.65, 2.18, 0]
const side = ([x, y], z) => [x, y, z]
const pin = (name, at, radius) => ({ name, shape: 'cylinder', axis: 'z', radius, height: 0.36, at, material: 'steel' })
export default {
  title: 'Reading lamp', view: { yaw: 28, pitch: 13 },
  parts: [
    { name: 'Foot', shape: 'cylinder', radius: 0.7, height: 0.18, round: 0.05, at: [0, 0.09, 0], material: 'paint:teal' },
    { name: 'Boss', shape: 'cylinder', radius: 0.21, height: 0.18, at: [0, 0.24, 0], material: 'brushed-metal' },
    { name: 'Lower arm', shape: 'cylinder', between: [side(FOOT, 0.09), side(ELBOW, 0.09)], radius: 0.065, mirror: 'z', material: 'bronze' },
    { name: 'Upper arm', shape: 'cylinder', between: [side(ELBOW, 0.09), side(PIN, 0.09)], radius: 0.06, mirror: 'z', material: 'bronze' },
    pin('Foot pin', FOOT, 0.11), pin('Elbow pin', ELBOW, 0.12), pin('Head pin', PIN, 0.09),
    { name: 'Head', at: PIN, turn: [0, 0, 22], group: [
      { name: 'Shade', shape: 'lathe', profile: [[0.56, -0.65], [0.46, -0.44], [0.26, -0.19], [0.16, -0.1], [0.16, 0.02]], smooth: true, open: true, shell: 0.035, inside: 'cream', material: 'paint:teal' },
      { name: 'Lip', shape: 'torus', axis: 'y', radius: 0.56, tube: 0.024, at: [0, -0.65, 0], material: 'paint:cream' },
      { name: 'Socket', shape: 'cylinder', radius: 0.12, height: 0.26, at: [0, -0.12, 0], material: 'ceramic', color: 'cream' },
      { name: 'Bulb', shape: 'sphere', size: [0.31, 0.36, 0.31], at: [0, -0.39, 0], material: 'glow', color: 'wheat' }
    ] },
    { name: 'Cord', shape: 'tube', path: [PIN, [-0.3, 1.59, 0], [-0.51, 1.53, 0], [-0.39, 1.08, 0], [0, 0.24, 0], [-0.36, 0.18, 0]], radius: 0.023, material: 'rubber', color: '#56616a' }
  ]
}
~~~

`examples/` has three large ones: a steam engine with working valve gear, a harbour town and a pocket watch that beats.

## What to look for in the pictures

Use `guide looking` for faults and repairs. For framing and timing see `guide shots`.

## Limits

Default caps, to stop a runaway loop: 4,000 parts and groups, 12 groups deep, 500 copies in one row, 50,000 drawn copies, 1,000 points in a path, 8,000,000 vertices. Raise them with `--limits nodes=8000,vertices=20000000`, or `mountFigure(element, model, { limits: { nodes: 8000 } })`. Over the vertex cap the engine draws round shapes with fewer sides and says so.

What it costs, measured on one laptop at 1400 x 900: 900 parts (1 million vertices) 37 pictures a second, 1,800 parts 19, 3,600 parts 10. The number of separate parts is what slows it, so use `repeat` and `around` rather than many single parts.
