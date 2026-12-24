# Vehicles with weight on their wheels

A sports car stands ready, with doors, hood and engine lid that open: `nock3d guide cars`.

A parked vehicle still tells you which way it goes, what it carries and where the weight comes down. Look for three lines along the side. The first joins the contact patches. The second runs along the chassis. The third goes up and over the driver and load. Put a deliberate change of height where the job of the body changes.

## Work up from the road

1. Pick tyre outside diameter and axle spacing together. Here a tyre is 0.72 m tall under a van nearly 4 m long. The centres are 2.54 m apart. That leaves 0.72 m of body beyond each axle centre. To make a cab farther forward, change the front overhang and move the pillar with it. Keep the wheel on the ground.
2. Look from the end. On a body 1.65 wide, the outside is at 0.825. A tyre centred at 0.73 and 0.23 thick comes out to 0.845. That little projection shows weight below the sides. Give it space inward too. The arch here reaches in to 0.52 while the rubber stops at 0.615.
3. Cut the pockets before fitting trim. The axle stands at 0.36 and the body centre at 0.635. The cutter therefore sits at −0.275 inside the body. Radius 0.42 around 0.36 leaves a visible 0.06 band. For steerable wheels check the swept corners at full lock.
4. Give the cab a brow, a windscreen and a pillar that runs into the roof. For a distant vehicle a solid blue grey cabin reads as dark glazing. For an inside view replace it with posts, open space, seats and panes. Finish both ends. An unloading door needs a split, grips and room past the bumper.

## A parcel van

~~~js
const block = (name, size, at, color) => ({ name, shape: 'box', size, at, color, round: 0.055, material: 'satin' })
const axle = x => ({ name: 'Axle '+x, at: [x, 0.36, 0], group: [
  { name: 'Tyres '+x, shape: 'pipe', axis: 'z', radius: 0.36, innerRadius: 0.19, height: 0.23, round: 0.025, at: [0, 0, 0.73], mirror: 'z', material: 'new-rubber' },
  { name: 'Hub '+x, shape: 'cylinder', axis: 'z', radius: 0.195, height: 1.72, round: 0.025, material: 'satin', color: 'cream' }
] })
export default { title: 'Parcel van', light: 'studio', parts: [
  axle(-1.27), axle(1.27),
  { ...block('Body', [3.98, 0.69, 1.65], [0, 0.635, 0], '#ad4430'), cut: [-1.27, 1.27].map(x => ({
    shape: 'cylinder', radius: 0.42, axis: 'z', at: [x, -0.275, 0.75], height: 0.46, mirror: 'z'
  })) },
  block('Load', [2.46, 1.09, 1.62], [-0.74, 1.46, 0], '#d35835'),
  block('Cab', [1.39, 0.84, 1.55], [1.15, 1.34, 0], '#344c59'),
  block('Roof', [1.5, 0.14, 1.64], [1.17, 1.78, 0], '#ffdfa0'),
  { ...block('Pillars', [0.09, 0.86, 0.09], [1.72, 1.35, 0.75], '#cd5530'), mirror: 'z' },
  { ...block('Belt', [2.32, 0.11, 1.64], [-0.74, 1.34, 0], '#ffdfa0'), round: 0.01 },
  { ...block('Lamps', [0.1, 0.18, 0.3], [1.98, 0.79, 0.52], '#ffe7ae'), mirror: 'z' },
  { ...block('Tail lamps', [0.1, 0.22, 0.12], [-1.98, 0.78, 0.65], '#ffac53'), mirror: 'z' },
  { ...block('Doors', [0.06, 1.29, 0.75], [-1.986, 1.22, 0.39], '#be4728'), mirror: 'z', round: 0.02 },
  { ...block('Pulls', [0.08, 0.18, 0.04], [-2.03, 1.18, 0.09], '#494952'), mirror: 'z', round: 0.01 },
  { ...block('Grille', [0.045, 0.046, 0.62], [1.992, 0.61, 0], '#454853'), round: 0.01, repeat: { count: 4, step: [0, 0.085, 0] } },
  { ...block('Bumpers', [0.18, 0.14, 1.72], [1.98, 0.42, 0], '#50565b'), mirror: 'x' }
] }
~~~

## Carry the same reasoning across

On a tank set the lower track run first. Leave a slit of shadow below the side skirts. Keep road wheels, end wheels and pads in one plane on each side. Seat the turret on a visible ring. Cut a slot around the elevating gun mount and try both elevations. Use a deeper hull colour below the overhang. Give the hatches a related lighter tone. Save the smallest bright patch for an optic.

On a train set rail tops first and derive each axle height separately. Keep the outside rods beyond the tyre faces. On a plane compare wing span and tail span from above. Check propeller clearance with the landing gear down. On a ship choose a waterline and bury the lower hull. Check how much bow stays above water when the ship pitches.

## Close the track

Mark the drive sprocket, idler and road wheel centres on the hull first. Hang each road axle on an arm back to the hull. Seat the idler in a slide and run the drive shaft into a final drive housing. In end view leave a lane for the guide horns between paired wheels. Check the wheel treads against the inside of the shoes and the outside of the shoes against the road.

Follow a pin along the bottom straight, round the end arc, along the return and round the drive arc to its starting place. Make one closed loop. Space the pins by whole links as in `guide gears`. Move the idler to finish the count. Phase the sprocket so its teeth enter the gaps. For a moving sketch use `flow` with `closed: true` and `align: true`. The local y of each pad follows the path. Run the bottom backwards as fast as the hull advances.

## Five repairs

1. **The van looks stranded.** Lower the axles to one radius above the surface and bring the arches with them.
2. **Wheels look glued on.** Cut deeper into the sides and bring the tyre centres inboard.
3. **Front and rear look alike.** Give one end a grille and paired lamps, the other doors and narrower lights.
4. **The roof floats.** Extend the pillars into its underside and check the far corner.
5. **Small wheels skid.** Use their own rolling radius for speed. See `guide motion` for the calculation.
