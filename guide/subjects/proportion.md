# Proportion from the outline inward

A pouring pot needs a low volume for water, a mouth above the waterline and space for knuckles above a hot lid. You can recognise all three in a solid black shape. That is a useful test before deciding how to make the surface.

## Set one real measure

Choose a thing whose size a viewer knows. For a hand object, sketch a hand beside it. For a street, stand a person by the threshold. For a vehicle, draw a circle for the tyre and a second circle for the head of the driver. If these disagree, settle the unit now.

`size` from `nock3d/sizes` takes an adult height in model units. With `const m = size(1.75)` one unit is a metre. The usual seat height is 0.45, table height 0.74 and door height 2.05. At miniature scale use `size(0.35)` instead. Now the same seat is 0.09 and the door is 0.41. Ask for `m('seat','high')` or convert any length in metres with `m(0.45)`. Changing the figure's `person` alone will not resize your boxes.

## Draw the big masses

1. Give the object an envelope. In this study one unit can stand for 15 cm. The pot is about 22 cm across its belly. Its top handle reaches about 28 cm above the table. Compare both with the hand before adding a knob.
2. Mark where the outline changes direction. Read the profile below from the centre of the base out to the foot, up through the widest point and in to the lip. A broad flat bottom makes this volume look heavy. Move its widest point up and narrow the foot to make it look precarious.
3. Attach the longest projections. The spout reaches well beyond the belly. Let its upper edge rise past the shoulder so that the eye can follow it into empty space. Look along its length too. It needs thickness when seen end on.
4. Draw the holes in the silhouette in your mind. In this pot the space under the bow must survive the knob. Look for a second small wedge of air between the spout and body. For a chair, use the spaces between the legs and under the arms the same way.
5. Compare a side view at `fov=12` with a three quarter view at `fov=35`. In the first, judge actual lengths. In the second, judge how much of the far attachment survives. Then add the smallest mass that tells you how the thing works.

## A pouring pot

~~~js
const pot = (name, profile, material) => ({ name, shape: 'lathe', profile, material, smooth: true })
export default { title: 'The morning pour', light: 'studio', parts: [
  pot('Belly', [[0, 0], [0.62, 0], [0.72, 0.12], [0.71, 0.46], [0.52, 1], [0.44, 1.06]], 'paint:teal'),
  pot('Lid', [[0.46, 1.05], [0.46, 1.1], [0.34, 1.18], [0, 1.21]], 'brass'),
  { name: 'Knob', shape: 'sphere', size: [0.22, 0.16, 0.22], at: [0, 1.25, 0], material: 'wood' },
  { name: 'Bow', shape: 'tube', radius: 0.065, material: 'wood', finish: 'smooth',
    path: [[-0.56, 0.83, 0], [-0.86, 1.32, 0], [-0.56, 1.78, 0], [0.28, 1.8, 0], [0.61, 1.42, 0], [0.49, 0.91, 0]] },
  { name: 'Spout', shape: 'tube', radius: 0.145, material: 'brass',
    path: [[0.55, 0.35, 0], [0.97, 0.52, 0], [1.18, 0.88, 0], [1.38, 1.02, 0]] },
  { name: 'Lip', shape: 'pipe', radius: 0.16, innerRadius: 0.119, material: 'brass',
    between: [[1.34, 1, 0], [1.56, 1.11, 0]] },
  { name: 'Foot', shape: 'cylinder', radius: 0.68, height: 0.095, at: [0, 0.048, 0], material: 'brass' }
] }
~~~

The hollow lip adds depth at the mouth. The spout behind it is solid. This is an outline study for an exterior view.

## Five repairs

1. **It resembles a ball.** Flatten the bottom and move maximum width below halfway.
2. **The lid looks too heavy.** Reduce its rise while keeping a visible edge beyond the neck.
3. **The hand would hit the knob.** Lift the middle points of the bow. Leave the feet seated.
4. **The spout disappears.** Lengthen its reach in profile before changing its shine.
5. **It works from one angle only.** Compare front width with side depth at equal lens angles. Change the broad mass that collapses in the second view.

## Rebuild a thing you have as a file

`nock3d measure thing.glb` writes a sheet: each piece with its size, place, finish and cross sections. Write your own shapes from it, large masses first. `nock3d compare model.mjs thing.glb` then says how far the surfaces are apart in millimetres, in both directions, worst parts first and where. Both directions matter: one finds what you built too much, the other what is missing. Work from the top of the list and compare again. A smooth body is a `patch` of several `sheets` through measured points; `examples/solvane` is a car made this way. Leave a fault of the original out on purpose, and say so.
