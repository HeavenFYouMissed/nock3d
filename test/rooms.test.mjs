import test from 'node:test'
import assert from 'node:assert/strict'
import { FURNITURE, ROOMS, SPACE, goInside } from '../helpers/rooms.mjs'
import { POSES, ROLES, person, talk } from '../helpers/people.mjs'
import { engine } from './hidden.mjs'
import { makeWalker } from '../viewer/web/world.mjs'
import { readGround } from '../tools/walk/ground.mjs'
import { judge } from '../tools/walk/judge.mjs'
import { seatedGround } from '../tools/assembly.mjs'
import { strayWords } from '../dist/check.mjs'

/** null, or what is wrong with a model. */
const checkFigure = async figure => { const found = (await engine("export { checkFigure } from './schema.mjs'")).checkFigure(figure); return found.ok ? null : found.error }

// People are 1.75 tall here: everything in metres.
const WALK = { person: 1.75, from: [0, 0, 6] }
const box = (name, size, at, more = {}) => ({ name, shape: 'box', size, at, color: '#8899aa', ...more })
const pane = (x, y, z) => box('Window', [1, 1.2, 0.1], [x, y, z], { material: 'glow' })
const cottage = (more = {}) => ({ name: 'Cottage', at: [0, 0, 0], group: [
  { name: 'body', shape: 'extrude', outline: [[-3, 0], [3, 0], [3, 5.2], [0, 7.5], [-3, 5.2]], depth: 5.6, color: '#7fa6a8' },
  box('Door', [0.95, 2.1, 0.1], [1.4, 1.05, 2.8]), pane(-1.2, 1.5, 2.8), pane(-1.2, 4.1, 2.8), pane(1.2, 4.1, 2.8)
], ...more })
const street = parts => ({ title: 'Street', parts: [box('Street', [24, 1, 24], [0, -0.5, 0]), ...parts] })
/** How high the viewer's own walker gets, trying every direction from the start. */
function climbed (ground, within) {
  const { x, y, z } = ground.start, walker = makeWalker(ground.world, { height: ground.height, wet: ground.wet }), seen = new Map(), queue = [[x, y, z]], cell = 0.22
  while (queue.length && seen.size < 40000) {
    const from = queue.pop()
    for (let a = 0; a < 8; a++) {
      walker.place(...from); walker.move(Math.cos(a * Math.PI / 4) * 0.33, Math.sin(a * Math.PI / 4) * 0.33)
      const to = [walker.x, walker.y, walker.z], key = to.map(v => Math.round(v / cell)).join()
      if (!seen.has(key) && Math.hypot(to[0], to[2]) < within) { seen.set(key, to); queue.push(to) }
    }
  }
  return [...seen.values()]
}

test('a house that was only drawn can be entered, and its upper floor climbed to', async () => {
  const ground = await readGround(street([goInside(cottage(), { person: 1.75 })]), WALK), places = climbed(ground, 7)
  assert.ok(places.some(([x, y, z]) => y > 0 && y < 0.3 && Math.abs(x) < 2 && Math.abs(z) < 1), 'somebody gets into the room')
  assert.ok(places.filter(([, y]) => y > 2.4).length > 30, 'and walks about upstairs')
  assert.deepEqual(judge(ground, WALK).problems.map(p => p.text), [])
  // With a door that opens by itself: shut in the model, and in nobody's way.
  const self = street([goInside(cottage(), { person: 1.75, open: 'near' })])
  assert.equal(await checkFigure(self), null)
  assert.ok(climbed(await readGround(self, WALK), 7).filter(([, y]) => y > 2.4).length > 30, 'they get in there too')
})

test('the stair of a house stays inside it, is climbed, and brings no word nobody wrote', async () => {
  const house = { name: 'House', group: [box('Walls', [8, 6, 7], [0, 3, 0]), box('Door', [1, 2.1, 0.1], [0, 1.05, 3.52])] }
  for (const [given, back, more] of [[house, -3.5, { rooms: ['shop', 'bedroom'] }], [cottage(), -2.8, {}]]) {
    const model = street([goInside(given, { person: 1.75, ...more })])
    assert.deepEqual(strayWords(model), [])
    const ground = await seatedGround(model, WALK), { triangles, parts } = ground.tree
    let behind = Infinity, seen = 0
    parts.forEach((part, i) => { if (/ stair 1/.test(ground.names[part])) { seen++; for (const k of [2, 5, 8]) behind = Math.min(behind, triangles[i * 9 + k]) } })
    assert.ok(seen > 100 && behind > back + 0.2, `the stair reaches ${behind}, the outside of the back wall is at ${back}`)
    assert.ok(climbed(ground, 7).filter(([, y]) => y > 2.4).length > 30, 'somebody walks about upstairs')
  }
})

