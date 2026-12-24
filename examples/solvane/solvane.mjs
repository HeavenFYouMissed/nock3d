// solvane.mjs — the Solvane S as code: measured piece by piece (tools/measuring-sheet.mjs), written down as skins, plates, boxes
// and turned shapes, and put together so that its doors, bonnet and engine lid open and its wheels roll and steer.
//   solvane({ name, ride, paint, lamps: 'off' | 'day' | 'beam', open, bare, plain })
// `plain`: a cabin of simple shapes, 170,000 triangles less.
// `ride`: what drive() returns for SOLVANE. `open`: how far things are open, 0 to 1, as { doors, bonnet, lid }, each a number or
// [[second, share], …]. `bare`: only what was measured, uncut under the glass, for `nock3d compare`. Metres; front +x, right +z.
import { widthOf, words } from '../../helpers/letters.mjs'
import brakes from './brakes.mjs'
import doors from './doors.mjs'
import front from './front.mjs'
import { doorCard } from './door-card.mjs'
import { doorFrame, doorPlug, POST_FOOT } from './door-frame.mjs'
import { cabin, engine, lip, luggage } from './inside.mjs'
import { headlamps, LAMP_CUT } from './lamp.mjs'
import lids from './lids.mjs'
import rear from './rear.mjs'
import shell, { BONNET, DOOR, DOOR_GLASS, ENGINE_LID } from './shell.mjs'
import sides from './sides.mjs'
import { flipped, partsOf } from './skins.mjs'
import { layer, LIP, stopLights, tail } from './tail.mjs'
import wheel from './wheel.mjs'
import windows from './windows.mjs'

/** Its wheels, [x, z, radius], and its springs, for drive(). */
export const SOLVANE = { roll: 4, dive: 2.4, wheels: { 'front left': [1.202, -0.84329, 0.33984], 'front right': [1.202, 0.84329, 0.33984], 'rear left': [-1.338, -0.84329, 0.35183], 'rear right': [-1.338, 0.84329, 0.35183] } }

