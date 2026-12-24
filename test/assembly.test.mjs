import assert from 'node:assert/strict'
import test from 'node:test'
import { buildAssembly, inspectFlight } from '../tools/assembly.mjs'
import { readModel } from '../tools/read-model.mjs'
import { readShots, shotPath, whip } from '../viewer/web/shots.mjs'
import { parseFigure } from '../dist/check.mjs'
import { shots } from '../examples/airliner/model.mjs'

test('each station follows the same path in reverse, including overshoot', async () => {
  const parts = [undefined, 10].map((reverse, i) => ({
    name: 'Track '+i, at: [1,0,0], repeat: {count:2,step:[.5,0,0]},
    assemble: {from:[0,2,1],via:[[0,2,0]],axis:'x',pace:2,start:1,order:.5,duration:2,reverse},
    group:[{name:'Box '+i,shape:'box',size:[1,1,1]}]
  }))
  const {figure,pose} = await buildAssembly({parts})
  const [a,b,c,d] = figure.frames
  const sample = frame => [frame.object.visible,...frame.object.matrix.elements]
  for (const t of [3,3.5,4,4.5,5,5.25,5.5,6,6.5,8]) {
    pose(t)
    const forward = [sample(a),sample(b)]
    pose(10-t)
    assert.deepEqual([sample(c),sample(d)],forward)
  }
  pose(3.5)
  assert.deepEqual(sample(a).slice(13,16),[1,2,1])
  assert.equal(b.object.visible,false)
  pose(5.25)
  assert.ok(a.object.matrix.elements[13] < 0)
  pose(5.5)
  assert.deepEqual(sample(a).slice(13,16),[1,0,0])
  figure.dispose()
})

test('rails run evenly around a bend, aim ahead and bank', () => {
  const keys = [[0,0,0],[1,0,1],[2,0,0]].map((from,at)=>({from,at}))
  const way = shotPath(readShots([{rail:{ahead:.2,bank:7},keys}]).shots[0])
  const speed = []
  for (let i=0; i<200; i++) {
    const p = way(i/100), q = way((i+1)/100)
    speed.push(Math.hypot(...p.eye.map((x,k)=>x-q.eye[k])))
    assert.ok(p.look[0]>p.eye[0])
  }
  assert.ok(Math.max(...speed)/Math.min(...speed)<1.01)
  assert.ok(Math.abs(way(1).roll)>.01)
  assert.deepEqual(way(1).eye,keys[1].from)
  assert.ok(way(2).look[0]>2)
  for (const shot of readShots(shots).shots) assert.equal(whip(shot),null)
})

test('Kestrel seats exactly, respects the budget and survives out-of-order seeks', async () => {
  const model = await readModel('examples/airliner/model.mjs')
  const {figure,items,pose,triangles,assemblyProblems} = await buildAssembly(model)
  const end = Math.max(...readShots(shots).shots.map(shot => shot.time + shot.seconds))
  assert.deepEqual(assemblyProblems(end - 2), [], 'all in place two seconds before the film ends, each on what carries it')
  // Up to 6000 billboard quads per effect pass, including an optional line pass.
  assert.ok(triangles + 24000 <= 1_500_000)
  const snapshot = time => {
    pose(time)
    return [figure.frames.map(f=>[f.object.visible,...f.object.matrix.elements]),
      items.map(({solid})=>[...solid.matrixWorld.elements,...solid.instanceMatrix.array])]
  }
  const before = snapshot(11.75)
  const final = snapshot(end)
  for (const f of figure.frames) {
    // The assembly jigs are withdrawn after the aircraft stands on its tyres.
    assert.equal(f.object.visible, f.node.assemble?.reverse == null)
  }
  assert.deepEqual(snapshot(11.75),before)
  // Compare to the same operating pose with all assembly offsets disabled.
  figure.state.spread = 0
  const seated = snapshot(end)
  for (const [i,f] of figure.frames.entries()) {
    if (f.node.assemble?.reverse != null) seated[0][i][0] = false
  }
  assert.deepEqual(seated,final)
  figure.dispose()
})

test('a late panel is only an obstacle once it reaches the camera', async () => {
  const { figure, pose, closerThan } = await buildAssembly({parts:[{
    name:'Panel', assemble:{from:[0,3,0],start:2,duration:1,over:0},
    group:[{name:'Plate',shape:'box',size:[2,1,2],round:0}]
  }]})
  const eye = [0,.51,0]
  pose(1)
  assert.equal(closerThan(eye,10),null)
  pose(2)
  assert.ok(Math.abs(closerThan(eye,10).distance-1.99)<1e-5)
  pose(3)
  assert.ok(Math.abs(closerThan(eye,10).distance-.01)<1e-5)
  pose(1)
  assert.equal(closerThan(eye,10),null)
  figure.dispose()
})

