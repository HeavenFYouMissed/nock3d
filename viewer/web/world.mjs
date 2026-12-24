// The model as something to stand on and bump into: its triangles in a tree of boxes, and a person moved through them.
// Numbers in, numbers out (no three.js, no page), so it is built in a worker and tested in node.

const LEAF = 6
const BINS = 12

/** triangles: Float32Array, nine numbers each (world places). of: which part each belongs to. → plain arrays (postable). */
export function buildTree (triangles, of) {
  const count = triangles.length / 9
  const low = new Float32Array(count * 3)
  const high = new Float32Array(count * 3)
  const middle = new Float32Array(count * 3)
  const order = new Uint32Array(count)
  for (let t = 0; t < count; t++) {
    order[t] = t
    for (let k = 0; k < 3; k++) {
      const a = triangles[t * 9 + k], b = triangles[t * 9 + 3 + k], c = triangles[t * 9 + 6 + k]
      low[t * 3 + k] = Math.min(a, b, c); high[t * 3 + k] = Math.max(a, b, c)
      middle[t * 3 + k] = (low[t * 3 + k] + high[t * 3 + k]) / 2
    }
  }
  const room = Math.max(2, count * 2)
  const bounds = new Float32Array(room * 6)
  const links = new Int32Array(room * 2) // a branch: its two children; a leaf: ~first, how many
  let used = 1
  const box = (node, from, to) => {
    const at = node * 6
    for (let k = 0; k < 3; k++) { bounds[at + k] = Infinity; bounds[at + 3 + k] = -Infinity }
    for (let i = from; i < to; i++) for (let k = 0; k < 3; k++) {
      const t = order[i] * 3 + k
      if (low[t] < bounds[at + k]) bounds[at + k] = low[t]
      if (high[t] > bounds[at + 3 + k]) bounds[at + 3 + k] = high[t]
    }
  }
  const stack = [[0, 0, count]]
  const area = b => { const x = Math.max(0, b[3] - b[0]), y = Math.max(0, b[4] - b[1]), z = Math.max(0, b[5] - b[2]); return x * y + y * z + z * x }
  while (stack.length) {
    const [node, from, to] = stack.pop()
    box(node, from, to)
    const n = to - from
    let split = null
    if (n > LEAF) {
      for (let k = 0; k < 3; k++) {
        let a = Infinity, b = -Infinity
        for (let i = from; i < to; i++) { const m = middle[order[i] * 3 + k]; if (m < a) a = m; if (m > b) b = m }
        if (!(b > a)) continue
        const bins = Array.from({ length: BINS }, () => ({ n: 0, b: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] }))
        const scale = BINS / (b - a)
        for (let i = from; i < to; i++) {
          const t = order[i] * 3
          const bin = bins[Math.min(BINS - 1, Math.floor((middle[t + k] - a) * scale))]
          bin.n++
          for (let j = 0; j < 3; j++) { if (low[t + j] < bin.b[j]) bin.b[j] = low[t + j]; if (high[t + j] > bin.b[j + 3]) bin.b[j + 3] = high[t + j] }
        }
        const join = (p, q) => { p.n += q.n; for (let j = 0; j < 3; j++) { p.b[j] = Math.min(p.b[j], q.b[j]); p.b[j + 3] = Math.max(p.b[j + 3], q.b[j + 3]) } return p.n ? p.n * area(p.b) : 0 }
        const fresh = () => ({ n: 0, b: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] })
        const rights = new Array(BINS).fill(0)
        for (let i = BINS - 1, sum = fresh(); i > 0; i--) rights[i] = join(sum, bins[i])
        for (let i = 1, sum = fresh(); i < BINS; i++) {
          const cost = join(sum, bins[i - 1]) + rights[i]
          if (sum.n && sum.n < n && (!split || cost < split.cost)) split = { cost, k, at: a + i / scale, a, scale, bin: i }
        }
      }
    }
    if (!split) { links[node * 2] = ~from; links[node * 2 + 1] = n; continue }
    let i = from, j = to - 1
    while (i <= j) {
      const left = Math.min(BINS - 1, Math.floor((middle[order[i] * 3 + split.k] - split.a) * split.scale)) < split.bin
      if (left) i++
      else { const t = order[i]; order[i] = order[j]; order[j--] = t }
    }
    if (i === from || i === to) i = (from + to) >> 1
    links[node * 2] = used; links[node * 2 + 1] = used + 1
    stack.push([used, from, i], [used + 1, i, to])
    used += 2
  }
  const sorted = new Float32Array(triangles.length)
  const parts = new Uint32Array(count)
  for (let i = 0; i < count; i++) { sorted.set(triangles.subarray(order[i] * 9, order[i] * 9 + 9), i * 9); parts[i] = of ? of[order[i]] : 0 }
  return { triangles: sorted, parts, bounds: bounds.slice(0, used * 6), links: links.slice(0, used * 2), count }
}

