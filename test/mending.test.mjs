// One slip never costs the rest of a scene, and a refusal names the part as it stands in the file.
import test from 'node:test'
import assert from 'node:assert/strict'
import { checkFigure, parseFigure } from '../dist/check.mjs'

const box = (name, more = {}) => ({ name, shape: 'box', size: [1, 1, 1], ...more })
const read = (...parts) => parseFigure({ title: 'x', parts })
const names = found => found.figure.parts.map(part => part.name)

test('two bad parts next to each other are left out like two apart', () => {
  for (const slip of [{ at: [0, 0, null] }, { shape: 'pyramid' }, { size: ['a', 1, 1] }]) {
    const found = read(box('Wall'), box('Bad 1', slip), box('Bad 2', slip), box('Bad 3', slip), box('Roof'))
    assert.ok(found.ok, found.error)
    assert.deepEqual(names(found), ['Wall', 'Roof'])
    assert.deepEqual(found.mended.map(line => /^left out "(.*?)"/.exec(line)?.[1]), ['Bad 1', 'Bad 2', 'Bad 3'])
  }
  const inside = read({ name: 'House', group: [box('Wall'), box('Bad 1', { at: [0, 0, null] }), box('Bad 2', { at: [0, 0, null] })] })
  assert.ok(inside.ok, inside.error)
  assert.deepEqual(inside.figure.parts[0].group.map(part => part.name), ['Wall'])
})

test('a part keeps its shape when the part before it, with the same slip, is left out', () => {
  const found = read(box('Wall'), box('Lost', { turn: 'left', size: ['a', 1, 1] }), box('Kept', { turn: 'left' }))
  assert.ok(found.ok, found.error)
  assert.deepEqual(names(found), ['Wall', 'Kept'])
})

test('a refusal has the number of the part in the file', () => {
  // More slips than are mended: the one it stops at is a bad one, not whatever moved into its place.
  const many = read(...Array.from({ length: 80 }, (_, i) => i % 2 ? box(`Bad ${i}`, { at: [0, 0, null] }) : box(`Good ${i}`)))
  assert.equal(many.ok, false)
  assert.equal(Number(/^figure\.parts\[(\d+)\]\.at/.exec(many.error)[1]) % 2, 1, many.error)
  assert.match(read(box('Bad 1', { at: [0, 0, null] }), box('Bad 2', { at: [0, 0, null] })).error, /^figure\.parts\[1\]\.at\[2\]: /, 'nothing would be left')
})

test('a slip in a rod or a row names its part, and costs only that', () => {
  const rod = { name: 'Rod', shape: 'cylinder', radius: 0.1 }
  for (const ends of [{ from: [0, 0, 0] }, { from: [0, 0, 0], to: [1, 0, 0], between: [[0, 0, 0], [0, 1, 0]] }]) {
    const parts = [box('Wall'), { name: 'Frame', group: [box('Foot'), { ...rod, ...ends }] }]
    assert.equal(checkFigure({ title: 'x', parts }).error, 'figure.parts[1].group[1]: from/to needs both points and cannot accompany between or link')
    const found = read(...parts)
    assert.ok(found.ok, found.error)
    assert.deepEqual(found.mended.filter(line => /^left out/.test(line)), ['left out "Rod": from/to needs both points and cannot accompany between or link'])
  }
  for (const [repeat, field] of [[{ count: 501, to: [9, 0, 0] }, 'repeat.count'], [{ count: 5, to: [9, 0] }, 'repeat.to'], [{ count: 5, to: [9, 0, 0], step: [1, 0, 0] }, 'repeat']]) {
    const parts = [box('Wall'), box('Posts', { repeat })], { error } = checkFigure({ title: 'x', parts })
    assert.ok(error.startsWith(`figure.parts[1].${field}: `), error)
    const found = read(...parts)
    assert.ok(found.ok, found.error)
    assert.deepEqual(names(found), ['Wall', 'Posts'])
    assert.match(found.mended.join(), repeat.step ? /^"Posts": its row gave both step and to; kept step$/ : /^kept "Posts" without its repeat: /)
  }
  // Two of them: the first is the one that is named.
  assert.match(checkFigure({ title: 'x', objects: [{ name: 'A', parts: [{ ...rod, from: [0, 0, 0] }] }, { name: 'B', parts: [{ ...rod, name: 'Rod 2', to: [0, 0, 0] }] }] }).error, /^figure\.objects\[0\]\.parts\[0\]: from\/to/)
})

test('a size of nothing is told what it must be', () => {
  assert.equal(checkFigure({ title: 'x', parts: [box('Flat', { size: [0, 1, 1] })] }).error, 'figure.parts[0].size[0]: must be more than 0')
  assert.match(read(box('Flat', { scale: 0 })).mended.join(), /without its scale: must be more than 0/)
})

test('groups without an end are refused, not thrown', () => {
  const round = { name: 'a', group: [] }
  round.group.push(round, round)
  let deep = box('End')
  for (let n = 0; n < 3000; n++) deep = { name: `g${n}`, group: [deep] }
  for (const part of [round, deep]) for (const ask of [parseFigure, checkFigure]) assert.deepEqual(ask({ title: 'x', parts: [box('Wall'), part] }), { ok: false, error: 'figure: groups are nested more than 12 deep' })
})
