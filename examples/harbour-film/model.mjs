// The harbour town as a miniature on somebody's desk, and one shot: from the desk down over the water, along the lit
// quay and round to the face of a fisherman. The town is examples/harbour; here are the desk, the study round it, the
// people, the ropes and the camera's way.
import harbour, { lib } from '../harbour/model.mjs'
import { flying } from '../harbour/birds.mjs'
import { person, spotOf } from '../../helpers/people.mjs'
const { r3, P, dusk, box, cyl, rod, glow, grp, Y0 } = lib

// ---- the desk: 1 m of it is 44 units of the town, so the town is half a metre wide ------------------------------------
const M = 44, TOP = -2.9 // where the town's plinth stands
const matte = { material: 'matte' }
const book = (w, d, h, y, turn, cloth) => grp([
  box([w, h * 0.12, d], [0, h * 0.06, 0], cloth, { round: 0.05 }), box([w, h * 0.12, d], [0, h * 0.94, 0], cloth, { round: 0.05 }),
  box([h * 0.14, h, d], [-w / 2 + h * 0.07, h / 2, 0], cloth, { round: 0.05 }), box([w * 0.95, h * 0.76, d * 0.95], [0.02 * w, h / 2, 0], '#cfc3aa', matte)
], { at: [0, y, 0], turn: [0, turn, 0] })
const pencil = (name, color, o) => grp([
  { shape: 'cylinder', axis: 'x', radius: 0.17, height: 7, at: [0, 0.17, 0], color, material: 'satin' }, { shape: 'cylinder', axis: 'x', radius: 0.17, height: 0.5, at: [-3.75, 0.17, 0], material: 'steel' }, { shape: 'cylinder', axis: 'x', radius: 0.16, height: 0.4, at: [-4.2, 0.17, 0], color: '#c98078', ...matte },
  { shape: 'cone', axis: 'x', radius: 0.17, height: 0.9, at: [3.95, 0.17, 0], color: '#d8b48a', ...matte }
], { name, ...o })
const elbow = [-20.5, TOP + 13.5, -13], head = [-14.5, TOP + 19, -10.5]
const desk = [
  grp([{ name: 'Desk top', shape: 'box', size: [1.5 * M, 1.4, 0.95 * M], at: [0, TOP - 0.7, 3], round: 0.25, material: 'wood', finish: 'satin', wear: 0.15, color: '#5a3a28' }], { name: 'Desk' }),
  grp([book(0.24 * M, 0.17 * M, 1.5, 0, 8, '#3f5a6e'), book(0.23 * M, 0.165 * M, 1.2, 1.5, -4, '#8a4a3c'), book(0.2 * M, 0.15 * M, 0.9, 2.7, 13, '#c0a060')], { name: 'Books', at: [23, TOP, -8] }),
  grp([{ shape: 'lathe', smooth: true, open: true, shell: 0.16, inside: '#e9e2d6', profile: [[1.5, 0], [1.75, 0.3], [1.8, 2], [1.8, 4.2]], material: 'ceramic', color: '#5f8a8c' }, cyl(1.7, 0.3, [0, 0.2, 0], '#5f8a8c', { material: 'ceramic' }), cyl(1.62, 0.04, [0, 3.5, 0], '#3a2418', { material: 'satin' }), { shape: 'torus', axis: 'z', radius: 1.05, tube: 0.24, arc: 200, at: [1.75, 2.2, 0], turn: [0, 0, -100], material: 'ceramic', color: '#5f8a8c' }], { name: 'Mug', at: [-25, TOP, 1] }),
  pencil('Pencil', '#c9963c', { at: [-20, TOP, 14], turn: [0, 28, 0] }), pencil('Red pencil', '#a8463a', { at: [-19, TOP, 16.2], turn: [0, 14, 0] }),
  // the desk lamp, whose light falls on the town
  grp([
    cyl(3.2, 0.7, [-24, TOP + 0.35, -14.5], '#34405a', { material: 'satin', round: 0.2 }), rod([-24, TOP + 0.6, -14.5], elbow, 0.26, '#b98f52', { material: 'metal' }), rod(elbow, head, 0.26, '#b98f52', { material: 'metal' }),
    { shape: 'sphere', radius: 0.55, at: elbow, color: '#34405a', material: 'satin' },
    grp([{ shape: 'lathe', smooth: true, open: true, shell: 0.12, inside: '#f0e2c4', profile: [[2.7, -2.6], [2.3, -1.3], [1.1, 0], [0.5, 0.4]], color: '#34405a', material: 'satin' }, glow({ shape: 'sphere', radius: 0.95, at: [0, -1.4, 0] }, '#ffd9a0')], { at: head, turn: [0, -20, 28] })
  ], { name: 'Desk lamp' })
]

