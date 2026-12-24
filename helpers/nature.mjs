// nature.mjs — where on a real pine something can hang or lie: balls, bulbs, a string of lights, a star. The places come
// from the very tree the kit draws, so they are on its boughs and not near them.
//
//   import { pineHangers, pineString, pineTop } from 'nock3d/nature'
//   const tree = { seed: 4, height: 3, form: 'fir' }                          the same as in { kit: 'pine', ...tree, at: … }
//   pineHangers({ ...tree, count: 40 })     → [{ at: [x, y, z], out, up, turn }, …]  under the outer ends of the boughs,
//                                             spread evenly; out: 0 to 1 how far down the cone, turn: which way it looks (degrees)
//   pineString({ ...tree, turns: 6 })       → [[x, y, z], …]  round and round, from bough to bough, sagging between them
//   pineTop(tree)                           → [x, y, z]  for the star
//
// Places are from the foot of the tree: put what hangs there in a group with the tree. `drop`: how far below the bough
// (a ball of radius r on a short hook: r * 1.2). `from`, `to`: which part of the tree, 0 the ground, 1 the top.
import { pineBoughs } from '../engine/renderer/sheets/figure3d/nature.mjs'
import { PLANT_HEIGHT } from '../engine/renderer/sheets/figure3d/nature-kits.mjs'

const round = v => Math.round(v * 1e4) / 1e4
const grown = new Map()
const treeOf = (seed, form) => { const key = `${seed} ${form}`; if (!grown.has(key)) grown.set(key, pineBoughs(seed, form === 'fir')); return grown.get(key) }
const scaleOf = height => { if (!(height > 0)) throw new Error('pine: height is a number above 0'); return height / PLANT_HEIGHT.pine }
const along = (points, s) => { const f = Math.min(points.length - 1.0001, s * (points.length - 1)); const i = Math.floor(f); return points[i].map((v, k) => v + (points[i + 1][k] - v) * (f - i)) }

export function pineTop ({ seed = 1, form, height = PLANT_HEIGHT.pine } = {}) { const k = scaleOf(height); return treeOf(seed, form).top.map(v => round(v * k)) }

export function pineHangers ({ seed = 1, form, height = PLANT_HEIGHT.pine, count = 40, drop = 0, from = 0.12, to = 0.93 } = {}) {
  const k = scaleOf(height)
  if (!(Number.isInteger(count) && count > 0)) throw new Error('pineHangers: count is a whole number above 0')
  const free = []
  for (const bough of treeOf(seed, form).boughs) {
    if (bough.t < from || bough.t > to || bough.long < 0.12) continue
    for (const s of [0.94, 0.7]) { const p = along(bough.points, s); free.push({ p, up: bough.t, out: 1 - bough.t, outer: s > 0.8 }) }
  }
  // The place farthest from all taken so far, each time: even over the cone, and never two in one spot. Outer ends first.
  const taken = []
  const room = free.map(() => Infinity)
  let next = free.findIndex(f => f.outer)
  while (taken.length < Math.min(count, free.length) && next >= 0) {
    const spot = free[next]; taken.push(spot)
    next = -1; let most = 0
    free.forEach((f, i) => { room[i] = Math.min(room[i], Math.hypot(f.p[0] - spot.p[0], f.p[1] - spot.p[1], f.p[2] - spot.p[2])); const worth = room[i] * (f.outer ? 1 : 0.6); if (worth > most) { most = worth; next = i } })
  }
  return taken.map(({ p, up, out }) => ({ at: [round(p[0] * k), round(p[1] * k - drop), round(p[2] * k)], up: round(up), out: round(out), turn: Math.round(-Math.atan2(p[2], p[0]) * 180 / Math.PI) }))
}

export function pineString ({ seed = 1, form, height = PLANT_HEIGHT.pine, turns = 6, from = 0.17, to = 0.95, steps = 14 } = {}) {
  const k = scaleOf(height); const { boughs } = treeOf(seed, form)
  const path = []; const many = Math.round(turns * steps)
  for (let i = 0; i <= many; i++) {
    const share = i / many; const t = from + (to - from) * share ** 0.85; const a = share * turns * Math.PI * 2
    // The bough nearest to where the string would be: it lies on that one.
    let best = null; let least = Infinity
    for (const bough of boughs) {
      const p = along(bough.points, 0.8); const turn = Math.atan2(p[2], p[0])
      const off = Math.abs(Math.atan2(Math.sin(turn - a), Math.cos(turn - a))); const cost = off * 1.4 + Math.abs(bough.t - t) * 22 - Math.min(1, bough.long) * 0.15
      if (cost < least) { least = cost; best = p }
    }
    const far = Math.hypot(best[0], best[2])
    const spot = [Math.cos(a) * far, best[1] + 0.03, Math.sin(a) * far]
    const last = path.at(-1)
    path.push(last ? spot.map((v, n) => n === 1 ? last[1] * 0.45 + v * 0.55 : last[n] * 0.2 + v * 0.8) : spot)
  }
  // Softened, so that it hangs in curves.
  const soft = path.map((p, i) => i === 0 || i === path.length - 1 ? p : p.map((v, n) => v * 0.5 + (path[i - 1][n] + path[i + 1][n]) * 0.25))
  return soft.map(p => p.map(v => round(v * k)))
}
