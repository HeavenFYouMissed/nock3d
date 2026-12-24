// closed.mjs — is a thing shut all the way round? Looks out from inside it in very many directions, and says where daylight comes
// in between two parts. Glass counts as shut. What is seen is what is drawn: a skin's back, which is not drawn, shuts nothing.
import { buildAssembly } from './assembly.mjs'
import { buildTree, joinTrees, makeWorld } from '../viewer/web/world.mjs'

const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a); return a.map(v => v / l) }
const namesOf = item => item.name.split(' / ').slice(1)

/** Every copy of the items that `keep`, as one tree whose rays go through what is not drawn: { see(eye, way) → { distance, part } | null, world, list }. */
export function sight ({ items, shapes }, keep) {
  const trees = new Map(), list = [], placed = []
  const shown = mesh => !mesh || (mesh.visible && shown(mesh.parent))
  for (const item of items) {
    if (item.backdrop || !shown(item.solid) || !keep(item)) continue
    if (!trees.has(item.shape)) {
      const { place, index } = shapes.get(item.shape), n = Math.floor((index?.length ?? place.length / 3) / 3) * 3
      trees.set(item.shape, buildTree(Float32Array.from({ length: n * 3 }, (_, i) => place[(index ? index[Math.floor(i / 3)] : Math.floor(i / 3)) * 3 + i % 3])))
    }
    for (let c = 0; c < item.solid.count; c++) {
      const a = item.world, b = item.copies.subarray(c * 16, c * 16 + 16), m = Float64Array.from({ length: 16 }, (_, i) => { const r = i % 4, o = i - r; return a[r] * b[o] + a[r + 4] * b[o + 1] + a[r + 8] * b[o + 2] + a[r + 12] * b[o + 3] })
      const det = m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2])
      if (Math.abs(det) < 1e-15) continue
      placed.push({ tree: trees.get(item.shape), world: m, part: list.length })
      list.push({ name: namesOf(item).find(Boolean) ?? 'a part without a name', names: namesOf(item), both: [item.solid.material].flat().some(each => each?.side === 2), flip: det < 0 })
    }
  }
  const world = makeWorld(joinTrees(placed))
  function see (eye, way) {
    let gone = 0
    for (let n = 0; n < 200; n++) {
      const from = add(eye, way, gone), hit = world.ray(...from, ...way)
      if (!hit) return null
      const part = list[hit.part]
      if (part.both || hit.front !== part.flip) return { distance: gone + hit.distance, part: hit.part }
      gone += hit.distance + 1e-6
    }
    return null
  }
  return { see, world, list }
}

/** Places to look out from, spread over a box: in the open, and with something round them nearly everywhere. */
function eyesIn (view, low, high, wanted) {
  const ways = Array.from({ length: 200 }, (_, i) => { const y = 1 - (i + 0.5) / 100, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [r * Math.cos(a), y, r * Math.sin(a)] })
  const size = far(low, high), free = [], N = 6
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) {
    const p = [i, j, k].map((n, axis) => { const grow = (high[axis] - low[axis]) * 0.2; return low[axis] - grow + (high[axis] - low[axis] + 2 * grow) * n / N })
    let near = Infinity, shut = 0
    for (const way of ways) { const any = view.world.ray(...p, ...way); if (any) near = Math.min(near, any.distance); if (view.see(p, way)) shut++ }
    if (near > size * 0.03 && shut >= ways.length * 0.6 && !view.world.inside(...p)) free.push({ p, shut })
  }
  if (!free.length) return []
  const most = Math.max(...free.map(each => each.shut)), good = free.filter(each => each.shut >= most - ways.length * 0.12), picked = [good.find(each => each.shut === most).p]
  while (picked.length < Math.min(wanted, good.length)) picked.push(good.map(({ p }) => ({ p, d: Math.min(...picked.map(q => far(p, q))) })).reduce((a, b) => b.d > a.d ? b : a).p)
  return picked
}

/**
 * `from`: a part to look out from (its place and round it) or [x, y, z]; `of`: the thing that should be shut (else the outermost
 * group `from` is in); `time`; `wide`: from this width on it is an opening, not a crack (else 1.5 % of the thing's size); `but`: names to leave out.
 * → { of, eyes, wide, cracks: [{ between: [a, b], at, long, width }], beside: [same, at parts round an opening], open: [same] },
 * in the model's units, the longest first.
 */
