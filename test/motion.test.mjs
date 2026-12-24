import test from 'node:test'
import assert from 'node:assert/strict'
import { checkFigure } from '../dist/check.mjs'
import { browserHere, compareGLB, engine } from './hidden.mjs'

const { motionPose, swingAngle, commonPeriod, keepKeys, stillPoint, Matrix4, Vector3 } = await engine(`
  export { motionPose, swingAngle } from './motion.mjs'
  export { commonPeriod, keepKeys, stillPoint } from './motion-export.mjs'
  export { Matrix4, Vector3 } from 'three'`)

const near = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`)

test('a swing goes its angle each way, once a period, from its phase', () => {
  const m = { type: 'swing', axis: 'z', angle: 30, period: 4 }
  near(swingAngle(m, 0), 0); near(swingAngle(m, 1), Math.PI / 6); near(swingAngle(m, 3), -Math.PI / 6); near(swingAngle(m, 4), 0)
  near(swingAngle({ ...m, phase: 0.25 }, 0), Math.PI / 6)
  assert.equal(motionPose([m, { ...m, period: 2 }], 0.5).spin.length, 2) // they add up
  assert.equal(checkFigure({ title: 'x', parts: [{ name: 'a', shape: 'box', move: { type: 'swing', axis: 'z', period: 2 } }] }).ok, false) // no angle
})

test('a common period, a still point, the keys worth keeping', () => {
  near(commonPeriod(2, 3, 30), 6); near(commonPeriod(1.5, 2, 30), 6)
  assert.equal(commonPeriod(1, Math.SQRT2, 30), null)
  const about = new Vector3(3, -2, 0)
  const turns = [0.3, 1, 2].map(a => new Matrix4().makeTranslation(about).multiply(new Matrix4().makeRotationZ(a)).multiply(new Matrix4().makeTranslation(-3, 2, 0)))
  const p = stillPoint(turns)
  near(p.x, 3, 1e-3); near(p.y, -2, 1e-3)
  const line = [0, 1, 2, 3, 2, 1, 0]
  assert.deepEqual(keepKeys(7, (i, a, b, k) => Math.abs(line[a] + (line[b] - line[a]) * k - line[i]) < 1e-6), [0, 3, 6])
})

const bar = { shape: 'box', size: [2, 0.3, 0.4] }
const tilted = { name: 'Tilted', turn: [40, 20, 10], at: [4, 1, 0], group: [{ name: 'Pendulum', move: { type: 'swing', axis: 'z', angle: 35, period: 2, phase: 0.1 }, group: [{ name: 'Weight', shape: 'sphere', radius: 0.4, at: [0, -2, 0] }] }] }
const moving = {
  title: 'All that moves', parts: [
    { name: 'Base', shape: 'box', size: [8, 0.2, 8], at: [0, -2, 0] },
    { name: 'Fan', ...bar, at: [0, 2, 0], turn: [0, 0, 30], move: { type: 'spin', axis: 'z', speed: 0.5 } },
    { name: 'Slider', ...bar, at: [0, 0, 3], move: { type: 'slide', axis: 'x', distance: 2, period: 1.5, phase: 0.2 } },
    tilted,
    { name: 'Moon', shape: 'sphere', radius: 0.3, at: [-4, 1, 0], move: { type: 'orbit', axis: 'y', center: [-4, 0, 1.5], speed: 0.25 } },
    { name: 'Gate', shape: 'box', size: [2, 1, 0.1], at: [-3, 3, 0], move: { type: 'pivot', axis: 'x', angle: 90, period: 2, delay: 0.5 } },
    { name: 'Drops', shape: 'sphere', radius: 0.15, move: { type: 'flow', path: [[-3, 4, 0], [0, 5, 0], [3, 4, 0]], count: 4, period: 3 } },
    { name: 'Rod', shape: 'cylinder', radius: 0.05, link: ['Weight', 'Slider'] }
  ]
}

test('a GLB, loaded with GLTFLoader and played, moves as the engine does', { skip: !browserHere() && 'no browser here' }, async () => {
  const { rows, moved, clips, extras } = await compareGLB(moving, { times: [0, 0.13, 0.5, 1.1, 1.9, 2.7, 3.3, 5.01, 11.4] })
  assert.ok(moved > 0.2, `it hardly moves: ${moved}`)
  for (const { time, off, part } of rows) assert.ok(off < 0.003, `${part} is ${(off * 100).toFixed(2)} % of the model's size off at ${time} s`)
  assert.ok(clips.some(clip => clip.name === 'motion') && clips.some(clip => clip.name === 'once'))
  assert.deepEqual(extras.map(clip => clip.name), clips.map(clip => clip.name))
})
