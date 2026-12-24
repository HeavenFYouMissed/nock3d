# Towns in layers

Find a spot where someone arriving can see the way in and a landmark beyond it. In a harbour that might mean a row of posts close enough to count, a row of doors across the wharf and a tower over the roofs. Give each distance its own rhythm. A fine row in front helps the eye measure the much larger things behind.

## Draw the ground and the view together

Choose a person measure. Here 1.05 units means 1.75 metres. A 3 unit frontage is 5 m wide. A door 1.31 tall is about 2.18 m. Judge these at the nearest row. A distant house of the same kind should retain those dimensions. Perspective already makes it smaller.

Lay out the wharf and the higher ground. Mark the first and last steps of any route between them. This example is a solid miniature for an outside view. For a walkable street, reserve a strip for the stair and landings before filling the lots. Use `stairs` and `walkway` from `nock3d/ways` with matching end points and one common `person`.

Look from the approach. Raise the second street until a useful band of wall shows above the first ridge. Here the difference is 1.43. Move the landmark sideways if a chimney breaks its face. Check again from the far side. A solid retaining wall needs an edge and some indication of how it holds the weight.

## Build a bay and multiply it

Test the space between two roofs first. A 2.94 roof on a pitch of 3 leaves 0.06. Keep the wider gap between walls below. Give the row a continuous line at sill or lintel height. Change one thing across the entire next street, such as wall colour. Break the regular skyline once with a tower.

~~~js
const box = (name, size, at, color) => ({ name, shape: 'box', size, at, color })
const row = (name, y, z, color) => ({
  name, at: [-6, y, z], repeat: { count: 5, step: [3, 0, 0] }, group: [
    box(name+' house', [2.76, 3, 3], [0, 1.5, 0], color),
    { ...box(name+' roof', [2.94, 0.22, 1.88], [0, 3.41, 0.78], '#944737'), turn: [30, 0, 0], mirror: 'z' },
    { ...box(name+' bays', [0.56, 0.91, 3.05], [0.77, 2.04, 0], '#425460'), mirror: 'x' },
    box(name+' band', [2.8, 0.09, 3.12], [0, 1.41, 0], '#f7e4bc'),
    box(name+' door', [0.69, 1.31, 3.06], [0, 0.655, 0], '#47726a'),
    { name: name+' gable', shape: 'extrude', outline: [[-1.5, 0], [1.5, 0], [0, 0.86]], depth: 2.75, turn: [0, 90, 0], at: [0, 2.97, 0], color },
    box(name+' chimney', [0.4, 1.28, 0.45], [-1.08, 3.68, -0.4], '#845346')
  ]
})
export default { title: 'High street', person: 1.05, light: 'studio', parts: [
  box('Wharf', [16, 0.65, 11], [0, -0.325, 0], '#958b7b'),
  box('Retaining wall', [16, 1.38, 5], [0, 0.69, -3], '#b09d80'),
  { ...box('Buttresses', [0.35, 1.49, 5.18], [-7.52, 0.74, -3], '#977f68'), repeat: { count: 6, step: [3, 0, 0] } },
  box('Coping', [16, 0.1, 5.1], [0, 1.38, -3], '#d8bf98'),
  row('Upper', 1.43, -3.45, '#ecc37d'), row('Lower', 0, 1.7, '#f3dec1'),
  { name: 'Medallion', shape: 'cylinder', axis: 'z', radius: 0.42, height: 3.2, at: [0, 5.8, -3.45], color: 'cream' },
  { name: 'Tower', shape: 'box', size: [1.54, 3.22, 3.14], at: [0, 4.72, -3.45], color: '#ce905f' },
  { name: 'Spire', shape: 'cone', radius: 1.02, height: 1.96, at: [0, 7.28, -3.45], color: '#39736c' },
  { ...box('Posts', [0.18, 0.68, 0.18], [-7.5, 0.34, 5.22], '#484958'), repeat: { count: 16, step: [1, 0, 0] } },
  { name: 'Limes', kit: 'tree', count: 5, area: [13, 1], at: [0, 0, 4.15], seed: 6 }
] }
~~~

## Keep the cost in the right street

Put the ground and near buildings early in `parts` so the viewer can show them first. Use one repeated group for a row. The front and back of each distant house share solid blocks for doors and windows. Replace that trick with real openings only where the camera or visitor can look in.

Count both written pieces and copies. Five houses each with two mirrored windows make ten windows. Repeating those houses on ten streets makes a hundred. A loop that writes each window separately also costs a hundred names and placements. Use `repeat` for straight rows and `around` for a harbour curve. See `guide limits` before raising a cap. Check the scene while turning at the busiest corner.

On the example, `check` reports 25 written parts and groups and 119 made. That second count includes copies. Make a note of both counts before adding a street. A sudden jump can reveal a row repeated inside another row by mistake.

## Five repairs

1. **The skyline is a comb.** Alter one block height and group chimneys by roof.
2. **The upper street disappears.** Raise its ground or open a gap below.
3. **A landmark is striped.** Put its whole face above the crossing roof.
4. **Trees hide every entrance.** Move the row half a bay and check the ends.
5. **Turning stutters.** Remove fittings from distant walls first. Combine regular runs and replace elaborate distant people with kits.