test('a group that flows along a path stands beside one that is assembled', async () => {
  const { figure, pose } = await buildAssembly({ title: 'x', parts: [
    { name: 'Boat', move: { type: 'flow', count: 1, period: 4, path: [[0, 0, 0], [4, 0, 0]] }, group: [{ shape: 'box', size: [1, 1, 1] }] },
    { name: 'Lid', assemble: { from: [0, 2, 0], start: 1, duration: 1 }, group: [{ shape: 'box', size: [1, 1, 1] }] }
  ] })
  for (const t of [0, 1.5, 3]) pose(t)
  figure.dispose()
})

const cube = (size = [1, 1, 1], more) => [{ shape: 'box', size, round: 0, ...more }]
/** Where a point of the finished model is while it is being built, for copy `n` of the first group. */
const follow = ({ figure, pose }, n = 0) => {
  const { object } = figure.frames[n]
  pose(1e5)
  const home = object.matrixWorld.clone().invert()
  return (t, point) => {
    pose(t)
    const [x, y, z] = point, e = object.matrixWorld.clone().multiply(home).elements
    return [0, 1, 2].map(k => Number((e[k] * x + e[k + 4] * y + e[k + 8] * z + e[k + 12]).toFixed(6)))
  }
}
const near = (a, b, by = 1e-5) => a.forEach((v, k) => assert.ok(Math.abs(v - b[k]) <= by, `${a} is not ${b}`))

test('a part that seats lines up, waits at its gap, and closes softly without going past', async () => {
  const built = await buildAssembly({ parts: [{ name: 'Lid', at: [5, 0, 0], assemble: { way: 'seat', from: [0, 4, 0], gap: 0.5, turn: [0, 0, 40], start: 1, duration: 10 }, group: cube() }] })
  const at = follow(built), high = t => at(t, [5, 0, 0])[1]
  assert.ok(at(1, [6, 0, 0])[1] - high(1) > 0.6, 'it starts tilted')
  for (const t of [7.2, 7.9]) { near(at(t, [5, 0, 0]), [5, 0.5, 0]); near(at(t, [6, 0, 0]), [6, 0.5, 0]) }
  let last = Infinity
  for (let t = 1; t <= 11; t += 0.1) { const y = high(t); assert.ok(y <= last + 1e-9 && y >= 0); last = y }
  assert.ok(high(10.8) < 0.01, 'the last of it is slow')
  near(at(11, [6, 0, 0]), [6, 0, 0], 0)
  built.figure.dispose()
})

test('a hinged part keeps its joint, hangs open before its time, and mirrors', async () => {
  const built = await buildAssembly({ parts: [{ name: 'Door', at: [0, 0, 2], mirror: 'z', assemble: { way: 'hinge', line: [[-1, 1, 2], [1, 1, 2]], angle: 90, start: 2, duration: 2 }, group: cube([2, 2, 0.1]) }] })
  for (const [n, side] of [[0, 1], [1, -1]]) {
    const at = follow(built, n)
    for (const t of [0, 2, 2.5, 3.1, 4]) near(at(t, [0, 1, 2 * side]), [0, 1, 2 * side])
    near(at(0, [0, -1, 2 * side]), [0, 1, 0]) // the foot of the door, swung a quarter turn about its top
    near(at(4, [0, -1, 2 * side]), [0, -1, 2 * side], 0)
  }
  built.pose(0)
  assert.equal(built.figure.frames[0].object.visible, true)
  built.figure.dispose()
})

test('a beam grows out of its joint, and only along itself', async () => {
  const built = await buildAssembly({ parts: [{ name: 'Beam', assemble: { way: 'grow', line: [[-2, 0, 0], [2, 0, 0]], start: 1, duration: 2 }, group: cube([4, 1, 1]) }] })
  const at = follow(built)
  built.pose(0.9)
  assert.equal(built.figure.frames[0].object.visible, false)
  let last = -2
  for (const t of [1, 1.5, 2, 2.5, 3]) {
    near(at(t, [-2, 0.5, 0.5]), [-2, 0.5, 0.5])
    const [x, y] = at(t, [2, 0.5, 0.5])
    assert.ok(x > last && y === 0.5); last = x
  }
  assert.equal(last, 2)
  built.figure.dispose()
})

test('a row unrolls: flat behind the roll, wound up ahead of it, laid without slipping', async () => {
  for (const extra of [{}, { mirror: 'z' }]) {
    const built = await buildAssembly({ parts: [{ name: 'Mat', at: [0.1, 0, 1], repeat: { count: 50, step: [0.2, 0, 0] }, ...extra, assemble: { way: 'unroll', line: [[0, 0, 1], [10, 0, 1]], roll: 0.5, start: 0, duration: 10 }, group: cube([0.2, 0.02, 1]) }] })
    const [first, middle, end] = [0, 25, 49].map(n => follow(built, n))
    near(first(1.5, [0.1, 0, 1]), [0.1, 0, 1], 0)
    near(middle(6, [5.1, 0, 1]), [5.1, 0, 1], 0)
    for (const t of [0.5, 3, 5]) {
      const [x, y, z] = end(t, [9.9, 0, 1])
      assert.ok(y >= 0 && y < 1.01 && x < 10 && Math.abs(z - 1) < 1e-6, `${[x, y, z]}`)
    }
    // Just before a piece is laid it hardly moves: it comes down, it is not dragged.
    const before = middle(5.05, [5.1, 0, 1]), after = middle(5.09, [5.1, 0, 1])
    assert.ok(Math.hypot(...before.map((v, k) => v - after[k])) < 0.03)
    near(end(10, [9.9, 0, 1]), [9.9, 0, 1], 0)
    built.figure.dispose()
  }
})

