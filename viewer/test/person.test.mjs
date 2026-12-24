import test from 'node:test'
import assert from 'node:assert/strict'
import { passing, personHeight, walkingPace } from '../web/person.mjs'
import { rimLight } from '../web/rim.mjs'
import { makeJumper, buildTree, makeWalker, makeWorld } from '../web/world.mjs'

/** Boxes [name, low corner, high corner] as the scene hands over its triangles. */
function boxes (...list) {
  const triangles = [], of = [], names = []
  for (const [name, [x, y, z], [X, Y, Z]] of list) {
    const part = names.push(name) - 1
    const c = [[x, y, z], [X, y, z], [X, Y, z], [x, Y, z], [x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]]
    for (const [a, b, d, e] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 4, 7, 3], [1, 2, 6, 5], [3, 7, 6, 2], [0, 1, 5, 4]]) for (const t of [[a, b, d], [a, d, e]]) { for (const k of t) triangles.push(...c[k]); of.push(part) }
  }
  return { triangles: Float32Array.from(triangles), of: Uint32Array.from(of), names }
}
const near = (a, b, by = 0.02) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`)

test('how tall a person is: what the model says, what stands in it, what it is, the room', () => {
  const ground = ['Ground', [-10, -0.1, -10], [10, 0, 10]]
  const plain = boxes(ground, ['Block', [0, 0, 0], [4, 3, 4]])
  assert.equal(personHeight(plain, { person: 0.34 }).height, 0.34)
  assert.equal(personHeight(plain, { unit: 'metres' }).height, 1.75)
  near(personHeight(plain, { unit: 'cm' }).height, 20 / 14, 0.1) // 20 cm across: nobody fits, so they are made small
  near(personHeight(boxes(ground, ['Fisherman', [0, 0, 0], [0.5, 1.6, 0.5]])).height, 1.6)
  near(personHeight(boxes(ground, ['Front door', [0, 0, 0], [0.8, 2, 0.1]])).height, 1.7)
  const tank = personHeight(boxes(ground, ['Hull / Battle tank', [-4, 0, -1.5], [5.5, 2.4, 1.5]]))
  assert.equal(tank.from, 'thing')
  near(tank.height, 1.8, 0.1)
  assert.ok(personHeight(plain).height > 1, 'a guess never puts the eyes at the floor')
})

test('across what there is in about seven seconds, whatever the units', () => {
  for (const unit of [0.01, 1, 100]) near(20 * unit / walkingPace({ room: 20 * unit, person: 0.4 * unit }), 7)
})

test('what streams past is known, and what goes round is not', () => {
  assert.deepEqual([...passing({ parts: [{ name: 'Road', group: [{ name: 'Stones', move: { type: 'flow', path: [] } }, { name: 'Track', move: [{ type: 'flow', closed: true }] }] }] })], ['Stones'])
})

test('a jump gets onto a chest-high ledge that walking does not; not through a wall or a roof; back from the edge', () => {
  const found = boxes(['Floor', [-10, -1, -10], [10, 0, 10]], ['Ledge', [2, 0, -10], [6, 0.9, 10]], ['Wall', [-3, 0, -10], [-2.9, 5, 10]], ['Roof', [-10, 1.1, 5], [2, 1.2, 10]])
  const world = makeWorld(buildTree(found.triangles, found.of))
  const walker = makeWalker(world, { height: 1 })
  const jumper = makeJumper(walker)
  const go = (dx, dz, seconds = 1.5) => { jumper.jump(); let top = walker.y; for (let t = 0; t < seconds; t += 1 / 60) { if (jumper.up) jumper.tick(dx / 60, dz / 60, 1 / 60); else walker.move(dx / 60, dz / 60); top = Math.max(top, walker.y) } return top }
  walker.place(0, 0, 0)
  for (let n = 0; n < 200; n++) walker.move(0.05, 0)
  assert.ok(walker.x < 2 && walker.y === 0, 'walking stops at it')
  go(3, 0)
  near(walker.y, 0.9)
  walker.place(0, 0, 0); near(go(0, 0), 0.8, 0.06); near(walker.y, 0)
  assert.ok(jumper.jump() && !jumper.jump(), 'no second jump in the air')
  jumper.tick(0, 0, 0.1); while (jumper.up) jumper.tick(0, 0, 1 / 60)
  walker.place(-1, 0, 0); go(-40, 0); assert.ok(walker.x > -2.9, 'the wall holds')
  walker.place(0, 0, 7); assert.ok(go(0, 0) < 0.16, 'the roof holds')
  walker.place(9, 0, 0); jumper.jump(); for (let n = 0; jumper.up && n < 600; n++) jumper.tick(6 / 60, 0, 1 / 60); near(walker.y, 0); near(walker.x, 9)
})

test('the light on an edge is full under the pointer and gone at its reach', () => {
  const box = { left: 0, top: 0, right: 10, bottom: 10 }
  assert.equal(rimLight(5, 5, box), 1)
  assert.equal(rimLight(210, 5, box), 0)
})
