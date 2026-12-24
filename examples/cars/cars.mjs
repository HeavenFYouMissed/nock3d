// cars.mjs — three cars that drive: Solvane S, Kestrane R and Strale 82.
// Metres; front +x, right +z, the road is y = 0. Scale and wheelbase are the cars' own: give `CARS[…].vehicle` to drive()
// and what it returns to car() as `ride`; without it the car stands.
import fs from 'node:fs'
import zlib from 'node:zlib'
import { ARM, bent } from '../../helpers/acting.mjs'
import { person } from '../../helpers/people.mjs'
import { headlamps } from '../solvane/lamp.mjs'
import { stopLights, tail } from '../solvane/tail.mjs'

const DARK = '#0b0f13'
const FINISH = {
  glass: { color: DARK, material: `paint:${DARK}` }, tyre: { color: '#17181a', material: 'rubber' }, 'grey trim': { color: '#1b1c1f', material: 'rubber' },
  'tail lamp': { color: '#b81c12', material: 'glow' }, 'tail lamp 2': { color: '#b81c12', material: 'glow' }, red: { color: '#8e0f14', material: 'satin' }, 'head lamp': { color: '#eef4ff', material: 'glow' }
}
const files = { solvane: 'solvane-s', kestrane: 'kestrane-r', strale: 'strale-82' }, open = {}
const read = key => (open[key] ??= JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL(`${files[key]}.json.gz`, import.meta.url)))))
const within = key => (open[`${key} inside`] ??= JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL(`${files[key]}-inside.json.gz`, import.meta.url)))))
const about = (title, paint, more) => ({ title, paint, ...more })

export const CARS = Object.fromEntries(Object.entries({
  solvane: about('Solvane S', '#5d6a78', { roll: 4, dive: 2.4 }), kestrane: about('Kestrane R', '#b3121d', { roll: 3, dive: 1.8 }), strale: about('Strale 82', '#d9a514', { roll: 6, dive: 3.2 })
}).map(([key, { title, paint, ...springs }]) => [key, { title, paint, get vehicle () { return { ...springs, wheels: Object.fromEntries(Object.entries(read(key).wheels).map(([label, { hub }]) => [label, hub])) } } }]))