test('every way can be sought in any order and ends as the plain model', async () => {
  const ways = [{ way: 'seat', from: [0, 1, 2], via: [[0, 0, 1]] }, { way: 'hinge', line: [[0, 0, 0], [0, 1, 0]], angle: -70 }, { way: 'grow', line: [[0, 0, 0], [1, 1, 0]] }, { way: 'unroll', line: [[-0.5, 0, 0], [4.5, 0, 0]], roll: 0.4 }]
  const parts = assembled => ways.map((assemble, n) => ({ name: 'G' + n, turn: [10, 20, 30], repeat: { count: 5, step: [1, 0, 0] }, ...(assembled && { assemble: { ...assemble, start: n, duration: 2 } }), group: cube(undefined, { name: 'B' + n }) }))
  const [built, plain] = [await buildAssembly({ parts: parts(true) }), await buildAssembly({ parts: parts(false) })]
  const all = ({ figure, pose }, t) => { pose(t); return figure.frames.map(f => [f.object.visible, ...f.object.matrixWorld.elements]) }
  const early = all(built, 2.3)
  assert.deepEqual(all(built, 6), all(plain, 6))
  assert.deepEqual(all(built, 2.3), early)
  assert.notDeepEqual(early, all(plain, 2.3))
  assert.deepEqual(built.assemblyProblems(), [])
  for (const { figure } of [built, plain]) figure.dispose()
})

test('the check says what is late, what lands on nothing, and what goes through the lens', async () => {
  const beam = { name: 'Beam', assemble: { way: 'seat', from: [0, -2, 0], start: 2, duration: 2 }, group: cube([4, 1, 1]) }
  const plate = (assemble, at = [0, 0.6, 0]) => ({ name: 'Plate', at, assemble: { way: 'seat', from: [0, 3, 0], duration: 1, onto: 'Beam', ...assemble }, group: cube([4, 0.2, 1]) })
  const film = [{ name: 'All', seconds: 8, time: 0, keys: [{ at: 0, from: [0, 0, 9], look: [0, 0, 0], fov: 40 }, { at: 8, from: [0, 1, 9], look: [0, 0, 0], fov: 40 }] }]
  const said = async parts => (await inspectFlight({ parts }, film)).problems.join('\n')
  assert.equal(await said([beam, plate({ start: 4 })]), '')
  assert.match(await said([beam, plate({ start: 1 })]), /"Plate" lands on "Beam" at 1\.7 s, before that is there \(4 s\): start it 2\.3 s later/)
  assert.match(await said([beam, plate({ start: 4, onto: 'Bean' })]), /onto: no part is named "Bean"/)
  assert.match(await said([beam, plate({ start: 4 }, [0, 6, 0])]), /"Plate" touches nothing of "Beam"/)
  assert.match(await said([beam, plate({ start: 7.5 })]), /"Plate" is not in its place at the end \(8 s\): it needs until 8\.5 s/)
  // A thin panel that shuts across the lens between two looks.
  assert.match(await said([{ name: 'Hatch', assemble: { way: 'seat', from: [0, 0, 12], gap: 0.01, start: 2, duration: 0.3 }, group: cube([4, 4, 0.01]) }]), /"All", 2\.\d+ s: .*Hatch goes through the camera/)
})

test('a wrong word in assemble is answered with the right one', () => {
  const says = (assemble, more) => parseFigure({ title: 'x', parts: [{ name: 'A', assemble, group: cube(), ...more }] }).error || ''
  assert.match(says({ way: 'fly', from: [0, 1, 0] }), /one of: slide, seat, hinge, grow, unroll/)
  assert.match(says({ way: 'hinge', angle: 90 }), /assemble\.line: "hinge" needs it, two points on the joint/)
  assert.match(says({ way: 'grow', line: [[0, 0, 0], [1, 0, 0]], from: [0, 1, 0] }), /assemble\.from: goes with way "slide" or "seat"; "grow" takes line/)
  assert.match(says({ way: 'seat', from: [0, 1, 0], gap: 2 }), /assemble\.gap: 2 is farther out/)
  assert.match(says({ way: 'unroll', line: [[0, 0, 0], [1, 0, 0]] }), /repeat of short pieces/)
  assert.match(says({ way: 'unroll', line: [[0, 0, 0], [0, 1, 0]] }, { repeat: { count: 9, step: [0, 1, 0] } }), /assemble\.up/)
  assert.match(says({ duration: 1 }), /assemble\.from: "slide" needs it/)
})
