// Construction targets: current parent-local copy poses → a world-space pointer destination.
// The transform is also returned through the caller's scratch matrix for visibility/facing checks.
export function constructionPoint (piece, point, transform) {
  const leaf = piece.leaf
  const batch = leaf.batches[piece.side] || leaf.batches[0]
  const pose = leaf.copyMatrices?.[piece.c]
  if (!batch || !pose) return null
  transform.multiplyMatrices(batch.holder.matrixWorld, pose)
  const ring = leaf.node.around
  if (ring?.count > 1 && Math.abs(ring.arc ?? 360) === 360 && !leaf.node.spread && !leaf.flow) {
    // A complete ring's copy origins average to its centre. Use unscaled current poses: this includes hub riders,
    // local animation and repeated rows while remaining independent of each blade's grow-in scale.
    point.set(0, 0, 0)
    for (const copy of leaf.copyMatrices) {
      const values = copy.elements
      point.x += values[12]; point.y += values[13]; point.z += values[14]
    }
    point.multiplyScalar(1 / leaf.copyMatrices.length)
    return point.applyMatrix4(batch.holder.matrixWorld)
  }
  if (leaf.contact && leaf.flush) point.copy(leaf.contact); else point.set(0, 0, 0)
  return point.applyMatrix4(transform)
}
