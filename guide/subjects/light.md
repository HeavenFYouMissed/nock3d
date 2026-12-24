# Light that explains the shape

Look for three things around a lamp. A bright source gives its position. A small reflection picks out the edge of its housing. A change of colour on a nearby surface tells you how far away that surface is.

## Choose the room first

Use `light: 'studio'` to compare subtle colours against a pale floor. Turn a rounded panel until the broad reflection shows whether its edge is thick enough. Use `dark`, the default, for a bright object with room for its shadow. Use `night` when you want a warm lamp to stand out against cool surroundings. Use `evening` outdoors: a low warm sun, open sky and a little haze. Use `dusk` for the blue hour: blue light from the whole sky, a pale moon, and a soft spread round everything that glows. Change a single render with `--light studio` while keeping the same camera.

Start with a neutral surface under the object. Leave visible floor on the shadow side. A contact shadow should be tight under a foot and softer under a raised rail. If it disagrees with the joint you intended, check the foot height before changing the light. `--shadows off` helps distinguish an actual dark panel from the shadow of a part above it.

## Place the source and its receiver

1. Choose a receiver close to the source. A brass collar or a pale sill catches warm light better than a distant black floor. In this example look for the narrow warm rim on the iron foot. Most of the paving stays blue.
2. Give the luminous volume `material: 'glow'` and a colour. Use a compact cylinder for a lantern. Build thin bars around it. Leave the lower opening clear if you want light to fall below.
3. Estimate reach. For a compact lamp the upper bound is about 12.5 lamp widths, also capped at 0.30 of the scene radius. For a flat pane the bounds are about four widths and 0.12 of that radius. The smaller bound wins. For unequal sides, width here is the square root of the product of the two largest dimensions.
4. Compare a picture with `--lamps off`. The bulb stays bright while the nearby surfaces lose its contribution. Look just under the shade and along the receiver edge.

The renderer treats a source as flat when its shortest dimension falls below 35 percent of the middle one. If a glowing sign barely lights the floor, try a small bulb under its lower edge. A painted pool on the ground stays put when the sign moves.

## A low ferry lamp

~~~js
const disc = (name, radius, y, height, material) => ({
  name, shape: 'cylinder', radius, height, at: [0, y, 0], material, round: 0.016
})
export default { title: 'Last ferry', light: 'night', parts: [
  disc('Paving', 2.65, -0.1, 0.2, 'stone'),
  disc('Foot', 0.44, 0.14, 0.28, 'cast-iron'),
  disc('Socket', 0.24, 0.36, 0.21, 'brass'),
  disc('Post', 0.1, 0.54, 0.22, 'paint:teal'),
  disc('Collar', 0.22, 0.64, 0.13, 'brass'),
  { ...disc('Light', 0.31, 0.98, 0.61, 'glow'), color: '#ffb451' },
  { name: 'Cage', shape: 'cylinder', radius: 0.026, height: 0.63, at: [0.32, 0.97, 0],
    around: { count: 6 }, material: 'cast-iron' },
  disc('Seat', 0.36, 0.675, 0.06, 'cast-iron'),
  { ...disc('Hood', 0.55, 1.43, 0.34, 'paint:teal'), radiusTop: 0.12 },
  { name: 'Finial', shape: 'sphere', radius: 0.105, at: [0, 1.64, 0], material: 'brass' }
] }
~~~

## Check the dark side

Try `--background "#394659"` to change the backdrop while retaining the chosen light. With `--background transparent` leave space for the shadow when cropping.

## Trace one edge

Pick a corner of the shade. Imagine a straight line from the bulb through that corner and on until it hits the table. That gives the shadow limit for a point source there.

Turn the camera round a polished cylinder. The narrow bright strip ought to travel over the surface. A painted stripe stays with the metal. Give a window pane a dark interior behind it for a reflection. Keep a light edge on the frame to locate the glass.

For a room or a street, mix the lamps. One brighter, more neutral lamp holds steady and carries the picture: `color: '#fff1dc', lamp: { beam: 80, reach: 3.3, bright: 0.9 }`. A warm one at half its brightness stands beside it and flickers: `color: '#ffc383', lamp: { beam: 68, reach: 2.9, bright: 0.45 }, flicker: 0.4`. Space them wider than their pools, so it goes dark between.

`flicker` is `'bulb'` (hardly seen), `'candle'`, `'fire'`, `'tube'` (a rare dip) or 0 to 1 (1: a bad wire). The pool goes with the bulb; no two lamps go in step. See `examples/corridor`.

## Five repairs

1. **A silver cap looks flat.** Round the edge and give it something to reflect.
2. **The source floats.** Put a seat under it and connect that seat to the post.
3. **Paving stays cold.** Lower the lamp or bring a raised receiver closer.
4. **Every window shouts.** Keep some panes dim and opaque. Group lit rooms round the entrance.
5. **A moving shadow stays behind.** Strong lamps can cache downward shadows when the scene settles. Avoid relying on a moving lamp shadow to carry an action.

## Winter: snow, coloured bulbs, a ball that shows the village

- `snow: true` beside `parts` makes it snow, or `snow: { amount: 0.5, size: 1, fall: 0.55, wind: [0.12, 0, 0.05] }`. `amount` is 0 to 1; the others count in heights of `person`. Lamps light the flakes; none fall under a roof.
- `reflects: true` on a polished part shows what really stands round it, behind the camera too. Each costs a picture six ways; past eight they share.
- In `dusk`, keep most of the picture dark. One warm window beside a dark wall glows; ten of one brightness do not.
- Headlights: `lamp: { beam: 34, aim: [1, -0.17, 0], reach: 30, bright: 0.3 }` throws a cone ahead, in the part's own directions. Dip it by a sixth or it never meets the road.