// ---- the inside: what each thing in it is made of, for each car
const plain = (color, material = 'matte') => ({ color, material }), glowing = color => ({ color, material: 'glow' })
const INSIDE = {
  'dark leather': plain('#1f1f21', 'satin'), suede: plain('#2b2b2d'), 'dark plastic': plain('#141518'), black: plain('#0d0e10', 'satin'), lining: plain('#1a1b1d'), metal: plain('#8d9095', 'metal'), belt: plain('#8e1a14'),
  dial: plain('#0a0c0f', 'satin'), screen: glowing('#12303c'), strip: plain('#1a1c1f', 'satin'), mirror: plain('#5c6670', 'chrome'), light: glowing('#ffd9a8'), lamps: plain('#3a1712', 'satin'),
  glove: plain('#5a3f29'), 'glove back': plain('#232326'), cuff: plain('#30353c')
}
const HIDE = { solvane: { leather: plain('#7d4c2a', 'satin'), thread: plain('#c08a4a') }, kestrane: { leather: plain('#2a2a2e', 'satin'), thread: plain('#b32d1e') }, strale: { leather: plain('#8a5a35', 'satin'), thread: plain('#d3a466') } }
const rad = Math.PI / 180
/** The turn that takes direction a to direction b, the short way, as degrees about x, y, z. */
const swing = (a, b) => {
  const la = Math.hypot(...a), lb = Math.hypot(...b), [x, y, z] = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], w = la * lb + a[0] * b[0] + a[1] * b[1] + a[2] * b[2], l = Math.hypot(x, y, z, w), [i, j, k, r] = [x, y, z, w].map(v => v / l)
  return [Math.atan2(2 * (r * i - j * k), 1 - 2 * (i * i + j * j)), Math.asin(Math.max(-1, Math.min(1, 2 * (i * k + r * j)))), Math.atan2(2 * (r * k - i * j), 1 - 2 * (j * j + k * k))].map(v => v / rad)
}
/** Every name once: a finish that fills two meshes has them numbered. */
const once = (part, seen = new Map()) => { const n = (seen.get(part.name) ?? 0) + 1; seen.set(part.name, n); return { ...part, ...(n > 1 && { name: `${part.name} ${n}` }), ...(part.group && { group: part.group.map(each => once(each, seen)) }) } }
/** Wheel, hands and forearms. `helm`: [[second, degrees to the right], …]; the hands hold on, the elbows stay where they are. */
function cockpit (key, name, helm, hands, driver) {
  const { cabin, wheel, hands: both } = within(key), dress = part => { const [where, stuff] = part.name.split(', '); return { ...part, ...(HIDE[key][stuff] ?? INSIDE[stuff]), name: `${name} ${where.toLowerCase()}, ${stuff}` } }
  const track = keys => helm && { move: { type: 'track', keys: helm.map(([at, turned]) => ({ at, ...keys(turned) })) } }
  const arm = ([side, { wrist: [x, y, z], arm: parts }]) => {
    const elbow = [x - 0.066, y - 0.236, z * 1.374] // a forearm's own line, from the wrist down and out
    return { name: `${name} forearm ${side}`, at: [x, y, z], ...track(turned => { const a = turned * rad, now = [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]; return { by: now.map((v, k) => v - [x, y, z][k]), turn: swing([elbow[0] - x, elbow[1] - y, elbow[2] - z], elbow.map((v, k) => v + 0.35 * (now[k] - [x, y, z][k]) - now[k])) } }), group: [...parts.map(dress), { name: `${name} cuff ${side}`, shape: 'sphere', size: [0.07, 0.066, 0.07], at: [0, 0, 0], ...INSIDE['glove back'] }] }
  }
  // Somebody at the wheel: seen from outside a pair of gloves alone will not do. The arms run from the shoulders to the gloves.
  const TALL = 1.7, HIPS = [-0.25, 0.3, wheel.at[2]], LEAN = -11 * rad
  const sleeve = ([side, { wrist: [x, y, z] }]) => {
    const own = [0.262 * Math.sin(LEAN), 0.262 * Math.cos(LEAN) + 0.02, 0.108 * Math.sign(z)].map(v => v * TALL), c = Math.cos(wheel.tilt), s = Math.sin(wheel.tilt)
    const [dx, dy, dz] = own.map((v, k) => v + HIPS[k] - wheel.at[k]), from = [dx * c + dy * s, dy * c - dx * s, dz] // in the column's own space
    const wristAt = turned => { const a = turned * rad; return [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)] }
    const all = helm ?? [[0, 0]], far = Math.max(...all.map(([, turned]) => Math.hypot(...wristAt(turned).map((v, k) => v - from[k])))), stretch = Math.max(TALL, far * 1.03 / (ARM[0] + ARM[1])), long = ARM.map(v => v * stretch)
    const at = turned => { const { joint, end } = bent(from, wristAt(turned), long, [-0.1, -1, 0.75 * Math.sign(z)]); return { joint, up: swing([1, 0, 0], joint.map((v, k) => v - from[k])), low: swing([1, 0, 0], end.map((v, k) => v - joint[k])) } }
    const tube = (label, length, radii) => ({ name: `${name} driver ${label} ${side}`, shape: 'lathe', axis: 'x', smooth: true, profile: [[0.001, -radii[0] * 0.8], [radii[0] * 0.8, -radii[0] * 0.45], [radii[0], 0.02], [(radii[0] + radii[1]) / 2 * 1.02, length / 2], [radii[1], length - 0.01], [radii[1] * 0.75, length + radii[1] * 0.4], [0.001, length + radii[1] * 0.6]], ...plain('#2c3440') })
    const first = at(all[0][1])
    return [
      { name: `${name} driver arm ${side}`, at: from, ...(helm ? { move: { type: 'track', keys: helm.map(([t, turned]) => ({ at: t, turn: at(turned).up })) } } : { turn: first.up }), group: [tube('upper sleeve', long[0], [0.058, 0.047])] },
      { name: `${name} driver forearm ${side}`, at: first.joint, ...(helm ? { move: { type: 'track', keys: helm.map(([t, turned]) => { const now = at(turned); return { at: t, by: now.joint.map((v, k) => v - first.joint[k]), turn: now.low } }) } } : { turn: first.low }), group: [tube('sleeve', long[1], [0.047, 0.036])] }
    ]
  }
  const body = driver && person({ name: `${name} driver`, person: TALL, tall: 1, at: [HIPS[0], HIPS[1] - 0.1 * TALL, HIPS[2]], pose: 'drive', arms: false, top: 'jersey', mood: 'calm', skin: '#d8a47c', hair: { style: 'short', color: '#3a2a20' }, look: [0, 4], lids: 0.62, ...(typeof driver === 'object' && driver), colors: { top: '#2c3440', legs: '#23262d', boots: '#17181b', ...driver.colors } })
  return { name: `${name} inside`, group: [
    ...(body ? [body] : []),
    { name: `${name} cabin`, group: [...cabin.map(dress), { name: `${name} bulkhead`, shape: 'box', size: [0.03, 0.62, 1.36], at: [-0.9, 0.5, 0], round: 0.01, ...INSIDE['dark plastic'] }] },
    { name: `${name} column`, at: wheel.at, turn: [0, 0, wheel.tilt / rad], group: [
      { name: `${name} steering wheel`, ...track(turned => ({ turn: [turned, 0, 0] })), group: [...wheel.parts, ...(hands ? Object.values(both).flatMap(({ hand }) => hand) : [])].map(dress) },
      ...(hands ? Object.entries(both).flatMap(driver ? sleeve : each => [arm(each)]) : [])
    ] }
  ] }
}

