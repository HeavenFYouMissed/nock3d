// gap.mjs — how near two parts come, or how deep one stands in the other, over all the frames of a move.
import { buildAssembly } from './assembly.mjs'

/** → [{ name, rows: [{ time, gap }], nearest, widest }] for each of `others` against `to`. A gap below 0: in it. */
export async function measureGaps (model, to, others, { from = 0, until = from, fps = 24 } = {}) {
  const { figure, pose, gap } = await buildAssembly(model)
  const found = others.map(name => ({ name, rows: [] }))
  for (let k = 0; from + k / fps <= until + 1e-9; k++) {
    const time = from + k / fps
    pose(time)
    for (const each of found) each.rows.push({ time, gap: gap(each.name, to) })
  }
  figure.dispose()
  // Where one of them is not to be seen there is no gap.
  const pick = (rows, better) => rows.filter(row => row.gap < Infinity).reduce((best, row) => !best || better(row.gap, best.gap) ? row : best, null)
  return found.map(each => ({ ...each, nearest: pick(each.rows, (a, b) => a < b), widest: pick(each.rows, (a, b) => a > b) }))
}

const num = v => Math.abs(v) < 5e-5 ? '0' : v.toFixed(4)
export function sayGaps (to, found) {
  return found.map(({ name, rows, nearest, widest }) => {
    if (!nearest) return `${name} to ${to}: never both there`
    const deep = nearest.gap < -5e-5
    return `${name} to ${to}: ${deep ? `in it by ${num(-nearest.gap)}` : `nearest ${num(nearest.gap)}`} at ${nearest.time.toFixed(3)} s, widest gap ${num(Math.max(0, widest.gap))} at ${widest.time.toFixed(3)} s (${rows.length} frame${rows.length === 1 ? '' : 's'})`
  }).join('\n')
}

/**
 * Where two parts should meet all along: the WIDEST place of the edge they share, not the nearest. Their surfaces within `reach` of
 * each other are the edge; it is walked along (round, when it goes round something) and at every step the least distance counts.
 * Where one stands in the other they meet: a gap of 0.
 * → { widest: { gap, at }, nearest, long, steps, open: steps where nothing is within reach }
 */
export async function measureAlong (model, one, two, { time = 0, reach, steps = 60 } = {}) {
  const { sight } = await import('./closed.mjs'), built = await buildAssembly(model)
  try {
    built.pose(time)
    const [a, b] = [one, two].map(name => { const view = sight(built, item => item.name.toLowerCase().split(' / ').slice(1).includes(name.toLowerCase())); if (!view.world.count) throw new Error(`no part is named "${name}"`); return view.world })
    const low = [Infinity, Infinity, Infinity], high = low.map(v => -v)
    for (let i = 0; i < a.count * 9; i++) { low[i % 3] = Math.min(low[i % 3], a.tri[i]); high[i % 3] = Math.max(high[i % 3], a.tri[i]) }
    const size = Math.hypot(...high.map((v, k) => v - low[k])); reach ??= size * 0.03
    const found = [], fine = reach / 3, far = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2])
    /** Points all over the skin of `a` that lie near `b`'s; `sunk`: only those in it. */
    const look = (a, b, sunk) => {
      for (let i = 0; i < a.count; i++) {
        const [p, q, r] = [0, 3, 6].map(k => [0, 1, 2].map(n => a.tri[i * 9 + k + n]))
        if (sunk && [0, 1, 2].some(k => Math.min(p[k], q[k], r[k]) > high[k] || Math.max(p[k], q[k], r[k]) < low[k])) continue
        const n = Math.min(60, Math.max(1, Math.ceil(Math.max(far(p, q), far(q, r), far(r, p)) / fine)))
        for (let j = 0; j <= n; j++) for (let k = 0; k <= n - j; k++) {
          const at = p.map((v, m) => v + (q[m] - v) * j / n + (r[m] - v) * k / n)
          let least = reach
          b.near(...at, reach, t => { b.closestOn(t, ...at); least = Math.min(least, far(at, b.closest)) })
          if (least < reach) { const within = least > 0 && b.inside(...at); if (within || !sunk) found.push({ at, gap: within ? 0 : least }) }
        }
      }
    }
    look(a, b); look(b, a, true)
    if (!found.length) return null
    // Its own long and short way, and round its middle when that is empty.
    const mid = [0, 1, 2].map(k => found.reduce((sum, { at }) => sum + at[k], 0) / found.length), from = found.map(({ at }) => at.map((v, k) => v - mid[k]))
    const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], unit = u => { const l = Math.hypot(...u) || 1; return u.map(v => v / l) }
    const main = without => {
      let way = unit([0.61, 0.53, 0.59])
      for (let n = 0; n < 60; n++) {
        let next = [0, 0, 0]
        for (const v of from) { const d = dot(v, way); next = next.map((w, k) => w + v[k] * d) }
        if (without) { const d = dot(next, without); next = next.map((w, k) => w - without[k] * d) }
        way = unit(next)
      }
      return way
    }
    const u = main(), v = main(u), flat = from.map(each => [dot(each, u), dot(each, v)]), wide = Math.max(...flat.map(([x]) => Math.abs(x))), tall = Math.max(...flat.map(([, y]) => Math.abs(y)))
    const round = tall > reach * 2 && !flat.some(([x, y]) => Math.hypot(x / wide, y / tall) < 0.25)
    const cells = Array.from({ length: steps }, () => null)
    flat.forEach(([x, y], i) => { const share = round ? Math.atan2(y / tall, x / wide) / (2 * Math.PI) + 0.5 : (x / wide + 1) / 2, n = Math.min(steps - 1, Math.floor(share * steps)); if (!cells[n] || found[i].gap < cells[n].gap) cells[n] = found[i] })
    const there = cells.filter(Boolean)
    return { widest: there.reduce((x, y) => y.gap > x.gap ? y : x), nearest: Math.min(...there.map(each => each.gap)), reach, round, steps, open: steps - there.length }
  } finally { built.figure.dispose() }
}
export function sayAlong (one, two, found) {
  if (!found) return `${one} to ${two}: nowhere near each other`
  const { widest, nearest, reach, round, steps, open } = found
  return `${one} to ${two}, ${round ? 'all round' : 'all along'}: widest ${num(widest.gap)} at ${widest.at.map(v => v.toFixed(3)).join(',')}, least ${num(nearest)}${open ? `; on ${Math.round(open / steps * 100)} % of the way more than ${num(reach)}` : ''}`
}
