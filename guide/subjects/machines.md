# Machines with a readable drive

Trace the force through the assembly. Start on a rim, go down a spoke to the boss, along a shaft to its bearings and down the standards to the bed. Every change from a moving piece to a fixed one needs a visible seat. An observer should be able to point to the pieces that stay still.

## Make a section first

Choose the shaft line and draw the largest circle it carries. Reserve that whole disc even for a wheel with three narrow spokes. A strut through an empty sector works for only part of a turn. On the example the shaft stands 1.32 above the floor. The outer radius is 1.04. Subtract the bed height of 0.18 and the wheel clears it by 0.10.

Work outwards along the shaft. Give the hub more width than the spokes. The hub ends at 0.22 on either side. Each bearing begins at 0.51 minus 0.17, or 0.34. Leave the 0.12 between them visible from an oblique view. A thin shaft showing between two fat pieces is a strong clue that the pieces turn separately.

Build the bearings in a fixed group. Give them bores. In the small study a bore of 0.104 lets a shaft of 0.10 through. This is a drawing clearance. Choose it for the picture size. The engine will let a shaft pass straight through solid metal. It will also let a bearing turn with the wheel if both are in the spinning group.

Add the footings under the fixed pieces. A painted standard can bite into the bottom of its bearing but must stop below the bore. Put anchor bolts on a flat seat with room for a wrench. A bolt's `at` is under its head. Check how much material is left between the hole and the edge.

## A flywheel on a bed

~~~js
const box = (name, size, at, material) => ({ name, shape: 'box', size, at, material, round: 0.035 })
export default { title: 'Bench flywheel', light: 'studio', parts: [
  box('Bed', [2.7, 0.18, 1.6], [0, 0.09, 0], 'cast-iron'),
  { ...box('Standards', [0.36, 1.02, 0.21], [0, 0.65, 0.51], 'paint:teal'), mirror: 'z' },
  { name: 'Anchors', shape: 'bolt', radius: 0.052, length: 0.15, at: [-1.13, 0.18, 0.6], mirror: 'z', repeat: { count: 2, step: [2.26, 0, 0] }, material: 'brass' },
  { name: 'Drive', at: [0, 1.32, 0], group: [
    { name: 'Bearings', shape: 'pipe', axis: 'z', radius: 0.25, innerRadius: 0.104, height: 0.34, at: [0, 0, 0.51], mirror: 'z', material: 'brass' },
    { name: 'Rotor', move: { type: 'spin', axis: 'z', speed: -0.32 }, group: [
      { name: 'Shaft', shape: 'cylinder', axis: 'z', radius: 0.1, height: 1.66, material: 'steel', finish: 'brushed' },
      { name: 'Boss', shape: 'cylinder', axis: 'z', radius: 0.23, height: 0.44, material: 'brass' },
      { ...box('Spokes', [0.115, 0.78, 0.14], [0, 0.55, 0], 'paint:red'), around: { count: 6, axis: 'z' } },
      { name: 'Rim', shape: 'pipe', axis: 'z', radius: 1, innerRadius: 0.86, height: 0.26, round: 0.02, material: 'paint:red' },
      { name: 'Tyre', shape: 'pipe', axis: 'z', radius: 1.04, innerRadius: 0.99, height: 0.21, material: 'steel', finish: 'polished' }
    ] }
  ] }
] }
~~~

## Show how it works

Let one finish describe each operation. Leave the casting rough. Paint the spokes and rim together. Give the turned outer band a tight reflection. A flash on that band makes its circular edge easy to follow. Use the repeated shadows between spokes to judge speed.

For a gear pair, put both axes in one parent. A 12 tooth driver at one turn a second calls for a 36 tooth driven wheel at minus one third. Check one tooth entering a space, halfway through and leaving. Correct speeds alone cannot set the centre distance or initial tooth angle. For a connecting rod, put named pins at the actual moving centres and use `link` between those names. The rod follows the pins. It cannot push the second pin into the correct motion.

## Follow the load back

For a belt drive take a section through both pulley grooves. Set the wheel centres before drawing a single closed band of straight runs and tangent arcs. Seat the tensioner wheel on an arm with a pivot on the frame. Follow its spring back to a second fixed point. Move the arm and lay out the tangents again. A belt cannot make a sharp turn in mid air.

For a rolling bearing fit the inner ring to the shaft and the outer one in the standard. Seat the balls between matching tracks. Fit the cage into the gaps between balls. Let a shoulder locate the ring along the shaft and leave access for fitting it from the other end. Check from below that each standard lands on the bed.

For a feed screw show what stops the nut turning. A lug running in a straight slot will do. A single start screw of 4 mm pitch advances the nut 4 mm per turn. With two starts at the same pitch the lead is 8 mm.

## Five repairs

1. **A spoke ends in air.** Extend its inner end into the boss and its outer end into the ring.
2. **The wheel wobbles.** Centre the moving group on the bearing line.
3. **A support flashes through.** Move it beyond the widest rotating face.
4. **The drive seems welded shut.** Expose some shaft between fixed and moving collars.
5. **All the detail is on the bolts.** Reduce the fasteners and spend the saved space on a readable opening through the frame.