/**
 * `lit: false`: its lamps are off; `beam: true` (the Solvane): its headlamps light the road; `smoked: true`: dark windows, for a car seen from outside; `rear: false`: only those at the back, whose light would redden the cabin in a view from a seat. `inside`: clear windows and the cabin behind them, with a steering wheel that turns with
 * the front wheels, `ratio` times as far, but never past the 80 degrees that hands can follow; `hands: false` leaves out the gloved hands that hold it.
 * `driver: true` (or fields of person()): somebody sits there and holds it; without, gloves and forearms alone, as the driver sees them.
 */
export function car (key, { name = CARS[key].title, ride, paint = CARS[key].paint, lit = true, beam = false, smoked = false, rear = true, inside = false, hands = true, driver = false, ratio = 9, ...rest } = {}) {
  const { body: whole, wheels } = read(key), coat = { color: paint, material: `paint:${paint}` }
  const dress = (part, own) => {
    const finish = part.name.split(', ')[1].replace(/ \d+$/, tail => (part.name.endsWith('tail lamp 2') ? tail : ''))
    const look = finish === 'paint' ? coat : { ...FINISH[finish] }
    if (look.material === 'glow' && (!lit || (!rear && finish.startsWith('tail')))) look.material = 'satin'
    return { ...part, ...look, name: `${own} ${part.name.split(', ')[1]}` }
  }
  // Seen into, it has the paint with openings in it, and panes for what was a dark lid.
  const body = inside ? [...whole.filter(part => !/, (paint|glass)( \d+)?$/.test(part.name)), ...within(key).paint, ...within(key).lenses] : whole
  const front = ride && ['front left', 'front right'].map(label => ride.wheels[label].steer.keys), helm = front?.[0].map((row, n) => [row.at, 80 * Math.tanh(-ratio * (row.turn[1] + front[1][n].turn[1]) / 160)])
  const cabin = inside ? [cockpit(key, name, helm, hands || Boolean(driver), driver), ...(smoked ? [0, 1, 2] : [0]).flatMap(layer => within(key).panes.map(part => ({ ...part, name: `${name} windows${layer ? ` tint ${layer}` : ''}`, at: [0, -0.003 * layer, 0], ...(smoked ? { color: '#0d1316', material: 'glass' } : { color: '#dfe9ea', material: 'clear-glass' }) })))] : []
  const shell = [...body.map(part => dress(part, name)), ...(key === 'solvane' ? headlamps({ name: `${name} headlamp`, paint, on: !lit ? 'off' : beam ? 'beam' : 'day' }) : []), ...(key === 'solvane' ? tail({ name: `${name} tail`, on: lit && rear }) : [])]
  // While it brakes a second, brighter set of the tail lamps stands a hair before the first.
  const rears = shell.filter(part => / (tail lamp|red)/.test(part.name) && !(key === 'solvane' && part.name.startsWith(`${name} tail lamp `) && part.shape === 'patch'))
  const stop = ride?.brakes && rear && (key === 'solvane' ? stopLights({ move: ride.brakes, name: `${name} stop`, more: rears.filter(part => / tail lamp/.test(part.name)) })
    : { name: `${name} stop lights`, move: ride.brakes, at: [-0.004, 0, 0], group: rears.map(part => ({ ...part, name: `${part.name} bright`, color: '#ff4a2c', material: 'glow' })) })
  const hang = 0.34 // the body leans and dives about a point a third of a metre up
  const wheel = ([which, { hub: [x, z, radius], rim, caliper }]) => {
    const move = ride?.wheels[which], label = name === 'Car' ? which : `${name} ${which}` // two cars in a scene: every name once
    return { name: `Wheel ${label}`, at: [x, radius, z], ...(move?.steer && { move: move.steer }), group: [
      { name: `Tyre ${label}`, ...(move && { move: move.spin }), group: rim.map(part => dress(part, `Wheel ${label}`)) },
      { name: `Caliper ${label}`, group: caliper.map(part => dress(part, `Caliper ${label}`)) }
    ] }
  }
  return once({ name, at: [0, 0, 0], ...(ride && { move: ride.car }), ...rest, group: [
    { name: `${name} body`, at: [0, hang, 0], ...(ride && { move: ride.body }), group: [{ name: `${name} shell`, at: [0, -hang, 0], group: [...shell, ...cabin, ...(stop ? [stop] : [])] }] },
    ...Object.entries(wheels).map(wheel)
  ] })
}
