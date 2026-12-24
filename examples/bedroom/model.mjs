// Late light. The marks are ankle centres. The long side of the bed faces +z.
import { person } from '../../helpers/people.mjs'
import { FURNITURE } from '../../helpers/rooms.mjs'

const Anna = person({
  name: 'Anna', role: 'woman', seed: 14, person: 1.7, tall: 1, at: [-3.22, 0, 1.44],
  hair: { style: 'bun', color: '#552c23' }, colors: { top: '#ad4935', legs: '#36394b', scarf: '#efbd66' },
  act: [
    { walk: [-1.92, 0, 1.44], for: 2.5 }, { wait: 0.38 }, { look: 'Tom' },
    { wait: 0.54 }, { walk: [-0.09, 0, 0], for: 3.85 }, { turn: -90, for: 1.85 },
    { sit: 'Bed', for: 2.3 }, { look: 'Tom' },
    { gesture: 'nod', when: 'Tom.open', for: 1.35 },
    { wait: 0.83 }, { stand: true, for: 2.15 }, { turn: -148, for: 1.12 }, { look: 'Window' }
  ]
})
const Tom = person({
  name: 'Tom', role: 'man', beard: 'short', seed: 5, person: 1.79, tall: 1, at: [0.655, 0, 0],
  top: 'jersey', colors: { top: '#366766', legs: '#655148' }, turn: -90, seated: 'Bed',
  act: [
    { look: [0.74, 0.74, 0.42] }, { look: 'Anna', when: 'Anna.sit' },
    { wait: 0.44 }, { gesture: 'open', for: 2.15 }, { gesture: 'nod', when: 'Anna.nod', for: 1.06 }
  ]
})
export const shots = [
  { name: 'At the door', seconds: 11.3, keys: [
    { at: 0, from: [-0.6, 1.48, 5.65], look: [-1.26, 0.95, 0.63], fov: 36 },
    { at: 4, from: [-0.49, 1.38, 5.36], look: [-0.69, 0.92, 0.55], fov: 35 },
    { at: 8.6, from: [-0.75, 1.23, 4.31], look: [0.08, 0.89, 0], fov: 32 },
    { at: 11.3, from: [-0.62, 1.14, 3.62], look: [0.19, 0.87, -0.09], fov: 31 }
  ] },
  { name: 'Before she goes', seconds: 11.7, keys: [
    { at: 0, from: [0.32, 1.28, 2.1], look: [0.25, 1.08, -0.23], fov: 27 },
    { at: 5, from: [0.21, 1.31, 2], look: [0.21, 1.11, -0.22], fov: 26 },
    { at: 6.5, from: [0.13, 1.32, 2.24], look: [0.2, 1.18, -0.19], fov: 27 },
    { at: 8.7, from: [0.21, 1.52, 2.49], look: [0.1, 1.33, -0.06], fov: 29 },
    { at: 11.7, from: [0.51, 1.54, 2.37], look: [0.02, 1.39, 0], fov: 27 }
  ] }
]

