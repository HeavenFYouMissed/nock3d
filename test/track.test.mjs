// A track: a part led by keys (where, turned how, how big, at which second).
import test from 'node:test'
import assert from 'node:assert/strict'
import { checkFigure } from '../dist/check.mjs'
import { buildAssembly } from '../dist/nock3d.js'
import { browserHere, compareGLB, engine } from './hidden.mjs'

const { motionPose, motionLength, Matrix4 } = await engine(`export { motionPose, motionLength } from './motion.mjs'; export { Matrix4 } from 'three'`)
const near = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`)
const keys = [{ at: 1, by: [0, 4, 0] }, { at: 2, by: [2, 0, 0], turn: [0, 0, -720] }, { at: 3, scale: 0 }]

test('a track holds before its first key and after its last, and goes straight between', () => {
  const at = t => motionPose([{ type: 'track', keys }], t).track[0]
  assert.deepEqual(at(0).by, [0, 4, 0])
  assert.deepEqual(at(1.5).by, [1, 2, 0])
  near(at(1.5).turn[2], -360) // whole turns are gone through, not cut short
  assert.deepEqual(at(9).by, [2, 0, 0]) // what a key leaves out stays
  near(motionPose([{ type: 'track', keys }], 2.5).scale, 0.5)
  assert.equal(motionLength({ type: 'track', keys, delay: 1 }), 4)
})

test('smooth bends through the keys', () => {
  const m = { type: 'track', smooth: true, keys: [0, 1, 2, 3].map(at => ({ at, by: [at * at, 0, 0] })) }
  for (const at of [0, 1, 2, 3]) near(motionPose([m], at).track[0].by[0], at * at)
  near(motionPose([m], 1.5).track[0].by[0], 2.25, 1e-6)
})

test('smooth never goes past the keys beside it, and holds still between two that are alike', () => {
  const door = [[0, 0], [5, 0], [6.8, 60], [8, 60], [9, 55], [9.2, -30], [14, -31]]
  const m = { type: 'track', smooth: true, keys: door.map(([at, y]) => ({ at, turn: [0, y, 0] })) }
  const angle = t => motionPose([m], t).track[0].turn[1]
  for (const [n, [at, y]] of door.slice(1).entries()) {
    const [from, was] = door[n]
    let last = was
    for (let k = 0; k <= 50; k++) {
      const now = angle(from + (at - from) * k / 50)
      assert.ok(now >= Math.min(was, y) - 1e-9 && now <= Math.max(was, y) + 1e-9, `${now} between ${was} and ${y}`)
      assert.ok((now - last) * (y - was) >= -1e-9, 'there and back between two keys'); last = now
    }
  }
})

test('the check names a wrong key', () => {
  const said = move => checkFigure({ title: 'x', parts: [{ name: 'a', shape: 'box', size: [1, 1, 1], move: { type: 'track', ...move } }] })
  assert.equal(said({ keys }).ok, true, JSON.stringify(said({ keys })))
  assert.equal(said({}).ok, false)
  assert.equal(said({ keys: [{ at: 2 }, { at: 1 }] }).ok, false)
})

const led = { title: 'Led', parts: [
  { name: 'Floor', shape: 'box', size: [12, 0.2, 12], at: [0, -0.1, 0] },
  { name: 'Cart', at: [1, 0, 0], move: { type: 'track', keys: [{ at: 0 }, { at: 1, by: [3, 0, 0], turn: [0, 90, 0] }] }, group: [
    { name: 'Body', shape: 'box', size: [2, 1, 1], at: [0, 1, 0] },
    { name: 'Flag', shape: 'box', size: [0.2, 0.2, 0.2], at: [1, 2, 0], move: { type: 'track', keys: [{ at: 0.5 }, { at: 1, by: [0, 1, 0] }] } }
  ] }
] }

test('groups and parts stand where their keys say', () => {
  const built = { ...buildAssembly(led), spot: new Matrix4() }
  const where = (name, t) => { built.pose(t); const { solid } = built.items.find(each => each.name.split(' / ')[1] === name); solid.getMatrixAt(0, built.spot); return built.spot.premultiply(solid.matrixWorld).elements.slice(12, 15).map(v => Math.round(v * 1000) / 1000) }
  assert.deepEqual(where('Flag', 0), [2, 2, 0])
  assert.deepEqual(where('Flag', 1), [4, 3, -1])
})

test('a GLB plays a track as the engine does', { skip: !browserHere() && 'no browser here' }, async () => {
  const { rows, moved } = await compareGLB(led, { times: [0, 0.3, 0.8, 2] })
  assert.ok(moved > 0.05)
  for (const { off, part, time } of rows) assert.ok(off < 0.004, `${part} at ${time}: ${off}`)
})
