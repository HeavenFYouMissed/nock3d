# Looking for faults in a picture

Decide what a successful picture would let you infer. For this bench you should be able to tell how many people might sit down, where their backs would rest and what stops the planks falling through. If you need the part names to answer, the drawing has more work to do.

## Read it at three sizes

Start with a thumbnail. Hide labels. Look away and back once. Note the first shape you notice. On the bench it should be the long seat and the band of air under the back. If the first thing you notice is a gold dot, reduce its size or shine. If all you see is one slab, lower the seat or open the gap.

Next look at the full picture. Trace a load from the middle of a board to the ground. A slat rests across two rails. Each rail has two legs. Each leg enters a shoe. Compare all four shoes against their shadows. Then read from the floor upwards on the far side. The near side often hides a missing support.

Finally inspect one joint close up. Try `--view "joint target=Upright yaw=210 pitch=9 margin=0.16"`. Follow the rear edge of the seat under the back. Check the backrest bolt from behind. A fastener seated correctly at the front can stick out too far on the other side.

Keep a list in the order you will fix things. A crooked frame moves every leg. A misplaced brass peg moves only itself. Correct the frame, draw again and cross out faults that vanished with it. Only then change the pegs.

## A bench to inspect

~~~js
const bar = (name, size, at) => ({ name, shape: 'box', size, at, round: 0.025, material: 'paint:teal' })
export default { title: 'Platform bench', light: 'studio', parts: [
  { name: 'Slats', shape: 'box', size: [2.4, 0.09, 0.155], at: [0, 0.525, -0.27],
    repeat: { count: 4, step: [0, 0, 0.18] }, round: 0.018, material: 'wood', finish: 'smooth' },
  { name: 'Ends', at: [0.92, 0, 0], mirror: 'x', group: [
    bar('Rail', [0.115, 0.09, 0.74], [0, 0.44, 0]),
    { ...bar('Legs', [0.105, 0.42, 0.105], [0, 0.21, 0.26]), mirror: 'z' },
    { ...bar('Shoes', [0.16, 0.06, 0.16], [0, 0.03, 0.26]), mirror: 'z' },
    bar('Upright', [0.095, 0.64, 0.08], [0, 0.74, -0.396])
  ] },
  { name: 'Back', shape: 'box', size: [2.4, 0.28, 0.08], at: [0, 0.94, -0.33], round: 0.015, material: 'wood', finish: 'smooth' },
  { name: 'Pegs', shape: 'cylinder', radius: 0.018, height: 0.045, at: [0.92, 0.552, -0.27], mirror: 'x',
    repeat: { count: 4, step: [0, 0, 0.18] }, material: 'brass' },
  { name: 'Fixings', shape: 'cylinder', axis: 'z', radius: 0.036, height: 0.18, at: [0.92, 0.94, -0.36], mirror: 'x', material: 'brass' }
] }
~~~

## Test a suspicion with numbers

The top of each rail is 0.44 plus 0.045, or 0.485. The underside of the seat is 0.525 minus 0.045, or 0.480. The 0.005 overlap is enough to seat the boards. If a bright line appears there, inspect where the rounded corners begin before lowering the entire seat.

The four centres run from −0.27 to 0.27. The difference between pitch and width is 0.025. Check all three strips of air from above. A narrow strip in perspective can be correct. A narrow strip in a nearly straight overhead picture is worth measuring.

Keep the camera fixed through a repair. Write down the view, part, measured discrepancy and intended result. Change one shared dimension. Compare the same pictures again, then reverse the view. For motion include the instant just before the supposed collision and one just after. A single still can hide a crossing.

## Five repairs

1. **A black slit follows a joint.** Check with shadows disabled. If background shows through, extend the hidden end into its seat.
2. **Speckles change when the eye moves.** Separate coincident faces. Inspect the back of every thin plate.
3. **A support ends short.** Calculate both contact heights in the same group. Correct the shared height.
4. **One end feels heavier.** Check first and last offsets from the centre and the width of each end piece.
5. **The outline is good but the object looks unused.** Put signs of handling at the grip or seat edge. Leave protected surfaces quieter. Look again at thumbnail size and stop when the wear stays secondary.
