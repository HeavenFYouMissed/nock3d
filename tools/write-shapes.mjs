// write-shapes.mjs — a measured model as model code of ours: every piece as the shape that says it with the fewest numbers
// (fit-shapes.mjs), named by where it is and what it is made of, in millimetres, one side only where the other mirrors it.
// The files it writes hold plain shapes to read, name and change by hand; skins.mjs beside them turns them into parts.
//   import { writeShapes } from './write-shapes.mjs'
import { apart, halved, shapesOf } from './fit-shapes.mjs'
import { measuringSheet } from './measuring-sheet.mjs'

const mm = v => { const n = Math.round(v * 1e4) / 10; return n === 0 ? 0 : n }, deg = v => { const n = Math.round(v * 100) / 100; return n === 0 ? 0 : n }
const row = (points, k = mm) => `[${points.map(p => `[${p.map(k).join(', ')}]`).join(', ')}]`
const sheet = rows => `[${rows.map(points => row(points)).join(',\n      ')}]`

/** One shape as text: { … }, with what it is made of and its numbers in mm and degrees. */
export function sayShape ({ name, finish, pair, shape, sheets, own, ...it }) {
  const head = `{ name: '${name}', of: '${finish}'${pair ? ', pair: true' : ''}${own ? `, turns: [${own.map(deg).join(', ')}]` : ''}, `
  const place = `at: [${(it.at ?? [0, 0, 0]).map(mm).join(', ')}]${it.turn?.some(v => Math.abs(v) > 0.004) ? `, turn: [${it.turn.map(deg).join(', ')}]` : ''}`
  if (shape === 'box') return `${head}box: [${it.size.map(mm).join(', ')}], ${place}${it.round > 2e-4 ? `, round: ${mm(it.round)}` : ''} }`
  if (shape === 'lathe') return `${head}lathe: ${row(it.profile)}, axis: '${it.axis}', ${place}${it.closed ? '' : ', open: true'} }`
  if (shape === 'extrude') return `${head}plate: ${row(it.outline)}, ${it.holes.length ? `holes: [${it.holes.map(hole => row(hole)).join(', ')}], ` : ''}depth: ${mm(it.depth)}, ${it.bevel > 1e-4 ? `bevel: ${mm(it.bevel)}, ` : ''}${place} }`
  const parts = pair || own ? { as: sheets } : halved(sheets)
  return `${head}skin: { ${Object.entries(parts).filter(([, list]) => list.length).map(([key, list]) => `${key}: [\n    ${list.map(sheet).join(',\n    ')}]`).join(',\n    ')} } }`
}

const minus = (a, b) => a.map((v, k) => v - b[k])
/** Pieces that are one and the same turned about the z axis → [[piece number, [degrees, …]], …] */
function turnedCopies (list, off = 4e-4) {
  const out = [], gone = new Set(), points = list.map(piece => piece.of.flatMap(({ positions }) => { const p = []; for (let i = 0; i < positions.length; i += 3) p.push(positions.slice(i, i + 3)); return p })), key = piece => `${piece.triangles} ${piece.of.map(each => each.material).join()}`
  const mid = list.map((_, i) => points[i].reduce((sum, p) => sum.map((v, k) => v + p[k] / points[i].length), [0, 0, 0]))
  list.forEach((piece, i) => {
    if (gone.has(i)) return
    const turns = [0]
    if (Math.hypot(mid[i][0], mid[i][1]) > 0.005) list.forEach((other, j) => {
      if (j <= i || gone.has(j) || key(other) !== key(piece) || Math.abs(mid[i][2] - mid[j][2]) > off || points[i].length !== points[j].length) return
      const a = Math.atan2(mid[j][1], mid[j][0]) - Math.atan2(mid[i][1], mid[i][0]), [c, s] = [Math.cos(a), Math.sin(a)], every = Math.max(1, Math.floor(points[i].length / 60))
      if (points[i].every(([x, y, z], n) => n % every || points[j].some(q => Math.hypot(...minus(q, [c * x - s * y, s * x + c * y, z])) < off))) { gone.add(j); turns.push((a * 180 / Math.PI + 360) % 360) }
    })
    out.push([i, turns])
  })
  return out
}

/** `pieces`: as openGlb gives them (one node). `where(middle, size)` → which group it goes to. `turned`: look for copies round z. */
export function writeShapes (pieces, finish, { off = 0.003, fine = 8e-4, where = () => 'Part', turned = false } = {}) {
  const list = apart(pieces), rows = measuringSheet(pieces, finish, { every: 0.5 }), out = [], count = new Map()
  const use = turned ? turnedCopies(list) : list.map((_, i) => [i, null])
  for (const [i, turns] of use) {
    const { size, middle, mirrorOf } = rows[i]; if (mirrorOf && !turned) continue
    const pair = !turned && rows.some(other => other.mirrorOf === i + 1), place = where(middle, size, i + 1)
    for (const shape of shapesOf(list[i], Math.min(off, Math.max(...size) < 0.12 ? fine : Math.max(...size) < 0.4 ? 2 * fine : off))) {
      // A box that sits across the middle line stands square to it: half a degree of a fitted turn would sink one end of a number plate.
      if (shape.shape === 'box' && !turned && Math.abs(shape.at?.[2] ?? 1) < 6e-4 && shape.turn && Math.abs(shape.turn[0]) < 0.6 && Math.abs(shape.turn[1]) < 0.6) { shape.turn = [0, 0, shape.turn[2]]; shape.at = [shape.at[0], shape.at[1], 0] }
      const label = `${place} ${finish(shape.material).replace(/ \d+$/, '')}`, n = (count.get(label) ?? 0) + 1; count.set(label, n)
      out.push({ group: place, piece: i + 1, middle, size, name: `${label}${n > 1 ? ` ${n}` : ''}`, finish: finish(shape.material), pair, ...(turns?.length > 1 ? { own: turns } : {}), ...shape })
    }
  }
  return out
}
