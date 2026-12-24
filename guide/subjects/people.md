# People with something to do

Before choosing clothes, decide which foot takes the weight and what the person is attending to. A raised hand needs space in front of the chest. A listener needs a reason to face the speaker. Look at the space between their profiles. It should show who has the floor.

## Choose the distance first

For a crowd seen across water use `kit: 'person'`. A kit figure is one unit high before scaling. A row can share a colour, a direction and a journey. Let the far row show above the near one by putting it on the next step. Keep a few gaps so that the front arms read against the ground.

For the two faces nearest the camera use `person` or `talk` from `nock3d/people`. These return ordinary model data. The helper builds the hair, fingers, garment edges and shoes. `far: true` simplifies the body for less important figures. The simple version loses the articulated gesture and hand props. A close figure can cost more to draw than the entire pier behind it.

## Block the encounter

1. Put both sets of feet at floor height. Use `person: 1.75` in metres. The helper varies stature a little. For an exact scale comparison pass `tall: 1` as well. For a child, `age: 'child'` normally gives 0.68 of adult height and a relatively larger head.
2. Set the body's `turn` in degrees. Zero faces positive x. Positive 90 faces negative z. Aim the chest first and then use `look` as a small pair of yaw and pitch adjustments. Check the nose against the intended sight line from above.
3. Choose a pose whose outer contour tells the story. `talk` opens one arm. `folded` closes both. `hips` makes two triangles of air. `work` leans forward and brings the hands together. Try one of each pair in profile. If their hands line up, step the camera sideways.
4. Dress each role. The deckhand comes with rope. Here `hold: null` frees the speaking hand. For a load, try `hold: 'crate'` and leave the pose unspecified so both hands take it. Keep sleeves distinct from the background behind the wrists.
5. Set `seed` once the faces work. Otherwise changing a name can also change the face. Carry one common colour through the costumes and reserve a second one for the speaker.

## How a face is put together

`person` places every face by two rules of drawing. Seen from straight ahead:

1. **The mouth ends under the irises.** Straight up from a corner of the lips comes the inner edge of the iris on that side.
2. **The nose ends under the eyes.** Straight up from the outer edge of a nostril comes the inner corner of the eye on that side.

At rest there is as much white left as right of each iris: irises that lean to the nose make anybody cross-eyed. The upper lid lies over the top of the iris; white above it stares.

`look: 'left'`, `'right'`, `'up'` or `'down'` turns both eyes together, to the person's own left and right. `look: [yaw, pitch]` turns the head and the eyes go with it. `mood` is `'calm'`, `'smile'` or `'stern'`.

A face you build yourself keeps the same rules. Make each eye a ball in a hollow with lids of skin. Then render `--view "face target='…' yaw=… pitch=0 fov=8"` from straight in front and lay a ruler up from the mouth and from the nose.

## At the landing

~~~js
import { talk } from 'nock3d/people'
export default { title: 'First catch', person: 1.75, light: 'studio', parts: [
  { name: 'Planks', shape: 'box', size: [2.7, 0.14, 0.235], at: [0, -0.07, -0.625],
    repeat: { count: 6, step: [0, 0, 0.25] }, material: 'wood', finish: 'smooth', round: 0.012 },
  { name: 'Bearers', shape: 'box', size: [0.13, 0.12, 1.47], at: [1.08, -0.19, 0], mirror: 'x', material: 'wood' },
  ...talk(
    { name: 'Mate', person: 1.75, at: [-0.56, 0, 0], role: 'deckhand', hold: null, pose: 'talk', seed: 7, colors: { top: '#ad4830' } },
    { name: 'Captain', role: 'skipper', pose: 'folded', seed: 14 },
    { gap: 1.12 }
  )
] }
~~~

`talk` returns two groups. Spread them into `parts`. Its `gap` is in metres and is scaled from the first person's height setting. The second stands along the first person's heading and turns back. Here the centres land at −0.56 and +0.56.

## Check the reach

Look down on shoulders and hips separately. A person turning to accept a parcel may have both feet still facing the door while the shoulders have already swung towards the messenger. Shift the hips towards the planted foot. Follow a line up from the ankle through the loaded knee and compare it with the relaxed bend of the other leg. Keep the thickness of the thighs even when one points straight at the camera.

For two people handing something across, put the parcel down in space first. Reserve a different patch of its underside for each palm. Put the thumbs on the sides and let the fingers curl below. Work back from each wrist to the elbow. If the elbow has to straighten before the hand can reach, bring the feet closer. Check the far hand from behind the receiver.

To keep the same person through a sequence, carry height, build, hair and costume with the seed. Read the gesture with the face hidden, then check both eyes against the object of interest.

## Five repairs

1. **Everyone salutes.** Vary the shoulder outline with a quiet pose between gestures.
2. **The speaker addresses empty air.** Align the bodies before twisting heads.
3. **Hands disappear into a coat.** Change the pose or clear a prop inherited from the role.
4. **A seated person hovers.** Keep feet at floor level and fit the cushion under the seated hips.
5. **Distant faces slow the scene.** Keep the full helper at the conversation and replace the far crowd with a kit.
