// subject-frame.mjs — the box the camera keeps on a board. Pure arithmetic on boxes (three's Box3), so a test can
// check it without WebGL.
//
// If a step that builds on one object made that object alone the subject, what stands beside it would be cropped and
// the size of everything would change at every step. So the subject on a board is every real object on it (not the board, not scenery), always: a step never narrows it. The board must still not set the
// frame (a plane on a long runway): objects set it, the ground runs off and fades.
import { Box3, Vector3 } from 'three'

// restTops follows first appearance, even if the first leaf of a subject is scenery.
export function subjectIds ({ leaves, restTops }) {
  const real = new Set()
  for (const leaf of leaves) if (!leaf.node.board && !leaf.eff?.scenery) real.add(leaf.topId)
  return [...restTops.keys()].filter(id => id && id !== 'board' && real.has(id))
}

/**
 * How far the camera keeps the way an advance takes things (a share of their size each way, allObjectsBox). While the
 * traveller is followed (build.mjs follow) the world runs beneath it and it stays at home: a little reach is enough.
 * While nothing is followed, the frame holds its whole way: no limit but the extent of
 * what moves.
 */
export const reachFor = (following, share) => (following ? share : 1e6)

/**
 * The box of every real object at rest (`rests`: their resting boxes), a little of the way an advance takes them
 * (`reachShare` of their size each way, never beyond `core`, the box of everything in motion), then `margin` of the
 * largest side all round, the board's slab under it (`floorY`), kept inside `base` (the scene's box). Null when empty.
 */
export function allObjectsBox ({ rests, core = null, reachShare = 0, margin = 0, floorY = null, base = null }) {
  const rest = new Box3()
  for (const box of rests) if (box && !box.isEmpty()) rest.union(box)
  if (rest.isEmpty()) return null
  const keep = rest.clone()
  if (core && !core.isEmpty() && reachShare > 0) {
    const reach = rest.getSize(new Vector3()).multiplyScalar(reachShare)
    keep.min.min(rest.min.clone().sub(reach).max(core.min))
    keep.max.max(rest.max.clone().add(reach).min(core.max))
  }
  const size = keep.getSize(new Vector3())
  keep.expandByScalar(Math.max(size.x, size.y, size.z) * margin)
  if (floorY !== null) keep.min.y = Math.min(keep.min.y, floorY)
  if (base) keep.intersect(base)
  return keep.isEmpty() ? null : keep
}