export async function findDaylight (model, { from, of, time = 0, wide, but = [], eyes: wanted = 6 } = {}) {
  const built = await buildAssembly(model), low = v => v.toLowerCase()
  try {
    built.pose(time)
    const having = name => built.items.filter(item => namesOf(item).some(each => each && low(each) === low(name)))
    const start = typeof from === 'string' ? having(from) : null
    for (const [name, list] of [[from, start], [of, of && having(of)]]) if (list && !list.length) throw new Error(`no part is named "${name}"`)
    of ??= start && namesOf(start[0]).filter(Boolean).at(-1)
    const view = sight(built, item => !of || namesOf(item).some(each => each && low(each) === low(of)))
    const box = parts => {
      const a = [Infinity, Infinity, Infinity], b = a.map(v => -v), { tri, parts: whose, count } = view.world
      for (let i = 0; i < count; i++) if (parts(whose[i])) {
        for (let k = 0; k < 9; k++) { a[k % 3] = Math.min(a[k % 3], tri[i * 9 + k]); b[k % 3] = Math.max(b[k % 3], tri[i * 9 + k]) }
      }
      return [a, b]
    }
    const size = far(...box(() => true)), limit = wide ?? size * 0.015
    const eyes = start ? eyesIn(view, ...box(n => view.list[n].names.some(each => each && low(each) === low(from))), wanted) : [from]
    if (!eyes.length) throw new Error(`nowhere to look out from round "${from}": give a place inside, --from x,y,z`)
    const points = eyes.flatMap((eye, n) => lookOut(view, eye, limit).map(each => ({ ...each, eye: n })))
    const skip = new Set(but.map(low)), left = points.filter(({ ends }) => !ends.some(part => view.list[part].names.some(each => each && skip.has(low(each)))))
    // From this width on it is an opening. What is narrow beside one, as the eye sees it, belongs to it: its corners, the hinge side of a door that stands open.
    const wideOnes = left.filter(each => each.width >= limit), round = new Set(wideOnes.flatMap(({ ends }) => ends)), beside = each => wideOnes.some(other => other.eye === each.eye && other.way[0] * each.way[0] + other.way[1] * each.way[1] + other.way[2] * each.way[2] > 0.985)
    const found = [...gathered(left.filter(each => each.width < limit && !beside(each)), size * 0.012), ...gathered(wideOnes, limit * 2)].map(list => {
      const said = new Map()
      for (const { ends } of list) { const key = ends.map(part => view.list[part].name).sort().join(' / '); said.set(key, (said.get(key) || 0) + 1) }
      const widths = list.map(each => each.width).sort((a, b) => a - b), width = widths[Math.floor(widths.length * 0.95)], widest = list.reduce((a, b) => b.width <= width && b.width > a.width ? b : a, list[0])
      let long = 0; const some = list.filter((_, i) => i % Math.ceil(list.length / 300) === 0); for (const a of some) for (const b of some) long = Math.max(long, far(a.at, b.at))
      return { between: [...said].sort((a, b) => b[1] - a[1])[0][0].split(' / '), at: widest.at, long, width, beside: list.every(({ ends }) => ends.some(part => round.has(part))), own: list.filter(({ ends: [a, b] }) => view.list[a].name === view.list[b].name).length > list.length * 0.4 }
    }).sort((a, b) => b.long - a.long)
    // Holes within one part, or between its copies (a grille, the slats of a vent), are that part's own form.
    const narrow = found.filter(each => each.width < limit && !each.own && each.long > size * 0.002)
    return { of, eyes, wide: limit, size, cracks: narrow.filter(each => !each.beside), beside: narrow.filter(each => each.beside), open: found.filter(each => each.width >= limit) }
  } finally { built.figure.dispose() }
}