const satin = color => ({ color, material: 'satin' }), glowing = (color, bright) => ({ color, material: 'glow', lamp: { bright } }), dark = { color: '#17181b', material: 'matte' }
const looks = (paint, lit, tails) => ({
  paint: { color: paint, material: `paint:${paint}` }, glass: { color: '#8d9da2', material: 'clear-glass' }, tyre: { color: '#17181a', material: 'rubber' }, 'grey trim': { color: '#1b1c1f', material: 'rubber' },
  'dark trim': satin('#1c1e21'), graphite: satin('#414348'), rim: { color: '#636971', material: 'metal' }, alloy: { color: '#a6a9af', material: 'steel' }, chrome: { color: '#c8c9ca', material: 'chrome' },
  orange: satin('#df4121'), red: satin('#8e0f14'), blue: satin('#277bc2'), yellow: satin('#f9d037'), plate: { color: '#f5f2e9', material: 'matte' }, grey: { color: '#84817e', material: 'matte' }, 'grey 2': { color: '#565554', material: 'matte' },
  'tail lamp': layer(tails, 'mid'), 'tail lamp 2': layer(tails, 'mid'), 'head lamp': lit ? glowing('#eef4ff', 0.05) : satin('#dde3e8')
})
const m = list => list.map(([a, b]) => [a / 1000, b / 1000]), both = cut => [cut, ...flipped({ trim: [cut] }).trim]
// ---- where the skin is cut. The side glass ahead of the pillar goes with the door.
/** The same cut with the straight ends under the windscreen's posts in it: each hangs on the outline by a line without width, as a part takes eight cuts. */
const withFeet = cut => ({ ...cut, outline: [1, -1].reduce((outline, s) => {
  const foot = POST_FOOT.map(([x, z]) => [x, z * s]), gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), [, i, k] = outline.flatMap((p, i) => foot.map((q, k) => [gap(p, q), i, k])).sort((a, b) => a[0] - b[0])[0]
  return [...outline.slice(0, i + 1), ...foot.slice(k), ...foot.slice(0, k + 1), ...outline.slice(i)]
}, cut.outline) })
const PILLAR = y => -0.43 - (y - 0.905) * 0.27
/** The free edge of the door's glass, along the pillar. */
const FREE = [[-0.426, 0.9, 0.829], [-0.44, 0.95, 0.808], [-0.452, 1, 0.786], [-0.465, 1.05, 0.764], [-0.479, 1.1, 0.74], [-0.492, 1.15, 0.713], [-0.507, 1.204, 0.677]]
const GLASS = [[PILLAR(0.8), 0.8], [PILLAR(1.3), 1.3], [0.75, 1.3], [0.75, 0.8]]
/** The bonnet's outline with its back edge dipping as the skin does there, [z, y]. */
const DIP = [[510, 803], [480, 796.4], [440, 788.5], [400, 782.3], [360, 779], [300, 778.4], [200, 779.9], [0, 782.6]], behind = BONNET.findIndex(([x, z], i) => x < 890 && BONNET[i + 1][1] < 0) + 1
const HOOD = [...BONNET.slice(0, behind), ...[...DIP, ...DIP.slice(0, -1).reverse().map(([z, y]) => [-z, y])].map(([z, y]) => [885.2, z, y - 2]), ...BONNET.slice(behind)]
/** The turned-in edge over the tail lamps, a seal of its own. */
const under = { axis: 'x', outline: LIP, side: [-2.4, -1.9] }
/** The door's skin goes on over its shoulder, up to the glass. */
const REAR = DOOR.findIndex(([x], i) => i && x < 0 && DOOR[i - 1][0] > 0), leaf = [...m(DOOR.slice(0, REAR)), [0.6, 1], [-0.45, 1], ...m(DOOR.slice(REAR))]
const side = { axis: 'z', outline: leaf, side: 1 }, top = { axis: 'y', outline: m(BONNET), side: [0.5, 1.05] }, back = { axis: 'y', outline: m(ENGINE_LID), side: [0.8, 1.05] }
/** The hole for the door's glass, ahead of the pillar: the skin goes 4 mm in under the frame round the glass, so that it shuts tight. */
const pane = { axis: 'z', side: 1, outline: (() => { const mid = [-0.1, 1.03], out = m(DOOR_GLASS).map(([x, y]) => { const l = Math.hypot(x - mid[0], y - mid[1]); return [x - (x - mid[0]) / l * 0.004, y - (y - mid[1]) / l * 0.004] }), ahead = out.filter(([x, y]) => x > PILLAR(y)), last = ahead.findIndex(([, y], i) => i && y < 0.95 && ahead[i - 1][1] > 1.1); return [...ahead.slice(0, last), [PILLAR(1.204), 1.204], [PILLAR(0.89), 0.89], ...ahead.slice(last)] })() }