/**
 * One tree of many: each of `list` ({ tree, world: its place, sixteen numbers, part }) set down where it stands. A shape's
 * own tree is made once and only moved here, so a thousand rivets cost their copying and no sorting.
 */
export function joinTrees (list) {
  list = list.filter(each => each.tree.count)
  const count = list.reduce((sum, each) => sum + each.tree.count, 0), nodes = list.reduce((sum, each) => sum + each.tree.links.length / 2 + 1, 0)
  const triangles = new Float32Array(count * 9), parts = new Uint32Array(count), bounds = new Float32Array(Math.max(1, nodes) * 6), links = new Int32Array(Math.max(1, nodes) * 2)
  let used = 1, laid = 0
  const both = (at, a, b) => { for (let k = 0; k < 3; k++) { bounds[at * 6 + k] = Math.min(bounds[a * 6 + k], bounds[b * 6 + k]); bounds[at * 6 + 3 + k] = Math.max(bounds[a * 6 + 3 + k], bounds[b * 6 + 3 + k]) } }
  /** One tree's nodes, its first at `at` and the others in a row. */
  const lay = ({ tree, world: m, part }, at) => {
    const from = laid, base = used - 1, spot = node => node ? base + node : at
    for (let i = 0, end = tree.count * 9; i < end; i += 3) {
      const x = tree.triangles[i], y = tree.triangles[i + 1], z = tree.triangles[i + 2], o = from * 9 + i
      triangles[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; triangles[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; triangles[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]
    }
    laid += tree.count
    parts.fill(part, from, laid)
    for (let node = tree.links.length / 2; node--;) { // from the last back: a branch comes before what is in it
      const first = tree.links[node * 2], to = spot(node)
      if (first >= 0) { links[to * 2] = spot(first); links[to * 2 + 1] = spot(tree.links[node * 2 + 1]); both(to, links[to * 2], links[to * 2 + 1]); continue }
      const n = tree.links[node * 2 + 1], start = from + ~first
      links[to * 2] = ~start; links[to * 2 + 1] = n
      for (let k = 0; k < 3; k++) {
        let low = Infinity, high = -Infinity
        for (let i = start * 9 + k, end = (start + n) * 9; i < end; i += 3) { if (triangles[i] < low) low = triangles[i]; if (triangles[i] > high) high = triangles[i] }
        bounds[to * 6 + k] = low; bounds[to * 6 + 3 + k] = high
      }
    }
    used += tree.links.length / 2 - 1
  }
  const middles = list.map(({ tree: { bounds: b }, world: m }) => { const x = (b[0] + b[3]) / 2, y = (b[1] + b[4]) / 2, z = (b[2] + b[5]) / 2; return [0, 1, 2].map(k => m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12]) })
  const split = (some, at) => {
    if (some.length === 1) return lay(list[some[0]], at)
    const wide = [0, 1, 2].map(k => { let low = Infinity, high = -Infinity; for (const i of some) { const v = middles[i][k]; if (v < low) low = v; if (v > high) high = v } return high - low })
    const k = wide.indexOf(Math.max(...wide))
    some.sort((a, b) => middles[a][k] - middles[b][k])
    const left = used++, right = used++
    split(some.slice(0, some.length >> 1), left); split(some.slice(some.length >> 1), right)
    links[at * 2] = left; links[at * 2 + 1] = right
    both(at, left, right)
  }
  if (list.length) split(list.map((_, i) => i), 0); else { bounds.set([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]); links[0] = ~0 }
  return { triangles, parts, bounds: bounds.slice(0, used * 6), links: links.slice(0, used * 2), count }
}

/** The questions a walker asks of a tree. `solid(part)` false: seen but not touched (nothing in the way, no ground). */
export function makeWorld (tree) {
  const { triangles: tri, parts, bounds, links, count } = tree
  const stack = new Int32Array(256)

  /** The nearest hit along a ray (d a unit vector): { distance, part, normalY, front: its front is met } or null. */
  function ray (ox, oy, oz, dx, dy, dz, far = Infinity) {
    if (!count) return null
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz
    let best = far, hit = -1, top = 0, front = false
    stack[top++] = 0
    while (top) {
      const node = stack[--top], b = node * 6
      let t1 = (bounds[b] - ox) * ix, t2 = (bounds[b + 3] - ox) * ix
      let near = Math.min(t1, t2), out = Math.max(t1, t2)
      t1 = (bounds[b + 1] - oy) * iy; t2 = (bounds[b + 4] - oy) * iy
      near = Math.max(near, Math.min(t1, t2)); out = Math.min(out, Math.max(t1, t2))
      t1 = (bounds[b + 2] - oz) * iz; t2 = (bounds[b + 5] - oz) * iz
      near = Math.max(near, Math.min(t1, t2)); out = Math.min(out, Math.max(t1, t2))
      if (out < Math.max(near, 0) || near > best) continue
      const first = links[node * 2]
      if (first >= 0) { stack[top++] = first; stack[top++] = links[node * 2 + 1]; continue }
      for (let i = ~first, end = i + links[node * 2 + 1]; i < end; i++) {
        const t = i * 9
        const e1x = tri[t + 3] - tri[t], e1y = tri[t + 4] - tri[t + 1], e1z = tri[t + 5] - tri[t + 2]
        const e2x = tri[t + 6] - tri[t], e2y = tri[t + 7] - tri[t + 1], e2z = tri[t + 8] - tri[t + 2]
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x
        const det = e1x * px + e1y * py + e1z * pz
        if (det === 0) continue
        const f = 1 / det
        const sx = ox - tri[t], sy = oy - tri[t + 1], sz = oz - tri[t + 2]
        const u = f * (sx * px + sy * py + sz * pz)
        if (u < -1e-6 || u > 1 + 1e-6) continue
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x
        const v = f * (dx * qx + dy * qy + dz * qz)
        if (v < -1e-6 || u + v > 1 + 1e-6) continue
        const d = f * (e2x * qx + e2y * qy + e2z * qz)
        if (d > 0 && d < best) { best = d; hit = i; front = det > 0 }
      }
    }
    if (hit < 0) return null
    return { distance: best, part: parts[hit], normalY: normalY(hit), front }
  }
  const normalY = i => {
    const t = i * 9
    const ax = tri[t + 3] - tri[t], ay = tri[t + 4] - tri[t + 1], az = tri[t + 5] - tri[t + 2]
    const bx = tri[t + 6] - tri[t], by = tri[t + 7] - tri[t + 1], bz = tri[t + 8] - tri[t + 2]
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx
    return Math.abs(y) / (Math.hypot(x, y, z) || 1)
  }

  /** Every triangle whose box comes within r of a point: visit(index). */
  function near (x, y, z, r, visit) {
    if (!count) return
    let top = 0
    stack[top++] = 0
    while (top) {
      const node = stack[--top], b = node * 6
      if (x + r < bounds[b] || x - r > bounds[b + 3] || y + r < bounds[b + 1] || y - r > bounds[b + 4] || z + r < bounds[b + 2] || z - r > bounds[b + 5]) continue
      const first = links[node * 2]
      if (first >= 0) { stack[top++] = first; stack[top++] = links[node * 2 + 1]; continue }
      for (let i = ~first, end = i + links[node * 2 + 1]; i < end; i++) visit(i)
    }
  }

  const closest = [0, 0, 0]
  /** The point of triangle i closest to p (Ericson, Real-Time Collision Detection 5.1.5) → closest. */
  function closestOn (i, px, py, pz) {
    const t = i * 9
    const ax = tri[t], ay = tri[t + 1], az = tri[t + 2]
    const abx = tri[t + 3] - ax, aby = tri[t + 4] - ay, abz = tri[t + 5] - az
    const acx = tri[t + 6] - ax, acy = tri[t + 7] - ay, acz = tri[t + 8] - az
    const at = (v, w) => { closest[0] = ax + abx * v + acx * w; closest[1] = ay + aby * v + acy * w; closest[2] = az + abz * v + acz * w }
    const apx = px - ax, apy = py - ay, apz = pz - az
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz
    if (d1 <= 0 && d2 <= 0) return at(0, 0)
    const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz
    if (d3 >= 0 && d4 <= d3) return at(1, 0)
    const vc = d1 * d4 - d3 * d2
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0)
    const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz
    if (d6 >= 0 && d5 <= d6) return at(0, 1)
    const vb = d5 * d2 - d1 * d6
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6))
    const va = d3 * d6 - d5 * d4
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return at(1 - w, w) }
    const k = 1 / (va + vb + vc)
    at(vb * k, vc * k)
  }

  /**
   * Whether a point lies inside something solid: going out of it, one part's faces are met an odd number of times. Asked
   * five ways, and four must say so: faces that lie on each other (a roof on its wall) can hide one. A room is not
   * solid, its walls are.
   */
  function inside (x, y, z) {
    const said = new Map()
    let ways = 0
    for (const [dx, dy, dz] of [[0.0312, 0.9988, 0.0375], [0.9682, 0.1807, 0.1732], [-0.5571, 0.2114, -0.8031], [-0.7341, 0.1523, 0.6617], [0.4127, 0.2641, -0.8717]]) {
      const met = new Map()
      let ox = x, oy = y, oz = z, hit
      for (let n = 0; n < 300 && (hit = ray(ox, oy, oz, dx, dy, dz)); n++) {
        met.set(hit.part, !met.get(hit.part))
        const far = hit.distance + 1e-5 * Math.max(1, hit.distance)
        ox += dx * far; oy += dy * far; oz += dz * far
      }
      for (const [part, odd] of met) if (odd) said.set(part, (said.get(part) || 0) + 1)
      if (++ways >= 2 && !Array.from(said.values()).some(n => n >= ways - 1)) return false
    }
    return true
  }

  return { ray, near, inside, closestOn, closest, tri, parts, count, normalY, bottom: bounds[1] }
}

