// streams.mjs — moving stuff along a path, in one line.
//
// A model explaining a pump, a circuit or an engine needs the water, the current or the air to be seen going round,
// and a few loose balls on a flow read as decoration. A stream is written as one part,
//   { "name": "Coolant", "stream": "water", "path": [[x, y, z], …], "count": 12 }
// and read (schema.mjs normalizeFigure, like a kit) as a group of two plain parts: the way it runs (a faint tube, so the
// route reads even between travellers) and a steady train of small things on it, turned along the path, evenly spaced,
// in the look of what they are. Everything after reading is the figure's usual flow motion (build.mjs, motion.mjs).
// The stream's own fields stay on the group, so reading the figure again builds it afresh (an edit to its count).

/** What a stream can carry, each with how its travellers and its path look. */
export const STREAMS = Object.freeze({
  water: { shape: 'capsule', color: 'water', material: 'water', guide: { color: '#a9cde3', material: 'glass' }, long: 2.4 },
  air: { shape: 'sphere', color: 'white', material: 'matte', guide: { color: '#dfe8ef', material: 'glass' }, long: 1 },
  current: { shape: 'sphere', color: '#ffd24a', material: 'glow', guide: { color: 'copper', material: 'metal' }, long: 1 },
  data: { shape: 'box', color: '#5fd3ff', material: 'glow', guide: { color: '#2b3340', material: 'dark' }, long: 1 },
  heat: { shape: 'capsule', color: '#ff7a3a', material: 'glow', guide: { color: '#ffd2b8', material: 'glass' }, long: 2 }
})
export const STREAM_KINDS = Object.freeze(Object.keys(STREAMS))

const length = path => path.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]) : 0, 0)
const round = v => Math.round(v * 1000) / 1000
const slug = text => String(text).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 34)

/**
 * A stream as written → its group: { stream, path, count, period, radius, …the usual fields, group: [path, travellers] }.
 * The travellers' size follows the path's length unless `radius` says (about one hundredth of it), their speed is one
 * steady pace round the whole path (`period` seconds a lap; by default a lap takes longer the longer the path).
 */
export function streamGroup (node, name) {
  const style = STREAMS[node.stream]
  const { stream, path, count = 12, period, radius, color, material, group: _old, shape: _shape, name: _name, ...rest } = node
  const long = length(path)
  const r = radius ?? Math.round(Math.min(0.6, Math.max(0.03, long * 0.011)) * 1000) / 1000
  const lap = period ?? round(Math.min(30, Math.max(3, count * 0.6)))
  const id = slug(name) || stream
  const traveller = style.shape === 'capsule'
    ? { shape: 'capsule', radius: r, length: round(r * style.long) }
    : style.shape === 'box' ? { shape: 'box', size: [round(r * 1.7), round(r * 1.7), round(r * 1.7)], round: round(r * 0.3) } : { shape: 'sphere', radius: round(r * 1.1) }
  return {
    stream,
    name,
    path,
    ...(node.count !== undefined ? { count } : {}),
    ...(period !== undefined ? { period } : {}),
    ...(radius !== undefined ? { radius } : {}),
    ...(color !== undefined ? { color } : {}),
    ...(material !== undefined ? { material } : {}),
    ...rest,
    group: [
      { id: `${id}-path`, name: `${name} path`, shape: 'tube', path: path.map(p => [...p]), radius: round(r * 0.42), color: style.guide.color, material: style.guide.material, wire: 'none' },
      { id: `${id}-flow`, name: `${name} flow`, ...traveller, color: color ?? style.color, material: material ?? style.material,
        move: { type: 'flow', path: path.map(p => [...p]), count: Math.min(24, count), period: lap, align: true } }
    ]
  }
}
