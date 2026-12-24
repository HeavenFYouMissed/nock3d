// Falling snow, things that mirror the scene, light that spreads, a ride that sets off slowly, legs that go by the way.
import test from 'node:test'
import assert from 'node:assert/strict'
import { checkFigure } from '../dist/check.mjs'
import { lampGrid } from '../engine/renderer/sheets/figure3d/lamp-groups.mjs'
import { readPNG as read } from './png.mjs'
import { renderModel } from '../tools/render.mjs'
import { browserHere, engine } from './hidden.mjs'

const { flakes, readSnow, rideTable } = await engine(`
  export { flakes, readSnow } from './snowfall.mjs'
  export { rideTable } from './motion.mjs'`)
const skip = !browserHere() && 'no browser here'

test('snow: the same flakes each time, even over their box; numbers left out have a value', () => {
  assert.deepEqual(flakes(50), flakes(50))
  const all = flakes(4000)
  for (let k = 0; k < 3; k++) for (let part = 0; part < 4; part++) { let n = 0; for (let i = 0; i < 4000; i++) if (Math.floor(all[i * 4 + k] * 4) === part) n++; assert.ok(Math.abs(n - 1000) < 40, `${n}`) }
  assert.equal(readSnow(false), null)
  assert.equal(readSnow(true).size, 1); assert.equal(readSnow({ amount: 1 }).amount, 1)
  assert.equal(checkFigure({ title: 'x', snow: { amount: 0.4, wind: [0.2, 0, 0] }, parts: [{ name: 'a', shape: 'box', size: 1 }] }).ok, true)
  assert.equal(checkFigure({ title: 'x', snow: { amount: 4 }, parts: [{ name: 'a', shape: 'box', size: 1 }] }).ok, false)
})

test('a ride with a ramp sets off from rest, never jumps, and arrives when it did before', () => {
  const way = [[0, 0, 0], [5, 0, 0], [10, 0, 0]]
  const at = tau => rideTable(way, { period: 5, ramp: 2, closed: false }).uAt(tau)
  assert.equal(at(0), 0); assert.ok(Math.abs(at(5) - 1) < 1e-9); assert.equal(at(9), 1)
  assert.ok(at(0.1) < 0.002)
  const speed = t => (at(t + 0.01) - at(t - 0.01)) / 0.02
  assert.ok(Math.abs(speed(1) * 2 - speed(3)) < 1e-6, 'half its speed half way up'); assert.ok(Math.abs(speed(1.98) - speed(2.02)) < 0.01)
  assert.equal(checkFigure({ title: 'x', parts: [{ name: 'a', shape: 'box', size: 1, move: { type: 'ride', path: way, period: 5, ramp: 2 } }] }).ok, true)
  assert.equal(checkFigure({ title: 'x', parts: [{ name: 'a', shape: 'box', size: 1, move: { type: 'ride', path: [[0, 0, 0]] } }] }).ok, false)
})

test('many small lamps on a tree each keep their own cell', () => {
  const bulbs = Array.from({ length: 160 }, (_, i) => ({ at: [Math.cos(i * 2.4) * 2 * (1 - i / 170), 1 + i * 0.035, Math.sin(i * 2.4) * 2 * (1 - i / 170)], reach: 0.6, light: [1, 0.3, 0.1] }))
  const far = [[-18, 2, 0], [18, 2, 0], [0, 2, 18], [0, 2, -18]].map(at => ({ at, reach: 4, light: [1, 0.7, 0.4] }))
  const grid = lampGrid([...bulbs, ...far])
  assert.ok(grid.cell < 0.4, `${grid.cell}`)
  assert.ok(Math.max(...grid.size) <= 160)
})

test('in the picture: snow falls, a ball marked reflects mirrors what stands behind the camera', { skip, timeout: 120_000 }, async () => {
  const picture = async model => { const { pictures } = await renderModel({ title: 'Winter', light: 'dusk', person: 1.75, stage: false, ...model }, { views: [{ name: 'a', from: [0, 1, 6], yaw: 0, pitch: 0, fov: 40 }], width: 240, height: 160, samples: 4 }); return read(pictures[0].png) }
  const ball = { name: 'Ball', shape: 'sphere', radius: 1, at: [0, 1, 0], material: 'chrome' }
  const sign = { name: 'Sign', shape: 'box', size: [9, 9, 0.2], at: [0, 1, 12], material: 'glow', color: '#ff2010' }
  const middle = image => image.at(120, 80)
  const [plain, seen] = [middle(await picture({ parts: [ball, sign] })), middle(await picture({ parts: [{ ...ball, reflects: true }, sign] }))]
  assert.ok(seen[0] - seen[2] > plain[0] - plain[2] + 60, `${plain} then ${seen}`)
  const [still, falling] = [await picture({ parts: [ball] }), await picture({ parts: [ball], snow: { amount: 1 } })]
  let changed = 0
  for (let y = 0; y < 160; y++) for (let x = 0; x < 240; x++) if (Math.abs(still.at(x, y)[0] - falling.at(x, y)[0]) > 6) changed++
  assert.ok(changed > 60, `${changed} dots of snow`)
  // Under the ceiling of a room (backdrop) it is dry, with the camera inside.
  const room = { name: 'Room', backdrop: true, group: [{ name: 'Ceiling', shape: 'box', size: [30, 0.1, 30], at: [0, 5, 0] }, { name: 'Back', shape: 'box', size: [30, 6, 0.1], at: [0, 2, -9] }, { name: 'Floor', shape: 'box', size: [30, 0.1, 30], at: [0, -0.1, 0] }] }
  const [empty, inside] = [await picture({ parts: [ball, room] }), await picture({ parts: [ball, room], snow: { amount: 1 } })]
  let wet = 0
  for (let y = 0; y < 160; y++) for (let x = 0; x < 240; x++) if (Math.abs(empty.at(x, y)[0] - inside.at(x, y)[0]) > 6) wet++
  assert.ok(wet < 5, `${wet} dots of snow in the room`)
})
