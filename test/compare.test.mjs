// How far one shape is from another, on shapes whose answer is known; and the measuring sheet.
import test from 'node:test'
import assert from 'node:assert/strict'
import { compare, sayCompare } from '../tools/compare.mjs'
import { apart } from '../tools/pieces.mjs'
import { measuringSheet, section, netOf } from '../tools/measuring-sheet.mjs'
import { flatParts, spread, treeOver, turnOf } from '../tools/surface.mjs'

const box = (at, size = [1, 1, 1], name = 'Box') => ({ name, shape: 'box', size, at, round: 0 })
const flat = parts => flatParts({ title: 't', parts })
const near = (a, b, off, what) => assert.ok(Math.abs(a - b) <= off, `${what ?? ''} ${a} is not ${b}`)
const pieceOf = ({ name, flat: f }) => ({ name, material: 0, positions: [...f], normals: [...f].map(() => 0), corners: Array.from({ length: f.length / 3 }, (_, i) => i) })

test('a shape against itself is nowhere off', async () => {
  const one = await flat([box([0, 0, 0]), { name: 'Ball', shape: 'sphere', radius: 0.4, at: [2, 0, 0] }]), { model, reference } = compare(one, one)
  for (const { all } of [model, reference]) { near(all.average, 0, 1e-9); near(all.worst, 0, 1e-9); assert.equal(all.within(0.001), 1) }
})

test('a box moved by 5 mm reads 5 mm', async () => {
  const { model, reference } = compare(await flat([box([0.005, 0, 0])]), await flat([box([0, 0, 0])]))
  for (const { all } of [model, reference]) {
    near(all.worst, 0.005, 1e-7, 'worst'); near(all.p95, 0.005, 1e-7, '95 %')
    near(all.average, 0.005 / 3, 1e-4, 'average') // two of its six sides are off, four slide in themselves
    near(all.within(0.003), 2 / 3, 0.02)
  }
  // Every side moved by 5: a box larger by 10 mm all round.
  const larger = compare(await flat([box([0, 0, 0], [1.01, 1.01, 1.01])]), await flat([box([0, 0, 0])]))
  near(larger.reference.all.average, 0.005, 1e-7); near(larger.model.all.worst, 0.005 * Math.sqrt(3), 1e-6, 'the corner')
  assert.match(sayCompare(larger), /95 % of the surface within 5\.0 mm/)
})

test('what is missing shows from the reference, what is too much from the model', async () => {
  const lone = await flat([box([0, 0, 0])]), pair = await flat([box([0, 0, 0]), box([3, 0, 0], [0.2, 0.2, 0.2], 'Knob')])
  const less = compare(lone, pair), more = compare(pair, lone)
  assert.equal(less.model.all.worst, 0); assert.equal(more.reference.all.worst, 0)
  assert.equal(less.reference.all.part, 'Knob'); near(less.reference.all.worst, Math.hypot(2.6, 0, 0), 1e-6)
  near(more.model.rows.find(row => row.name === 'Knob').average, 2.5, 0.02)
})

test('a part held against its own piece alone finds no help in a neighbour', async () => {
  const model = await flat([box([0, 0, 0], [1, 0.1, 1], 'Lid')]), reference = await flat([box([0, 0.1, 0], [1, 0.1, 1], 'Lid'), box([0, 0, 0], [1, 0.1, 1], 'Tray')])
  near(compare(model, reference).model.all.worst, 0, 1e-9)
  near(compare(model, reference, { only: { Lid: 'Lid' } }).pairs[0].worst, 0.1, 1e-6)
  assert.throws(() => compare(model, reference, { only: { Lid: 'Pot' } }), /no part is named "Pot"/)
})

test('the nearest place is found on a side, an edge and a corner; points lie evenly', async () => {
  const [{ flat: f }] = await flat([box([0, 0, 0])]), tree = treeOver(f)
  near(tree.nearest(0.2, 0.9, 0.1).distance, 0.4, 1e-9); near(tree.nearest(0.8, 0.9, 0).distance, 0.5, 1e-9); near(tree.nearest(0.8, 0.8, 0.8).distance, 0.3 * Math.sqrt(3), 1e-9)
  const sides = [0, 0, 0]
  near(spread(f, 6000, (x, y, z) => sides[[x, y, z].findIndex(v => Math.abs(v) > 0.4999999)]++), 6, 1e-9)
  for (const n of sides) near(n, 2000, 20)
})

test('the sheet finds the pieces, the mirrored ones, the round ones and their cross sections', async () => {
  const parts = await flat([box([0, 0, 1], [2, 0.5, 0.6], 'Right'), box([0, 0, -1], [2, 0.5, 0.6], 'Left'), { name: 'Post', shape: 'cylinder', radius: 0.3, height: 1.2, at: [4, 0, 0], round: 0 }])
  const all = parts.map(each => ({ ...pieceOf(each), name: 'thing' }))
  assert.equal(apart(all).length, 3)
  const rows = measuringSheet(all, () => 'grey', { every: 0.5 }), post = rows.find(row => row.round), block = rows.find(row => row.sections)
  assert.equal(rows.length, 3); assert.equal(rows.filter(row => row.mirrorOf).length, 1)
  assert.equal(post.round.axis, 'y'); assert.ok(post.round.profile.flat().some(([r, h]) => Math.abs(r - 0.3) < 1e-3 && Math.abs(Math.abs(h) - 0.6) < 1e-3))
  assert.equal(block.closed, true); assert.equal(block.across, 'x'); assert.equal(block.sections.length, 4)
  for (const { lines } of block.sections) { assert.equal(lines.length, 1); assert.ok(lines[0].closed); assert.equal(lines[0].points.length, 5, 'four corners, the first once more') }
  const [cut] = section(netOf(apart(all.slice(0, 1))[0]), 'y', 0.1)
  near(Math.max(...cut.points.map(([x]) => x)), 1, 1e-6)
})

test('a file is turned so that its front is +x, and never mirrored', () => {
  for (const [front, way] of [['-z', [0, 0, -1]], ['z', [0, 0, 1]], ['-x', [-1, 0, 0]], ['x', [1, 0, 0]]]) {
    const turn = turnOf(front), [a, b, c] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(turn)
    assert.deepEqual(turn(way).map(v => v + 0), [1, 0, 0])
    near(a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]), 1, 0)
  }
  assert.throws(() => turnOf('up'), /is not a way/)
})
