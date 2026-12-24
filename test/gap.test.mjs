// How far two parts are from each other, or how deep one is in the other, read off the finished shapes.
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { buildAssembly } from '../dist/nock3d.js'
import { ROOT } from '../tools/modules.mjs'

const near = (a, b, by = 1e-4) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`)
const model = { title: 'Ball', parts: [
  { name: 'Road', shape: 'box', size: [20, 1, 4], at: [0, -0.5, 0] },
  { name: 'Post', shape: 'box', size: [0.2, 2, 0.2], at: [3, 1, 0], turn: [0, 45, 0] },
  { name: 'Truck', at: [0, 0, 0], move: { type: 'track', keys: [{ at: 0, by: [0, 0.25, 0] }, { at: 1, by: [2, -0.1, 0] }, { at: 2, by: [3, 0, 0] }] }, group: [
    { name: 'Crate', shape: 'box', size: [1, 1, 1], at: [0, 0.5, 0] }
  ] }
] }

test('a gap, an overlap and a touch are measured on the real shapes', () => {
  const { pose, gap } = buildAssembly(model)
  pose(0); near(gap('Truck', 'Road'), 0.25); near(gap('Crate', 'Post'), 3 - 0.5 - 0.1 * Math.SQRT2, 0.01) // its edges are a little rounded
  pose(1); near(gap('Truck', 'Road'), -0.1); near(gap('road', 'crate'), -0.1)
  pose(2); near(gap('Truck', 'Road'), 0); assert.ok(gap('Truck', 'Post') < 0)
  assert.throws(() => gap('Truck', 'Tree'), /no part is named "Tree"/)
})

test('what goes right through another is in it, and what only touches is not', () => {
  const box = (name, size, at) => ({ name, shape: 'box', size, at, round: 0 })
  const { pose, gap } = buildAssembly({ title: 'Through', parts: [
    box('Wall', [1, 2, 0.2], [0, 0, 0]), { name: 'Pole', shape: 'cylinder', radius: 0.05, height: 3, turn: [90, 0, 0] },
    box('Bar', [1, 0.1, 0.1], [5, 0, 0]), box('Post', [0.1, 1, 0.1], [5, 0, 0]),
    box('Left', [1, 1, 1], [10, 0, 0]), box('Right', [1, 1, 1], [11, 0, 0]), box('On top', [1, 1, 1], [10.3, 1, 0.2])
  ] })
  pose(0)
  near(gap('Pole', 'Wall'), -0.1); near(gap('Wall', 'Pole'), -0.1)
  assert.ok(gap('Bar', 'Post') < -0.01, String(gap('Bar', 'Post')))
  near(gap('Left', 'Right'), 0, 1e-6); near(gap('Left', 'On top'), 0, 1e-6); near(gap('Right', 'On top'), 0, 1e-6)
})

test('the command says the nearest and the deepest over all frames', () => {
  const said = execFileSync(process.execPath, [path.join(ROOT, 'bin/nock3d.mjs'), 'gap', path.join(ROOT, 'examples/swerve/model.mjs'), 'Rock', 'Car', '--from', '3.7', '--to', '3.85'], { encoding: 'utf8' })
  const [, nearest] = said.match(/Car to Rock: nearest (\d\.\d+) at [\d.]+ s/) ?? []
  near(Number(nearest), 0.27, 0.03) // its tail swings past the rock, a foot away
})
