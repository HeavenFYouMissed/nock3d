# Space with two measures

Give Earth the size of a 10 cm ball. A Moon on that scale comes out a little under 3 cm across. Hold it about 3 m from the centre of the ball. That long empty stretch is worth showing once. For a close look at the Moon, move the camera there and leave Earth where it was.

## Choose what the trip explains

1. For a size comparison put the centres in one plane across the view. Keep the eye far away and use a small `fov`. For a journey use centre distances and put a small mark at each stop. If the bodies have been enlarged to find them among the marks, say how much.
2. Start a circular orbit with a point on the positive x axis. Measure to the centre of the travelling body. Put a temporary ring at exactly that radius and look along its edge. After a quarter turn the centre must still lie on the ring. Tilt the parent with both the orbit and the mark in it.
3. Keep the planet's spin axis separate. Carry the globe around its own axis and leave the direction of that axis steady during one trip round the star in a simple seasons model. Test at opposite ends of the trip. The same pole should point towards the same distant star.
4. Put rings in the equatorial plane. Leave a strip of sky between the innermost edge and the globe. Let the globe cover the far arc. Check from below that the near arc takes its turn in front.

## A ringed world with one moon

~~~js
const band = (name, innerRadius, radius, color) => ({
  name, shape: 'pipe', innerRadius, radius, height: 0.035, color, material: 'matte'
})
export default { stage: false, shadow: false, title: 'Outer moon', light: 'dark', parts: [
  { name: 'System', turn: [0,0,-12], group: [
    { name: 'Planet', shape: 'sphere', radius: 1.25, color: '#cd8350', material: 'matte' },
    band('Inner', 1.55, 1.92, '#ba8665'),
    band('Bright', 1.94, 2.35, '#ffe2a3'),
    band('Outer', 2.45, 2.66, '#af927e'),
    { name: 'Track', shape: 'torus', axis: 'y', radius: 3.45, tube: 0.009, color: '#546b88' },
    { name: 'Moon', shape: 'sphere', radius: 0.24, color: '#bbced6', at: [0,0,3.45],
      move: { type: 'orbit', axis: 'y', center: [0,0,0], speed: 0.1 } }
  ] }
] }
~~~

This is an invented system. Here the moon starts a quarter turn round from positive x, on the near side. One circuit takes ten seconds on screen. For an elliptical orbit place the attracting body at a focus and let the traveller run faster at the near end. A uniform circular `orbit` will only do for the round case.

For phases place the eye on the observing world. Keep the lit half of the moon facing the sun. The visible share of that half changes through the month. Reserve the planet's shadow crossing the moon for an eclipse.

## Five repairs

1. **The moon clips a ring.** Add its radius to the clearance.
2. **The track wobbles.** Turn ring and orbit together.
3. **A planet grows on approach.** Keep comparisons across the frame.
4. **The pole nods every day.** Spin inside the tilted group.
5. **A phase looks painted on.** Check the light direction at four positions.
