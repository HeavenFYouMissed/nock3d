import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { madeAt, whereMade } from '../made.mjs'
import { alike, copiesOf, indexParts } from '../web/pieces.mjs'

test('how often a part is drawn, and which are the same thing written again', () => {
  assert.equal(copiesOf({ repeat: { count: 3 }, around: { count: 4 }, mirror: 'x' }), 24)
  assert.equal(copiesOf({ move: [{ type: 'flow' }] }), 6)
  const person = id => ({ id, name: 'Person', group: [{ id: `${id}-head`, name: 'item 3', shape: 'sphere', repeat: { count: 2 } }] })
  const nodes = indexParts([[person('a'), { id: 'row', name: 'Row', repeat: { count: 5 }, group: [person('b')] }, { id: 'sign', name: 'Person', shape: 'box' }]])
  assert.equal(nodes.get('b-head').copies, 10)
  assert.equal(nodes.get('b-head').name, null)
  assert.deepEqual(alike(nodes, 'a').map(each => each.id), ['a', 'b'])
  assert.deepEqual(alike(nodes, 'a').map(each => each.copies), [1, 5])
  assert.deepEqual(alike(nodes, 'a-head').map(each => each.id), ['a-head'])
})

test('where a part is written: only when one line can have made it', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nock3d-made-'))
  const file = path.join(folder, 'model.mjs')
  fs.writeFileSync(file, `// name: 'Person' is made below
const person = (x, turn = 0) => ({ name: 'Person', at: [x, 0, 0] })
function lamp () {
  const post = 1
  return { name: "Lamp", post }
}
export default { parts: [
  { name: 'Quay' },
  { name: 'Twice' }, { name: 'Twice' }, { name: \`House \${1}\` }
] }
export function harbour () {
  const big = c => { const h = hull(c)
    return [h, h] }
  const small = c => { const h = hull(c)
    return [h] }

  const boats = [
    big({ name: 'Marie' }), small({}),
    // a man in a boat
    { name: 'Rower' }
  ]
  return boats
}
const shed = [
  { name: 'Shed' }
]
`)
  assert.deepEqual(whereMade([file], 'Person'), { file, line: 2, helper: 'person' })
  assert.deepEqual(whereMade([file], 'Lamp'), { file, line: 5, helper: 'lamp' })
  assert.deepEqual(whereMade([file], 'Quay'), { file, line: 8, helper: undefined })
  // The helper written just above is not the one it stands in.
  assert.deepEqual(whereMade([file], 'Marie'), { file, line: 18, helper: 'harbour' })
  assert.deepEqual(whereMade([file], 'Rower'), { file, line: 20, helper: 'harbour' })
  assert.deepEqual(whereMade([file], 'Shed'), { file, line: 25, helper: undefined })
  for (const name of ['Twice', 'House 1', 'Nobody']) assert.equal(whereMade([file], name), undefined)
  assert.equal(madeAt([file], { inside: ['Lamp'] }).of, 'Lamp')
  fs.rmSync(folder, { recursive: true })
})
