# Containers that could shut

Pick up a jar by its rim in your mind. Where does a fingertip go on the inside? How far does it travel before it meets the shoulder? A convincing jar has two profiles. They come close at the lip and often separate quite a way at the foot.

## Fit the opening first

1. Choose the largest thing that must pass the neck. For a biscuit 65 mm across try a clear mouth of 80 mm. A 4 mm wall puts the outer radius at 44. Use radii throughout the section. Put the axis at zero and keep the neck straight where the stopper sits.
2. Run up the outside from the base, across the rim and down the inside. Come back to the axis above the starting point. That last difference is the bottom thickness. Use a short bevel where the inside wall meets the bottom. Look straight down to see the smaller circle it leaves.
3. Fit the closure in section. A plug needs room inside. A cap needs room outside. Put the stop where two shoulders meet. For a hinged tin take the pin beyond the back edge and try lifting the front through 45 degrees. Check the little corner behind the pin too.
4. Put the load in last. Leave air above a liquid and carry its surface right out to the inside profile at that level. Tip the vessel slowly and keep that surface level in the room. A few loose biscuits can tip with the tin until they slide.

## Salt cellar with a loose lid

~~~js
const turned = (name, profile, color, material = 'ceramic') => ({
  name, shape: 'lathe', profile, color, material
})
export default { title: 'Sea salt', light: 'studio', parts: [
  turned('Jar', [[0,0],[0.86,0],[1,0.14],[1,1.12],[0.86,1.34],[0.86,1.46],
    [0.77,1.46],[0.77,1.31],[0.91,1.09],[0.91,0.21],[0.82,0.13],[0,0.13]], '#196671'),
  { name: 'Band', shape: 'pipe', radius: 1.008, innerRadius: 0.98, height: 0.08, at: [0,0.97,0], color: 'cream' },
  { name: 'Lid', at: [1.97,0,0], group: [
    turned('Plug', [[0,0],[0.73,0],[0.75,0.12],[0.93,0.12],[0.93,0.25],[0.73,0.32],[0,0.32]], '#b26532', 'wood'),
    { name: 'Grip', shape: 'sphere', size: [0.5,0.4,0.5], at: [0,0.45,0], material: 'brass' }
  ] }
] }
~~~

Move the lid to `[0,1.34,0]` to close it. The plug has 0.02 to spare all round. At 50 mm per unit that gives a millimetre on each side. Keep the grip in the moving group.

## Five repairs

1. **The mouth is sealed.** Follow the section down inside before returning to zero.
2. **The label stands away.** Wrap a thin band around the measured outside radius.
3. **A handle pulls loose.** Sink both ends into reinforced pads on the wall.
4. **A carton leaks daylight.** Extend one panel across the thickness of its neighbour.
5. **A bag looks cast.** Pinch the sides together at the seams and spread the bottom under the load.
