# Nock3D on one page

~~~
N = node bin/nock3d.mjs
N check m.mjs   what is wrong or not used
N render m.mjs --out out/a   PNGs
N start   FIRST: the room, their wish
N next m.mjs "what I did"   their next wish
N guide film  or cutting, kits …
~~~

Write, check, render, open the PNGs, fix.

What the viewer's person calls "this" is in `<model>.selection.json`.

Your own page: `nock3d-guide/hut.md` (to 40 KB) is `guide hut`.

## Kits first
Somewhere to walk in: say `walk.person`, build to it (`nock3d/sizes`, `nock3d/ways`), then `nock3d walk --ruler`.
Something ready made: person, boat, ship, plane, tank, house, tree, pine, broadleaf, bare-tree, bush, grass, rock, cloud, storm, fog, puff. More: `guide kits`. A car that opens: `guide cars`. Three walking:
`{ kit: 'person', count: 3, move: { type: 'advance', path: [[0,0,0],[6,0,0]], period: 8 } }`

## The file
A `.mjs` that exports plain data. Front is +x, up +y, right +z. `at` is a part's middle, `turn` degrees [x,y,z]. `view`: yaw 0 looks from +z, 90 from +x; pitch looks down.

~~~js
export default {
  title: 'Clock', view: { yaw: 25 },
  parts: [
    { name: 'Case', shape: 'cylinder', axis: 'z', radius: 1, height: 0.3, material: 'wood', inside: 'cream',
      cut: [{ shape: 'cylinder', axis: 'z', radius: 0.85, height: 0.2, at: [0, 0, 0.15] }] },
    { name: 'Hours', shape: 'box', size: [0.04, 0.14, 0.02], at: [0, 0.72, 0.06], around: { count: 12, axis: 'z' }, color: 'navy' },
    { name: 'Hand', shape: 'box', size: [0.05, 1, 0.02], at: [0, 0, 0.09], color: 'red', move: { type: 'spin', axis: 'z', speed: -0.1 } },
    { name: 'Bolt', shape: 'bolt', axis: 'z', radius: 0.05, length: 0.1, at: [0, 0, 0.1], material: 'steel' }
  ]
}
~~~

## Shapes (y = its axis; `axis: 'x'` turns it)
- box, wedge, blade: size [x,y,z], box round
- cylinder: radius, height, radiusTop, round, arc
- cone: radius, height; sphere: radius or size, half
- torus (axis z): radius, tube, arc
- capsule: radius, length
- pipe: radius, innerRadius, height
- lathe: profile [[radius,y],…], smooth; open + shell for a wall
- tube: path [[x,y,z],…], radius, closed
- extrude (depth along z): outline [[x,y],…] or svg + size, depth, holes, bevel
- loft: sections [{x,width,height,y,round},…], smooth
- gear (axis z): radius, teeth, depth, holeRadius
- spring: radius, height, turns, tube
- arrow: path, radius; polyhedron: radius, faces
- blob: balls [[x,y,z,r],…]; patch: rows of points, shell
- weld: radius or path, width, height, ripples
- thread: radius, height, pitch
- mesh: data (`tools/glb-to-parts.mjs` packs a .glb); plant: from the kits
- bolt: radius, length, nut (thickness held), washer; at = under its head
- nut: radius, washer; at = its seat

## Placing
- `repeat: { count, step: [x,y,z] }`, `around: { count, axis }`, `mirror: 'x'`
- `between: [[…],[…]]` stretches cylinder, box, pipe, thread
- `group: [parts]` in its own space
- `move: { type: 'spin', axis, speed }`, also swing, slide, orbit, pivot

## Film
`export const shots = [{ name, seconds, keys: [{ at: 0, from: [x,y,z], look: 'Hand' }, …] }]`, then `nock3d film`.

## Cutting
`cut`, `join`, `intersect`: lists of shapes, placed from the part's own middle. No height: right through. `rim` rounds the edge; `inside` colours the cut. On a group it cuts all in it; `join: true` makes it one.

## Finish
- Real: copper, brass, gold, chrome, steel, cast-iron, brick, stone, tiles, plaster, cloth, leather, skin, wood.
- Plain: matte, satin, plastic, rubber, ceramic, glass, glow, `paint:<colour>`.
- Machines: `aluminium`, `cast aluminium`, `glossy-plastic`, `new-rubber`.
- `wear` 0 new to 1 worn out. `finish`: polished, brushed, satin, rough, patina, smooth, wet.
- `color`: a name or #rrggbb. `steps: 5` paints it dark to light (`guide painting`).

`{ material: 'steel', finish: 'brushed', wear: 0.4 }`

## Three mistakes
1. A cutter placed in scene coordinates, not from the part's middle.
2. Skipping `check`'s lines: `not used` is a wrong word, `CUT PROBLEM` a hole lost.
3. Stopping at `check`: it sees no picture.

## Drawing (advice)
1. The outline first: low and wide, or tall and thin. See it small.
2. Colour: worn or showroom? Worn, natural: 2 or 3 close tones, darker gaps, a small bright thing. Showroom: one strong colour; one small bright accent beside polished metal, which mirrors it; black stand, rubber, gaps; castings smooth silver-grey.
3. What moves in another thing sits INSIDE an opening with a thin even gap.
4. Parts that meet sink in a little: no gaps (`nock3d closed`), no faces at one height.
5. Detail where the eye goes; look behind too.
