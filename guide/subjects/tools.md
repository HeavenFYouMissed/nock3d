# Tools that fit the work

Start with the mark the tool leaves. A chisel needs a straight edge across the end of its bevel. A punch leaves a little circle. Put that edge or circle down on the work first. Follow the steel back until there is room for fingers. Now try the same tool halfway through its stroke.

## From edge to hand

1. Give a hammer a striking face square across the direction of impact. Sight down that line at a nail. Check that the handle clears the work when the face lands flat. Round the outside corners of the head much more than the edge of the face.
2. Find out how the two materials meet. Let a file taper into a narrow tang and disappear into the end of a handle. Put a metal ferrule round the wood there. In a mallet take the handle right through an eye. Leave its end showing on top. Turn the tool upside down to check the entry.
3. Try a grip 32 mm across with 115 mm of clear length as a starting size. Flatten it a little so a hand can feel the direction of the head. For a close view put the thumb opposite the curled fingers. Keep the heel of the hand inside the swell at the end.
4. On scissors make each finger loop and its opposite blade a single group. Stack the groups along the rivet. Make the two flat inner faces meet and bevel the outer faces. As the scissors close the crossing of the edges travels away from the rivet. Put the end of the slit there.

## A joiner's mallet

~~~js
const wood = (name, size, at, round) => ({
  name, shape: 'box', size, at, round, material: 'wood'
})
export default { title: 'Bench mallet', light: 'studio', parts: [
  { ...wood('Head', [1.48,0.82,0.79], [0,2.81,0], 0.055),
    cut: [{ shape: 'box', size: [0.34,1,0.27], round: 0.025 }] },
  wood('Haft', [0.335,3.2,0.265], [0,1.65,0], 0.03),
  { name: 'Grip', shape: 'box', size: [0.38,1.22,0.32], round: 0.075, at: [0,0.73,0], material: 'leather', color: '#74402d' },
  wood('Heel', [0.43,0.16,0.37], [0,0.08,0], 0.045),
  { name: 'Wedge', shape: 'box', size: [0.24,0.11,0.033], at: [0,3.205,0], color: '#663322' },
  { name: 'Binding', shape: 'box', size: [0.39,0.05,0.33], round: 0.02, at: [0,1.26,0], material: 'brass', repeat: { count: 2, step: [0,-1.06,0] } }
] }
~~~

Each unit stands for 100 mm. For a used tool darken the leather where the fingers fall. Put the worst dents near one striking face and leave the protected underside of the head clean.

## Five repairs

1. **The tool has no bite.** Thin the bevel at the work.
2. **The handle sprouts from a face.** Cut its socket first.
3. **A wrench misses the nut.** Space the jaws across the flats.
4. **The blades part company.** Use one pin axis for both groups.
5. **A fist hides the joint.** Slide the grip back and expose the neck.