// ---- the study: a dark wall with a window in three of its walls, evening outside, a bookshelf in the shadow ------------
const FLOOR = TOP - 0.75 * M, WALL = '#1b1f2a', FRAMES = '#12141c'
/** A colour `t` of the way through some. */
const along = (list, t) => { const at = Math.min(t * (list.length - 1), list.length - 1.001), n = Math.floor(at); return '#' + [1, 3, 5].map(k => { const [a, b] = [list[n], list[n + 1]].map(c => parseInt(c.slice(k, k + 2), 16)); return Math.round(a + (b - a) * (at - n)).toString(16).padStart(2, '0') }).join('') }
const EVENING = ['#5a3a2c', '#5a3830', '#43303e', '#2a2c4a', '#1a2344', '#121a38'], strips = 40
/** A window `w` wide and `h` high, seen from +z: the evening sky, roofs against it, a frame, a sill and curtains. */
const window_ = (w, h, o) => grp([
  Array.from({ length: strips }, (_, i) => box([w, h / strips * 1.6, 0.1], [0, h * (i + 0.5) / strips, -1.2 - i * 0.02], along(EVENING, i / (strips - 1)), { material: 'glow', wire: 'none' })),
  [[-0.42, 0.2, 9], [-0.22, 0.16, 13], [-0.03, 0.22, 7], [0.2, 0.18, 11], [0.4, 0.2, 8]].map(([x, wide, high]) => [box([w * wide, high, 0.1], [w * x, high / 2, -1], '#0c0f1a'), { shape: 'extrude', outline: [[-w * wide / 2, 0], [w * wide / 2, 0], [0, 5]], depth: 0.1, at: [w * x, high, -1], color: '#0c0f1a', ...matte }]),
  [-0.5, 0, 0.5].map(x => box([1.6, h, 1.6], [w * x, h / 2, 0], FRAMES)), [0, 0.6, 1].map(y => box([w + 1.6, 1.6, 1.6], [0, h * y, 0], FRAMES)), box([w + 8, 1.2, 5], [0, -1, 1.6], '#2a211e', { material: 'wood' }),
  [-1, 1].map(side => [0, 1, 2, 3, 4].map(i => cyl(1.5, h + 14, [side * (w / 2 + 1 + i * 2.1), h / 2, 2 + (i % 2) * 0.9], '#2a1c24'))), rod([-w / 2 - 13, h + 7, 2.6], [w / 2 + 13, h + 7, 2.6], 0.5, '#3a2f28', { material: 'satin' })
], o)
const SPINES = ['#2b3444', '#3a2526', '#2c3630', '#3d3426', '#262b3c', '#38302e']
const shelf = grp([
  [-22, 22].map(x => box([1.4, 100, 13], [x, 50, 0], '#201815', { material: 'wood' })), box([44, 100, 0.8], [0, 50, -6], '#14100f'), [0.8, 20, 39, 58, 77, 99].map(y => box([44, 1.4, 13], [0, y, 0], '#201815', { material: 'wood' })),
  [20, 39, 58, 77].map((y, row) => { let x = -20.5; return Array.from({ length: 14 }, (_, i) => { const w = 1.7 + (i * 7 + row * 5) % 4 * 0.55, h = 10.5 + (i * 5 + row * 3) % 5 * 1.1; x += w; return (i + row) % 9 === 7 ? null : box([w - 0.12, h, 8.5], [x - w / 2, y + 0.7 + h / 2, 0.5], SPINES[(i * 5 + row) % 6]) }) })
], { name: 'Bookshelf', at: [46, FLOOR, -40] })
const room = grp([
  box([170, 112, 1], [0, FLOOR + 56, -48], WALL, { name: 'Back wall' }), box([1, 112, 130], [-85, FLOOR + 56, 17], WALL, { name: 'Left wall' }), box([1, 112, 130], [85, FLOOR + 56, 17], WALL, { name: 'Right wall' }), box([170, 112, 1], [0, FLOOR + 56, 82], WALL, { name: 'Front wall' }),
  box([170, 1, 130], [0, FLOOR - 0.5, 17], '#1a1412', { name: 'Floor', material: 'wood' }), window_(46, 50, { name: 'Window', at: [-22, 1, -45] }), window_(56, 50, { name: 'Side window', at: [82, 1, 0], turn: [0, -90, 0] }), window_(56, 50, { name: 'Third window', at: [-82, 1, 20], turn: [0, 90, 0] }), shelf
], { name: 'Study', backdrop: true })

