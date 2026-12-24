import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createPlaces } from '../web/open-up.mjs'

let three = null
try { const found = await import(createRequire(import.meta.url).resolve('three')); three = found.Object3D ? found : found.default } catch {}

test('pieces go out from the middle, a group whole, and come back exactly', { skip: three ? false : 'three is not installed here' }, () => {
  const { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Object3D, Vector3 } = three
  const room = new Object3D()
  const make = (id, x, turn = 0) => {
    const frame = new Object3D(); frame.rotation.y = turn
    const holder = new Object3D(); holder.matrixAutoUpdate = false
    const mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial(), 1)
    mesh.setMatrixAt(0, new Matrix4().makeTranslation(new Vector3(x, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), -turn)))
    holder.add(mesh); frame.add(holder); room.add(frame)
    return { mesh, id }
  }
  const list = [make('a', -4), make('b', 4, Math.PI / 2), make('c', 6)]
  room.updateMatrixWorld(true)
  const where = mesh => { room.updateMatrixWorld(true); const m = new Matrix4(); mesh.getMatrixAt(0, m); return new Vector3().setFromMatrixPosition(m.premultiply(mesh.matrixWorld)).toArray().map(v => Math.round(v * 1e6) / 1e6) }
  const before = list.map(({ mesh }) => where(mesh))
  const places = createPlaces(list, id => id === 'a' ? ['a'] : ['pair', id], { Vector3, Matrix4 })
  places.set(1)
  const [a, b, c] = list.map(({ mesh }) => where(mesh))
  assert.ok(a[0] < -4 && b[0] > 4 && c[0] > b[0] + 2, `${a} ${b} ${c}`)
  assert.ok(Math.abs(b[2]) < 1e-5, 'what sits in a turned frame still goes straight out')
  places.set(0)
  assert.deepEqual(list.map(({ mesh }) => where(mesh)), before)
  places.set(0, id => id === 'b' ? 0 : 1)
  assert.deepEqual(list.map(({ mesh }) => mesh.parent.visible), [true, false, true])
})