// ---- a person ------------------------------------------------------------------------------------------------------
// Everything in shares of the person's height, so the same rules hold in a doll's house and a city.
export const BODY = Object.freeze({
  eye: 0.93,
  radius: 0.15,
  step: 0.5, // the highest step taken in one go (a town's stairs are drawn steep)
  drop: 0.62, // the deepest step down; anything deeper is an edge, and stops them
  slope: 0.5, // ground steeper than this (the normal's upward share) cannot be climbed
  // Jumping (makeJumper): never part of walking, so a path can be judged without it.
  jump: 0.8, // how high the feet go
  rise: 0.27, // seconds to get there
  pull: 0.22 // and how much more the hands make up at a ledge
})

/**
 * A walker: { x, y, z } its feet. move(dx, dz) goes that far across the ground, in small steps, sliding along what it
 * meets. `wet(part)`: parts nobody stands on (the sea).
 */
export function makeWalker (world, { height, wet = () => false }) {
  const me = { x: 0, y: 0, z: 0, height, world, wet, place, move, clear, groundAt, push }
  const size = () => ({ r: me.height * BODY.radius, step: me.height * BODY.step, drop: me.height * BODY.drop })

  /** The ground a person whose feet are at y would stand on at (x, z): { y, normalY } or null (none, too deep, water). */
  function groundAt (x, y, z) {
    const { step, drop } = size()
    const from = y + step
    const hit = me.world.ray(x, from, z, 0, -1, 0, step + drop)
    return hit && !wet(hit.part) ? { y: from - hit.distance, normalY: hit.normalY } : null
  }

  /** Pushes a body standing at p out of the walls, level with the ground. → false when it stays stuck. In the air the
   *  feet meet things too: `feet` is how far up from them the body begins. */
  function push (p, feet = me.height * BODY.step) {
    const { r } = size()
    const low = p.y + feet + r, high = p.y + Math.max(me.height - r, feet + r)
    for (let round = 0; round < 5; round++) {
      let deepest = 0, outX = 0, outZ = 0
      for (let n = 0; n < 3; n++) {
        const y = low + (high - low) * n / 2
        me.world.near(p.x, y, p.z, r, i => {
          me.world.closestOn(i, p.x, y, p.z)
          const [cx, cy, cz] = me.world.closest
          const dx = p.x - cx, dy = y - cy, dz = p.z - cz
          const reach = r * r - dy * dy
          const flat = dx * dx + dz * dz
          if (reach <= 0 || flat >= reach) return
          const away = Math.sqrt(flat), deep = Math.sqrt(reach) - away
          if (deep > deepest) { deepest = deep; const k = away > 1e-9 ? deep / away : 0; outX = dx * k; outZ = dz * k }
        })
      }
      if (deepest < r * 1e-3) return true
      if (!outX && !outZ) return false
      p.x += outX * 1.001; p.z += outZ * 1.001
    }
    return false
  }

  /** One small step to (x, z) → whether it was taken. */
  function step (x, z) {
    const p = { x, y: me.y, z }
    if (!push(p)) return false
    const ground = groundAt(p.x, me.y, p.z)
    if (!ground) return false
    if (ground.y > me.y + me.height * 0.02 && ground.normalY < BODY.slope) return false
    p.y = ground.y
    if (p.y !== me.y && !push(p)) return false
    // Pushed off its new height's ground: look again, and give up rather than fall.
    const again = groundAt(p.x, p.y, p.z)
    if (!again) return false
    // Never through a wall between the two places (a thin one, or a push that came out the far side).
    const dx = p.x - me.x, dz = p.z - me.z, far = Math.hypot(dx, dz)
    if (far > 1e-9 && me.world.ray(me.x, Math.max(me.y, again.y) + me.height * 0.6, me.z, dx / far, 0, dz / far, far)) return false
    me.x = p.x; me.y = again.y; me.z = p.z
    return true
  }

  function move (dx, dz) {
    const far = Math.hypot(dx, dz)
    if (!(far > 0)) return
    const n = Math.min(60, Math.ceil(far / (me.height * BODY.radius * 0.5)))
    const sx = dx / n, sz = dz / n
    for (let k = 0; k < n; k++) {
      if (step(me.x + sx, me.z + sz)) continue
      // Along the edge or the wall instead: the turn nearest to where they meant to go.
      const slid = [35, -35, 65, -65].some(degrees => {
        const a = degrees * Math.PI / 180, share = Math.cos(a)
        return step(me.x + (sx * Math.cos(a) - sz * Math.sin(a)) * share, me.z + (sx * Math.sin(a) + sz * Math.cos(a)) * share)
      })
      if (!slid) return
    }
  }

  /** Whether a person fits standing at (x, y, z), nothing pushing them and nothing over their head. */
  function clear (x, y, z) {
    const p = { x, y, z }
    if (!push(p) || Math.hypot(p.x - x, p.z - z) > me.height * 0.02) return false
    return !me.world.ray(x, y + me.height * BODY.step, z, 0, 1, 0, me.height * (1.1 - BODY.step))
  }

  function place (x, y, z) { me.x = x; me.y = y; me.z = z }
  return me
}

