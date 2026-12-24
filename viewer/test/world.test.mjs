import test from 'node:test'
import assert from 'node:assert/strict'
import { BODY, buildTree, joinTrees, makeWalker, makeWorld, startingPlace } from '../web/world.mjs'

/** Boxes [x0, y0, z0, x1, y1, z1, part] → a world. */
function worldOf (...boxes) {
  const tris = [], of = []
  boxes.forEach(([a, b, c, d, e, f, part = 0]) => {
    const p = [[a, b, c], [d, b, c], [d, e, c], [a, e, c], [a, b, f], [d, b, f], [d, e, f], [a, e, f]]
    for (const q of [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]]) for (const t of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) { tris.push(...t.flatMap(i => p[i])); of.push(part) }
  })
  return makeWorld(buildTree(new Float32Array(tris), new Uint32Array(of)))
}
const H = 1.7
const floor = [-20, -1, -20, 20, 0, 20]
const near = (a, b, e = 0.02) => assert.ok(a === b || Math.abs(a - b) <= e, `${a} is not ${b}`)

test('a ray meets the nearest of many things, as a slow search does', () => {
  let seed = 3
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const boxes = Array.from({ length: 300 }, (_, i) => { const p = [r() * 20, r() * 20, r() * 20]; return [...p, ...p.map(v => v + 0.2 + r()), i] })
  const world = worldOf(...boxes)
  for (let n = 0; n < 200; n++) {
    const o = [r() * 20, r() * 20, r() * 20], d = [r() - 0.5, r() - 0.5, r() - 0.5], l = Math.hypot(...d)
    const hit = world.ray(...o, ...d.map(v => v / l))
    let best = Infinity
    for (const b of boxes) {
      const ts = [0, 1, 2].map(k => [(b[k] - o[k]) * l / d[k], (b[k + 3] - o[k]) * l / d[k]].sort((x, y) => x - y))
      const a = Math.max(...ts.map(t => t[0])), z = Math.min(...ts.map(t => t[1]))
      if (a <= z && z > 0) best = Math.min(best, a > 0 ? a : z)
    }
    near(hit?.distance ?? Infinity, best, best === Infinity ? 0 : 1e-3)
  }
})

test('a wall stops a person, and they slide along it', () => {
  const me = makeWalker(worldOf(floor, [3, 0, -20, 3.2, 3, 20]), { height: H })
  me.place(0, 0, 0)
  me.move(10, 0)
  near(me.x, 3 - H * BODY.radius)
  const { z } = me
  me.move(4, 4)
  assert.ok(me.z > z + 1.5, 'slid along')
  assert.ok(me.x < 3)
})

test('a sheet with no thickness stops them too, even at a run', () => {
  const me = makeWalker(worldOf(floor, [3, 0, -20, 3, 3, 20]), { height: H })
  me.place(0, 0, 0)
  for (let n = 0; n < 50; n++) me.move(0.9, 0.1)
  assert.ok(me.x < 3)
})

test('stairs are climbed and come down again; a ledge is not', () => {
  const stairs = Array.from({ length: 10 }, (_, i) => [2 + i * 0.4, 0, -1, 2 + (i + 1) * 0.4, (i + 1) * 0.3, 1])
  const me = makeWalker(worldOf(floor, ...stairs, [6, 0, -4, 12, 3, 4]), { height: H })
  me.place(0, 0, 0)
  me.move(9, 0)
  near(me.y, 3)
  me.move(-9, 0)
  near(me.y, 0)
  me.place(0, 0, 3)
  me.move(9, 0)
  near(me.y, 0)
  assert.ok(me.x < 6)
})

test('the edge of a drop and the sea both stop them', () => {
  const world = worldOf([-5, -4, -5, 5, 0, 5], [5, -4, -5, 20, -0.2, 5, 7])
  const dry = makeWalker(world, { height: H, wet: part => part === 7 })
  dry.place(0, 0, 0)
  dry.move(9, 0)
  assert.ok(dry.x <= 5, 'the sea')
  dry.move(-30, 0)
  assert.ok(dry.x >= -5.01, 'the drop')
  near(dry.y, 0)
})

test('a low doorway lets nobody through that does not fit', () => {
  const door = top => worldOf(floor, [3, 0, -20, 3.2, 4, -0.6], [3, 0, 0.6, 3.2, 4, 20], [3, top, -0.6, 3.2, 4, 0.6])
  const tall = makeWalker(door(2), { height: H }); tall.move(6, 0)
  assert.ok(tall.x > 5.5, 'through the door')
  const low = makeWalker(door(1.2), { height: H }); low.move(6, 0)
  assert.ok(low.x < 3, 'not under a low lintel')
})

test('the first place to stand is on named ground, looking at the houses', () => {
  const world = worldOf([-20, -1, -20, 20, -0.5, 20, 0], [-10, -0.5, 0, 10, 0, 6, 1], [-8, 0, -12, -3, 5, -8, 2], [2, 0, -12, 7, 6, -8, 2])
  const start = startingPlace(world, { height: H, names: ['Sea', 'Stone quay', 'Houses'], wet: part => part === 0 })
  near(start.y, 0)
  assert.ok(Math.cos(start.yaw) > 0.3, 'looks to the houses')
})

test('many shapes set down one by one are the same ground as all their triangles sorted at once', () => {
  let seed = 7
  const any = (a, b) => a + (b - a) * ((seed = seed * 16807 % 2147483647) / 2147483647)
  const shape = n => buildTree(Float32Array.from({ length: n * 9 }, () => any(-0.5, 0.5)))
  const shapes = [shape(1), shape(5), shape(40), shape(0), shape(300)]
  const list = Array.from({ length: 60 }, (_, i) => { const a = any(0, 6), s = any(0.3, 2), c = Math.cos(a) * s, d = Math.sin(a) * s; return { tree: shapes[i % 5], part: i, world: [c, 0, -d, 0, 0, s, 0, 0, d, 0, c, 0, any(-6, 6), any(-2, 2), any(-6, 6), 1] } })
  const joined = joinTrees(list)
  const flat = buildTree(joined.triangles, joined.parts)
  const a = makeWorld(joined), b = makeWorld(flat)
  assert.equal(joined.count, 12 * 346)
  let hits = 0
  for (let n = 0; n < 500; n++) {
    const d = [any(-1, 1), any(-1, 1), any(-1, 1)], long = Math.hypot(...d), from = [any(-8, 8), any(-3, 3), any(-8, 8)]
    const p = a.ray(...from, ...d.map(v => v / long)), q = b.ray(...from, ...d.map(v => v / long))
    assert.equal(p?.distance, q?.distance); assert.equal(p?.part, q?.part)
    if (p) hits++
    const near = world => { const seen = new Set(); world.near(...from, 0.5, i => { world.closestOn(i, ...from); if (Math.hypot(...world.closest.map((v, k) => v - from[k])) < 0.5) seen.add(world.parts[i]) }); return [...seen].sort().join() }
    assert.equal(near(a), near(b))
  }
  assert.ok(hits > 50)
  assert.equal(makeWorld(joinTrees([])).ray(0, 0, 0, 0, 1, 0), null)
})

test('a passage one can walk only two ways is a place to stand; a post is not', () => {
  const start = startingPlace(worldOf([-5, -0.1, 0, 5, 0, 1.4, 0], [-5, 0, -0.1, 5, 2.7, 0, 1]), { height: H, names: ['Floor', 'Wall'] })
  near(start.y, 0)
  assert.equal(startingPlace(worldOf([0, 0, 0, 0.8, 1, 0.8, 0]), { height: H, names: ['Post'] }), null)
})
