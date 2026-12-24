# Placing parts that meet

A reel has three kinds of contact. Its wire hugs the core. Its studs bite into the end plates. Its spindle needs daylight round it. Giving all three the same treatment makes either a loose assembly or a seized one.

## Start with a section through the joint

Draw the line through both bearings first. For a reel standing on its rim, place the group one outer radius above the floor. Inside that group the axis now passes through zero. Write down the positions of the two inner faces along the axis. Measure everything between them in this space.

For a straight box, a face lies half a size from its centre. A plate centred at 0.72 with thickness 0.14 has faces at 0.65 and 0.79. Let the core end at 0.67. That gives 0.02 of purchase. It survives small rounding at the edge. Keep the overlap hidden. At a visible butt joint let the end meet the face squarely.

For a turning piece choose the clearance first. Subtract its radius from the hole radius. Here 0.25 minus 0.225 leaves 0.025 all the way round. That is 0.05 on the diameter. Cut through the plate in its own coordinates. Keep the cutter, the boss and the plate on the same line. To move the bearing, move their parent.

## Lay out the copies

- For a row of N centres at pitch P the span between centres is (N − 1) times P. Centre the row by starting half that far back. Add one full part width to get the occupied span. Seven turns at 0.18 start at −0.54. With tube radius 0.088 their ends reach ±0.628. There is 0.022 left at each plate.
- For a ring, offset the first part from the axle. Eight around a full circle gives 45 degrees between neighbours. The straight distance between centres at radius R is twice R times the sine of half that angle. Check head width against that distance, especially near a small hub.
- Mirror the whole end assembly across the reel centre. Mirror a fitting inside that end only if you want another fitting across its local origin. A child placed on the mirror plane may double up exactly.
- For a diagonal brace, compute both seats in the same parent and give those points to `between`. On a cylinder the end planes are square to the brace. Bury the high corner inside the support or add a socket.

## A wound reel

~~~js
const drum = (name, radius, height, material) => ({
  name, shape: 'cylinder', axis: 'z', radius, height, material, round: 0.015
})
export default { title: 'Cable reel', light: 'studio', parts: [
  { name: 'Reel', at: [0, 1, 0], group: [
    { ...drum('Core', 0.52, 1.34, 'wood'), wear: 0.12 },
    { name: 'Windings', shape: 'torus', radius: 0.6, tube: 0.088, at: [0, 0, -0.54],
      repeat: { count: 7, step: [0, 0, 0.18] }, material: 'copper' },
    { name: 'Ends', at: [0, 0, 0.72], mirror: 'z', group: [
      { ...drum('Cheek', 1, 0.14, 'paint:teal'), cut: [{ shape: 'cylinder', axis: 'z', radius: 0.25 }] },
      { ...drum('Boss', 0.225, 0.26, 'steel'), at: [0, 0, 0.01] },
      { ...drum('Studs', 0.05, 0.18, 'brass'), at: [0, 0.82, 0], around: { axis: 'z', count: 8 } }
    ] }
  ] }
] }
~~~

The windings here are separate rings. They give clean intervals from either side. For a close shot of a loose end, draw the actual winding as a continuous path.

## Go round a bend

Put a strip round two equal drums. Locate the centres first, then draw a straight from the top of one to the top of the other. Continue round the outside half circle, come back along the bottom and close on the first drum. For a belt 4 mm thick on drums of radius 60 mm, carry its middle round at 62 mm. Its outside reaches 64 mm. Check the guard against that last number.

Build the inner edge and outer edge from the same bend centre. Sliding a copy of the whole path upwards gives extra thickness at the top and none at the ends. For a chain mark the pins first and put one link between each neighbouring pair, including last to first. See `guide gears` for setting the spacing. Look down the axes for a missed link and along the straight run for a sideways step between wheels.

## Five repairs

1. **A stripe crawls as you turn.** Its face shares a plane with the body. Sink the back and leave the front proud.
2. **The last copy hits the wall.** Include both end half widths in the span.
3. **Studs circle the floor.** Put the ring inside the raised group or set `around.center` to the axle there.
4. **The gap narrows at the top.** Compare the two centres before enlarging the hole.
5. **The far side has a second handle inside.** Move the mirror up to the complete assembly and remove the child's duplicate.
