// village.mjs: which house stands where, and what is in its windows. Turn: 0 looks at +z. Some windows are dark: lamps only
// glow beside something that does not.
import { house } from './houses.mjs'
import { matte } from './tools.mjs'

const plaster = color => ({ material: 'plaster', color }), stone = color => ({ material: 'stone', color }), brick = color => ({ material: 'brick', color }), paint = color => ({ material: 'satin', color, wear: 0.15 })
const FOOT = { material: 'stone', color: '#5f6069' }
const W = (x, y, w, h, light, thing, more) => ({ x, y, w, h, light, in: thing, ...more })

export const PLACES = [
  ['Clockmaker', { at: [0.6, 0, -15.5], turn: -2, w: 6.4, d: 6, h: 5.6, rise: 3.6, wall: plaster('#b9a88c'), base: FOOT, timber: '#3b2519', trim: '#4a3021', seed: 3, wire: '#ffbe6a', chimney: { x: 1.7, z: -1, high: 0.9, smoke: 0.55 },
    door: { x: 0, w: 1.05, h: 2.15, color: '#2f4f5c', wreath: true, lamp: 1 }, front: [W(-2.05, 1.7, 1.1, 1.25, 'bright', 'candle'), W(2.05, 1.7, 1.1, 1.25, 'warm', 'person'), W(-1.9, 4.2, 0.95, 1.15, 'warm', 'none'), W(0, 4.2, 0.95, 1.15, 'bright', 'tree'), W(1.9, 4.2, 0.95, 1.15, 'blue'), W(0, 6.75, 0.7, 0.85, 'low', 'candle')], left: [W(0, 1.7, 0.9, 1.1, 'warm', 'none'), W(0, 4.2, 0.9, 1.1, 'low')], right: [W(0, 4.2, 0.9, 1.1, 'warm')] }],
  ['Widow cottage', { at: [-7.0, 0, -14.6], turn: 18, w: 5.4, d: 4.6, h: 2.7, rise: 2.5, ridge: 'x', wall: stone('#7a7775'), roof: { material: 'matte', color: '#4a3b2c' }, trim: '#59483a', seed: 5, chimney: { x: -1.8, z: 0, high: 0.8, wide: 0.75, smoke: 0.5 }, snow: 0.28,
    door: { x: 0.75, w: 0.95, h: 1.95, color: '#8c2f26', wreath: true, roof: true }, front: [W(-1.35, 1.45, 1.1, 1.0, 'bright', 'cat', { panes: [3, 2] }), W(2.05, 1.45, 0.75, 0.9, 'warm', 'plant')], right: [W(0, 1.5, 0.8, 0.9, 'low')] }],
  ['Inn', { at: [-17.2, 0, -2.6], turn: 78, w: 8.2, d: 6, h: 5.0, rise: 2.7, ridge: 'x', wall: plaster('#a9805a'), base: FOOT, timber: '#33221a', trim: '#3d291e', shutters: '#35513f', seed: 8, chimney: { x: 2.6, z: -0.4, high: 0.9 }, wire: ['#ff5b32', '#ffc65a', '#48c070', '#4c78ff'],
    door: { x: 0, w: 1.3, h: 2.2, color: '#5a2a1c', lamp: -1, arch: true, roof: true }, front: [W(-2.6, 1.6, 1.25, 1.15, 'bright', 'person'), W(2.6, 1.6, 1.25, 1.15, 'bright', 'candle'), W(-2.9, 3.95, 0.85, 1.0, 'low', 'none'), W(0, 3.95, 0.85, 1.0, 'warm', 'star'), W(2.9, 3.95, 0.85, 1.0, 'blue')], right: [W(0, 1.6, 1, 1.1, 'warm', 'plant')], left: [W(0, 3.9, 0.9, 1, 'warm')] }],
  ['Toymaker', { at: [-15.8, 0, 7.6], turn: 104, w: 5.2, d: 5.6, h: 4.6, rise: 3.3, wall: paint('#5e7f86'), corners: matte('#cfc8b8'), trim: '#cfc8b8', roof: { material: 'tiles', color: '#3c4350' }, seed: 12,
    door: { x: 1.55, w: 0.95, h: 2.1, color: '#a8382a', wreath: true, lamp: -1 }, front: [W(-0.75, 1.65, 2.1, 1.45, 'bright', 'tree', { panes: [4, 2] }), W(-1.1, 3.75, 0.85, 1.0, 'warm', 'person'), W(1.1, 3.75, 0.85, 1.0, 'low'), W(0, 5.9, 0.6, 0.75, 'blue')], left: [W(0, 1.7, 0.9, 1.1, 'warm')], right: [W(0.6, 3.6, 0.8, 1.0, 'warm', 'candle')] }],
  ['Doctor', { at: [16.6, 0, -4.4], turn: -76, w: 6.0, d: 5.6, h: 6.0, rise: 2.4, ridge: 'x', wall: brick('#85483a'), corners: matte('#c9bfae'), trim: '#c9bfae', roof: { material: 'tiles', color: '#3a3b45' }, shutters: '#20342f', seed: 15, chimney: { x: -2, z: 0, high: 1 },
    door: { x: 0, w: 1.05, h: 2.2, color: '#1e3a34', wreath: true, lamp: 1 }, front: [W(-1.95, 1.75, 0.95, 1.4, 'warm', 'candle', { panes: [2, 3] }), W(1.95, 1.75, 0.95, 1.4, 'bright', 'plant', { panes: [2, 3] }), W(-1.95, 4.45, 0.9, 1.3, 'low', 'none', { panes: [2, 3] }), W(0, 4.45, 0.9, 1.3, 'warm', 'person', { panes: [2, 3] }), W(1.95, 4.45, 0.9, 1.3, 'blue', 'none', { panes: [2, 3] })], left: [W(0, 1.75, 0.9, 1.3, 'low')] }],
  ['Carpenter', { at: [17.0, 0, 5.4], turn: -96, w: 5.6, d: 5.4, h: 3.4, rise: 3.4, wall: { material: 'wood', color: '#6d4a35' }, trim: '#b9a98e', roof: { material: 'matte', color: '#3c3430' }, seed: 18, wire: '#ffbe6a', chimney: { x: -1.4, z: 0.6, high: 0.9 },
    door: { x: -1.5, w: 1.0, h: 2.05, color: '#c08a3a', wreath: true, lamp: 1 }, front: [W(0.95, 1.6, 1.7, 1.15, 'warm', 'tree', { panes: [3, 2] }), W(0, 4.5, 0.95, 1.05, 'bright', 'candle')], left: [W(0, 1.6, 0.9, 1, 'low')], right: [W(0, 1.6, 0.9, 1, 'warm')] }],
  ['School', { at: [3.2, 0, 22.4], turn: 176, w: 7.4, d: 5.4, h: 3.6, rise: 2.6, ridge: 'x', wall: plaster('#8f5448'), base: FOOT, trim: '#cbbfa8', roof: { material: 'tiles', color: '#463a3c' }, seed: 21,
    door: { x: 0, w: 1.3, h: 2.2, color: '#3a5a72', wreath: true, roof: true }, front: [W(-2.4, 1.8, 1.2, 1.5, 'bright', 'star', { panes: [2, 3] }), W(2.4, 1.8, 1.2, 1.5, 'bright', 'tree', { panes: [2, 3] })], right: [W(0, 1.8, 1, 1.3, 'warm')] }],
  ['Baker cottage', { at: [-8.4, 0, 20.2], turn: 156, w: 5.6, d: 5, h: 2.9, rise: 3.0, wall: plaster('#c2b69c'), base: FOOT, timber: '#40291d', trim: '#40291d', seed: 24, chimney: { x: 1.3, z: 0, high: 0.8 }, wire: ['#ff5b32', '#ffc65a', '#48c070', '#4c78ff'],
    door: { x: 1.3, w: 0.95, h: 1.95, color: '#406047', wreath: true, lamp: -1 }, front: [W(-1.0, 1.5, 1.5, 1.15, 'bright', 'candle', { panes: [3, 2] }), W(0, 4.1, 0.85, 0.95, 'warm', 'person')], left: [W(0, 1.5, 0.9, 1, 'warm')] }]
]
export const village = () => PLACES.map(([name, spec]) => house(name, spec))
