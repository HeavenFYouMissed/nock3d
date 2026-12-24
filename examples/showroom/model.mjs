// A showroom to walk through: what can be made here, stage by stage. Metres; people are 1.75 m. One comes in at +z and looks to -z.
//   node bin/nock3d.mjs view examples/showroom/model.mjs --open      then Walk, Go; a click on a board takes you to its stage
import fs from 'node:fs'
import * as letters from '../../helpers/letters.mjs'
import { person, talk } from '../../helpers/people.mjs'
import { goInside } from '../../helpers/rooms.mjs'
import housing from '../cut/gear-housing.mjs'
import joint from '../cut/pipe-joint.mjs'
import { carCorner } from './cars.mjs'
import { drive, road } from './race/drive.mjs'
import { apart, foreign } from './race/tanks.mjs'

const PERSON = 1.75
const CREAM = '#f4ead6', AMBER = '#ffb347', PALE = '#c3c9cf', PLATE = '#3f464f', FLOOR = '#4d535b'
// Every sign is in Nock Display; what is under a quarter of a metre high has the lighter outlines (half a millimetre off at most).
const words = (text, look) => letters.words(text, { font: look.high < 0.25 ? 'nock-small' : 'nock', ...look }), widthOf = (text, high) => letters.widthOf(text, high, { font: 'nock' })
const box = (name, size, at, more = {}) => ({ name, shape: 'box', size, at, ...more })
const group = (name, at, list, more = {}) => ({ name, at, group: list.flat(9).filter(Boolean), ...more })

// ---- boards ------------------------------------------------------------------------------------------------------------------
/** A board on two legs, its face to +z. `title` 0.13 high is read from 4 m, the lines (0.07) from 2.5 m. A tab starts a second column. */
function board (name, { at, turn = 0, wide = 2, title, lines = [], high = 0.13, small = 0.07, foot = 0.85, accent = AMBER, rows = lines.length, more = [] }) {
  const tall = 0.2 + high + (rows ? 0.16 + rows * small * 1.75 : 0.08), top = foot + tall, left = -wide / 2 + 0.14
  const longest = Math.max(widthOf(title, high), ...lines.map(line => line.includes('\t') ? wide * 0.5 + widthOf(line.split('\t')[1], small) : widthOf(line, small)))
  if (longest > wide - 0.24) throw new Error(`${name}: ${longest.toFixed(2)} m of words on a board ${wide} m wide`)
  return group(name, at, [
    box(`${name} plate`, [wide, tall, 0.05], [0, foot + tall / 2, 0], { round: 0.02, color: PLATE, material: 'satin' }),
    box(`${name} edge`, [wide - 0.06, 0.025, 0.03], [0, top - 0.035, 0.026], { color: accent, material: 'satin' }),
    { name: `${name} legs`, shape: 'cylinder', radius: 0.022, height: foot + 0.1, at: [-wide / 2 + 0.2, foot / 2 + 0.05, -0.02], mirror: 'x', color: '#8b929a', material: 'steel' },
    box(`${name} feet`, [0.09, 0.03, 0.42], [-wide / 2 + 0.2, 0.015, 0], { mirror: 'x', color: '#8b929a', material: 'steel' }),
    words(title, { name: `${name} title`, high, at: [left, top - 0.13 - high, 0.026], color: CREAM }),
    lines.some(line => line.includes('\t')) && words(lines.map(line => line.split('\t')[1] || ' ').join('\n'), { name: `${name} numbers`, high: small, line: 1.75, at: [wide * 0.5 - wide / 2 + 0.14, top - 0.24 - high - small, 0.026], color: CREAM }),
    lines.length && words(lines.map(line => line.split('\t')[0]).join('\n'), { name: `${name} words`, high: small, line: 1.75, at: [left, top - 0.24 - high - small, 0.026], color: PALE }),
    ...more
  ], { turn: [0, turn, 0] })
}
/** A stage's mark on the floor: a lighter field with a thin line of light along its front. */
const field = (name, x, z, wide, deep, front = 'z') => [
  box(`${name} field`, [wide, 0.02, deep], [x, 0.01, z], { color: '#666d76', material: 'matte' }),
  front === 'z' ? box(`${name} line`, [wide, 0.012, 0.06], [x, 0.022, z + deep / 2 - 0.05], { color: AMBER, material: 'glow' }) : box(`${name} line`, [0.06, 0.012, deep], [x + (front === 'x' ? 1 : -1) * (wide / 2 - 0.05), 0.022, z], { color: AMBER, material: 'glow' })
]

