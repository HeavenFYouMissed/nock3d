// skins.mjs — turns the entries of shell.mjs, windows.mjs, front.mjs, rear.mjs, sides.mjs and wheel.mjs into parts.
//
// An entry has a name, `of` (which finish) and one shape, in millimetres and degrees:
//   box: [x, y, z]              lathe: [[radius, along], …] about `axis`          plate: outline, with holes, depth, bevel
//   skin: { whole, both, as }   sheets of rows of points, sewn where they share points (a patch with `sheets`):
//       whole  rows that run from the car's side to its middle line; the other half is added here
//       both   a sheet on one side of the car, its mirror image added here          as   taken as it stands
// `pair: true`: the thing stands on both sides of the car, told once. `turns`: once for each of these angles about z.
const m = v => v / 1000, meter = list => list.map(p => Array.isArray(p) ? meter(p) : m(p))
const across = ([x, y, z]) => [x, y, -z]
/** A sheet seen in the car's middle plane; its rows run the other way, so its outer face stays outside. */
const mirrored = rows => rows.map(row => row.map(across)).reverse()

function shapeOf ({ box, lathe, axis, open, plate, holes, depth, bevel, round, skin, at, turn }) {
  const place = { ...(at && { at: meter(at) }), ...(turn && { turn }) }
  if (box) return { shape: 'box', size: meter(box), round: m(round ?? 0), ...place }
  if (lathe) return { shape: 'lathe', profile: meter(lathe), axis, ...(open && { open: true }), ...place }
  if (plate) return { shape: 'extrude', outline: meter(plate), ...(holes && { holes: meter(holes) }), depth: m(depth), bevel: m(bevel ?? 0), ...place }
  const sheets = [...(skin.whole ?? []).map(rows => rows.map(row => [...row, ...row.slice(0, -1).reverse().map(across)])), ...(skin.both ?? []).flatMap(rows => [rows, mirrored(rows)]), ...(skin.as ?? [])]
  return { shape: 'patch', sheets: meter(sheets), shell: 0.001, fine: 0.0003 }
}
const otherSide = ({ axis, outline, side, ...cut }) => axis === 'z' ? { ...cut, axis, outline, ...(side && { side: Array.isArray(side) ? [-side[1], -side[0]] : -side }) } : { ...cut, axis, side, outline: outline.map(([a, b]) => axis === 'y' ? [a, -b] : [-a, b]) }
/** The same part on the other side of the car. */
export function flipped (part) {
  const { sheets, at, turn, axis, profile, trim, ...rest } = part
  return { ...rest, ...(sheets && { sheets: sheets.map(mirrored) }), ...(at && { at: across(at) }), ...(turn && { turn: [-turn[0], -turn[1], turn[2]] }),
    ...(profile && { axis, profile: axis === 'z' ? profile.map(([r, h]) => [r, -h]).reverse() : profile }), ...(trim && { trim: trim.map(otherSide) }) }
}
/** `entries` → parts, each with `middle` told by `pick(entry)`: entries it answers false for are left out. */
export function partsOf (entries, look, prefix = '') {
  return entries.flatMap(entry => {
    const one = { name: prefix + entry.name, ...look(entry.of), ...shapeOf(entry) }
    if (entry.pair) return [{ ...one, name: `${one.name} left` }, { ...flipped(one), name: `${one.name} right` }]
    if (entry.turns) return entry.turns.map((turn, n) => ({ name: `${one.name} no. ${n + 1}`, turn: [0, 0, turn], group: [{ ...one, name: `${one.name} no. ${n + 1} itself` }] }))
    return [one]
  })
}
/** Skins of one look that stand still beside each other as one part: a car that is one of many things needs no name for every trim. */
export function joined (list, name = 'Trims') {
  const alike = new Map(), rest = []
  // A piece told once for each of many angles about z (a tread block, a spoke's edge) is turned here, so it can join in.
  const turned = part => { const [inner] = part.group ?? [], [a, b, c] = part.turn ?? []; if (part.group?.length !== 1 || !inner.sheets || inner.at || inner.turn || inner.trim || part.at || part.move || a || b || !c) return part
    const t = c * Math.PI / 180, [u, v] = [Math.cos(t), Math.sin(t)]; return { ...inner, name: part.name, sheets: inner.sheets.map(rows => rows.map(row => row.map(([x, y, z]) => [x * u - y * v, x * v + y * u, z]))) } }
  for (const part of list.map(turned)) {
    const { name: own, sheets, shape, ...look } = part
    if (part.group) rest.push({ ...part, group: joined(part.group, own) })
    else if (shape !== 'patch' || !sheets || part.trim || part.at || part.turn || part.move) rest.push(part)
    else { const key = JSON.stringify(look); alike.has(key) ? alike.get(key).push(part) : alike.set(key, [part]) }
  }
  let sets = 0
  const most = 5800, size = part => part.sheets.reduce((n, own) => n + own.reduce((m, row) => m + row.length, 0), 0)
  for (const parts of alike.values()) {
    let now = null, count = 0
    for (const part of parts) {
      if (now && count + size(part) <= most) { now.sheets.push(...part.sheets); count += size(part); if (!now.more++) now.name = `${name} set ${++sets}` } else { now = { ...part, sheets: [...part.sheets], first: part.name, more: 0 }; count = size(part); rest.push(now) }
    }
  }
  return rest.map(({ first, more, ...part }) => part)
}
