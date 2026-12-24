// seen.mjs — what a camera truly sees: every part in a flat colour of its own, drawn small, and the points counted.
// A part behind a wall counts for nothing, one half hidden for its half. For words about a picture (tools/prompt.mjs).
import { DoubleSide, InstancedMesh, MeshBasicMaterial, NearestFilter, PerspectiveCamera, Scene, Vector3, Vector4, WebGLRenderTarget } from 'three'
import { PRESETS } from './presets.mjs'

export function createSeen (renderer) {
  let target = null
  const paints = []
  const paint = n => paints[n] ||= (() => { const m = new MeshBasicMaterial({ side: DoubleSide, toneMapped: false, fog: false }); m.color.setRGB(((n + 1) & 255) / 255, ((n + 1) >> 8 & 255) / 255, ((n + 1) >> 16 & 255) / 255); return m })()
  const clear = leaf => Boolean(PRESETS[leaf.preset]?.glass || PRESETS[leaf.preset]?.atmosphere)

  /** The leaves of `figure` as they stand, seen by `shot` (pictureCamera's shape) → [{ leaf, share, box, distance }]. */
  return function seen (figure, shot, width, height) {
    if (!target || target.width !== width || target.height !== height) { target?.dispose(); target = new WebGLRenderTarget(width, height, { minFilter: NearestFilter, magFilter: NearestFilter }) }
    const camera = new PerspectiveCamera(shot.fov, width / height, shot.near, shot.far)
    camera.position.fromArray(shot.position); camera.lookAt(...shot.target); camera.updateMatrixWorld()
    const firm = new Scene(), through = new Scene()
    figure.leaves.forEach((leaf, n) => {
      if (leaf.mode === 'hole') return
      for (const { holder, solid } of leaf.batches) {
        if (holder && !holder.visible) continue
        const mesh = new InstancedMesh(solid.geometry, paint(n), 0)
        mesh.instanceMatrix = solid.instanceMatrix; mesh.count = solid.count
        mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = mesh.frustumCulled = false
        mesh.matrixWorld.copy(solid.matrixWorld)
        ;(clear(leaf) ? through : firm).add(mesh)
      }
    })
    const was = { target: renderer.getRenderTarget(), colour: renderer.getClearColor(new Vector4()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear, shadows: renderer.shadowMap.autoUpdate }
    const out = new Map(), bytes = new Uint8Array(width * height * 4), ahead = camera.getWorldDirection(new Vector3())
    try {
      renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.autoClear = false; renderer.shadowMap.autoUpdate = false
      renderer.clear()
      for (const scene of [firm, through]) { // what one sees through lies over the rest and hides none of it
        if (!scene.children.length) continue
        if (scene === through) renderer.clearColor()
        renderer.render(scene, camera)
        renderer.readRenderTargetPixels(target, 0, 0, width, height, bytes)
        for (let i = 0; i < width * height; i++) {
          const n = bytes[i * 4] + (bytes[i * 4 + 1] << 8) + (bytes[i * 4 + 2] << 16) - 1
          if (n < 0) continue
          const x = i % width / width, y = 1 - Math.floor(i / width) / height, found = out.get(n)
          if (!found) out.set(n, { count: 1, box: [x, y, x, y] })
          else { found.count++; const b = found.box; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y) }
        }
      }
    } finally { renderer.setRenderTarget(was.target); renderer.setClearColor(was.colour, was.alpha); renderer.autoClear = was.auto; renderer.shadowMap.autoUpdate = was.shadows }
    const at = new Vector3()
    return [...out].map(([n, { count, box }]) => {
      const leaf = figure.leaves[n], { solid } = leaf.batches[0]
      if (!solid.geometry.boundingSphere) solid.geometry.computeBoundingSphere()
      at.copy(solid.geometry.boundingSphere.center).applyMatrix4(solid.matrixWorld).sub(camera.position)
      return { leaf, share: count / (width * height), box, distance: at.dot(ahead) }
    })
  }
}
