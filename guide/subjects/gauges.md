# Gauges you can read

Stand square to a dial and read it. Then step to one side. The mark under the needle seems to move. The larger the space between needle and face, the worse the error. A handsome three quarter view can show the case and the pipe beautifully. Keep a second view straight down the spindle for taking the reading.

## From the sample to the scale

1. Name the quantity, its unit and the two ends of the range. A water tank 2 m deep with a mark every 0.2 m takes ten spaces and eleven marks. Place zero at the level you actually measure from. A raised foot under the tank belongs below zero.
2. Find the part that responds. A float sits part way in the liquid. Give it a guide and check that it misses the wall all the way up. A pressure diaphragm stays caught at its rim while the middle bows towards the lower pressure. Show what is on each side. A single pipe into a case tells only half the story.
3. Choose how to pass the change on. A rod can take the rise of a float straight to a pointer. A switch can simply change state when the float passes a stop. Show two states for that one. Only space a dial evenly when equal input steps really give equal angles.
4. Put the pointer just above the marks. Leave a little shaft visible behind it. Carry major marks farther in so that every fifth division stands out. Put the unit where the tail cannot sweep over it.

## A panel meter reading six volts

~~~js
import { words } from 'nock3d/letters'
const angle = v => 120 - 24*v
const hand = (name, length, width, y, z, v, color) => ({
  name, turn: [0,0,angle(v)], group: [
    { name: name+' bar', shape: 'box', size: [width,length,0.025], at: [0,y,z], color }
  ]
})
export default { title: 'Volts', light: 'studio', parts: [
  { name: 'Case', shape: 'cylinder', axis: 'z', radius: 1.18, height: 0.52, round: 0.09, color: '#244451' },
  { name: 'Face', shape: 'cylinder', axis: 'z', radius: 1.04, height: 0.05, at: [0,0,0.27], color: 'cream' },
  { name: 'Bezel', shape: 'torus', radius: 1.075, tube: 0.071, at: [0,0,0.26], material: 'brass' },
  ...Array.from({ length: 11 }, (_, i) => hand('Mark '+i, i%5 ? 0.13 : 0.22, 0.042, 0.86, 0.3, i, 'navy')),
  hand('Needle', 1, 0.055, 0.35, 0.34, 6, 'red'),
  { name: 'Cap', shape: 'cylinder', axis: 'z', radius: 0.11, height: 0.14, at: [0,0,0.34], material: 'brass' },
  ...['0','V','10'].map((s,i) => words(s, { high: 0.18, at: [(i-1)*0.58,-0.64,0.3], align: 'middle', color: 'navy' }))
] }
~~~

This is the display alone. Zero lies 120 degrees left of vertical. Each volt takes 24 degrees clockwise. At six the hand has passed vertical by 24 degrees. Try `yaw=0 pitch=0` and count back to the long middle mark.

## Five repairs

1. **The pointer orbits.** Put the turn on its parent at the spindle.
2. **The last value falls short.** Count intervals between marks.
3. **A reading has no meaning.** Add the unit and both limits.
4. **The probe measures air.** Lower the sensitive end into the sample.
5. **A range sensor sees the rim.** Check the whole beam opening down to the target.
