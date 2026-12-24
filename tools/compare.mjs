// compare.mjs — how far a model's surface is from a reference shape, measured both ways:
//   what was built too much or in the wrong place: from points on each part of the model to the nearest place of the reference;
//   what is missing or falls short: from points on each piece of the reference to the nearest place of the model.
// Points are spread evenly by area, each goes to the nearest point of a triangle, not of a corner. `worst` looks at the
// corners as well: the greatest distance is mostly at one.
import { areaOf, joined, readSurface, spread, treeOver } from './surface.mjs'

const LEAST = 150 // points on even the smallest part
/** A row of numbers with what each stands for in area → { average, p95, worst, share(limit) } */
function told (rows) {
  const all = rows.flatMap(({ found, area }) => found.map(d => [d, area / found.length])).sort((a, b) => a[0] - b[0]), whole = all.reduce((sum, [, w]) => sum + w, 0)
  let sum = 0, seen = 0, p95 = 0, share = 0
  for (const [d, w] of all) { sum += d * w; if (seen < 0.95 * whole) p95 = d; seen += w }
  return { average: whole ? sum / whole : 0, p95, area: whole, within: limit => { share = 0; for (const [d, w] of all) { if (d > limit) break; share += w } return whole ? share / whole : 1 } }
}

/** Every part of `from` against `to` → [{ name, average, p95, worst, at: where the worst is, area, within(limit) }] and `all` */
function oneWay (from, to, points) {
  const tree = to.tree, areas = from.map(({ flat }) => { let sum = 0; for (let o = 0; o < flat.length; o += 9) sum += areaOf(flat, o); return sum }), whole = areas.reduce((a, b) => a + b, 0)
  const rows = from.map(({ name, flat }, n) => {
    const found = [], row = { name, worst: 0, at: [0, 0, 0], to: [0, 0, 0], area: areas[n], found }
    const look = (x, y, z) => { const near = tree.nearest(x, y, z); if (near.distance > row.worst) { row.worst = near.distance; row.at = [x, y, z]; row.to = [...near.at] } return near.distance }
    spread(flat, Math.max(LEAST, Math.round(points * areas[n] / whole)), (x, y, z) => found.push(look(x, y, z)))
    let last = ''
    for (let i = 0; i < flat.length; i += 3) { const key = `${flat[i]},${flat[i + 1]},${flat[i + 2]}`; if (key !== last) look(flat[i], flat[i + 1], flat[i + 2]); last = key }
    return row
  })
  const worst = rows.reduce((a, b) => b.worst > a.worst ? b : a)
  return { rows: rows.map(row => ({ ...row, ...told([row]), found: undefined })), all: { ...told(rows), worst: worst.worst, at: worst.at, to: worst.to, part: worst.name } }
}

/**
 * `model`, `reference`: [{ name, flat }] (surface.mjs). `points`: how many each way. `only`: { a part of the model: a piece
 * of the reference }: these two are also held against each other alone, so that no neighbour can stand in for a part.
 * → { model: { rows, all }, reference: { rows, all }, pairs: [{ name, piece, average, p95, worst, at }] }
 */
export function compare (model, reference, { points = 60_000, only = {} } = {}) {
  const side = list => ({ list, tree: treeOver(joined(list.map(each => each.flat))) }), M = side(model), R = side(reference)
  const pairs = Object.entries(only).map(([name, piece]) => {
    const [a, b] = [[model, name], [reference, piece]].map(([list, want]) => { const mine = list.filter(each => each.name === want); if (!mine.length) throw new Error(`no part is named "${want}"`); return mine })
    const one = oneWay(a, side(b), 8000).all, two = oneWay(b, side(a), 8000).all, worse = one.worst > two.worst ? one : two
    return { name, piece, average: (one.average + two.average) / 2, p95: Math.max(one.p95, two.p95), worst: worse.worst, at: worse.at, area: two.area, within: limit => Math.min(one.within(limit), two.within(limit)) }
  })
  return { model: oneWay(model, R, points), reference: oneWay(reference, M, points), pairs }
}

const UNITS = { m: 1000, cm: 10, mm: 1 }
export function mmOf (unit = 'm') { if (!UNITS[unit]) throw new Error(`unit: ${Object.keys(UNITS).join(', ')} (what 1 is in the model)`); return UNITS[unit] }
export function sayCompare (result, { unit = 'm', within = 3, rows = 12 } = {}) {
  const mm = mmOf(unit), n = v => { const u = v * mm; return u < 0.05 ? '0' : u < 100 ? u.toFixed(1) : u.toFixed(0) }, spot = at => `(${at.map(v => Number(v.toFixed(unit === 'mm' ? 0 : 3))).join(', ')})`
  const line = (name, r) => `  ${name.slice(0, 44).padEnd(44)} ${[r.average, r.p95, r.worst].map(v => n(v).padStart(7)).join(' ')} ${(100 * r.within(within / mm)).toFixed(1).padStart(6)} %  ${spot(r.at)}`
  const head = `  ${''.padEnd(44)} average    95 %   worst  in ${within} mm  worst at`
  const block = (title, { rows: list, all }) => [title, head, line('all of it', all), ...[...list].sort((a, b) => b.p95 * Math.sqrt(b.area) - a.p95 * Math.sqrt(a.area)).slice(0, rows).map(r => line(r.name, r)), ...(list.length > rows ? [`  … and ${list.length - rows} more that matter less`] : [])]
  return [
    ...block('From the model to the reference (built too much, or in the wrong place), mm:', result.model),
    ...block('From the reference to the model (missing, or falls short), mm:', result.reference),
    ...(result.pairs.length ? ['Part against its own piece alone, both ways, the worse of the two, mm:', head, ...result.pairs.map(r => line(`${r.name} = ${r.piece}`, r))] : []),
    `In all: 95 % of the surface within ${n(Math.max(result.model.all.p95, result.reference.all.p95))} mm, on average ${n((result.model.all.average + result.reference.all.average) / 2)} mm, at worst ${n(Math.max(result.model.all.worst, result.reference.all.worst))} mm.`
  ].join('\n')
}

export { readSurface }
