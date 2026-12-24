# Lessons in three beats

Which point on a gate travels farther, the latch or a spot halfway along? Put a bright button at each place. Swing the gate just once. Both buttons arrive together. The outer one has twice as much ground to cover. Give the viewer a way to see that before offering the answer.

## Plan the three pictures

1. Start shut. Mark the fixed post and the starting place of each button. Leave the space into which the gate will open empty except for two trails of small marks. Ask for a prediction while the whole arrangement is still.
2. Stop halfway through the turn. Look from above. Both buttons have swept the same angle. Drop a line from each button in your mind and find the mark below it. Keep the marks at equal angular steps on both trails. The larger gaps on the outside explain what the faster button has to do.
3. Finish at a right angle. Keep the post, floor and both trails in place. Put the start and finish side by side at the same size. Now give the distances. For radii of 1 and 2 m a quarter turn covers about 1.57 and 3.14 m. A straight measure between the start and finish would give shorter distances.

## One turn of the gate

~~~js
const button = (r, color) => ({
  name: 'Button '+r, shape: 'sphere', radius: 0.115, at: [r,0.87,0], color
})
export default { title: 'Race to the post', light: 'studio', parts: [
  { name: 'Court', shape: 'box', size: [3,0.12,3], at: [0.95,-0.06,0.95], round: 0.04, color: '#d6c8a3' },
  { name: 'Post', shape: 'cylinder', radius: 0.09, height: 1.2, at: [0,0.6,0], material: 'steel' },
  ...[1,2].flatMap(r => Array.from({ length: 7 }, (_,i) => {
    const a = i*Math.PI/12
    return { name: 'Mark '+r+' '+i, shape: 'cylinder', radius: 0.046, height: 0.012,
      at: [r*Math.cos(a),0.006,r*Math.sin(a)], color: r===1 ? '#10768a' : '#c44324' }
  })),
  { name: 'Gate', move: { type: 'pivot', axis: 'y', angle: -90, period: 2, delay: 1 }, group: [
    { name: 'Hinge', shape: 'pipe', radius: 0.15, innerRadius: 0.098, height: 0.42, at: [0,0.74,0], material: 'brass' },
    { name: 'Rail', shape: 'box', size: [1.94,0.14,0.12], at: [1.06,0.74,0], material: 'wood' },
    button(1,'#10768a'), button(2,'#c44324')
  ] }
] }
~~~

Try `--view "gate yaw=0 pitch=76 times=0,2,3"`. The turn starts after a second. Each trail divides 90 degrees into six intervals of 15 degrees. The marks measure angle. They say nothing about how evenly the hinge moves in time.

For a second question move the inner button and its trail to 0.5 m. Leave the clock alone. How many times farther does the latch now travel?

## Five repairs

1. **The post moves.** Keep it outside the pivot group.
2. **The trails swap.** Match the sign of the turn to positive z travel.
3. **The middle picture teaches little.** Stop where both marks can be compared.
4. **A close view loses its place.** Keep the hinge at one edge.
5. **The answer comes too soon.** Hold the first picture before starting the turn.
