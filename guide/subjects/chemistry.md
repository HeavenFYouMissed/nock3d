# Chemistry at two scales

A flask of water and one water molecule need very different amounts of room on the page. First build a flask that could hold the sample. Give the molecules a second scene with its own unit of length. A few large balls floating among realistic bubbles invite a very odd reading of what is in the flask.

## Set out the atoms

1. Count each kind of atom in one molecule. Set the central one at the origin. Work out the directions of its neighbours before choosing the size of any sphere. For water put oxygen in the middle and the two hydrogen centres on equal arms about 104.5 degrees apart. Turn the group to see that angle square on.
2. For methane use four alternate corners of a cube. The other four corners are empty. From the centre each chosen corner is the same distance away and every pair of arms makes the same angle. Look along one arm. The other three should spread out like the hands of a clock at twelve, four and eight.
3. Run a cylinder between the centres of each bonded pair. Let the balls hide its ends. Choose sizes that leave some cylinder showing. The sticks tell which atoms are joined. Their diameters and the colours of the spheres are conventions for this model.
4. For a mixture make a key before making copies. Keep each species recognisable after turning it. In a picture of salt dissolved in water show separate sodium and chloride ions with their charges. For ordinary sodium chloride use equal numbers of the two. Leave space to show water around them.

## Methane seen round a corner

~~~js
const corners = [[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]]
const a = 35*Math.PI/180, c = Math.cos(a), s = Math.sin(a)
const turned = corners.map(([x,y,z]) => [x*c+z*s,y,z*c-x*s])
const centre = [0,0,0]
const atom = (name, at, radius, color) => ({
  name, at, shape: 'sphere', radius, material: 'satin', color
})
export default { stage: false, shadow: false, title: 'Methane', light: 'studio', parts: [
  { name: 'Molecule', group: [
    atom('Carbon', centre, 0.68, '#334055'),
    ...turned.flatMap((point,i) => [
      atom('Hydrogen '+i, point, 0.42, '#fff4da'),
      { name: 'Bond '+i, shape: 'cylinder', between: [centre,point], radius: 0.13, color: '#63999c' }
    ])
  ] }
] }
~~~

The dot product of any two corner vectors is −1. Each length is √3, so the cosine is −1/3 and the angle about 109.47 degrees.

## Back at the bench

Turn a glass wall with a thick foot and a thin neck. Hold the liquid level and curl its edge up slightly for water wetting clean glass. Read the bottom of that meniscus at eye height. To compare states of the same substance keep the particles alike. Show neighbours vibrating about ordered sites in a simple crystal, changing neighbours in a liquid and travelling much farther between encounters in a dilute gas.

## Five repairs

1. **Methane looks square.** Check the signs of all three coordinates.
2. **A bond misses.** Reuse the atom centres.
3. **The count changes on melting.** Move the existing particles.
4. **A liquid has two rims.** Remove the duplicate top surface.
5. **Glass hides everything.** Open a sector on the near side.
