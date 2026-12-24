// bakery.mjs: Hollis Bakery. A shop front one can look into: a warm room, shelves of loaves, cakes and buns in the window,
// the name over it in gold letters. Stands on y = 0, its front to +z.
import { words } from '../../helpers/letters.mjs'
import { person } from '../../helpers/people.mjs'
import { simple, box, rod, tube, named, glow, matte, skin, pillow, r3, mix, luck, sin, cos, PI } from './tools.mjs'
import { house } from './houses.mjs'

const CRUST = ['#b9713a', '#a55c2a', '#c98a4a', '#8d4a22'], crust = i => ({ material: 'crust', color: CRUST[i % 4], wire: 'none' })
const TEAL = { material: 'satin', color: '#1f4b45', wear: 0.1, wire: 'none' }, GOLD = { material: 'gold', wire: 'none' }, OAK = { material: 'wood', color: '#7a4c2a', wire: 'none' }

export const loaf = (n, at, i, l = 0.34) => ({ name: n, at: at.map(r3), turn: [0, r3((luck(i, 1) - 0.5) * 20), 0], group: [{ name: `${n} loaf`, shape: 'sphere', size: [0.15, 0.13, l], at: [0, 0.055, 0], ...crust(i) }, { name: `${n} cut`, shape: 'capsule', radius: 0.011, length: 0.07, axis: 'x', at: [0, 0.117, r3(-l * 0.25)], turn: [0, 30, 0], repeat: { count: 3, step: [0, 0, r3(l * 0.25)] }, material: 'crumb', color: '#ecd3a0', wire: 'none' }] })
export const bun = (n, at, i, r = 0.058) => ({ name: n, shape: 'sphere', size: [r * 2, r * 1.5, r * 2], at: [at[0], at[1] + r * 0.65, at[2]].map(r3), ...crust(i) })
export const ringBread = (n, at, i) => ({ name: n, shape: 'torus', axis: 'y', radius: 0.1, tube: 0.045, at: [at[0], at[1] + 0.045, at[2]].map(r3), ...crust(i) })
export const cake = (n, at, look, top) => ({ name: n, at: at.map(r3), group: [
  { name: `${n} stand`, shape: 'lathe', smooth: true, profile: [[0, 0], [0.08, 0], [0.08, 0.012], [0.02, 0.03], [0.02, 0.11], [0.17, 0.13], [0.17, 0.142], [0, 0.142]], material: 'ceramic', color: '#efe8dc', wire: 'none' },
  { name: `${n} body`, shape: 'cylinder', radius: 0.13, height: 0.13, round: 0.02, at: [0, 0.207, 0], ...look }, { name: `${n} cream`, shape: 'sphere', radius: 0.026, at: [0.1, 0.285, 0], around: { count: 9, center: [0, 0, 0] }, ...matte('#f7eddc') }, { name: `${n} top`, shape: 'sphere', radius: 0.018, at: [0.1, 0.317, 0], around: { count: 9, center: [0, 0, 0] }, material: 'ceramic', color: top, wire: 'none' }] })
const house_ = (n, at) => ({ name: n, at: at.map(r3), group: [box(`${n} walls`, [0.2, 0.14, 0.17], [0, 0.07, 0], { material: 'crust', color: '#8d4f27' }), ...[-1, 1].map(s => box(`${n} roof ${s}`, [0.16, 0.015, 0.22], [s * 0.062, 0.182, 0], { material: 'crust', color: '#a5622f' }, { turn: [0, 0, -s * 40] })), box(`${n} icing`, [0.03, 0.02, 0.23], [0, 0.232, 0], matte('#f6efe2')), box(`${n} door`, [0.045, 0.075, 0.01], [0, 0.04, 0.087], matte('#f6efe2')), ...[-1, 1].map(s => box(`${n} window ${s}`, [0.034, 0.034, 0.01], [s * 0.062, 0.095, 0.087], glow('#ffb650')))] })

