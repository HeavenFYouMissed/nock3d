# Clothing hung from the body

Pinch a coat at one shoulder and lift it. The first crease runs away from your fingers. Farther down the cloth still hangs almost straight. Find those changes of direction on a dressed figure. They tell you where the body is holding the cloth up and where it is free.

## Fit from the inside out

1. Keep a plain copy of the pose. Mark the neck, both shoulder tips, elbows and wrists on it. Allow room for the shirt inside the jacket. A wrist 60 mm across in an opening of 80 has 10 mm free on each side before the shirt goes in.
2. Build the chest and back together. Leave a real neck opening. Fit the collar round it and turn the front edges down onto the chest. Let one front overlap the other by a button width or two. Sew the buttons to one side and put the holes in the other.
3. Hang the sleeve from the shoulder. Run the outside over the bent elbow in a long curve. Gather the short side into two or three close ridges. Aim the cuff along the forearm. Look back up the opening for a glimpse of lining.
4. Carry a stripe across the same points that make the folds. If a panel uses `patch`, interpolate one more row on that surface and lift the stripe a hair. A belt wants its own path through the loops. Check it behind the waist as well as beside the buckle.

## A wool cap on a stand

~~~js
const ring = (name, y, radius, tube, color) => ({
  name, shape: 'torus', axis: 'y', radius, tube, at: [0,y,0], material: 'cloth', color
})
export default { title: 'First frost', light: 'studio', parts: [
  { name: 'Foot', shape: 'cylinder', radius: 0.84, height: 0.12, round: 0.04, material: 'wood', at: [0,0.06,0] },
  { name: 'Stem', shape: 'cylinder', radius: 0.13, height: 1.32, material: 'brass', at: [0,0.76,0] },
  { name: 'Block', shape: 'sphere', size: [1.8,1.94,1.8], at: [0,1.96,0], material: 'wood' },
  { name: 'Crown', shape: 'lathe', profile: [[0.93,1.84],[0.94,2.27],[0.78,2.68],[0.42,2.96],[0,3.08],[0,2.99],[0.37,2.88],[0.7,2.61],[0.88,2.25],[0.87,1.84]], material: 'cloth', color: '#ab3028' },
  { name: 'Turn up', shape: 'pipe', radius: 1.02, innerRadius: 0.91, height: 0.42, round: 0.04, at: [0,2,0], material: 'cloth', color: '#cd4b32' },
  ring('Braid', 2.08, 1.015, 0.032, 'cream'),
  ring('Edge', 1.94, 1.015, 0.032, 'navy'),
  { name: 'Bobble', shape: 'sphere', radius: 0.26, at: [0,3.22,0], material: 'cloth', color: 'cream' }
] }
~~~

At 10 cm to the unit the folded band is 42 mm deep. Hide the block to check the return inside. On a head lower the front almost to the eyebrows and leave space for the nose in profile.

## Five repairs

1. **The hat floats.** Lower the band over the widest part of the head.
2. **The elbow shows through.** Move the outer curve past the joint.
3. **A hem looks sharp.** Roll it back inside with a narrow return.
4. **Checks bridge a hollow.** Sample the cloth again at the bottom of the fold.
5. **A scarf cuts the throat.** Wrap it round the outside of the collar.
