# Structures with a way down to ground

Stand a cart halfway across a narrow bridge. Which plank takes its wheels? Lift that plank away and find the beams under it. Follow their ends to the side frames and the frames to the banks. A surprising number of handsome bridges stop just short of that last step.

## Set the seats

1. Mark the inner edges of the banks. Put a bearing back from each edge and allow room behind it for the end of the span. Here the bearing centres stand 6 m apart. A deck 6.4 m long leaves 0.2 beyond each. Look underneath for a continuous strip of bearing between steel and masonry.
2. Divide the span into equal panels. Store the joints as points and reuse them for the ends of all the members there. A square of pin jointed bars can lean over without changing a length. Put a diagonal across it and find the two triangles. For a bay 2 wide and 1.5 high that diagonal measures 2.5.
3. Set out the second side from the first. Connect them across the width at the joints. Look straight down. A pair of stiff sides still needs a way to resist sideways movement. Show bracing below the deck or a deck fastened to act as a stiff sheet.
4. Decide which way the joints are made. For a small model let the bars run into common bosses. For steelwork bring flat members up alongside a joint plate and leave room to insert the bolts. A crossing in the middle of the bay only becomes a joint if the pieces actually connect there.

## Three bays over a brook

~~~js
const bar = (name, a, b) => ({
  name, shape: 'cylinder', between: [a,b], radius: 0.074, material: 'paint:teal'
})
const side = z => {
  const low = [-3,-1,1,3].map(x => [x,0.72,z])
  const high = [-2,0,2].map(x => [x,1.91,z])
  return { name: 'Truss '+z, group: [
    bar('Bottom '+z, low[0], low[3]), bar('Top '+z, high[0], high[2]),
    ...high.flatMap((p,i) => [bar('Up '+z+i, low[i],p), bar('Down '+z+i,p,low[i+1])]),
    ...[...low,...high].map((at,i) => ({ name: 'Joint '+z+i, shape: 'sphere', radius: 0.108, at, material: 'brass' }))
  ] }
}
export default { title: 'Footbridge', light: 'studio', parts: [
  { name: 'Abutments', shape: 'box', size: [0.72,0.54,2.6], at: [3,0.27,0], mirror: 'x', material: 'stone' },
  { name: 'Cross beams', shape: 'box', size: [0.19,0.18,2.28], at: [-3,0.63,0], repeat: { count: 4, step: [2,0,0] }, color: '#255970' },
  { name: 'Deck', shape: 'box', size: [6.4,0.14,1.89], at: [0,0.79,0], material: 'wood' },
  side(1.06), side(-1.06)
] }
~~~

The deck represents a single stiff panel. On a tower repeat the same check up the height. Tie the legs together at each landing and brace both directions. Look across the narrow side too.

## Five repairs

1. **A brace misses.** Use the stored joint twice.
2. **The deck hangs.** Raise the cross beams to its underside.
3. **The span rocks.** Bring the bearing tops to one level.
4. **A tower twists.** Connect the opposite faces.
5. **A bus hits the portal.** Test a box as tall and wide as the load through every bay.