// ---- people ------------------------------------------------------------------------------------------------------------
const TALL = 0.34, COPING = Y0 + 0.035
const on = (r, th, y) => { const [x, z] = P(r, th); return [r3(x), y, r3(z)] }
const some = (name, role, r, th, facing, more) => person({ name, role, person: TALL, at: on(r, th, Y0 + 0.002), turn: facing - 90 - th, tint: c => dusk(c, 0.7), ...more })
/** Somebody walking to and fro along the quay street. */
const walker = (name, role, r, from, to) => {
  const start = on(r, from, Y0 + 0.002), n = Math.ceil(Math.abs(to - from) / 2)
  return some(name, role, r, from, 0, { walk: Array.from({ length: n + 1 }, (_, i) => on(r, from + (to - from) * i / n, Y0 + 0.002).map((v, k) => r3(v - start[k]))) })
}
// The town's own people near the camera's way give their places to these; those higher up stay.
const GONE = ['Fishwife', 'Netmaker', 'Deckhand', 'Waiter', 'Crane foreman', 'Quay idler', 'Neighbour']
const people = [
  some('Fishwife', 'fishwife', 9.16, -21.6, 80), some('Netmaker', 'farmer', 9.16, -20, -80, { pose: 'listen' }), some('Deckhand', 'deckhand', 9.72, -7.2, -60), some('Woman in red', 'woman', 9.7, -9, 80, { pose: 'listen' }),
  some('Waiter', 'baker', 9.4, -13.2, 70), some('Crane foreman', 'skipper', 10.05, 29, -20), some('Quay idler', 'boy', 9.36, 0.6, 40), some('Neighbour', 'man', 11.12, 4.6, 20, { at: on(11.12, 4.6, lib.Y1 + 0.03) }),
  walker('Sailor', 'postman', 8.95, 2.4, -4.4), walker('Harbour master', 'skipper', 9.15, 27, 19)
]
// Two at the middle cafe table, on its seats, deep in talk; she looks up once.
const TABLE = 4.55, seat = 0.13 / 9.24 * 180 / Math.PI, LOOKS_UP = 48.5
const cafe = [
  some('Cafe man', 'farmer', 9.24, TABLE - seat, 90, { pose: 'sit', hat: 'flatcap', beard: 'short', hold: 'mug', chat: true, look: [0, -4], seed: 5, skin: '#b57d5c' }),
  some('Cafe woman', 'woman', 9.24, TABLE + seat, -90, { pose: 'sit', chat: true, mood: 'smile', look: [0, -3], glance: { at: LOOKS_UP, to: [40, 12], hold: 1.7 }, seed: 8, skin: '#bd8463' })
]

