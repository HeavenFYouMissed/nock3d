// The scene opened by a plane (cut: { of, open }): which side it opens on.
import test from 'node:test'
import assert from 'node:assert/strict'
import { engine } from './hidden.mjs'

const { buildFigure, createLook, parseFigure } = await engine(`
  export { buildFigure } from './build.mjs'
  export { createLook } from './materials.mjs'
  export { parseFigure } from './schema.mjs'`)

test('a cut never takes the half of a long part away that carries others', () => {
  const rifle = [
    { name: 'Barrel', id: 'barrel', shape: 'pipe', axis: 'x', radius: 0.12, height: 4, at: [3, 0, 0] },
    { name: 'Receiver', id: 'receiver', shape: 'box', size: [2, 0.8, 0.5], at: [0, 0, 0] },
    { name: 'Front sight', id: 'sight', shape: 'box', size: [0.1, 0.5, 0.1], at: [4.6, 0.3, 0] }
  ]
  const opened = (parts, cut) => {
    const spec = parseFigure({ parts, cut })
    assert.ok(spec.ok, spec.error)
    const figure = buildFigure(spec.figure, createLook())
    const got = { open: figure.cut.open.toArray().map(v => Math.round(v) + 0), at: Math.round(figure.cut.at * 100) / 100 + 0 }
    figure.release()
    return got
  }
  assert.deepEqual(opened(rifle, { of: 'barrel', open: 'right' }), { open: [0, 0, 1], at: 0 }, 'opened along its length, to the viewer')
  assert.deepEqual(opened(rifle, { of: 'barrel', open: [1, 0, 0] }), { open: [0, 0, 1], at: 0 })
  assert.deepEqual(opened(rifle, { of: 'barrel', open: 'top' }).open, [0, 1, 0], 'a side across it stands as written')
  assert.deepEqual(opened(rifle, { of: 'barrel', open: 'right', at: 3 }), { open: [1, 0, 0], at: 3 }, 'and so does a place written with it')
  assert.deepEqual(opened(rifle.slice(0, 2), { of: 'barrel', open: 'right' }).open, [1, 0, 0], 'nothing sits on that half')
  assert.deepEqual(opened([{ name: 'Log', id: 'log', shape: 'cylinder', axis: 'x', radius: 0.4, height: 4 }], { of: 'log', open: 'right' }).open, [1, 0, 0], 'the rings of a log')
  const pointing = [{ ...rifle[0], axis: 'z', at: [0, 0, 3] }, { ...rifle[2], at: [0, 0.3, 4.6] }]
  assert.deepEqual(opened(pointing, { of: 'barrel', open: 'near' }).open, [-1, 0, 0], 'a part that points at the viewer opens on its side')
})
