# Physics with a visible measure

Hang two identical weights close to a pivot and one farther out on the other side. Ask where to put the single weight to keep the bar level. Leave enough bare bar to make a prediction. A row of holes or painted marks turns the answer into something a viewer can count.

## Choose what to follow

1. Isolate one body. For a book at rest on a horizontal table show its weight down through its centre of mass and the table's push up at the contact. With no other forces these two balance. Put the push of the book on the table in a separate view of the table.
2. Give force arrows a common measure, say 10 mm per newton. Put a key beside the scene. Keep the arrowhead within the measured length. Use another colour and a separate key for velocity. A ball at the very top of a vertical throw has zero speed for an instant and still has weight.
3. For turning in a plane, extend each force along its own direction. Measure from the pivot square across to that line. Multiply this distance by the force. A pull aimed straight at the pivot has no turning effect however long the handle.
4. For a moving subject leave small copies at equal times. Under constant velocity they are evenly spaced. For a fall from rest without air resistance the total distances after one, two and three equal beats are in the proportions 1, 4 and 9.

## Three weights in balance

~~~js
const load = (x,y) => ({
  name: 'Weight '+x+' '+y, shape: 'cylinder', radius: 0.235, height: 0.26, round: 0.02,
  at: [x,y,0], material: 'brass'
})
export default { title: 'Two against one', light: 'studio', parts: [
  { name: 'Foot', shape: 'box', size: [1.4,0.16,1.1], at: [0,0.08,0], round: 0.04, color: '#23455d' },
  { name: 'Cheeks', shape: 'box', size: [0.26,1.15,0.12], at: [0,0.72,0.41], mirror: 'z', color: '#246361' },
  { name: 'Beam', shape: 'box', size: [4.6,0.2,0.65], at: [0,1.18,0], material: 'wood',
    cut: [{ shape: 'cylinder', axis: 'z', radius: 0.07 }] },
  { name: 'Axle', shape: 'cylinder', axis: 'z', radius: 0.065, height: 1.02, at: [0,1.18,0], material: 'steel' },
  { name: 'Divisions', shape: 'box', size: [0.035,0.16,0.012], at: [-2,1.18,0.325], mirror: 'z', color: 'cream', repeat: { count: 4, step: [0.5,0,0] } },
  { name: 'Right marks', shape: 'box', size: [0.035,0.16,0.012], at: [0.5,1.18,0.325], mirror: 'z', color: 'cream', repeat: { count: 4, step: [0.5,0,0] } },
  load(-1,1.41), load(-1,1.67), load(2,1.41)
] }
~~~

Assume a uniform beam centred on a frictionless pin. Two weights at two intervals balance one at four. The pin carries the combined load including the beam.

For a transverse wave try a row of beads moving only up and down. Delay each by an eighth of a period. One crest moves eight spaces in a period while a marked bead stays over its own spot.

## Five repairs

1. **A load slides unnoticed.** Keep the divisions fixed to the beam.
2. **The lever arm looks long.** Measure perpendicular to the force.
3. **An arrow changes size with depth.** Keep comparisons in one plane.
4. **A wave carries the row away.** Move the phase along the row.
5. **The tower balances outside its foot.** Drop a vertical from the combined centre of mass and widen the support.