/** Where one sees out past everything from here: [{ at, width, ends: [part, part] }]. Fine only where two parts meet in the picture. */
function lookOut ({ see }, eye, limit) {
  const N = 150, FINE = 6, seen = [], out = []
  for (const axis of [0, 1, 2]) for (const sign of [1, -1]) {
    const way = (i, j) => { const v = [0, 0, 0]; v[axis] = sign; v[(axis + 1) % 3] = Math.tan((i / N - 0.5) * Math.PI / 2); v[(axis + 2) % 3] = Math.tan((j / N - 0.5) * Math.PI / 2); return unit(v) }
    const row = i => Array.from({ length: N + 1 }, (_, j) => see(eye, way(i, j))?.part ?? -1)
    for (let i = 0, one = row(0), two; i < N; i++, one = two) {
      two = row(i + 1)
      for (let j = 0; j < N; j++) {
        const all = [one[j], one[j + 1], two[j], two[j + 1]]
        if (all.every(part => part === all[0])) { if (all[0] < 0 && (i + j) % 3 === 0) seen.push(way(i + 0.5, j + 0.5)); continue }
        for (let a = 0; a < FINE; a++) for (let b = 0; b < FINE; b++) { const w = way(i + (a + 0.5) / FINE, j + (b + 0.5) / FINE); if (!see(eye, w)) seen.push(w) }
      }
    }
  }
  const step = Math.max(1, Math.ceil(seen.length / 6000))
  for (let n = 0; n < seen.length; n += step) {
    const way = seen[n], u = unit(cross(way, Math.abs(way[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(way, u)
    // Out to both sides, eight ways round, until something stops the eye. One end far behind the other: that is past a thing, no crack.
    const edge = a => { const c = Math.cos(a), s = Math.sin(a), to = [0, 1, 2].map(k => u[k] * c + v[k] * s), look = t => see(eye, unit(add(way, to, t)))
      for (let t = 0.0004, was = 0; t < 1.2; was = t, t *= 1.5) {
        let hit = look(t)
        if (!hit) continue
        let lo = was, hi = t
        for (let k = 0; k < 7; k++) { const mid = (lo + hi) / 2, h = look(mid); if (h) { hi = mid; hit = h } else lo = mid }
        return { ...hit, t: hi, at: add(eye, unit(add(way, to, hi)), hit.distance) }
      }
      return null }
    let best = null
    for (let k = 0; k < 8; k++) {
      const a = edge(k * Math.PI / 8), b = edge(k * Math.PI / 8 + Math.PI)
      if (!a || !b) continue
      if (Math.abs(a.distance - b.distance) > limit * 3) continue
      const width = (a.t + b.t) * Math.min(a.distance, b.distance)
      if (!best || width < best.width) best = { way, width, ends: [a.part, b.part], at: a.at.map((v, k) => (v + b.at[k]) / 2) }
    }
    if (best) out.push(best)
  }
  return out
}

/** Points that lie within `reach` of each other, together. */
function gathered (points, reach) {
  const cells = new Map(), cell = at => at.map(v => Math.floor(v / reach)), left = new Set(points), groups = []
  for (const each of points) { const key = cell(each.at).join(); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(each) }
  for (const first of points) {
    if (!left.delete(first)) continue
    const list = [first]
    for (const each of list) {
      const [x, y, z] = cell(each.at)
      for (let k = 0; k < 27; k++) for (const other of cells.get([x + k % 3 - 1, y + Math.floor(k / 3) % 3 - 1, z + Math.floor(k / 9) - 1].join()) ?? []) if (left.has(other) && far(each.at, other.at) < reach) { left.delete(other); list.push(other) }
    }
    groups.push(list)
  }
  return groups
}

/** What `nock3d closed` prints; cracks first. */
export function sayDaylight ({ of, eyes, wide, size, cracks, beside = [], open }) {
  const digits = size < 1 ? 4 : 3, say = ({ between: [a, b], at, long, width }) => `${a === b ? `${a} (its own)` : `${a} and ${b}`} at ${at.map(v => v.toFixed(digits)).join(',')}, ${long.toFixed(digits)} long, up to ${width.toFixed(4)} wide`
  return [
    ...cracks.map(each => `CRACK between ${say(each)}`), ...open.slice(0, 3).map(each => `open: ${say(each)}: meant?`), ...(open.length > 3 ? [`open: ${open.length - 3} more, smaller`] : []),
    ...(beside.length ? [`not judged: ${beside.length} narrow place${beside.length === 1 ? '' : 's'} at parts round an opening. Shut it and look again.`] : []),
    `${of ?? 'the model'}: ${cracks.length ? `${cracks.length} crack${cracks.length === 1 ? '' : 's'}` : 'no cracks'}, looked out from ${eyes.length} place${eyes.length === 1 ? '' : 's'} inside; glass counts as shut, from ${wide.toFixed(digits)} wide it is an opening`
  ].join('\n')
}
