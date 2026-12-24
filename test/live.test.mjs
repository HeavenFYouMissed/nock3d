// Loops that close, and edits to a figure that is moving.
import test from 'node:test'
import assert from 'node:assert/strict'
import { engine } from './hidden.mjs'

const { buildFigure, carryPace, createCaches, createJoined, createLook, diffFigures, flowPhase, Matrix4, motionPose, parseFigure, Vector3, withIds } = await engine(`
  export { buildFigure, createCaches } from './build.mjs'
  export { createJoined } from './joined.mjs'
  export { createLook } from './materials.mjs'
  export { diffFigures, withIds } from './edit.mjs'
  export { parseFigure } from './schema.mjs'
  export { carryPace, flowPhase, motionPose } from './motion.mjs'
  export { Matrix4, Vector3 } from 'three'`)

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) < by, `${what || ''} ${a} is not ${b}`)
const look = createLook()
const caches = createCaches()
const build = parts => { const spec = withIds(parseFigure({ title: 'x', parts }).figure); const figure = buildFigure(spec, look, { caches }); return { spec, figure } }
const placed = (figure, name, copy = 0) => {
  figure.root.updateMatrixWorld(true)
  const { solid } = figure.leaves.find(leaf => leaf.node.name === name).batches[0]
  const m = new Matrix4()
  solid.getMatrixAt(copy, m)
  return m.premultiply(solid.matrixWorld)
}
const at = m => new Vector3().setFromMatrixPosition(m)
const show = (figure, now, time) => { figure.schedule(0, now); figure.update(now, time); figure.update(now + 60, time) }

test('a flow round a loop: evenly spaced, never faded, turned along its way, standing still on a belt that is passed over', () => {
  // A belt two units long between half circles of radius 0.5, clockwise; 20 links.
  const path = []
  for (let i = 0; i < 40; i++) path.push([-1 + i / 20, 0.5, 0])
  for (let i = 0; i < 40; i++) path.push([1 + 0.5 * Math.sin(i / 40 * Math.PI), 0.5 * Math.cos(i / 40 * Math.PI), 0])
  for (let i = 0; i < 40; i++) path.push([1 - i / 20, -0.5, 0])
  for (let i = 0; i < 40; i++) path.push([-1 - 0.5 * Math.sin(i / 40 * Math.PI), -0.5 * Math.cos(i / 40 * Math.PI), 0])
  const lap = 4 + Math.PI
  const { figure } = build([{ name: 'Link', shape: 'box', size: [0.05, 0.2, 0.3], move: { type: 'flow', closed: true, align: true, count: 20, period: lap, path } }])
  const chords = time => { show(figure, 1, time); const p = Array.from({ length: 20 }, (_, k) => at(placed(figure, 'Link', k))); return p.map((q, k) => q.distanceTo(p[(k + 1) % 20])) }
  for (const time of [0, 0.4, lap - 1e-6]) for (const d of chords(time)) assert.ok(d > lap / 20 * 0.97 && d < lap / 20 * 1.001, `spacing ${d}`)
  show(figure, 1, 1)
  const before = Array.from({ length: 20 }, (_, k) => placed(figure, 'Link', k))
  show(figure, 1, 1.1)
  let ground = 0
  for (let k = 0; k < 20; k++) {
    near(before[k].getMaxScaleOnAxis(), 1, 1e-6, 'size')
    const from = at(before[k]); const to = at(placed(figure, 'Link', k))
    if (from.y > -0.4999 || Math.abs(from.x) > 0.85) continue
    ground++
    near(to.x - from.x, -0.1, 1e-5, 'the lower run goes back at the speed of the lap')
    near(new Vector3(0, 1, 0).transformDirection(before[k]).x, -1, 1e-6, 'its y points the way it goes')
  }
  assert.ok(ground > 2)
  assert.deepEqual(flowPhase(0, 4, 0, 4, 2, true), { u: 0, fade: 1 }) // waiting, it stands in its place
  assert.equal(flowPhase(0, 4, 0, 4, 2).fade, 0)
})

