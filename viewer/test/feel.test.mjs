import test from 'node:test'
import assert from 'node:assert/strict'
import { FEEL, createFeel, evenGround, spring } from '../web/feel.mjs'
import { buildTree, crowded, freePlace, freedom, makeWalker, makeWorld } from '../web/world.mjs'

const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`)
/** Walks ahead for a second, turning, then lets go for a second → where they are, and all heights of the eyes. */
function walk (rate) {
  const feel = createFeel(), dt = 1 / rate, at = [0, 0], up = []
  for (let n = 0; n < rate * 2; n++) {
    if (n === rate / 2) feel.goal.yaw = 0.5
    feel.turn(dt)
    const [dx, dz] = feel.go(n < rate ? 4 : 0, 0, dt)
    at[0] += dx; at[1] += dz
    feel.ground(0, dt)
    up.push(feel.eyes(1, 4, dt, false).y)
  }
  return { at, up, yaw: feel.yaw }
}

test('a spring ends in the same place in one step or a hundred, and covers the same way', () => {
  const one = { at: 3, speed: -2 }, many = { at: 3, speed: -2 }
  const far = spring(one, 5, 7, 0.4)
  let sum = 0
  for (let n = 0; n < 100; n++) sum += spring(many, 5, 7, 0.004)
  near(one.at, many.at, 1e-9); near(one.speed, many.speed, 1e-9); near(far, sum, 1e-9)
})

test('the same walk at 30, 60 and 120 pictures a second', () => {
  const [slow, usual, fast] = [30, 60, 120].map(walk)
  for (const each of [slow, usual]) { near(each.at[0], fast.at[0], 0.04); near(each.at[1], fast.at[1], 0.04); near(each.yaw, fast.yaw, 1e-3) }
})

test('it starts and stops softly, and comes to rest without sliding on', () => {
  const feel = createFeel(), dt = 1 / 120
  let last = 0, jerk = 0, far = 0
  for (let n = 0; n < 240; n++) { const [, dz] = feel.go(n < 120 ? 1 : 0, 0, dt); const v = -dz / dt; jerk = Math.max(jerk, Math.abs(v - last)); last = v; if (n >= 120) far -= dz }
  assert.ok(jerk < 0.05, `the speed changed by ${jerk} between two pictures`)
  assert.ok(far < 0.32, `it slid on for ${far} of a second's walk`)
  near(feel.pace, 0, 0.01)
})

test('the eyes trail a turning hand by the time given, and do not swing past', () => {
  const feel = createFeel(), dt = 1 / 120
  for (let n = 0; n < 120; n++) { feel.goal.yaw += dt; feel.turn(dt) }
  near(feel.goal.yaw - feel.yaw, FEEL.look, 0.006)
  for (let n = 0; n < 120; n++) { feel.turn(dt); assert.ok(feel.yaw <= feel.goal.yaw + 1e-6) }
})

test('stairs are a slope to the eyes', () => {
  const triangles = []
  const plate = (x, X, y) => { for (const t of [[x, y, -2, x, y, 2, X, y, 2], [x, y, -2, X, y, 2, X, y, -2]]) triangles.push(...t) }
  plate(-4, 0, 0)
  for (let n = 0; n < 12; n++) plate(n * 0.2, (n + 1) * 0.2, (n + 1) * 0.12)
  plate(2.4, 8, 1.44)
  const walker = makeWalker(makeWorld(buildTree(Float32Array.from(triangles), null)), { height: 1 })
  walker.place(-2, 0, 0)
  const feel = createFeel(), dt = 1 / 60, eyes = [], feet = []
  for (let n = 0; n < 260; n++) { walker.move(1.5 * dt, 0); { const { y, slope } = evenGround(walker, 1, 0); feel.ground(y, dt, slope * 1.5) } feet.push(walker.y); eyes.push(feel.eyes(1, 1.5, dt, true).y) }
  const most = list => list.reduce((far, v, n) => n > 1 ? Math.max(far, Math.abs(v - 2 * list[n - 1] + list[n - 2])) : 0, 0)
  assert.ok(most(eyes) < most(feet) / 30, `${most(eyes)} against ${most(feet)}`)
  near(eyes.at(-1), 1.44, 0.005)
  assert.ok(Math.max(...eyes.map((v, n) => Math.abs(v - feet[n]))) < 0.3)
  for (let n = 1; n < eyes.length; n++) assert.ok(eyes[n] >= eyes[n - 1] - 2e-3, 'never down on the way up')
})