// The fisherman stands on the coping, half turned from the water to whoever comes along the quay.
const TH = 15.4, place = on(8.6, TH, COPING), turn = -90 - TH + 38, size = TALL
const BITE = 16.1 // the second the fish pulls: the camera has come to rest
const fisherman = person({ name: 'Fisherman', role: 'fisherman', person: size, at: place, turn, hold: 'rod', look: [30, -3], tug: BITE, glance: [{ at: BITE + 0.3, to: [-16, -17], hold: 1.15 }, { at: 36.2, to: [38, 20], hold: 5 }], tall: 1, seed: 11, hair: { color: '#cfc6b8' }, colors: { top: '#d9a02c', hat: '#d9a02c', scarf: '#a8463a' }, scarf: true })
const tip = spotOf(fisherman, 'Fisherman rod tip')
/** The float goes under as he is pulled at, and comes up. */
const sink = (name, y, delay, period, group) => ({ name, move: { type: 'advance', path: [[0, 0, 0], [0, y, 0]], period, delay }, group })
const line = [
  { name: 'Line', shape: 'cylinder', link: ['Fisherman rod tip', 'Float'], radius: 0.0005, color: '#8d93a6', ...matte, wire: 'none' },
  sink('Float going under', -0.035, BITE, 0.2, [sink('Float coming up', 0.035, BITE + 0.35, 0.6, [{ name: 'Float', shape: 'sphere', radius: 0.015, at: [r3(tip[0]), 0.02, r3(tip[2])], color: '#d9503c', material: 'satin', move: { type: 'slide', axis: 'y', distance: 0.02, period: 2.4 } }])])
]
// A lantern on an iron crook beside him, a bucket with the catch, and the ropes, each with its turns round a bollard.
const IRON = '#39405c', post = on(8.66, TH - 1.7, 0)
const gear = [
  grp([{ shape: 'tube', path: [[0, 0, 0], [0, 0.4, 0], [0.012, 0.44, 0], [0.045, 0.455, 0], [0.075, 0.435, 0]], radius: 0.006, color: IRON, material: 'satin' }, cyl(0.035, 0.012, [0, 0.006, 0], IRON),
    grp([cyl(0.028, 0.01, [0, -0.1, 0], IRON), glow(cyl(0.02, 0.055, [0, -0.067, 0]), '#ffc46a'), { shape: 'capsule', radius: 0.0025, between: [[0.025, -0.1, 0], [0.025, -0.036, 0]], around: { count: 4, axis: 'y' }, color: IRON, ...matte }, { shape: 'cylinder', radiusBottom: 0.031, radiusTop: 0.01, height: 0.022, at: [0, -0.028, 0], color: IRON, ...matte }, { shape: 'torus', axis: 'z', radius: 0.012, tube: 0.0025, at: [0, -0.007, 0], color: IRON, ...matte }], { name: 'Lantern', at: [0.075, 0.435, 0] })
  ], { name: 'Lantern crook', at: [post[0], COPING, post[2]], turn: [0, 20, 0] }),
  grp([{ shape: 'cylinder', radiusBottom: 0.045, radiusTop: 0.056, height: 0.09, at: [0, 0.045, 0], material: 'steel' }, { shape: 'sphere', size: [0.022, 0.1, 0.034], at: [0.01, 0.09, 0.01], turn: [0, 0, 24], repeat: { count: 2, step: [-0.03, 0.005, -0.02] }, color: '#5f7486', ...matte }], { name: 'Bucket', at: on(9, 14.2, Y0 + 0.002) })
]
/** A rope from two turns round the quay bollard at `th`, over the edge and down to `end` on a boat. */
const mooring = (name, th, end, radius) => {
  const [x, y, z] = on(8.62, th, COPING + 0.05), way = Math.atan2(end[2] - z, end[0] - x), side = [Math.cos(way + Math.PI / 2) * 0.042, Math.sin(way + Math.PI / 2) * 0.042]
  const from = [x + side[0], y, z + side[1]], far = ([px, , pz]) => Math.hypot(px - lib.C[0], pz - lib.C[1]), line = t => from.map((v, k) => v + (end[k] - v) * t)
  let edge = 0; while (far(line(edge)) > 8.43) edge += 0.002 // where it leaves the quay
  const lip = t => { const [px, , pz] = line(t); return [px, COPING + radius + 0.004, pz] }, brink = lip(edge), down = t => brink.map((v, k) => v + (end[k] - v) * t - (k === 1 ? 0.22 * t * (1 - t) : 0))
  const path = [from, lip(edge * 0.6), brink, ...[0.12, 0.3, 0.55, 0.8, 1].map(down)].map(point => point.map(r3))
  return grp([{ shape: 'torus', axis: 'y', radius: 0.042, tube: radius, at: [x, y - radius * 0.9, z], repeat: { count: 2, step: [0, radius * 1.8, 0] }, color: '#b99d6c', ...matte }, { shape: 'tube', path, radius, color: '#b99d6c', ...matte }], { name })
}
const ropes = [mooring('Mooring rope', 17, [-0.35, 0.36, 3.35], 0.009), mooring('Small mooring rope', -3, [-2.35, 0.17, 2.07], 0.008)]
const LOOSE = [0.011, 0.009] // the town's own two, which only touch theirs
const town = harbour.parts.filter(part => !GONE.includes(part.name) && !(part.shape === 'tube' && LOOSE.includes(part.radius) && part.path?.length === 3))
const gulls = [
  flying('Gull over the mole', { center: [-9, 7], radius: 2.4, y: 4.4, around: 10, start: 20, span: 0.42 }), flying('Gull behind it', { center: [-8.4, 7.6], radius: 3, y: 5, around: 12, start: 330, flap: true, lean: 14, span: 0.42 }),
  flying('Gull by the fisherman', { center: [-0.6, 4], radius: 1.8, y: 1.7, around: 9, start: 100, span: 0.3 })
]

