// What of a model's motion is in sight (movers.mjs createWatch).
import test from 'node:test'
import assert from 'node:assert/strict'
import { engine } from './hidden.mjs'

const { createWatch, BoxGeometry, Group, InstancedMesh, Matrix4, PerspectiveCamera, Vector3 } = await engine(`
  export { createWatch } from './movers.mjs'
  export { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three'`)

const camera = new PerspectiveCamera(50, 1, 0.1, 200)
const lookTo = (x, y, z) => { camera.position.set(0, 1.7, 0); camera.lookAt(x, y, z); camera.updateMatrixWorld(true) }
const over = { floor: 0, way: new Vector3(0, 1, 0) }
const stage = () => { const root = new Group(), mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), undefined, 2); mesh.setMatrixAt(0, new Matrix4().makeTranslation(0, 1, -10)); mesh.setMatrixAt(1, new Matrix4().makeTranslation(0, 1, 10)); root.add(mesh); root.updateMatrixWorld(true); return { root, mesh } }

test('only what moves in sight counts, by how far it goes seen from the eye', () => {
  const { root, mesh } = stage(), watch = createWatch()
  lookTo(0, 1, -10)
  assert.ok(watch.seen(root, camera, over) > 0, 'the first look cannot tell')
  assert.equal(watch.seen(root, camera, over), 0, 'nothing has moved')
  mesh.setMatrixAt(1, new Matrix4().makeTranslation(1, 1, 10)); mesh.instanceMatrix.needsUpdate = true
  assert.equal(watch.seen(root, camera, over), 0, 'the copy behind has')
  mesh.setMatrixAt(0, new Matrix4().makeTranslation(1, 1, -10)); mesh.instanceMatrix.needsUpdate = true
  const step = watch.seen(root, camera, over)
  assert.ok(step > 0.08 && step < 0.15, `one unit ten away: ${step}`)
  mesh.instanceMatrix.needsUpdate = true
  assert.equal(watch.seen(root, camera, over), 0, 'written anew, the same')
})

test('a shadow that comes into sight counts, a lamp whose light does, and a look that changes', () => {
  const { root, mesh } = stage(), watch = createWatch(), go = z => { mesh.setMatrixAt(1, new Matrix4().makeTranslation(z, 6, 10)); mesh.instanceMatrix.needsUpdate = true }
  lookTo(0, 1.7, -10); watch.seen(root, camera, over)
  go(1); assert.equal(watch.seen(root, camera, over), 0)
  go(2); assert.ok(watch.seen(root, camera, { floor: 0, way: new Vector3(0, 0.3, 1).normalize() }) > 0, 'its shadow falls before them')
  go(3); assert.ok(watch.seen(root, camera, { ...over, lit: new Map([[mesh, 14]]) }) > 0, 'its light reaches there')
  assert.equal(watch.seen(root, camera, over), 0)
  assert.ok(watch.seen(root, camera, { ...over, lookOf: () => 2 }) > 0, 'the one before them glows')
})
