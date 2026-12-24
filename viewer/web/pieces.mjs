// What is under the pointer or the dot, fast enough to ask while walking: the piece, which copy of it, and the THING it
// is a piece of (a person, a lamp post, a house). Every shape has a tree of its triangles (world.mjs), kept until the
// next save; every copy is asked where it stands now, so moving parts are found where they are.
import { buildTree, makeWorld } from './world.mjs'

const THING = 0.35 // a thing is at most this share of the whole model's diagonal: a house, not the hillside
const NOT_TOUCHED = new Set(['atmosphere', 'cloud'])
const counted = name => typeof name === 'string' && /^(item|part|piece|shape|group|object)?[\s_-]*\d+$/i.test(name)
const insideOf = node => node.group || node.parts

/** How many times a node is drawn by its own words. (The engine sets copies out in this order too: outermost first.) */
export function copiesOf (node) {
  const flow = [node.move || node.motion || []].flat().find(each => each?.type === 'flow')
  return (node.repeat?.count || 1) * (node.around?.count || 1) * (node.spread?.count || 1) * (node.mirror ? 2 : 1) * (flow ? flow.count ?? 6 : 1)
}

/** parts → Map(id → { id, name, node, parent, copies (its own and those of all it sits in), leaves }) */
export function indexParts (lists) {
  const nodes = new Map()
  const walk = (list, parent) => {
    const leaves = []
    for (const node of list || []) {
      const entry = { id: node.id, name: node.name && !counted(node.name) ? node.name : null, node, parent, copies: copiesOf(node) * (parent?.copies || 1), leaves: [] }
      if (node.id) nodes.set(node.id, entry)
      entry.leaves = insideOf(node) ? walk(insideOf(node), entry) : [entry]
      leaves.push(...entry.leaves)
    }
    return leaves
  }
  for (const list of lists) walk(list, null)
  return nodes
}

/** The nodes that are the same thing written several times ("Townsperson"), itself among them. */
export function alike (nodes, id) {
  const own = nodes.get(id)
  if (!own?.name) return own ? [own] : []
  const kind = entry => insideOf(entry.node) ? 'group' : entry.node.shape || entry.node.kit
  const within = entry => { for (let at = entry.parent; at; at = at.parent) if (at.name === entry.name) return true; return false }
  if (within(own)) return [own]
  return [...nodes.values()].filter(entry => entry.name === own.name && kind(entry) === kind(own) && !within(entry))
}

const mul = (a, b, out) => {
  for (let c = 0; c < 16; c += 4) for (let r = 0; r < 4; r++) out[c + r] = a[r] * b[c] + a[r + 4] * b[c + 1] + a[r + 8] * b[c + 2] + a[r + 12] * b[c + 3]
  return out
}

