# Signs that leave the subject visible

Stand where the visitor has to choose a direction. Find the shape that identifies the destination. A ferry landing might need a clear view of the mooring post and water beyond. Keep that silhouette free from both letters and supports. Give the board the empty space beside it.

## Measure the approach

Take the distance from the eye to the sign at the first useful reading point. Start with capitals about three percent of that distance. At 6 m use 0.18 m. At 10 m try 0.30 m. These are dimensions in the scene. Scale both distance and letters together for a miniature. Check again in the intended final picture size. A legible close view can hide a failed approach.

Choose the shortest words that distinguish the place. Drop words every nearby sign would share. Make the number as tall as the name. If a second line is essential, give it its own baseline and leave clear space between the descenders above and capitals below.

## Fit the panel to the words

1. Import `words` and `widthOf` from `nock3d/letters`. Measure with the same `high`, `bold` and `font` you will draw. `font: 'nock'` gives broad bold letters with cut corners for signs. The width is the advance of the longest line. Add padding at both ends. Here 0.34 extra gives 0.17 each side before the border.
2. Set the baseline. The letters face positive z. `align: 'middle'` centres the line horizontally on the point. A baseline half a capital below centre puts a line of capitals near the middle vertically. Allow more room below for tails. The default alignment is left. `line` sets baseline spacing in capital heights and starts at 1.7.
3. Separate the surfaces. The enamel here is 0.11 deep so its face is at 0.055. The text centre is at 0.06. At the default thickness of 0.08 times capital height the backs enter the panel slightly and the fronts project beyond it.
4. Put the copy for the return journey in a second group turned 180 degrees. This carries both the offset and the letters round the post. A mirror would reverse the writing.

## One board for both approaches

~~~js
import { words, widthOf } from 'nock3d/letters'
const high = 0.18, text = 'Pier 6', width = widthOf(text, high, { bold: true })+0.34
export default { title: 'Ferry landing', light: 'studio', parts: [
  { name: 'Deck', shape: 'box', size: [2.65, 0.18, 1.2], at: [0, -0.09, 0], material: 'wood', wear: 0.14 },
  { name: 'Mooring', shape: 'cylinder', radius: 0.19, height: 0.51, at: [0.82, 0.25, 0.16], material: 'cast-iron' },
  { name: 'Lip', shape: 'cylinder', radius: 0.26, height: 0.09, at: [0.82, 0.52, 0.16], round: 0.025, material: 'paint:teal' },
  { name: 'Rope', shape: 'torus', axis: 'y', tube: 0.04, radius: 0.229, at: [0.82, 0.04, 0.16], repeat: { count: 3, step: [0, 0.078, 0] }, material: 'cloth', color: '#ba8553' },
  { name: 'Board', at: [-0.48, 1.12, -0.14], group: [
    { name: 'Posts', shape: 'box', size: [0.065, 1, 0.08], at: [0.39, -0.63, 0], mirror: 'x', material: 'brass' },
    { name: 'Border', shape: 'box', size: [width, 0.51, 0.09], round: 0.04, material: 'brass' },
    { name: 'Enamel', shape: 'box', size: [width-0.06, 0.45, 0.11], round: 0.025, material: 'paint:navy' },
    ...[0, 180].map(yaw => ({ name: 'Face '+yaw, turn: [0, yaw, 0], group: [
      words(text, { name: 'Text '+yaw, high, bold: true, align: 'middle', at: [0, -high/2, 0.06] })
    ] }))
  ] }
] }
~~~

## Check from the side

Move left and right about one walking pace. Near posts slide across distant objects in the picture. Shift the whole sign if the panel clips the destination from either approach. Keep the feet outside the walking strip. For a viewer destination, use the exact board name in `walk.goTo` and check that the arrival view also shows the thing promised. What nobody should climb (a car, a stand) goes by name into `walk.keepOff`.

Check the route in reverse. The panel that sat neatly to the left of the post now belongs on its right. Keep the same wording on both sides for a place name. A direction arrow needs a fresh check against the actual destination.

## Five repairs

1. **The last letter hits brass.** Measure again with the actual bold setting.
2. **Thin strokes flash.** Increase `thick` and keep the front face clear of the enamel.
3. **The reverse reads backwards.** Turn a fresh face group with its own text.
4. **A long line spills out.** Break it with `\n` and increase panel height. There is no automatic wrapping.
5. **A character fails to build.** Use the supported plain English letters, digits and signs. The helper reports missing characters and cannot substitute another alphabet.

## A screen with a film on it

Give a box `film: { file: 'film/tour.mp4', poster: 'film/tour.jpg', from: 0, near: 20 }` and its face to positive z shows that film, silent, round and round.

- `file`: `.mp4` (H.264) or `.webm`; `poster`: `.jpg`, `.png` or `.webp`. Both lie beside the model file or in a folder below it.
- The poster comes first. The film is fetched when somebody is within `near`, and plays only where it is seen.
- `render` and `film` show the exact frame of the moment. `from` is the film's second at second 0 of the model and may be below 0. A GLB carries the poster.
- Shape the box like the film (16 to 9) or it gets dark bands. Put a slim dark frame behind. Its light on the floor comes from a thin `glow` strip with a `lamp` under it.
- For a web page: 720p, a few MB.
