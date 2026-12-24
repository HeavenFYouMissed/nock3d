# Gears, belts and chains

Turn one wheel by one tooth. Find the space it has just vacated and the tooth that takes its place. Look along the shafts for the spacing and across them for the width of contact. A pair in perfect step can still miss by the thickness of a washer.

## Lay out the drive

1. Start with pitch circles. For two outside spur gears of the same module the pitch radii follow the tooth counts. Use 0.6 and 1.2 for 12 and 24 teeth. The circles touch at a centre distance of 1.8. The small gear makes two turns while the large one makes one in the opposite direction.
2. Nock3D measures `radius` to the tips. Give both wheels the same extra height above pitch and leave a little more depth below. Its teeth have straight flanks for pictures. Check them through a whole engagement before choosing a close shot. Here the first tooth points along x. Turn the second wheel half its tooth spacing, 7.5 degrees, to present a gap.
3. For an open belt set the pulley centres first. Join the contact circles with two common outside tangents. Keep the arcs round the exposed ends. For equal radii R and centre distance D the complete run measures `2*D + 2*Math.PI*R`. Give the band width along the shafts. Both wheels turn the same way.
4. For chain use the pin spacing P. With N teeth the pitch radius is `P/(2*Math.sin(Math.PI/N))`. Step round by chords, then along each straight by whole pitches. For equal 16 tooth wheels twenty pitches apart count 20 + 8 + 20 + 8 links. Put each tooth between rollers. Alternate inner and outer plates and close on the first pin.

## A reduction on two fixed pins

~~~js
const wheel = (x, teeth, radius, speed, angle, color) => ({
  name: 'Wheel '+teeth, at: [x,1.55,0], group: [
    { name: 'Pin '+teeth, shape: 'cylinder', radius: 0.125, height: 0.86, axis: 'z', material: 'steel' },
    { name: 'Retainers '+teeth, shape: 'cylinder', radius: 0.19, height: 0.06, axis: 'z', at: [0,0,0.21], mirror: 'z', material: 'brass' },
    { name: 'Gear '+teeth, shape: 'gear', radius, teeth, toothDepth: 0.15, holeRadius: 0.135,
      cut: [{ shape: 'cylinder', axis: 'z', radius: radius*0.15, at: [radius*0.54,0,0],
        around: { axis: 'z', count: 6 } }],
      depth: 0.33, turn: [0,0,angle], move: { type: 'spin', axis: 'z', speed }, color }
  ]
})
export default { title: 'Half speed', light: 'studio', parts: [
  { name: 'Bed', shape: 'box', size: [4.35,0.18,1.3], at: [0,0.09,0], round: 0.04, color: '#354359' },
  { name: 'Brackets', shape: 'box', size: [0.34,1.55,0.15], at: [-1.2,0.94,-0.33],
    repeat: { count: 2, step: [1.8,0,0] }, material: 'brushed-metal' },
  wheel(-1.2,12,0.66,0.5,0,'#ba4526'), wheel(0.6,24,1.26,-0.25,7.5,'#187683')
] }
~~~

The six holes on each wheel give you a way to count the turns. At a quarter second the small wheel has turned 45 degrees and the large one 22.5 degrees the other way. Look through the holes to check that the brackets stay still.

For a clutch split the shaft and support each half. Bring the friction faces together along the axis. Show slip before matching their speeds. For a ratchet let a sprung pawl climb the shallow flank, drop into the gap and bear against the steep face on reversal. Give the pawl its own fixed pivot.

## Five repairs

1. **The belt kinks.** End each straight square to the radius.
2. **A link is short.** Adjust centre distance and count again.
3. **Teeth meet tip to tip.** Change the starting angle.
4. **A clutch never releases.** Separate the two hubs.
5. **The pawl floats.** Seat the spring against the frame.
