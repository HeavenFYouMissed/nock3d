# Animals at rest

A duck can tuck its feet away on water. Put the same duck on a quay and you need to know how far back the legs come out, how wide apart the feet stand and which way the toes spread. Decide where the weight goes before spending a single part on an eye.

## Find the back

1. Look along the spine from the tail. On a crouching rabbit the two thighs rise beside the ribs. On a sitting cat most of the chest stands clear of them. Make a pair of haunches and slip the chest between them. Leave a channel ahead for the forelegs. Check the width from above.
2. Mark each planted foot. Work back towards the body through the bends. On a dog the point high above the hind paw that sticks out backwards is the hock. The knee lies farther up and forward. Keep those lengths when lifting a paw. Hide the upper end of each thigh well inside the rump.
3. Turn skull, eyes and muzzle together about the neck. Try a pure end view. A narrow bill looks surprisingly long from the side and almost vanishes head on. Give it the width of its root right up against the cheeks.
4. Fold the wings from high on the chest. Let the long tips run back beside the tail. Look underneath before adding feather colours. Two wings meeting under the belly will read as a second body.

## A little drake afloat

~~~js
const oval = (name, size, at, color, tilt = 0) => ({
  name, shape: 'sphere', size, at, color, turn: [0, 0, tilt], material: 'satin'
})
export default { title: 'Mill pond', light: 'studio', parts: [
  { name: 'Pond', shape: 'cylinder', radius: 1.58, height: 0.14, round: 0.05, color: '#548e9c', at: [0,-0.07,0] },
  oval('Body', [2,0.87,1], [-0.08,0.17,0], '#c6b9a6'),
  oval('Breast', [0.86,0.94,0.93], [0.5,0.28,0], '#884632'),
  oval('Tail', [0.85,0.19,0.54], [-0.9,0.37,0], '#31424b', -16),
  { ...oval('Wings', [1.48,0.48,0.32], [-0.28,0.36,0.365], '#897765', -6), mirror: 'z' },
  { ...oval('Blue', [0.55,0.14,0.08], [-0.49,0.32,0.495], '#354d89'), mirror: 'z' },
  oval('Collar', [0.55,0.27,0.55], [0.56,0.65,0], 'cream'),
  oval('Head', [0.77,0.79,0.73], [0.62,0.99,0], '#126151'),
  oval('Bill', [0.67,0.15,0.4], [1.06,0.91,0], '#ffa823', -6),
  { ...oval('Eyes', [0.105,0.11,0.08], [0.78,1.07,0.315], '#302728'), mirror: 'z' }
] }
~~~

Take a unit as about 20 cm here. The lowest part of the breast goes below the pond surface. For a swimming shot move the whole bird along a low path. Keep the pond fixed. Give the head a smaller independent turn and include the bill and both eyes in it.

## Five repairs

1. **The neck breaks.** Bury the joint inside the collar and test both extremes.
2. **The paws skate.** Hold each loaded paw in place while the shoulder travels.
3. **The tail is a handle.** Start it low in the rump and taper towards the tip.
4. **A far eye shows through.** Reduce its depth and check the back of the skull.
5. **The insect has legs on its belly.** Bring all three pairs back to the thorax.
