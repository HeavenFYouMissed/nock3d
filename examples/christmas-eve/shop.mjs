// Hollis Bakery from the inside, for the scenes played there (this one and the-bet): the room, the counter, the stool, the door
// and its bell, the lamps. x is right for whoever looks at the door, the door and the window are at z -2.66, y is up.
import { loaf, bun, ringBread } from '../christmas/bakery.mjs'
import { wreath } from '../christmas/houses.mjs'

export const teal = '#4f8078', deep = '#416e68', oak = '#c58a55', walnut = '#8a5638', brass = '#d2a24e', cream = '#efdfc0', night = '#1d3560'
export const TOP = 0.86 // the counter: low enough for a child of seven to look over

export const box = (name, size, at, color, extra = {}) => ({ name, shape: 'box', size, at, color, material: 'matte', ...extra })
export const rod = (name, radius, a, b, color = brass) => ({ name, shape: 'cylinder', radius, between: [a, b], color, material: 'satin' })
export const row = (count, step) => ({ repeat: { count, step } })

export const counter = { name: 'Counter', at: [-0.35, 0, 0], group: [
  box('Counter top', [3, 0.05, 0.46], [0, TOP - 0.025, 0], oak, { material: 'wood', round: 0.012 }),
  box('Counter body', [2.86, TOP - 0.05, 0.32], [0, (TOP - 0.05) / 2, 0.02], '#7a3f2c'),
  box('Counter panels', [0.6, 0.56, 0.02], [-1.05, 0.42, -0.15], '#93523a', row(4, [0.7, 0, 0])), box('Counter foot', [2.9, 0.09, 0.36], [0, 0.045, 0.02], walnut)
] }
export const stool = { name: 'Stool', at: [1.78, 0, 0], group: [
  { name: 'Stool seat', move: { type: 'spin', axis: 'y', speed: 0.22, delay: 36 }, at: [0, 0.52, 0], group: [{ name: 'Seat', shape: 'cylinder', radius: 0.19, height: 0.08, round: 0.025, color: '#a5342c', material: 'satin' }, box('Seat seam', [0.36, 0.006, 0.02], [0, 0.041, 0], cream), box('Seat seam 2', [0.02, 0.006, 0.36], [0, 0.041, 0], cream)] },
  rod('Stool post', 0.028, [0, 0.03, 0], [0, 0.49, 0], '#c7c2b8'), { name: 'Stool foot', shape: 'cylinder', radius: 0.17, radiusTop: 0.05, height: 0.05, at: [0, 0.025, 0], color: '#c7c2b8', material: 'satin' }
] }
// Hinge on the right; it goes in for who comes and out for who goes.
export const door = { name: 'Door', at: [1.35, 0, -2.6], group: [
  box('Leaf', [1, 2.1, 0.05], [-0.5, 1.055, 0], '#a53a2c', { round: 0.006 }), box('Door glass', [0.66, 0.86, 0.056], [-0.5, 1.5, 0], '#48699a', { material: 'satin' }), box('Door bar', [0.03, 0.86, 0.066], [-0.5, 1.5, 0], '#a53a2c'), box('Door bar 2', [0.66, 0.03, 0.066], [-0.5, 1.5, 0], '#a53a2c'),
  { name: 'Door handle', shape: 'cylinder', radius: 0.012, between: [[-0.95, 0.98, 0.075], [-0.82, 0.98, 0.075]], mirror: 'z', color: brass, material: 'metal' }
] }
const rings = start => [[20, 0, 0.14], [-36, 0.14, 0.22], [28, 0.36, 0.22], [-19, 0.58, 0.22], [7, 0.8, 0.3]].map(([angle, after, period]) => ({ type: 'pivot', axis: 'x', angle, period, delay: start + after }))
/** `start`: every second it rings at. */
export const bell = (...starts) => ({ name: 'Bell', at: [0.85, 2.52, -2.42], group: [{ name: 'Bell swing', ...(starts.length && { move: starts.flatMap(rings) }), group: [
  { name: 'Bell cup', shape: 'lathe', smooth: true, profile: [[0.012, 0], [0.045, -0.02], [0.055, -0.07], [0.085, -0.115], [0.078, -0.115], [0.04, -0.03]], color: brass, material: 'brass' }, { name: 'Clapper', shape: 'sphere', radius: 0.017, at: [0, -0.11, 0], color: brass, material: 'brass' }] }] })
export const lamp = (name, at) => ({ name, at, group: [
  { name: name + ' shade', shape: 'lathe', smooth: true, profile: [[0.03, 0.2], [0.05, 0.195], [0.09, 0.13], [0.255, 0.05], [0.258, 0.038], [0.246, 0.044], [0.08, 0.12]], color: '#2f6a5e', material: 'satin' },
  { name: name + ' bulb', shape: 'sphere', radius: 0.12, color: '#ffdcaa', material: 'glow' }, rod(name + ' cord', 0.007, [0, 0.19, 0], [0, 1, 0], '#2b211d')] })