/**
 * Jumping, for a walker of makeWalker: jump(), then tick(dx, dz, dt) while `up`, instead of walker.move. The body keeps
 * out of walls and ceilings all the way, a ledge the feet nearly reach is pulled up onto, and who falls into water, off
 * the model or into a place they do not fit is put back where they last stood.
 */
export function makeJumper (walker) {
  let up = false, speed = 0, time = 0
  let safe = null
  const gravity = () => 2 * BODY.jump * walker.height / BODY.rise ** 2

  function jump () {
    if (up) return false
    safe = [walker.x, walker.y, walker.z]
    speed = gravity() * BODY.rise
    time = 0
    return (up = true)
  }
  function back () { walker.place(...safe); up = false; speed = 0 }
  function land (y) {
    const p = { x: walker.x, y, z: walker.z }
    if (!walker.push(p) || !walker.groundAt(p.x, p.y, p.z)) return back()
    walker.place(p.x, walker.groundAt(p.x, p.y, p.z).y, p.z)
    up = false; speed = 0
  }
  /** Nothing between here and there, at the feet, the middle and the head. */
  function open (x, y, z) {
    const dx = x - walker.x, dz = z - walker.z, far = Math.hypot(dx, dz)
    if (far < 1e-9) return true
    return [0.08, 0.5, 0.92].every(share => !walker.world.ray(walker.x, y + walker.height * share, walker.z, dx / far, 0, dz / far, far))
  }
  /** Up onto the ledge ahead, if its top is within the hands' reach and there is room to stand on it. */
  function pull (dx, dz) {
    const h = walker.height, far = Math.hypot(dx, dz)
    if (!(far > 0) || speed > gravity() * BODY.rise * 0.5) return false
    for (const reach of [1.2, 1.8, 2.6]) {
      const x = walker.x + dx / far * h * BODY.radius * reach, z = walker.z + dz / far * h * BODY.radius * reach
      const from = walker.y + h * BODY.pull
      const ground = walker.groundAt(x, from - h * BODY.step, z)
      if (!ground || ground.y < walker.y || ground.normalY < BODY.slope || !walker.clear(x, ground.y, z)) continue
      if (walker.world.ray(walker.x, walker.y + h * 0.5, walker.z, 0, 1, 0, h * 0.5 + ground.y - walker.y)) continue // under a roof
      walker.place(x, ground.y, z)
      up = false; speed = 0
      return true
    }
    return false
  }
  function tick (dx, dz, dt) {
    if (!up) return
    const h = walker.height
    const n = Math.min(80, Math.ceil(Math.max(Math.hypot(dx, dz) / (h * BODY.radius * 0.5), Math.abs(speed) * dt / (h * 0.1), 1)))
    for (let k = 0; k < n && up; k++) {
      const t = dt / n
      time += t
      const p = { x: walker.x + dx / n, y: walker.y, z: walker.z + dz / n }
      const free = walker.push(p, h * 0.02) && open(p.x, p.y, p.z)
      const went = free && Math.hypot(p.x - walker.x, p.z - walker.z) > Math.hypot(dx, dz) / n * 0.5
      if (!went && pull(dx, dz)) return
      if (free) walker.place(p.x, p.y, p.z)
      const by = speed * t - gravity() * t * t / 2
      speed -= gravity() * t
      if (by > 0) {
        const roof = walker.world.ray(walker.x, walker.y + h * 0.5, walker.z, 0, 1, 0, h * 0.55 + by)
        if (roof) { walker.y = Math.max(walker.y, walker.y + roof.distance - h * 0.55); speed = 0 } else walker.y += by
      } else {
        const ground = walker.world.ray(walker.x, walker.y + h * 0.3, walker.z, 0, -1, 0, h * 0.3 - by)
        if (!ground) walker.y += by
        else if (walker.wet(ground.part)) return back()
        else return land(walker.y + h * 0.3 - ground.distance)
      }
      if (time > 6 || walker.y < walker.world.bottom - h) return back()
    }
  }
  return { jump, tick, get up () { return up }, /** How fast they come down, units a second. */ get fall () { return Math.max(0, -speed) } }
}