export function createPieces (scene) {
  let figure = null
  let stale = true
  let turn = 0 // how often it was read: what was found before belongs to an older model
  let list = [] // { mesh, id, first: how many copies of its part come before it }
  let nodes = new Map()
  let totals = new Map() // a leaf's id → all its copies
  let things = new Map()
  let trees = new WeakMap() // geometry → what makeWorld gives
  let whole = 1
  let eye = null // the camera of the last picture: { world, projection, both }
  const one = new Float64Array(16)

  function look () {
    if (!scene.figure) return false
    if (figure === scene.figure && !stale) return true
    if (figure !== scene.figure) trees = new WeakMap()
    figure = scene.figure
    stale = false
    turn++
    const { spec, debug } = figure
    nodes = indexParts([spec.parts, spec.objects])
    for (const entry of nodes.values()) if (scene.has(entry.id)) entry.name = scene.trail(entry.id)[0].name // as written: the engine numbers names that come twice
    things = new Map(); totals = new Map()
    list = (debug.meshes ? debug.meshes().map(mesh => ({ mesh, id: mesh.userData.id })) : older(debug)).filter(({ mesh }) => { const preset = mesh.material?.userData?.figure?.preset; return preset && !NOT_TOUCHED.has(preset) })
    for (const item of list) { item.first = totals.get(item.id) || 0; totals.set(item.id, item.first + item.mesh.count) }
    ready()
    return true
  }
  /** For an engine whose meshes do not say whose they are: by name, in the order they were made. */
  function older (debug) {
    const found = []
    debug.scene.traverse(mesh => { if (mesh.isInstancedMesh && mesh.material?.userData?.figure?.preset) found.push({ mesh }) })
    found.sort((a, b) => a.mesh.id - b.mesh.id)
    const owners = new Map()
    for (const part of debug.starts()) { const name = part.name || ''; if (!owners.has(name)) owners.set(name, []); for (let n = 0; n < part.sides; n++) owners.get(name).push(part.id) }
    for (let n = found.length; n--;) found[n].id = owners.get(found[n].mesh.name || '')?.pop()
    return found.filter(each => each.id)
  }

  function treeOf (geometry) {
    let tree = trees.get(geometry)
    if (tree) return tree
    const place = geometry.attributes.position.array, index = geometry.index?.array
    const count = Math.floor((index ? index.length : place.length / 3) / 3)
    const triangles = new Float32Array(count * 9)
    for (let i = 0; i < count * 3; i++) { const p = (index ? index[i] : i) * 3; triangles[i * 3] = place[p]; triangles[i * 3 + 1] = place[p + 1]; triangles[i * 3 + 2] = place[p + 2] }
    trees.set(geometry, tree = makeWorld(buildTree(triangles, Uint32Array.from({ length: count }, (_, i) => i)))) // each knows which it was
    return tree
  }
  /** The trees, made while nothing else is going on. */
  let waiting = 0
  function ready () {
    const idle = window.requestIdleCallback || (go => setTimeout(() => go({ timeRemaining: () => 4 }), 30))
    const mine = ++waiting, todo = [...new Set(list.map(each => each.mesh.geometry))]
    const go = left => { while (mine === waiting && todo.length && left.timeRemaining() > 2) treeOf(todo.pop()); if (mine === waiting && todo.length) idle(go) }
    idle(go)
  }

  const shows = mesh => mesh.visible && mesh.parent?.visible
  /** The copy's place in the world, or null while it is not there. */
  function placeOf (mesh, n, out = one) {
    mul(mesh.matrixWorld.elements, mesh.instanceMatrix.array.subarray(n * 16, n * 16 + 16), out)
    const det = out[0] * (out[5] * out[10] - out[9] * out[6]) - out[4] * (out[1] * out[10] - out[9] * out[2]) + out[8] * (out[1] * out[6] - out[5] * out[2])
    return Math.abs(det) < 1e-12 ? null : out
  }

  /** x, y in px → { id: the piece, at: which copy of it, point, normal: the way the surface faces, distance } or null. `gone(point)`: cut away there. */
  function under (x, y, gone) {
    if (!look() || !eye) return null
    const { world: w, projection: p } = eye
    const cx = (x / scene.canvas.clientWidth * 2 - 1 + p[8]) / p[0], cy = (1 - y / scene.canvas.clientHeight * 2 + p[9]) / p[5]
    let dx = w[0] * cx + w[4] * cy - w[8], dy = w[1] * cx + w[5] * cy - w[9], dz = w[2] * cx + w[6] * cy - w[10]
    const long = Math.hypot(dx, dy, dz)
    dx /= long; dy /= long; dz /= long
    const ox = w[12], oy = w[13], oz = w[14]
    let best = null, far = Infinity
    for (const item of list) {
      const { mesh } = item
      if (!shows(mesh)) continue
      const { geometry } = mesh
      if (!geometry.boundingSphere) geometry.computeBoundingSphere()
      const { center: c, radius } = geometry.boundingSphere
      for (let n = 0; n < mesh.count; n++) {
        const m = placeOf(mesh, n)
        if (!m) continue
        const sx = m[0] * c.x + m[4] * c.y + m[8] * c.z + m[12] - ox, sy = m[1] * c.x + m[5] * c.y + m[9] * c.z + m[13] - oy, sz = m[2] * c.x + m[6] * c.y + m[10] * c.z + m[14] - oz
        const r2 = radius * radius * Math.max(m[0] * m[0] + m[1] * m[1] + m[2] * m[2], m[4] * m[4] + m[5] * m[5] + m[6] * m[6], m[8] * m[8] + m[9] * m[9] + m[10] * m[10])
        const along = sx * dx + sy * dy + sz * dz, off = sx * sx + sy * sy + sz * sz - along * along
        if (off > r2) continue
        const half = Math.sqrt(r2 - off)
        if (along + half < 0 || along - half > far) continue
        // The ray in the shape's own space, not made a unit again: a distance along it is a distance in the world.
        const a = m[0], b = m[4], cc = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10]
        const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = 1 / (a * A + b * B + cc * C)
        const D = cc * h - b * i, E = a * i - cc * g, F = b * g - a * h, G = b * f - cc * e, H = cc * d - a * f, I = a * e - b * d
        const px = ox - m[12], py = oy - m[13], pz = oz - m[14]
        const qx = (A * px + D * py + G * pz) * det, qy = (B * px + E * py + H * pz) * det, qz = (C * px + F * py + I * pz) * det
        const vx = (A * dx + D * dy + G * dz) * det, vy = (B * dx + E * dy + H * dz) * det, vz = (C * dx + F * dy + I * dz) * det
        const tree = treeOf(geometry)
        let from = 0, hit
        for (let tries = 0; tries < 12; tries++) {
          hit = tree.ray(qx + vx * from, qy + vy * from, qz + vz * from, vx, vy, vz, far - from)
          if (!hit || !gone) break
          const t = from + hit.distance
          if (!gone([ox + dx * t, oy + dy * t, oz + dz * t])) break
          from = t + 1e-4 * Math.max(1, t); hit = null
        }
        if (!hit) continue
        far = from + hit.distance
        best = { id: item.id, at: item.first + n, mesh, n, face: hit.part }
      }
    }
    if (!best) return null
    // A piece the engine made of a kit is the kit's.
    let entry = nodes.get(best.id)
    while (entry && !scene.has(entry.id)) entry = entry.parent
    return entry ? { id: entry.id, leaf: best.id, at: best.at, distance: far, point: [ox + dx * far, oy + dy * far, oz + dz * far], normal: facing(best, [dx, dy, dz]) } : null
  }
  /** x, y in px → where that is on a level floor `high`, as `under` gives it, or null: above the horizon. */
  function onFloor (x, y, high) {
    if (!eye) return null
    const { world: w, projection: p } = eye
    const cx = (x / scene.canvas.clientWidth * 2 - 1 + p[8]) / p[0], cy = (1 - y / scene.canvas.clientHeight * 2 + p[9]) / p[5]
    const way = [0, 1, 2].map(k => w[k] * cx + w[k + 4] * cy - w[k + 8]), long = Math.hypot(...way), t = (high - w[13]) / way[1]
    return t > 0 && w[13] > high ? { floor: true, distance: t * long, point: [w[12] + way[0] * t, high, w[14] + way[2] * t], normal: [0, 1, 0] } : null
  }
  /** Which way the triangle hit faces: toward whoever looks at it. */
  function facing ({ mesh, n, face }, look) {
    const m = placeOf(mesh, n), place = mesh.geometry.attributes.position.array, index = mesh.geometry.index?.array
    const [a, b, c] = [0, 1, 2].map(k => { const p = (index ? index[face * 3 + k] : face * 3 + k) * 3; return [0, 1, 2].map(r => m[r] * place[p] + m[r + 4] * place[p + 1] + m[r + 8] * place[p + 2] + m[r + 12]) })
    const u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k])
    const out = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], long = Math.hypot(...out) || 1
    const turned = out.reduce((sum, w, k) => sum + w * look[k], 0) > 0 ? -1 : 1
    return out.map(w => w * turned / long)
  }
  /** Open ground: level, and wider than any thing that stands on it. */
  const open = found => found.normal[1] > 0.9 && across(boxOf(drawn(thing(found), numberOf(thing(found), found)))) > whole * THING

  /** The copies drawn for a node: all, or the one with that number (0, 1, …) → [{ mesh, n }] */
  function drawn (id, number = null) {
    const own = look() && nodes.get(id)
    if (!own) return []
    const leaves = new Set(own.leaves.map(each => each.id)), out = []
    for (const { mesh, id: leaf, first } of list) {
      if (!leaves.has(leaf) || !shows(mesh)) continue
      const each = totals.get(leaf) / own.copies
      for (let n = 0; n < mesh.count; n++) if (number === null || Math.floor((first + n) / each) === number) out.push({ mesh, n })
    }
    return out
  }
  /** Which copy of `id` a found piece belongs to. */
  const numberOf = (id, found) => { const own = nodes.get(id); return own && totals.has(found.leaf) ? Math.floor(found.at / (totals.get(found.leaf) / own.copies)) : 0 }

  /** The box some copies stand in → { low, high } or null. `exact` by every corner of the shapes. */
  function boxOf (items, exact = false) {
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
    const spot = (m, x, y, z) => { for (let k = 0; k < 3; k++) { const v = m[k] * x + m[k + 4] * y + m[k + 8] * z + m[k + 12]; if (v < low[k]) low[k] = v; if (v > high[k]) high[k] = v } }
    for (const { mesh, n } of items) {
      const m = placeOf(mesh, n)
      if (!m) continue
      if (exact) { const { array } = mesh.geometry.attributes.position; for (let i = 0; i < array.length; i += 3) spot(m, array[i], array[i + 1], array[i + 2]); continue }
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
      const { min, max } = mesh.geometry.boundingBox
      for (let k = 0; k < 8; k++) spot(m, k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z)
    }
    return low[0] < Infinity ? { low, high } : null
  }
  const across = box => box ? Math.hypot(...box.low.map((v, k) => box.high[k] - v)) : 0

  /** The thing a found piece is part of: the widest group with a name that is not a whole hillside; else without one. */
  function thing (found) {
    if (things.has(found.leaf)) return things.get(found.leaf)
    let named = null, any = null
    for (let at = nodes.get(found.id); at; at = at.parent) {
      if (scene.isPlace?.(at.id)) break
      if (any && across(boxOf(drawn(at.id, numberOf(at.id, found)))) > whole * THING) break
      any = at
      if (at.name) named = at
    }
    const id = (named || any).id
    things.set(found.leaf, id)
    return id
  }
  /** "3 of 11": this one among its copies and the parts written the same → { number, of, made } or null for the only one. */
  function among (id, number) {
    let before = 0, of = 0
    const same = alike(nodes, id)
    for (const entry of same) { if (entry.id === id) before = of; of += entry.copies }
    return of > 1 ? { number: before + number + 1, of, made: same.length > 1 ? 'separate parts' : 'one part repeated' } : null
  }

  return {
    under, onFloor, drawn, boxOf, thing, open, among, numberOf,
    /** What a chosen part or a message's `about` covers: { id, copy: { number, of, all } or nothing }. */
    covered ({ id, copy }) {
      if (!look()) return []
      const same = alike(nodes, id)
      if (copy?.all) return same.flatMap(entry => drawn(entry.id))
      if (!copy?.number) return drawn(id)
      let left = copy.number - 1
      for (const entry of same) { if (left < entry.copies) return drawn(entry.id, left); left -= entry.copies }
      return drawn(id)
    },
    alike: id => look() ? alike(nodes, id).map(entry => entry.id) : [],
    name: id => nodes.get(id)?.name || null,
    get turn () { look(); return turn },
    /** Read again before the next question: a save, or pieces that have come to stand. */
    renew (size) { stale = true; if (size) whole = size },
    /** After each picture: where it was seen from. */
    seen () {
      const { camera } = scene.figure.debug
      const world = Float64Array.from(camera.matrixWorld.elements), projection = Float64Array.from(camera.projectionMatrix.elements)
      eye = { world, projection, both: mul(projection, camera.matrixWorldInverse.elements, new Float64Array(16)) }
    },
    /** For the outline: each copy's shape and the matrix that puts it on the window. */
    onWindow (items) {
      if (!eye) return []
      return items.flatMap(({ mesh, n }) => { const m = shows(mesh) && placeOf(mesh, n); return m ? [{ geometry: mesh.geometry, matrix: mul(eye.both, m, new Float32Array(16)) }] : [] })
    },
    /** A place in the model → [x, y] in px, or null behind the eye. */
    toWindow ([x, y, z]) {
      const e = eye.both, d = e[3] * x + e[7] * y + e[11] * z + e[15]
      return d > 1e-6 ? [((e[0] * x + e[4] * y + e[8] * z + e[12]) / d + 1) * scene.canvas.clientWidth / 2, (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / d) * scene.canvas.clientHeight / 2] : null
    },
    /** The rectangle in px some copies take on the window, or null. */
    frame (items) {
      const box = boxOf(items)
      if (!box || !eye) return null
      const e = eye.both, out = [Infinity, Infinity, -Infinity, -Infinity], w = scene.canvas.clientWidth, h = scene.canvas.clientHeight
      for (let k = 0; k < 8; k++) {
        const x = k & 1 ? box.high[0] : box.low[0], y = k & 2 ? box.high[1] : box.low[1], z = k & 4 ? box.high[2] : box.low[2]
        const d = e[3] * x + e[7] * y + e[11] * z + e[15]
        if (d <= 1e-6) continue
        const px = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / d + 1) * w / 2, py = (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / d) * h / 2
        out[0] = Math.min(out[0], px); out[1] = Math.min(out[1], py); out[2] = Math.max(out[2], px); out[3] = Math.max(out[3], py)
      }
      return out[0] < Infinity ? out : null
    }
  }
}