// ---- the shot ----------------------------------------------------------------------------------------------------------
const HIM = on(8.6, TH, 0.875)
export const shots = [{
  name: 'Desk to fisherman', seconds: 19.1, time: 0,
  words: {
    style: 'A real film, shot with one small camera. It begins as a model town on a desk in a dark study; as the camera goes in, the town turns into a real, full-size harbour with real people.',
    sound: 'A quiet room with a ticking clock; then small waves on stone, creaking ropes, far gulls, footsteps and low voices.'
  },
  keys: [
    { at: 0, from: [13, 10.5, 38], look: [0, 2.4, 0], fov: 38 },
    { at: 3.2, from: [-3, 8, 23], look: [-2.4, 1.2, 1], fov: 40 },
    { at: 5.6, from: [-11.2, 2.9, 7.8], look: [-5.6, 1, 1.6], fov: 46 },
    { at: 7.3, from: on(8.12, -29, 1.42), look: on(9.2, -11, 0.92), fov: 48 },
    { at: 8.7, from: on(8.1, -16.5, 1.04), look: on(9.25, 0, 0.92), fov: 48 },
    { at: 10, from: on(8.1, -3, 0.97), look: on(8.9, 13, 0.9), fov: 46 },
    { at: 11.3, from: on(7.85, 8, 0.96), look: HIM, fov: 42 },
    { at: 12.6, from: on(7.74, 14.6, 0.95), look: HIM, fov: 36 },
    { at: 13.8, from: on(8.02, 17.9, 0.94), look: on(8.55, 15.1, 0.875), fov: 31 },
    { at: 15.6, from: on(8.48, 20.3, 0.93), look: on(8.4, 14.2, 0.915), fov: 29 },
    { at: 19.1 }
  ]
}, {
  // Low over the water, past the rowing boats, up to the people on the lit quay.
  name: 'Over the water', seconds: 6, time: 24,
  keys: [
    { at: 0, from: [-3.5, 0.3, 6.2], look: [-2.7, 0.75, 1], fov: 38 },
    { at: 0.5 }, { at: 5.2, from: [-2.25, 0.98, 2.95], look: on(9.4, 1.8, 0.93), fov: 36 }, { at: 6 }
  ]
}, {
  // From behind the fisherman, back until the lighthouse he looks up at stands over the roofs.
  name: 'Out to the lighthouse', seconds: 6, time: 34.6,
  words: { acts: [{ at: 4.6, who: 'Lighthouse', does: 'sweeps its beam across the sky behind the roofs' }] },
  keys: [
    { at: 0, from: [-0.85, 0.9, 2.05], look: [0.3, 1.1, 1.3], fov: 48 },
    { at: 0.6 }, { at: 5.2, from: [-1.25, 0.72, 2.35], look: [1, 1.84, 0.95] }, { at: 6 }
  ]
}, {
  // Slowly along the cafe table; she looks up.
  name: 'At the cafe table', seconds: 5.6, time: 45.5,
  keys: [
    { at: 0, from: on(8.68, 0.4, 0.9), look: on(9.24, 4.3, 0.83), fov: 32 },
    { at: 0.4 }, { at: 5, from: on(8.68, 3.4, 0.88), look: on(9.24, 4.75, 0.835) }, { at: 5.6 }
  ]
}]
/** What a movie made from the shots should be, beside what is seen in them (nock3d film writes it into <film>.prompt.txt). */
export const words = {
  style: 'A real film of a small old harbour town in the evening, shot with one camera on location.',
  light: 'Blue dusk with the last orange low in the sky; warm street lamps, windows and lanterns light the town.',
  sound: 'Small waves on stone, creaking ropes, a far gull, footsteps, low voices. No music.',
  names: {
    Desk: 'a wooden desk', Books: 'a pile of old books', Mug: 'a green mug', 'Desk lamp': 'a brass desk lamp', 'Name plate': 'a brass plate with the words PORT LUMEN', 'Walnut plinth': 'the round walnut base of the model town', 'Brass band': false,
    'Back wall': false, 'Left wall': false, 'Right wall': false, 'Front wall': false, Window: 'a tall window with the evening sky', 'Side window': 'a tall window with the evening sky', 'Third window': 'a tall window with the evening sky', Bookshelf: 'a dark bookshelf',
    'Resin sea': 'the dark harbour water', 'Sea bed': false, 'Sea foam 2': false, 'Sea foam 5': false, 'Harbour light': 'a small harbour light', 'Lamp reflections': false, 'Stone quay': 'the stone quay', 'Quay coping': false, Mole: 'the stone harbour wall round the water', 'Mole parapet': false, 'Mole coping': false, 'Mole head': false, 'Lower wall': false, 'Middle wall': false, 'Upper wall': false, 'Middle parapet': false, 'Middle parapet 2': false, 'Upper parapet': false,
    'House 4': 'a cafe with big yellow windows and a red striped awning', 'Quay stairs': 'stone stairs up the hill', 'Middle stairs': false, 'Upper stairs': false, 'Quay lamps': 'iron street lamps', 'Coloured lights': 'strings of coloured bulbs', 'Middle lamps': false, 'Cafe tables': 'round cafe tables with small lights', 'Cafe seats': false,
    'Tyre fenders': 'black tyres hung on the quay wall', Bollards: 'iron bollards', 'Lantern crook': 'a lit lantern on an iron hook', Crates: 'stacked wooden crates', 'Fish boxes': 'boxes of fish', Bucket: 'a bucket of fish', Lighthouse: 'the red and white lighthouse', 'Turning light': false,
    'Trawler Rosa': 'a red fishing boat', 'Trawler Marie': 'a blue fishing boat', 'Harbour crane': 'a yellow harbour crane', 'Mooring rope': 'a thick mooring rope', 'Small mooring rope': 'a thick mooring rope', Line: false, 'Quay idler': 'a boy in green', Fisherman: 'an old fisherman', 'Cafe man': 'a man at the cafe table', 'Cafe woman': 'a woman at the cafe table', 'Sailor out walking': 'a sailor', 'Postman out walking': 'a postman', 'Lamplighter out walking': 'a man with a lantern', 'Churchgoer out walking': 'a man in a flat cap', Viewer: 'a man in a flat cap', 'Harbour master out walking': 'the harbour master', Netmaker: 'a netmaker', Deckhand: 'a deckhand', 'Woman in red': 'a woman in red', 'Gull on a bollard': 'a gull on a bollard'
  },
  keep: ['Lantern crook', 'Mug', 'Name plate', 'Tyre fenders', 'Coloured lights', 'Mooring rope', 'Small mooring rope', 'Lighthouse', 'Cafe tables', 'Yellow rowing boat', 'Red rowing boat', 'Bucket']
}
export const walk = { person: TALL, from: [-3.66, 0.6, 7.37], look: [-4.78, 0.9, 4.59], not: ['Trawler Marie', 'Trawler Rosa'] }
/** Every shape a name of its own, after the group it is in. */
const named = (list, title = 'Desk thing') => list.map((node, n) => ({ ...node, name: node.name || `${title}, ${n + 1}`, ...(node.group && { group: named(node.group, node.name || `${title}, ${n + 1}`) }) }))
export default { ...harbour, title: 'The harbour on the desk', person: 1.75 * M, parts: [...town, ...named([...desk, room, ...people, ...cafe, fisherman, ...line, ...gear, ...ropes, ...gulls])] }