/** Whether somebody can be where the walker stands: on ground, nothing through them, not inside anything solid. */
const fits = (walker, x, y, z, slope = BODY.slope) => {
  const ground = walker.groundAt(x, y, z)
  return ground && ground.normalY >= slope && walker.clear(x, ground.y, z) && !walker.world.inside(x, ground.y + walker.height * 0.55, z) ? ground : null
}
/** How free the walker stands there: { ground, out: how far the walls push them, over: the room over them, inside }, in their heights. */
export function freedom (walker) {
  const { x, y, z, height: h } = walker, ground = walker.groundAt(x, y, z), p = { x, y: ground?.y ?? y, z }
  const feet = p.y, out = walker.push(p) ? Math.hypot(p.x - x, p.z - z) / h : Infinity
  return { ground, out, over: Math.min(1.1, BODY.step + (walker.world.ray(x, feet + h * BODY.step, z, 0, 1, 0, h)?.distance ?? h) / h), inside: walker.world.inside(x, feet + h * 0.55, z) }
}
/** Whether something has come to stand on them: less free than they were, not only close to what was there. */
export const crowded = (now, before) => now.out > before.out + 0.02 || now.over < before.over - 0.02 || (now.inside && !before.inside)
/** Something new may stand where they stood: the nearest free place, on their own floor first. → { x, y, z } or null */
export function freePlace (walker) {
  const { x, y, z, height: h } = walker
  const here = fits(walker, x, y, z, 0) // they stand there already: on a kerb's edge too
  if (here) return { x, y: here.y, z }
  for (const level of [0, 0.9, 1.8, 3.5, 7]) for (let far = 0.25; far < 24; far *= 1.18) {
    const n = Math.min(48, Math.ceil(far * 8))
    for (let k = 0; k < n; k++) {
      const a = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 2 * Math.PI / n
      const X = x + Math.sin(a) * far * h, Z = z + Math.cos(a) * far * h
      const ground = fits(walker, X, y + level * h, Z)
      if (ground) return { x: X, y: ground.y, z: Z }
    }
  }
  return null
}