test('a stair in a house that is blocked half way is named, however much of it is still free', async () => {
  const found = async (front, back) => { const g = await seatedGround(street([goInside(cottage(), { person: 1.75, back }), box('Cliff', [12, 14, 3], [0, 7, front - 1.5])]), WALK); return judge(g, WALK).problems.map(p => p.text) }
  for (const front of [-2, -1.7, -1.2]) assert.ok((await found(front, 0)).some(text => /stair 1/.test(text) && /Cliff/.test(text)), `the cliff at ${front}`)
  for (const [front, back] of [[-2, 0.7], [-2.6, 0]]) assert.deepEqual(await found(front, back), [])
})

test('before, nobody got in; and a house in a slope says so until its back wall is thicker', async () => {
  const shut = climbed(await readGround(street([cottage()]), WALK), 7)
  assert.ok(!shut.some(([x, , z]) => Math.abs(x) < 2.5 && Math.abs(z) < 2.3), 'it was solid')
  const terrace = box('Cliff', [12, 14, 3], [0, 7, -3.5]), found = async back => judge(await readGround(street([goInside(cottage(), { person: 1.75, back }), terrace]), WALK), WALK).problems
  assert.ok((await found(0)).some(p => /Cliff/.test(p.text)), 'the terrace in the room is named')
  assert.deepEqual((await found(0.7)).map(p => p.text), [])
})

test('what is no house, has no door, or asks for an unknown room is refused in plain words', () => {
  assert.throws(() => goInside({ name: 'Rock', shape: 'box', size: 1 }), /as a group/)
  assert.throws(() => goInside({ name: 'Hut', group: [box('body', [1, 1, 1], [0, 0.5, 0])] }, { person: 1.75 }), /no body big enough/)
  const blind = cottage(); blind.group.splice(1, 1)
  assert.throws(() => goInside(blind, { person: 1.75 }), /has no door/)
  assert.ok(goInside(blind, { person: 1.75, door: [1.4, 2.8] }).group.length > 10, 'and may be told where it is')
  assert.throws(() => goInside(cottage(), { person: 1.75, rooms: ['ballroom'] }), /kitchen, living, bedroom/)
})

test('every room and every thing in it is known, and passes the check', async () => {
  for (const [room, things] of Object.entries(ROOMS)) for (const [thing] of things) assert.ok(FURNITURE[thing] && SPACE[thing], `${room}: ${thing}`)
  const parts = Object.keys(FURNITURE).map((thing, i) => ({ name: thing, at: [i * 3, 0, 0], group: FURNITURE[thing]().map(p => ({ ...p, name: `${thing} ${p.name}` })) }))
  assert.equal(await checkFigure({ title: 'Furniture', parts }), null)
})

test('people of every role and pose pass the check; what is unknown is refused with the choices', async () => {
  const roles = Object.keys(ROLES).map((role, i) => person({ name: `P${i}`, role, at: [0, 0, i] }))
  assert.equal(await checkFigure({ title: 'Roles', detail: 'low', parts: roles }), null)
  const poses = Object.keys(POSES).map((pose, i) => person({ name: `Q${i}`, pose, at: [0, 0, i] }))
  assert.equal(await checkFigure({ title: 'Poses', detail: 'low', parts: [...poses, ...talk({ name: 'A' }, { name: 'B' }), person({ name: 'W', at: [3, 0, 0], walk: [[0, 0, 0], [2, 0, 0]] }), person({ name: 'F', far: true, at: [5, 0, 0] })] }), null)
  const angler = person({ name: 'A', hold: 'rod' }), part = name => angler.group.find(each => each.name === `A ${name}`)
  const from = part('rod butt').path[0], tip = part('rod tip').at, way = tip.map((v, k) => v - from[k]), long = Math.hypot(...way)
  for (const side of ['right', 'left']) {
    const [x, y, z] = part(`${side} hand`).balls[0], palm = [x - from[0], y - from[1], z - from[2]], along = palm.reduce((sum, v, k) => sum + v * way[k] / long, 0)
    assert.ok(along > 0 && along < 0.6 && Math.hypot(...palm.map((v, k) => v - way[k] / long * along)) < 0.075, `the rod goes through the ${side} hand`)
  }
  assert.throws(() => person({ role: 'wizard' }), /role "wizard" is not known; one of deckhand/)
  assert.throws(() => person({ pose: 'fly' }), /ease/)
  assert.deepEqual(person({ name: 'T', turn: [0, 40, 0] }), person({ name: 'T', turn: 40 }))
})