// ---- the hall -----------------------------------------------------------------------------------------------------------------
const hall = [
  box('Hall floor', [40, 0.4, 52], [0, -0.2, -6], { color: FLOOR, material: 'matte' }),
  box('Aisle light', [0.05, 0.012, 3.6], [-2.6, 0.006, -9.6], { mirror: 'x', color: '#ffd9a0', material: 'glow' }),
  group('Welcome sign', [0, 0, 8.4], [
    box('Welcome posts', [0.3, 5.3, 0.3], [-5.6, 2.65, 0], { mirror: 'x', round: 0.02, color: PLATE, material: 'satin' }),
    box('Welcome beam', [11.5, 1.15, 0.3], [0, 5, 0], { round: 0.02, color: PLATE, material: 'satin' }),
    box('Welcome light', [10.9, 0.05, 0.12], [0, 4.4, 0.1], { color: '#ffe2b8', material: 'glow' }),
    words('THIS IS WHAT YOU CAN DO', { name: 'Welcome words', high: 0.5, at: [0, 4.78, 0.15], align: 'middle', color: CREAM, thick: 0.05 })
  ], { shadow: false })
]

// ---- the way in: a sign for each stage over the gate, pressed to go there; nothing stands before the hall ------------------------
const STAGES = {
  'To the materials': { title: 'Materials', line: '27, copper to brick', from: [-7, 0.6], look: [-12, 0.6] },
  'To the ask stage': { title: 'Ask for it', line: 'Point at it and say it', from: [-5.6, -9.4], look: [-14.5, -10.6] },
  'To the race': { title: 'The race', line: 'One tank, three tools', from: [0, -9.4], look: [0, -20] },
  'To the things': { title: 'Things', line: 'People, gears, a house', from: [4.3, 2.6], look: [9, 2.3] }
}
const entrance = group('Ways in', [0, 6.2, 8.4], Object.entries(STAGES).map(([name, { title, line }], n) => group(name, [(n - 1.5) * 2.88, 0, 0], [
  box(`${name} plate`, [2.76, 1, 0.12], [0, 0, 0], { round: 0.02, color: PLATE, material: 'satin' }),
  box(`${name} edge`, [2.68, 0.04, 0.03], [0, 0.45, 0.06], { color: AMBER, material: 'satin' }),
  words(title, { name: `${name} title`, high: 0.32, align: 'middle', at: [0, 0, 0.062], color: CREAM }),
  words(line, { name: `${name} words`, high: 0.16, align: 'middle', at: [0, -0.32, 0.062], color: PALE })
], { turn: [8, 0, 0] })), { shadow: false })
const back = (name, at, turn) => board(name, { at, turn, wide: 1.3, title: 'Entrance', high: 0.11, foot: 0.9, accent: '#8fd0ff' })
const wayBack = [back('Back from the materials', [-11.4, 0, 7.3], 60), back('Back from the things', [11.2, 0, 8.8], -128), back('Back from the ask stage', [-13.6, 0, -17], 80), back('Back from the race', [13.7, 0, -17.6], -60)]

