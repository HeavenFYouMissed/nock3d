# Paint it dark to light

A grey shape with perfect edges still looks like nothing. A painter brings it to life in a fixed order, and the order works for a rock, a tree trunk, a face or a tank. Go from dark to light. Each lighter colour covers less than the one before. The brightest is last and smallest. Then break the borders. This is for worn and natural things. A clean showroom machine gets plain full colours and no `steps`: `guide materials`.

Open `examples/painting/strip.jpg` before you read on: one rock at each of the five stages, from the model beside it.

## The five stages

The engine paints for you when a part has `steps`: colours from dark to light, laid on whatever faces the light. `share` says how much of the shape each one covers.

1. **Block in.** Cover the whole shape with its darkest colour and add no detail. Share 1. In the file: get the masses right, give every part one dark `color`, render it small. If you cannot tell what it is from this dark shape, repair the shape. Paint will not save it.
2. **Second dark.** Take a colour only a little lighter, about a tenth of the way to white. Share 0.6. It leaves the first dark in the cracks, underneath and on the side turned away. Now it has a light side and a shadow side.
3. **Shape it.** Go lighter again on less: share 0.35, then 0.17. Every step must land on the planes that turn further to the light. Two steps are enough for a small part, three for the one the eye goes to.
4. **Highlights.** The lightest colour goes last, share 0.05 or less, on edges and top planes only. If you notice the highlights before the thing, there are too many.
5. **Scrub.** Drag a dry brush over the borders between the steps, then over the highlights. That is where texture comes from. `scrub: 0` keeps clean borders, 0.5 is usual, 0.8 is weathered stone. `size` is the width of the brush: a sixth of the part to begin with, less for a finer grain.

~~~
steps: 5                                       five colours made from the part's own color
steps: ['#2b2a2e', '#4b4744', '#71695d']       your own, darkest first, 2 to 6
steps: { colors: [...], share: [1, 0.6, 0.35, 0.17, 0.05], scrub: 0.6, size: 0.24 }
~~~

`from: [1, 2, 0]` fixes where the light comes from. Left out, it is the lamp of the scene. The kits `rock`, `pine`, `broadleaf` and `bush` are already painted in this order. Give a rock `steps` to choose its colours.

## Choose the colours

Shadow is another colour, not the same one with black in it. Outdoors the shadow side leans to blue and the light side to yellow. Move the hue a little with each step: `#2b2a2e` is a cool dark, `#cfc3a8` a warm light, and neither is grey. Under a warm lamp keep the shadows cool. Under a cold sky do the reverse.

Keep the first and last apart but not at the ends. On painted things, near black and pure white leave nothing for a hole or a spark.

## Check it the way a painter squints

- Render once at `--size 240x160`. You should count three clear values: dark, middle, light. If two melt together, move the middle one.
- The largest value should cover more than half. Three equal parts look like camouflage.
- Find the sharpest edge and the strongest contrast. They belong at the same place, where you want the eye. Soften the others: less scrub, closer colours, fewer parts.
- Turn the model. Light that made sense from the front must still come from one side.

## Under one pine

~~~js
const STONE = { colors: ['#2b2a2e', '#4b4744', '#71695d', '#968b78', '#cfc3a8'], share: [1, 0.62, 0.36, 0.17, 0.05], scrub: 0.6, size: 0.24 }
const WOOD = { colors: ['#231b18', '#43322a', '#6d5341', '#9c7f63'], share: [1, 0.6, 0.28, 0.07], scrub: 0.7, size: 0.16 }
const rock = (name, seed, height, at, more) => ({ name, kit: 'rock', seed, height, at, steps: STONE, ...more })
export default {
  title: 'Under one pine', light: 'evening', view: { yaw: 16, pitch: 9 },
  board: { size: [12, 9], terrain: { look: 'woodland', seed: 3, height: 0.5, roughness: 0.3, contours: false } },
  parts: [
    rock('Great rock', 3, 1.7, [0.7, -0.2, 0.2], { turn: [0, 200, 0] }),
    rock('Fellow', 7, 0.8, [2.9, -0.12, 0.9], { turn: [0, 40, 0] }),
    rock('Stones', 2, 0.26, [1.5, -0.03, 2.3], { form: 'stones' }),
    { name: 'Log', shape: 'cylinder', axis: 'x', radius: 0.27, radiusTop: 0.2, height: 3.4, at: [-2.7, 0.12, 1.9], turn: [0, 24, 0], material: 'bark', steps: WOOD },
    { name: 'Pine', kit: 'pine', seed: 3, height: 6.4, at: [-1.9, 0, -1.7] },
    { name: 'Young fir', kit: 'pine', form: 'fir', seed: 6, height: 1.5, at: [3.9, 0, -1.4], color: '#4d7347' },
    ...[[-0.9, 1.2], [2.1, 1.7], [-3.7, 1.1], [3.7, 1.6], [0.2, 2.4]].map(([x, z], i) => ({ name: 'Tuft ' + (i + 1), kit: 'grass', seed: i + 1, height: 0.38, at: [x, 0, z], color: '#8a8444' }))
  ]
}
~~~

The rock has all five steps because the eye lands there. The log has four closer ones, and the pine behind has none of its own.

## Five repairs

1. **It looks like camouflage.** Bring the colours closer together and let the shares fall faster.
2. **It looks like plastic.** Raise `scrub`, make `size` smaller, use a dull material.
3. **It looks dirty.** The second dark is too close to the first. Give it more light, not more brown.
4. **It is flat although it is painted.** One face holds every step. Turn the model or break the shape.
5. **Everything shouts.** Take the highlights off all but one part.
