# Materials that belong together

First decide: worn and real, or clean and showroom. The two want opposite colours. Asked for nothing else, a new machine, car or engine is showroom; a field tool, a ruin or a landscape is worn.

## Clean and showroom

1. Pick one strong colour for the part that names the thing. Take what the person said, else what suits the thing and stands out from its metal. Vary it from model to model. Full colour, not greyed.
2. Pick one small accent far from it on the colour wheel, bright too. Put it right beside polished metal, on a rail, a lead or a cap: the metal mirrors it, so it counts twice.
3. Make stand, rubber, belts and gaps real black, `#141517`. Metal shines against black. A coloured stand competes.
4. Keep castings neutral silver-grey and smooth: `cast aluminium`, no tan, no `rough`, `wear: 0`. Brass on a few small fittings at most.

## Worn and natural

1. Pick a body colour and cover most of the area. Add a darker support and a paler cover of the same family, changing at real seams.
2. Break the family once: warm metal where the hand goes.
3. Age the parts separately. Try `wear` of 0 on a new seal, 0.06 on a lid, 0.22 at the bottom and 0.38 on a strap. The range ends at 1. The engine has no record of where hands actually rubbed. Make the grip a separate piece.
4. Give touched parts more wear than the rest: hatches, steps, skirts, bumpers. On a vehicle try 0.35 there and 0.1 on the body. Most edges keep their paint. The same wear on every part looks like a pattern.
5. Fresh bright metal comes by itself where paint is already gone or steel rusts. It is none of the bare metal at wear 0.1, about 10% at 0.3 and 16% at 0.6. The rest stays dull. Never draw silver lines along the edges for it.

## Pick by the mark you want

- `copper` reflects pink and darkens through brown to green patches. `brass` is yellower and goes green later. `bronze` with wear is browner. `gold` dulls without growing a crust. Use `finish: 'patina'` for strong deposits on metals that form them.
- `chrome` gives a sharp cool reflection and rusts late. `steel` with wear has a broader highlight and can rust. `cast-iron` starts dark and pitted and rusts early. Leave `color` off to keep the metal's own reflection.
- `aluminium` is bright and neutral, for tubes, rims, arms and plates. `finish: 'polished'` for a lip or a rim, `'brushed'` for a panel, `'cast'` for an engine case. Grey `satin` is paint: a frame in it never looks like metal.
- `glossy-plastic` mirrors the lamps on its colour: new mudguards, a tank, a toy. It wants broad curved faces. `new-rubber` is a black tyre as sold.
- `brick` gives red courses with pale mortar. `stone` gives larger grey blocks with dark joints. `tiles` gives red rows for a roof. `plaster` has a fine dry grain. Set figure `person` to the height of an adult in your units so the courses fit the building. A drawn joint adds no step to the outline.
- `cloth` has a dry weave and soft sheen. `leather` has uneven grain and a tighter shine. `skin` has fine relief and a warm sheen. `wet-ground` breaks light into irregular glossy patches. `clear-glass` shows mostly the rim and reflected light. It skips the usual finish changes.
- Give `wood` even `wear: 0` for oak grain. With wear or finish, `steel` and `metal` use the detailed steel surface. `paint:teal`, `satin`, `matte` and `plastic` with wear get chipped paint. Use `rubber` for dull flexible trim, `new-rubber` for tyres.

When you leave out `material`, the name and colour can choose a surface. A tree crown called Canopy came out transparent because the name suggested glass. Set the material explicitly when it matters. For a plain surface try `ceramic` for a glazed cup, `paper` for a chart or `tinted-glass` for a dark window. Use `water` for a reflective pool and `glow` for a lamp that lights its neighbours. On worn things start the darkest trim near `#41444b`. Tyres: `new-rubber` with no `color`.

## A field case

~~~js
const box = (name, size, y, color, wear=0.06) => ({
  name, shape: 'box', size, at: [0, y, 0], round: 0.055, color, material: 'satin', wear
})
export default { title: 'Field case', light: 'studio', parts: [
  box('Tray', [2, 0.68, 1], 0.39, '#657455'),
  box('Foot', [2.04, 0.14, 1.04], 0.07, '#43523f', 0.22),
  box('Seal', [1.98, 0.11, 0.98], 0.75, '#39463e', 0),
  box('Lid', [2.04, 0.21, 1.04], 0.88, '#879367'),
  { name: 'Straps', shape: 'box', size: [0.14, 0.94, 1.06], at: [0.65, 0.53, 0], round: 0.04, mirror: 'x', material: 'leather', wear: 0.38 },
  { name: 'Clasps', shape: 'box', size: [0.19, 0.24, 0.085], at: [0.65, 0.74, 0.54], mirror: 'x', round: 0.02, material: 'brass', wear: 0.23 },
  { name: 'Grip', shape: 'tube', radius: 0.046, path: [[-0.34, 0.96, 0], [-0.32, 1.13, 0], [0, 1.16, 0], [0.32, 1.13, 0], [0.34, 0.96, 0]], material: 'leather' },
  { name: 'Sockets', shape: 'cylinder', radius: 0.093, height: 0.07, at: [0.34, 1, 0], mirror: 'x', material: 'brass' }
] }
~~~

## Five repairs

1. **Everything looks lacquered.** Use `rough` for coarse relief, `satin` for a softer painted highlight. Save `polished` for a lip.
2. **Brush marks vanish.** Use `brushed` on metal. Give the light a broad curved face to cross.
3. **A carved stone has mortar.** Choose `smooth` for one slab. On wood this also suppresses board divisions.
4. **Rain reads as grey paint.** Try `wet` on the exposed surface. Keep a dry patch under shelter.
5. **Chips lead the eye.** Lower wear on broad faces first. At 0.06 the lid stays whole. At 0.16 small dark chips gather in loose clusters. At 0.3 patches of its top are gone to dark primer and dull steel with rust in them.
