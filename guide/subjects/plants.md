# Plants with room to grow

Look down into a pot. You ought to be able to find the place where each shoot starts, even if you have to hide a leaf to see it. Look again from the sill. A good deal of the character of a plant lies in how much stem shows between one shelf of leaves and the next.

## Work from the soil up

1. Fit the soil inside the pot. Leave a finger of wall above it and run the stem down into it. For a section carry the roots below that same point. Give a carrot one substantial taper with fine side roots. A tuft of grass wants a bundle of much finer strands spreading out under several shoots.
2. Put a point at every fork. End one length there and start the next two at the identical point. On a woody plant keep the thick continuation easy to follow well up into the crown. Let the smaller twig take a different direction in depth.
3. Choose a pattern. On this sprig two leaves share a level. Turn the next pair a quarter turn so that light can reach the pair below. Shorten the intervals towards the bud. For an alternate arrangement give each leaf a level of its own.
4. Run a line out from the stem through the blade. Put the greatest width part way along and fold the sides up a little. With `patch` give each row a left edge, a middle on that line and a right edge. Raise the tip for new growth and let a heavy old tip droop below its root.

## A cutting in red clay

~~~js
const pair = (y, angle, length, color) => ({
  name: 'Node '+y, at: [0,y,0], turn: [0,angle,0], group: [
    { name: 'Blades '+y, shape: 'sphere', size: [length,0.24,length*0.48],
      at: [length*0.46,length*0.17,0], turn: [0,0,20], mirror: 'x', color }
  ]
})
export default { title: 'Kitchen sill', light: 'studio', parts: [
  { name: 'Pot', shape: 'lathe', profile: [[0,0],[0.65,0],[0.91,1.1],[0.96,1.1],[0.96,1.3],[0.81,1.3],[0.59,0.14],[0,0.14]], color: '#ba5738' },
  { name: 'Soil', shape: 'cylinder', radius: 0.8, height: 0.14, at: [0,1.09,0], color: '#563c30' },
  { name: 'Shoot', shape: 'cylinder', radius: 0.069, radiusTop: 0.034, height: 1.97, at: [0,2.11,0], color: '#59773d' },
  pair(1.44, 0, 1.54, '#376747'), pair(1.91, 90, 1.36, '#518044'),
  pair(2.36, 180, 1.14, '#66953d'), pair(2.73, 270, 0.9, '#88ab47'),
  pair(3.06, 0, 0.57, '#b8cb56')
] }
~~~

At 5 cm to a unit the pot stands 65 mm high. The leaves here are fleshy enough to take a rounded underside. For a flower put a little cup at the end of the shoot and carry all the petals on it. Tip that whole group towards the window.

## Five repairs

1. **A leaf hangs loose.** Bring its narrow end inside the stem radius.
2. **The crown is a wheel.** Spread the junctions up the trunk.
3. **Soil spills through.** Check the inside radius at the lower face too.
4. **A flower has no back.** Build the green base under the petals.
5. **Growth lifts the pot.** Lengthen the shoot above a marked node and leave the base alone.
