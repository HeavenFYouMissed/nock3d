# Furniture within reach

Sit someone down before finishing a chair. Look from the side at the back of the knee, the heel and the small of the back. Move the front edge of the seat a little away from the knee. Now slide the chair under a table. The first collision often comes from a rail hidden in the shadow of the top.

## Measure the empty spaces

1. For a dining group in metres try a seat at 0.45 and a top at 0.75. A slab 0.035 deep and an apron 0.075 below it leave 0.19 over the seat for thighs. Check against the seated figure. A deep cushion changes that sum when someone sinks into it.
2. Choose the seat width and depth separately. Here the oak frame carries a square pad 0.44 across. Put a post at each corner just inside the outline. Run rails between their inside faces. Check from underneath that the pad actually lands on the rails.
3. Continue the rear uprights past the seat. Set the back a little behind the hips. Try a rake of 6 degrees over 0.4 of rise, about 0.042 back at the top. Give a shaped back some return towards each shoulder. Check that a person can still slide in from the side.
4. Round the front edge under the thighs. Keep a crisp dark line between upholstery and timber. Give a padded seat a full middle with a shallower edge near the tacks. Put the grain of each wooden rail along its length where the finish allows.

## A chair for the reading room

~~~js
const oak = (name, size, at) => ({ name, shape: 'box', size, at, round: 0.006, material: 'wood' })
export default { title: 'Library chair', light: 'studio', parts: [
  { ...oak('Front posts', [0.046,0.39,0.046], [0.19,0.195,0.19]), mirror: 'z' },
  { ...oak('Back posts', [0.046,0.84,0.046], [-0.19,0.42,0.19]), mirror: 'z' },
  { ...oak('Side rails', [0.34,0.076,0.036], [0,0.352,0.19]), mirror: 'z' },
  { ...oak('End rails', [0.036,0.076,0.34], [0.19,0.352,0]), mirror: 'x' },
  { ...oak('Stretchers', [0.34,0.032,0.028], [0,0.15,0.19]), mirror: 'z' },
  oak('Crest', [0.05,0.12,0.34], [-0.19,0.77,0]),
  { ...oak('Slats', [0.025,0.34,0.055], [-0.19,0.55,-0.098]), repeat: { count: 3, step: [0,0,0.098] } },
  { name: 'Seat', shape: 'box', size: [0.44,0.06,0.44], at: [0.06,0.42,0], round: 0.024, material: 'cloth', color: '#176969' }
] }
~~~

This one has a straight back. The cushion starts at x = −0.16, just ahead of the rear posts. For a desk beside it put a drawer box between runners. Leave a little of the box on the runners even at full reach.

## Five repairs

1. **The chair rocks.** Set every foot from one floor level.
2. **A rail ends in air.** Measure between faces and allow a little purchase.
3. **The back looks pasted on.** Carry both posts to the floor.
4. **A drawer is a loose board.** Give it sides, bottom and a back behind the pull.
5. **A door takes the chair with it.** Reserve the full swing on the room plan.
