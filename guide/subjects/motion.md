## Motion that meets the ground

Watch the bottom of a rolling wheel. For the instant a point touches the road it must travel with that patch of road. Watch a planted boot the same way. The top of the body can look lively while a sliding foot gives everything away.

### Pick one clock

Choose a repeat time for the shot. Make the fastest visible cycle first. Let slower cycles take a whole number of those beats. A wheel taking two seconds and a lever taking three meet again after six. A one way lever that ends raised cannot share that loop unless you also provide a return. Use `guide motion reference` for the list of moves.

For a wheel of radius R moving toward positive x at speed V, a positive z axle needs `speed` equal to −V divided by 2πR. The unit is turns per second. Use the radius to the tread. On a torus add the tube radius. On a pipe take the outside radius directly. An idler with half the radius turns twice as fast. Mount all the spokes and the hub in the same spinning group.

### Hold the wheel and pass the road

Here the wheel makes one turn in two seconds. One circumference is about 4.02 units. Let a row of painted marks cover those 4.02 units toward negative x in the same two seconds. At the bottom the rubber travels left at about 2.01 units per second. A straight `flow` gives the marks a steady speed. Put their path at the actual height and lateral offset of the paint.

~~~js
const radius = 0.64, period = 2, run = 2*Math.PI*radius
export default { title: 'Rolling test', light: 'studio', view: { turn: 'still' }, parts: [
  { name: 'Track', shape: 'box', size: [run, 0.1, 1.45], at: [0, -0.05, 0], round: 0.035, color: '#505e65' },
  { name: 'Marks', shape: 'box', size: [0.18, 0.012, 0.14], color: 'cream', mirror: 'z',
    move: { type: 'flow', count: 8, period, path: [[run/2, 0, 0.54], [-run/2, 0, 0.54]] } },
  { name: 'Wheel', at: [0, radius, 0], move: { type: 'spin', axis: 'z', speed: -1/period }, group: [
    { name: 'Rubber', shape: 'pipe', axis: 'z', radius, innerRadius: 0.48, height: 0.4, round: 0.04, material: 'rubber', color: '#434550' },
    { name: 'Rim', shape: 'pipe', axis: 'z', radius: 0.49, innerRadius: 0.42, height: 0.37, material: 'brass' },
    { name: 'Spokes', shape: 'box', size: [0.088, 0.4, 0.18], at: [0, 0.28, 0], around: { count: 5, axis: 'z' }, material: 'paint:red' },
    { name: 'Cap', shape: 'cylinder', axis: 'z', radius: 0.15, height: 0.42, round: 0.03, material: 'brass' }
  ] }
] }
~~~

The marks fade at the ends of the open run. For a track chain, use `closed: true` on the flow, set `align: true` and round both ends of the path. Divide the full circuit length by the number of links for the pitch. Leave a little clearance between pads where they turn.

### Match a stride

A travelling person kit walks during `advance`. A normal one way advance eases in and out. A constant wheel spin paired with that easing will slide near the ends. A looping advance runs steadily but fades at the ends and starts again. Use it where the entrance and exit can be hidden.

For a closer walker, the `person` helper takes `walk` as two or more points relative to `at`. It makes a return lane and rounds the ends. Allow 0.24 of body height on each side of the centre line just for the lane offsets, then add shoulder room. Two steps take about 1.12 seconds. Keep the path clear. The helper does not pick footsteps around obstacles.

### Five repairs

1. **The tread runs backwards.** Check the axle sign from positive z.
2. **One wheel skates.** Recalculate its rate using its own outside radius.
3. **A rod tears loose.** Link the two moving pin centres and check the longest reach.
4. **The wrap stutters.** Compare `times=0,0.5,1,1.5,1.98,2` in one view. Match direction as well as position. Omit the duplicate endpoint in playback.
5. **A loop looks frozen.** A repeated spoke can replace its neighbour between samples. Add a single coloured peg and inspect shorter intervals.
