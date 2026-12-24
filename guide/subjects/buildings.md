# Buildings from the doorstep up

A facade starts to feel inhabited when a person could reach its door, see out of its windows and stand under its eaves. Pick the entrance from the street before counting the windows. Let the break in the window rhythm tell you where to go.

## Set the levels

Mark pavement, threshold, sill, window head, ceiling and ridge. Keep these heights in one list even when walls step along a hill. At a person height of 1.75 a usual door is 0.90 wide by 2.05 tall. A usual sill is 0.90 above the inside floor. A 1.30 window then ends 2.20 above it. A storey of 2.80 leaves 0.60 for lintel, ceiling and floor structure. Adjust the list together if the building is a shop with taller glass.

Here the floor sits on a 0.32 foundation. Put one intermediate step at 0.16. A 2.06 door then has its middle at 1.35. Check from ankle height that the front of the step projects beyond the wall and its back reaches the foundation. For a long flight, `stairs` from `nock3d/ways` takes `from` and `to` at foot level, centred across each end. Finish the flight on a landing before the door swings.

## Divide the frontage

Space three bays at 1.65 across a 5.6 wall. A frame 1.16 wide leaves 0.49 between windows and 0.57 to either corner. Use two windows and one door facing the water. Carry all three windows across the back. Use a thin dark opening inside a light surround and one narrow crossbar. Let the frame project past the wall enough to throw a small shadow.

These panes are opaque face details on a solid house. For a view through a window, cut the full opening through a wall of actual thickness. Place the sash back inside it. Continue the sill out beyond the face and put something inside that catches daylight. See `guide rooms` for converting a whole house.

## A tide office

~~~js
const box = (name, size, at, material) => ({ name, shape: 'box', size, at, material })
const panes = { count: 3, step: [1.65, 0, 0] }
export default { title: 'Tide office', person: 1.75, light: 'studio', parts: [
  box('Foundation', [5.8, 0.32, 3.9], [0, 0.16, 0], 'stone'),
  box('Office', [5.6, 2.85, 3.65], [0, 1.71, 0], 'brick'),
  box('Entry', [1, 2.06, 0.12], [1.61, 1.35, 1.86], 'paint:teal'),
  { name: 'Knob', shape: 'sphere', radius: 0.07, at: [1.92, 1.32, 1.94], material: 'brass' },
  box('Step', [1.45, 0.16, 0.63], [1.61, 0.08, 2.19], 'stone'),
  { name: 'Front bays', at: [-1.65, 1.72, 1.85], repeat: { ...panes, count: 2 }, group: windowParts('Front') },
  { name: 'Back bays', at: [1.65, 1.72, -1.85], turn: [0, 180, 0], repeat: { ...panes, step: [-1.65, 0, 0] }, group: windowParts('Back') },
  { name: 'Gables', shape: 'extrude', outline: [[-1.85, 0], [1.85, 0], [0, 1.12]], depth: 5.6,
    turn: [0, 90, 0], at: [0, 3.19, 0], material: 'plaster' },
  { ...box('Eaves', [6.12, 0.18, 4.25], [0, 3.14, 0], 'wood'), color: '#52453c' },
  { ...box('Roof', [6.22, 0.16, 2.48], [0, 3.76, 1.05], 'tiles'), turn: [30, 0, 0], mirror: 'z' },
  { name: 'Ridge', shape: 'cylinder', axis: 'x', height: 6.26, radius: 0.13, at: [0, 4.38, 0], material: 'brick' },
  box('Stack', [0.6, 1.82, 0.64], [-2.05, 4, -0.6], 'brick'),
  box('Cap', [0.74, 0.17, 0.78], [-2.05, 4.91, -0.6], 'stone')
] }
function windowParts(side) {
  return [
    { ...box(side+' frame', [1.16, 1.46, 0.13], [0, 0, 0], 'matte'), color: 'cream' },
    { ...box(side+' lights', [0.45, 1.24, 0.05], [-0.26, 0, 0.075], 'satin'), color: '#3e5664', mirror: 'x' },
    { ...box(side+' bar', [1.13, 0.065, 0.06], [0, 0.18, 0.09], 'matte'), color: 'cream' }
  ]
}
~~~

## Close the roof

Sketch the roof from the end. At 30 degrees a half roof 2.48 along the slope projects about 2.15 horizontally and rises 1.24. Set the middle of each slope about half that rise above the eaves. Meet under a ridge cap. Fill the triangle below with a gable. Leave a strip of roof beyond the end wall too. Check the chimney from uphill where the slope is highest against it. Its cap must clear that side.

In the end view trace the route a raindrop would take. A roof that sheds onto the top of a frame needs more projection. Leave the bottom edge of the tiles in front of the timber and keep the entry step out from under the door.

## Look under the span

For a round headed doorway set two jambs 1.2 m apart and mark the same spring height on both, say 1.9 m. A semicircle centred between those marks puts the crown at 2.5 m. Carry the opening right through the wall. Make a second arc 0.2 m farther out for the band of stone. Aim the joints between stones towards the shared centre. Give both ends of the band a flat seat on the piers.

For a flight rising 1.6 m in ten equal rises, place nine treads before the upper floor takes the tenth. At 0.28 m going the run is 2.52 m. Check the underside. Run sloping supports from the lower floor to a beam under the landing. Leave an opening in the upper floor over the climbing heads.

## Five repairs

1. **The house looks like a shed in a giant garden.** Check door height against a person and resize the garden furniture.
2. **Windows crowd one corner.** Subtract the full row span before dividing the leftover wall equally.
3. **The entrance floats.** Count the rise from the actual pavement and extend the top landing.
4. **Sky shows under the ridge.** Close both gables and overlap the roof halves under the cap.
5. **Masonry looks enormous.** Set `person` on the figure to the same adult height used for the walls.