test('a motion given another pace goes on from where it is', () => {
  const angle = (motions, t) => motionPose(motions, t).spin[0].angle
  const was = [{ type: 'spin', axis: 'z', speed: -0.5 }]
  const faster = carryPace(was, [{ type: 'spin', axis: 'z', speed: -1.25 }], 7.3)
  near(angle(faster, 7.3), angle(was, 7.3), 1e-9)
  near(angle(faster, 8.3) - angle(faster, 7.3), -2.5 * Math.PI, 1e-9)
  const again = carryPace(faster, was, 9)
  near(angle(again, 9), angle(faster, 9), 1e-9)
  assert.equal(carryPace(was, [{ type: 'spin', axis: 'z', speed: 0.5 }], 1), null) // turned round: from its start
  assert.equal(carryPace([{ type: 'advance', period: 2 }], [{ type: 'advance', period: 3 }], 1), null)
})

test('an edited part goes from its old size and place to the new ones, and what turns with it keeps its time', () => {
  const arm = (length, speed) => [{ name: 'Arm', move: { type: 'spin', axis: 'z', speed }, group: [
    { name: 'Bar', shape: 'box', size: [length, 0.2, 0.2], at: [length / 2, 0, 0] },
    { name: 'Tip', at: [length, 0, 0], group: [{ name: 'Ball', shape: 'sphere', radius: 0.2 }] }] }]
  const a = build(arm(2, 0.1))
  show(a.figure, 1, 3)
  const ball = at(placed(a.figure, 'Ball'))
  const b = build(arm(3, 0.2))
  const now = 200
  b.figure.takeOver(a.figure, now, 0, diffFigures(a.spec, b.spec))
  b.figure.update(now, 3)
  near(at(placed(b.figure, 'Ball')).distanceTo(ball), 0, 1e-6, 'the ball starts where it was')
  near(placed(b.figure, 'Bar').elements.slice(0, 3).reduce((sum, v) => sum + v * v, 0) ** 0.5 * 3, 2, 1e-5, 'the bar starts as long as it was')
  b.figure.update(now + 5, 3)
  near(at(placed(b.figure, 'Ball')).length(), 3, 1e-5, 'and ends where it is written')
  near(Math.atan2(at(placed(b.figure, 'Ball')).y, at(placed(b.figure, 'Ball')).x), 0.6 * Math.PI, 1e-5, 'the same angle at the same time')
})

test('the tank keeps every motion', async () => {
  const { default: tank } = await import('../examples/tank/model.mjs')
  const flows = (parts, keep = []) => { for (const part of parts || []) { for (const move of [part.move].flat()) if (move?.type === 'flow') keep.push(`${part.name} ${move.count}`); flows(part.group, keep) } return keep }
  const { figure } = parseFigure(tank)
  assert.ok(flows(tank.parts).length > 5)
  assert.deepEqual(flows(figure.parts), flows(tank.parts))
})

test('what puts itself together is drawn as one once it has landed, and each by itself again when time is set back', async () => {
  const row = { name: 'Rib', at: [0, 0, 0], repeat: { count: 40, step: [0.5, 0, 0] }, assemble: { from: [0, 2, 0], axis: 'x', pace: 0.2, duration: 0.5 },
    group: [{ name: 'Web', shape: 'box', size: [0.1, 1, 1], color: '#8ea6b8' }, { name: 'Foot', shape: 'box', size: [0.3, 0.1, 1], at: [0, -0.5, 0], color: '#103353' }] }
  const made = () => { const figure = buildFigure(parseFigure({ title: 'x', parts: [row] }).figure, look); figure.schedule(0, 0); return figure }
  const figure = made(), joined = createJoined({ look, materials: new Map() })
  const run = async (from, to) => { for (let t = from; t <= to; t += 0.05) { figure.update(t, t); joined.look(figure, t, true, false); await null } }
  await run(0, 3)
  const { parts: early } = joined
  await run(3, 14)
  assert.ok(early < 80 && joined.parts === 80 && joined.size <= 8, `${early} of 80 parts while it comes together, then ${joined.parts} in ${joined.size} shapes`)
  // What stands is not worked out anew in each picture: it stands where a figure posed for the first time has it.
  const places = figure => figure.leaves.map(leaf => leaf.batches.map(({ solid }) => [...solid.matrixWorld.elements, ...solid.instanceMatrix.array]))
  const fresh = made()
  fresh.update(14, 14)
  assert.deepEqual(places(figure), places(fresh))
  figure.update(14.1, 2); joined.look(figure, 14.1, true, false)
  assert.ok(joined.parts <= early, `${joined.parts} still drawn as one at 2 s`)
  fresh.update(14.1, 2)
  assert.deepEqual(places(figure), places(fresh))
  figure.dispose(); fresh.dispose()
})
