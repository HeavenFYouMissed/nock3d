// The corridor behind a small theatre, long after the show. Two kinds of lamp: a bright, neutral one that holds steady and
// carries the picture, and a dimmer, warm one beside it that is never quite still. Each has its own cone, so the wall
// shows a scallop of light under every fitting and goes dark between them.
import { person } from 'nock3d/people'

const LONG = 8.4, HIGH = 2.7, BACK = -0.85, FRONT = 0.7
const box = (name, size, at, color, more = {}) => ({ name, shape: 'box', size, at, color, ...more })
const lathe = (name, profile, at, color, more = {}) => ({ name, shape: 'lathe', profile, at, color, ...more })
const wood = '#5b3626', cream = '#d8cdb6', green = '#36564a', brass = '#b48a45'

// ---- the lamps ---------------------------------------------------------------------------------------------------------
const STEADY = { color: '#fff1dc', lamp: { beam: 80, reach: 3.3, bright: 0.9 } }
const WARM = { color: '#ffc383', lamp: { beam: 68, reach: 2.9, bright: 0.45 } }
const sconce = (name, x, { color, lamp }, flicker = 0) => ({ name, at: [x, 2.12, BACK + 0.05], group: [
  { name: name + ' rose', shape: 'cylinder', radius: 0.065, height: 0.025, at: [0, 0.1, 0.012], turn: [90, 0, 0], color: brass, material: 'satin' },
  { name: name + ' arm', shape: 'tube', path: [[0, 0.1, 0.02], [0, 0.17, 0.07], [0, 0.18, 0.13], [0, 0.12, 0.16]], radius: 0.011, color: brass, material: 'satin' },
  lathe(name + ' shade', [[0.03, 0.12], [0.05, 0.1], [0.075, 0.03], [0.115, -0.03], [0.108, -0.03], [0.068, 0.03], [0.044, 0.092], [0.03, 0.11]], [0, 0, 0.16], '#28443b', { material: 'satin' }),
  { name: name + ' bulb', shape: 'sphere', radius: 0.05, at: [0, -0.01, 0.16], material: 'glow', color, lamp, flicker }
] })

// ---- the passage, cut open towards us ----------------------------------------------------------------------------------
const panels = Array.from({ length: 14 }, (_, i) => box('Panel ' + i, [0.46, 0.72, 0.022], [-3.9 + i * 0.6, 0.62, BACK + 0.022], '#3f6355', { round: 0.008 }))
const door = (name, x, sign) => ({ name, at: [x, 0, BACK + 0.02], group: [
  box(name + ' leaf', [0.84, 2.02, 0.05], [0, 1.01, 0.02], wood, { material: 'wood' }),
  ...[0.55, 1.45].map((y, i) => box(`${name} field ${i}`, [0.58, 0.66, 0.02], [0, y, 0.048], '#6b4230', { round: 0.008, material: 'wood' })),
  ...[-0.47, 0.47].map((dx, i) => box(`${name} jamb ${i}`, [0.1, 2.12, 0.1], [dx, 1.06, 0.03], '#46291d', { material: 'wood' })),
  box(name + ' lintel', [1.12, 0.12, 0.12], [0, 2.14, 0.035], '#46291d', { material: 'wood' }),
  { name: name + ' knob', shape: 'sphere', radius: 0.028, at: [-0.33, 1, 0.08], color: brass, material: 'satin' },
  box(name + ' plate', [0.2, 0.07, 0.008], [0, 1.72, 0.05], sign, { material: 'satin' })
] })
const passage = { name: 'Passage', group: [
  box('Floor', [LONG, 0.12, FRONT - BACK + 0.1], [0, -0.06, (FRONT + BACK) / 2], '#6a4c38', { material: 'wood' }),
  box('Runner', [LONG - 0.02, 0.012, 0.7], [0, 0.006, -0.04], '#7a2f31'),
  ...[-0.36, 0.28].map((z, i) => box('Runner edge ' + i, [LONG - 0.02, 0.014, 0.035], [0, 0.007, z], '#c39a55')),
  box('Wall', [LONG, HIGH, 0.12], [0, HIGH / 2, BACK - 0.06], cream),
  box('Dado', [LONG, 1.06, 0.02], [0, 0.53, BACK + 0.008], green), ...panels,
  box('Rail', [LONG, 0.05, 0.05], [0, 1.08, BACK + 0.022], wood, { material: 'wood' }),
  box('Skirting', [LONG, 0.14, 0.035], [0, 0.07, BACK + 0.022], wood, { material: 'wood' }),
  box('Cornice', [LONG, 0.09, 0.08], [0, HIGH - 0.045, BACK + 0.04], '#c3b79f')
] }
// What a theatre leaves standing about.
const bench = { name: 'Bench', at: [-0.05, 0, BACK + 0.28], group: [
  box('Bench seat', [1.15, 0.05, 0.34], [0, 0.45, 0], '#7a5135', { material: 'wood', round: 0.012 }),
  ...[-0.48, 0.48].map((x, i) => box('Bench end ' + i, [0.05, 0.43, 0.3], [x, 0.215, 0], '#6b4530', { material: 'wood' })),
  box('Hat box', [0.34, 0.22, 0.3], [-0.3, 0.585, 0], '#b9a06f', { round: 0.03 }), box('Hat box ribbon', [0.05, 0.225, 0.305], [-0.3, 0.585, 0], '#8c3b3f', { round: 0.03 })
] }
const poster = (name, x, ground, disc) => ({ name, at: [x, 1.62, BACK + 0.012], group: [
  box(name + ' frame', [0.5, 0.7, 0.02], [0, 0, 0], '#2e211a', { material: 'wood' }), box(name + ' sheet', [0.44, 0.64, 0.024], [0, 0, 0], ground),
  { name: name + ' moon', shape: 'cylinder', radius: 0.13, height: 0.006, at: [0.03, 0.1, 0.014], turn: [90, 0, 0], color: disc },
  box(name + ' line', [0.3, 0.03, 0.006], [0, -0.16, 0.014], disc), box(name + ' line 2', [0.2, 0.02, 0.006], [0, -0.22, 0.014], disc)
] })
const Emil = person({ name: 'Emil', role: 'man', age: 'old', person: 1.76, tall: 1, seed: 11, at: [-3.65, 0, -0.1], hat: 'flatcap',
  hair: { style: 'ring', color: '#d9d4ca' }, top: 'coat', colors: { top: '#5a6272', legs: '#5a5148', hat: '#4d4740' },
  act: [{ walk: [2.05, 0, -0.1], at: 0.3, for: 7.6 }] })

export const walk = { from: [-3.7, 0, 0.35], look: [3, 1.5, -0.4] }
export const shots = [{ name: 'After the show', seconds: 8, keys: [
  { from: [-3.4, 2.5, 7.2], look: [-1.1, 1.12, -0.5], fov: 34 }, { at: 8, from: [2.6, 2.3, 6.9], look: [0.75, 1.12, -0.5], fov: 34 }] }]
export default { title: 'After the show', person: 1.76, light: 'night', view: { yaw: 24, pitch: 14 }, parts: [
  passage, door('Wardrobe', -2.25, '#c9b27c'), door('Stage door', 2.2, '#c9b27c'), bench,
  poster('Poster left', -0.42, '#273a5c', '#e9d9a8'), poster('Poster right', 3.42, '#7c3230', '#ecd9b4'),
  sconce('Lamp 1', -3.35, STEADY), sconce('Lamp 2', -1.1, WARM, 0.4), sconce('Lamp 3', 1.05, STEADY), sconce('Lamp 4', 3.05, WARM, 'candle'), Emil] }
