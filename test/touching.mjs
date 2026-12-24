// touching.mjs: how near the drawn surfaces of a scene come to each other, measured on their triangles.
import { engine } from './hidden.mjs'

const three = await engine(`
  export { checkFigure } from './schema.mjs'
  export { buildFigure } from './build.mjs'
  export { createLook } from './materials.mjs'
  export { Vector3, Triangle, Matrix4, Ray } from 'three'
`)
export const { checkFigure, buildFigure, createLook, Vector3 } = three
const { Triangle, Matrix4, Ray } = three

export function stage (model) {
  const spec = checkFigure(JSON.parse(JSON.stringify(model)))
  if (!spec.ok) throw Error(spec.error)
  const scene = buildFigure(spec.figure, createLook())
  scene.schedule(0, 0)
  scene.update(1, 0)
  const matrix = new Matrix4()
  /** The corners and triangles, in the scene, of all parts whose name fits. */
  const mesh = (time, fits) => {
    scene.update(1e5, time)
    const points = [], faces = []
    for (const leaf of scene.leaves) if (fits.test(leaf.node.name || '')) for (const { solid } of leaf.batches) for (let k = 0; k < solid.count; k++) {
      solid.getMatrixAt(k, matrix)
      matrix.premultiply(solid.matrixWorld)
      const pos = solid.geometry.attributes.position, first = points.length, index = solid.geometry.index
      for (let i = 0; i < pos.count; i++) points.push(new Vector3().fromBufferAttribute(pos, i).applyMatrix4(matrix))
      const n = index ? index.count : pos.count, at = i => points[first + (index ? index.getX(i) : i)]
      for (let i = 0; i < n; i += 3) { const face = new Triangle(at(i), at(i + 1), at(i + 2)); if (face.getArea() > 1e-12) faces.push(face) }
    }
    if (!points.length) throw Error('no part fits ' + fits)
    return { points, faces }
  }
  /** The least distance from one to the other, metres; below 0 how deep the deepest point is inside. */
  const gap = (time, some, other, { every = 3, near = 0.12 } = {}) => {
    const a = mesh(time, some), b = mesh(time, other), v = new Vector3(), hit = new Vector3(), ray = new Ray(new Vector3(), new Vector3(0.31, 0.89, 0.33).normalize())
    let least = Infinity
    const boxes = b.faces.map(f => [f, Math.max(f.a.distanceTo(f.b), f.a.distanceTo(f.c))])
    for (let i = 0; i < a.points.length; i += every) {
      const p = a.points[i]
      let far = near
      for (const [f, size] of boxes) {
        if (Math.abs(f.a.x - p.x) > far + size || Math.abs(f.a.y - p.y) > far + size || Math.abs(f.a.z - p.z) > far + size) continue
        far = Math.min(far, f.closestPointToPoint(p, v).distanceTo(p))
      }
      if (far >= near) { least = Math.min(least, near); continue }
      if (far < 0.0002) { least = Math.min(least, far); continue }
      ray.origin.copy(p)
      let through = 0
      for (const f of b.faces) if (ray.intersectTriangle(f.a, f.b, f.c, false, hit)) through++
      least = Math.min(least, through % 2 ? -far : far)
    }
    return least
  }
  return { scene, mesh, gap, dispose: () => scene.dispose() }
}
