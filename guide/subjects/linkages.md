# Linkages that keep their length

Stop a folding chair halfway down. Pick two rivets on one leg and measure between them. Open it fully and measure again. The height has changed, the feet have spread and that one distance has stayed put. Choose a few such distances before making anything move.

## Start with the frame

1. Set the fixed pivots and guides. Put the centre of each turning group on its pin. A lever with holes 60 and 180 mm from the pin takes its outer end three times as far along its arc for the same turn. Put the handle on the long end when you want a short powerful stroke at the other.
2. Leave a separate layer for each crossing bar. Take a pin through both and give it a head on the far side. For a folding X with equal bars pinned at their middles, the feet must draw together as the top goes up. Fix one foot and give the other a slot. Let the corresponding upper joint slide too.
3. On a crank put the moving pin one throw from the shaft. A throw of 35 mm gives an in-line slider a stroke of 70 mm. Set the rod length on the slide with `rod` and use `link` between pins for the visible rod. Measure again at a quarter turn. A plain slide will be too far forward there.
4. For a cam decide what keeps the shoe down. Here gravity returns it at low speed. The shoe spans the whole sideways excursion of the high point. A roller in its place would require a fresh calculation of contact.

## A round cam bored off centre

~~~js
const box = (name, size, at, color) => ({ name, shape: 'box', size, at, color, round: 0.025 })
export default { title: 'Lift', light: 'studio', parts: [
  box('Foot', [2.6,0.2,1.45], [0,0.1,0], '#254757'),
  { ...box('Standard', [0.54,3.2,0.28], [0,1.8,-0.49], '#246166'),
    cut: [{ shape: 'cylinder', axis: 'z', radius: 0.157, at: [0,-0.45,0] }] },
  { name: 'Guide', shape: 'box', size: [0.52,0.42,0.91], at: [0,3.07,-0.18], material: 'brass',
    cut: [{ shape: 'cylinder', radius: 0.112, at: [0,0,0.18] }] },
  { name: 'Drive', at: [0,1.35,0], move: { type: 'spin', axis: 'z', speed: 0.25 }, group: [
    { name: 'Cam', shape: 'cylinder', axis: 'z', radius: 0.8, height: 0.4, at: [0,0.22,0], material: 'paint:red',
      cut: [{ shape: 'cylinder', axis: 'z', radius: 0.15, at: [0,-0.22,0] }] },
    { name: 'Spot', shape: 'cylinder', axis: 'z', radius: 0.085, height: 0.018, at: [0,0.8,0.2], color: 'cream' },
    { name: 'Axle', shape: 'cylinder', axis: 'z', radius: 0.15, height: 1.1, at: [0,0,-0.2], material: 'steel' }
  ] },
  { name: 'Follower', move: { type: 'slide', axis: 'y', distance: 0.44, period: 4 }, group: [
    box('Shoe', [0.92,0.14,0.56], [0,2.22,0], '#d58a2b'),
    { name: 'Stem', shape: 'cylinder', radius: 0.1, height: 1.6, at: [0,3.08,0], material: 'steel' }
  ] }
] }
~~~

The shaft stands at 1.35. Add radius 0.8 for the mean height of the sole. The offset adds another 0.22 at the start and takes it away two seconds later. Check `times=0,1,2,3` from the side.

## Five repairs

1. **The shoe jumps.** Match its stroke to twice the offset.
2. **The stem tips.** Give it a fixed sleeve.
3. **A knee comes apart.** Solve both bars for one shared pin.
4. **The chair jams.** Follow the sliding ends through the fold.
5. **The cam runs backwards in the picture.** Follow the cream spot at shorter intervals.