// ---- 1. the materials ----------------------------------------------------------------------------------------------------------
const kettle = [
  { name: 'Kettle body', shape: 'lathe', smooth: true, profile: [[0, 0], [0.4, 0], [0.5, 0.08], [0.52, 0.24], [0.42, 0.46], [0.24, 0.58], [0.2, 0.6]], material: 'copper', wear: 0.3 },
  { name: 'Kettle lid', shape: 'lathe', smooth: true, profile: [[0.21, 0.59], [0.18, 0.65], [0.06, 0.69], [0, 0.69]], material: 'copper', wear: 0.2 },
  { name: 'Kettle knob', shape: 'sphere', radius: 0.055, at: [0, 0.74, 0], material: 'brass' },
  { name: 'Kettle spout', shape: 'tube', path: [[0.42, 0.2, 0], [0.62, 0.32, 0], [0.7, 0.52, 0], [0.82, 0.58, 0]], radius: 0.05, material: 'copper', wear: 0.3 },
  { name: 'Kettle handle', shape: 'tube', path: [[-0.3, 0.52, 0], [-0.28, 0.86, 0], [0, 1.02, 0], [0.28, 0.86, 0], [0.3, 0.52, 0]], radius: 0.032, material: 'cast-iron' }
]
const ball = look => name => ({ name, shape: 'sphere', radius: 0.34, at: [0, 0.34, 0], ...look })
const slab = look => name => ({ name, shape: 'box', size: [0.84, 0.68, 0.2], round: 0.01, at: [0, 0.34, 0], ...look })
const wheel = look => name => ({ name, shape: 'gear', axis: 'z', radius: 0.35, teeth: 16, depth: 0.16, holeRadius: 0.1, at: [0, 0.35, 0], ...look })
const SHELVES = [
  [['Copper', ball({ material: 'copper' })], ['Old copper', ball({ material: 'copper', wear: 0.92 })], ['Green copper', ball({ material: 'copper', finish: 'patina', wear: 0.5 })], ['Brass', ball({ material: 'brass' })], ['Bronze', ball({ material: 'bronze', wear: 0.35 })],
    ['Gold', ball({ material: 'gold' })], ['Chrome', ball({ material: 'chrome' })], ['Steel', ball({ material: 'steel', finish: 'polished' })], ['Brushed', ball({ material: 'steel', finish: 'brushed' })]],
  [['Kettle', name => ({ name, group: kettle, scale: 0.7, at: [-0.08, 0, 0] })], ['Cast iron', wheel({ material: 'cast-iron' })], ['Rust', wheel({ material: 'cast-iron', wear: 0.8 })], ['Worn steel', wheel({ material: 'steel', finish: 'brushed', wear: 0.4 })],
    ['Worn paint', name => ({ name, shape: 'cylinder', radius: 0.3, height: 0.68, round: 0.02, at: [0, 0.34, 0], material: 'paint:red', wear: 0.55 })],
    ['Oak wood', ball({ material: 'wood', wear: 0 })], ['Leather', ball({ material: 'leather', wear: 0.3 })], ['Cloth', ball({ material: 'cloth' })], ['Glass', ball({ material: 'clear-glass' })]],
  [['Brick', slab({ material: 'brick' })], ['Stone', slab({ material: 'stone', wear: 0.4 })], ['Roof tiles', name => ({ name, shape: 'box', size: [0.84, 0.06, 0.86], at: [0, 0.32, 0], turn: [46, 0, 0], material: 'tiles', wear: 0.3 })], ['Plaster', slab({ material: 'plaster', wear: 0.5 })], ['Old boards', slab({ material: 'wood', wear: 0.7 })],
    ['Marble', ball({ material: 'stone', finish: 'smooth' })], ['Skin', ball({ material: 'skin' })], ['Wet ground', name => ({ name, shape: 'box', size: [0.88, 0.1, 0.7], at: [0, 0.05, 0], material: 'wet-ground' })], ['Rubber', name => ({ name, shape: 'torus', radius: 0.24, tube: 0.1, at: [0, 0.34, 0], material: 'rubber', color: '#4a4e54' })]]
]
const WIDE = 1.14, LEVELS = [2.2, 1.24, 0.28], LONG = 9 * WIDE + 0.2
const shelf = group('Materials shelf', [-12, 0, 0.6], [
  box('Shelf back', [LONG, 3.4, 0.08], [0, 1.7, -0.5], { color: '#4a4f57', material: 'satin' }),
  box('Shelf ends', [0.08, 3.4, 1], [-LONG / 2, 1.7, -0.02], { mirror: 'x', color: '#4a4f57', material: 'satin' }),
  box('Shelf head', [LONG + 0.08, 0.75, 0.1], [0, 3.775, 0.42], { round: 0.02, color: PLATE, material: 'satin' }),
  words('MATERIALS', { name: 'Shelf title', high: 0.36, at: [-LONG / 2 + 0.25, 3.6, 0.47], color: CREAM }),
  words('say its name, how worn, how shiny', { name: 'Shelf words', high: 0.19, at: [LONG / 2 - 0.25, 3.62, 0.47], align: 'right', color: PALE }),
  LEVELS.map((y, n) => box(`Shelf board ${n + 1}`, [LONG - 0.08, 0.16, 0.92], [0, y - 0.08, 0], { round: 0.01, color: '#5a4535', material: 'wood' })),
  LEVELS.map((y, n) => box(`Shelf light ${n + 1}`, [LONG - 0.4, 0.025, 0.05], [0, y + 0.82, 0.38], { color: '#ffe2b8', material: 'glow' })),
  SHELVES.flatMap((row, n) => row.map(([name, make], k) => group(`${name} sample`, [(k - 4) * WIDE, LEVELS[n], 0], [make(name)]))),
  SHELVES.map((row, n) => row.map(([name], k) => words(name, { name: `Name ${name}`, high: 0.075, at: [(k - 4) * WIDE, LEVELS[n] - 0.115, 0.462], align: 'middle', color: CREAM, thick: 0.004 })))
], { turn: [0, 90, 0] })
const materials = [field('Materials', -11, 0.6, 4.4, 11.6, 'x'), shelf]

