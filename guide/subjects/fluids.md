# Fluids with somewhere to go

Take a finger along the inside of a pipe. At a bend follow the far wall round. At a valve find the narrowest gap and at a tank find the opening through its side. A line down the middle can jump straight through a partition. The water needs space all the way round that line.

## Set the levels

1. Mark a height on the wall of each open vessel. Join two of them below the surface. At rest with the same liquid throughout and the same air pressure above, the two surfaces settle at one height. A wide tank holds more for each millimetre of rise than a thin tube. Measure heights from one floor.
2. Give each pipe an inside diameter. For steady incompressible flow along a full pipe with no branches the same volume passes each section in a second. Halve the diameter and the area falls to a quarter. Send markers through the throat four times as fast. Keep them inside the bore at the bends.
3. Put a seat across the passage for a check valve. Show the disc lifted off it on the forward stroke and pressed against it under reverse pressure. In a piston pump follow the chamber volume. As it grows, falling pressure can open the inlet. As it shrinks, rising pressure can open the outlet. Show where the other disc sits in each view.
4. For a siphon fill the curved tube first. Keep the intake submerged. Take the free discharge below the upper tank's surface and expose both to the same air pressure. Show a modest summit just over the lip. An air break at the crest can interrupt the continuous column.

## Two wells in a cut block

~~~js
const channel = (name, size, at) => ({ name, shape: 'box', size, at })
const wells = [
  channel('Wide', [1.4,2.4,1], [-1,1.51,0]),
  channel('Narrow', [0.54,2.4,1], [1.35,1.51,0]),
  channel('Passage', [2,0.42,1], [0.15,0.52,0])
]
export default { title: 'One level', light: 'studio', parts: [
  { name: 'Block', shape: 'box', size: [4,2.5,0.8], at: [0,1.25,-0.4], color: '#cd8444', inside: '#835032',
    cut: wells.map(p => ({ ...p, at: [p.at[0],p.at[1]-1.25,0.3] })) },
  { ...channel('Left', [1.4,1.48,0.6], [-1,1.05,-0.3]), color: '#128cbf' },
  { ...channel('Right', [0.54,1.48,0.6], [1.35,1.05,-0.3]), color: '#128cbf' },
  { ...channel('Connection', [1.38,0.42,0.6], [0.39,0.52,-0.3]), color: '#128cbf' }
] }
~~~

The front wall is off. The water ends at y = 1.79 in both wells. Lower both tops together to 0.9 and the passage is still full. Below 0.73 a free surface can extend into the connecting slot.

## Five repairs

1. **Water stands on a slope.** Keep its top horizontal at rest.
2. **A jet starts in air.** Start it inside the nozzle.
3. **The tank never empties.** Account for the volume leaving each second.
4. **A valve leaks in section.** Bring the disc across the entire seat.
5. **A pump pushes both ways.** Check the orientation of each inlet and outlet seat.