/** Its name on the tail, letters that lean; the tail is almost flat there and leans too. */
const badge = look => {
  const high = 0.032, font = 'nock', whole = 'SOLVANE S', wide = widthOf(whole, high, { font }), leaning = svg => svg.replace(/(-?\d+) ?(-?\d+)/g, (_, x, y) => ` ${Math.round(10 * (Number(x) - Number(y) * 0.2)) / 10} ${y}`)
  return { name: 'Rear name', at: [-2.2565, 0.563, 0], turn: [0, -90, 0], group: [{ name: 'Rear name board', turn: [-12, 0, 0], group: [['SOLVANE', 'rim', -wide / 2], ['S', 'plate', wide / 2 - widthOf('S', high, { font })]].map(([text, stuff, x]) => {
    const line = words(text, { name: `Rear name ${text}`, font, high, at: [x, -high / 2, 0], thick: 0.007, ...look[stuff] }); return { ...line, svg: leaning(line.svg) }
  }) }] }
}
/** The doors' glass is smoked, so that one sees it when a door stands open. */
const TINT = { color: '#2a3338', material: 'glass' }
/** The rim of a pane that is one sheet, [x, z], drawn in by `by`: the skin runs on under the glass, so it is cut there. */
function rim (part, by) {
  const [rows] = part.sheets, loop = [...rows[0], ...rows.slice(1).map(row => row.at(-1)), ...rows.at(-1).slice(0, -1).reverse(), ...rows.slice(1, -1).map(row => row[0]).reverse()].map(p => [p[0], p[2]])
  const mid = [0, 1].map(k => loop.reduce((sum, p) => sum + p[k], 0) / loop.length)
  return loop.map(p => { const l = Math.hypot(p[0] - mid[0], p[1] - mid[1]) || 1; return [0, 1].map(k => p[k] - (p[k] - mid[k]) / l * by) })
}
/** The strip under the door's glass: on the roof's skin as measured, but it goes with the door. */
const sill = { axis: 'z', side: 1, outline: [[-0.45, 0.7], [-0.45, 0.97], [0.61, 0.9], [0.61, 0.7]] }
const quarter = { axis: 'z', side: 1, outline: m(DOOR_GLASS).filter(([x, y]) => x < PILLAR(y) - 0.03).map(([x, y]) => { const mid = [-0.75, 1.0], l = Math.hypot(x - mid[0], y - mid[1]); return [x - (x - mid[0]) / l * 0.014, y - (y - mid[1]) / l * 0.014] }) }
/** What the shoulders close over in the skin as it was measured: the cabin, and the shelf behind it. */
const well = { axis: 'y', side: [0.7, 1], outline: [[0.9, 0], [0.88, 0.3], [0.8, 0.5], [0.66, 0.63], [0.6, 0.77], [-0.98, 0.77], [-1.1, 0.6], [-1.47, 0.44], [-1.49, 0], [-1.47, -0.44], [-1.1, -0.6], [-0.98, -0.77], [0.6, -0.77], [0.66, -0.63], [0.8, -0.5], [0.88, -0.3]] }
/** Where the windscreen stands on the body, [x, z], and the dark of what is seen under it. */
const FOOT = [[1.01, 0], [1.002, 0.1], [0.98, 0.2], [0.943, 0.3], [0.89, 0.4], [0.825, 0.5], [0.745, 0.6], [0.65, 0.7], [0.6, 0.76], [0.5, 0.77]], within = { color: '#222226', material: 'matte' }
/** How far the wheel in the cabin turns, [[second, degrees to the right], …], when the front wheels steer. */
const helm = ride => { const [a, b] = ['front left', 'front right'].map(label => ride?.wheels[label].steer?.keys); return a && a.map(({ at, turn }, n) => [at, -6 * (turn[1] + b[n].turn[1])]) }
/** Turns with its hinge: `open` a share, [[second, share], …] or { press: a name, or several }: it opens to a press on itself or on one of those. `turn`: wide open. */
function hinged (name, at, turn, open, group) {
  const by = share => turn.map(v => v * share), inner = [{ name: `${name} itself`, at: at.map(v => -v), group }]
  if (Array.isArray(open)) return { name, at, move: { type: 'track', keys: open.map(([t, share]) => ({ at: t, turn: by(share) })) }, group: inner }
  if (open?.press) { const k = turn.findIndex(Boolean); return { name, at, move: { type: 'pivot', axis: 'xyz'[k], angle: turn[k], period: 1.3, press: [name, ...[open.press].flat()] }, group: inner } }
  return { name, at, ...(open && { turn: by(open) }), group: inner }
}