// ---- 2. things ---------------------------------------------------------------------------------------------------------------
const people = group('People stage', [9, 0.02, 5.2], [
  ...talk({ name: 'Skipper', person: PERSON, at: [-0.9, 0, -1.6], turn: -140, role: 'skipper' }, { name: 'Lena', role: 'woman' }, { gap: 1.05 }),
  person({ name: 'Baker', person: PERSON, at: [-0.4, 0, 0.7], turn: 180, role: 'baker' }),
  person({ name: 'Mia', person: PERSON, at: [-0.9, 0, 1.7], turn: 170, role: 'girl' })
])
const machine = group('Machine stage', [9, 0.02, -0.4], [
  box('Machine plinth', [2.4, 0.7, 1.4], [-1.5, 0.35, 0], { round: 0.03, color: PLATE, material: 'satin' }),
  box('Pipe plinth', [2.4, 0.7, 1.4], [1.5, 0.35, 0], { round: 0.03, color: PLATE, material: 'satin' }),
  group('Gearbox, cut open', [-1.45, 1.42, 0], structuredClone(housing.parts), { scale: 0.48 }),
  group('Pipe joint', [1.5, 1.28, 0], structuredClone(joint.parts), { scale: 0.5 }),
  box('Pipe rests', [0.12, 0.34, 0.5], [0.75, 0.86, 0], { repeat: { count: 2, step: [1.5, 0, 0] }, color: '#8b929a', material: 'steel' })
], { turn: [0, -90, 0] })
const sash = (name, x, y, z, turn = 0) => group(name, [x, y, z], [
  { name: `${name} frame`, shape: 'extrude', outline: [[-0.55, -0.65], [0.55, -0.65], [0.55, 0.65], [-0.55, 0.65]], holes: [[[-0.47, -0.57], [-0.47, 0.57], [0.47, 0.57], [0.47, -0.57]]], depth: 0.1, bevel: 0, color: '#efe8da', material: 'satin' },
  box(`${name} bars`, [0.035, 1.14, 0.05], [0, 0, 0], { color: '#efe8da', material: 'satin' }), box(`${name} bar`, [0.94, 0.035, 0.05], [0, 0.1, 0], { color: '#efe8da', material: 'satin' })
], turn ? { turn: [0, turn, 0] } : {})
const HOUSE = { x: 13, z: -8.6 }
const house = goInside(group('House', [HOUSE.x, 0, HOUSE.z], [
  { name: 'House body', shape: 'extrude', outline: [[-3, 0], [3, 0], [3, 5.2], [0, 7.5], [-3, 5.2]], depth: 5.6, bevel: 0, color: '#c9705a', material: 'brick' },
  box('Door', [0.95, 2.1, 0.1], [1.4, 1.05, 2.8], { color: '#2f5a4e', material: 'wood' }),
  sash('Front window', -1.2, 1.55, 2.82), sash('Upper window left', -1.2, 3.95, 2.82), sash('Upper window right', 1.2, 3.95, 2.82),
  // The roof: two slopes that meet, a chimney through the left one.
  { name: 'Roof', shape: 'box', size: [4.05, 0.12, 6.3], at: [-1.62, 6.37, 0], turn: [0, 0, 37.5], mirror: 'x', material: 'tiles', wear: 0.3 },
  { name: 'Ridge', shape: 'cylinder', axis: 'z', radius: 0.11, height: 6.3, at: [0, 7.62, 0], material: 'tiles' },
  box('Chimney', [0.6, 1.6, 0.6], [-1.7, 7.2, -1.4], { material: 'brick' }), { name: 'Chimney pots', shape: 'cylinder', radius: 0.11, height: 0.35, at: [-1.84, 8.15, -1.4], repeat: { count: 2, step: [0.28, 0, 0] }, color: '#b5674a', material: 'matte' },
  { name: 'Door light', shape: 'sphere', radius: 0.09, at: [2.25, 2.15, 2.92], color: '#ffc46a', material: 'glow' }
]), { person: PERSON, open: 'near', walls: '#b98f6c', warm: 0.12, windows: [{ x: -3, y: 4.05, z: -0.3, wide: 3.2, tall: 1.5 }] }) // the big one looks out over the tanks
;(function bricks (list) { for (const part of list) { delete part.going; if (part.group) bricks(part.group); else if (part.color === '#c9705a') part.material = 'brick' } })(house.group) // its walls come back as plain sheets
const things = [
  field('People', 9, 5.2, 6, 5, '-x'), people, board('People board', { at: [11.6, 0, 5.2], turn: -90, wide: 3.4, high: 0.3, small: 0.17, foot: 1.95, title: 'People', lines: ['Say who they are,', 'and what they do.'] }),
  field('Machine', 9, -0.4, 6, 5.6, '-x'), machine, board('Machine board', { at: [11.6, 0, -0.4], turn: -90, wide: 3.4, high: 0.3, small: 0.17, foot: 1.95, title: 'Machines', lines: ['Really cut open,', 'and still turning.'] }),
  field('House', HOUSE.x, HOUSE.z + 4.3, 7.4, 2.9), house, board('House board', { at: [7.4, 0, -6.2], turn: -20, wide: 2, title: 'A house', lines: ['Walk in. The door', 'opens for you.'] })
]

