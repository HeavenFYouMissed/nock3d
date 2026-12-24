// A clearing in a pinewood, late in the day: a stream comes down between boulders, old pines close in on both sides, and
// the low sun is behind them.
//   node bin/nock3d.mjs render examples/pinewood/model.mjs --out out/pinewood --size 2400x1350 --view "stream from=-1.5,1.6,19 yaw=0 pitch=0 fov=52"
const STREAM = [[5, -27], [5, -25.6], [1.5, -19], [3.4, -11], [-1.2, -4], [1.1, 3], [-2.4, 10], [0.4, 18], [-2, 25.4], [-2, 27]]
/** How far a place is from the stream, and which side of it. */
const across = (x, z) => {
  let k = STREAM.findIndex(p => p[1] >= z); if (k < 1) k = k === 0 ? 1 : STREAM.length - 1
  const [a, b] = [STREAM[k - 1], STREAM[k]]; const t = (z - a[1]) / (b[1] - a[1])
  return x - (a[0] + (b[0] - a[0]) * t)
}

// Where trees stand is chosen, not spread: they keep off the water, crowd together away from it, and leave one gap to
// the light. A jittered row of places, and a rule for each.
const roll = (n => () => { n = (n * 16807) % 2147483647; return n / 2147483647 })(4711)
const pines = []; const saplings = []; const bushes = []
for (let z = -25; z <= 25; z += 3.1) for (let x = -31; x <= 31; x += 3.1) {
  const at = [x + (roll() - 0.5) * 2.4, z + (roll() - 0.5) * 2.4]; const off = Math.abs(across(...at))
  if (off < 4.2 || Math.abs(at[0]) > 31 || Math.abs(at[1]) > 25) continue
  if (at[0] < -3 && at[0] > -13 && at[1] < -6 && at[1] > -24 && roll() < 0.75) continue // where the sun comes in
  if (roll() < 0.2 + 0.4 * Math.max(0, 1 - (off - 4.2) / 6)) { if (roll() < 0.35) saplings.push(at); else if (roll() < 0.3) bushes.push(at); continue }
  pines.push(at)
}

const stand = (name, places, kit, make) => places.map(([x, z], i) => ({ name: `${name} ${i + 1}`, kit, ...make(i), at: [x, kit === 'pine' ? -0.3 : 0, z], turn: [0, Math.round(roll() * 360), 0] }))
const bank = (z, off, side) => { let k = STREAM.findIndex(p => p[1] >= z); if (k < 1) k = 1; const [a, b] = [STREAM[k - 1], STREAM[k]]; return [a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + side * off, z] }

export default {
  title: 'Pinewood',
  light: 'evening',
  view: { yaw: 8, pitch: 11 },
  board: { size: [64, 54], terrain: { look: 'woodland', seed: 12, height: 3.2, roughness: 0.32, contours: false,
    hills: [{ at: [-24, -8], height: 4.4, size: 13 }, { at: [25, -12], height: 5, size: 13 }, { at: [22, 17], height: 2.4, size: 11 }, { at: [-23, 18], height: 2.6, size: 11 }],
    rivers: [{ route: STREAM, width: 2.7, depth: 0.75 }] } },
  parts: [
    // Five shapes of pine for all of them: a wood costs little more than five trees.
    ...stand('pine', pines, 'pine', i => ({ seed: 1 + i % 5, height: 6.2 + roll() * 3.6 })),
    ...stand('young pine', saplings, 'pine', i => ({ seed: 6 + i % 2, form: 'fir', height: 1.2 + roll() * 1.8, color: '#4d7347' })),
    ...stand('bush', bushes, 'bush', i => ({ seed: 1 + i % 3, height: 0.7 + roll() * 0.5, color: '#46552c' })),
    // The rocks: one great one where the eye should go, its fellows by size down to gravel.
    { name: 'great boulder', kit: 'rock', seed: 7, height: 2.5, top: 'moss', at: [...bank(5, 3, 1)].toSpliced(1, 0, -0.15) },
    { name: 'its fellow', kit: 'rock', seed: 3, height: 1.35, top: 'moss', at: [...bank(7.6, 2.5, 1)].toSpliced(1, 0, -0.1), turn: [0, 70, 0] },
    { name: 'flat stone', kit: 'rock', form: 'slab', seed: 2, height: 0.62, top: 'moss', at: [...bank(9.4, 2.1, -1)].toSpliced(1, 0, -0.05), turn: [0, 25, 0] },
    { name: 'crag', kit: 'rock', form: 'cliff', seed: 2, height: 5.6, top: 'moss', at: [14.5, -0.6, -7], turn: [0, 24, 0] },
    ...[[-22, 1.5, -1, 5, 0.8], [-15, 1.7, 1, 1, 1.5], [-12.5, 1.9, -1, 9, 1.1], [-7, 1.6, 1, 4, 0.9], [-2.5, 1.5, -1, 2, 1.3], [-0.6, 1.9, -1, 6, 0.7], [1, 0.5, 1, 8, 0.55], [12.6, 1.7, 1, 5, 0.9], [14.2, 2.2, -1, 1, 1.2], [3.1, 0.2, -1, 9, 0.5]].map(([z, off, side, seed, height], i) => ({
      name: `boulder ${i + 1}`, kit: 'rock', seed, height, top: 'moss', at: [...bank(z, off, side)].toSpliced(1, 0, -0.16 * height), turn: [0, i * 77, 0] })),
    ...Array.from({ length: 26 }, (_, i) => ({ name: `gravel ${i + 1}`, kit: 'rock', form: 'stones', seed: 1 + i % 4, height: 0.2 + roll() * 0.2, at: [...bank(-24 + i * 1.9, 1.25 + roll() * 0.9, i % 2 ? 1 : -1)].toSpliced(1, 0, -0.03), turn: [0, i * 50, 0] })),
    ...Array.from({ length: 90 }, (_, i) => ({ name: `grass ${i + 1}`, kit: 'grass', seed: 1 + i % 4, height: 0.3 + roll() * 0.32, color: i % 3 ? '#7d8440' : '#9a8a4c', at: [...bank(-24 + (i * 0.545), 2.3 + roll() ** 2 * 4, i % 2 ? 1 : -1)].toSpliced(1, 0, 0), turn: [0, i * 40, 0] })),
    { name: 'dead pine', kit: 'bare-tree', form: 'dead', seed: 4, height: 5.2, at: [-6.6, 0, -9] }
  ]
}