export function solvane ({ name = 'Solvane', ride, paint = '#5d6a78', lamps = 'day', brake = false, open = {}, bare = false, plain = false, fine, ...rest } = {}) {
  const tails = brake ? 'brake' : lamps === 'off' ? 'off' : 'drive', LOOK = looks(paint, lamps !== 'off', tails), look = of => LOOK[of] ?? satin('#55585c'), coat = LOOK.paint
  const every = [...shell, ...doors, ...lids, ...windows, ...front, ...rear, ...sides], parts = partsOf(every.map(entry => ({ ...entry, group: undefined })), look)
  const called = pattern => parts.filter(part => pattern.test(part.name)), used = new Set(), take = pattern => { const list = called(pattern).filter(part => !used.has(part)); list.forEach(part => used.add(part)); return list }
  const cut = (part, ...trim) => ({ ...part, trim })
  const [skin] = take(/^Shell paint$/), [roof] = take(/^Shell paint 2$/), glazing = take(/^Side (window|alloy (right|left)$)/)
  const panes = [/^Windscreen glass$/, /^Rear window glass$/].map(name => ({ axis: 'y', side: [0.75, 1.4], outline: rim(called(name)[0], 0.014) }))
  const inn = one => ({ ...one, keep: 'inside' }), out = one => ({ ...one, keep: 'outside' })

  // ---- doors: skin, glass, mirror, handle; a lining a hand's breadth behind, and the edge between them
  const right = (x, y, z) => [x, y, z], group = { front: [0.61, 0, 0.86] }
  const doorOf = label => {
    const s = label === 'right' ? 1 : -1, over = one => s > 0 ? one : flipped(one)
    const own = [
      { ...cut(skin, { ...inn(side), side: s }, ...(bare ? [] : [out(plain ? well : withFeet(well))])), name: 'Door skin' },
      { ...cut(skin, { ...inn(side), side: s }, out(well)), name: 'Door lining', at: [0, 0, -0.062 * s], ...dark },
      { ...cut(roof, { ...inn(sill), side: s }, { ...out(pane), side: s }), name: 'Door sill' },
      over(lip('Door edge', DOOR, right, [[2, 0], [3, 8], [6, 60], [30, 64]], dark)),
      ...glazing.filter(part => part.name.endsWith(label)).map(part => ({ ...cut(part, inn({ ...pane, side: s, outline: GLASS })), name: part.name.replace(/^Side (window)?/, 'Door $1'), ...(/glass/.test(part.name) && !bare && TINT) })),
      { name: 'Door window rim', shape: 'tube', path: FREE.map(([x, y, z]) => [x, y, z * s]), radius: 0.0055, ...LOOK['dark trim'] },
      ...(bare ? [] : plain ? [{ name: 'Door pull', shape: 'box', size: [0.34, 0.035, 0.04], at: [-0.05, 0.62, 0.845 * s], round: 0.014, color: '#7d4c2a', material: 'satin' }] : [...doorCard(label), doorPlug(label)]),
      ...take(new RegExp(`^((Door|Mirror) (?!gap).*|Side dark trim( 2)?) ${label}$`))
    ]
    return hinged(`Door ${label}`, [group.front[0], 0, group.front[2] * s], [0, 62 * s, 0], open.doors, own.filter(part => !bare || !/lining|edge|pull|sill|window rim/.test(part.name)).map(part => ({ ...part, name: part.name.endsWith(label) ? part.name : `${part.name} ${label}` })))
  }
  // the middle of the frame round the right door's glass
  const frameRound = (glazing.find(part => part.name === 'Side window dark trim right')?.sheets[0] ?? []).map(ring => [0, 1, 2].map(k => ring.slice(1).reduce((sum, p) => sum + p[k], 0) / (ring.length - 1)))
  const leaves = [doorOf('right'), doorOf('left')]
  const flat = (x, z, y) => [x, y, z]
  const lid = (title, loop, how, more) => [{ ...cut(skin, inn(how)), name: `${title} skin` }, { ...cut(skin, inn(how)), name: `${title} lining`, at: [0, -0.022, 0], ...dark }, lip(`${title} edge`, loop, flat, [[2, 0], [3, 6], [6, 22], [12, 26]], dark), ...more].filter(part => !bare || !/ (lining|edge)$/.test(part.name))
  const bonnet = hinged('Bonnet', [0.9, 0.79, 0], [0, 0, 58], open.bonnet, lid('Bonnet', HOOD, top, take(/^(Bonnet (?!gap)|Front (alloy|dark trim 3|dark trim 5|plate)$)/)))
  const hatch = hinged('Engine lid', [-1.62, 0.93, 0], [0, 0, -52], open.lid, lid('Engine lid', ENGINE_LID, back, take(/^(Engine lid (?!gap)|Wing)/)))
  const hollow = [ // the door frames are open at the top, where the glass goes
    ...['right', 'left'].map(label => { const jamb = cut(lip(`Door frame ${label}`, DOOR, right, [[-2, 4], [2, 10], [10, 70], [34, 92], [40, 150]], dark), { axis: 'z', keep: 'outside', outline: [[-0.7, 0.8], [-0.7, 1], [0.6, 1], [0.6, 0.76], [-0.443, 0.76], [-0.443, 0.8]] }); return label === 'right' ? jamb : flipped(jamb) }),
    lip('Bonnet frame', HOOD, flat, [[-2, 4], [2, 8], [12, 26], [28, 34]], coat), lip('Engine lid frame', ENGINE_LID, flat, [[-2, 4], [2, 8], [14, 30], [40, 40], [44, 420]], dark),
    // the skins one sees from inside about the windscreen, its pillars and its foot, dark there
    ...(plain ? [] : [
      ...['right', 'left'].flatMap(label => doorFrame(label, frameRound)),
      { ...cut(roof, { axis: 'y', keep: 'inside', outline: [[-0.12, -0.9], [1.2, -0.9], [1.2, 0.9], [-0.12, 0.9]] }, out(withFeet(panes[0])), ...both(out(pane)), ...both(out(sill))), name: 'Roof lining ahead', at: [-0.004, -0.004, 0], ...within },
      { ...cut(skin, { axis: 'y', keep: 'inside', side: [0.7, 1], outline: [...FOOT, ...FOOT.slice(1).reverse().map(([x, z]) => [x, -z])] }, out(withFeet(well))), name: 'Body lining ahead', at: [0, 0.003, 0], ...within }
    ]),
    ...cabin({ wheel: helm(ride), plain }), ...luggage(BONNET), ...engine()
  ]
  const lampsIn = [...headlamps({ on: lamps, paint }), ...tail({ on: tails })]
  if (ride?.brakes) lampsIn.push(stopLights({ move: ride.brakes, name: `${name} stop`, more: called(/^Engine lid tail lamp/) }))
  const body = [
    { ...cut(skin, ...both(LAMP_CUT), ...both(out(side)), out(top), out(back), out(under), ...(bare ? [] : [out(plain ? well : withFeet(well))])), name: 'Body skin' }, { ...cut(skin, inn(under)), name: 'Rear seal', color: '#0e0f11', material: 'matte' }, { ...(bare ? roof : cut(roof, ...both(out(pane)), ...both(out(sill)), ...both(out(quarter)), ...panes.map((one, i) => out(i || plain ? one : withFeet(one))))), name: 'Roof skin' },
    ...glazing.map(part => ({ ...cut(part, out({ ...pane, side: part.name.endsWith('right') ? 1 : -1, outline: GLASS })), name: part.name.replace(/^Side (window)?/, 'Quarter $1') })),
    ...parts.filter(part => !used.has(part) && part !== skin && part !== roof && !glazing.includes(part)), ...(bare ? [] : [badge(look)]), ...leaves, bonnet, hatch, ...(bare ? [] : hollow), ...lampsIn
  ]
  // ---- wheels: what turns, and the brake that only steers with it
  const rolling = partsOf(wheel, look), stopping = partsOf(brakes, look).filter(part => !/ left$/.test(part.name))
  const [fx, fz, fr] = SOLVANE.wheels['front right'], [rx, rz, rr] = SOLVANE.wheels['rear right']
  const wheels = Object.entries(SOLVANE.wheels).map(([which, [x, z, r]]) => {
    const move = ride?.wheels[which], grown = r / fr, rearOne = which.startsWith('rear'), s = Math.sign(z), called = list => list.map(function rename (part) { return { ...part, name: `${part.name} ${which}`, ...(part.group && { group: part.group.map(rename) }) } })
    const [bx, bz, br] = rearOne ? [rx, rz, rr] : [fx, fz, fr], brake = stopping.filter(part => part.name.startsWith(rearOne ? 'Brake rear' : 'Brake front')).map(part => s > 0 ? part : flipped(part))
    return { name: `Wheel ${which}`, at: [x, r, z], ...(move?.steer && { move: move.steer }), group: [
      { name: `Tyre ${which}`, ...(move && { move: move.spin }), group: [{ name: `Tyre ${which} itself`, scale: [grown, grown, 1], ...(s < 0 && { turn: [0, 180, 0] }), group: called(rolling) }] },
      { name: `Caliper ${which}`, at: [-bx, -br, -bz * s], group: called(brake) }
    ] }
  })
  const hang = 0.34
  // `fine`: a car that is one of many things in a scene need not be drawn to a third of a millimetre.
  const far = (a, b) => Math.hypot(...a[0].map((v, k) => v - b[0][k])), two = (a, b) => far(a[2], b[0]) < far(a[0], b[2]) ? [a[0], a[1], b[2]] : [b[0], a[1], a[2]] // two stitches as one long one
  const long = sheets => sheets.flatMap((one, i) => i % 2 ? [] : [sheets[i + 1] ? two(one, sheets[i + 1]) : one])
  const coarser = part => ({ ...part, ...(fine && /stitches|seams/.test(part.name) && part.sheets && { sheets: long(part.sheets) }), ...(fine && part.shape === 'patch' && { fine }), ...(part.group && { group: part.group.map(coarser) }) })
  const made = { name, ...(ride && { move: ride.car }), ...rest, group: [
    { name: `${name} body`, at: [0, hang, 0], ...(ride && { move: ride.body }), group: [{ name: `${name} shell`, at: [0, -hang, 0], group: body }] }, ...wheels
  ] }
  return fine ? coarser(made) : made
}
