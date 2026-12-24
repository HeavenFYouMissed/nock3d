// lamp-groups.mjs — many lamps as few, and which of them reach where (lamps.mjs). Plain arithmetic, so a test can check
// it.
export const MOST = 250 // lamps kept, after near ones are taken together
export const EACH = 8 // that can light one place
export const CONE = 0.3 // a lamp's light goes down within this of straight down (a cosine) …
export const NEAR = 0.4 // … and all round it no farther than this share of its reach
export const GRID = 48 // cells along the longest side …
export const FINEST = 128 // … and at most so many, where many small lamps would crowd a cell

/**
 * Groups lights until there are no more than `most`. `lights`: [{ at: [x, y, z], light: [r, g, b], reach }] →
 * [{ …, from: the index of its strongest }]. The strongest are kept apart longest;
 * one with a beam that points somewhere (`aim`), or whose reach was written down (`told`), stays by itself and goes first: a car's
 * red lamps are not to vanish in the street lamp they pass.
 */
export function gatherLamps (lights, most = MOST) {
  const force = l => (l.light[0] + l.light[1] + l.light[2]) * l.reach
  const alone = l => Boolean(l.aim || l.told)
  const ordered = lights.map((l, from) => ({ ...l, from })).sort((a, b) => alone(b) - alone(a) || force(b) - force(a))
  for (let near = 0.25; ; near *= 1.4) {
    const kept = []
    for (const lamp of ordered) {
      const host = alone(lamp) ? null : kept.find(k => !alone(k) && Math.hypot(...k.at.map((v, n) => v - lamp.at[n])) < near * Math.max(k.reach, lamp.reach))
      if (!host) { kept.push({ ...lamp, light: [...lamp.light], n: 1 }); continue }
      // Together they are brighter, but not as bright as all of them in one place.
      host.n++
      host.light = host.light.map((v, c) => v + (lamp.light[c] - v * 0.2) / host.n)
      host.reach = Math.min(host.reach * 1.02, Math.max(host.reach, lamp.reach) * 1.5)
    }
    if (kept.length <= most || near > 1e4) return kept.slice(0, most)
  }
}

/**
 * The space the lamps light, cut into cells that each name the lamps reaching into them: whatever the camera does, a
 * place is lit by the same lamps, so nothing can pop as someone walks. A lamp that `roams` is named that many
 * of its reaches farther.
 * → { size: [nx, ny, nz], from: [x, y, z], cell, lists: Uint8Array(nx * ny * nz * EACH) of lamp number + 1, 0 ends, most }
 * A cell more lamps reach than it can name keeps those that light it most (`most`: the fullest cell's count).
 */
export function lampGrid (lamps, room = 1.05) {
  const wide = l => l.reach * (room + (l.roams || 0))
  const low = [0, 1, 2].map(k => Math.min(...lamps.map(l => l.at[k] - wide(l))))
  const high = [0, 1, 2].map(k => Math.max(...lamps.map(l => l.at[k] + wide(l))))
  const longest = Math.max(...high.map((v, k) => v - low[k]))
  const reaches = lamps.map(l => l.reach).sort((a, b) => a - b)
  const cell = Math.max(longest / FINEST, Math.min(longest / GRID, reaches[reaches.length >> 1] * 0.5))
  const size = high.map((v, k) => Math.max(1, Math.ceil((v - low[k]) / cell)))
  const [nx, ny, nz] = size
  const cells = nx * ny * nz
  const lists = new Uint8Array(cells * EACH)
  const weights = new Float32Array(cells * EACH) // of the lamps named, the strongest first
  const counts = new Uint8Array(cells)
  lamps.forEach((lamp, n) => {
    const { at, light } = lamp
    const far = wide(lamp); const bright = Math.max(...light) * (lamp.flat ? 0.02 : 1) // a window is far fainter
    const free = lamp.flat || lamp.roams || lamp.aim
    const gap = (k, c) => Math.max(0, low[k] + c * cell - at[k], at[k] - low[k] - (c + 1) * cell)
    const span = [0, 1, 2].map(k => [Math.max(0, Math.floor((at[k] - far - low[k]) / cell)), Math.min(size[k] - 1, Math.floor((at[k] + far - low[k]) / cell))])
    for (let z = span[2][0]; z <= span[2][1]; z++) for (let x = span[0][0]; x <= span[0][1]; x++) {
      const gz = gap(2, z); const gx = gap(0, x); const aside = Math.sqrt(gx * gx + gz * gz)
      for (let y = span[1][0]; y <= span[1][1]; y++) {
        // From the lamp to the nearest point of the cell; and whether any of it can lie in the cone under the lamp.
        const gy = gap(1, y); const d = Math.sqrt(aside * aside + gy * gy)
        const down = at[1] - low[1] - y * cell
        if (d >= far || (!free && d > lamp.reach * NEAR && !(down > CONE * Math.sqrt(down * down + aside * aside)))) continue
        const c = (z * ny + y) * nx + x
        counts[c]++
        const weight = bright * (1 - d / far) ** 2 / (0.05 + (d / far) ** 2)
        let k = c * EACH + EACH
        while (k > c * EACH && weight > weights[k - 1]) {
          k--
          if (k < c * EACH + EACH - 1) { weights[k + 1] = weights[k]; lists[k + 1] = lists[k] }
        }
        if (k < c * EACH + EACH) { weights[k] = weight; lists[k] = n + 1 }
      }
    }
  })
  let most = 0; let all = 0; let some = 0
  for (const count of counts) if (count) { most = Math.max(most, count); all += Math.min(count, EACH); some++ }
  return { size, from: low, cell, lists, most, mean: all / Math.max(some, 1) }
}
