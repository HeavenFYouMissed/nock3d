import test from 'node:test'
import assert from 'node:assert/strict'
import { changes, nameParts } from '../web/diff.mjs'

const box = (name, x, more = {}) => ({ ...(name ? { name } : {}), shape: 'box', size: [1, 1, 1], at: [x, 0, 0], ...more })
const scene = (...parts) => ({ title: 'T', parts })
const ops = edits => edits.map(edit => `${edit.op} ${edit.id || edit.part?.name || ''}`)

test('the same model again is no edit at all', () => {
  const first = nameParts(scene(box('A', 0), box(null, 1), { name: 'G', group: [box('B', 2)] }))
  const next = changes(first, scene(box('A', 0), box(null, 1), { name: 'G', group: [box('B', 2)] }))
  assert.deepEqual(next.edits, [])
  assert.deepEqual(next.model, first)
})

test('only what is new is added, wherever it was written', () => {
  const first = nameParts(scene(box('A', 0), { name: 'G', group: [box('B', 2)] }))
  const { edits, model } = changes(first, scene(box('New', 9), box('A', 0), { name: 'G', group: [box('B', 2), box('C', 3)] }))
  assert.deepEqual(ops(edits), ['add New', 'add C'])
  assert.equal(edits[1].parent, 'g')
  assert.equal(model.parts[1].id, 'a')
})

test('names a script counted up do not make old parts new', () => {
  const list = n => Array.from({ length: n }, (_, i) => box(`item ${i + 1}`, i * 3))
  const first = nameParts(scene(...list(6)))
  const after = [box('item 1', 50), ...list(6).map((node, i) => ({ ...node, name: `item ${i + 2}` }))]
  const { edits } = changes(first, scene(...after))
  assert.equal(edits.length, 1)
  assert.equal(edits[0].op, 'add')
  assert.deepEqual(edits[0].part.at, [50, 0, 0])
})

test('a changed field is one change; a field taken out is set to null', () => {
  const first = nameParts(scene(box('A', 0, { color: '#aa0000', round: 0.1 }), box('B', 1)))
  const { edits } = changes(first, scene(box('A', 0, { color: '#00aa00' }), box('B', 1)))
  assert.deepEqual(edits, [{ op: 'change', id: 'a', set: { color: '#00aa00', round: null }, only: true }])
})

test('a part taken out is removed; twins keep their own ids', () => {
  const first = nameParts(scene(box('Twin', 0), box('Twin', 0), box('Post', 5)))
  const { edits, model } = changes(first, scene(box('Twin', 0), box('Post', 5)))
  assert.deepEqual(ops(edits), ['remove twin-2'])
  assert.deepEqual(model.parts.map(node => node.id), ['twin', 'post'])
})

test('a written id wins over everything', () => {
  const first = nameParts(scene(box('A', 0, { id: 'one' }), box('A', 0, { id: 'two' })))
  const { edits } = changes(first, scene(box('A', 4, { id: 'two' }), box('A', 0, { id: 'one' })))
  assert.deepEqual(edits, [{ op: 'change', id: 'two', set: { at: [4, 0, 0] }, only: true }])
})

test('everything replaced: the new comes before the old goes', () => {
  const first = nameParts(scene(box('A', 0)))
  assert.deepEqual(ops(changes(first, scene({ name: 'Z', shape: 'sphere', radius: 1 })).edits), ['add Z', 'remove a'])
})

test('a change to the whole scene asks for a fresh drawing', () => {
  const first = nameParts(scene(box('A', 0)))
  assert.equal(changes(first, { ...scene(box('A', 0)), detail: 'high' }).whole, true)
  assert.equal(changes(first, { title: 'Other title', parts: [box('A', 0)] }).whole, false)
})

test('a model of many pieces comes in growing stages, in order, the last one whole; a small one at once', async () => {
  const { portions } = await import('../web/diff.mjs')
  const part = (name, n) => ({ name, group: Array.from({ length: n }, (_, k) => ({ name: `${name} ${k}`, shape: 'box', size: [1, 1, 1] })) })
  const small = { parts: [part('A', 50), part('B', 50)] }
  assert.deepEqual(portions(small), [small])
  const big = { title: 'T', parts: [part('A', 150), part('B', 60), part('C', 90), part('D', 200), part('E', 1)] }
  const steps = portions(big)
  assert.deepEqual(steps.map(step => step.parts.length), [1, 3, 5]) // each stage as big as all before it
  assert.equal(steps.at(-1), big)
  assert.deepEqual(portions({ parts: [part('Floor', 3), part('Car', 500), part('Hut', 40)] }).map(step => step.parts.length), [1, 2, 3]) // the ground does not wait for the car on it
  assert.deepEqual(portions({ ...big, cut: { axis: 'x' } }).length, 1) // a slice through it all needs all of it
})

test('a big group with nothing of the old one in it is one edit, which holds whole or not at all', () => {
  const many = name => ({ name: 'G', group: Array.from({ length: 150 }, (_, n) => box(`${name} ${n}x`, n, { color: name })) })
  const first = nameParts(scene(box('A', 0), many('red')))
  const { edits, model } = changes(first, scene(box('A', 0), many('blue')))
  assert.deepEqual([edits.length, edits[0].op, edits[0].part.replaces, edits[0].part.group.length, 'replaces' in model.parts[1]], [1, 'add', first.parts[1].id, 150, false])
})