export const bulbs = (name, a, b, count, sag) => Array.from({ length: count }, (_, i) => { const t = (i + 0.5) / count; return { name: `${name} ${i}`, shape: 'sphere', radius: 0.024, at: a.map((v, k) => v + (b[k] - v) * t - (k === 1 ? sag * Math.sin(Math.PI * ((t * 2) % 1)) : 0)), color: ['#ff5a48', '#ffc23d', '#58c878', '#5aa0ff'][i % 4], material: 'glow' } })
/** Shelves of bread along a wall: `at` their left end, `way` along it. */
export const shelves = (name, at, turn, long, heights, seed) => ({ name, at, turn: [0, turn, 0], group: heights.flatMap((y, s) => [
  box(`${name} board ${s}`, [long, 0.035, 0.32], [long / 2, y, 0], oak, { material: 'wood' }),
  ...Array.from({ length: Math.floor(long / 0.27) }, (_, i) => { const p = [0.16 + i * 0.27, y + 0.018, 0], n = i * 3 + s + seed; return (i + s) % 4 === 3 ? ringBread(`${name} ring ${s}${i}`, p, n) : (i + s) % 5 === 2 ? bun(`${name} bun ${s}${i}`, p, n, 0.08) : loaf(`${name} loaf ${s}${i}`, p, n, 0.28) })]) })
const Z = -2.66
export const floor = box('Floorboards', [5.84, 0.08, 0.2], [0, -0.041, -2.48], '#b07a4e', { material: 'wood', ...row(28, [0, 0, 0.204]) }) // not part of the backdrop: one walks on it
/** The room; `street`: a little of what is outside. */
export const shop = ({ street = true } = {}) => ({ name: 'Bakery', backdrop: true, group: [
  // The front, from inside: window on the left, door on the right.
  box('Front wall left', [0.5, 3, 0.12], [-2.75, 1.5, Z], teal), box('Front wall under', [2.6, 0.75, 0.12], [-1.2, 0.375, Z], '#a8674a'), box('Front wall over', [2.6, 0.75, 0.12], [-1.2, 2.625, Z], teal), box('Front wall middle', [0.23, 3, 0.12], [0.215, 1.5, Z], teal),
  box('Front wall right', [1.7, 3, 0.12], [2.23, 1.5, Z], teal), box('Front wall over door', [1.05, 0.84, 0.12], [0.855, 2.58, Z], teal),
  ...[-2.5, -1.2, 0.1].map((x, i) => box(`Window post ${i}`, [0.07, 1.5, 0.1], [x, 1.5, Z + 0.02], walnut)), ...[0.78, 1.5, 2.22].map((y, i) => box(`Window rail ${i}`, [2.66, 0.06, 0.12], [-1.2, y, Z + 0.02], walnut)), box('Window sill', [2.7, 0.05, 0.3], [-1.2, 0.76, Z + 0.16], oak),
  { name: 'Window glass', shape: 'box', size: [2.55, 1.42, 0.01], at: [-1.2, 1.5, Z], material: 'clear-glass' },
  ...[0.31, 1.39].map((x, i) => box('Door post ' + i, [0.08, 2.2, 0.17], [x, 1.1, Z + 0.02], walnut)), box('Door head', [1.16, 0.1, 0.18], [0.85, 2.17, Z + 0.02], walnut), rod('Bell arm', 0.008, [0.85, 2.52, Z], [0.85, 2.52, -2.4]),
  box('Left wall', [0.12, 3, 6], [-3, 1.5, 0.3], deep), box('Right wall', [0.12, 3, 6], [3, 1.5, 0.3], teal), box('Back wall', [6, 3, 0.12], [0, 1.5, 3.2], deep), box('Ceiling', [6.2, 0.08, 6], [0, 3.02, 0.3], '#c9b48e'),
  box('Right dado', [0.05, 0.95, 5.8], [2.93, 0.475, 0.3], '#a8674a'), box('Left dado', [0.05, 0.95, 5.8], [-2.93, 0.475, 0.3], '#a8674a'),
  shelves('Bread shelf', [2.76, 0, 1.75], 90, 3.2, [1.05, 1.5, 1.95], 4), shelves('Back shelf', [-2.2, 0, 3], 0, 4.4, [1.05, 1.5, 1.95], 9),
  ...bulbs('Coloured lights', [-2.5, 2.36, Z + 0.1], [0.2, 2.36, Z + 0.1], 14, 0.13), ...bulbs('Coloured lights by the shelf', [2.72, 2.32, -1.6], [2.72, 2.32, 2.2], 16, 0.12),
  wreath('Window wreath', [-1.85, 1.86, Z + 0.1], 0.2),
  ...[-2.1, -1.55, -0.8, -0.3].map((x, i) => i % 2 ? loaf(`Sill loaf ${i}`, [x, 0.785, Z + 0.17], i, 0.26) : ringBread(`Sill ring ${i}`, [x, 0.785, Z + 0.17], i)),
  ...(street ? [
  // The street: snow, a wall across, two lit windows and a lamp.
  box('Street snow', [14, 0.1, 6], [0, -0.06, -5.7], '#8fa9d6'), box('House across', [14, 6, 0.2], [0, 3, -8.4], night), box('Snow on the sill', [2.5, 0.07, 0.16], [-1.2, 0.8, Z - 0.13], '#e9f0fb'), box('Snowdrift', [2.4, 0.3, 0.7], [-1.5, 0.08, -3.4], '#a9c0e8', { round: 0.12 }),
  ...[[-2.6, 1.9], [0.2, 2.2], [-4.6, 2.1]].map(([x, y], i) => box(`Window across ${i}`, [0.55, 0.8, 0.05], [x, y, -8.27], '#ffb765', { material: 'glow' })),
  { name: 'Street lamp', shape: 'sphere', radius: 0.15, at: [-0.7, 2.5, -5.2], color: '#ffd08c', material: 'glow' }, rod('Lamp post', 0.035, [-0.7, 0, -5.2], [-0.7, 2.4, -5.2], '#16233c')
  ] : [])
] })