/** The surface under (x, y, z) when it is the last one, with no room for a person of height h between it and what else lies there: its y, or null. */
export function lastFloor (world, x, y, z, h) {
  const top = world.ray(x, y, z, 0, -1, 0)
  if (!top) return null
  let from = y - top.distance
  for (let n = 0; n < 12; n++) {
    const next = world.ray(x, from - h * 1e-3, z, 0, -1, 0)
    if (!next) break
    if (next.distance > h) return null
    from -= next.distance + h * 1e-3
  }
  return y - top.distance
}

/**
 * Where somebody floating at `eye` comes down: the first place under them they can stand on, or the nearest beside it;
 * never into water, and not at the foot of it (the rim round a model's sea) while there is another place. → { x, y, z } or null when there is none within `reach`.
 */
export function landingPlace (walker, [x, y, z], reach) {
  const { world, height: h } = walker
  const under = (X, Z) => {
    let from = y
    for (let n = 0; n < 12; n++) {
      const hit = world.ray(X, from, Z, 0, -1, 0)
      if (!hit || walker.wet(hit.part)) return null
      const at = from - hit.distance, ground = fits(walker, X, at, Z)
      if (ground) return { x: X, y: ground.y, z: Z }
      from = at - h * 0.01
    }
    return null
  }
  const low = spot => [2, 5].some(far => [0, 1, 2, 3, 4, 5, 6, 7].some(k => {
    const hit = world.ray(spot.x + Math.sin(k * Math.PI / 4) * far * h, y, spot.z + Math.cos(k * Math.PI / 4) * far * h, 0, -1, 0)
    return hit && walker.wet(hit.part) && y - hit.distance > spot.y + h * 0.05
  }))
  const here = under(x, z)
  if (here && !low(here)) return here
  let second = here
  for (let far = 0.4 * h; far < reach; far *= 1.25) {
    let best = null
    for (let k = 0; k < 24; k++) {
      const found = under(x + Math.sin(k * Math.PI / 12) * far, z + Math.cos(k * Math.PI / 12) * far)
      if (!found) continue
      if (low(found)) second ||= found
      else if (!best || found.y > best.y) best = found // the least way down
    }
    if (best) return best
  }
  return second
}