export const BAKERY = { at: [9.4, 0, -11.6], turn: -36, w: 8.4, d: 6 }
export function bakery () {
  const W = 8.4, d = 6, z = d / 2, h = 5.6, SX = -1.35, SW = 4.5, SH = 2.15, Y0 = 0.72 // the shop window: middle, width, height, its foot
  // The upper floor and the roof are an ordinary house; its ground floor front is open for the shop.
  const shell = house('Bakery', { at: BAKERY.at, turn: BAKERY.turn, w: W, d, h, rise: 3.1, ridge: 'x', wall: { material: 'plaster', color: '#b08e62' }, timber: null, trim: '#214039', roof: { material: 'tiles', color: '#5a3a30' }, shutters: '#1f4b45', seed: 31, chimney: { x: 2.7, z: -0.6, high: 1.1, wide: 0.8, smoke: 0.75 }, snow: 0.24,
    door: { x: 2.65, w: 1.15, h: 2.25, color: '#7a2a20', wreath: true, lamp: 1 },
    front: [-2.7, 0, 2.7].map((x, i) => ({ x, y: 4.45, w: 1.0, h: 1.25, light: ['warm', 'low', 'warm'][i], in: ['person', 'none', 'candle'][i] })).concat({ x: SX, y: Y0 + SH / 2, w: SW, h: SH, shop: true }), right: [{ x: 0, y: 4.4, w: 0.9, h: 1.1, light: 'warm' }], left: [{ x: 0, y: 1.8, w: 0.95, h: 1.2, light: 'bright', in: 'plant' }, { x: 0, y: 4.4, w: 0.9, h: 1.1, light: 'low' }] })
  const front = shell.group.find(p => p.name === 'Bakery front wall'), at = front.group.findIndex(p => /front window 4$/.test(p.name)); front.group.splice(at, 1) // its panes are made here
  const parts = [], top = Y0 + SH, L = SX - SW / 2, R = SX + SW / 2, back = z - 2.2
  // ---- the room behind
  parts.push(box('shop back', [SW + 0.9, SH + 0.9, 0.05], [SX, Y0 + SH / 2, back], matte('#b99a72')), ...[-1, 1].map(s => box(`shop side ${s}`, [0.05, SH + 0.9, 2.2], [SX + s * (SW / 2 + 0.42), Y0 + SH / 2, z - 1.2], matte('#a98a62'))), box('shop ceiling', [SW + 0.9, 0.05, 2.2], [SX, top + 0.4, z - 1.2], matte('#c4a880')), box('shop floor', [SW + 0.9, 0.05, 2.2], [SX, 0.35, z - 1.2], OAK))
  parts.push(...[-1.5, 0, 1.5].map((x, i) => ({ name: `shop bulb ${i}`, at: [SX + x, top - 0.12, z - 0.95], group: [{ name: `shop bulb ${i} bulb`, shape: 'sphere', radius: 0.12, ...glow('#ffc684') }, { name: `shop bulb ${i} shade`, shape: 'lathe', smooth: true, profile: [[0.05, 0.16], [0.07, 0.13], [0.2, 0.02], [0.19, 0.015], [0.05, 0.12]], material: 'brass', wire: 'none' }, rod(`shop bulb ${i} rod`, 'y', 0.008, 0.5, [0, 0.4, 0], { material: 'brass' })] })))
  parts.push(box('back glow', [SW * 0.8, 0.5, 0.02], [SX, top + 0.1, back + 0.05], glow('#9c5a24')))
  for (let s = 0; s < 3; s++) { const y = Y0 + 0.4 + s * 0.52; parts.push(box(`shelf ${s}`, [SW + 0.3, 0.045, 0.36], [SX, y, back + 0.22], OAK)); for (let i = 0; i < 11; i++) { const x = L + 0.05 + i * (SW - 0.1) / 10, p = [x, y + 0.02, back + 0.24]; parts.push((i + s) % 4 === 3 ? ringBread(`shelf ring ${s} ${i}`, p, i + s) : loaf(`shelf loaf ${s} ${i}`, p, i * 3 + s, 0.3)) } }
  // ---- the window: two steps of bread and cakes
  parts.push(box('display board', [SW, 0.06, 0.75], [SX, Y0 + 0.02, z - 0.5], OAK), box('window step', [SW, 0.05, 0.3], [SX, Y0 + 0.36, z - 0.74], OAK), box('window cloth', [SW, 0.02, 0.02], [SX, Y0 + 0.05, z - 0.13], matte('#e9dcc2')))
  const low = Y0 + 0.05, high = Y0 + 0.385
  ;[[-1.95, 'loaves'], [-1.3, 'cake a'], [-0.72, 'buns'], [-0.05, 'gingerbread'], [0.62, 'rings'], [1.22, 'cake b'], [1.85, 'loaves b']].forEach(([x, kind], n) => { const X = SX + x, Z = z - 0.36
    if (/loaves/.test(kind)) for (let i = 0; i < 3; i++) parts.push(loaf(`${kind} ${i}`, [X + (i - 1) * 0.17, low, Z], i + n, 0.36)); if (kind === 'loaves') parts.push(loaf('loaf on top', [X - 0.08, low + 0.11, Z], 2, 0.34), loaf('loaf on top 2', [X + 0.09, low + 0.11, Z], 5, 0.34))
    if (kind === 'cake a') parts.push(cake('Berry cake', [X, low, Z], matte('#f1e3cb'), '#a8141c')); if (kind === 'cake b') parts.push(cake('Chocolate cake', [X, low, Z], matte('#4a2415'), '#e8b34c'))
    if (kind === 'buns') for (let i = 0; i < 10; i++) { const k = i < 6 ? [i % 3, Math.floor(i / 3), 0] : i < 9 ? [(i - 6) % 2 + 0.5, (i - 6) / 4, 1] : [1, 0.5, 2]; parts.push(bun(`bun ${i}`, [X - 0.13 + k[0] * 0.13, low + k[2] * 0.075, Z - 0.05 + k[1] * 0.13], i)) }
    if (kind === 'gingerbread') parts.push(house_('Gingerbread house', [X, low, Z])); if (kind === 'rings') for (let i = 0; i < 3; i++) parts.push(ringBread(`ring ${i}`, [X, low + i * 0.08, Z], i)) })
  for (let i = 0; i < 12; i++) { const x = L + 0.25 + i * (SW - 0.5) / 11; parts.push(i % 3 === 2 ? loaf(`step loaf ${i}`, [x, high, z - 0.74], i, 0.26) : i % 3 ? ringBread(`step ring ${i}`, [x, high, z - 0.74], i) : bun(`step bun ${i}`, [x, high, z - 0.72], i, 0.09)) }
  parts.push(person({ name: 'Baker', person: 1.72, role: 'baker', at: [SX + 0.75, 0.36, z - 1.55], turn: -110, pose: 'work', look: [10, -8] }))
  // ---- the shop front round it
  const post = (n, x, w = 0.2) => [box(`pilaster ${n}`, [w, top + 0.2, 0.2], [x, (top + 0.2) / 2, z + 0.06], TEAL), box(`pilaster foot ${n}`, [w + 0.08, 0.36, 0.26], [x, 0.2, z + 0.06], TEAL), box(`pilaster head ${n}`, [w + 0.08, 0.1, 0.27], [x, top + 0.14, z + 0.06], GOLD)]
  parts.push(...post(0, L - 0.12), ...post(1, R + 0.12), ...post(2, 3.55), box('stall riser', [SW, 0.55, 0.14], [SX, Y0 - 0.32, z + 0.04], TEAL), ...[-1.5, 0, 1.5].map((x, i) => box(`riser panel ${i}`, [1.32, 0.34, 0.03], [SX + x, Y0 - 0.32, z + 0.12], { material: 'satin', color: '#2b6058', wire: 'none' })), { name: 'window sill', shape: 'box', size: [SW + 0.1, 0.08, 0.32], at: [SX, Y0 - 0.02, z + 0.08], round: 0.015, ...TEAL })
  for (const k of [1, 2]) parts.push(box(`mullion ${k}`, [0.05, SH, 0.07], [L + SW * k / 3, Y0 + SH / 2, z - 0.06], TEAL)); parts.push(box('transom', [SW, 0.05, 0.07], [SX, top - 0.45, z - 0.06], TEAL))
  parts.push({ name: 'shop glass', shape: 'box', size: [SW, SH, 0.012], at: [SX, Y0 + SH / 2, z - 0.07], material: 'clear-glass', wire: 'none' })
  // The board with the name, its own lamps over it, a striped blind with snow on it.
  const by = top + 0.56, front_ = z + 0.17
  parts.push({ name: 'name board', shape: 'box', size: [W - 0.5, 0.66, 0.14], at: [-0.05, by, z + 0.09], round: 0.02, ...TEAL }, ...[-1, 1].map(s => box(`board rim ${s}`, [W - 0.42, 0.05, 0.2], [-0.05, by + s * 0.34, z + 0.1], GOLD)), words('HOLLIS BAKERY', { high: 0.36, at: [-0.05, by - 0.17, front_], align: 'middle', bold: true, thick: 0.045, material: 'gold', name: 'shop name' }))
  for (const x of [-2.9, -0.95, 0.95, 2.9]) parts.push(tube(`board lamp arm ${x}`, [[x, by + 0.45, z], [x, by + 0.62, z + 0.25], [x, by + 0.55, z + 0.5]], 0.014, { material: 'brass' }), { name: `board lamp shade ${x}`, shape: 'cone', radius: 0.11, height: 0.14, at: [x, by + 0.5, z + 0.5], turn: [18, 0, 0], material: 'brass', wire: 'none' }, { name: `board lamp ${x}`, shape: 'sphere', radius: 0.05, at: [x, by + 0.41, z + 0.48], ...glow('#ffb45a') })
  const lid = skin(); pillow(lid, (u, v) => [mix(-W / 2 + 0.18, W / 2 - 0.28, u), by + 0.36, mix(z - 0.02, z + 0.24, v)], { thick: 0.12, seed: 4, u: 60, v: 6, edge: 0.06, wide: W, deep: 0.3, flip: true }); parts.push(lid.part('board snow'))
  // Fir and lamps in a bow over the window.
  const bow = t => [mix(L - 0.1, R + 0.1, t), top + 0.12 - 0.26 * Math.abs(sin(t * PI * 3)), z + 0.2]
  parts.push(tube('garland', Array.from({ length: 40 }, (_, i) => bow(i / 39)), 0.05, matte('#1b4327')), ...[0, 1].map(k => { const twigs = skin(); for (let i = 0; i < 260; i++) { const p = bow((i + luck(i, k)) / 260), a = luck(i, k + 5) * 2 * PI; twigs.cone(p, [p[0] + (luck(i, k + 9) - 0.5) * 0.12, p[1] + cos(a) * 0.12, p[2] + sin(a) * 0.12], 0.012, 0, 4) } return twigs.part(`garland twigs ${k}`, matte(k ? '#2a5c38' : '#173c23')) }), ...Array.from({ length: 13 }, (_, i) => { const p = bow((i + 0.5) / 13); return { name: `garland bulb ${i}`, shape: 'sphere', size: [0.06, 0.09, 0.06], at: [r3(p[0]), r3(p[1] - 0.07), r3(p[2] + 0.05)], ...glow(['#ff4a22', '#ffb84a', '#3cc060', '#4a78ff'][i % 4]) } }))
  // ---- outside: a hanging sign with a pretzel, a bench with a basket, two little firs in tubs
  parts.push(tube('sign arm', [[4.05, 3.5, z], [4.05, 3.55, z + 0.5], [4.05, 3.5, z + 1.0]], 0.022, { material: 'cast-iron' }), { name: 'pretzel', shape: 'tube', path: [[0.2, -0.26, 0], [0.05, -0.05, 0.02], [-0.2, 0.18, 0.02], [-0.3, 0.02, 0], [-0.18, -0.2, 0], [0, -0.25, 0], [0.18, -0.2, 0], [0.3, 0.02, 0], [0.2, 0.18, -0.02], [-0.05, -0.05, -0.02], [-0.2, -0.26, 0]].map(([a, b, c]) => [c, b, a]), radius: 0.045, at: [4.05, 3.1, z + 0.72], material: 'gold', wire: 'none' }, ...[-0.2, 0.2].map(s => rod(`pretzel chain ${s}`, 'y', 0.006, 0.24, [4.05, 3.38, z + 0.72 + s], { material: 'cast-iron' })))
  for (const [i, x] of [[0, 1.72], [1, 3.75]]) parts.push({ name: `tub ${i}`, shape: 'cylinder', radiusTop: 0.24, radiusBottom: 0.19, height: 0.4, at: [x, 0.24, z + 0.5], ...OAK }, { name: `tub hoop ${i}`, shape: 'torus', axis: 'y', radius: 0.225, tube: 0.012, at: [x, 0.33, z + 0.5], material: 'cast-iron', wire: 'none' }, { name: `tub fir ${i}`, kit: 'pine', form: 'fir', seed: 9 + i, height: 1.25, top: 'snow', at: [x, 0.42, z + 0.5] })
  return { ...shell, group: [...shell.group, ...simple(named('Bakery', parts), /name board$|table$|window step$|shop floor$/)] }
}
