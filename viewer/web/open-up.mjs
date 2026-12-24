// Moves the pieces for the eye only: pulled apart from the middle, or grown out of nothing in the replay. The model and
// its motion stay as they are. The engine spreads a model along one axis, piece after piece, which suits a pump or a
// lens; a town of two hundred things becomes a queue. So this goes out from the middle, every group from its own.
const DEEPER = 0.45 // a group's pieces leave it by less than the group leaves the whole

/**
 * list: [{ mesh, id }]; chainOf(id): the ids from the outermost group in to the piece itself; three: { Vector3, Matrix4 }
 */
export function createPlaces (list, chainOf, { Vector3, Matrix4 }) {
  const boxes = new Map() // node id → [low, high]; '' the whole
  const inside = new Map() // node id → the ids just inside it
  const entries = []
  const one = new Matrix4(), all = new Matrix4(), spot = new Vector3()
  const grow = (key, point) => { let box = boxes.get(key); if (!box) boxes.set(key, box = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity)]); box[0].min(point); box[1].max(point) }
  for (const { mesh, id } of list) {
    const holder = mesh.parent
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    const { min, max } = mesh.geometry.boundingBox
    const low = new Vector3(Infinity, Infinity, Infinity), high = new Vector3(-Infinity, -Infinity, -Infinity)
    for (let n = 0; n < mesh.count; n++) {
      mesh.getMatrixAt(n, one)
      if (Math.abs(one.determinant()) < 1e-18) continue
      all.multiplyMatrices(mesh.matrixWorld, one)
      for (let k = 0; k < 8; k++) { spot.set(k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z).applyMatrix4(all); low.min(spot); high.max(spot) }
    }
    const chain = id ? chainOf(id) : []
    const entry = { mesh, holder, id, chain, base: holder.matrix.clone(), out: new Vector3(), middle: null, still: true }
    if (low.x < Infinity) {
      for (const key of ['', ...chain]) { grow(key, low); grow(key, high) }
      for (const [n, key] of chain.entries()) { const home = n ? chain[n - 1] : ''; if (!inside.has(home)) inside.set(home, new Set()); inside.get(home).add(key) }
      entry.middle = low.clone().add(high).multiplyScalar(0.5).applyMatrix4(one.copy(holder.parent.matrixWorld).invert())
    }
    entries.push(entry)
  }
  const middle = key => boxes.get(key)[0].clone().add(boxes.get(key)[1]).multiplyScalar(0.5)
  const middles = new Map([...boxes.keys()].map(key => [key, middle(key)]))
  for (const entry of entries) {
    if (!entry.middle) continue
    let share = 1, home = ''
    for (const key of entry.chain) {
      if (inside.get(home).size > 1) { entry.out.addScaledVector(spot.subVectors(middles.get(key), middles.get(home)), share); share *= DEEPER }
      home = key
    }
  }

  const back = new Matrix4(), step = new Vector3(), about = new Matrix4()
  return {
    /** apart: 0 together, 1 well apart; size(id): how big each piece is now, 0 gone, 1 whole. */
    set (apart, size = null) {
      for (const entry of entries) {
        const { holder, base, out } = entry
        const scale = size ? size(entry.id) : 1
        holder.visible = scale > 0
        const still = !apart && (scale === 1 || !scale)
        if (still && entry.still) continue
        entry.still = still
        holder.matrix.copy(base)
        if (scale > 0 && scale < 1 && entry.middle) {
          const { x, y, z } = entry.middle
          holder.matrix.premultiply(about.makeScale(scale, scale, scale).setPosition(x * (1 - scale), y * (1 - scale), z * (1 - scale)))
        }
        if (apart) {
          // The way out is told in the room's directions; the holder may sit in something that turns.
          back.copy(holder.parent.matrixWorld).setPosition(0, 0, 0).invert()
          step.copy(out).multiplyScalar(apart).applyMatrix4(back)
          holder.matrix.elements[12] += step.x; holder.matrix.elements[13] += step.y; holder.matrix.elements[14] += step.z
        }
        holder.matrixWorldNeedsUpdate = true
      }
    },
    /** How far a mesh stands from its own place now. */
    away: (mesh, apart) => { const entry = entries.find(each => each.mesh === mesh); return entry ? entry.out.clone().multiplyScalar(apart) : null }
  }
}
