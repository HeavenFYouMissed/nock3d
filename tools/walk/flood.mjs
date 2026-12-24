// flood.mjs — every place a person can walk to, found by walking there: the viewer's own walker (world.mjs) takes each
// step, so a place is only ever reached here the way a person reaches it there.
import { BODY, makeWalker } from '../../viewer/web/world.mjs'

export const CELL = 0.25 // of a person's height: how far apart the places are
const LAYER = 0.3 // and how far apart two floors, one over the other
const AROUND = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]]

/** Places by where they are: cells of a floor plan, several floors deep. */
export function makePlaces (height) {
  const cell = height * CELL, layer = height * LAYER
  const cells = new Map() // "i,k" → [place]
  const all = []
  const index = v => Math.round(v / cell)
  return {
    all, cell, index,
    at (i, k) { return cells.get(`${i},${k}`) || [] },
    /** The place in the same cell on the same floor as this one, if there is one. */
    find (x, y, z) { return this.at(index(x), index(z)).find(place => Math.abs(place.y - y) < layer) || null },
    add (x, y, z, more) {
      const place = { x, y, z, i: index(x), k: index(z), n: all.length, ...more }
      const key = `${place.i},${place.k}`
      if (cells.has(key)) cells.get(key).push(place); else cells.set(key, [place])
      all.push(place)
      return place
    }
  }
}

/**
 * Walks everywhere from `starts` ([{ x, y, z }]). `places`: where to write them (several floods may share one).
 * `region`: a mark for the places found. `may(place, from)`: whether a place counts (a roof one could step onto is no way
 * to anywhere).
 * → the places found, each { x, y, z, part, normalY, region, from, to }, `to`: the places a step leads to from it
 */
export function flood ({ world, wet, height }, starts, { places = makePlaces(height), region = 0, may = () => true, most = 400_000 } = {}) {
  const walker = makeWalker(world, { height, wet })
  const found = []
  const arrive = (x, y, z, from) => {
    const known = places.find(x, y, z)
    if (known) { if (from && known !== from) from.to.push(known); return }
    const hit = world.ray(x, y + height * 0.02, z, 0, -1, 0, height * 0.1)
    const place = { x, y, z, part: hit ? hit.part : -1, normalY: hit ? hit.normalY : 1, region, from, to: [] }
    if (!may(place, from)) return
    const added = places.add(x, y, z, place)
    from?.to.push(added)
    found.push(added)
  }
  for (const { x, y, z } of starts) arrive(x, y, z, null)
  for (let n = 0; n < found.length && places.all.length < most; n++) {
    const here = found[n]
    for (const [di, dk] of AROUND) {
      const x = (here.i + di) * places.cell, z = (here.k + dk) * places.cell
      // Somebody has been there, a step away: no need to go and look again.
      const near = places.at(here.i + di, here.k + dk).find(place => Math.abs(place.y - here.y) < height * 0.05)
      if (near) { here.to.push(near); continue }
      walker.place(here.x, here.y, here.z)
      walker.move(x - here.x, z - here.z)
      arrive(walker.x, walker.y, walker.z, here)
    }
  }
  return found
}

/** The places from which one can walk back to `home`. */
export function returning (places, home) {
  const into = new Map()
  for (const place of places) for (const next of place.to) (into.get(next) || into.set(next, []).get(next)).push(place)
  const back = new Set([home]), queue = [home]
  while (queue.length) for (const place of into.get(queue.pop()) || []) if (!back.has(place)) { back.add(place); queue.push(place) }
  return back
}

/**
 * Every floor there is, stood on or not: under each point of the plan, each surface facing up. Water ends the search:
 * what lies under it is no ground. → places { x, y, z, i, k, part, normalY, open, room }, `open`: under the sky, `room`: how high it is there
 */
export function floors ({ world, wet, height }) {
  const places = makePlaces(height)
  const { cell } = places
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  const { tri } = world
  for (let n = 0; n < tri.length; n++) { const k = n % 3; if (tri[n] < low[k]) low[k] = tri[n]; if (tri[n] > high[k]) high[k] = tri[n] }
  for (let i = Math.floor(low[0] / cell); i <= high[0] / cell; i++) for (let k = Math.floor(low[2] / cell); k <= high[2] / cell; k++) {
    const x = i * cell, z = k * cell
    let y = high[1] + height
    const within = new Set() // the solids the ray is inside of: it leaves each by its underside, which is no floor
    for (let n = 0; n < 60; n++) {
      // A hair off the grid: right on the edge of two treads the ray would meet both, and count itself out of the stair.
      const hit = world.ray(x + cell * 0.0131, y, z + cell * 0.0177, 0, -1, 0)
      if (!hit) break
      y -= hit.distance
      if (wet(hit.part)) break
      const room = n ? hit.distance : Infinity // over this floor
      const under = within.delete(hit.part)
      if (!under && !within.size && hit.normalY > BODY.slope && room > height * 0.02) places.add(x, y, z, { part: hit.part, normalY: hit.normalY, open: !n, room })
      if (!under) within.add(hit.part)
      y -= height * 0.004
    }
  }
  return places
}