// ---- 3. ask for it --------------------------------------------------------------------------------------------------------------
// Past the barrel, along the hall's left edge, a screen: the car of the turntable going together. Second 17 of the film is on it when the flight
// (fly.mjs) is at second 21, so it begins 4 s before its own start (its last seconds).
const SCREEN = { at: [-14.5, 2.7, -11.5], wide: 6.4, high: 3.6 } // its picture faces +x
const screen = group('Cinema screen', SCREEN.at, [
  { ...box('Cinema picture', [SCREEN.wide, SCREEN.high, 0.04], [0, 0, 0.03], {}), film: { file: 'film/car-build-1080.mp4', poster: 'film/car-build-hd.jpg', from: -4, near: 23 }, lamp: { bright: 0 } },
  box('Cinema back', [SCREEN.wide + 0.14, SCREEN.high + 0.14, 0.1], [0, 0, -0.045], { round: 0.02, color: '#15181c', material: 'satin' }),
  box('Screen rim', [SCREEN.wide + 0.16, 0.022, 0.12], [0, SCREEN.high / 2 + 0.075, -0.03], { mirror: 'y', round: 0.008, color: '#c9ced4', material: 'chrome' }),
  box('Screen rim side', [0.022, SCREEN.high + 0.16, 0.12], [SCREEN.wide / 2 + 0.075, 0, -0.03], { mirror: 'x', round: 0.008, color: '#c9ced4', material: 'chrome' }),
  box('Screen posts', [0.12, SCREEN.at[1] - SCREEN.high / 2, 0.08], [SCREEN.wide / 2 - 0.5, -(SCREEN.at[1] + SCREEN.high / 2) / 2, -0.05], { mirror: 'x', color: '#8b929a', material: 'steel' }),
  box('Screen feet', [0.14, 0.03, 1.1], [SCREEN.wide / 2 - 0.5, 0.015 - SCREEN.at[1], -0.05], { mirror: 'x', color: '#8b929a', material: 'steel' }),
  // Its light on the floor comes from a thin line under it.
  { ...box('Screen light', [1.9, 0.03, 0.03], [-1.95, -SCREEN.high / 2 - 0.1, 0.02], { color: '#cddaf0', material: 'glow' }), repeat: { count: 3, step: [1.95, 0, 0] }, lamp: { beam: 130, aim: [0, -1, 1.3], reach: 7, bright: 0.17 } }
], { turn: [0, 90, 0], shadow: false })
const ask = [
  screen,
  field('Ask', -10, -9.4, 6.2, 5.4),
  group('Plain barrel', [-10.6, 0.02, -9.3], [
    { name: 'Barrel body', shape: 'lathe', smooth: true, profile: [[0, 0], [0.36, 0], [0.42, 0.2], [0.45, 0.5], [0.42, 0.8], [0.36, 1], [0, 1]], color: '#b9bec4', material: 'matte' },
    { name: 'Barrel hoops', shape: 'torus', axis: 'y', radius: 0.418, tube: 0.018, at: [0, 0.2, 0], repeat: { count: 2, step: [0, 0.6, 0] }, color: '#9aa1a8', material: 'matte' }
  ]),
  { name: 'Barrel ring', shape: 'torus', axis: 'y', radius: 0.8, tube: 0.02, at: [-10.6, 0.03, -9.3], color: AMBER, material: 'glow' },
  board('Ask board', { at: [-12.2, 0, -6.9], turn: 70, wide: 2.7, title: 'Ask for it', high: 0.2, small: 0.11, foot: 0.8, lines: ['On your computer: click the', 'barrel and type', '"make it copper".', 'Your agent does it here.'] })
]

