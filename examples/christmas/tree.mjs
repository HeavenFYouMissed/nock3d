// tree.mjs: the tree in the middle: a fir with snow on it, old coloured lamps on a wire that hangs in bows, balls that
// mirror the village, a star. What hangs on it is placed by the tree itself (helpers/nature.mjs).
import { pineHangers, pineString, pineTop } from '../../helpers/nature.mjs'
import { skin, glow, matte, r3, sin, cos, PI, luck, mix, hypot } from './tools.mjs'

export const TREE = { seed: 4, form: 'fir', height: 7.2 }
const BULBS = ['#e02a14', '#f08a1e', '#1f9a40', '#2a52d8', '#e85c12', '#d8240f', '#f0a030', '#2688b8']
/** The one the film begins on: out on the side of the square. */
export const HERO = { at: [0.62, 2.05, 2.72], radius: 0.17 }

export function tree () {
  // ---- the wire and its lamps: hung from bough to bough, lower between them
  const path = pineString({ ...TREE, turns: 8, from: 0.1, to: 0.94 }), ends = pineHangers({ ...TREE, count: 190, drop: 0.02, from: 0.08, to: 0.95 })
  const out = (p, by) => { const l = hypot(p[0], p[2]) || 1; return [p[0] * (1 + by / l), p[1], p[2] * (1 + by / l)] }
  const wire = path.map((p, i) => out([p[0], p[1] - (i % 2 ? 0.1 : 0) - 0.02, p[2]], 0.05))
  const bulb = (i, at) => { const c = BULBS[(i * 5 + Math.floor(luck(i, 2) * 3)) % BULBS.length], tilt = (luck(i, 4) - 0.5) * 50; return { name: `Bulb ${i}`, at: at.map(r3), turn: [r3(tilt), r3(luck(i, 5) * 360), r3((luck(i, 6) - 0.5) * 40)], group: [
    { name: `Bulb ${i} glass`, shape: 'lathe', smooth: true, profile: [[0, -0.085], [0.012, -0.076], [0.03, -0.045], [0.038, -0.012], [0.032, 0.016], [0.018, 0.032], [0, 0.032]], ...glow(c) }] } }
  const holders = skin(), caps = skin()
  const balls = ends.filter((_, i) => i % 3 === 1), lamps = ends.filter((h, i) => i % 3 !== 1 && h.at[1] > 0.85 && (h.up < 0.68 || i % 2))
  // Two of them, one turned inside the other: twice the boughs, as thick as a tree chosen for a square.
  const parts = [{ name: 'Fir', kit: 'pine', ...TREE, top: 'snow', fine: 'near' }, { name: 'Fir inside', kit: 'pine', ...TREE, height: 6.9, turn: [0, 67, 0], scale: [0.93, 1, 0.93], fine: 'near' }]
  parts.push({ name: 'Lamp wire on the tree', shape: 'tube', path: wire.map(p => p.map(r3)), radius: 0.008, ...matte('#14201a') })
  lamps.forEach((h, i) => { const p = out([h.at[0], h.at[1] - 0.05, h.at[2]], 0.05); parts.push(bulb(i, p)); holders.cone([p[0], p[1] + 0.024, p[2]], [p[0], p[1] + 0.075, p[2]], 0.019, 0.015) })
  // ---- balls: those on one side of the tree are one part and share one mirror picture
  const looks = [{ material: 'chrome', color: '#e8ebf0' }, { material: 'chrome', color: '#c3141a' }, { material: 'chrome', color: '#d99a35' }]
  const sides = new Map()
  balls.forEach((h, i) => { if (hypot(h.at[0] - HERO.at[0], h.at[1] - HERO.at[1], h.at[2] - HERO.at[2]) < 0.5) return
    const side = h.at[2] > 0.2 ? 0 : 1, key = `${side} ${i % 3}`, r = r3(mix(0.075, 0.12, luck(i, 7)) * mix(1.1, 0.75, h.up)); (sides.get(key) || sides.set(key, []).get(key)).push([out([h.at[0], h.at[1] - r * 1.25, h.at[2]], 0.04), r]) })
  for (const [key, list] of sides) { const [side, k] = key.split(' ').map(Number), front = side === 0, all = skin(); for (const [at, r] of list) all.ball(at, r)
    parts.push(all.part(`Balls ${key}`, { ...looks[k], ...(front ? { reflects: true } : { material: 'metal' }), wire: 'none' }))
    for (const [at, size] of list) caps.cone([at[0], at[1] + size - 0.01, at[2]], [at[0], at[1] + size + 0.025, at[2]], 0.022, 0.018).cone([at[0], at[1] + size + 0.025, at[2]], [at[0], at[1] + size + 0.026, at[2]], 0.018, 0).cone([at[0], at[1] + size + 0.02, at[2]], [at[0], at[1] + size + 0.1, at[2]], 0.003, 0.003, 4) }
  parts.push(holders.part('Lamp holders', matte('#1c2a20')), caps.part('Ball caps', { material: 'gold', wire: 'none' }))
  const [hx, hy, hz] = HERO.at, R = HERO.radius
  parts.push({ name: 'Chrome ball', shape: 'sphere', radius: R, at: HERO.at, material: 'chrome', reflects: true, wire: 'none' }, { name: 'Chrome ball cap', shape: 'lathe', smooth: true, profile: [[0, 0.03], [0.022, 0.03], [0.026, 0.022], [0.026, -0.004], [0.034, -0.012], [0.034, -0.02], [0, -0.02]], at: [hx, r3(hy + R + 0.012), hz], material: 'gold', wire: 'none' },
    { name: 'Chrome ball loop', shape: 'torus', radius: 0.018, tube: 0.0035, at: [hx, r3(hy + R + 0.055), hz], material: 'gold', wire: 'none' }, { name: 'Chrome ball ribbon', shape: 'tube', path: [[hx, hy + R + 0.07, hz], [hx - 0.02, hy + R + 0.14, hz - 0.05], [hx - 0.01, hy + R + 0.2, hz - 0.13]].map(p => p.map(r3)), radius: 0.005, material: 'cloth', color: '#a81c1c', wire: 'none' })
  // ---- the star
  const top = pineTop(TREE), points = 5, star = Array.from({ length: points * 2 }, (_, i) => { const r = i % 2 ? 0.13 : 0.33, a = i / points * PI + PI / 2; return [r3(cos(a) * r), r3(sin(a) * r)] })
  parts.push({ name: 'Star', at: [top[0], r3(top[1] + 0.2), top[2]], turn: [0, 4, 0], group: [{ name: 'Star light', shape: 'extrude', outline: star.map(p => p.map(v => r3(v * 0.86))), depth: 0.1, ...glow('#ffc65c') }, { name: 'Star rim', shape: 'tube', closed: true, path: star.flatMap((p, i) => { const q = star[(i + 1) % star.length]; return [0.06, 0.35, 0.65, 0.94].map(t => [r3(mix(p[0], q[0], t) * 0.95), r3(mix(p[1], q[1], t) * 0.95), 0]) }), radius: 0.022, material: 'gold', wire: 'none' }, { name: 'Star foot', shape: 'cone', radius: 0.05, height: 0.3, at: [0, -0.34, 0], material: 'gold', wire: 'none' }] })
  // ---- a round of snow and a low fence of rope round its foot
  return { name: 'Christmas tree', group: parts }
}
