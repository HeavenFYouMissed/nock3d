# Rooms with space to use them

Start at the threshold. Picture carrying a tray to the chair, drawing the desk chair out and taking a book from the lowest shelf. Those actions claim more floor than the furniture does. Preserve the routes while arranging the room.

## Plan from the inside faces

1. Draw the clear floor. Subtract wall thickness, skirting, columns and the open door. Mark a strip about 0.9 m wide from the entrance into the room as a first trial. Keep a clear patch where someone can turn at its end. A rug can share that strip. A low table cannot.
2. Pick the action that needs daylight. Place a reading chair so light comes over one shoulder. Leave one side open for getting in. Put the bookcase beside the chair where the reader can stand squarely in front of it. Seen from the doorway, the chair back should leave the lower shelves visible.
3. Fit the largest pieces on plan before dressing the walls. The helper's `SPACE` table gives planning sizes in metres. An armchair takes about 0.8 by 0.85, a bookcase 0.95 by 0.32 and a desk arrangement 1 by 1.1. Allow extra depth to pull out the chair. Rotate those rectangles with the furniture, especially at 45 degrees where corners project far beyond a straight row.
4. Check in elevation. A usual seat at 0.45 leaves about 0.29 up to a 0.74 tabletop. Subtract the thickness of the top and apron when checking knees. Put a lamp beside the shoulder and keep its bottom edge out of the reader's view of the page.
5. Add one clue to recent use. The desk below already has a chair, books and paper. Look inside a furniture group before placing another object on top.

## A reading corner

~~~js
import { FURNITURE } from 'nock3d/rooms'
import { size } from 'nock3d/sizes'
const m = size(1.75)
const put = (thing, x, z, yaw=0) => ({
  name: thing, at: [x, 0, z], turn: [0, yaw, 0], group: FURNITURE[thing](m).map(p => ({ ...p, name: thing+' '+p.name }))
})
export default { title: 'Sunday papers', person: 1.75, light: 'studio', parts: [
  { name: 'Boards', shape: 'box', size: [3.6, 0.16, 3], at: [0, -0.08, 0], material: 'wood', wear: 0.08 },
  { name: 'Low wall', shape: 'box', size: [3.6, 0.68, 0.12], at: [0, 0.34, -1.44], material: 'plaster' },
  { name: 'Coping', shape: 'box', size: [3.62, 0.055, 0.18], at: [0, 0.7, -1.44], material: 'wood' },
  put('bookcase', -0.49, -1.18), put('armchair', -1.12, -0.18, 32),
  put('rug', 0.02, 0.88), put('desk', 0.91, -0.76),
  { name: 'Standard', shape: 'cylinder', radius: 0.025, height: 1.48, at: [-1.46, 0.74, -0.95], material: 'brass' },
  { name: 'Base', shape: 'cylinder', radius: 0.18, height: 0.055, at: [-1.46, 0.03, -0.95], material: 'brass' },
  { name: 'Shade', shape: 'cylinder', radius: 0.26, radiusTop: 0.16, height: 0.28, at: [-1.46, 1.47, -0.95], material: 'cloth', color: '#f6c67e' }
] }
~~~

`FURNITURE` functions return arrays of parts with the floor at zero and fronts toward positive z. Group each array and give its children distinct names for close views. Here a low wall leaves the arrangement visible from outside. To see what a visitor sees, try `--view "inside from=0,1.55,1.35 yaw=0 pitch=22 fov=65"`.

## When the house already exists

Use `goInside` from `nock3d/rooms` on a house group. The helper looks for a large box or extruded gable and local walls along x and z. Name the door. Thin glowing or glass parts help identify windows. Supply missed openings in local coordinates with `door: [x,z]` and `windows: [{x,y,z,wide,tall}]`. Give `rooms` in floor order, for instance `['shop','bedroom']`. Try `open: 'near'` for an entrance that responds to a visitor. Check the resulting stairs and every exit on foot.

The helper can build a furnished room without a clear approach from outside. When the scene is meant for walking, use `walk` with the model file and inspect the map from the visitor’s starting point.

## Five repairs

1. **The corner feels cramped.** Remove the piece across the route before shrinking any chairs.
2. **A seat faces the wall.** Turn the furniture group around its floor centre.
3. **The door hits a cabinet.** Reserve the full quarter circle swept by the leaf.
4. **The lamp grows out of the chair.** Compare their footprints from directly above.
5. **The room reads only from the ceiling.** Lower the eye and stagger tall backs to open a sight line.