test('a landing gives in the knees a little and comes back; asked for less motion, nothing sways', () => {
  const feel = createFeel(), dt = 1 / 120, usual = 6
  feel.land(usual, usual)
  let least = 0
  for (let n = 0; n < 120; n++) least = Math.min(least, feel.eyes(1, 1, dt, false).y)
  near(least, -FEEL.dip, 0.01)
  near(feel.eyes(1, 1, dt, false).y, 0, 0.003)
  feel.land(usual, usual)
  for (let n = 0; n < 60; n++) { feel.go(1, 0, dt); assert.equal(feel.eyes(1, 1, dt, true).y, 0) }
})

test('somebody a new building stands on is moved to the nearest free place, never left inside it', () => {
  const box = (list, [x, y, z], [X, Y, Z]) => { const c = [[x, y, z], [X, y, z], [X, Y, z], [x, Y, z], [x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]]; for (const [a, b, d, e] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 4, 7, 3], [1, 2, 6, 5], [3, 7, 6, 2], [0, 1, 5, 4]]) list.push(...c[a], ...c[b], ...c[d], ...c[a], ...c[d], ...c[e]) }
  const world = (...boxes) => { const list = [], of = []; boxes.forEach((each, n) => { box(list, ...each); while (of.length < list.length / 9) of.push(n) }); return makeWorld(buildTree(Float32Array.from(list), Uint32Array.from(of))) }
  const floor = [[-20, -1, -20], [20, 0, 20]]
  const walker = makeWalker(world(floor), { height: 1 })
  walker.place(1, 0, 0)
  assert.deepEqual(freePlace(walker), { x: 1, y: 0, z: 0 })
  walker.world = world(floor, [[-3, 0, -3], [3, 8, 3]]) // a solid tower: no wall is near them
  assert.ok(walker.world.inside(1, 0.5, 0) && !walker.world.inside(5, 0.5, 0))
  const free = freePlace(walker)
  assert.ok(free.x > 3 && free.x < 4 && free.y === 0 && Math.abs(free.z) < 1.5, JSON.stringify(free))
  // A house with a room round them: they may stay.
  walker.world = world(floor, [[-3, 0, -3], [-2.8, 3, 3]], [[2.8, 0, -3], [3, 3, 3]], [[-3, 0, -3], [3, 3, -2.8]], [[-3, 0, 2.8], [3, 3, 3]], [[-3, 3, -3], [3, 3.2, 3]])
  assert.deepEqual(freePlace(walker), { x: 1, y: 0, z: 0 })
  // Where they got to on foot they may stay, however tight: only what comes nearer than what was there crowds them.
  const roof = [[-3, 1.04, -3], [3, 1.2, 3]]
  walker.world = world(floor, roof)
  const before = freedom(walker)
  walker.world = world(floor, roof, [[2, 0, -1], [3, 1, 1]])
  assert.equal(crowded(freedom(walker), before), false, 'something beside them')
  for (const near of [[[1.1, 0, -1], [2, 1, 1]], [[0, 0.9, -1], [2, 1, 1]], [[-3, 0, -3], [3, 8, 3]]]) {
    walker.world = world(floor, roof, near)
    assert.equal(crowded(freedom(walker), before), true, JSON.stringify(near))
  }
})
