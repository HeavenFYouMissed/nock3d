# Cells and bodies in section

Imagine sliding a sheet of glass through a grape. Near one end you get a small circle of skin with very little flesh. Farther in you may hit a seed. Move the sheet again and the seed vanishes. The same test works on a cell. Decide where the sheet goes before putting a nucleus in every circle.

## Choose the specimen

1. Name the cell. For a simple nucleated animal cell give the contents a thin outer membrane. For a green leaf cell allow a wall outside the membrane, a large central vacuole and chloroplasts in the surrounding cytoplasm. For a bacterium leave out the membrane bound nucleus. Keep one example in view at a time.
2. Pick a scale for the outside. Here a unit stands for 10 micrometres and the cell is 30 micrometres across. Thicken the boundaries for display. A real cell membrane only a few nanometres thick would disappear at this distance. Never take a measurement from that enlarged edge.
3. Put the large bodies in first. Leave cytoplasm between the nucleus and the outer membrane. Give each mitochondrion an outer limit of its own. To show the folds of its inner membrane take one out into a much larger view. Follow a fold back into the lining on both sides.
4. Pass a plane through the finished volumes. A sphere of radius 5 cut 3 from its centre gives a circle of radius 4. Keep its centre on the perpendicular from the sphere centre to the plane. Leave anything wholly behind the opaque cut face hidden.

## A teaching model of an animal cell

~~~js
const ball = (name, radius, at, color) => ({ name, shape: 'sphere', radius, at, color, inside: color })
export default { title: 'Through the nucleus', light: 'studio', parts: [
  { name: 'Cell', cut: [{ shape: 'box', size: [4,4,2], at: [0,0,1] }], group: [
    { ...ball('Membrane', 1.5, [0,0,0], '#247783'), cut: [{ shape: 'sphere', radius: 1.41 }] },
    { ...ball('Cytoplasm', 1.41, [0,0,0], '#91d6c9'), cut: [
      { shape: 'sphere', radius: 0.63, at: [-0.35,0.12,0] },
      ...[[0.75,0.58,0],[0.67,-0.52,0],[-0.47,-0.95,0]].map(at => ({ shape: 'sphere', size: [0.67,0.33,0.34], at }))
    ] },
    ball('Nucleus', 0.63, [-0.35,0.12,0], '#764490'),
    ...[[0.75,0.58,0],[0.67,-0.52,0],[-0.47,-0.95,0]].map((at,i) => ({
      name: 'Mitochondrion '+i, shape: 'sphere', size: [0.67,0.33,0.34], at, color: '#ee8834', inside: '#ee8834'
    }))
  ] }
] }
~~~

Only three mitochondria are picked out in orange. The far side keeps the complete curve of the membrane. For a body section use the same rule at every scale. Mark left and right on the body first and say whether you look from the head or the feet before labelling paired organs.

## Five repairs

1. **The nucleus floats outside.** Check its farthest point against the inner radius.
2. **A slice shows every organ.** Remove the ones the plane missed.
3. **Colours flicker.** Make room in the surrounding material for each inclusion.
4. **A vessel ends in a disc.** Carry its lumen through the section.
5. **Two sizes seem equal.** Give each enlargement its own scale bar.
