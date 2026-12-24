// People who do something at a moment: a glance there and back, a pull at the rod, and what the launch film makes of it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { engine } from './hidden.mjs'
import { person, spotOf } from '../helpers/people.mjs'
import { readShots, shotPath } from '../viewer/web/shots.mjs'

const { buildFigure, createLook, parseFigure, Vector3 } = await engine("export { buildFigure } from './build.mjs'; export { createLook } from './materials.mjs'; export { parseFigure } from './schema.mjs'; export { Vector3 } from 'three'")

/** The model posed at any second: at(seconds) → where(name), the middle of the first shape of that name. */
function played (parts) {
  const parsed = parseFigure({ title: 'x', parts })
  assert.ok(parsed.ok, parsed.error)
  const built = buildFigure(parsed.figure, createLook())
  built.schedule(0, 1); built.update(1, 0); built.update(1e5, 0)
  return seconds => {
    built.update(1e5, seconds); built.root.updateMatrixWorld(true)
    return name => { let found = null; built.root.traverse(mesh => { if (!found && mesh.isMesh && mesh.name === name) { mesh.geometry.computeBoundingBox(); found = mesh.geometry.boundingBox.getCenter(new Vector3()); if (mesh.isInstancedMesh) { const m = mesh.matrixWorld.clone(); mesh.getMatrixAt(0, m); found.applyMatrix4(m) } found.applyMatrix4(mesh.matrixWorld) } }); assert.ok(found, name); return found.toArray() }
  }
}
const apart = (a, b) => Math.hypot(...a.map((v, k) => v - b[k]))

test('a glance turns the head there and all the way back, the eyes ahead of it', () => {
  const at = played([person({ name: 'A', role: 'man', glance: { at: 2, to: [-30, -15], hold: 1 } })])
  const nose = [0, 1.9, 2.9, 5].map(t => at(t)('A nose')), head = [0, 2.9].map(t => at(t)('A coat'))
  assert.ok(apart(nose[0], nose[1]) < 1e-6 && apart(nose[0], nose[3]) < 1e-4, 'at rest before and after')
  assert.ok(nose[2][2] > nose[0][2] + 0.02 && nose[2][1] < nose[0][1] - 0.01, 'to its right and down')
  assert.ok(apart(...head) < 1e-6, 'the body stays')
  assert.throws(() => person({ glance: { at: 2 } }), /glance is \{ at/)
  assert.throws(() => person({ name: 'A', act: [], glance: { at: 2, to: [0, 0] } }), /act has its own looks/)
})

test('a pull at the rod bends its tip down once, and it comes to rest where it was', () => {
  const one = person({ name: 'A', role: 'fisherman', hold: 'rod', tug: 3, person: 0.5, at: [1, 0, 2], turn: 40 }), at = played([one])
  const tip = t => at(t)('A rod tip')
  assert.ok(apart(tip(0), spotOf(one, 'A rod tip')) < 1e-3, 'where spotOf says it is')
  assert.ok(apart(tip(0), spotOf(person({ name: 'A', role: 'fisherman', hold: 'rod', person: 0.5, at: [1, 0, 2], turn: 40 }), 'A rod tip')) < 1e-3, 'the rod is the same with and without')
  const high = Array.from({ length: 60 }, (_, i) => tip(2.8 + i * 0.05)[1]), low = Math.min(...high)
  assert.ok(high[0] - low > 0.06, `it dips by ${high[0] - low}`)
  let dips = 0; high.forEach((y, i) => { if (i && i < high.length - 1 && y < high[0] - 0.02 && y <= high[i - 1] && y < high[i + 1]) dips++ })
  assert.equal(dips, 1)
  assert.ok(apart(tip(4.5), tip(0)) < 1e-4)
  assert.ok(apart(at(3.2)('A right hand'), at(0)('A right hand')) < 1e-6, 'the hands hold it')
})

test('the launch film: the camera has come to rest before the fish pulls, and stays; no head shows behind the fisherman\'s', async () => {
  const { default: model, shots } = await import('../examples/harbour-film/model.mjs')
  const { shots: [shot], problems } = readShots(shots, model)
  assert.deepEqual(problems, [])
  const way = shotPath(shot), find = name => { const walk = list => { for (const node of list) { if (node.name === name) return node; const inside = node.group && walk(node.group); if (inside) return inside } }; return walk(model.parts) }
  const pull = find('Fisherman rod bend 1').move[0].delay
  assert.ok(apart(way(pull - 0.4).eye, way(shot.seconds).eye) < 1e-6 && shot.seconds - pull >= 2.9, 'at rest, with time to act')
  const names = []; for (const part of model.parts) { const name = part.name?.replace(/ out walking$/, ''); if (name && JSON.stringify(part).includes(`"${name} head"`)) names.push(name) }
  assert.ok(names.length >= 10 && names.includes('Fisherman') && names.includes('Sailor'))
  const at = played(model.parts.filter(part => names.includes(part.name?.replace(/ out walking$/, ''))))
  for (let t = 15.6; t <= shot.seconds; t += 0.25) {
    const where = at(t), { eye, look } = way(t), ahead = new Vector3(...look).sub(new Vector3(...eye)).normalize()
    const seen = name => { const d = new Vector3(...where(`${name} head`)).sub(new Vector3(...eye)); return { way: d.clone().normalize(), far: d.length(), size: 0.034 / d.length() } }
    const his = seen('Fisherman')
    for (const name of names) {
      if (name === 'Fisherman') continue
      const other = seen(name)
      if (other.far < his.far || other.way.dot(ahead) < 0.6) continue
      const off = other.way.angleTo(his.way)
      assert.ok(off > his.size + other.size || off < his.size - other.size, `${name}'s head shows behind his at ${t} s`)
    }
  }
})

test('the further shots of the town: five to six seconds, one move each, at rest at both ends', async () => {
  const { default: model, shots } = await import('../examples/harbour-film/model.mjs')
  const { shots: [, ...more] } = readShots(shots, model)
  assert.deepEqual(more.map(shot => shot.name), ['Over the water', 'Out to the lighthouse', 'At the cafe table'])
  for (const shot of more) {
    const way = shotPath(shot)
    assert.ok(shot.seconds >= 5 && shot.seconds <= 6)
    assert.ok(apart(way(0).eye, way(0.4).eye) < 1e-6 && apart(way(shot.seconds).eye, way(shot.seconds - 0.4).eye) < 1e-6, `${shot.name} rests`)
    let gone = 0
    for (let t = 0; t <= shot.seconds; t += 0.1) { const far = apart(way(t).eye, way(0).eye); assert.ok(far > gone - 1e-6, `${shot.name} turns back at ${t} s`); gone = far }
  }
})
