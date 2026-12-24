# Musical instruments under tension

Look across a guitar from the bridge. You should see a narrow strip of air between the strings and the frets. Follow one string in both directions. One end finds an anchor just beyond the saddle. At the other end it bends over the nut and runs to a winding post. Keep that route clear even on the side nobody sees.

## Find what can vibrate

1. For a guitar set the nut and saddle first. On a simplified scale of 650 mm the twelfth fret comes halfway along, 325 mm from the nut. Successive frets get closer towards the bridge. For equal temperament multiply the remaining length by `2 ** (-1/12)` at each step. Leave fine adjustments at the saddle for a close study.
2. For a violin stand the bridge on its two feet over the belly. Carry the strings over a curved crest so the bow can reach one at a time. Try a rod across each outside string. Check that it misses the waist of the body and clears the next string.
3. On a flute trace the air space along the tube. Cut the open holes into it. Fit each closed pad over a hole and follow its arm back to a pivot supported on posts. Leave room for the fingers between the rods.
4. On a drum stretch a head across each open end of a shell. Bring a hoop down over its edge. Pull on the hoop at intervals around the outside. Keep the middle entirely free for the stick.

## A little side drum shell with two heads

~~~js
const hoop = y => ({
  name: 'Hoop '+y, shape: 'pipe', radius: 1.1, innerRadius: 0.96,
  height: 0.14, round: 0.016, material: 'brass', at: [0,y,0]
})
const row = { count: 10, axis: 'y' }
export default { title: 'March', light: 'studio', parts: [
  { name: 'Shell', shape: 'pipe', radius: 1, innerRadius: 0.95, height: 1.25, material: 'paint:red' },
  { name: 'Heads', shape: 'cylinder', radius: 1.02, height: 0.018, at: [0,0.63,0], mirror: 'y', color: '#ffefcf', material: 'matte' },
  hoop(0.65), hoop(-0.65),
  { name: 'Rods', shape: 'cylinder', radius: 0.024, height: 1.44, at: [1.05,0,0], around: row, material: 'steel' },
  { name: 'Lugs', shape: 'box', size: [0.15,0.38,0.135], round: 0.035, at: [1.04,0,0], around: row, material: 'brass' },
  { name: 'Heads of screws', shape: 'cylinder', radius: 0.045, height: 0.04, at: [1.05,0.735,0], around: row, material: 'steel' }
] }
~~~

At 15 cm per unit the shell is 30 cm across. The rods meet the rims every 36 degrees. To show a beat, lower the tip of the stick onto the skin and lift it again. Use a separate view for the movement of air beyond the head.

## Five repairs

1. **A string dives into the neck.** Raise its two supports.
2. **A drum looks solid.** Show the inset skin inside the hoop.
3. **The bow hits wood.** Check its angle across the bridge.
4. **A cymbal floats.** Extend its stand through the centre hole.
5. **The keyboard loses its place.** Start on C and group the raised keys in twos and threes.
