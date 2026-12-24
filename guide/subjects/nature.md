# Trees, rocks and ground

Trees and rocks are ready made, and every seed grows another one. Do not build a crown from balls or a pine from cones. Ask for the thing, then spend your time on where it stands, how big it is beside its neighbours and what the light does to it.

## Ask for it in one line

- `{ kit: 'pine', seed: 3 }` is 7 tall beside a person of 1. Branches hang in rings, needles sit in clumps, the lower stem is bare. `form: 'fir'` is full to the ground.
- `{ kit: 'broadleaf', seed: 2 }` forks into limbs with leaves in masses and sky between. `color: '#b5662a'` makes it autumn.
- `{ kit: 'bare-tree' }` is winter. `form: 'dead'` is grey and broken.
- `{ kit: 'bush' }`, `{ kit: 'grass' }` go at the foot of things.
- `{ kit: 'rock', seed: 7, top: 'moss' }`. `form` is `boulder`, `slab`, `cliff` or `stones`. `top` is `moss` or `snow`, and it lies on what faces the sky, however you turn the rock.
- All of them take `height`. Plants take `wind: [1, 0, 0.3]`, a slow sway. `top: 'snow'` loads the boughs of a pine.
- A wood is `{ kit: 'pine', count: 200, area: [80, 60], formation: 'scatter', seed: 4 }`. The trees share a few shapes, and far ones are drawn simply, so you can still walk in it.

The old `tree` kit, a stem with a round crown, is still there for a map or a toy. Bark, rock, `forest-floor` and `lying-snow` are materials too: `{ shape: 'cylinder', material: 'bark' }` is a log.

To hang things on a pine, take the places from its own boughs: `pineHangers({ seed: 3, form: 'fir', height: 3, count: 40 })` from `nock3d/nature` gives points under real twigs. `pineString` winds a cord of lamps round it and `pineTop` finds the tip. Give all three the same seed, form and height as the tree.

## Compose the ground first

1. Lay the land. A board with `terrain: { look: 'woodland' }` gives grass, needles and bare earth, with `hills` and `rivers`. Trees written at the top level stand on it by themselves; trees inside a `group` do not.
2. Set one great rock where the eye should rest. Put a second about half as high against it, then a slab, then stones. Falling sizes read as one broken mass. Equal sizes read as a row of potatoes.
3. Sink every rock by a tenth of its height. `at: [2, -0.15, 5]` is enough. Water or grass then cuts it with a clean line.
4. Crowd the trees, then open one gap. Keep them off the water and off the line from the camera to the great rock. Vary the height by half again: 6 to 9, with a few young ones of 1 to 3 at the edge.
5. Put bushes and grass only where two things meet: stem and soil, rock and water. The middle of a meadow stays quiet.

## Light it from behind

`light: 'evening'` is a low sun, a big sky and a little haze. Look towards the sun: leaves glow at their edges, stems go dark, and each row of trees is paler than the row before it. With the sun behind you a wood turns flat. Stand at eye level, `--view "in from=2,1.6,9 yaw=0 pitch=0"`, before you judge anything. A wood seen only from above is a carpet.

## A bank in the late sun

~~~js
const rock = (name, seed, height, x, z, more) => ({ name, kit: 'rock', seed, height, top: 'moss', at: [x, -0.1 * height, z], ...more })
const pine = (name, seed, height, x, z, more) => ({ name, kit: 'pine', seed, height, at: [x, 0, z], wind: [0.7, 0, 0.2], ...more })
export default {
  title: 'The bank', light: 'evening', view: { yaw: 14, pitch: 7 },
  board: { size: [26, 20], terrain: { look: 'woodland', seed: 5, height: 1.2, roughness: 0.3, contours: false,
    rivers: [{ route: [[-13, 6], [-4, 4.4], [4, 6], [13, 4]], width: 1.5, depth: 0.45 }] } },
  parts: [
    rock('Great rock', 7, 2.1, 1.6, 1.4), rock('Fellow', 3, 1.1, 4.1, 2.6, { turn: [0, 70, 0] }),
    rock('Slab', 2, 0.5, -1.2, 3, { form: 'slab' }), rock('Stones', 1, 0.3, 0.6, 4, { form: 'stones' }),
    pine('Old pine', 3, 8.6, -3.4, -1.4), pine('Second', 1, 7.4, -6.4, -3), pine('Third', 4, 8, 6.4, -2.6),
    pine('Fourth', 2, 6.6, 9.4, -4.6), pine('Fifth', 5, 7, -9.6, -5.4), pine('Young', 6, 2, 3.4, -1.6, { form: 'fir' }),
    { name: 'Dead pine', kit: 'bare-tree', form: 'dead', seed: 4, height: 4.6, at: [0.4, 0, -5.4] },
    { name: 'Bush', kit: 'bush', seed: 2, height: 0.9, at: [-4.6, 0, 1.2], color: '#6b6f2f' },
    ...[-6, -3.6, -2.4, 2.7, 5.6, 7.2].map((x, i) => ({ name: 'Tuft ' + (i + 1), kit: 'grass', seed: i + 1, height: 0.45, at: [x, 0, 2.7], color: '#8a8444' }))
  ]
}
~~~

`examples/pinewood` is this idea carried through: 200 pines, a stream, thirty rocks, late light.

## Five repairs

1. **It looks like a plantation.** Take trees out until there is a gap, then vary the heights.
2. **A rock floats.** Sink it, and let grass or stones hide the line.
3. **The wood is one green.** Go to eye level and face the light. Change `color` on the young trees only.
4. **Trunks show their feet on a slope.** Lower `at` by 0.2 there.
5. **It is slow.** Use one kit with `count` instead of many different seeds.