const box = (name, size, at, color, extra = {}) => ({ name, shape: 'box', size, at, color, material: 'matte', ...extra })
const wood = '#64382b', trim = '#ba8053', plaster = '#b87755'
const furniture = (name, thing, at, turn = 0, scale = 1) => ({
  name, at, turn: [0, turn, 0], scale,
  group: FURNITURE[thing]().map(p => ({ ...p, name: name + ' ' + p.name }))
})
const lamp = (name, x) => ({ name, at: [x, 0, -0.91], group: [
  box(name + ' drawer', [0.49, 0.22, 0.43], [0, 0.43, 0], wood, { round: 0.025 }),
  box(name + ' front', [0.43, 0.16, 0.025], [0, 0.43, 0.22], trim, { round: 0.012 }),
  ...[-1, 1].map((s, i) => box(name + ' legs ' + i, [0.045, 0.36, 0.045], [s * 0.2, 0.18, -0.16], wood, { repeat: { count: 2, step: [0, 0, 0.32] } })),
  { name: name + ' pull', shape: 'sphere', radius: 0.022, at: [0, 0.43, 0.246], material: 'metal', color: '#d7ab5c' },
  { name: name + ' base', shape: 'lathe', smooth: true, profile: [[0, 0], [0.081, 0], [0.085, 0.102], [0.043, 0.18], [0.025, 0.28]], at: [0, 0.54, 0], color: '#284c50', material: 'ceramic' },
  { name: name + ' silk', shape: 'cylinder', radiusTop: 0.105, radiusBottom: 0.18, height: 0.24, at: [0, 0.928, 0], color: '#ffb35c', material: 'glow', flicker: 0.3 }
] })
const window = { name: 'Window', at: [-3.03, 1.46, -0.12], group: [
  box('Twilight', [0.03, 1.55, 1.59], [0, 0, 0], '#8888ac', { material: 'glow' }),
  box('Crossbar', [0.09, 0.044, 1.64], [0.04, 0.11, 0], wood),
  box('Uprights', [0.09, 1.55, 0.05], [0.04, 0, -0.79], wood, { repeat: { count: 3, step: [0, 0, 0.79] } }),
  box('Sill', [0.26, 0.065, 1.73], [0.085, -0.78, 0], trim),
  ...[-1, 1].map((s, i) => ({ name: 'Drape ' + i, shape: 'cylinder', radius: 0.072, height: 2.3, at: [0.13, -0.25, s * 0.66],
    repeat: { count: 3, step: [0, 0, s * 0.092] }, color: '#7d3736', material: 'matte' }))
] }
export default {
  title: 'The last light', person: 1.75, light: 'night', view: { yaw: 4, pitch: 8, turn: 'still' },
  parts: [
    { name: 'Room', backdrop: true, group: [
      box('Hall', [1.55, 3, 0.08], [-3.795, 1.49, 0.84], '#553332'),
      box('Hall floor', [1, 0.08, 3.2], [-4.07, -0.044, 2.43], wood),
      box('Hall skirting', [1.55, 0.15, 0.05], [-3.795, 0.075, 0.898], wood),
      box('Plaster return', [0.1, 3, 3.8], [3.02, 1.49, 0.24], plaster),
      box('Floorboards', [6.7, 0.088, 0.247], [-0.22, -0.05, -1.61], '#945839', { material: 'wood', repeat: { count: 22, step: [0, 0, 0.247] } }),
      box('Wall', [6, 3, 0.12], [0, 1.48, -1.68], plaster),
      box('Wainscot', [6, 0.77, 0.07], [0, 0.38, -1.59], wood),
      box('Rail', [6, 0.052, 0.12], [0, 0.785, -1.56], trim),
      box('Panels', [0.048, 0.71, 0.032], [-2.84, 0.37, -1.55], trim, { repeat: { count: 16, step: [0.38, 0, 0] } }),
      box('Window wall', [0.12, 3, 2.6], [-3.11, 1.48, -0.37], plaster),
      box('Lintel', [0.16, 0.8, 1.1], [-3.08, 2.59, 1.46], wood),
      box('Door jamb', [0.18, 2.25, 0.09], [-3.08, 1.12, 0.923], wood),
      window, furniture('Cabinet', 'wardrobe', [2.36, 0, -1.19]),
      furniture('Library', 'bookcase', [-2.25, 0, -1.32]),
      furniture('Sail', 'picture', [-0.86, 1.47, -1.58], 0, 1.68),
      furniture('Carpet', 'rug', [0.08, -0.015, 1.14], 0, [1.8, 1, 1.6])
    ] },
    furniture('Bed', 'bed', [0.25, 0, -0.69], 90, [1, 0.84, 1]),
    { name: 'Lamp cord', shape: 'cylinder', radius: 0.008, height: 0.87, at: [0.24, 2.56, -0.08], color: wood },
    { name: 'Paper lantern', shape: 'sphere', radius: 0.178, at: [0.24, 2.06, -0.08], material: 'glow', color: '#fff1e0', lamp: { bright: 1.8 } },
    lamp('Reading lamp', -1.12), lamp('Night light', 1.61), Anna, Tom
  ]
}
