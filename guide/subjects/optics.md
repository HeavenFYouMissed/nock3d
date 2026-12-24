# Optics with a path for each ray

Look through the rim of a lens from the side. A bundle approaching along the axis ought to fit through the opening. Look again from behind the receiving screen. The same bundle should come together in depth as well as in height. Two lines can cross beautifully in one picture and miss each other by a mile.

## Establish the axis

1. Put the centre of the lens at zero and take positive x towards the screen. Work in air with ordinary glass. A double convex lens gathers a narrow parallel bundle towards a real focus. A double concave lens spreads it. Extend those spreading rays backwards with faint dashes to find the apparent origin on the incoming side.
2. For a thin lens put the whole change of direction in the middle plane. Give the glass a little thickness for the picture. Keep rays near the axis and the angles small. For a thick lens traced surface by surface, draw the normal at each actual crossing. From air into glass an oblique ray bends towards that normal. Coming out into air it bends away when transmitted.
3. For an object point above the axis send one ray parallel to the axis and one through the optical centre. With a converging thin lens the first goes through the far focus and the second continues straight. An object twice the focal length away gives an inverted image of equal size twice that distance from the lens on the other side.
4. For a flat mirror turn the ray through the point where it strikes. Both angles measured from the normal are equal. Keep the reflected ray in the plane of the incoming ray and that normal. On a prism make a fresh normal on the second face.

## A parallel bundle brought to one point

~~~js
const focus = [4,0,0]
const ray = (name, a, b) => ({
  name, shape: 'cylinder', between: [a,b], radius: 0.022, material: 'glow', color: '#ffb53e'
})
export default { stage: false, shadow: false, title: 'Focus', light: 'dark', parts: [
  { name: 'Lens', shape: 'sphere', size: [0.27,2,2], material: 'glass', color: '#76c7df' },
  { name: 'Cell', shape: 'pipe', axis: 'x', radius: 1.1, innerRadius: 0.96, height: 0.21, material: 'brass' },
  ...[[0.56,0],[-0.56,0],[0,0.56],[0,-0.56]].flatMap(([y,z],i) => [
    ray('In '+i, [-3,y,z], [0,y,z]),
    ray('Out '+i, [0,y,z], focus)
  ]),
  { name: 'Spot', shape: 'sphere', radius: 0.085, at: focus, material: 'glow', color: 'cream' }
] }
~~~

At 25 mm per unit the chosen focal length is 100 mm. The gold lines stand for selected rays. The glass merely locates the plane. Changing its colour or profile will leave the calculated paths alone.

## Five repairs

1. **The focus looks soft.** Use one endpoint for every ray.
2. **The rim clips the bundle.** Check radial distance in the lens plane.
3. **A mirror swallows light.** Return the ray to the incident side.
4. **A virtual image lights a screen.** Trace only the forward rays to the screen.
5. **Two views disagree.** Check z at the supposed crossing.
