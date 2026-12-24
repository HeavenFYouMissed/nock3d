# Shots a video model can follow

A deckhand has news for the captain. Put the camera just behind the captain's shoulder. Give the deckhand enough room to lift a hand between the two faces. We need to see who speaks, who listens and where they are. A whole view of the ship would make the hand too small.

## Compose in three depths

1. Bring the listener close on the left. Keep a slice of cap, ear and dark coat. Let the border cut the shoulder. Leave a gap between its outline and the speaker's nose. Look at the shape of that gap at the largest gesture.
2. Set the speaker a pace or two beyond. Turn the chest towards the captain and look back along the line between their eyes. Place the speaking face a little to the right of centre. Keep the warm red for that one coat and let the scarf make a dark edge beneath the chin.
3. Close the back with the deckhouse. Set a warm light away from the pale cap. Give the face a quiet field behind it. A rail across the waist helps with scale. A rail across the mouth spoils the shot. Keep the distant watch behind the captain at this angle. A second face peeping round his ear would spoil the silhouette.
4. Leave something fixed across the action. If the captain steps back or the speaker steps in, the round windows show how far. For a reverse view stay on the same side of the line between the two people so their looks still meet across the cut.

## Last boat out

~~~js
import { person } from 'nock3d/people'
const box = (name, size, at, color) => ({ name, shape: 'box', size, at, color })
const port = x => ({ name: 'Port '+x, at: [x,1.66,-2.36], group: [
  { name: 'Frame '+x, shape: 'torus', radius: 0.31, tube: 0.045, material: 'brass' },
  { name: 'Pane '+x, shape: 'cylinder', axis: 'z', radius: 0.3, height: 0.05, material: 'glow', color: '#ffbd64' },
  { ...box('Guard '+x, [0.62,0.027,0.03], [0,0,0.04], '#5c4433') }
] })
export default { title: 'Last boat out', person: 1.75, light: 'dark', view: { turn: 'still' }, parts: [
  box('Deck', [4.6,0.2,4.55], [0,-0.1,-0.325], '#475868'),
  { ...box('Uprights', [0.16,2.87,0.16], [2.22,1.435,1.87], '#243747'), mirror: 'x' },
  box('Beam', [4.6,0.17,0.16], [0,2.785,1.87], '#243747'),
  box('Deckhouse', [4.6,3.2,0.2], [0,1.6,-2.5], '#396675'),
  box('Skirt', [4.6,0.84,0.06], [0,0.42,-2.38], '#1e3445'),
  box('Trim', [4.6,0.055,0.08], [0,0.86,-2.38], '#dbad66'),
  port(-1.91), port(1.53),
  { ...box('Posts', [0.09,1,0.09], [1.92,0.5,-1.65], '#173848'), mirror: 'x' },
  box('Rail', [4.1,0.068,0.076], [0,1,-1.65], '#bd9256'),
  { name: 'Watch', kit: 'person', at: [-2.02,0,-2], scale: 1.63, color: '#304259' },
  person({ name: 'Captain', role: 'skipper', person: 1.75, tall: 1, at: [-0.45,0,1.56], turn: 64, seed: 14 }),
  person({ name: 'Mate', role: 'deckhand', hold: null, pose: 'talk', person: 1.75, tall: 1,
    at: [0.3,0,0], turn: -120, seed: 7, colors: { top: '#e64b28', hat: '#e5b971' } })
] }
~~~

~~~
--view "news from=0,1.58,3.05 yaw=0 pitch=4 fov=26"
~~~

## Keep the eye still

Use that line on the render command. Try a wide frame with `--size 1920x1080`. The eye stands 1.58 m up. It looks slightly down towards negative z. The nearest shoulder is about half as far from the eye as the speaker. A hand moved ten centimetres near the lens will cross roughly twice as much screen as the same gesture by the mate.

`from` holds the eye in place. Set the vertical angle with `fov`. Aim with a `target`, a part's name or a point, or else with `yaw` and `pitch`. To show more of the deckhouse without shrinking the mate, move closer and open the angle together. A camera that travels is written in the model file: `nock3d guide film`. For a moving pose use `times=0,0.5,1` in one view and compare the hand against the rail at each beat.

## Five repairs

1. **The listener fills the picture.** Slide the shoulder towards the frame edge.
2. **A lamp grows out of the cap.** Move it along the wall.
3. **The wrong person speaks.** Save the clearest face and hand for the line.
4. **The two looks miss.** Check them from above at eye level on each head.
5. **The crop jumps.** Keep the eye and lens fixed through the gesture.
