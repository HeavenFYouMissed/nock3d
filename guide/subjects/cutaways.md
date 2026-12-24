# Cutaways that leave enough outside

What stops the shaft sliding out? If the answer is a shoulder inside a sleeve, keep the shoulder and take away just enough sleeve to see where the two meet. Cutting the shaft as well may lose the very edge the viewer came to find.

## Decide what to open

1. Assemble everything first. Choose two outside landmarks that will survive the cut. A flange at one end and a foot underneath help a viewer find the opening again after a turn. Save the complete view before removing anything.
2. Take a slice through the axis to compare wall thicknesses. For a better sense of the round outside try lifting out a quarter along the full length. Place the two faces of a box cutter on the two centre planes. Carry the other faces well beyond the work. Put the cut on the housing alone to leave the spindle whole.
3. Give the exposed material a lighter colour. Carry it across the actual thickness of the wall and stop at the bore. Leave holes open. Look along the bore to distinguish the inside surface behind the plane from the fresh edges on the plane.
4. If several pieces have to open together put them under a common parent and cut there. On a pipe with insulation this takes both layers back to exactly the same edge. Keep the guard screws out of that group if you want to lift them clear first.

## A flanged bush round a spindle

~~~js
const ring = (name, radius, innerRadius, height, y, material) => ({
  name, shape: 'pipe', radius, innerRadius, height, at: [0,y,0], material, inside: '#ffd891'
})
export default { title: 'Bearing section', light: 'studio', parts: [
  { name: 'Housing', cut: [{ shape: 'box', size: [2,4,2], at: [1,1,1] }], group: [
    ring('Foot', 1.3, 0.69, 0.27, 0.135, 'paint:teal'),
    ring('Barrel', 0.99, 0.69, 1.66, 1.1, 'paint:teal'),
    ring('Liner', 0.69, 0.46, 1.93, 0.965, 'brass'),
    ring('Lip', 0.9, 0.46, 0.17, 2.015, 'brass')
  ] },
  { name: 'Spindle', shape: 'cylinder', radius: 0.44, height: 2.95, at: [0,1.475,0], material: 'steel' },
  { name: 'Shoulder', shape: 'cylinder', radius: 0.68, height: 0.24, at: [0,2.22,0], material: 'steel' }
] }
~~~

The lip ends at 2.10. The shoulder starts there. Looking down the shaft leaves 0.02 radial clearance at the liner.

## Pull the assembly apart

Lift shoulder and spindle as one. Then draw the flanged liner up out of the barrel. Give both moves the same axis. A spread view can use short gaps to save room. A moving demonstration must let the end of the spindle clear the bore before taking it sideways.

## Five repairs

1. **The back vanishes.** End the cutter at the centre plane.
2. **The hole fills in.** Start with a pipe.
3. **A small washer gets lost.** Leave it beside its own seat.
4. **The pieces look unrelated.** Keep their assembled angles.
5. **A screw passes through a cover.** Withdraw it before the cover moves.
