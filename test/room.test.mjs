// The room a model takes, told before it is built (build.mjs roomCorners): the box the finished one has.
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { engine } from './hidden.mjs'
import { readModel } from '../tools/read-model.mjs'
import { ROOT } from '../tools/modules.mjs'

const { buildFigure, createLook, parseFigure, roomCorners } = await engine("export { buildFigure, roomCorners } from './build.mjs'; export { parseFigure } from './schema.mjs'; export { createLook } from './materials.mjs'")
const box = points => [0, 1, 2].flatMap(k => [points.reduce((a, p) => Math.min(a, p[k]), Infinity), points.reduce((a, p) => Math.max(a, p[k]), -Infinity)])
/** Both boxes the same but for `slack` of the model's length. */
function same (model, slack) {
  const { figure } = parseFigure(model), told = box(roomCorners(figure)), built = buildFigure(figure, createLook('#26282e'), { detail: 0.3 })
  const real = [0, 1, 2].flatMap(k => [built.bounds.min.toArray()[k], built.bounds.max.toArray()[k]]), long = Math.max(...[0, 2, 4].map(k => real[k + 1] - real[k]))
  built.release()
  for (const [k, v] of real.entries()) assert.ok(Math.abs(v - told[k]) < long * slack, `${model.title}: told ${told.map(v => v.toFixed(2))}, built ${real.map(v => v.toFixed(2))}`)
}

test('every way to place and copy a part is counted', () => same({ title: 'Placed', parts: [
  { name: 'Plate', shape: 'extrude', outline: [[0, 0], [3, 0], [3, 1], [0, 1]], depth: 0.4, axis: 'y', at: [-4, 0, 0] },
  { name: 'Rod', shape: 'cylinder', radius: 0.1, between: [[0, 0, 0], [0, 6, 2]] },
  { name: 'Row', at: [2, 0, 0], turn: [0, 30, 0], scale: 1.5, repeat: { count: 4, step: [0, 0, 2] }, group: [{ name: 'Peg', shape: 'box', size: [0.4, 1, 0.4], at: [0, 0.5, 0.3], round: 0.05 }] },
  { name: 'Ring', shape: 'sphere', radius: 0.3, at: [5, 1, 0], around: { count: 6, axis: 'y' } },
  { name: 'Ear', shape: 'cone', radius: 0.3, height: 1, at: [7, 2, -1], axis: 'x', mirror: 'x' }
] }, 0.01))

for (const name of ['harbour', 'showroom']) test(`${name}: told before it is built`, async () => same(await readModel(path.join(ROOT, 'examples', name, 'model.mjs')), 0.03))