// ---- 4. the race ----------------------------------------------------------------------------------------------------------------
const { runs, earlier } = JSON.parse(fs.readFileSync(new URL('./race/numbers.json', import.meta.url), 'utf8'))
const clock = seconds => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`
const COLOURS = { Blender: '#e8915a', Bob: '#7fb8e6', Nock3D: '#ffcf5c' }, PLACES = { Blender: -8.6, Bob: 0, Nock3D: 8.6 }
const TANKS = -19.5
// ours: a tank for each model that built one with it, one standing there at a time. A new one is one line here, and the first is the one that raced.
const BUILT_BY = {
  'Opus 5.6': './race/builds/opus-5.6.mjs',
  'Astra 6.3': './race/builds/astra-6.3.mjs'
}
const builds = await Promise.all(Object.entries(BUILT_BY).map(async ([model, file]) => ({ model, parts: (await import(file)).default.parts })))
/** The agent's own file. Only names change: each part its own, and no lamp or rail the walk check would take for a street's or a stair's. */
function named (parts, taken = new Map()) {
  return parts.map(part => {
    const plain = `Nock3D ${(part.name || part.shape || 'part').replace(/\blamp\b/gi, 'light').replace(/\brail\b/gi, 'bar')}`, n = (taken.get(plain) || 0) + 1
    taken.set(plain, n)
    return { ...part, name: n > 1 ? `${plain}, ${n}` : plain, ...(part.group ? { group: named(part.group, taken) } : {}) }
  })
}
// All of them drive, at one speed, each on its own piece of ground that goes by under it; the turrets look round a little.
const DRIVE = { speed: 1.4, turret: { angle: 7, period: 26 } }
function driving (name, spot, tank, still, ours = parts => parts) {
  const at = [PLACES[spot], 0.12, TANKS], turn = [0, -90, 0]
  if (!tank) return [group(`${name} tank`, at, ours(still), { turn })]
  return [group(`${name} tank`, at, ours(drive(name, tank, DRIVE)), { turn }), { ...road(`${name} ground`, tank.links, { ...DRIVE, track: tank.track }), at, turn }]
}
const tanks = ['Blender', 'Bob'].map(name => driving(name, name, foreign[name]))
// Each sign hangs over its own tank, over its hatches and antennas, turned down to whoever comes: nothing stands in front of a tank.
// Two thin posts behind the tank carry it.
const SIGN = { low: 4.75, high: 0.32, small: 0.27 }
function hung (name, x, wide, tall, accent, inside) {
  const y = SIGN.low + tall / 2
  return group(name, [x, 0, TANKS], [
    ...[-1, 1].flatMap(side => {
      const across = side * wide * 0.3, end = -across * Math.sin(faced(x)[1] * Math.PI / 180) - 0.12 // just behind the turned plate
      return [
        { name: `${name} ${side < 0 ? 'left' : 'right'} post`, shape: 'cylinder', radius: 0.045, height: y + 0.15, at: [across, y / 2 + 0.075, -5.4], color: '#8b929a', material: 'steel' },
        { name: `${name} ${side < 0 ? 'left' : 'right'} arm`, shape: 'cylinder', axis: 'z', radius: 0.035, height: end + 5.4, at: [across, y + 0.12, (end - 5.4) / 2], color: '#8b929a', material: 'steel' }
      ]
    }),
    group(`${name} plate`, [0, y, 0], [
      box(`${name} back`, [wide, tall, 0.06], [0, 0, 0], { round: 0.02, color: PLATE, material: 'satin' }),
      box(`${name} edge`, [wide - 0.08, 0.04, 0.03], [0, tall / 2 - 0.05, 0.03], { color: accent, material: 'satin' }),
      ...inside
    ], { turn: faced(x) })
  ])
}
const faced = x => [14, -x * 2, 0] // a little to the middle, so it reads from both sides of the tank
const own = runs.filter(({ name }) => name !== 'Nock3D').map(({ name, total }) => {
  const wide = widthOf(`Made with ${name}`, SIGN.high) + 0.5
  return hung(`${name} sign`, PLACES[name], wide, 1.1, COLOURS[name], [
    words(`Made with ${name}`, { name: `${name} sign title`, high: SIGN.high, align: 'middle', at: [0, 0.05, 0.03], color: CREAM }),
    words(clock(total), { name: `${name} sign time`, high: SIGN.small, align: 'middle', at: [0, -0.4, 0.03], color: COLOURS[name] })
  ])
})

// Ours has a button for each model. What changes with the tank stands in the place with it: its name, the lit button, and the race's time with the one that raced.
const OURS = { wide: widthOf('Made with Nock3D', SIGN.high) + 0.5, tall: 1.75 + (builds.length > 2 ? 0.52 : 0) }, BUTTON = { wide: 1.95, high: 0.42 }
const spot = n => [(n % 2 ? 1 : -1) * (BUTTON.wide / 2 + 0.08), OURS.tall / 2 - 1.42 - Math.floor(n / 2) * 0.52]
if (builds.length > 4) throw new Error('our sign has room for four buttons')
const ourSign = hung('Nock3D board', PLACES.Nock3D, OURS.wide, OURS.tall, COLOURS.Nock3D, [
  words('Made with Nock3D', { name: 'Nock3D board title', high: SIGN.high, align: 'middle', at: [0, OURS.tall / 2 - 0.5, 0.03], color: CREAM }),
  ...builds.map(({ model }, n) => group(`Show ${model}`, [...spot(n), 0.05], [
    box(`Button ${n + 1}`, [BUTTON.wide, BUTTON.high, 0.06], [0, 0, 0], { round: 0.03, color: '#4b5563', material: 'satin' }),
    words(model, { name: `Button ${n + 1} words`, high: 0.2, align: 'middle', at: [0, -0.1, 0.03], color: CREAM })
  ]))
])
const raced = runs.find(({ name }) => name === 'Nock3D')
const place = { name: 'Nock3D place', versions: builds.map(({ model, parts }, n) => ({
  name: model, button: `Show ${model}`, group: [
    ...driving(model, 'Nock3D', apart(model, parts), parts, named),
    group(`${model} sign`, [PLACES.Nock3D, SIGN.low + OURS.tall / 2, TANKS], [
      words(n === 0 ? `${model}   ${clock(raced.total)}` : model, { name: `${model} sign name`, high: SIGN.small, align: 'middle', at: [0, OURS.tall / 2 - 0.95, 0.03], color: COLOURS.Nock3D }),
      box(`${model} lit button`, [BUTTON.wide + 0.09, BUTTON.high + 0.09, 0.04], [...spot(n), 0.04], { round: 0.03, color: COLOURS.Nock3D, material: 'satin' })
    ], { turn: faced(PLACES.Nock3D) })
  ]
})) }
// The big board behind them: a bar for each, as long as its time; the bright end is time inside the tool.
const SCALE = 12.4 / Math.max(...runs.map(run => run.total)), ROW = 1.05, LOW = 4.6
// It hangs high enough to be read over the signs from where people arrive.
const score = group('Race score', [0, 5.1, -27.2], [
  box('Score wall', [21, 5.4, 0.3], [0, 6.7, 0], { round: 0.03, color: PLATE, material: 'satin' }),
  { name: 'Score posts', shape: 'cylinder', radius: 0.12, height: 9.4, at: [9.4, -0.4, -0.1], mirror: 'x', color: '#8b929a', material: 'steel' },
  words('Same tank, same agent, same brief, one run each', { name: 'Score title', high: 0.48, at: [-9.9, 8.4, 0.15], color: CREAM, thick: 0.03 }),
  [...runs].sort((a, b) => a.total - b.total).map(({ name, total, tools, agent }, n) => {
    const y = LOW + (2 - n) * ROW + 0.5, x = -5.6
    return [
      words(name, { name: `${name} score name`, high: 0.36, at: [-9.9, y - 0.18, 0.15], color: COLOURS[name], thick: 0.02 }),
      box(`${name} agent time`, [agent * SCALE, 0.5, 0.06], [x + agent * SCALE / 2, y, 0.17], { color: '#8b929b', material: 'satin' }),
      box(`${name} tool time`, [tools * SCALE, 0.5, 0.06], [x + (agent + tools / 2) * SCALE, y, 0.17], { color: COLOURS[name], material: 'satin' }),
      words(clock(total), { name: `${name} score time`, high: 0.36, at: [x + total * SCALE + 0.25, y - 0.18, 0.15], color: CREAM, thick: 0.02 })
    ]
  }),
  words('grey: the agent thinks and writes    bright: inside the tool', { name: 'Score key', high: 0.27, at: [-9.9, 4.25, 0.15], color: PALE, thick: 0.015 })
])
const race = [
  field('Race', 0, TANKS + 1.2, 28, 13.4), score, tanks, place, own, ourSign,
  board('Race board', { at: [13.4, 0, -14.4], turn: -66, wide: 3.2, title: 'How it was run', high: 0.2, small: 0.1, foot: 0.6, lines: ['One run each. Same agent:', 'Claude Opus 5.6. The same brief,', 'plus a page on each tool.', `Ours is the new version; the`, `old one took ${clock(earlier.total)}.`, 'All three stand here.'] })
]

export const walk = {
  person: PERSON, from: [0, 10], look: [0, 0], keepOff: ['Turntable', 'Rally car', 'Solvane, pulled apart'], not: ['Turntable', 'Rally car', 'Solvane, pulled apart', 'Blender tank', 'Bob tank', ...builds.map(({ model }) => `${model} tank`)],
  goTo: { ...Object.fromEntries(Object.entries(STAGES).map(([name, { from, look }]) => [name, { from, look }])), ...Object.fromEntries(wayBack.map(({ name }) => [name, { from: [0, 10], look: [0, 0] }])) }
}
/** The hall; `simple`: its Solvanes with a cabin of plain shapes, for a phone. */
export const hallWith = ({ simple = false } = {}) => ({ title: 'Showroom', person: PERSON, light: 'dark', view: { yaw: 24, pitch: 24, turn: 'still' }, parts: [hall, entrance, carCorner({ box, group, words, board, field, AMBER, CREAM, PLATE, simple }), wayBack, materials, things, ask, race].flat(9).filter(Boolean) })
export default hallWith()