// ---- where to begin --------------------------------------------------------------------------------------------------
const GROUND_WORDS = /\b(quay|street|road|path|pavement|sidewalk|square|plaza|yard|courtyard|promenade|pier|deck|platform|floor|lawn|ground|field|terrace)\b/i

/**
 * A good place to stand and what to look at: open ground (one that is named as ground first), looking at the most of what
 * stands higher than the eyes, not at a wall. → { x, y, z, yaw } (yaw in radians, 0 looks to -z) or null.
 */
export function startingPlace (world, { height, names = [], wet = () => false }) {
  const { tri, parts, count } = world
  const walker = makeWalker(world, { height, wet })
  /** Whether there is water anywhere above: the bottom of the sea. */
  const under = p => { for (let y = p[1] + height * 0.01, n = 0; n < 12; n++) { const hit = world.ray(p[0], y, p[2], 0, 1, 0); if (!hit) return false; if (wet(hit.part)) return true; y += hit.distance + height * 0.01 } return false }
  const tops = []
  for (let i = 0; i < count; i++) {
    const t = i * 9
    const ax = tri[t + 3] - tri[t], az = tri[t + 5] - tri[t + 2], bx = tri[t + 6] - tri[t], bz = tri[t + 8] - tri[t + 2]
    const flat = Math.abs(az * bx - ax * bz) / 2
    if (flat < height * height * 0.01 || world.normalY(i) < 0.85 || wet(parts[i])) continue
    tops.push({ i, area: Math.min(flat, height * height * 40), named: GROUND_WORDS.test(names[parts[i]] || '') })
  }
  // Under the open sky before under a roof: land and quays are often drawn hollow, with a floor inside.
  const named = tops.filter(top => top.named)
  // A passage goes on two ways only: that will do where there is nothing wider.
  return look(named, true) || look(tops, true) || look(named) || look(tops) || look(named, true, 2) || look(tops, true, 2) || look(named, false, 2) || look(tops, false, 2)

  function look (tops, open = false, ways = 4) {
    let total = 0
    for (const top of tops) total += top.area
    if (!tops.length) return null
    let seed = 7
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    let best = null
    for (let n = 0; n < 400; n++) {
      let at = random() * total
      const { i } = tops.find(top => (at -= top.area) <= 0) || tops[tops.length - 1]
      let u = random(), v = random()
      if (u + v > 1) { u = 1 - u; v = 1 - v }
      const t = i * 9
      const p = [0, 1, 2].map(k => tri[t + k] + (tri[t + 3 + k] - tri[t + k]) * u + (tri[t + 6 + k] - tri[t + k]) * v)
      const ground = walker.groundAt(p[0], p[1], p[2])
      if (!ground || Math.abs(ground.y - p[1]) > height * 0.05 || !walker.clear(p[0], p[1], p[2])) continue
      if (open ? world.ray(p[0], p[1] + height * 0.01, p[2], 0, 1, 0) : under(p)) continue
      // Room to take a few steps, the ground going on.
      const steps = [0, 1, 2, 3, 4, 5, 6, 7].filter(k => { const a = k * Math.PI / 4; return walker.groundAt(p[0] + Math.sin(a) * height * 1.5, p[1], p[2] + Math.cos(a) * height * 1.5) }).length
      if (steps < ways) continue
      const eye = p[1] + height * BODY.eye
      // What is seen each way round: rays in a fan; a good view meets things, some way off, reaching above the eyes.
      const seen = Array.from({ length: 24 }, (_, k) => {
        const a = k * Math.PI / 12
        const what = new Set() // many things to see: a street of houses, not one cliff
        let worth = 0
        for (const lift of [0, 0.22, 0.45]) {
          const hit = world.ray(p[0], eye, p[2], -Math.sin(a) * Math.cos(lift), Math.sin(lift), -Math.cos(a) * Math.cos(lift), height * 60)
          if (!hit) continue
          const far = hit.distance / height
          what.add(hit.part)
          worth += far < 3 ? -3 : (far > 30 ? 0.5 : 1) * (1 + lift)
        }
        return worth + what.size * 0.5
      })
      for (let k = 0; k < 24; k++) {
        const view = seen[k] * 2 + (seen[(k + 1) % 24] + seen[(k + 23) % 24]) * 1.5 + seen[(k + 2) % 24] + seen[(k + 22) % 24]
        const score = view + steps * 0.2
        if (!best || score > best.score) best = { score, x: p[0], y: p[1], z: p[2], yaw: k * Math.PI / 12 }
      }
    }
    if (!best) return null
    const { x, y, z, yaw } = best
    return { x, y, z, yaw }
  }
}
