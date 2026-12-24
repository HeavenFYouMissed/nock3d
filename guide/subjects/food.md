# Food you could cut into

Look at the edge of a sandwich. Bread yields a little under the filling. A thick slice of tomato holds its height almost to the edge. A corner of cheese can reach out over empty air. Those three edges tell you more about lunch than a hundred evenly scattered crumbs.

## Start at the plate

1. Find the flat well inside the rim. Keep the bottom of a cake inside that circle. For a roll use a section with a broad flat underside and a high crown. A whole sphere balances on a point. Check at table height for the strip of darkness that gives it away.
2. Make a list of heights as you stack. A 20 mm sponge, 5 mm of cream and another 20 mm sponge put the top at 45 mm. Place the cream centre at 22.5. Let a little squeeze out near the heavier side. Keep the edge of each layer visible somewhere around the back.
3. Decide what survives a cut. On an orange take the skin round the outside only. Bring the pale pith up to the cut and end the segments just inside it. On a loaf carry the dark crust over the arch and under the foot. Leave the newly exposed crumb pale, with a few holes of different depths.
4. Give wet parts a small hard reflection and dry ones a broad dull one. Save the strongest shine for a bead of syrup or the inside of a berry. Put loose fruit where the cream will hold it.

## A slice of raspberry sponge

~~~js
const layer = (name, y, depth, color, r = 1.55) => ({
  name, shape: 'extrude', depth, color, bevel: 0.018, turn: [-90,0,0], at: [-0.91,y,0],
  outline: [[0,0], ...Array.from({ length: 17 }, (_, i) => {
    const a = (i-8)*Math.PI/64
    return [r*Math.cos(a), r*Math.sin(a)]
  })]
})
export default { title: 'Tea for one', light: 'studio', parts: [
  { name: 'Saucer', shape: 'lathe', profile: [[0,0],[0.96,0],[1.41,0.14],[1.41,0.2],[1,0.09],[0,0.09]], material: 'ceramic', color: '#346375' },
  layer('Bottom', 0.24, 0.3, '#d68e44'),
  layer('Jam', 0.42, 0.06, '#a42544'),
  layer('Cream', 0.51, 0.12, '#fff2cb', 1.57),
  layer('Top', 0.72, 0.3, '#e2a457'),
  layer('Icing', 0.92, 0.1, '#fff1ce'),
  ...[[0.3,0.17],[0.34,-0.18],[0.005,0]].map(([x,z], i) => ({
    name: 'Berry '+i, shape: 'sphere', size: [0.33,0.36,0.33], at: [x,1.1,z], color: '#c52142', material: 'satin'
  }))
] }
~~~

Allow 10 cm to the unit. The two straight edges diverge by 45 degrees. Make eight copies about the point to check the whole cake. Remove the other seven again before dressing the plate.

## Five repairs

1. **The slice sinks.** Measure up from the well rather than the table.
2. **The jam disappears.** Give it a darker edge and lower the camera.
3. **The fruit rolls off.** Seat each berry a little way into the icing.
4. **A spoon balances on its lip.** Rest the bowl in the well and the handle on the rim.
5. **The cut is glazed over.** Separate the outside coating from the exposed filling.
